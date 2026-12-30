using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using GlassNotch.Host.Models;
using GlassNotch.Host.Services;

namespace GlassNotch.Host.UI;

/// <summary>
/// The audio-reactive effect around the island. A separate per-pixel-alpha (layered), click-through window
/// that sits directly behind the island: the island window is cut to its own shape and frosted, so anything
/// drawn "around" it has to live in a window of its own to stay crisp and see-through.
/// </summary>
public sealed class VisualizerWindow : Form
{
    private const int FrameMs = 31;        // ~32 fps: the standard rate (33 would wait for a third 15.6 ms step and run at 21)
    private const int SmoothFrameMs = 15;  // ~60 fps: plugged in or a desktop PC (WM_TIMER ticks in ~15.6 ms steps)
    private const int BatteryFrameMs = 46; // ~21 fps: saving battery
    private const int MaxSparks = 220;
    private const int MaxRipples = 6;

    private readonly NotchForm _notch;
    private readonly AudioLevelService _audio;
    private readonly System.Windows.Forms.Timer _timer = new() { Interval = FrameMs };
    private readonly Random _rng = new();
    private readonly List<Ripple> _ripples = [];
    private readonly List<Spark> _sparks = [];

    private VisualizerSettings _settings = new();
    // The template drawn now: the chosen one, or the current step when the effect cycles by itself
    private static readonly string[] CycleTemplates = ["halo", "ripple", "skirt", "sparks", "waves"];
    private string _activeTemplate = "halo";
    private long _lastSwitchMs;
    // Cross-fade between effects: the outgoing one swells outward and dissolves while the new one settles in
    private string? _outgoingTemplate;
    private long _transitionStartMs;
    private const float TransitionMs = 900f;
    /// <summary>Beat-triggered switches wait at least this long so each effect is seen.</summary>
    private const int BeatSwitchMinMs = 2000;
    private Color _accent = Color.FromArgb(56, 189, 248);
    // The island's live accent while dynamic colours run; wins over the saved accent until cleared
    private Color? _liveAccent;

    /// <summary>Follow the island's current (dynamic) accent, or go back to the saved one with null.</summary>
    public void SetLiveAccent(string? hex)
    {
        try { _liveAccent = string.IsNullOrWhiteSpace(hex) ? null : ColorTranslator.FromHtml(hex); }
        catch { _liveAccent = null; }
    }
    private float _fade;
    private float _phase;
    private float _sinceRipple = 1f;
    private float _sparkBudget;
    private long _lastTickMs;
    private long _lastZOrderMs;
    private bool _shown;

    private readonly EffectAnchor _anchor = new();
    private readonly LayeredCanvas _canvas = new();
    private readonly ScreenBurstWindow _burst = new();
    private bool _burstAllowed;
    private long _lastHitId;
    private long _lastBurstMs = -60_000;
    private bool _pcBusy;
    private float _kick;
    private string? _lastBurstStyle;

    private sealed class Ripple
    {
        public float Age;
        public float Power;
    }

    private sealed class Spark
    {
        public PointF Pos;
        public PointF Vel;
        public float Age;
        public float Life;
        public float Size;
    }

