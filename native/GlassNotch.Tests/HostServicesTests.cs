using System.Drawing;
using GlassNotch.Host.Interop;
using GlassNotch.Host.Models;
using GlassNotch.Host.Services;
using Xunit;

namespace GlassNotch.Tests;

public sealed class HostServicesTests : IDisposable
{
    private readonly string _tempDir = Path.Combine(
        Path.GetTempPath(),
        "GlassNotchTests_" + Guid.NewGuid().ToString("N"));

    [Fact]
    public void SettingsService_SavesAndReloadsAtomically()
    {
        var svc = new SettingsService(_tempDir);
        var loadedDefault = svc.Load();
        Assert.Equal("dark", loadedDefault.Theme);
        Assert.True(File.Exists(svc.SettingsFilePath));

        var updated = loadedDefault with
        {
            Theme = "aurora",
            BlurIntensity = 92,
            AccentColor = "#a78bfa",
            TopOffsetPx = 14,
            MotionSpeed = "balanced",
            EqualizerPlacement = "inside",
        };
        var saved = svc.Save(updated);
        Assert.Equal("#A78BFA", saved.AccentColor);

        var reloaded = svc.Load();
        Assert.Equal("aurora", reloaded.Theme);
        Assert.Equal(92, reloaded.BlurIntensity);
        Assert.Equal("#A78BFA", reloaded.AccentColor);
        Assert.Equal(14, reloaded.TopOffsetPx);
        Assert.Equal("balanced", reloaded.MotionSpeed);
        Assert.Equal("inside", reloaded.EqualizerPlacement);
    }

    [Fact]
    public void ClipboardService_DeduplicatesAndTruncatesPreviews()
    {
        var clips = new ClipboardService();
        Assert.True(clips.CaptureText("   Hello   world\nfrom   Windows   "));
        Assert.False(clips.CaptureText("   Hello   world\nfrom   Windows   "));
        Assert.True(clips.CaptureText(new string('x', 120)));

        var list = clips.GetItems();
        Assert.Equal(2, list.Count);
        Assert.EndsWith("...", list[0].Preview, StringComparison.Ordinal);
        Assert.Equal("Hello world from Windows", list[1].Preview);

        clips.DeleteItem(list[0].Id);
        Assert.Single(clips.GetItems());
        clips.Clear();
        Assert.Empty(clips.GetItems());
    }

    [Fact]
    public void SettingsService_NormalizesOutOfRangeInputs()
    {
        var normalized = SettingsService.Normalize(new NotchSettings
        {
            Theme = "neon",
            BlurIntensity = 500,
            AccentColor = "bad",
            Size = "huge",
            TopOffsetPx = -4,
            HoverDelayMs = 1000,
            MonitorIndex = -2,
        });

        Assert.Equal(3, normalized.Version);
        Assert.Equal("dark", normalized.Theme);
        Assert.Equal(100, normalized.BlurIntensity);
        Assert.Equal("#38BDF8", normalized.AccentColor);
        Assert.Equal("standard", normalized.Size);
        Assert.Equal(4, normalized.TopOffsetPx);
        Assert.Equal(500, normalized.HoverDelayMs);
        Assert.Equal(0, normalized.MonitorIndex);
    }

    [Fact]
    public void GeometryHelper_CentersAndScalesForDpi()
    {
        var monitor = new Rectangle(0, 0, 2560, 1440);
        var bounds = GeometryHelper.ComputeNotchBounds(monitor, 1.5, 200, 40, 8);

        Assert.Equal(300, bounds.Width);
        Assert.Equal(60, bounds.Height);
        Assert.Equal(12, bounds.Top);
        Assert.Equal((2560 - 300) / 2, bounds.Left);
    }

    [Fact]
    public void GeometryHelper_SelectsPrimaryOrFallbackMonitor()
    {
        var monitors = new[]
        {
            new MonitorDescriptor { Index = 0, Name = "Secondary", Width = 1920, Height = 1080, IsPrimary = false },
            new MonitorDescriptor { Index = 1, Name = "Primary", Width = 2560, Height = 1440, IsPrimary = true },
        };

        Assert.Equal("Secondary", GeometryHelper.SelectMonitor(monitors, 0).Name);
        Assert.Equal("Primary", GeometryHelper.SelectMonitor(monitors, 99).Name);
    }

    [Fact]
    public void FullscreenHeuristic_DetectsFullCoverageAndIgnoresWindowed()
    {
        var mon = Rectangle.FromLTRB(0, 0, 1920, 1080);
        var game = Rectangle.FromLTRB(0, 0, 1920, 1080);
        var chrome = Rectangle.FromLTRB(40, 40, 1600, 1000);

        Assert.True(FullscreenMonitorService.IsWindowCoveringMonitor(game, mon));
        Assert.False(FullscreenMonitorService.IsWindowCoveringMonitor(chrome, mon));
    }

    [Fact]
    public void MediaService_FormatsKnownSourceApps()
    {
        Assert.Equal("Spotify", MediaService.FormatSourceApp("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify"));
        Assert.Equal("Chrome", MediaService.FormatSourceApp("chrome.exe"));
        Assert.Equal("VLC", MediaService.FormatSourceApp("vlc.exe"));
        Assert.Equal("Media", MediaService.FormatSourceApp(null));
    }

    [Fact]
    public void WebViewAssetHelper_ResolvesEmbeddedIndexHtmlAndMimeTypes()
    {
        using var indexStream = WebViewAssetHelper.OpenEmbeddedResource("index.html");
        Assert.NotNull(indexStream);
        Assert.True(indexStream!.Length > 100);
        Assert.Equal("application/javascript; charset=utf-8", WebViewAssetHelper.GetMimeType("assets/index.js"));
        Assert.Equal("text/css; charset=utf-8", WebViewAssetHelper.GetMimeType("assets/index.css"));
    }

    [Fact]
    public void WebViewAssetHelper_UnwrapsDoubleEncodedAndDirectWebMessages()
    {
        const string direct = "{\"type\":\"ready\"}";
        const string doubleEncoded = "\"{\\\"type\\\":\\\"ready\\\"}\"";

        Assert.Equal(direct, WebViewAssetHelper.UnwrapWebMessageJson(direct));
        Assert.Equal(direct, WebViewAssetHelper.UnwrapWebMessageJson(doubleEncoded));
    }

    public void Dispose()
    {
        try
        {
            if (Directory.Exists(_tempDir))
            {
                Directory.Delete(_tempDir, recursive: true);
            }
        }
        catch
        {
            // Ignore temp cleanup
        }
    }
}
