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

    private bool _webViewReady;
    private NotchGeometryPayload _currentGeometry = new();
    private NotchSettings _currentSettings = new();

    private Size _pendingShrinkContent;
    private RegionShape _pendingShrinkShape;

    /// <summary>
    /// Docked: flat on the anchored edge. EarPx: concave fillet radius (physical px) at that edge.
    /// PillW/H: the glass's exact physical size (unrounded), used to centre the region the way CSS does.
    /// </summary>
    // Where the glass actually is (window coordinates), for the visualizer drawn around it
    private Rectangle _pillLocal;
    private Rectangle _rowLocal;
    private int _pillRadiusPx;
    private bool _regionDocked;

    /// <summary>The island's glass on screen: pill rect, its corner radius, the whole row (incl. wings).</summary>
    public readonly record struct IslandGeometry(Rectangle Pill, int Radius, Rectangle Row, bool Docked, bool GrowsUp);

    public bool TryGetIslandGeometry(out IslandGeometry geometry)
    {
        geometry = default;
        if (!Visible || _pillLocal.Width <= 0 || _pillLocal.Height <= 0) return false;
        var origin = Bounds.Location;
        var pill = _pillLocal;
        pill.Offset(origin);
        var row = _rowLocal.Width > 0 ? _rowLocal : _pillLocal;
        row.Offset(origin);
        geometry = new IslandGeometry(pill, _pillRadiusPx, row, _regionDocked, _growUp);
        return true;
    }

    /// <summary>The UI's latest verdict on whether the visualizer may show.</summary>
    public bool VisualizerAllowed => _currentGeometry.VisualizerActive && _currentGeometry.Visible;

    /// <summary>The outline still has its old, larger size while the closing animation plays.</summary>
    public bool OutlineSettling => _shrinkTimer.Enabled;

    private readonly record struct RegionShape(
        bool Docked, int EarPx, double PillW, double H, double ContentW, double WingW, double WingH);
    private Size _appliedContent;
    private int _pendingShrinkPillW;
    private int _pendingShrinkRadius;
    private bool _pendingShrinkExternalWings;

    // User-chosen anchor (physical px): X = horizontal center of the notch, Y = its top edge.
    // Null means the default top-center placement driven by settings.
    private Point? _customAnchor;
    private bool _settingsApplied;
    private readonly System.Windows.Forms.Timer _dragTimer;
    private Point _dragStartCursor;
    private Point _dragStartWindow;
    private Point? _dragStartAnchor;
    private bool _dragStartGrowUp;
    // True when docked in the lower half: the notch's bottom edge is fixed and it expands upward
    private bool _growUp;

    public event Action? DragEnded;
    public event Action<bool>? NotchDockChanged;

    public bool GrowsUp => _growUp;

    public bool HasCustomPosition => _customAnchor.HasValue;

    private string PositionFilePath => Path.Combine(_configDir, "position.json");

    public NotchForm(string configDir, string? devUrl)
    {
        _configDir = configDir;
        _devUrl = devUrl;
        _customAnchor = LoadSavedAnchor();

        _dragTimer = new System.Windows.Forms.Timer { Interval = 8 };
        _dragTimer.Tick += (_, _) => DragTick();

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
            ApplyRegion(
                _pendingShrinkContent,
                _pendingShrinkPillW,
                _pendingShrinkRadius,
                _pendingShrinkExternalWings,
                _pendingShrinkShape);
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
        // No Windows acrylic blur here: it ignores SetWindowRgn and fills the whole canvas, which showed as a dark
        // box around the resting pill. The web UI draws the glass itself.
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

    public void UpdateVisualSettings(NotchSettings settings)
    {
        // Picking a different monitor in Settings snaps the notch back to that monitor's top-center
        if (_settingsApplied && settings.MonitorIndex != _currentSettings.MonitorIndex && _customAnchor.HasValue)
        {
            ClearCustomAnchor();
            NotchDockChanged?.Invoke(false);
        }
        _settingsApplied = true;
        _currentSettings = settings;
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
            if (_shrinkTimer.Enabled)
            {
                // Finish a pending shrink now so the window does not reappear with the old, larger outline
                _shrinkTimer.Stop();
                ApplyRegion(_pendingShrinkContent, _pendingShrinkPillW, _pendingShrinkRadius, _pendingShrinkExternalWings, _pendingShrinkShape);
            }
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
        if (_customAnchor is { } anchor)
        {
            return Screen.FromPoint(anchor);
        }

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

        // The window itself stays at a fixed "canvas" size (large enough for the expanded panel) and only its
        // region changes. Resizing the HWND on every hover/expand made Chromium paint stale/white gutters.
        var canvasW = Math.Max(_currentGeometry.CanvasWidth, _currentGeometry.Width);
        var canvasH = Math.Max(_currentGeometry.CanvasHeight, _currentGeometry.Height);
        var windowBounds = GeometryHelper.ComputeNotchBounds(
            screen.Bounds,
            dpiScale,
            canvasW,
            canvasH,
            // Docked shapes sit flush against the screen edge
            _currentGeometry.Docked ? 0 : _currentSettings.TopOffsetPx);
        // Only what is drawn has to stay on screen; the rest of the (wider) canvas may hang off the side, so a
        // resting island can touch the edge and corners. When it opens, the larger content pulls it back inward.
        var drawnW = (int)Math.Ceiling(Math.Max(_currentGeometry.Width, _currentGeometry.PillWidth) * dpiScale);
        windowBounds = ApplyCustomAnchor(windowBounds, screen, drawnW);
        var pillLogicalW = _currentGeometry.PillWidth > 0 ? _currentGeometry.PillWidth : _currentGeometry.Width;
        // Exact (fractional) physical size of the glass, so the region lands on the same pixels the web UI draws
        var shape = new RegionShape(
            _currentGeometry.Docked,
            _currentGeometry.Docked ? (int)Math.Round(_currentGeometry.EarRadius * dpiScale) : 0,
            pillLogicalW * dpiScale,
            _currentGeometry.Height * dpiScale,
            _currentGeometry.Width * dpiScale,
            _currentGeometry.WingWidth * dpiScale,
            _currentGeometry.WingHeight * dpiScale);

        var content = GeometryHelper.ComputeNotchBounds(Rectangle.Empty, dpiScale, _currentGeometry.Width, _currentGeometry.Height, 0).Size;
        var pillPhysicalW = (int)Math.Ceiling(pillLogicalW * dpiScale);
        var targetRadius = GeometryHelper.ScaleRadius(dpiScale, _currentGeometry.Radius);
        var externalWings = _currentGeometry.ExternalWings;

        if (windowBounds != Bounds)
        {
            // Canvas changed (first show, DPI/size setting, monitor, position): move/resize once, region applied below
            _shrinkTimer.Stop();
            SetWindowBounds(windowBounds);
            _appliedContent = Size.Empty;
        }

        var isGrowing = content.Width > _appliedContent.Width || content.Height > _appliedContent.Height;
        var isShrinking = content.Width < _appliedContent.Width || content.Height < _appliedContent.Height;

        if (!allowDelay || isGrowing || !isShrinking || _appliedContent.Width < 10 || _appliedContent.Height < 10)
        {
            _shrinkTimer.Stop();
            ApplyRegion(content, pillPhysicalW, targetRadius, externalWings, shape);
            return;
        }

        // Delay region contraction until the spring animation settles
        _pendingShrinkShape = shape;
        _pendingShrinkContent = content;
        _pendingShrinkPillW = pillPhysicalW;
        _pendingShrinkRadius = targetRadius;
        _pendingShrinkExternalWings = externalWings;
        // Already waiting: keep the running countdown and only take the newer target. Restarting it on every
        // update (they stream in while music plays) meant it never fired and the old, larger box stayed visible.
        if (_shrinkTimer.Enabled) return;
        _shrinkTimer.Interval = GetShrinkDelayMs();
        _shrinkTimer.Start();
    }

    private Rectangle ApplyCustomAnchor(Rectangle bounds, Screen screen, int drawnWidth)
    {
        if (_customAnchor is not { } anchor) return bounds;
        // Top dock: anchor.Y is the notch's top edge and it grows downward.
        // Bottom dock: anchor.Y is its bottom edge and it grows upward (window sits above the anchor).
        var y = _growUp ? anchor.Y - bounds.Height : anchor.Y;
        var work = screen.WorkingArea;
        var placed = ClampToScreen(new Rectangle(anchor.X - bounds.Width / 2, y, bounds.Width, bounds.Height), work);
        // Horizontally, keep only the drawn content inside the work area
        var half = Math.Min(bounds.Width, Math.Max(1, drawnWidth)) / 2;
        var cx = Math.Clamp(anchor.X, work.Left + half, Math.Max(work.Left + half, work.Right - half));
        return new Rectangle(cx - bounds.Width / 2, placed.Y, bounds.Width, bounds.Height);
    }

    /// <summary>Where the visible notch (the region's content box) sits inside the window.</summary>
    private Rectangle ContentRectInWindow()
    {
        var w = Math.Min(Bounds.Width, Math.Max(1, _appliedContent.Width));
        var h = Math.Min(Bounds.Height, Math.Max(1, _appliedContent.Height));
        var x = (Bounds.Width - w) / 2;
        var y = _growUp ? Bounds.Height - h : 0;
        return new Rectangle(x, y, w, h);
    }

    private static Rectangle ClampToScreen(Rectangle r, Rectangle screen)
    {
        var x = Math.Clamp(r.X, screen.Left, Math.Max(screen.Left, screen.Right - r.Width));
        var y = Math.Clamp(r.Y, screen.Top, Math.Max(screen.Top, screen.Bottom - r.Height));
        return new Rectangle(x, y, r.Width, r.Height);
    }

    /// <summary>
    /// Starts following the cursor while the left button stays held (press and drag from the UI).
    /// </summary>
    public void BeginDrag()
    {
        if (IsDisposed || _dragTimer.Enabled) return;
        if (!Visible || !IsPrimaryButtonDown())
        {
            // Always tell the UI the gesture is over, or it keeps ignoring hover/leave
            DragEnded?.Invoke();
            return;
        }

        _dragStartCursor = Cursor.Position;
        _dragStartWindow = Bounds.Location;
        _dragStartAnchor = _customAnchor;
        _dragStartGrowUp = _growUp;
        _dragTimer.Start();
    }

    private void DragTick()
    {
        var buttonDown = IsPrimaryButtonDown();
        var cancelled = (NativeMethods.GetAsyncKeyState(NativeMethods.VK_ESCAPE) & 0x8000) != 0;
        if (!buttonDown || cancelled)
        {
            EndDrag(cancelled);
            return;
        }

        var cursor = Cursor.Position;
        var desired = new Point(
            _dragStartWindow.X + (cursor.X - _dragStartCursor.X),
            _dragStartWindow.Y + (cursor.Y - _dragStartCursor.Y));

        // Keep only the visible notch on-screen; the (mostly transparent) window may hang off the edge,
        // so the pill can reach the bottom of the screen even though the window is expanded-size.
        var offset = ContentRectInWindow();
        var content = new Rectangle(desired.X + offset.X, desired.Y + offset.Y, offset.Width, offset.Height);
        var clamped = ClampToScreen(content, Screen.FromPoint(cursor).WorkingArea);
        var placed = new Point(clamped.X - offset.X, clamped.Y - offset.Y);

        if (placed != Bounds.Location)
        {
            _ = NativeMethods.SetWindowPos(
                Handle,
                NativeMethods.HWND_TOPMOST,
                placed.X,
                placed.Y,
                0,
                0,
                NativeMethods.SWP_NOSIZE | NativeMethods.SWP_NOACTIVATE);
        }
    }

    /// <summary>
    /// GetAsyncKeyState reports physical buttons; with "swap primary and secondary buttons" enabled
    /// the primary (logical left) button is the physical right one.
    /// </summary>
    private static bool IsPrimaryButtonDown()
    {
        var vk = SystemInformation.MouseButtonsSwapped ? NativeMethods.VK_RBUTTON : NativeMethods.VK_LBUTTON;
        return (NativeMethods.GetAsyncKeyState(vk) & 0x8000) != 0;
    }

    private void EndDrag(bool cancelled)
    {
        _dragTimer.Stop();
        if (cancelled)
        {
            _customAnchor = _dragStartAnchor;
            _growUp = _dragStartGrowUp;
        }
        else
        {
            // Dock to whichever half of the screen the notch was dropped in: lower half grows upward.
            var local = ContentRectInWindow();
            var content = new Rectangle(Bounds.X + local.X, Bounds.Y + local.Y, local.Width, local.Height);
            var work = Screen.FromRectangle(content).WorkingArea;
            var centerY = content.Top + content.Height / 2;
            _growUp = centerY > work.Top + work.Height / 2;
            _customAnchor = new Point(content.Left + content.Width / 2, _growUp ? content.Bottom : content.Top);
            SaveAnchor();
        }

        ApplyPlacementAndRegion(allowDelay: false);
        DragEnded?.Invoke();
        NotchDockChanged?.Invoke(_growUp);
    }

    /// <summary>Move the island by a few logical pixels (the Settings joystick); saves when the stick is let go.</summary>
    public void NudgeBy(int dxDip, int dyDip, bool save)
    {
        _glideTimer?.Stop();
        var content = ContentRectOnScreen();
        var dpi = DeviceDpi > 0 ? DeviceDpi / 96.0 : 1.0;
        MoveContentTo(content.X + (int)Math.Round(dxDip * dpi), content.Y + (int)Math.Round(dyDip * dpi), content.Size);
        if (save) SaveAnchor();
    }

    /// <summary>Glide to a spot on the screen: fractions 0..1 across and down the work area.</summary>
    public void GlideTo(double fx, double fy)
    {
        var start = ContentRectOnScreen();
        var work = Screen.FromRectangle(start).WorkingArea;
        const int margin = 0; // flush against the edges and into the corners
        var targetX = (int)Math.Round(work.Left + margin + (work.Width - start.Width - margin * 2) * Math.Clamp(fx, 0, 1));
        var targetY = (int)Math.Round(work.Top + (work.Height - start.Height) * Math.Clamp(fy, 0, 1));
        var t0 = Environment.TickCount64;
        _glideTimer?.Stop();
        _glideTimer ??= new System.Windows.Forms.Timer { Interval = 15 };
        _glideTick = (_, _) =>
        {
            var t = Math.Clamp((Environment.TickCount64 - t0) / 380.0, 0, 1);
            var e = 1 - Math.Pow(1 - t, 3); // ease out: fast start, soft landing
            MoveContentTo(
                (int)Math.Round(start.X + (targetX - start.X) * e),
                (int)Math.Round(start.Y + (targetY - start.Y) * e),
                start.Size);
            if (t >= 1)
            {
                _glideTimer!.Stop();
                SaveAnchor();
            }
        };
        _glideTimer.Tick -= OnGlideTick;
        _glideTimer.Tick += OnGlideTick;
        _glideTimer.Start();
    }

    private System.Windows.Forms.Timer? _glideTimer;
    private EventHandler? _glideTick;
    private void OnGlideTick(object? sender, EventArgs e) => _glideTick?.Invoke(sender, e);

    private Rectangle ContentRectOnScreen()
    {
        var local = ContentRectInWindow();
        return new Rectangle(Bounds.X + local.X, Bounds.Y + local.Y, local.Width, local.Height);
    }

    private void MoveContentTo(int left, int top, Size size)
    {
        var work = Screen.FromPoint(new Point(left + size.Width / 2, top + size.Height / 2)).WorkingArea;
        left = Math.Clamp(left, work.Left, Math.Max(work.Left, work.Right - size.Width));
        top = Math.Clamp(top, work.Top, Math.Max(work.Top, work.Bottom - size.Height));
        var wasUp = _growUp;
        // Same rule as dragging: in the lower half the island hangs from its bottom edge and opens upward
        _growUp = top + size.Height / 2 > work.Top + work.Height / 2;
        _customAnchor = new Point(left + size.Width / 2, _growUp ? top + size.Height : top);
        ApplyPlacementAndRegion(allowDelay: false);
        if (wasUp != _growUp) NotchDockChanged?.Invoke(_growUp);
    }

    public void ResetPosition()
    {
        _glideTimer?.Stop();
        ClearCustomAnchor();
        ApplyPlacementAndRegion(allowDelay: false);
        NotchDockChanged?.Invoke(_growUp);
    }

    private void ClearCustomAnchor()
    {
        _customAnchor = null;
        _growUp = false;
        try
        {
            if (File.Exists(PositionFilePath)) File.Delete(PositionFilePath);
        }
        catch
        {
            // Ignore IO failures; position simply won't persist
        }
    }

    private void SaveAnchor()
    {
        if (_customAnchor is not { } anchor) return;
        try
        {
            Directory.CreateDirectory(_configDir);
            File.WriteAllText(PositionFilePath, System.Text.Json.JsonSerializer.Serialize(new { x = anchor.X, y = anchor.Y, up = _growUp }));
        }
        catch
        {
            // Ignore IO failures
        }
    }

    private Point? LoadSavedAnchor()
    {
        try
        {
            if (!File.Exists(PositionFilePath)) return null;
            using var doc = System.Text.Json.JsonDocument.Parse(File.ReadAllText(PositionFilePath));
            var p = new Point(doc.RootElement.GetProperty("x").GetInt32(), doc.RootElement.GetProperty("y").GetInt32());
            var up = doc.RootElement.TryGetProperty("up", out var upProp) && upProp.ValueKind == System.Text.Json.JsonValueKind.True;
            // A bottom-docked anchor is the notch's bottom edge, which can sit exactly on the screen's bottom row
            var probe = up ? new Point(p.X, p.Y - 1) : p;
            // Ignore a saved spot whose monitor is no longer connected
            if (!Screen.AllScreens.Any(s => s.Bounds.Contains(probe))) return null;
            _growUp = up;
            return p;
        }
        catch
        {
            return null;
        }
    }

    private void SetWindowBounds(Rectangle bounds)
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
    }

    /// <summary>
    /// Shapes the fixed-size window down to the visible notch: a content box of <paramref name="content"/> size,
    /// horizontally centered at the top of the window (matching the web UI's top-center layout).
    /// </summary>
    private void ApplyRegion(Size content, int pillPhysicalW, int radiusPx, bool externalWings, RegionShape shape)
    {
        _appliedContent = content;
        if (Handle == IntPtr.Zero || content.Width <= 4 || content.Height <= 4) return;

        var contentW = Math.Min(Bounds.Width, content.Width);
        // The web UI centres the glass at fractional DIP positions; round the same exact edges here instead of
        // ceil-ing the size and integer-centring it (that left the region ~1px off, so small shapes looked lopsided).
        var contentH = shape.H > 0 ? Math.Min(Bounds.Height, (int)Math.Round(shape.H)) : Math.Min(Bounds.Height, content.Height);
        var x0 = (Bounds.Width - contentW) / 2;
        // Bottom-docked: the content box hugs the window's bottom edge (the web UI aligns to the bottom too)
        var y0 = _growUp ? Bounds.Height - contentH : 0;
        var y1 = y0 + contentH;

        var ear = shape.Docked ? Math.Max(0, shape.EarPx) : 0;
        var exactPillW = shape.PillW > 0 ? shape.PillW : pillPhysicalW;
        exactPillW = Math.Min(contentW - ear * 2, Math.Max(20, exactPillW));
        var pillLeft = (int)Math.Round((Bounds.Width - exactPillW) / 2.0);
        var pillRight = (int)Math.Round((Bounds.Width + exactPillW) / 2.0);
        var clampedPillW = pillRight - pillLeft;
        var pillDiameter = Math.Max(2, Math.Min(Math.Min(clampedPillW, contentH * (shape.Docked ? 2 : 1)), radiusPx * 2));

        // Docked: extend the rounded rect past the anchored edge by one corner so those corners fall outside
        // the content box (they are clipped by the window or covered by the extension), leaving it square there.
        var pillTop = shape.Docked && !_growUp ? y0 - pillDiameter : y0;
        var pillBottom = shape.Docked && _growUp ? y1 + pillDiameter : y1;
        var region = NativeMethods.CreateRoundRectRgn(pillLeft, pillTop, pillRight, pillBottom, pillDiameter, pillDiameter);
        if (region == IntPtr.Zero) return;

        _pillLocal = Rectangle.FromLTRB(pillLeft, y0, pillRight, y1);
        _pillRadiusPx = pillDiameter / 2;
        _regionDocked = shape.Docked;
        var rowW = shape.ContentW > 0 ? shape.ContentW : contentW;
        _rowLocal = Rectangle.FromLTRB(
            (int)Math.Round((Bounds.Width - rowW) / 2.0), y0, (int)Math.Round((Bounds.Width + rowW) / 2.0), y1);

        if (shape.Docked)
        {
            // Clip the overhang back to the content box so a docked shape never covers more than it draws
            ClipRegion(region, pillLeft, y0, pillRight, y1);
        }

        if (ear > 0)
        {
            // Concave fillets: ear×ear squares beside the pill at the anchored edge, minus a circle centred on the
            // square's outer free-side corner (mirrors the CSS mask in GlassSurface).
            var edgeTop = _growUp ? y1 - ear : y0;
            var circleCy = _growUp ? y1 - ear : y0 + ear;
            UnionRegion(region, BuildEar(pillLeft - ear, edgeTop, ear, pillLeft - ear, circleCy));
            UnionRegion(region, BuildEar(pillRight, edgeTop, ear, pillRight + ear, circleCy));
        }

        if (externalWings && shape.WingW > 4 && shape.WingH > 4 && shape.ContentW > exactPillW + ear * 2 + 8)
        {
            // Wings sit at the outer ends of the centred row and are vertically centred on the pill. Cut each
            // 1px inside the drawn wing so the drawing always covers its region (no desktop sliver at the edge).
            var rowLeft = (Bounds.Width - shape.ContentW) / 2.0;
            var rowRight = (Bounds.Width + shape.ContentW) / 2.0;
            var cy = y0 + contentH / 2.0;
            var top = (int)Math.Round(cy - shape.WingH / 2.0) + 1;
            var bottom = (int)Math.Round(cy + shape.WingH / 2.0) - 1;
            var d = Math.Max(2, bottom - top);

            UnionRegion(region, NativeMethods.CreateRoundRectRgn(
                (int)Math.Round(rowLeft) + 1, top, (int)Math.Round(rowLeft + shape.WingW) - 1, bottom, d, d));
            UnionRegion(region, NativeMethods.CreateRoundRectRgn(
                (int)Math.Round(rowRight - shape.WingW) + 1, top, (int)Math.Round(rowRight) - 1, bottom, d, d));
        }

        if (NativeMethods.SetWindowRgn(Handle, region, true) == 0)
        {
            _ = NativeMethods.DeleteObject(region);
        }
    }

    private static IntPtr BuildEar(int left, int top, int size, int circleCx, int circleCy)
    {
        var square = NativeMethods.CreateRectRgn(left, top, left + size, top + size);
        var circle = NativeMethods.CreateEllipticRgn(circleCx - size, circleCy - size, circleCx + size, circleCy + size);
        if (square != IntPtr.Zero && circle != IntPtr.Zero)
        {
            _ = NativeMethods.CombineRgn(square, square, circle, NativeMethods.RGN_DIFF);
        }
        if (circle != IntPtr.Zero) _ = NativeMethods.DeleteObject(circle);
        return square;
    }

    /// <summary>ORs <paramref name="part"/> into <paramref name="target"/> and frees it.</summary>
    private static void UnionRegion(IntPtr target, IntPtr part)
    {
        if (part == IntPtr.Zero) return;
        _ = NativeMethods.CombineRgn(target, target, part, NativeMethods.RGN_OR);
        _ = NativeMethods.DeleteObject(part);
    }

    private static void ClipRegion(IntPtr target, int left, int top, int right, int bottom)
    {
        var box = NativeMethods.CreateRectRgn(left, top, right, bottom);
        if (box == IntPtr.Zero) return;
        _ = NativeMethods.CombineRgn(target, target, box, NativeMethods.RGN_AND);
        _ = NativeMethods.DeleteObject(box);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            _shrinkTimer.Dispose();
            _dragTimer.Dispose();
            _webView.Dispose();
        }
        base.Dispose(disposing);
    }
}
