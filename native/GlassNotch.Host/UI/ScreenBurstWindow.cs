using System.Drawing;
using System.Runtime.InteropServices;

namespace GlassNotch.Host.UI;

/// <summary>
/// A brief whole-screen answer to a heavy beat, in one of several styles. Click-through, never activates, and
/// exists on screen only while it plays.
/// </summary>
public sealed class ScreenBurstWindow : Form
{
    /// <summary>Every effect, in the order Settings lists them.</summary>
    public static readonly string[] Styles = ["wave", "edges", "echo", "skyline", "sweep", "sparks"];

    private const int Levels = 1024;
    private const int SparkCount = 110;

    private readonly LayeredCanvas _canvas = new();
    private readonly uint[] _palette = new uint[256];
    private readonly float[] _profile = new float[Levels + 1];
    private readonly Random _rng = new();
    private readonly List<Spark> _sparks = [];
    private int[] _pixels = [];
    private float[] _bands = [];
    private Rectangle _screen;
    private Rectangle _origin;
    private string _style = "wave";
    private bool _mirrored;
    private float _strength;
    private float _dpi = 1f;
    private long _startMs;
    private long _lastFrameMs;
    private bool _playing;
    private long _endedMs;
    private const int KeepMs = 20_000;

    private readonly record struct Spark(PointF From, PointF To, float Size, float Delay, float Life);

    private delegate void RowPainter(int y, Span<int> row);

    public ScreenBurstWindow()
    {
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        Bounds = new Rectangle(-32000, -32000, 1, 1);
    }

    public bool IsPlaying => _playing;

