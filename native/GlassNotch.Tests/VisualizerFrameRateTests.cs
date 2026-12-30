using GlassNotch.Host.UI;
using Xunit;

namespace GlassNotch.Tests;

public class VisualizerFrameRateTests
{
    /// <summary>Windows timers only fire on 15.625 ms steps, so an interval is rounded up to the next one.</summary>
    private static double RealFps(int intervalMs) => 1000 / (Math.Ceiling(intervalMs / 15.625) * 15.625);

    [Theory]
    [InlineData(false, false, true, 60)]
    [InlineData(false, false, false, 30)]
    [InlineData(true, false, true, 30)]
    [InlineData(true, true, true, 20)]
    public void EachModeReallyReachesItsFrameRate(bool onBattery, bool saveBattery, bool smooth, double expected)
    {
        var fps = RealFps(VisualizerWindow.FrameInterval(onBattery, saveBattery, smooth));
        Assert.InRange(fps, expected, expected + 5);
    }
}