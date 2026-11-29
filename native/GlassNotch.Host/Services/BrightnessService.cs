using System.Management;

namespace GlassNotch.Host.Services;

public static class BrightnessService
{
    public static (bool Supported, int Percent) ReadBrightness()
    {
        try
        {
            using var searcher = new ManagementObjectSearcher(
                @"root\WMI",
                "SELECT CurrentBrightness FROM WmiMonitorBrightness");
            using var results = searcher.Get();
            foreach (var obj in results)
            {
                if (obj["CurrentBrightness"] is byte b)
                {
                    return (true, Math.Clamp((int)b, 0, 100));
                }
            }
        }
        catch
        {
            // Desktop monitors without WMI/DDC brightness support land here safely
        }

        return (false, 100);
    }

    public static bool SetBrightness(int percent)
    {
        try
        {
            var clamped = (byte)Math.Clamp(percent, 0, 100);
            using var mclass = new ManagementClass(@"root\WMI", "WmiMonitorBrightnessMethods", null);
            using var instances = mclass.GetInstances();
            foreach (ManagementObject instance in instances)
            {
                _ = instance.InvokeMethod("WmiSetBrightness", [1u, clamped]);
                return true;
            }
        }
        catch
        {
            // Unsupported on external monitors
        }

        return false;
    }
}
