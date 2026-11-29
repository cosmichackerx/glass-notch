using System.Drawing;
using System.Runtime.InteropServices;
using GlassNotch.Host.Interop;
using GlassNotch.Host.Models;
using GlassNotch.Host.Services;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace GlassNotch.Host.UI;

public sealed class NotchForm : Form
{
    public event Action<string>? FrontendMessageReceived;
    public event Action<string[]>? FilesDropped;

    private readonly WebView2 _webView;
    private readonly BackdropWindow _backdrop;
    private readonly string _configDir;
    private readonly string? _devUrl;
    private bool _webViewReady;
    private NotchGeometryPayload _currentGeometry = new();
    private NotchSettings _currentSettings = new();
    private string _effectiveTheme = "dark";
    private bool _transparencyEnabled = true;

    public NotchForm(string configDir, string? devUrl)
    {
        _configDir = configDir;
        _devUrl = devUrl;

        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        TopMost = true;
        StartPosition = FormStartPosition.Manual;
        BackColor = Color.Black;
        AllowDrop = true;
        SetStyle(ControlStyles.Selectable, false);

        _backdrop = new BackdropWindow();

        _webView = new WebView2
        {
            Dock = DockStyle.Fill,
            DefaultBackgroundColor = Color.Transparent,
            AllowExternalDrop = true,
        };
        Controls.Add(_webView);

        DragEnter += OnDragEnter;
        DragDrop += OnDragDrop;
    }

    protected override bool ShowWithoutActivation => true;

