using System.Drawing;
using GlassNotch.Host.Interop;
using GlassNotch.Host.Models;
using GlassNotch.Host.Services;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace GlassNotch.Host.UI;

public sealed class NotchForm : Form
{
    public event Action<string>? FrontendMessageReceived;
    public event Action? NavigationReady;

    private readonly WebView2 _webView;
    private readonly string _configDir;
    private readonly string? _devUrl;
    private readonly System.Windows.Forms.Timer _shrinkTimer;
    private readonly System.Windows.Forms.Timer _acrylicSettleTimer;

    private bool _webViewReady;
    private NotchGeometryPayload _currentGeometry = new();
    private NotchSettings _currentSettings = new();
    private string _windowsTheme = "dark";
    private bool _transparencyEnabled = true;
    private bool _acrylicActive;

    private Rectangle _pendingShrinkBounds;
    private int _pendingShrinkPillW;
    private int _pendingShrinkRadius;
    private bool _pendingShrinkExternalWings;

    public NotchForm(string configDir, string? devUrl)
    {
        _configDir = configDir;
        _devUrl = devUrl;

        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        TopMost = true;
        StartPosition = FormStartPosition.Manual;
        BackColor = Color.Black;
        SetStyle(ControlStyles.Selectable | ControlStyles.ResizeRedraw, false);

        _webView = new WebView2
        {
            Dock = DockStyle.Fill,
            DefaultBackgroundColor = Color.Transparent,
            AllowExternalDrop = false,
        };
        Controls.Add(_webView);

        _shrinkTimer = new System.Windows.Forms.Timer { Interval = 580 };
        _shrinkTimer.Tick += (_, _) =>
        {
            _shrinkTimer.Stop();
            ApplyBoundsAndRegion(
                _pendingShrinkBounds,
                _pendingShrinkPillW,
                _pendingShrinkRadius,
                _pendingShrinkExternalWings);
            ScheduleAcrylicSettle();
        };

        _acrylicSettleTimer = new System.Windows.Forms.Timer { Interval = 460 };
        _acrylicSettleTimer.Tick += (_, _) =>
        {
            _acrylicSettleTimer.Stop();
            ApplySettledAcrylic();
        };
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

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        NativeMethods.ExtendFrameFullGlass(Handle);
    }

    protected override void OnPaintBackground(PaintEventArgs e)
    {
        // Under DwmExtendFrameIntoClientArea(-1), pure RGB(0,0,0) maps to alpha=0 transparent
        // rather than Color.FromArgb(0,0,0,0), eliminating white GDI resize boxes during expansion.
        e.Graphics.Clear(Color.Black);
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
        ApplyPlacementAndRegion(allowDelay: false);

        var env = await WebViewAssetHelper.CreateEnvironmentAsync(_configDir);
        await _webView.EnsureCoreWebView2Async(env);

        var core = _webView.CoreWebView2;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.AreDevToolsEnabled = !string.IsNullOrWhiteSpace(_devUrl);
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsZoomControlEnabled = false;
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
        _windowsTheme = windowsTheme;
        _currentSettings = settings;
        _transparencyEnabled = transparencyEnabled;
        ApplyPlacementAndRegion(allowDelay: false);
    }

    public void UpdateGeometry(NotchGeometryPayload geometry)
    {
        _currentGeometry = geometry;
        ApplyPlacementAndRegion(allowDelay: !_currentSettings.ReducedMotion);
    }

