using System.Reflection;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;

namespace GlassNotch.Host.Services;

public static class WebViewAssetHelper
{
    public const string VirtualHostOrigin = "https://app.glassnotch.local";
    private const string ResourcePrefix = "GlassNotch.UI.";

    public static string UnwrapWebMessageJson(string rawJson)
    {
        if (string.IsNullOrWhiteSpace(rawJson))
        {
            return "{}";
        }

        var trimmed = rawJson.Trim();
        if (trimmed.StartsWith('"'))
        {
            try
            {
                return JsonSerializer.Deserialize<string>(trimmed) ?? trimmed;
            }
            catch
            {
                return trimmed;
            }
        }

        return trimmed;
    }

    public static async Task<CoreWebView2Environment> CreateEnvironmentAsync(string configDir)
    {
        var userDataFolder = Path.Combine(configDir, "WebView2");
        Directory.CreateDirectory(userDataFolder);
        var options = new CoreWebView2EnvironmentOptions("--disable-background-timer-throttling");
        return await CoreWebView2Environment.CreateAsync(null, userDataFolder, options);
    }

    public static void ConfigureWebViewAssets(CoreWebView2 core, string? devUrl, string route = "")
    {
        if (!string.IsNullOrWhiteSpace(devUrl))
        {
            var baseUri = devUrl.TrimEnd('/');
            core.Navigate($"{baseUri}/{route}");
            return;
        }

        var localUiDir = Path.Combine(AppContext.BaseDirectory, "ui");
        if (File.Exists(Path.Combine(localUiDir, "index.html")))
        {
            core.SetVirtualHostNameToFolderMapping(
                "app.glassnotch.local",
                localUiDir,
                CoreWebView2HostResourceAccessKind.Allow);
            core.Navigate($"{VirtualHostOrigin}/index.html{route}");
            return;
        }

        // Single-file portable fallback: serve directly from EmbeddedResources
        core.AddWebResourceRequestedFilter($"{VirtualHostOrigin}/*", CoreWebView2WebResourceContext.All);
        core.WebResourceRequested += (_, args) =>
        {
            var uri = new Uri(args.Request.Uri);
            var relative = uri.AbsolutePath.TrimStart('/');
            if (string.IsNullOrWhiteSpace(relative))
            {
                relative = "index.html";
            }

            var stream = OpenEmbeddedResource(relative);
            if (stream is null) return;

            var mime = GetMimeType(relative);
            args.Response = core.Environment.CreateWebResourceResponse(
                stream,
                200,
                "OK",
                $"Content-Type: {mime}\r\nAccess-Control-Allow-Origin: *");
        };

        core.Navigate($"{VirtualHostOrigin}/index.html{route}");
    }

    public static Stream? OpenEmbeddedResource(string relativePath, Assembly? assembly = null)
    {
        var asm = assembly ?? typeof(WebViewAssetHelper).Assembly;
        var normalized = relativePath.Replace('\\', '/').TrimStart('/');
        if (string.IsNullOrWhiteSpace(normalized))
        {
            normalized = "index.html";
        }

        var match = asm.GetManifestResourceNames()
            .FirstOrDefault(n =>
                n.StartsWith(ResourcePrefix, StringComparison.Ordinal)
                && n[ResourcePrefix.Length..].Replace('\\', '/').Equals(normalized, StringComparison.OrdinalIgnoreCase));

        if (match is null) return null;

        using var raw = asm.GetManifestResourceStream(match);
        if (raw is null) return null;

        var copy = new MemoryStream((int)Math.Min(raw.Length, 16 * 1024 * 1024));
        raw.CopyTo(copy);
        copy.Position = 0;
        return copy;
    }

    public static string GetMimeType(string path)
    {
        return Path.GetExtension(path).ToLowerInvariant() switch
        {
            ".html" => "text/html; charset=utf-8",
            ".js" or ".mjs" => "application/javascript; charset=utf-8",
            ".css" => "text/css; charset=utf-8",
            ".svg" => "image/svg+xml",
            ".png" => "image/png",
            ".ico" => "image/x-icon",
            ".json" => "application/json; charset=utf-8",
            ".woff2" => "font/woff2",
            _ => "application/octet-stream",
        };
    }
}
