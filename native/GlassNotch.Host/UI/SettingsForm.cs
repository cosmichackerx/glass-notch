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
        Size = new Size(760, 620);
        MinimumSize = new Size(640, 520);
        StartPosition = FormStartPosition.CenterScreen;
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
            if (e.CloseReason == CloseReason.UserClosing)
            {
                e.Cancel = true;
                Hide();
            }
        };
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