    public void SetOverlayHidden(bool hidden)
    {
        if (hidden)
        {
            _shrinkTimer.Stop();
            _acrylicSettleTimer.Stop();
            SetAcrylicEnabled(false);
            if (Visible) Hide();
            return;
        }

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
            ScheduleAcrylicSettle();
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

    private int GetShrinkDelayMs()
    {
        return _currentSettings.MotionSpeed switch
        {
            "snappy" => 260,
            "balanced" => 400,
            _ => 580,
        };
    }

    private void ApplyPlacementAndRegion(bool allowDelay)
    {
        if (!_currentGeometry.Visible)
        {
            SetOverlayHidden(true);
            return;
        }

        var screen = GetTargetScreen();
        var dpiScale = GetScreenDpiScale(screen);
        var targetBounds = GeometryHelper.ComputeNotchBounds(
            screen.Bounds,
            dpiScale,
            _currentGeometry.Width,
            _currentGeometry.Height,
            _currentSettings.TopOffsetPx);

        var pillLogicalW = _currentGeometry.PillWidth > 0 ? _currentGeometry.PillWidth : _currentGeometry.Width;
        var pillPhysicalW = (int)Math.Ceiling(pillLogicalW * dpiScale);
        var targetRadius = GeometryHelper.ScaleRadius(dpiScale, _currentGeometry.Radius);
        var externalWings = _currentGeometry.ExternalWings;

        var isGrowing = targetBounds.Width > Bounds.Width || targetBounds.Height > Bounds.Height;
        var isShrinking = targetBounds.Width < Bounds.Width || targetBounds.Height < Bounds.Height;

        if (!allowDelay || isGrowing || !isShrinking || Bounds.Width < 10 || Bounds.Height < 10)
        {
            _shrinkTimer.Stop();
            _acrylicSettleTimer.Stop();
            if (isGrowing)
            {
                SetAcrylicEnabled(false);
            }
            ApplyBoundsAndRegion(targetBounds, pillPhysicalW, targetRadius, externalWings);
            ScheduleAcrylicSettle();
            return;
        }

        // Disable acrylic before shrinking and delay Win32 region contraction until spring settles
        SetAcrylicEnabled(false);
        _acrylicSettleTimer.Stop();
        _pendingShrinkBounds = targetBounds;
        _pendingShrinkPillW = pillPhysicalW;
        _pendingShrinkRadius = targetRadius;
        _pendingShrinkExternalWings = externalWings;
        _shrinkTimer.Interval = GetShrinkDelayMs();
        _shrinkTimer.Stop();
        _shrinkTimer.Start();
    }

    private void ScheduleAcrylicSettle()
    {
        if (_currentGeometry.ExternalWings || !_transparencyEnabled || _currentSettings.BlurIntensity <= 0)
        {
            _acrylicSettleTimer.Stop();
            SetAcrylicEnabled(false);
            return;
        }

        _acrylicSettleTimer.Stop();
        _acrylicSettleTimer.Interval = _currentSettings.ReducedMotion ? 50 : GetShrinkDelayMs();
        _acrylicSettleTimer.Start();
    }

    private void ApplySettledAcrylic()
    {
        if (IsDisposed || Handle == IntPtr.Zero || !Visible) return;
        var enable = !_currentGeometry.ExternalWings && _transparencyEnabled && _currentSettings.BlurIntensity > 0;
        SetAcrylicEnabled(enable);
    }

    private void SetAcrylicEnabled(bool enable)
    {
        if (Handle == IntPtr.Zero) return;
        if (!enable)
        {
            if (_acrylicActive)
            {
                NativeMethods.ApplyAcrylicPolicy(Handle, NativeMethods.ACCENT_DISABLED, 0);
                _acrylicActive = false;
            }
            return;
        }

        var isLightTheme = _currentSettings.Theme == "light"
            || (_currentSettings.Theme == "auto" && _windowsTheme == "light");
        var abgrTint = isLightTheme ? 0x01F4F7FBu : 0x010C1018u;
        NativeMethods.ApplyAcrylicPolicy(Handle, NativeMethods.ACCENT_ENABLE_ACRYLICBLURBEHIND, abgrTint);
        _acrylicActive = true;
    }

    private void ApplyBoundsAndRegion(Rectangle bounds, int pillPhysicalW, int radiusPx, bool externalWings)
    {
        Bounds = bounds;

        _ = NativeMethods.SetWindowPos(
            Handle,
            NativeMethods.HWND_TOPMOST,
            bounds.X,
            bounds.Y,
            bounds.Width,
            bounds.Height,
            NativeMethods.SWP_NOACTIVATE | NativeMethods.SWP_SHOWWINDOW);

        if (Handle == IntPtr.Zero || bounds.Width <= 4 || bounds.Height <= 4) return;

        var clampedPillW = Math.Min(bounds.Width, Math.Max(20, pillPhysicalW));
        var pillLeft = (bounds.Width - clampedPillW) / 2;
        var pillRight = pillLeft + clampedPillW;
        var pillDiameter = Math.Min(Math.Min(clampedPillW, bounds.Height), radiusPx * 2);

        var pillRgn = NativeMethods.CreateRoundRectRgn(pillLeft, 0, pillRight, bounds.Height, pillDiameter, pillDiameter);
        if (pillRgn == IntPtr.Zero) return;

        if (!externalWings || bounds.Width <= clampedPillW + 16)
        {
            if (NativeMethods.SetWindowRgn(Handle, pillRgn, true) == 0)
            {
                _ = NativeMethods.DeleteObject(pillRgn);
            }
            return;
        }

        // Combine central pill with symmetric left & right external equalizer wing capsules
        var wingGap = Math.Max(4, (bounds.Width - clampedPillW) / 2);
        var wingH = Math.Min(bounds.Height, Math.Max(22, (int)Math.Round(bounds.Height * 0.78)));
        var wingTop = (bounds.Height - wingH) / 2;
        var wingRadius = wingH;

        var leftWing = NativeMethods.CreateRoundRectRgn(0, wingTop, Math.Max(8, wingGap - 4), wingTop + wingH, wingRadius, wingRadius);
        var rightWing = NativeMethods.CreateRoundRectRgn(Math.Min(bounds.Width - 8, pillRight + 4), wingTop, bounds.Width, wingTop + wingH, wingRadius, wingRadius);

        var combined = NativeMethods.CreateRectRgn(0, 0, 1, 1);
        _ = NativeMethods.CombineRgn(combined, pillRgn, leftWing, NativeMethods.RGN_OR);
        _ = NativeMethods.CombineRgn(combined, combined, rightWing, NativeMethods.RGN_OR);

        _ = NativeMethods.DeleteObject(pillRgn);
        if (leftWing != IntPtr.Zero) _ = NativeMethods.DeleteObject(leftWing);
        if (rightWing != IntPtr.Zero) _ = NativeMethods.DeleteObject(rightWing);

        if (NativeMethods.SetWindowRgn(Handle, combined, true) == 0)
        {
            _ = NativeMethods.DeleteObject(combined);
        }
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            _shrinkTimer.Dispose();
            _acrylicSettleTimer.Dispose();
            _webView.Dispose();
        }
        base.Dispose(disposing);
    }
}
