using System.Runtime.InteropServices;
using GlassNotch.Host.Models;
using Windows.Devices.Display;

namespace GlassNotch.Host.Services;

/// <summary>
/// Describes the screen the island sits on (panel type, brightness, colour range, refresh rate) and the kind of PC,
/// from what the monitor itself reports to Windows. Nothing here is guessed silently: <see cref="DisplayProfile.PanelSource"/>
/// says whether the panel type was reported, estimated from its black level, or unknown.
/// </summary>
public sealed class DisplayProfileService
{
    private const double SrgbTriangle = 0.11205; // area of the sRGB triangle in CIE xy
    private string _key = string.Empty;
    private DisplayProfile _latest = new();

    /// <summary>The last known profile; starts a background read when the screen or its mode has changed.</summary>
    public DisplayProfile Read(Screen screen)
    {
        var hz = RefreshRate(screen.DeviceName);
        var interfaceId = MonitorInterfaceId(screen.DeviceName);
        var key = $"{interfaceId}|{hz}|{screen.Bounds}";
        if (key != _key)
        {
            _key = key;
            _ = LoadAsync(key, interfaceId, hz);
        }
        return _latest;
    }

    private async Task LoadAsync(string key, string interfaceId, int hz)
    {
        var profile = new DisplayProfile { RefreshHz = hz, FormFactor = FormFactor() };
        try
        {
            var monitor = interfaceId.Length > 0 ? await DisplayMonitor.FromInterfaceIdAsync(interfaceId) : null;
            if (monitor is not null)
            {
                var technology = 0;
                foreach (var kind in new[] { DisplayMonitorDescriptorKind.DisplayId, DisplayMonitorDescriptorKind.Edid })
                {
                    if (technology != 0) break;
                    try { technology = PanelTechnology(monitor.GetDescriptor(kind)); }
                    catch (Exception ex) when (ex is COMException or ArgumentException) { /* this monitor has no such descriptor */ }
                }

                var (panel, source) = ClassifyPanel(technology, monitor.MinLuminanceInNits, monitor.MaxLuminanceInNits);
                var size = monitor.PhysicalSizeInInches;
                profile = profile with
                {
                    Panel = panel,
                    PanelSource = source,
                    IsInternal = monitor.ConnectionKind == DisplayMonitorConnectionKind.Internal,
                    MaxNits = (int)Math.Round(monitor.MaxLuminanceInNits),
                    Gamut = ClassifyGamut(
                        (monitor.RedPrimary.X, monitor.RedPrimary.Y),
                        (monitor.GreenPrimary.X, monitor.GreenPrimary.Y),
                        (monitor.BluePrimary.X, monitor.BluePrimary.Y)),
                    SizeInches = size is { } s ? Math.Round(Math.Sqrt(s.Width * s.Width + s.Height * s.Height), 1) : 0,
                };
            }
        }
        catch (Exception ex) when (ex is COMException or ArgumentException or InvalidOperationException or UnauthorizedAccessException)
        {
            // Virtual and remote displays describe nothing; the neutral profile keeps the standard look
        }
        if (key == _key) _latest = profile;
    }

    /// <summary>
    /// Display technology from a DisplayID 2.x "display parameters" block (0x21): 0 = not stated, 1 = LCD, 2 = OLED.
    /// Accepts a bare DisplayID section or an EDID carrying one in an extension block (tag 0x70).
    /// </summary>
    public static int PanelTechnology(byte[]? data)
    {
        if (data is null || data.Length < 8) return 0;
        var isEdid = data[0] == 0x00 && data[1] == 0xFF && data[7] == 0x00;
        if (!isEdid) return TechnologyInSection(data, 0, data.Length);
        for (var block = 128; block + 128 <= data.Length; block += 128)
        {
            if (data[block] != 0x70) continue;
            var found = TechnologyInSection(data, block + 1, block + 127);
            if (found != 0) return found;
        }
        return 0;
    }

