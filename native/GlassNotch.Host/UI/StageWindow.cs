using System.Drawing;
using System.Runtime.InteropServices;
using GlassNotch.Host.Models;
using GlassNotch.Host.Services;

namespace GlassNotch.Host.UI;

/// <summary>
/// Dancers on the taskbar next to the clock while music plays: one, a few that suit each other, or the whole team.
/// They leave when the music stops, and step aside for the notification centre, quick settings, the calendar and
/// notifications that open there.
/// </summary>
public sealed class StageWindow : Form
{
    private const int FrameMs = 31;
    private const int BatteryFrameMs = 62;
    private const float PreviewSeconds = 10f;
    /// <summary>A line-up that changes with the beat stays at least this long.</summary>
    private const int CastMinMs = 10_000;
    private const int PanelCheckMs = 120;

    private readonly AudioLevelService _audio;
    private readonly System.Windows.Forms.Timer _timer = new() { Interval = FrameMs };
    private readonly LayeredCanvas _canvas = new();
    private readonly DanceClock _clock = new();

    private StageSettings _settings = new();
    private bool _reducedMotion;
    private bool _music;
    private string _song = string.Empty;
    private bool _suppressed;
    private float _previewLeft;

    private readonly MoodMeter _meter = new();
    private readonly Random _rng = new();
    private string[] _cast = [];          // on stage
    private string[]? _next;              // who should be there; null while listening to a new song
    private long _castSinceMs;
    private Mood _castMood;
    private long _lastHitId = -1;
    private long _lastDropMs;
    private Mood _previewMood = Mood.Normal;

    private Lineups.Place[] _places = [];
    private float _placedFor;
    private Routine? _routine;
    private Routine? _nextRoutine;
    private double _routineStart;
    private double _switchAt;
    private readonly Dictionary<(string Character, string Dance, int Cell), (Task<DancePixels?> Load, CancellationTokenSource Drop)> _sheets = [];
    private int[] _pixels = [];

    private float _fade;
    private bool _panelOpen;
    private long _panelCheckedMs;
    private long _lastTickMs;
    private long _lastZOrderMs;
    private bool _shown;
    private int _drawnKey;

    public StageWindow(AudioLevelService audio)
    {
        _audio = audio;
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        Bounds = new Rectangle(-32000, -32000, 1, 1);
        _timer.Tick += (_, _) => Tick();
    }

    protected override bool ShowWithoutActivation => true;

    protected override CreateParams CreateParams
    {
        get
        {
            var cp = base.CreateParams;
            cp.Style = unchecked((int)0x80000000); // WS_POPUP
            // LAYERED | TRANSPARENT (click-through) | TOOLWINDOW | NOACTIVATE | TOPMOST
            cp.ExStyle |= 0x00080000 | 0x00000020 | 0x00000080 | 0x08000000 | 0x00000008;
            return cp;
        }
    }

    public void ApplySettings(StageSettings settings, bool reducedMotion)
    {
        if (settings.Character != _settings.Character || settings.Group != _settings.Group) _next = null;
        _settings = settings;
        _reducedMotion = reducedMotion;
        _drawnKey = default;
        Wake();
    }

    public void SetFrameRate(bool saveBattery)
    {
        var interval = saveBattery ? BatteryFrameMs : FrameMs;
        if (_timer.Interval != interval) _timer.Interval = interval;
    }

    public void SetMusic(bool playing, string song)
    {
        if (song != _song)
        {
            _song = song;
            _next = null;
            _meter.Restart();
        }
        _music = playing;
        Wake();
    }

    /// <summary>Paused, or a full-screen app is in front.</summary>
    public void SetSuppressed(bool suppressed)
    {
        if (_suppressed == suppressed) return;
        _suppressed = suppressed;
        Wake();
    }

    /// <summary>Show it for a few seconds without music (the Settings button).</summary>
    public void Preview()
    {
        _previewLeft = PreviewSeconds;
        if (_settings.Character == "random") _next = null; // every press shows another line-up
        _previewMood = (Mood)_rng.Next(3);
        Wake();
    }

    private bool Wanted => _settings.Enabled && !_suppressed && (_music || _previewLeft > 0);

    private void Wake()
    {
        if (_timer.Enabled || !Wanted) return;
        _ = Handle;
        _lastTickMs = Environment.TickCount64;
        _timer.Start();
    }

