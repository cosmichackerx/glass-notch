using System.Diagnostics;

namespace GlassNotch.Host.Services;

/// <summary>
/// Opens pinned apps from the island. Only ids from this fixed catalog are accepted, so the UI can never
/// make the host start an arbitrary program or path.
/// </summary>
public static class QuickLaunchService
{
    // id -> what to start (an exe on PATH or a shell protocol), with a fallback when the first is missing
    private static readonly Dictionary<string, string[]> Catalog = new(StringComparer.Ordinal)
    {
        ["explorer"] = ["explorer.exe"],
        ["calculator"] = ["calc.exe"],
        ["notepad"] = ["notepad.exe"],
        ["terminal"] = ["wt.exe", "powershell.exe"],
        ["settings"] = ["ms-settings:"],
        ["taskmgr"] = ["taskmgr.exe"],
        ["paint"] = ["mspaint.exe"],
        ["camera"] = ["microsoft.windows.camera:"],
        ["spotify"] = ["spotify:"],
    };

    public static bool IsKnown(string? id) => id is not null && Catalog.ContainsKey(id);

    public static bool Launch(string id)
    {
        if (!Catalog.TryGetValue(id, out var targets)) return false;
        foreach (var target in targets)
        {
            try
            {
                using var p = Process.Start(new ProcessStartInfo { FileName = target, UseShellExecute = true });
                return true;
            }
            catch
            {
                // Try the next fallback (e.g. Windows Terminal not installed)
            }
        }
        return false;
    }
}
