using GlassNotch.Host.Services;
using GlassNotch.Host.UI;
using Xunit;

namespace GlassNotch.Tests;

public class HeavyBeatTests
{
    /// <summary>Plays kicks (time, strength) in 16 ms steps and returns the measured hits.</summary>
    private static List<(long Time, HeavyHit Hit)> Play(params (int At, float Strength)[] kicks)
    {
        var detector = new HeavyBeatDetector();
        var hits = new List<(long, HeavyHit)>();
        for (long now = 1000; now < 1000 + kicks[^1].At + 500; now += 16)
        {
            var energy = 0.01f;
            var onset = false;
            foreach (var (at, strength) in kicks)
            {
                var since = now - 1000 - at;
                if (since is >= 0 and < 120) energy = strength;
                if (since is >= 0 and < 16) onset = true;
            }
            if (detector.Observe(now, energy, onset) is { } hit) hits.Add((now, hit));
        }
        return hits;
    }

    private static IEnumerable<(int, float)> Steady(int count, int from = 0) =>
        Enumerable.Range(0, count).Select(i => (from + i * 500, 0.5f));

    [Fact]
    public void SteadyKicksAreTypicalAndOnlyTheStrongOneStandsOut()
    {
        var hits = Play([.. Steady(20), (10_000, 0.8f), .. Steady(4, 10_500)]);
        Assert.Single(hits, h => BurstPolicy.ShouldBurst("rare", h.Hit, 60_000));
        Assert.Single(hits, h => BurstPolicy.ShouldBurst("balanced", h.Hit, 60_000));
        Assert.All(hits, h => Assert.False(h.Hit.AfterBreak));
    }

    [Fact]
    public void TheFirstKickAfterABreakCountsAsADrop()
    {
        var hits = Play([.. Steady(12), .. Steady(4, 10_000)]);
        var drop = Assert.Single(hits, h => h.Hit.AfterBreak);
        Assert.InRange(drop.Time, 11_000, 11_100);
        Assert.True(BurstPolicy.ShouldBurst("rare", drop.Hit, 60_000));
    }

    [Theory]
    [InlineData("rare", 11_999, 12_000)]
    [InlineData("balanced", 5_999, 6_000)]
    [InlineData("often", 3_499, 3_500)]
    public void BurstsKeepTheirDistance(string frequency, long tooSoon, long enough)
    {
        var hit = new HeavyHit(1, 2f, true);
        Assert.False(BurstPolicy.ShouldBurst(frequency, hit, tooSoon));
        Assert.True(BurstPolicy.ShouldBurst(frequency, hit, enough));
    }

    [Fact]
    public void RandomShowsEveryStyleAndNeverRepeatsTheLast()
    {
        var rng = new Random(7);
        var seen = new HashSet<string>();
        string? last = null;
        for (var i = 0; i < 200; i++)
        {
            var next = ScreenBurstWindow.PickStyle("random", last, rng);
            Assert.NotEqual(last, next);
            seen.Add(next);
            last = next;
        }
        Assert.Equal(ScreenBurstWindow.Styles.Order(), seen.Order());
        Assert.Equal("echo", ScreenBurstWindow.PickStyle("echo", "echo", rng));
        Assert.Equal("wave", ScreenBurstWindow.PickStyle("lasers", null, rng));
    }

    [Fact]
    public void TheThumpPulsesTwiceAndEndsDark()
    {
        Assert.Equal(1f, ScreenBurstWindow.Thump(0.07f), 2);
        Assert.True(ScreenBurstWindow.Thump(0.34f) > ScreenBurstWindow.Thump(0.26f) * 2f);
        Assert.True(ScreenBurstWindow.Thump(0.999f) < 0.01f);
    }
}
