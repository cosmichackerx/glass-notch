namespace GlassNotch.Host.Services;

/// <summary>
/// Remembers the current song's cover. Players often publish the title a moment before the cover, so a missing
/// cover is looked up again on the next refreshes instead of staying empty for the whole song.
/// </summary>
public sealed class ArtworkCache
{
    private const int MaxTries = 12;

    private string? _key;
    private string? _cover;
    private int _tries;

    public async Task<string?> GetAsync(string key, Func<Task<string?>> read)
    {
        if (!string.Equals(key, _key, StringComparison.Ordinal))
        {
            _key = key;
            _cover = null;
            _tries = 0;
        }
        if (_cover is null && _tries < MaxTries)
        {
            _tries++;
            _cover = await read();
        }
        return _cover;
    }
}