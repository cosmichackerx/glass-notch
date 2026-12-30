using System.Collections.Concurrent;
using System.Drawing;
using System.Drawing.Imaging;
using System.Numerics;
using System.Runtime.InteropServices;

namespace GlassNotch.Host.UI;

/// <summary>
/// The dancers of the music stage (scripts/characters). Every dance is a picture of its own: 24 frames, or 48
/// for the slow ones, 12 across in cells of 224 px.
/// </summary>
public static class DanceSheet
{
    /// <summary>Loud, quick songs suit these; the rest suit gentler ones.</summary>
    public static readonly string[] Fierce = ["inferno", "shadow", "azure", "ninja", "blade", "luna"];
    public static readonly string[] Gentle = ["jade", "archer", "nova", "melody", "clover", "ren"];
    public static readonly string[] Characters = [.. Fierce, .. Gentle];
    public static readonly string[] Dances = ["slowA", "slowB", "danceA", "danceB", "danceC", "fastA", "fastB"];

    public const int Cell = 224;
    public const int Columns = 12;
    public const float FeetInCell = 208f / Cell;
    /// <summary>How much of a cell a standing person fills.</summary>
    public const float HeightInCell = 164f / Cell;

    /// <summary>Slow dances last twice as long and have twice the frames, so they move just as smoothly.</summary>
    public static bool IsSlow(string dance) => dance.StartsWith("slow", StringComparison.Ordinal);
    public static int FramesOf(string dance) => IsSlow(dance) ? 48 : 24;

    public static bool Has(string character) => Characters.Contains(character);

    public static bool IsDragon(string character) => character is "inferno" or "shadow" or "azure" or "jade";

    /// <summary>A dance with its cells scaled to the size they are shown at, or null when there is none.</summary>
    public static DancePixels? Load(string character, string dance, int cell)
    {
        using var stream = typeof(DanceSheet).Assembly.GetManifestResourceStream($"GlassNotch.Stage.{character}.{dance}.png");
        if (stream is null) return null;
        using var source = new Bitmap(stream);
        var loaded = new DancePixels(cell);
        var scaler = new CellScaler(Cell, cell);
        var row = new int[Cell];
        var data = source.LockBits(new Rectangle(Point.Empty, source.Size), ImageLockMode.ReadOnly, PixelFormat.Format32bppPArgb);
        try
        {
            for (var i = 0; i < FramesOf(dance); i++)
            {
                var corner = data.Scan0 + i / Columns * Cell * data.Stride + i % Columns * Cell * sizeof(int);
                for (var y = 0; y < Cell; y++)
                {
                    Marshal.Copy(corner + y * data.Stride, row, 0, Cell);
                    scaler.SetRow(y, row);
                }
                loaded.Add(scaler.Scale());
            }
        }
        finally
        {
            source.UnlockBits(data);
        }
        return loaded;
    }
}

/// <summary>Scales premultiplied square pictures with a sharp (bicubic) filter; empty rows cost nothing.</summary>
public sealed class CellScaler
{
    private readonly int _from;
    private readonly int _to;
    private readonly int[] _first;
    private readonly float[][] _weights;
    private readonly Vector4[] _rows; // already scaled across, one per source row
    private readonly bool[] _filled;
    private readonly int[] _result;

    public CellScaler(int from, int to)
    {
        (_from, _to) = (from, to);
        _first = new int[to];
        _weights = new float[to][];
        _rows = new Vector4[from * to];
        _filled = new bool[from];
        _result = new int[to * to];
        var scale = from / (float)to;
        var wide = Math.Max(1f, scale); // shrinking averages more pixels
        for (var i = 0; i < to; i++)
        {
            var middle = (i + 0.5f) * scale - 0.5f;
            var a = Math.Max(0, (int)MathF.Ceiling(middle - 2 * wide));
            var b = Math.Min(from - 1, (int)MathF.Floor(middle + 2 * wide));
            var w = new float[b - a + 1];
            for (var k = a; k <= b; k++) w[k - a] = Cubic((k - middle) / wide);
            var sum = w.Sum();
            for (var k = 0; k < w.Length; k++) w[k] /= sum;
            (_first[i], _weights[i]) = (a, w);
        }
    }