    public VisualizerWindow(NotchForm notch, AudioLevelService audio)
    {
        _notch = notch;
        _audio = audio;
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        Bounds = new Rectangle(-32000, -32000, 1, 1);
        _timer.Tick += (_, _) => RenderFrame();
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

    public void ApplySettings(VisualizerSettings settings, string accentHex, bool reducedMotion)
    {
        _burstAllowed = settings.Burst.Enabled && !reducedMotion;
        var cycleChanged = settings.Cycle != _settings.Cycle || settings.Template != _settings.Template;
        _settings = settings;
        if (cycleChanged)
        {
            var now = Environment.TickCount64;
            if (_shown && _activeTemplate != settings.Template && settings.Template != "off")
            {
                _outgoingTemplate = _activeTemplate;
                _transitionStartMs = now;
            }
            _activeTemplate = settings.Template;
            _lastSwitchMs = now;
        }
        try
        {
            _accent = ColorTranslator.FromHtml(accentHex);
        }
        catch
        {
            _accent = Color.FromArgb(56, 189, 248);
        }

        var on = settings.Template != "off";
        if (on)
        {
            _ = Handle; // make sure the native window exists before the first frame
            _lastTickMs = Environment.TickCount64;
            _timer.Start();
        }
        else
        {
            _timer.Stop();
            _burst.Stop();
            HideNow();
        }
    }

    /// <summary>A new song started: the song-synced cycle moves on.</summary>
    public void OnTrackChanged()
    {
        if (_settings.Cycle is { Enabled: true, Mode: "song" }) StepTemplate(Environment.TickCount64);
    }

    private void AdvanceCycle(long now, bool beat)
    {
        if (_settings.Cycle is not { Enabled: true } cycle || _settings.Template == "off") return;
        if (cycle.Mode == "timed" && now - _lastSwitchMs >= cycle.IntervalSec * 1000L) StepTemplate(now);
        else if (cycle.Mode == "beat" && beat && now - _lastSwitchMs >= BeatSwitchMinMs) StepTemplate(now);
    }

    private void StepTemplate(long now)
    {
        var i = Array.IndexOf(CycleTemplates, _activeTemplate);
        _outgoingTemplate = _activeTemplate;
        _transitionStartMs = now;
        _activeTemplate = CycleTemplates[(i + 1) % CycleTemplates.Length];
        _lastSwitchMs = now;
    }

    private float IntensityFactor => _settings.Intensity switch
    {
        "subtle" => 0.6f,
        "bold" => 1.45f,
        _ => 1f,
    };

    private void RenderFrame()
    {
        var now = Environment.TickCount64;
        var dt = Math.Clamp((now - _lastTickMs) / 1000f, 0.001f, 0.1f);
        _lastTickMs = now;

        var frame = _audio.Latest;
        AdvanceCycle(now, frame.Beat);
        var hasIsland = _notch.TryGetIslandGeometry(out var island);
        (var allowed, island) = _anchor.Update(hasIsland && _notch.VisualizerAllowed, _notch.OutlineSettling, island);

        TickBurst(now, dt, allowed, island);

        // Fade in when there's sound, out when it stops (or the island opens / hides)
        var target = allowed && frame.Level > 0.015f ? 1f : 0f;
        _fade += (target - _fade) * Math.Min(1f, dt * (target > _fade ? 6f : 3f));
        _phase += dt * (2.2f + frame.Level * 6f);

        if (!hasIsland || (_fade < 0.01f && _sparks.Count == 0 && _ripples.Count == 0))
        {
            _ripples.Clear();
            _sparks.Clear();
            HideNow();
            return;
        }

        var dpi = _notch.DeviceDpi > 0 ? _notch.DeviceDpi / 96f : 1f;
        var mx = (int)(170 * dpi);
        var my = (int)(96 * dpi);
        var bounds = Rectangle.Inflate(island.Row, mx, my);
        if (!_canvas.Ensure(bounds.Size) || _canvas.Bitmap is not { } bitmap) return;

        using (var g = Graphics.FromImage(bitmap))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.CompositingMode = CompositingMode.SourceCopy;
            g.Clear(Color.Transparent);
            g.CompositingMode = CompositingMode.SourceOver;

            // Island geometry in canvas coordinates
            var pill = new RectangleF(island.Pill.X - bounds.X, island.Pill.Y - bounds.Y, island.Pill.Width, island.Pill.Height);
            var row = new RectangleF(island.Row.X - bounds.X, island.Row.Y - bounds.Y, island.Row.Width, island.Row.Height);
            // The screen edge the island hangs from (top, or the taskbar-side bottom when it sits low)
            var work = Screen.FromRectangle(island.Pill).WorkingArea;
            // Clamped to this canvas, so a floating island's ribbons still curve toward the edge without being cut off
            var edgeY = Math.Clamp((island.GrowsUp ? work.Bottom : work.Top) - bounds.Y, 1, bounds.Height - 1);
            var ctx = new DrawContext(g, pill, row, island.Radius, island.Docked, island.GrowsUp, dpi, frame, IntensityFactor * _fade, dt, edgeY);

            var t = _outgoingTemplate is null ? 1f : Math.Clamp((now - _transitionStartMs) / TransitionMs, 0f, 1f);
            if (_outgoingTemplate is { } outgoing && t < 1f && outgoing != _activeTemplate)
            {
                // Ease out: the old effect grows a little and fades, like it is blown away from the island
                var fadeOut = 1f - EaseInOut(Math.Min(1f, t * 1.4f));
                DrawTemplateScaled(outgoing, ctx with { Strength = ctx.Strength * fadeOut }, 1f + 0.10f * EaseInOut(t));
            }
            else if (_outgoingTemplate is not null)
            {
                _outgoingTemplate = null;
                _ripples.Clear();
                _sparks.Clear();
            }

            // Ease in with a small spring overshoot: the new effect gathers in from slightly inside the island
            var fadeIn = EaseInOut(Math.Clamp((t - 0.15f) / 0.85f, 0f, 1f));
            DrawTemplateScaled(_activeTemplate, ctx with { Strength = ctx.Strength * fadeIn }, (t >= 1f ? 1f : Spring(t)) * (1f + 0.12f * _kick));
        }

        _canvas.Present(Handle, bounds, 255);
        if (!_shown || now - _lastZOrderMs > 500)
        {
            // Directly behind the island, above everything else
            _ = SetWindowPos(Handle, _notch.Handle, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            _lastZOrderMs = now;
        }
        if (!_shown)
        {
            _ = ShowWindow(Handle, SW_SHOWNA);
            _shown = true;
        }
    }

    /// <summary>Heavy hits reach out over the whole screen, and the effect around the island jumps with them.</summary>
    private void TickBurst(long now, float dt, bool allowed, NotchForm.IslandGeometry island)
    {
        _kick *= MathF.Exp(-dt * 5f);
        _burst.Tick(now);
        var hit = _audio.LastHit;
        if (hit is null || hit.Id == _lastHitId) return;
        _lastHitId = hit.Id;
        if (_burstAllowed && !_pcBusy && allowed && !_burst.IsPlaying && BurstPolicy.ShouldBurst(_settings.Burst.Frequency, hit, now - _lastBurstMs)) PlayBurst(now, island);
    }

    /// <summary>Show the burst once now (the Settings preview button).</summary>
    public void PreviewBurst()
    {
        if (_settings.Template != "off" && _notch.TryGetIslandGeometry(out var island)) PlayBurst(Environment.TickCount64, island);
    }

    private void PlayBurst(long now, NotchForm.IslandGeometry island)
    {
        _lastBurstMs = now;
        _kick = 1f;
        var dpi = _notch.DeviceDpi > 0 ? _notch.DeviceDpi / 96f : 1f;
        _lastBurstStyle = ScreenBurstWindow.PickStyle(_settings.Burst.Style, _lastBurstStyle, _rng);
        _burst.Play(_lastBurstStyle, island.Pill, Accent(1f, 0.2f), IntensityFactor, dpi, _audio.Latest.Bands, now, _notch.Handle);
    }

    /// <summary>Spend frames where power is free, save them where it is not.</summary>
    public void SetFrameRate(bool onBattery, bool saveBattery, bool smooth, bool pcBusy)
    {
        _pcBusy = pcBusy; // no whole-screen bursts either: they would slow everything down further
        var interval = FrameInterval(onBattery, saveBattery, smooth && !pcBusy);
        if (_timer.Interval != interval) _timer.Interval = interval;
    }

    public static int FrameInterval(bool onBattery, bool saveBattery, bool smooth) =>
        onBattery ? (saveBattery ? BatteryFrameMs : FrameMs) : smooth ? SmoothFrameMs : FrameMs;

    private static float EaseInOut(float x) => x * x * (3f - 2f * x);

    /// <summary>Damped spring from 0.86 to 1 with a light overshoot.</summary>
    private static float Spring(float t) => 1f - 0.14f * MathF.Exp(-6f * t) * MathF.Cos(9f * t);

    private void DrawTemplateScaled(string template, DrawContext ctx, float scale)
    {
        if (ctx.Strength <= 0.01f) return;
        var g = ctx.G;
        var state = g.Save();
        if (MathF.Abs(scale - 1f) > 0.002f)
        {
            // Scale around the island's centre so the effect breathes in and out of it
            var cx = ctx.Pill.X + ctx.Pill.Width / 2f;
            var cy = ctx.Pill.Y + ctx.Pill.Height / 2f;
            g.TranslateTransform(cx, cy);
            g.ScaleTransform(scale, scale);
            g.TranslateTransform(-cx, -cy);
        }
        switch (template)
        {
            case "halo": DrawHalo(ctx); break;
            case "ripple": DrawRipples(ctx); break;
            case "skirt": DrawSkirt(ctx); break;
            case "sparks": DrawSparks(ctx); break;
            case "waves": DrawWaves(ctx); break;
        }
        g.Restore(state);
    }

    private readonly record struct DrawContext(
        Graphics G, RectangleF Pill, RectangleF Row, float Radius, bool Docked, bool GrowsUp, float Dpi,
        AudioFrame Audio, float Strength, float Dt, float EdgeY);

    private Color Accent(float alpha01, float lighten = 0f)
    {
        var a = (int)Math.Clamp(alpha01 * 255f, 0f, 255f);
        int Mix(int c) => (int)(c + (255 - c) * lighten);
        var baseColor = _liveAccent ?? _accent;
        return Color.FromArgb(a, Mix(baseColor.R), Mix(baseColor.G), Mix(baseColor.B));
    }

    private static GraphicsPath IslandPath(RectangleF r, float radius, bool docked, bool growsUp)
    {
        var path = new GraphicsPath();
        var d = Math.Max(1f, Math.Min(Math.Min(r.Width, r.Height), radius * 2f));
        var flatTop = docked && !growsUp;
        var flatBottom = docked && growsUp;
        if (flatTop) path.AddLine(r.Left, r.Top, r.Right, r.Top);
        else
        {
            path.AddArc(r.Left, r.Top, d, d, 180, 90);
            path.AddArc(r.Right - d, r.Top, d, d, 270, 90);
        }
        if (flatBottom)
        {
            path.AddLine(r.Right, r.Bottom, r.Left, r.Bottom);
        }
        else
        {
            path.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
            path.AddArc(r.Left, r.Bottom - d, d, d, 90, 90);
        }
        path.CloseFigure();
        return path;
    }

    private void DrawHalo(DrawContext c)
    {
        var a = c.Audio;
        var strength = (0.25f + a.Bass * 0.95f + a.Level * 0.25f) * c.Strength;
        // Many thin rings, each wider than the spacing between them, so they blend into one smooth glow
        const int Rings = 20;
        var step = (1.1f + a.Bass * 1.7f) * c.Dpi;
        for (var i = Rings; i >= 1; i--)
        {
            var grow = i * step;
            var alpha = strength * 0.085f * MathF.Pow(1f - i / (Rings + 1f), 1.8f);
            using var path = IslandPath(RectangleF.Inflate(c.Pill, grow, grow), c.Radius + grow, c.Docked, c.GrowsUp);
            using var pen = new Pen(Accent(alpha), step * 2.4f);
            c.G.DrawPath(pen, path);
        }
        using var rimPath = IslandPath(RectangleF.Inflate(c.Pill, 1.2f * c.Dpi, 1.2f * c.Dpi), c.Radius + c.Dpi, c.Docked, c.GrowsUp);
        using var rim = new Pen(Accent(Math.Min(1f, strength * 0.75f), 0.35f), 1.6f * c.Dpi);
        c.G.DrawPath(rim, rimPath);
    }

    private void DrawRipples(DrawContext c)
    {
        var a = c.Audio;
        // Kicks spawn a ring; sustained heavy bass keeps them coming even when the beat detector is unsure
        _sinceRipple += c.Dt;
        var heavyBass = a.Bass > 0.5f && _sinceRipple > 0.42f;
        if ((a.Beat || heavyBass) && _sinceRipple > 0.16f && _ripples.Count < MaxRipples && c.Strength > 0.05f)
        {
            _ripples.Add(new Ripple { Power = 0.55f + a.Bass * 0.6f });
            _sinceRipple = 0;
        }

        // A faint resting rim so the template is visible between kicks
        using (var restPath = IslandPath(RectangleF.Inflate(c.Pill, 2f * c.Dpi, 2f * c.Dpi), c.Radius + 2f * c.Dpi, c.Docked, c.GrowsUp))
        using (var rest = new Pen(Accent((0.12f + a.Level * 0.25f) * c.Strength), 1.5f * c.Dpi))
        {
            c.G.DrawPath(rest, restPath);
        }

        const float Life = 1.15f;
        for (var i = _ripples.Count - 1; i >= 0; i--)
        {
            var r = _ripples[i];
            r.Age += c.Dt;
            if (r.Age >= Life) { _ripples.RemoveAt(i); continue; }
            var t = r.Age / Life;
            var ease = 1f - MathF.Pow(1f - t, 3f);
            var grow = (4f + ease * 74f * r.Power) * c.Dpi;
            var alpha = MathF.Pow(1f - t, 1.5f) * 0.85f * r.Power * Math.Max(c.Strength, 0.35f);
            using var path = IslandPath(RectangleF.Inflate(c.Pill, grow, grow), c.Radius + grow, c.Docked, c.GrowsUp);
            using var pen = new Pen(Accent(alpha, 0.15f), (2.6f - 1.6f * t) * c.Dpi);
            c.G.DrawPath(pen, path);
        }
    }

    /// <summary>Bars all the way round the island, each pointing straight out: a full circle around the orb.</summary>
    private void DrawSkirt(DrawContext c)
    {
        var gap = 6f * c.Dpi;
        var barW = 3.4f * c.Dpi;
        var island = c.Row.Width > c.Pill.Width ? c.Row : c.Pill;
        // Against the screen edge the island has no far side: its flanks simply run on past the edge
        var ring = RectangleF.Inflate(island, gap, gap);
        var limit = island;
        if (c.Docked) ring = c.GrowsUp ? ring with { Height = ring.Height + c.Radius * 2 } : new RectangleF(ring.X, ring.Y - c.Radius * 2, ring.Width, ring.Height + c.Radius * 2);

        var radius = c.Radius + gap;
        var total = OutlinePath.Length(ring, radius);
        var bars = Math.Max(24, (int)(total / (6.4f * c.Dpi)) / 2 * 2);
        // Bass swells on the open side, treble meets on the side towards the screen edge
        var corner = Math.Min(radius, Math.Min(ring.Width, ring.Height) / 2f);
        var topMiddle = (ring.Width - 2 * corner) / 2f;
        var strength = Math.Min(1.4f, 0.4f + c.Strength);
        var shown = Math.Clamp(c.Strength * 1.6f, 0f, 1f);
        var root = Math.Min(1f, 0.9f * Math.Max(c.Strength, 0.2f));

        for (var i = 0; i < bars; i++)
        {
            var spot = OutlinePath.At(ring, radius, topMiddle + (i + 0.5f) * total / bars);
            if (c.Docked && (c.GrowsUp ? spot.Feet.Y > limit.Bottom : spot.Feet.Y < limit.Top)) continue;

            var fromTop = 1f - Math.Abs((i + 0.5f) / bars * 2f - 1f); // 0 at the top middle, 1 at the bottom middle
            var d = c.GrowsUp ? fromTop : 1f - fromTop;
            var band = Math.Clamp((int)(d * (AudioFrame.BandCount - 1) + 0.5f), 0, AudioFrame.BandCount - 1);
            var length = (0.6f + c.Audio.Bands[band] * 42f * strength) * c.Dpi * shown;
            // A bar that would leave the screen stops short, so its round tip stays in view
            var towardsEdge = c.GrowsUp ? spot.Up.Y : -spot.Up.Y;
            if (towardsEdge > 0.05f)
            {
                var room = Math.Abs(c.EdgeY - spot.Feet.Y) / towardsEdge - barW / 2f;
                length = Math.Min(length, Math.Max(0.6f, room));
            }

            length = Math.Max(length, 0.3f); // a gradient needs two different ends
            var tip = new PointF(spot.Feet.X + spot.Up.X * length, spot.Feet.Y + spot.Up.Y * length);
            // Flipped tiling keeps the bright start colour off the round tip, which lies just past the gradient
            using var brush = new LinearGradientBrush(spot.Feet, tip, Accent(root * shown, 0.25f), Accent(root * 0.6f * shown)) { WrapMode = WrapMode.TileFlipXY };
            using var pen = new Pen(brush, barW) { StartCap = LineCap.Round, EndCap = LineCap.Round };
            c.G.DrawLine(pen, spot.Feet, tip);
        }
    }

    private void DrawSparks(DrawContext c)
    {
        var a = c.Audio;
        // A burst on each kick plus a light trickle with loudness
        _sparkBudget += a.Level * 70f * c.Dt * Math.Min(1f, c.Strength);
        var spawn = (a.Beat ? 12 : 0) + (int)_sparkBudget;
        _sparkBudget -= (int)_sparkBudget;
        for (var i = 0; i < spawn && _sparks.Count < MaxSparks && c.Strength > 0.05f; i++) _sparks.Add(NewSpark(c));

        for (var i = _sparks.Count - 1; i >= 0; i--)
        {
            var s = _sparks[i];
            s.Age += c.Dt;
            if (s.Age >= s.Life) { _sparks.RemoveAt(i); continue; }
            s.Pos = new PointF(s.Pos.X + s.Vel.X * c.Dt, s.Pos.Y + s.Vel.Y * c.Dt);
            s.Vel = new PointF(s.Vel.X * 0.965f, s.Vel.Y * 0.965f);
            var t = s.Age / s.Life;
            var alpha = (1f - t) * Math.Max(c.Strength, 0.3f);
            var size = s.Size * (1f - t * 0.4f);
            using (var glow = new SolidBrush(Accent(alpha * 0.22f)))
            {
                c.G.FillEllipse(glow, s.Pos.X - size * 2.2f, s.Pos.Y - size * 2.2f, size * 4.4f, size * 4.4f);
            }
            using var core = new SolidBrush(Accent(alpha, 0.55f));
            c.G.FillEllipse(core, s.Pos.X - size / 2f, s.Pos.Y - size / 2f, size, size);
        }
    }

    private Spark NewSpark(DrawContext c)
    {
        var p = c.Pill;
        // Pick a point on the outline, weighted by edge length; skip the edge glued to the screen
        var skipTop = c.Docked && !c.GrowsUp;
        var skipBottom = c.Docked && c.GrowsUp;
        var top = skipTop ? 0f : p.Width;
        var bottom = skipBottom ? 0f : p.Width;
        var total = top + bottom + p.Height * 2f;
        var pick = (float)_rng.NextDouble() * total;
        PointF pos, normal;
        if (pick < bottom) { pos = new PointF(p.Left + pick, p.Bottom); normal = new PointF(0, 1); }
        else if ((pick -= bottom) < top) { pos = new PointF(p.Left + pick, p.Top); normal = new PointF(0, -1); }
        else if ((pick -= top) < p.Height) { pos = new PointF(p.Left, p.Top + pick); normal = new PointF(-1, 0); }
        else { pos = new PointF(p.Right, p.Top + pick - p.Height); normal = new PointF(1, 0); }

        var speed = (60f + (float)_rng.NextDouble() * 120f) * c.Dpi * (0.7f + c.Audio.Bass * 0.8f);
        var tangent = ((float)_rng.NextDouble() - 0.5f) * 0.9f;
        var vel = new PointF((normal.X + normal.Y * tangent) * speed, (normal.Y + normal.X * tangent) * speed);
        return new Spark
        {
            Pos = pos,
            Vel = vel,
            Life = 0.5f + (float)_rng.NextDouble() * 0.6f,
            Size = (1.3f + (float)_rng.NextDouble() * 2f) * c.Dpi,
        };
    }

    private void DrawWaves(DrawContext c)
    {
        var a = c.Audio;
        var cy = c.Pill.Top + c.Pill.Height / 2f;
        var length = 155f * c.Dpi;
        var amp = (3f + (a.Mid * 0.6f + a.Treble * 0.4f + a.Bass * 0.35f) * 17f) * c.Dpi * Math.Min(1.4f, c.Strength + 0.2f);
        (float Freq, float Speed, float Alpha, float Width)[] lines =
        [
            (0.045f, 1f, 0.85f, 2.2f),
            (0.072f, -1.4f, 0.5f, 1.6f),
            (0.11f, 1.9f, 0.3f, 1.1f),
        ];

        foreach (var side in new[] { -1, 1 })
        {
            var startX = side < 0 ? c.Row.Left - 4f * c.Dpi : c.Row.Right + 4f * c.Dpi;
            foreach (var (freq, speed, alpha, width) in lines)
            {
                var pts = new List<PointF>();
                for (var d = 0f; d <= length; d += 3f * c.Dpi)
                {
                    var u = d / length;
                    var env = MathF.Pow(1f - u, 1.4f) * MathF.Min(1f, u * 10f + 0.25f);
                    // The ribbon leaves the island's middle and lands on the screen edge it hangs from
                    var bend = u * u * (3f - 2f * u);
                    var baseY = cy + (c.EdgeY - cy) * bend;
                    var y = baseY + MathF.Sin(d / c.Dpi * freq + _phase * speed) * amp * env;
                    pts.Add(new PointF(startX + side * d, y));
                }
                if (pts.Count < 2) continue;
                using var pen = new Pen(Accent(alpha * Math.Min(1f, c.Strength), 0.2f), width * c.Dpi)
                {
                    StartCap = LineCap.Round,
                    EndCap = LineCap.Round,
                    LineJoin = LineJoin.Round,
                };
                c.G.DrawCurve(pen, pts.ToArray(), 0.4f);
            }
        }
    }

    private void HideNow()
    {
        if (!_shown || !IsHandleCreated) return;
        _ = ShowWindow(Handle, SW_HIDE);
        _shown = false;
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            _timer.Dispose();
            _burst.Dispose();
        }
        _canvas.Free();
        base.Dispose(disposing);
    }

    private const int SW_HIDE = 0;
    private const int SW_SHOWNA = 8;
    private const uint SWP_NOSIZE = 0x0001;
    private const uint SWP_NOMOVE = 0x0002;
    private const uint SWP_NOACTIVATE = 0x0010;

    [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint uFlags);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
}
