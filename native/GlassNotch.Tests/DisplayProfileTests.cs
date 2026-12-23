using GlassNotch.Host.Services;
using Xunit;

namespace GlassNotch.Tests;

public class DisplayProfileTests
{
    private static byte[] Section(byte version, byte technologyByte)
    {
        // header (4) + one unrelated block (3 + 2) + display parameters block (3 + 29)
        var s = new byte[4 + 5 + 32];
        s[0] = version;
        s[1] = (byte)(s.Length - 4);
        s[4] = 0x20;
        s[6] = 2;
        s[9] = 0x21;
        s[11] = 29;
        s[12 + 27] = technologyByte;
        return s;
    }

    [Theory]
    [InlineData(0x20, 0x23, 2)] // OLED, 10-bit
    [InlineData(0x21, 0x12, 1)] // LCD, 8-bit
    [InlineData(0x20, 0x03, 0)] // not stated
    [InlineData(0x20, 0x73, 0)] // reserved value
    [InlineData(0x13, 0x23, 0)] // DisplayID 1.x has no such block
    public void ReadsPanelTechnologyFromDisplayId(byte version, byte technologyByte, int expected)
    {
        var section = Section(version, technologyByte);
        Assert.Equal(expected, DisplayProfileService.PanelTechnology(section));

        var edid = new byte[256];
        for (var i = 1; i < 7; i++) edid[i] = 0xFF;
        edid[128] = 0x70;
        section.CopyTo(edid, 129);
        Assert.Equal(expected, DisplayProfileService.PanelTechnology(edid));
    }

    [Fact]
    public void SurvivesMissingOrTruncatedDescriptors()
    {
        Assert.Equal(0, DisplayProfileService.PanelTechnology(null));
        Assert.Equal(0, DisplayProfileService.PanelTechnology([]));
        var section = Section(0x20, 0x23);
        for (var n = 0; n < section.Length - 2; n++) Assert.Equal(0, DisplayProfileService.PanelTechnology(section[..n]));
    }

    [Theory]
    [InlineData(2, 0.5, 270, "oled", "reported")]
    [InlineData(1, 0.0005, 1000, "lcd", "reported")]
    [InlineData(0, 0.0005, 600, "oled", "estimated")]
    [InlineData(0, 0.5, 270, "lcd", "estimated")]
    [InlineData(0, 0.005, 1000, "unknown", "none")]
    [InlineData(0, 0, 0, "unknown", "none")]
    public void ClassifiesPanels(int technology, double min, double max, string panel, string source) =>
        Assert.Equal((panel, source), DisplayProfileService.ClassifyPanel(technology, min, max));

    [Fact]
    public void ClassifiesColourRange()
    {
        Assert.Equal("srgb", DisplayProfileService.ClassifyGamut((0.64, 0.33), (0.30, 0.60), (0.15, 0.06)));
        Assert.Equal("wide", DisplayProfileService.ClassifyGamut((0.68, 0.32), (0.265, 0.69), (0.15, 0.06)));
        Assert.Equal("narrow", DisplayProfileService.ClassifyGamut((0.59, 0.37), (0.35, 0.555), (0.155, 0.11)));
        Assert.Equal("srgb", DisplayProfileService.ClassifyGamut((0, 0), (0, 0), (0, 0)));
    }
}