    private static float Cubic(float x)
    {
        x = MathF.Abs(x);
        return x < 1 ? (1.5f * x - 2.5f) * x * x + 1 : x < 2 ? ((-0.5f * x + 2.5f) * x - 4) * x + 2 : 0;
    }

    public void SetRow(int y, int[] pixels)
    {
        _filled[y] = pixels.AsSpan().ContainsAnyExcept(0);
        if (!_filled[y]) return;
        var target = _rows.AsSpan(y * _to, _to);
        Span<Vector4> colors = stackalloc Vector4[_from];
        for (var x = 0; x < _from; x++)
        {
            var p = (uint)pixels[x];
            colors[x] = p == 0 ? Vector4.Zero : new Vector4(p & 255, (p >> 8) & 255, (p >> 16) & 255, p >> 24);
        }
        for (var i = 0; i < _to; i++)
        {
            var sum = Vector4.Zero;
            var w = _weights[i];
            for (var k = 0; k < w.Length; k++) sum += colors[_first[i] + k] * w[k];
            target[i] = sum;
        }
    }

    /// <summary>The scaled picture; the same array every time.</summary>
    public int[] Scale()
    {
        Span<Vector4> line = stackalloc Vector4[_to];
        for (var y = 0; y < _to; y++)
        {
            line.Clear();
            var any = false;
            var w = _weights[y];
            for (var k = 0; k < w.Length; k++)
            {
                if (!_filled[_first[y] + k]) continue;
                any = true;
                var from = _rows.AsSpan((_first[y] + k) * _to, _to);
                for (var x = 0; x < _to; x++) line[x] += from[x] * w[k];
            }
            var to = _result.AsSpan(y * _to, _to);
            if (!any)
            {
                to.Clear();
                continue;
            }
            for (var x = 0; x < _to; x++)
            {
                var a = Math.Clamp(line[x].W, 0f, 255f);
                // A premultiplied colour may never be brighter than its opacity
                var c = Vector4.Clamp(line[x], Vector4.Zero, new Vector4(a)) + new Vector4(0.5f);
                to[x] = (int)((uint)c.W << 24 | (uint)c.Z << 16 | (uint)c.Y << 8 | (uint)c.X);
            }
        }
        return _result;
    }
}

/// <summary>
/// A loaded dance as plain premultiplied pixels. Blending them directly costs a fraction of what GDI+ needs, which
/// matters with twelve dancers at 30 frames per second. Only the part of a frame that shows something is kept.
/// </summary>
public sealed class DancePixels(int cell)
{
    private readonly record struct Frame(int X, int Y, int Width, int Height, int[] Pixels);

    private readonly List<Frame> _frames = [];

    public long Bytes { get; private set; }

    /// <summary>Add a frame of cell x cell pixels; its empty border is left out.</summary>
    public void Add(int[] full)
    {
        int left = cell, right = -1, top = cell, bottom = -1;
        for (var y = 0; y < cell; y++)
        for (var x = 0; x < cell; x++)
        {
            if ((uint)full[y * cell + x] >> 24 == 0) continue;
            left = Math.Min(left, x);
            right = Math.Max(right, x);
            top = Math.Min(top, y);
            bottom = y;
        }
        int width = Math.Max(0, right - left + 1), height = Math.Max(0, bottom - top + 1);
        var part = new int[width * height];
        for (var y = 0; y < height; y++) Array.Copy(full, (top + y) * cell + left, part, y * width, width);
        _frames.Add(new Frame(left, top, width, height, part));
        Bytes += part.Length * sizeof(int);
    }