    private void Tick()
    {
        var now = Environment.TickCount64;
        var dt = Math.Clamp((now - _lastTickMs) / 1000f, 0.001f, 0.12f);
        _lastTickMs = now;
        _previewLeft = Math.Max(0, _previewLeft - dt);
        var beats = _audio.BeatCount;
        _clock.Advance(dt, beats);
        if (_music) _meter.Observe(dt, beats, _audio.Latest.Level);
        var drop = HeardDrop(now);

        Choose(now, drop);
        if (Place() is not { } place)
        {
            StepOff();
            return;
        }
        Choreograph(drop);
        if (now - _panelCheckedMs >= PanelCheckMs)
        {
            _panelCheckedMs = now;
            _panelOpen = ShellPanels.AnyOver(place.Bounds);
        }

        var show = Wanted && !_panelOpen && _next is not null && _next.SequenceEqual(_cast) && _routine is not null && Ready(_routine);
        // Gone quickly when a panel opens, unhurried otherwise
        var step = dt / (show ? 0.45f : _panelOpen ? 0.1f : 0.35f);
        _fade = Math.Clamp(_fade + (show ? step : -step), 0, 1);

        if (_fade <= 0)
        {
            HideNow();
            if (!Wanted)
            {
                StepOff();
                return;
            }
            if (_next is not null && !_next.SequenceEqual(_cast)) StepOn(_next, now);
            return;
        }
        Render(place, now);
    }

    private Mood MoodNow => _music ? _meter.Mood : _previewMood;

    /// <summary>A beat that stands out from the rest of the song.</summary>
    private bool HeardDrop(long now)
    {
        if (_audio.LastHit is not { } hit || hit.Id == _lastHitId) return false;
        var first = _lastHitId < 0;
        _lastHitId = hit.Id;
        if (first || !_music || !BurstPolicy.ShouldBurst("balanced", hit, now - _lastDropMs)) return false;
        _lastDropMs = now;
        return true;
    }

    /// <summary>Decide who should dance now.</summary>
    private void Choose(long now, bool drop)
    {
        if (_settings.Character is not ("auto" or "random"))
        {
            if (_next is not [var only] || only != _settings.Character) _next = [_settings.Character];
            return;
        }
        if (_music && !_meter.Ready) return; // hear a little of the song first
        if (_next is null)
        {
            if (!_music && _previewLeft <= 0) return;
            _next = _settings.Character == "random"
                ? Lineups.Pick(_settings.Group, MoodNow, false, _cast, _rng)
                : [_music ? Lineups.ForSong(_song, _meter.BeatsPerSecond) : DanceSheet.Fierce[0]];
            _castSinceMs = now;
            _castMood = MoodNow;
            return;
        }
        if (_settings.Character != "random" || _settings.Change != "beat" || !_music || now - _castSinceMs < CastMinMs) return;
        if (!drop && _castMood == _meter.Mood) return;
        _next = Lineups.Pick(_settings.Group, _meter.Mood, drop, _cast, _rng);
        _castSinceMs = now;
        _castMood = _meter.Mood;
    }

    /// <summary>A new routine every eight beats, sooner when the music changes.</summary>
    private void Choreograph(bool drop)
    {
        if (_routine is null) return;
        var beats = _clock.Beats;
        var danced = beats - _routineStart;
        if (_nextRoutine is null)
        {
            var changed = danced >= 4 && (drop || _routine.Mood != MoodNow);
            if (!changed && danced < Routine.Beats - 2) return;
            _nextRoutine = Routine.Next(_cast.Length, MoodNow, _routine, _rng);
            _switchAt = changed ? Math.Ceiling(beats / 2) * 2 : _routineStart + Routine.Beats;
            Fetch();
        }
        if (beats < _switchAt || !Ready(_nextRoutine)) return;
        _routine = _nextRoutine;
        _nextRoutine = null;
        _routineStart = Math.Floor(beats / 2) * 2;
        Fetch();
    }

    private void StepOn(string[] cast, long now)
    {
        _cast = cast;
        _castSinceMs = now;
        _clock.Restart();
        _routineStart = 0;
        _nextRoutine = null;
        _routine = Routine.Next(cast.Length, MoodNow, _routine, _rng);
        _placedFor = 0;
        _drawnKey = 0;
    }

