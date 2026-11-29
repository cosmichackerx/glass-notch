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
    public event Action<string[]>? FilesDropped;
    public event Action? NavigationReady;

    private readonly WebView2 _webView;
    private readonly BackdropWindow _backdrop;
    private readonly string _configDir;
    private readonly string? _devUrl;
    private readonly System.Windows.Forms.Timer _animTimer;
    private readonly System.Windows.Forms.Timer _shrinkTimer;

    private bool _webViewReady;
    private NotchGeometryPayload _currentGeometry = new();
    private NotchSettings _currentSettings = new();
    private string _effectiveTheme = "dark";
    private bool _transparencyEnabled = true;

    private Rectangle _animStartBounds;
    private Rectangle _animTargetBounds;
    private int _animStartRadius;
    private int _animTargetRadius;
    private long _animStartTick;
    private const int AnimDurationMs = 220;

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
        SetStyle(ControlStyles.Selectable | ControlStyles.ResizeRedraw, false);

        _backdrop = new BackdropWindow();

        _webView = new WebView2
        {
            Dock = DockStyle.Fill,
            DefaultBackgroundColor = Color.Transparent,
            AllowExternalDrop = true,
        };
        Controls.Add(_webView);

        _animTimer = new System.Windows.Forms.Timer { Interval = 16 };
        _animTimer.Tick += OnAnimationTick;

        _shrinkTimer = new System.Windows.Forms.Timer { Interval = 260 };
        _shrinkTimer.Tick += (_, _) =>
        {
            _shrinkTimer.Stop();
            ApplyOverlayBoundsImmediate(_animTargetBounds, _animTargetRadius);
        };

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

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        NativeMethods.ExtendFrameFullGlass(Handle);
    }

    protected override void OnPaintBackground(PaintEventArgs e)
    {
        e.Graphics.Clear(Color.FromArgb(0, 0, 0, 0));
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
        ApplyPlacementAndRegion(animate: false);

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
        _currentSettings = settings;
        _effectiveTheme = settings.Theme == "auto" ? windowsTheme : settings.Theme;
        _transparencyEnabled = transparencyEnabled;
        ApplyPlacementAndRegion(animate: false);
    }

    public void UpdateGeometry(NotchGeometryPayload geometry)
    {
        _currentGeometry = geometry;
        ApplyPlacementAndRegion(animate: !_currentSettings.ReducedMotion);
    }

    public void SetOverlayHidden(bool hidden)
    {
        if (hidden)
        {
            _animTimer.Stop();
            _shrinkTimer.Stop();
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

    private void ApplyPlacementAndRegion(bool animate)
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
        var targetRadius = GeometryHelper.ScaleRadius(dpiScale, _currentGeometry.Radius);

        ApplyBackdropPolicy();

        if (!animate || Bounds.Width < 10 || Bounds.Height < 10)
        {
            _animTimer.Stop();
            _shrinkTimer.Stop();
            _animStartRadius = targetRadius;
            ApplyOverlayBoundsImmediate(targetBounds, targetRadius);
            ApplyBackdropBoundsImmediate(targetBounds, targetRadius);
            return;
        }

        var isGrowing = targetBounds.Width > Bounds.Width || targetBounds.Height > Bounds.Height;
        _animStartBounds = _backdrop.Bounds.Width > 0 ? _backdrop.Bounds : Bounds;
        _animTargetBounds = targetBounds;
        _animStartRadius = _animStartRadius > 0 ? _animStartRadius : targetRadius;
        _animTargetRadius = targetRadius;
        _animStartTick = Environment.TickCount64;

        if (isGrowing)
        {
            _shrinkTimer.Stop();
            ApplyOverlayBoundsImmediate(targetBounds, targetRadius);
        }
        else
        {
            // Keep overlay spacious during collapse so Framer Motion finishes smoothly before tightening click-through
            _shrinkTimer.Stop();
            _shrinkTimer.Start();
        }

        _animTimer.Start();
    }

    private void OnAnimationTick(object? sender, EventArgs e)
    {
        var elapsed = (double)(Environment.TickCount64 - _animStartTick);
        var t = Math.Clamp(elapsed / AnimDurationMs, 0.0, 1.0);
        var eased = 1.0 - Math.Pow(1.0 - t, 3.0);

        var w = (int)Math.Round(_animStartBounds.Width + (_animTargetBounds.Width - _animStartBounds.Width) * eased);
        var h = (int)Math.Round(_animStartBounds.Height + (_animTargetBounds.Height - _animStartBounds.Height) * eased);
        var x = (int)Math.Round(_animStartBounds.X + (_animTargetBounds.X - _animStartBounds.X) * eased);
        var y = (int)Math.Round(_animStartBounds.Y + (_animTargetBounds.Y - _animStartBounds.Y) * eased);
        var r = (int)Math.Round(_animStartRadius + (_animTargetRadius - _animStartRadius) * eased);

        ApplyBackdropBoundsImmediate(new Rectangle(x, y, w, h), r);

        if (t >= 1.0)
        {
            _animTimer.Stop();
            _animStartRadius = _animTargetRadius;
        }
    }

    private void ApplyOverlayBoundsImmediate(Rectangle bounds, int radiusPx)
    {
        Bounds = bounds;
        ApplyRoundedRegion(Handle, bounds.Width, bounds.Height, radiusPx, insetPx: 0);

        _ = NativeMethods.SetWindowPos(
            Handle,
            NativeMethods.HWND_TOPMOST,
            bounds.X,
            bounds.Y,
            bounds.Width,
            bounds.Height,
            NativeMethods.SWP_NOACTIVATE | NativeMethods.SWP_SHOWWINDOW);
    }

    private void ApplyBackdropBoundsImmediate(Rectangle bounds, int radiusPx)
    {
        _backdrop.Bounds = bounds;
        ApplyRoundedRegion(_backdrop.Handle, bounds.Width, bounds.Height, radiusPx, insetPx: 1);

        _ = NativeMethods.SetWindowPos(
            _backdrop.Handle,
            Handle,
            bounds.X,
            bounds.Y,
            bounds.Width,
            bounds.Height,
            NativeMethods.SWP_NOACTIVATE | NativeMethods.SWP_SHOWWINDOW);
    }

    private void ApplyBackdropPolicy()
    {
        var isDark = _effectiveTheme != "light";
        var blurAlpha = (byte)Math.Clamp((int)Math.Round(110 + (_currentSettings.BlurIntensity / 100.0) * 90), 80, 220);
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
    }

    private static void ApplyRoundedRegion(IntPtr hwnd, int width, int height, int radius, int insetPx)
    {
        if (hwnd == IntPtr.Zero || width <= 4 || height <= 4) return;
        var w = Math.Max(4, width - insetPx * 2);
        var h = Math.Max(4, height - insetPx * 2);
        var r = Math.Max(2, radius - insetPx);
        var diameter = Math.Min(Math.Min(w, h), r * 2);
        var rgn = NativeMethods.CreateRoundRectRgn(insetPx, insetPx, width - insetPx, height - insetPx, diameter, diameter);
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
            _animTimer.Dispose();
            _shrinkTimer.Dispose();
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
            BackColor = Color.Black;
            SetStyle(ControlStyles.Selectable, false);
        }

        protected override bool ShowWithoutActivation => true;

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            NativeMethods.ExtendFrameFullGlass(Handle);
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            e.Graphics.Clear(Color.FromArgb(0, 0, 0, 0));
        }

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
