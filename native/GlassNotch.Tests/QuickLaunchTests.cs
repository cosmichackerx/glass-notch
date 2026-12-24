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
    public void KeepsIconsForAWeekAndForgetsRemovedApps()
    {
        var dir = Directory.CreateTempSubdirectory("gn-icons").FullName;
        try
        {
            const string Png = "data:image/png;base64,AAAA";
            var start = new DateTimeOffset(2026, 1, 1, 0, 0, 0, TimeSpan.Zero);
            var cache = new AppIconCache(dir);
            cache.Load();
            cache.Save([new("a", "A", Png), new("b", "B", Png), new("none", "None", "")], start);

            cache = new AppIconCache(dir);
            cache.Load();
            Assert.Equal(Png, cache.Fresh("a", start.AddDays(6)));
            Assert.Null(cache.Fresh("none", start));
            cache.Save([new("a", "A", Png)], start.AddDays(6)); // reused, so its age keeps counting
            Assert.Null(cache.Fresh("a", start.AddDays(8)));
            Assert.Equal(Png, cache.Any("a"));
            Assert.Equal(string.Empty, cache.Any("b"));

            File.WriteAllText(Path.Combine(dir, "app-icons.json"), "{broken");
            cache.Load();
            Assert.Equal(string.Empty, cache.Any("a"));
        }
        finally
        {
            Directory.Delete(dir, recursive: true);
        }
    }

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