    private void StepOff()
    {
        HideNow();
        _fade = 0;
        if (Wanted) return;
        _timer.Stop();
        _cast = [];
        _places = [];
        _placedFor = 0;
        _routine = _nextRoutine = null;
        if (!_music && _settings.Character == "random") _next = null;
        Fetch(); // nothing is needed any more, so this lets go of all pictures
        DanceLoader.Forget();
        _pixels = [];
    }

    /// <summary>Load the dances needed now and next, away from this thread, and drop the others.</summary>
    private void Fetch()
    {
        var needed = new HashSet<(string, string, int)>();
        foreach (var routine in new[] { _routine, _nextRoutine })
        {
            if (routine is null) continue;
            for (var i = 0; i < _places.Length; i++)
                needed.Add((_places[i].Character, routine.DanceOf(_places[i].Character, i), _places[i].Cell));
        }
        foreach (var key in _sheets.Keys.Where(k => !needed.Contains(k)).ToArray())
        {
            _sheets.Remove(key, out var old);
            old.Drop.Cancel();
        }
        foreach (var key in needed)
        {
            var (character, dance, cell) = key;
            if (_sheets.ContainsKey(key)) continue;
            var drop = new CancellationTokenSource();
            _sheets[key] = (DanceLoader.Load(character, dance, cell, drop.Token), drop);
        }
    }

    private bool Ready(Routine routine)
    {
        if (_places.Length == 0) return false;
        for (var i = 0; i < _places.Length; i++)
        {
            var p = _places[i];
            if (!_sheets.TryGetValue((p.Character, routine.DanceOf(p.Character, i), p.Cell), out var sheet) || !sheet.Load.IsCompleted) return false;
        }
        return true;
    }

    private readonly record struct Spot(Rectangle Bounds, PointF Feet);

    /// <summary>On the taskbar above the clock; in the bottom right corner when the taskbar is somewhere else.</summary>
    private Spot? Place()
    {
        if (Screen.PrimaryScreen is not { } screen) return null;
        var bar = FindWindow("Shell_TrayWnd", null);
        var dpi = bar != IntPtr.Zero && GetDpiForWindow(bar) is var d and > 0 ? d / 96f : 1f;
        var height = (_settings.Size switch { "small" => 100f, "large" => 185f, _ => 140f }) * dpi;
        if (_placedFor != height)
        {
            _placedFor = height;
            _places = Lineups.Arrange(_cast, height);
            Fetch();
        }

        float left = height / 2, right = height / 2, top = height;
        foreach (var p in _places)
        {
            left = Math.Max(left, p.Cell / 2f - p.X);
            right = Math.Max(right, p.Cell / 2f + p.X);
            top = Math.Max(top, p.Cell + p.Lift);
        }
        var area = screen.WorkingArea;
        var x = area.Right - right;
        var tray = bar == IntPtr.Zero ? IntPtr.Zero : FindWindowEx(bar, IntPtr.Zero, "TrayNotifyWnd", null);
        if (tray != IntPtr.Zero && GetWindowRect(tray, out var r) && r.Right - r.Left > 0 && r.Top >= area.Bottom - 1)
            x = Math.Min(x, (r.Left + r.Right) / 2f);
        var bounds = Rectangle.FromLTRB((int)MathF.Floor(x - left), (int)MathF.Floor(area.Bottom - top), (int)MathF.Ceiling(x + right), area.Bottom);
        return new Spot(bounds, new PointF(x - bounds.X, bounds.Height));
    }