    /// <summary>Blend one frame onto a premultiplied canvas, its feet at a point; whatever falls outside is cut off.</summary>
    public void Draw(int[] canvas, int width, int height, PointF feet, int facing, int frame)
    {
        var f = _frames[frame % _frames.Count];
        var left = (int)MathF.Round(feet.X) - cell / 2 + (facing < 0 ? cell - f.X - f.Width : f.X);
        var top = (int)MathF.Round(feet.Y - cell * DanceSheet.FeetInCell) + f.Y;
        var fromX = Math.Max(0, -left);
        var toX = Math.Min(f.Width, width - left);
        for (var y = Math.Max(0, -top); y < f.Height && top + y < height; y++)
        {
            var row = y * f.Width;
            var target = (top + y) * width + left;
            for (var x = fromX; x < toX; x++)
            {
                var source = (uint)f.Pixels[row + (facing < 0 ? f.Width - 1 - x : x)];
                var alpha = source >> 24;
                if (alpha == 0) continue;
                if (alpha == 255) { canvas[target + x] = (int)source; continue; }
                // Two channels at a time; 256 - alpha instead of a division by 255 is off by less than one step
                var below = (uint)canvas[target + x];
                var keep = 256 - alpha;
                var rb = ((below & 0x00FF00FF) * keep >> 8) & 0x00FF00FF;
                var ag = ((below >> 8) & 0x00FF00FF) * keep & 0xFF00FF00;
                canvas[target + x] = (int)(source + rb + ag);
            }
        }
    }
}

/// <summary>
/// Loads dances one after the other on a quiet thread of its own: twelve at once would take the whole processor
/// for a moment, and everything on screen would stutter. Dances seen lately stay in memory, since they come round again.
/// </summary>
public static class DanceLoader
{
    private const long KeepBytes = 40 << 20;

    private static readonly BlockingCollection<Action> Queue = [];
    // Only touched on the loading thread; the most recently used come last
    private static readonly List<((string, string, int) Key, DancePixels Dance)> Recent = [];

    /// <summary>Let go of the kept dances (the stage is empty).</summary>
    public static void Forget() => Queue.Add(Recent.Clear);

    private static DancePixels? Get(string character, string dance, int cell)
    {
        var key = (character, dance, cell);
        var i = Recent.FindIndex(r => r.Key == key);
        var found = i >= 0 ? Recent[i].Dance : DanceSheet.Load(character, dance, cell);
        if (i >= 0) Recent.RemoveAt(i);
        if (found is null) return null;
        Recent.Add((key, found));
        while (Recent.Count > 1 && Recent.Sum(r => r.Dance.Bytes) > KeepBytes) Recent.RemoveAt(0);
        return found;
    }

    static DanceLoader() => new Thread(() =>
    {
        foreach (var load in Queue.GetConsumingEnumerable()) load();
    }) { IsBackground = true, Priority = ThreadPriority.BelowNormal, Name = "GlassNotch dances" }.Start();

    /// <param name="dropped">Set when the dance is no longer needed; it is then not loaded at all.</param>
    public static Task<DancePixels?> Load(string character, string dance, int cell, CancellationToken dropped)
    {
        var done = new TaskCompletionSource<DancePixels?>(TaskCreationOptions.RunContinuationsAsynchronously);
        Queue.Add(() =>
        {
            try
            {
                done.SetResult(dropped.IsCancellationRequested ? null : Get(character, dance, cell));
            }
            catch
            {
                done.SetResult(null); // out of memory: this dancer sits the dance out
            }
        }, CancellationToken.None);
        return done.Task;
    }
}

/// <summary>Counts beats smoothly: it follows the beats that are heard and keeps the tempo through the gaps.</summary>
public sealed class DanceClock
{
    private float _secondsPerBeat = 0.5f;
    private float _sinceBeat;
    private double _lean;
    private long _seen = -1;

    public double Beats { get; private set; }

    public void Restart() => (Beats, _lean) = (0, 0);

    public void Advance(float dt, long beatCount)
    {
        _sinceBeat += dt;
        double step = dt / _secondsPerBeat;
        // Catch up or wait bit by bit: a jump would show as a stutter. Never slower than half speed
        var fix = Math.Clamp(_lean * (1 - Math.Exp(-dt * 3)), -step / 2, step / 2);
        _lean -= fix;
        Beats += step + fix;
        if (beatCount == _seen) return;
        var first = _seen < 0;
        _seen = beatCount;
        var gap = _sinceBeat;
        _sinceBeat = 0;
        if (first || gap is < 0.15f or > 2.5f) return;

        // A missed beat or a double one still tells the tempo, twice or half as fast
        while (gap > 0.8f) gap /= 2;
        while (gap < 0.4f) gap *= 2;
        _secondsPerBeat += (gap - _secondsPerBeat) * 0.2f;
        _lean = (Math.Round(Beats) - Beats) * 0.6; // towards the nearest whole beat
    }
}
