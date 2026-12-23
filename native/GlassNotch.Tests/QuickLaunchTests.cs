using GlassNotch.Host.Services;
using Xunit;

namespace GlassNotch.Tests;

public class QuickLaunchTests
{
    [Theory]
    [InlineData("calculator", "Microsoft.WindowsCalculator_8wekyb3d8bbwe!App")]
    [InlineData("Some.App!Main", "Some.App!Main")]
    [InlineData(" ", null)]
    [InlineData("bad\nid", null)]
    public void TranslatesOldPinsAndRejectsBadOnes(string id, string? expected) => Assert.Equal(expected, QuickLaunchService.NormalizeId(id));

    [Theory]
    [InlineData("Vendor.App!App", "Editor", true)]
    [InlineData("https://example.com", "Website", false)]
    [InlineData(@"{6D809377}\Tool\readme.txt", "Read me", false)]
    [InlineData(@"{6D809377}\Tool\unins000.exe", "Uninstall Tool", false)]
    public void SkipsManualsLinksAndUninstallers(string id, string name, bool expected) => Assert.Equal(expected, QuickLaunchService.IsLaunchable(id, name));

    [Fact]
    public async Task FindsRealAppsWithIconsAndResolvesPinsInOrder()
    {
        IReadOnlyList<GlassNotch.Host.Models.InstalledApp> names = [];
        var apps = await QuickLaunchService.ScanAsync(found => names = found);
        Assert.Equal(apps.Select(a => a.Id), names.Select(a => a.Id));
        Assert.Contains(apps, a => a.Id == "Microsoft.Windows.Explorer" && a.Icon.StartsWith("data:image/png;base64,", StringComparison.Ordinal));
        Assert.Equal(apps.Count, apps.Select(a => a.Id).Distinct().Count());

        var pins = await QuickLaunchService.ResolveAsync([apps[^1].Id, "No.Such.App!Nope", apps[0].Id]);
        Assert.Equal([apps[^1].Name, apps[0].Name], pins.Select(p => p.Name));
        Assert.False(QuickLaunchService.Launch("No.Such.App!Nope"));
    }
}