    private void Render(Spot place, long now)
    {
        if (_routine is null) return;
        var ease = _fade * _fade * (3 - 2 * _fade);
        var opacity = (int)(ease * 255);
        var steps = new (int Frame, int Facing)[_places.Length];
        var hash = new HashCode();
        hash.Add(place.Bounds);
        hash.Add(opacity);
        hash.Add(_routine);
        for (var i = 0; i < steps.Length; i++)
        {
            steps[i] = _routine.At(_reducedMotion ? 0 : _clock.Beats, _places[i].Character, i, _places[i].X > 0 || steps.Length == 1);
            hash.Add(steps[i]);
        }
        var key = hash.ToHashCode();
        if (_shown && key == _drawnKey && now - _lastZOrderMs < 1000) return;
        _drawnKey = key;

        var (width, height) = (place.Bounds.Width, place.Bounds.Height);
        if (!_canvas.Ensure(place.Bounds.Size)) return;
        if (_pixels.Length != width * height) _pixels = new int[width * height];
        else Array.Clear(_pixels);
        for (var i = 0; i < steps.Length; i++)
        {
            var p = _places[i];
            if (!_sheets.TryGetValue((p.Character, _routine.DanceOf(p.Character, i), p.Cell), out var sheet)
                || !sheet.Load.IsCompletedSuccessfully || sheet.Load.Result is not { } dance) continue;
            // Rises from behind the taskbar's edge
            var rise = _reducedMotion ? 0 : (1 - ease) * p.Cell * 0.25f;
            dance.Draw(_pixels, width, height, new PointF(place.Feet.X + p.X, place.Feet.Y - p.Lift + rise), steps[i].Facing, steps[i].Frame);
        }
        _canvas.Write(_pixels);
        _canvas.Present(Handle, place.Bounds, (byte)opacity);

        if (!_shown || now - _lastZOrderMs >= 1000)
        {
            _ = SetWindowPos(Handle, new IntPtr(-1), 0, 0, 0, 0, SwpNoMove | SwpNoSize | SwpNoActivate);
            _lastZOrderMs = now;
        }
        if (_shown) return;
        _ = ShowWindow(Handle, SwShowNa);
        _shown = true;
    }

    private void HideNow()
    {
        if (!_shown) return;
        _shown = false;
        _ = ShowWindow(Handle, SwHide);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            _timer.Dispose();
            _canvas.Free();
        }
        base.Dispose(disposing);
    }

    private const uint SwpNoSize = 0x1;
    private const uint SwpNoMove = 0x2;
    private const uint SwpNoActivate = 0x10;
    private const int SwHide = 0;
    private const int SwShowNa = 8;

    [StructLayout(LayoutKind.Sequential)]
    private struct RECT { public int Left, Top, Right, Bottom; }

    [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hWnd, int command);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr FindWindow(string className, string? title);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string className, string? title);
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
    [DllImport("user32.dll")] private static extern uint GetDpiForWindow(IntPtr hWnd);
}

/// <summary>Finds the panels Windows itself opens: notification centre, quick settings, calendar, notifications, tray overflow.</summary>
public static class ShellPanels
{
    private static readonly Dictionary<uint, bool> KnownShell = [];

    private static readonly string[] PanelClasses =
        ["Windows.UI.Core.CoreWindow", "ControlCenterWindow", "TopLevelWindowForOverflowXamlIsland", "NotifyIconOverflowWindow"];

    /// <summary>One of them is open and overlaps this part of the screen. Call from the UI thread.</summary>
    public static bool AnyOver(Rectangle area)
    {
        // Looked up by class: EnumWindows leaves these panels out
        foreach (var name in PanelClasses)
        {
            var window = IntPtr.Zero;
            for (var i = 0; i < 100 && (window = FindWindowEx(IntPtr.Zero, window, name, null)) != IntPtr.Zero; i++)
            {
                if (IsOpenOver(window, area)) return true;
            }
        }
        return false;
    }

    private static bool IsOpenOver(IntPtr window, Rectangle area)
    {
        if (!IsWindowVisible(window) || !GetWindowRect(window, out var r)) return false;
        if (!Rectangle.FromLTRB(r.Left, r.Top, r.Right, r.Bottom).IntersectsWith(area)) return false;
        // Closed panels stay "visible" but cloaked
        if (DwmGetWindowAttribute(window, DwmwaCloaked, out var cloaked, sizeof(int)) == 0 && cloaked != 0) return false;
        return GetWindowThreadProcessId(window, out var process) != 0 && IsShell(process);
    }

    public static bool IsShellProcess(string name) =>
        name.ToLowerInvariant() is "shellexperiencehost" or "shellhost" or "explorer";

    private static bool IsShell(uint process)
    {
        if (KnownShell.TryGetValue(process, out var known)) return known;
        if (KnownShell.Count > 200) KnownShell.Clear(); // numbers get reused over time
        try
        {
            using var p = System.Diagnostics.Process.GetProcessById((int)process);
            return KnownShell[process] = IsShellProcess(p.ProcessName);
        }
        catch
        {
            return false; // it has just closed
        }
    }

    private const int DwmwaCloaked = 14;

    [StructLayout(LayoutKind.Sequential)]
    private struct RECT { public int Left, Top, Right, Bottom; }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string className, string? title);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr window, out RECT rect);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("dwmapi.dll")] private static extern int DwmGetWindowAttribute(IntPtr window, int attribute, out int value, int size);
}