    /// <summary>The style to play for a setting: itself, or for "random" any effect except the one just seen.</summary>
    public static string PickStyle(string setting, string? last, Random rng)
    {
        if (setting != "random") return Array.IndexOf(Styles, setting) >= 0 ? setting : Styles[0];
        var others = Styles.Where(s => s != last).ToArray();
        return others[rng.Next(others.Length)];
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

    private static float DurationMs(string style) => style switch
    {
        "edges" => 950f,
        "echo" => 1500f,
        "skyline" => 1200f,
        "sweep" => 1000f,
        "sparks" => 1500f,
        _ => 1300f,
    };

    public void Play(string style, Rectangle island, Color color, float intensity, float dpi, float[] bands, long now, IntPtr behind)
    {
        var screen = Screen.FromRectangle(island).Bounds;
        // One row short of the screen, so Windows never takes it for a full-screen app
        _screen = new Rectangle(screen.X, screen.Y, screen.Width, screen.Height - 1);
        _origin = island;
        _style = style;
        _strength = intensity;
        _dpi = dpi;
        _bands = bands;
        _mirrored = _rng.Next(2) == 0;
        _startMs = now;
        _lastFrameMs = 0;
        if (!_canvas.Ensure(_screen.Size)) return;
        if (_pixels.Length != _screen.Width * _screen.Height) _pixels = new int[_screen.Width * _screen.Height];

        // Premultiplied colours for every opacity
        for (var a = 0; a < 256; a++)
        {
            _palette[a] = (uint)a << 24 | (uint)(color.R * a / 255) << 16 | (uint)(color.G * a / 255) << 8 | (uint)(color.B * a / 255);
        }
        if (style == "edges")
        {
            DrawEdges();
            _canvas.Write(_pixels);
        }
        else if (style == "sparks")
        {
            ThrowSparks();
        }
        _playing = true;
        Tick(now);
        _ = SetWindowPos(Handle, behind, 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010 | 0x0040); // NOSIZE | NOMOVE | NOACTIVATE | SHOWWINDOW
    }

    /// <summary>Draw the next frame; driven by the visualizer's own timer.</summary>
    public void Tick(long now)
    {
        if (!_playing)
        {
            // Several megabytes per screen: kept while bursts follow each other, given back when they stop
            if (_pixels.Length > 0 && now - _endedMs > KeepMs) Release();
            return;
        }
        var t = (now - _startMs) / DurationMs(_style);
        if (t >= 1f)
        {
            End();
            _endedMs = now;
            return;
        }
        if (_style == "edges")
        {
            _canvas.Present(Handle, _screen, (byte)Math.Clamp(255f * Thump(t), 0f, 255f));
            return;
        }
        // Soft shapes this large look just as smooth at 30 fps
        if (now - _lastFrameMs < 28) return;
        _lastFrameMs = now;
        switch (_style)
        {
            case "echo": DrawEcho(t); break;
            case "skyline": DrawSkyline(t); break;
            case "sweep": DrawSweep(t); break;
            case "sparks": DrawSparks(t); break;
            default: DrawWave(t); break;
        }
        _canvas.Write(_pixels);
        _canvas.Present(Handle, _screen, 255);
    }

    public void Stop()
    {
        if (_playing) End();
        Release();
    }

    private void End()
    {
        _playing = false;
        Hide();
        _ = ShowWindow(Handle, 0);
        _sparks.Clear();
    }

    private void Release()
    {
        _canvas.Free();
        _pixels = [];
    }

    /// <summary>Two pulses, strong then soft, like a phone's haptic tap.</summary>
    public static float Thump(float t)
    {
        static float Pulse(float x, float attack, float decay) =>
            x <= 0f ? 0f : x < attack ? x / attack : MathF.Exp(-(x - attack) / decay);
        var value = Math.Max(Pulse(t, 0.07f, 0.11f), 0.6f * Pulse(t - 0.27f, 0.07f, 0.17f));
        return value * Math.Clamp((1f - t) * 5f, 0f, 1f);
    }

    private PointF Origin => new(_origin.X + _origin.Width / 2f - _screen.X, _origin.Y + _origin.Height / 2f - _screen.Y);

    /// <summary>Distance from the island to the farthest corner.</summary>
    private float Reach
    {
        get
        {
            var o = Origin;
            return MathF.Sqrt(MathF.Pow(Math.Max(o.X, _screen.Width - o.X), 2) + MathF.Pow(Math.Max(o.Y, _screen.Height - o.Y), 2));
        }
    }

    /// <summary>A band with a crisp front and a long soft tail rolling out of the island.</summary>
    private void DrawWave(float t)
    {
        var lead = 26f * _dpi;
        var tail = 240f * _dpi;
        var front = _origin.Height / 2f + (1f - MathF.Pow(1f - t, 2.2f)) * (Reach + tail * 0.4f);
        var alpha = 255f * 0.34f * _strength * MathF.Pow(1f - t, 1.1f) * Math.Min(1f, t * 14f);
        PaintRadial(Math.Max(0f, front - tail), front + lead, d =>
        {
            var x = Math.Clamp(d > front ? 1f - (d - front) / lead : 1f - (front - d) / tail, 0f, 1f);
            return alpha * (d > front ? x * x * (3f - 2f * x) : x * x * x);
        });
    }

    /// <summary>Four fine rings following each other, each fainter than the last, like an echo.</summary>
    private void DrawEcho(float t)
    {
        const int Rings = 4;
        const float Gap = 0.11f;
        var half = 15f * _dpi;
        Span<float> fronts = stackalloc float[Rings];
        Span<float> alphas = stackalloc float[Rings];
        var near = float.MaxValue;
        var far = 0f;
        for (var i = 0; i < Rings; i++)
        {
            var u = (t - i * Gap) / (1f - (Rings - 1) * Gap);
            if (u is <= 0f or >= 1f) continue;
            fronts[i] = _origin.Height / 2f + (1f - MathF.Pow(1f - u, 1.8f)) * Reach;
            alphas[i] = 255f * 0.55f * _strength * MathF.Pow(1f - u, 1.2f) * Math.Min(1f, u * 12f) * (1f - i * 0.2f);
            near = Math.Min(near, fronts[i]);
            far = Math.Max(far, fronts[i]);
        }
        if (far <= 0f) { Array.Clear(_pixels); return; }
        var f = fronts.ToArray();
        var a = alphas.ToArray();
        PaintRadial(Math.Max(0f, near - half), far + half, d =>
        {
            var sum = 0f;
            for (var i = 0; i < Rings; i++)
            {
                var x = 1f - MathF.Abs(d - f[i]) / half;
                if (a[i] > 0f && x > 0f) sum += a[i] * x * x;
            }
            return sum;
        });
    }

    /// <summary>The song's own spectrum hanging from the top edge, bass in the middle, clear of the taskbar and the work below.</summary>
    private void DrawSkyline(float t)
    {
        const int Bars = 56;
        var w = _screen.Width;
        var h = _screen.Height;
        var slot = w / (float)Bars;
        var lengths = new float[Bars];
        for (var i = 0; i < Bars; i++)
        {
            var d = MathF.Abs(i - (Bars - 1) / 2f) / ((Bars - 1) / 2f);
            var band = _bands.Length == 0 ? 0.6f : _bands[Math.Min(_bands.Length - 1, (int)(d * _bands.Length))];
            // The middle jumps first and the rest follows outward
            var u = Math.Clamp((t - d * 0.18f) / 0.82f, 0f, 1f);
            var grow = u < 0.16f ? MathF.Sin(u / 0.16f * MathF.PI / 2f) : MathF.Pow(1f - (u - 0.16f) / 0.84f, 2f);
            lengths[i] = (0.07f + 0.23f * band) * h * grow;
        }
        var alpha = 255f * 0.5f * _strength * Math.Min(1f, (1f - t) * 4f);
        PaintRows((y, row) =>
        {
            var down = y + 1;
            for (var i = 0; i < Bars; i++)
            {
                if (down >= lengths[i]) continue;
                var x = down / lengths[i];
                var color = Shade(alpha * (1f - x) * (1f - x * 0.35f), i, y / 2);
                var from = (int)(i * slot + slot * 0.16f);
                row[from..Math.Min(w, (int)((i + 1) * slot - slot * 0.16f))].Fill(color);
            }
        });
    }

    /// <summary>A slanted sheet of light gliding across the glass, with a thinner one behind it.</summary>
    private void DrawSweep(float t)
    {
        var w = _screen.Width;
        var h = _screen.Height;
        var slant = h * 0.45f;
        var wide = 210f * _dpi;
        var thin = 46f * _dpi;
        var gap = 250f * _dpi;
        var ease = t * t * (3f - 2f * t);
        var head = -wide + (w + slant + wide * 2f + gap) * ease;
        var alpha = 255f * 0.36f * _strength * MathF.Sin(MathF.PI * Math.Clamp(t, 0f, 1f));
        PaintRows((y, row) =>
        {
            var centre = head - slant * y / h;
            Band(row, centre, wide, alpha, y);
            Band(row, centre - gap, thin, alpha * 0.8f, y);
        });

        void Band(Span<int> row, float centre, float half, float strength, int y)
        {
            var from = Math.Max(0, (int)(centre - half)) & ~1;
            var to = Math.Min(w - 1, (int)(centre + half));
            for (var x = from; x <= to; x += 2)
            {
                var k = Math.Max(0f, 1f - MathF.Abs(x - centre) / half);
                var color = Shade(strength * k * k * (3f - 2f * k), x / 2, y / 2);
                var at = _mirrored ? w - 2 - x : x;
                if (at < 0) continue;
                row[at] = color;
                if (at + 1 < w) row[at + 1] = color;
            }
        }
    }

    private void ThrowSparks()
    {
        _sparks.Clear();
        var o = Origin;
        for (var i = 0; i < SparkCount; i++)
        {
            // Aimed at points all over the screen, so the shower fills it wherever the island sits
            var to = new PointF((float)_rng.NextDouble() * _screen.Width, (float)_rng.NextDouble() * _screen.Height);
            var from = new PointF(o.X + ((float)_rng.NextDouble() - 0.5f) * _origin.Width * 0.9f, o.Y);
            _sparks.Add(new Spark(from, to, (1.6f + (float)_rng.NextDouble() * 2.6f) * _dpi, (float)_rng.NextDouble() * 0.12f, 0.6f + (float)_rng.NextDouble() * 0.28f));
        }
    }

    /// <summary>Glowing sparks thrown out of the island over the whole screen, slowing down and sinking as they fade.</summary>
    private void DrawSparks(float t)
    {
        const int Tail = 20;
        Array.Clear(_pixels);
        foreach (var s in _sparks)
        {
            for (var k = Tail; k >= 0; k--)
            {
                var u = (t - s.Delay - k * 0.0032f) / s.Life;
                if (u is <= 0f or >= 1f) continue;
                var go = 1f - MathF.Pow(1f - u, 2.6f);
                var x = s.From.X + (s.To.X - s.From.X) * go;
                var y = s.From.Y + (s.To.Y - s.From.Y) * go + 70f * _dpi * u * u;
                var fade = (1f - u) * (1f - k / (Tail + 1f));
                Glow(x, y, s.Size * (k == 0 ? 3.4f : 2.4f - 1.4f * k / Tail), 255f * Math.Min(1f, 0.85f * _strength) * fade);
            }
        }
    }

    private void Glow(float cx, float cy, float radius, float alpha)
    {
        var w = _screen.Width;
        var h = _screen.Height;
        for (var y = Math.Max(0, (int)(cy - radius)); y <= Math.Min(h - 1, (int)(cy + radius)); y++)
        {
            for (var x = Math.Max(0, (int)(cx - radius)); x <= Math.Min(w - 1, (int)(cx + radius)); x++)
            {
                var d2 = ((x - cx) * (x - cx) + (y - cy) * (y - cy)) / (radius * radius);
                if (d2 >= 1f) continue;
                var a = (uint)Math.Clamp(alpha * (1f - d2) * (1f - d2), 0f, 255f);
                ref var pixel = ref _pixels[y * w + x];
                if (a > (uint)pixel >> 24) pixel = unchecked((int)_palette[a]);
            }
        }
    }

    private void DrawEdges()
    {
        var w = _screen.Width;
        var h = _screen.Height;
        var depth = 120f * _dpi;
        var alpha = 255f * 0.62f * Math.Min(1.45f, _strength);
        PaintRows((y, row) =>
        {
            var v = Math.Max(0f, 1f - Math.Min(y, h - 1 - y) / depth);
            for (var x = 0; x < w; x++)
            {
                var u = Math.Max(0f, 1f - Math.Min(x, w - 1 - x) / depth);
                if (u <= 0f && v <= 0f) { x = Math.Max(x, w - 2 - (int)depth); continue; }
                // Joined so the corners stay round instead of showing a diagonal seam
                var k = Math.Min(1f, MathF.Sqrt(u * u + v * v));
                row[x] = Shade(alpha * k * k * k, x, y / 2);
            }
        });
    }

    /// <summary>Paint by distance from the island, following its own rounded outline; <paramref name="opacity"/> is 0..255.</summary>
    private void PaintRadial(float inner, float outer, Func<float, float> opacity)
    {
        var w = _screen.Width;
        var o = Origin;
        var halfCore = Math.Max(0f, (_origin.Width - _origin.Height) / 2f);
        for (var i = 0; i <= Levels; i++) _profile[i] = opacity(inner + (outer - inner) * i / Levels);
        var scale = Levels / (outer - inner);
        PaintRows((y, row) =>
        {
            var dy2 = (y - o.Y) * (y - o.Y);
            if (dy2 >= outer * outer) return;
            var span = halfCore + MathF.Sqrt(outer * outer - dy2);
            var to = Math.Min(w - 1, (int)(o.X + span));
            for (var x = Math.Max(0, (int)(o.X - span)) & ~1; x <= to; x += 2)
            {
                var dx = Math.Max(0f, MathF.Abs(x - o.X) - halfCore);
                var d = MathF.Sqrt(dx * dx + dy2);
                if (d <= inner || d >= outer) continue;
                var color = Shade(_profile[(int)((d - inner) * scale)], x / 2, y / 2);
                row[x] = color;
                if (x + 1 < w) row[x + 1] = color;
            }
        });
    }

    /// <summary>Clears and paints every second row and doubles it: soft light needs no more, at half the work.</summary>
    private void PaintRows(RowPainter paint)
    {
        var w = _screen.Width;
        var h = _screen.Height;
        var pixels = _pixels;
        Parallel.For(0, (h + 1) / 2, new ParallelOptions { MaxDegreeOfParallelism = 2 }, half =>
        {
            var y = half * 2;
            var row = pixels.AsSpan(y * w, w);
            row.Clear();
            paint(y, row);
            if (y + 1 < h) row.CopyTo(pixels.AsSpan((y + 1) * w, w));
        });
    }

    /// <summary>Opacity to colour, with a little ordered noise so wide soft gradients don't show steps.</summary>
    private int Shade(float alpha, int x, int y)
    {
        if (alpha <= 0f) return 0;
        var noise = ((x * 7 + y * 13) & 15) / 16f;
        return unchecked((int)_palette[Math.Clamp((int)(alpha + noise), 0, 255)]);
    }

    protected override void Dispose(bool disposing)
    {
        _canvas.Free();
        base.Dispose(disposing);
    }

    [DllImport("user32.dll")] private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint uFlags);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
}
