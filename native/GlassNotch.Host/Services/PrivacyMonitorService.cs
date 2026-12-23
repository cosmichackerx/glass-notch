using Microsoft.Win32;

namespace GlassNotch.Host.Services;

/// <summary>
/// Which apps are using the microphone or camera right now. Windows records every capture session under
/// CapabilityAccessManager\ConsentStore: an entry whose LastUsedTimeStop is 0 (and was started) is live.
/// Read-only and local; nothing is stored.
/// </summary>
public static class PrivacyMonitorService
{
    private const string ConsentStore = @"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore";

    public readonly record struct Usage(bool InUse, string App);

    public static Usage Read(string capability)
    {
        try
        {
            using var root = Registry.CurrentUser.OpenSubKey($@"{ConsentStore}\{capability}");
            if (root is null) return default;

            // Desktop (non-Store) apps live under NonPackaged, keyed by their path with '#' for '\'
            using (var nonPackaged = root.OpenSubKey("NonPackaged"))
            {
                if (nonPackaged is not null)
                {
                    foreach (var name in nonPackaged.GetSubKeyNames())
                    {
                        using var app = nonPackaged.OpenSubKey(name);
                        if (IsLive(app)) return new Usage(true, FriendlyFromPath(name));
                    }
                }
            }

            // Store apps are keyed by package family name
            foreach (var name in root.GetSubKeyNames())
            {
                if (name == "NonPackaged") continue;
                using var app = root.OpenSubKey(name);
                if (IsLive(app)) return new Usage(true, FriendlyFromPackage(name));
            }
        }
        catch
        {
            // Policy-restricted machines may deny the read; treat as unknown / not in use
        }
        return default;
    }

    private static bool IsLive(RegistryKey? key)
    {
        if (key is null) return false;
        var start = key.GetValue("LastUsedTimeStart") is long s ? s : 0;
        var stop = key.GetValue("LastUsedTimeStop") is long e ? e : -1;
        return start > 0 && stop == 0;
    }

    private static string FriendlyFromPath(string keyName)
    {
        var path = keyName.Replace('#', '\\');
        var file = Path.GetFileNameWithoutExtension(path);
        if (string.IsNullOrEmpty(file)) return "An app";
        return char.ToUpperInvariant(file[0]) + file[1..];
    }

    private static string FriendlyFromPackage(string family)
    {
        // e.g. "Microsoft.WindowsCamera_8wekyb3d8bbwe" -> "WindowsCamera"
        var name = family.Split('_')[0];
        var dot = name.LastIndexOf('.');
        return dot >= 0 && dot < name.Length - 1 ? name[(dot + 1)..] : name;
    }
}