    protected override CreateParams CreateParams
    {
        get
        {
            var cp = base.CreateParams;
            cp.ExStyle |= NativeMethods.WS_EX_TOPMOST
                | NativeMethods.WS_EX_TOOLWINDOW
                | NativeMethods.WS_EX_NOACTIVATE;
            return cp;
        }
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == NativeMethods.WM_MOUSEACTIVATE)
        {
            m.Result = new IntPtr(NativeMethods.MA_NOACTIVATE);
            return;
        }
        base.WndProc(ref m);
    }

    public async Task InitializeAsync()
    {
        _backdrop.Show();
        ApplyPlacementAndRegion();

        var env = await WebViewAssetHelper.CreateEnvironmentAsync(_configDir);
        await _webView.EnsureCoreWebView2Async(env);

        var core = _webView.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.AreDevToolsEnabled = !string.IsNullOrWhiteSpace(_devUrl);
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsZoomControlEnabled = false;
        core.MemoryUsageTargetLevel = CoreWebView2MemoryUsageTargetLevel.Low;
        core.WebMessageReceived += (_, args) => FrontendMessageReceived?.Invoke(args.WebMessageAsJson);

        _webViewReady = true;
        WebViewAssetHelper.ConfigureWebViewAssets(core, _devUrl, string.Empty);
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
            // Ignore transient disposal races
        }
    }

    public void UpdateVisualSettings(NotchSettings settings, string windowsTheme, bool transparencyEnabled)
    {
        _currentSettings = settings;
        _effectiveTheme = settings.Theme == "auto" ? windowsTheme : settings.Theme;
        _transparencyEnabled = transparencyEnabled;
        ApplyPlacementAndRegion();
    }

    public void UpdateGeometry(NotchGeometryPayload geometry)
    {
        _currentGeometry = geometry;
        ApplyPlacementAndRegion();
    }

    public void SetOverlayHidden(bool hidden)
    {
        if (hidden)
        {
            if (Visible) Hide();
            if (_backdrop.Visible) _backdrop.Hide();
            return;
        }

        if (!_backdrop.Visible) _backdrop.Show();
        if (!Visible)
        {
            Show();
            _ = NativeMethods.SetWindowPos(
                Handle,
                NativeMethods.HWND_TOPMOST,
                0,
                0,
                0,
                0,
                NativeMethods.SWP_NOMOVE | NativeMethods.SWP_NOSIZE | NativeMethods.SWP_NOACTIVATE | NativeMethods.SWP_SHOWWINDOW);
        }
    }

    public void StartNativeFileDrag(string[] paths)
    {
        var existing = paths.Where(p => File.Exists(p) || Directory.Exists(p)).ToArray();
        if (existing.Length == 0) return;
        try
        {
            var data = new DataObject(DataFormats.FileDrop, existing);
            _ = DoDragDrop(data, DragDropEffects.Copy | DragDropEffects.Move);
        }
        catch
        {
            // Ignore canceled drag operations
        }
    }

    public IntPtr GetTargetMonitorHandle()
    {
        var screen = GetTargetScreen();
        var center = new Point(screen.Bounds.Left + screen.Bounds.Width / 2, screen.Bounds.Top + screen.Bounds.Height / 2);
        return NativeMethods.MonitorFromPoint(center, NativeMethods.MONITOR_DEFAULTTONEAREST);
    }

    private Screen GetTargetScreen()
    {
        var screens = Screen.AllScreens;
        if (screens.Length == 0) return Screen.PrimaryScreen!;
        if (_currentSettings.MonitorIndex >= 0 && _currentSettings.MonitorIndex < screens.Length)
        {
            return screens[_currentSettings.MonitorIndex];
        }
        return Screen.PrimaryScreen ?? screens[0];
    }

    private static double GetScreenDpiScale(Screen screen)
    {
        try
        {
            var center = new Point(screen.Bounds.Left + screen.Bounds.Width / 2, screen.Bounds.Top + screen.Bounds.Height / 2);
            var hMon = NativeMethods.MonitorFromPoint(center, NativeMethods.MONITOR_DEFAULTTONEAREST);
            if (hMon != IntPtr.Zero && NativeMethods.GetDpiForMonitor(hMon, NativeMethods.MDT_EFFECTIVE_DPI, out var dpiX, out _) == 0 && dpiX > 0)
            {
                return dpiX / 96.0;
            }
        }
        catch
        {
            // Fall back to 1.0
        }
        return 1.0;
    }

    private void ApplyPlacementAndRegion()
    {
        if (!_currentGeometry.Visible)
        {
            SetOverlayHidden(true);
            return;
        }

        var screen = GetTargetScreen();
        var dpiScale = GetScreenDpiScale(screen);
        var bounds = GeometryHelper.ComputeNotchBounds(
            screen.Bounds,
            dpiScale,
            _currentGeometry.Width,
            _currentGeometry.Height,
            _currentSettings.TopOffsetPx);

        var radiusPx = GeometryHelper.ScaleRadius(dpiScale, _currentGeometry.Radius);

        Bounds = bounds;
        _backdrop.Bounds = bounds;

        ApplyRoundedRegion(Handle, bounds.Width, bounds.Height, radiusPx);
        ApplyRoundedRegion(_backdrop.Handle, bounds.Width, bounds.Height, radiusPx);

        var isDark = _effectiveTheme != "light";
        var blurAlpha = (byte)Math.Clamp((int)Math.Round(120 + (_currentSettings.BlurIntensity / 100.0) * 90), 80, 230);
        uint abgrTint = isDark
            ? ((uint)blurAlpha << 24) | 0x0016110Eu
            : ((uint)blurAlpha << 24) | 0x00FAF6F2u;

        if (_transparencyEnabled && _currentSettings.BlurIntensity > 0)
        {
            NativeMethods.ApplyAcrylicPolicy(
                _backdrop.Handle,
                OperatingSystem.IsWindowsVersionAtLeast(10, 0, 17134)
                    ? NativeMethods.ACCENT_ENABLE_ACRYLICBLURBEHIND
                    : NativeMethods.ACCENT_ENABLE_BLURBEHIND,
                abgrTint);
        }
        else
        {
            NativeMethods.ApplyAcrylicPolicy(_backdrop.Handle, NativeMethods.ACCENT_DISABLED, 0);
        }

        // Keep WebView2 overlay immediately above Acrylic backdrop, both TOPMOST & NOACTIVATE
        _ = NativeMethods.SetWindowPos(
            Handle,
            NativeMethods.HWND_TOPMOST,
            bounds.X,
            bounds.Y,
            bounds.Width,
            bounds.Height,
            NativeMethods.SWP_NOACTIVATE | NativeMethods.SWP_SHOWWINDOW);

        _ = NativeMethods.SetWindowPos(
            _backdrop.Handle,
            Handle,
            bounds.X,
            bounds.Y,
            bounds.Width,
            bounds.Height,
            NativeMethods.SWP_NOACTIVATE | NativeMethods.SWP_SHOWWINDOW);
    }

    private static void ApplyRoundedRegion(IntPtr hwnd, int width, int height, int radius)
    {
        if (hwnd == IntPtr.Zero) return;
        var diameter = Math.Min(Math.Min(width, height), radius * 2);
        var rgn = NativeMethods.CreateRoundRectRgn(0, 0, width + 1, height + 1, diameter, diameter);
        if (rgn == IntPtr.Zero) return;
        if (NativeMethods.SetWindowRgn(hwnd, rgn, true) == 0)
        {
            _ = NativeMethods.DeleteObject(rgn);
        }
    }

    private void OnDragEnter(object? sender, DragEventArgs e)
    {
        if (e.Data?.GetDataPresent(DataFormats.FileDrop) == true)
        {
            e.Effect = DragDropEffects.Copy;
        }
    }

    private void OnDragDrop(object? sender, DragEventArgs e)
    {
        if (e.Data?.GetData(DataFormats.FileDrop) is string[] files && files.Length > 0)
        {
            FilesDropped?.Invoke(files);
        }
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            _backdrop.Dispose();
            _webView.Dispose();
        }
        base.Dispose(disposing);
    }

    private sealed class BackdropWindow : Form
    {
        public BackdropWindow()
        {
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            TopMost = true;
            StartPosition = FormStartPosition.Manual;
            BackColor = Color.FromArgb(14, 16, 22);
            SetStyle(ControlStyles.Selectable, false);
        }

        protected override bool ShowWithoutActivation => true;

        protected override CreateParams CreateParams
        {
            get
            {
                var cp = base.CreateParams;
                cp.ExStyle |= NativeMethods.WS_EX_TOPMOST
                    | NativeMethods.WS_EX_TOOLWINDOW
                    | NativeMethods.WS_EX_NOACTIVATE
                    | NativeMethods.WS_EX_TRANSPARENT;
                return cp;
            }
        }
    }
}
