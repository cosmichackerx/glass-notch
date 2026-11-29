using GlassNotch.Host.Interop;

namespace GlassNotch.Host.Services;

public sealed class FullscreenMonitorService
{
    private readonly HashSet<IntPtr> _ignoredWindows = new();

    public void RegisterOwnWindow(IntPtr hwnd)
    {
        if (hwnd != IntPtr.Zero)
        {
            _ignoredWindows.Add(hwnd);
        }
    }

    public bool IsFullscreenActive(IntPtr targetMonitor)
    {
        try
        {
            if (NativeMethods.SHQueryUserNotificationState(out var state) == 0)
            {
                if (state is NativeMethods.QUERY_USER_NOTIFICATION_STATE.QUNS_RUNNING_D3D_FULL_SCREEN
                    or NativeMethods.QUERY_USER_NOTIFICATION_STATE.QUNS_PRESENTATION_MODE)
                {
                    return true;
                }
            }

            var fg = NativeMethods.GetForegroundWindow();
            if (fg == IntPtr.Zero || _ignoredWindows.Contains(fg))
            {
                return false;
            }

            if (fg == NativeMethods.GetShellWindow() || fg == NativeMethods.GetDesktopWindow())
            {
                return false;
            }

            if (!NativeMethods.GetWindowRect(fg, out var winRect))
            {
                return false;
            }

            var fgMonitor = NativeMethods.MonitorFromWindow(fg, NativeMethods.MONITOR_DEFAULTTONEAREST);
            if (targetMonitor != IntPtr.Zero && fgMonitor != targetMonitor)
            {
                return false;
            }

            var monInfo = new NativeMethods.MONITORINFO { cbSize = (uint)System.Runtime.InteropServices.Marshal.SizeOf<NativeMethods.MONITORINFO>() };
            if (!NativeMethods.GetMonitorInfo(fgMonitor, ref monInfo))
            {
                return false;
            }

            return IsWindowCoveringMonitor(
                Rectangle.FromLTRB(winRect.Left, winRect.Top, winRect.Right, winRect.Bottom),
                Rectangle.FromLTRB(monInfo.rcMonitor.Left, monInfo.rcMonitor.Top, monInfo.rcMonitor.Right, monInfo.rcMonitor.Bottom));
        }
        catch
        {
            return false;
        }
    }

    public static bool IsWindowCoveringMonitor(Rectangle windowRect, Rectangle monitorRect)
    {
        const int tolerancePx = 2;
        return windowRect.Left <= monitorRect.Left + tolerancePx
            && windowRect.Top <= monitorRect.Top + tolerancePx
            && windowRect.Right >= monitorRect.Right - tolerancePx
            && windowRect.Bottom >= monitorRect.Bottom - tolerancePx;
    }
}
