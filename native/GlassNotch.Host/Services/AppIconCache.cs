using System.Text.Json;
using GlassNotch.Host.Models;

namespace GlassNotch.Host.Services;

/// <summary>
/// App icons kept between scans, because asking Windows for all of them takes seconds. An icon is read again
/// after a week, so an app that changes its icon catches up.
/// </summary>
public sealed class AppIconCache(string directory)
{
    private static readonly TimeSpan MaxAge = TimeSpan.FromDays(7);
    private readonly string _path = Path.Combine(directory, "app-icons.json");
    private Dictionary<string, Entry> _entries = [];

    public sealed record Entry(string Icon, DateTimeOffset ReadAt);

    /// <summary>Read the saved icons; a missing or damaged file just means starting over.</summary>
    public void Load()
    {
        try
        {
            var saved = JsonSerializer.Deserialize<Dictionary<string, Entry?>>(File.ReadAllText(_path)) ?? [];
            _entries = saved
                .Where(e => e.Value?.Icon?.StartsWith("data:image/png;base64,", StringComparison.Ordinal) == true)
                .ToDictionary(e => e.Key, e => e.Value!);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
        {
            _entries = [];
        }
    }

    /// <summary>The saved icon of any age, or empty: good enough to show while scanning.</summary>
    public string Any(string id) => _entries.TryGetValue(id, out var e) ? e.Icon : string.Empty;

    /// <summary>The saved icon if it is recent enough to skip reading it again.</summary>
    public string? Fresh(string id, DateTimeOffset now) =>
        _entries.TryGetValue(id, out var e) && e.ReadAt <= now && now - e.ReadAt < MaxAge ? e.Icon : null;

    /// <summary>Keep the icons of this scan and forget apps that are gone.</summary>
    public void Save(IReadOnlyList<InstalledApp> apps, DateTimeOffset now)
    {
        _entries = apps.Where(a => a.Icon.Length > 0)
            .ToDictionary(a => a.Id, a => Fresh(a.Id, now) is null ? new Entry(a.Icon, now) : _entries[a.Id]);
        try
        {
            var temp = _path + ".tmp";
            File.WriteAllText(temp, JsonSerializer.Serialize(_entries));
            File.Move(temp, _path, overwrite: true);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            // Only costs time: the next scan reads the icons again
        }
    }
}
