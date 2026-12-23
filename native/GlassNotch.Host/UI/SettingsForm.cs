using System.Drawing;
using GlassNotch.Host.Interop;
using GlassNotch.Host.Models;
using GlassNotch.Host.Services;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace GlassNotch.Host.UI;

public sealed class SettingsForm : Form
{
    public event Action<string>? FrontendMessageReceived;
    public event Action? NavigationReady;

    private readonly WebView2 _webView;
    private readonly string _configDir;
    private readonly string? _devUrl;
    private bool _webViewReady;

    public SettingsForm(string configDir, string? devUrl, Icon? appIcon)
    {
        _configDir = configDir;
        _devUrl = devUrl;

        Text = "Glass Notch — Settings";
        MinimumSize = new Size(720, 560);
        RestoreWindowPlacement();
        BackColor = Color.FromArgb(12, 15, 22);
        if (appIcon is not null)
        {
            Icon = appIcon;
        }

        _webView = new WebView2
        {
            Dock = DockStyle.Fill,
            DefaultBackgroundColor = Color.FromArgb(12, 15, 22),
        };
        Controls.Add(_webView);

        FormClosing += (_, e) =>
        {
            SaveWindowPlacement();
            if (e.CloseReason == CloseReason.UserClosing)
            {
                e.Cancel = true;
                Hide();
            }
        };
        ResizeEnd += (_, _) => SaveWindowPlacement();
    }

    private string PlacementPath => Path.Combine(_configDir, "settings-window.json");

    private sealed record Placement(int X, int Y, int W, int H, bool Maximized);

    /// <summary>
    /// Opens where the user last left it; the first time, large (up to 1120×860, 85% of the screen) and centred.
    /// </summary>
    private void RestoreWindowPlacement()
    {
        StartPosition = FormStartPosition.Manual;
        try
        {
            if (File.Exists(PlacementPath) &&
                System.Text.Json.JsonSerializer.Deserialize<Placement>(File.ReadAllText(PlacementPath)) is { } p)
            {
                var rect = new Rectangle(p.X, p.Y, Math.Max(p.W, MinimumSize.Width), Math.Max(p.H, MinimumSize.Height));
                // Only reuse it if its title bar is still on a connected screen
                var titleBar = new Rectangle(rect.X + 40, rect.Y + 8, Math.Max(1, rect.Width - 80), 24);
                if (Screen.AllScreens.Any(s => s.WorkingArea.IntersectsWith(titleBar)))
                {
                    Bounds = rect;
                    if (p.Maximized) WindowState = FormWindowState.Maximized;
                    return;
                }
            }
        }
        catch
        {
            // Fall back to the default placement
        }

        var work = Screen.PrimaryScreen?.WorkingArea ?? new Rectangle(0, 0, 1280, 800);
        var dpi = DeviceDpi > 0 ? DeviceDpi / 96.0 : 1.0;
        var w = Math.Min((int)(1120 * dpi), (int)(work.Width * 0.85));
        var h = Math.Min((int)(860 * dpi), (int)(work.Height * 0.85));
        Bounds = new Rectangle(work.Left + (work.Width - w) / 2, work.Top + (work.Height - h) / 2, w, h);
    }

    private void SaveWindowPlacement()
    {
        if (!IsHandleCreated || WindowState == FormWindowState.Minimized) return;
        try
        {
            var b = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            var json = System.Text.Json.JsonSerializer.Serialize(
                new Placement(b.X, b.Y, b.Width, b.Height, WindowState == FormWindowState.Maximized));
            Directory.CreateDirectory(_configDir);
            File.WriteAllText(PlacementPath, json);
        }
        catch
        {
            // Not worth interrupting the user over
        }
    }

    public async Task EnsureInitializedAsync()
    {
        if (_webViewReady) return;

        var env = await WebViewAssetHelper.CreateEnvironmentAsync(_configDir);
        await _webView.EnsureCoreWebView2Async(env);

        var core = _webView.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.AreDevToolsEnabled = !string.IsNullOrWhiteSpace(_devUrl);
        core.Settings.IsStatusBarEnabled = false;
        core.MemoryUsageTargetLevel = CoreWebView2MemoryUsageTargetLevel.Low;
        core.WebMessageReceived += (_, args) =>
        {
            var payload = WebViewAssetHelper.UnwrapWebMessageJson(args.WebMessageAsJson);
            FrontendMessageReceived?.Invoke(payload);
        };
        core.NavigationCompleted += (_, args) =>
        {
            if (args.IsSuccess)
            {
                NavigationReady?.Invoke();
            }
        };

        _webViewReady = true;
        WebViewAssetHelper.ConfigureWebViewAssets(core, _devUrl, "#/settings");
    }

    public void ApplyTheme(NotchSettings settings, string windowsTheme)
    {
        var effective = settings.Theme == "auto" ? windowsTheme : settings.Theme;
        var isDark = effective != "light";
        BackColor = isDark ? Color.FromArgb(12, 15, 22) : Color.FromArgb(244, 247, 251);
        _webView.DefaultBackgroundColor = BackColor;
        if (IsHandleCreated)
        {
            NativeMethods.EnableMicaBackdrop(Handle, isDark);
        }
    }

    public void SendEventJson(string json)
    {
        if (!_webViewReady || IsDisposed) return;
        if (InvokeRequired)
        {
            BeginInvoke(() => SendEventJson(json));
            return;
        }

        try
        {
            _webView.CoreWebView2?.PostWebMessageAsJson(json);
        }
        catch
        {
            // Ignore disposal races
        }
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            _webView.Dispose();
        }
        base.Dispose(disposing);
    }
}
