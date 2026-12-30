using System.Drawing;
using GlassNotch.Host.UI;
using Xunit;

namespace GlassNotch.Tests;

public class EffectAnchorTests
{
    private static NotchForm.IslandGeometry Island(int width, int height) =>
        new(new Rectangle(0, 0, width, height), 18, new Rectangle(0, 0, width, height), false, false);

    [Fact]
    public void EffectNeverTakesTheOpenPanelsOutline()
    {
        var pill = Island(236, 36);
        var panel = Island(448, 272);
        var anchor = new EffectAnchor();
        Assert.Equal((true, pill), anchor.Update(true, false, pill));

        // Opening: the outline is the panel's at once, the fading effect stays around the pill
        Assert.Equal((false, pill), anchor.Update(false, false, panel));
        // Closing: allowed again, but the outline still has the panel's size
        Assert.Equal((false, pill), anchor.Update(true, true, panel));
        // Closed: the effect returns at the pill
        Assert.Equal((true, pill), anchor.Update(true, false, pill));
    }

    [Fact]
    public void LeavingTheHoverSizeDoesNotInterruptTheEffect()
    {
        var hover = Island(296, 40);
        var anchor = new EffectAnchor();
        anchor.Update(true, false, hover);
        Assert.Equal((true, hover), anchor.Update(true, true, hover));
    }
}