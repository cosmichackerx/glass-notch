using GlassNotch.Host.Models;

namespace GlassNotch.Host.Services;

public sealed class ClipboardService
{
    private const int MaxItems = 12;
    private const int MaxTextLength = 16_384;
    private readonly List<ClipboardItem> _items = new();
    private readonly object _gate = new();

    public IReadOnlyList<ClipboardItem> GetItems()
    {
        lock (_gate)
        {
            return _items.ToList();
        }
    }

    public bool CaptureText(string? rawText)
    {
        if (string.IsNullOrWhiteSpace(rawText) || rawText.Length > MaxTextLength)
        {
            return false;
        }

        var preview = BuildPreview(rawText);
        lock (_gate)
        {
            var existingIdx = _items.FindIndex(i => string.Equals(i.Text, rawText, StringComparison.Ordinal));
            if (existingIdx == 0)
            {
                return false;
            }
            if (existingIdx > 0)
            {
                _items.RemoveAt(existingIdx);
            }

            _items.Insert(0, new ClipboardItem
            {
                Id = Guid.NewGuid().ToString("N")[..10],
                Text = rawText,
                Preview = preview,
                CopiedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
            });

            if (_items.Count > MaxItems)
            {
                _items.RemoveRange(MaxItems, _items.Count - MaxItems);
            }
        }

        return true;
    }

    public void DeleteItem(string id)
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

    public static string BuildPreview(string text)
    {
        var collapsed = string.Join(' ', text.Trim().Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        return collapsed.Length <= 88 ? collapsed : collapsed[..85] + "...";
    }
}
