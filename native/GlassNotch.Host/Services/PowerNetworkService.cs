using System.Runtime.InteropServices;
using System.Text;
using GlassNotch.Host.Interop;
using GlassNotch.Host.Models;
using Microsoft.Win32;

namespace GlassNotch.Host.Services;

public static class PowerNetworkService
{
    public static (bool HasBattery, int Percent, bool IsCharging, bool BatterySaver) ReadPowerStatus()
    {
        if (!NativeMethods.GetSystemPowerStatus(out var status))
        {
            return (false, 100, true, false);
        }

        // BatteryFlag 128 = No system battery; 255 = Unknown
        var noBattery = (status.BatteryFlag & 128) != 0 || status.BatteryFlag == 255;
        var hasBattery = !noBattery && status.BatteryLifePercent <= 100;
        var percent = hasBattery ? (int)status.BatteryLifePercent : 100;
        var isCharging = status.ACLineStatus == 1 || (status.BatteryFlag & 8) != 0;
        var batterySaver = (status.SystemStatusFlag & 1) != 0;

        return (hasBattery, percent, isCharging, batterySaver);
    }

    public static (bool Connected, string Ssid, int Signal) ReadWifiStatus()
    {
        var handle = IntPtr.Zero;
        var listPtr = IntPtr.Zero;
        try
        {
            if (NativeMethods.WlanOpenHandle(2, IntPtr.Zero, out _, out handle) != 0)
            {
                return (false, string.Empty, 0);
            }

            if (NativeMethods.WlanEnumInterfaces(handle, IntPtr.Zero, out listPtr) != 0 || listPtr == IntPtr.Zero)
            {
                return (false, string.Empty, 0);
            }

            var list = Marshal.PtrToStructure<NativeMethods.WLAN_INTERFACE_INFO_LIST>(listPtr);
            var itemSize = Marshal.SizeOf<NativeMethods.WLAN_INTERFACE_INFO>();
            var offset = Marshal.SizeOf<NativeMethods.WLAN_INTERFACE_INFO_LIST>();

            for (var i = 0; i < list.dwNumberOfItems; i++)
            {
                var ifacePtr = IntPtr.Add(listPtr, offset + i * itemSize);
                var iface = Marshal.PtrToStructure<NativeMethods.WLAN_INTERFACE_INFO>(ifacePtr);
                if (iface.isState != 1) continue; // wlan_interface_state_connected

                var guid = iface.InterfaceGuid;
                if (NativeMethods.WlanQueryInterface(
                        handle,
                        ref guid,
                        NativeMethods.WLAN_INTF_OPCODE_CURRENT_CONNECTION,
                        IntPtr.Zero,
                        out _,
                        out var dataPtr,
                        out _) == 0 && dataPtr != IntPtr.Zero)
                {
                    try
                    {
                        var conn = Marshal.PtrToStructure<NativeMethods.WLAN_CONNECTION_ATTRIBUTES>(dataPtr);
                        var ssidLen = (int)Math.Min(conn.wlanAssociationAttributes.dot11Ssid.uSSIDLength, 32);
                        var ssid = ssidLen > 0
                            ? Encoding.UTF8.GetString(conn.wlanAssociationAttributes.dot11Ssid.ucSSID, 0, ssidLen)
                            : conn.strProfileName;
                        var signal = (int)Math.Clamp(conn.wlanAssociationAttributes.wlanSignalQuality, 0u, 100u);
                        return (true, ssid, signal);
                    }
                    finally
                    {
                        NativeMethods.WlanFreeMemory(dataPtr);
                    }
                }
            }
        }
        catch
        {
            // Ignore WLAN failures on desktops without Wi-Fi cards
        }
        finally
        {
            if (listPtr != IntPtr.Zero) NativeMethods.WlanFreeMemory(listPtr);
            if (handle != IntPtr.Zero) _ = NativeMethods.WlanCloseHandle(handle, IntPtr.Zero);
        }

        return (false, string.Empty, 0);
    }

    public static (string WindowsTheme, bool TransparencyEnabled) ReadPersonalization()
    {
        var theme = "dark";
        var transparency = true;
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize");
            if (key is not null)
            {
                if (key.GetValue("AppsUseLightTheme") is int lightVal)
                {
                    theme = lightVal == 1 ? "light" : "dark";
                }
                if (key.GetValue("EnableTransparency") is int transVal)
                {
                    transparency = transVal == 1;
                }
            }
        }
        catch
        {
            // Default cleanly
        }

        return (theme, transparency);
    }

    public static string ToggleWindowsTheme()
    {
        var current = ReadPersonalization().WindowsTheme;
        var nextLightVal = current == "dark" ? 1 : 0;
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(
                @"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize",
                writable: true);
            if (key is not null)
            {
                key.SetValue("AppsUseLightTheme", nextLightVal, RegistryValueKind.DWord);
                key.SetValue("SystemUsesLightTheme", nextLightVal, RegistryValueKind.DWord);
                NativeMethods.BroadcastImmersiveColorSet();
            }
        }
        catch
        {
            // Ignore registry write failures
        }

        return nextLightVal == 1 ? "light" : "dark";
    }

    public static IReadOnlyList<MonitorDescriptor> EnumerateMonitors()
    {
        var screens = Screen.AllScreens;
        var list = new List<MonitorDescriptor>(screens.Length);

        for (var i = 0; i < screens.Length; i++)
        {
            var s = screens[i];
            var dpiScale = 1.0;
            try
            {
                var center = new System.Drawing.Point(s.Bounds.Left + s.Bounds.Width / 2, s.Bounds.Top + s.Bounds.Height / 2);
                var hMon = NativeMethods.MonitorFromPoint(center, NativeMethods.MONITOR_DEFAULTTONEAREST);
                if (hMon != IntPtr.Zero && NativeMethods.GetDpiForMonitor(hMon, NativeMethods.MDT_EFFECTIVE_DPI, out var dpiX, out _) == 0 && dpiX > 0)
                {
                    dpiScale = Math.Round(dpiX / 96.0, 2);
                }
            }
            catch
            {
                dpiScale = 1.0;
            }

            list.Add(new MonitorDescriptor
            {
                Index = i,
                Name = s.Primary ? $"Primary Display ({s.Bounds.Width}×{s.Bounds.Height})" : $"Display {i + 1} ({s.Bounds.Width}×{s.Bounds.Height})",
                Width = s.Bounds.Width,
                Height = s.Bounds.Height,
                DpiScale = dpiScale,
                IsPrimary = s.Primary,
            });
        }

        return list;
    }
}