    private static int TechnologyInSection(byte[] data, int start, int limit)
    {
        // Section header: version, payload length, use case, extension count. Block 0x21 is defined for 2.x only.
        if (start + 4 > limit || data[start] >> 4 != 2) return 0;
        var end = Math.Min(limit, start + 4 + data[start + 1]);
        for (var i = start + 4; i + 3 <= end;)
        {
            var length = data[i + 2];
            if (data[i] == 0x21 && length > 27 && i + 3 + 27 < end)
            {
                var technology = (data[i + 3 + 27] >> 4) & 0x7;
                return technology is 1 or 2 ? technology : 0;
            }
            if (data[i] == 0 && length == 0) break; // padding
            i += 3 + length;
        }
        return 0;
    }

    /// <summary>Reported technology wins; otherwise a near-perfect black level on a bright panel means "probably OLED".</summary>
    public static (string Panel, string Source) ClassifyPanel(int technology, double minNits, double maxNits) => technology switch
    {
        2 => ("oled", "reported"),
        1 => ("lcd", "reported"),
        _ when maxNits <= 0 || minNits <= 0 => ("unknown", "none"),
        _ when minNits <= 0.001 && maxNits >= 300 => ("oled", "estimated"),
        _ when minNits >= 0.02 => ("lcd", "estimated"),
        _ => ("unknown", "none"), // in between: could be a local-dimming LCD, so don't claim either
    };

    /// <summary>Colour range compared with sRGB: "narrow", "srgb" or "wide".</summary>
    public static string ClassifyGamut((double X, double Y) r, (double X, double Y) g, (double X, double Y) b)
    {
        var area = Math.Abs((g.X - r.X) * (b.Y - r.Y) - (b.X - r.X) * (g.Y - r.Y)) / 2;
        var ratio = area / SrgbTriangle;
        return ratio <= 0.05 ? "srgb" : ratio < 0.85 ? "narrow" : ratio > 1.15 ? "wide" : "srgb";
    }

    private static string FormFactor() => PowerDeterminePlatformRoleEx(2) switch
    {
        2 => "laptop",
        8 => "tablet",
        _ => "desktop",
    };

    private static int RefreshRate(string deviceName)
    {
        var mode = new DevMode { Size = (ushort)Marshal.SizeOf<DevMode>() };
        // 0 and 1 mean "hardware default"
        return EnumDisplaySettings(deviceName, -1, ref mode) && mode.DisplayFrequency > 1 ? (int)mode.DisplayFrequency : 60;
    }

    private static string MonitorInterfaceId(string deviceName)
    {
        var device = new DisplayDevice { Size = Marshal.SizeOf<DisplayDevice>() };
        return EnumDisplayDevices(deviceName, 0, ref device, 1) ? device.DeviceId : string.Empty;
    }

    [DllImport("powrprof.dll")]
    private static extern int PowerDeterminePlatformRoleEx(uint version);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "EnumDisplayDevicesW")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool EnumDisplayDevices(string device, uint index, ref DisplayDevice info, uint flags);

    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "EnumDisplaySettingsW")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool EnumDisplaySettings(string device, int mode, ref DevMode info);

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct DisplayDevice
    {
        public int Size;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceString;
        public uint StateFlags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceId;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceKey;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct DevMode
    {
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName;
        public ushort SpecVersion;
        public ushort DriverVersion;
        public ushort Size;
        public ushort DriverExtra;
        public uint Fields;
        public int PositionX;
        public int PositionY;
        public uint DisplayOrientation;
        public uint DisplayFixedOutput;
        public short Color;
        public short Duplex;
        public short YResolution;
        public short TTOption;
        public short Collate;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string FormName;
        public ushort LogPixels;
        public uint BitsPerPel;
        public uint PelsWidth;
        public uint PelsHeight;
        public uint DisplayFlags;
        public uint DisplayFrequency;
        public uint IcmMethod;
        public uint IcmIntent;
        public uint MediaType;
        public uint DitherType;
        public uint Reserved1;
        public uint Reserved2;
        public uint PanningWidth;
        public uint PanningHeight;
    }
}
