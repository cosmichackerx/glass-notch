namespace GlassNotch.Host.Services;

/// <summary>A measured kick. <paramref name="Ratio"/> is its strength against the song's recent typical kick (1 = typical).</summary>
public sealed record HeavyHit(long Id, float Ratio, bool AfterBreak);

/// <summary>
/// Tells the exceptional hits from the ordinary ones: every kick is compared with the median of the last few dozen,
/// so a loud song does not fire all the time and a quiet one can still have its big moments. A kick that ends
/// a bass-free passage (a "drop") is marked separately.
/// </summary>
public sealed class HeavyBeatDetector
{
    private const int MeasureMs = 48;      // a kick keeps rising for a moment after its onset
    private const int BreakMs = 2500;      // this long without real bass counts as a break
    private const int MinBeats = 8;        // enough kicks to know what is typical
    private const int HistorySize = 32;
    private const float NoiseFloor = 0.05f;

    private readonly Queue<float> _history = new();
    private float _median;
    private long _lastStrongMs;
    private long _onsetMs = -1;
    private bool _onsetAfterBreak;
    private float _peak;
    private long _id;

    /// <summary>Feed one analysis step; returns a hit once a kick has been measured.</summary>
    public HeavyHit? Observe(long nowMs, float bassEnergy, bool onset)
    {
        if (_lastStrongMs == 0) _lastStrongMs = nowMs;
        if (onset && _onsetMs < 0)
        {
            _onsetMs = nowMs;
            _onsetAfterBreak = nowMs - _lastStrongMs >= BreakMs;
            _peak = 0;
        }
        // While a kick is measured its own energy must not end the break it may be ending
        if (_onsetMs < 0 && _median > 0 && bassEnergy >= _median * 0.6f) _lastStrongMs = nowMs;
        if (_onsetMs < 0) return null;

        _peak = Math.Max(_peak, bassEnergy);
        if (nowMs - _onsetMs < MeasureMs) return null;

        _onsetMs = -1;
        var typical = _median;
        var known = _history.Count >= MinBeats;
        if (_peak < NoiseFloor) return null;

        _history.Enqueue(_peak);
        if (_history.Count > HistorySize) _history.Dequeue();
        var sorted = _history.Order().ToArray();
        _median = sorted[sorted.Length / 2];
        if (!known) { _lastStrongMs = nowMs; return null; }

        var ratio = _peak / typical;
        if (ratio >= 0.6f) _lastStrongMs = nowMs;
        return new HeavyHit(++_id, ratio, _onsetAfterBreak && ratio >= 0.8f);
    }
}

/// <summary>Decides which hits deserve the whole screen. The minimum gaps keep it rare and far below flicker rates.</summary>
public static class BurstPolicy
{
    public static (float MinRatio, int MinGapMs) For(string frequency) => frequency switch
    {
        "rare" => (1.35f, 12_000),
        "often" => (1.0f, 3_500),
        _ => (1.15f, 6_000),
    };

    public static bool ShouldBurst(string frequency, HeavyHit hit, long sinceLastMs)
    {
        var (minRatio, minGap) = For(frequency);
        return sinceLastMs >= minGap && (hit.AfterBreak || hit.Ratio >= minRatio);
    }
}
