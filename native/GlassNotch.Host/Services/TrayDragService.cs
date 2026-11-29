using System.Drawing.Imaging;
using GlassNotch.Host.Models;

namespace GlassNotch.Host.Services;

public sealed class TrayDragService
{
    private readonly List<TrayFileItem> _items = new();
    private readonly object _gate = new();

    public IReadOnlyList<TrayFileItem> GetItems()
    {
        lock (_gate)
        {
            _items.RemoveAll(item => !File.Exists(item.Path) && !Directory.Exists(item.Path));
            return _items.ToList();
        }
    }

    public IReadOnlyList<TrayFileItem> AddPaths(IEnumerable<string> paths)
    {
        var added = new List<TrayFileItem>();
        lock (_gate)
        {
            foreach (var rawPath in paths)
            {
                if (string.IsNullOrWhiteSpace(rawPath)) continue;
                var fullPath = Path.GetFullPath(rawPath);
                if (!File.Exists(fullPath) && !Directory.Exists(fullPath)) continue;
                if (_items.Any(existing => string.Equals(existing.Path, fullPath, StringComparison.OrdinalIgnoreCase)))
                {
                    continue;
                }

                long sizeBytes = 0;
                if (File.Exists(fullPath))
                {
                    try { sizeBytes = new FileInfo(fullPath).Length; } catch { sizeBytes = 0; }
                }

                var item = new TrayFileItem
                {
                    Id = Guid.NewGuid().ToString("N")[..10],
                    Name = Path.GetFileName(fullPath) is { Length: > 0 } name ? name : fullPath,
                    Path = fullPath,
                    SizeBytes = sizeBytes,
                    Extension = Path.GetExtension(fullPath),
                    AddedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
                    IconDataUrl = ExtractIconDataUrl(fullPath),
                };

                _items.Insert(0, item);
                added.Add(item);
            }
        }
        return added;
    }

    public void RemoveItem(string id)
    {
        lock (_gate)
        {
            _items.RemoveAll(i => i.Id == id);
        }
    }

    public void Clear()
    {
        lock (_gate)
        {
            _items.Clear();
        }
    }

    private static string? ExtractIconDataUrl(string path)
    {
        try
        {
            if (!File.Exists(path)) return null;
            using var icon = Icon.ExtractAssociatedIcon(path);
            if (icon is null) return null;
            using var bmp = icon.ToBitmap();
            using var ms = new MemoryStream();
            bmp.Save(ms, ImageFormat.Png);
            return "data:image/png;base64," + Convert.ToBase64String(ms.ToArray());
        }
        catch
        {
            return null;
        }
    }
}
