using GlassNotch.Host.Models;
using Windows.Media.Control;
using Windows.Storage.Streams;

namespace GlassNotch.Host.Services;

public sealed class MediaService : IDisposable
{
    public event Action<MediaState>? MediaChanged;

    private GlobalSystemMediaTransportControlsSessionManager? _manager;
    private GlobalSystemMediaTransportControlsSession? _currentSession;
    private readonly SemaphoreSlim _refreshGate = new(1, 1);
    private MediaState _latest = new();
    private string _lastArtworkKey = string.Empty;
    private string? _lastArtworkDataUrl;

    public async Task InitializeAsync()
    {
        try
        {
            _manager = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync();
            _manager.CurrentSessionChanged += OnCurrentSessionChanged;
            AttachSession(_manager.GetCurrentSession());
            await RefreshAsync();
        }
        catch
        {
            _latest = new MediaState();
            MediaChanged?.Invoke(_latest);
        }
    }

    public MediaState GetSnapshot() => _latest;

    public async Task RefreshAsync()
    {
        await _refreshGate.WaitAsync();
        try
        {
            var session = _currentSession ?? _manager?.GetCurrentSession();
            if (session is null)
            {
                _latest = new MediaState();
                MediaChanged?.Invoke(_latest);
                return;
            }

            var props = await session.TryGetMediaPropertiesAsync();
            var playback = session.GetPlaybackInfo();
            var timeline = session.GetTimelineProperties();

            var isPlaying = playback.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
            var title = props?.Title ?? string.Empty;
            var artist = props?.Artist ?? string.Empty;
            var album = props?.AlbumTitle ?? string.Empty;
            var sourceApp = FormatSourceApp(session.SourceAppUserModelId);

            if (string.IsNullOrWhiteSpace(title) && string.IsNullOrWhiteSpace(artist))
            {
                _latest = new MediaState();
                MediaChanged?.Invoke(_latest);
                return;
            }

            var artKey = $"{sourceApp}|{title}|{album}";
            string? artworkDataUrl = _lastArtworkDataUrl;
            if (!string.Equals(artKey, _lastArtworkKey, StringComparison.Ordinal))
            {
                artworkDataUrl = await ReadThumbnailDataUrlAsync(props?.Thumbnail);
                _lastArtworkKey = artKey;
                _lastArtworkDataUrl = artworkDataUrl;
            }

            var duration = Math.Max(0, timeline.EndTime.TotalSeconds - timeline.StartTime.TotalSeconds);
            var position = Math.Clamp((timeline.Position - timeline.StartTime).TotalSeconds, 0, Math.Max(duration, 1));
            if (isPlaying && timeline.LastUpdatedTime != DateTimeOffset.MinValue)
            {
                var elapsed = (DateTimeOffset.UtcNow - timeline.LastUpdatedTime).TotalSeconds;
                if (elapsed > 0 && elapsed < 300)
                {
                    position = Math.Clamp(position + elapsed, 0, Math.Max(duration, position));
                }
            }

            _latest = new MediaState
            {
                HasMedia = true,
                IsPlaying = isPlaying,
                Title = title,
                Artist = artist,
                Album = album,
                SourceApp = sourceApp,
                ArtworkDataUrl = artworkDataUrl,
                PositionSec = Math.Round(position, 1),
                DurationSec = Math.Round(duration, 1),
                CanSeek = playback.Controls.IsPlaybackPositionEnabled,
                CanNext = playback.Controls.IsNextEnabled,
                CanPrev = playback.Controls.IsPreviousEnabled,
            };

            MediaChanged?.Invoke(_latest);
        }
        catch
        {
            // Keep last known safe state or clear on session drop
        }
        finally
        {
            _refreshGate.Release();
        }
    }

    public async Task TogglePlayPauseAsync()
    {
        try
        {
            if (_currentSession is not null)
            {
                _ = await _currentSession.TryTogglePlayPauseAsync();
                await RefreshAsync();
            }
        }
        catch
        {
            // Ignore transient SMTC rejections
        }
    }

    public async Task NextAsync()
    {
        try
        {
            if (_currentSession is not null)
            {
                _ = await _currentSession.TrySkipNextAsync();
                await RefreshAsync();
            }
        }
        catch
        {
            // Ignore transient SMTC rejections
        }
    }

    public async Task PreviousAsync()
    {
        try
        {
            if (_currentSession is not null)
            {
                _ = await _currentSession.TrySkipPreviousAsync();
                await RefreshAsync();
            }
        }
        catch
        {
            // Ignore transient SMTC rejections
        }
    }

    public async Task SeekAsync(double positionSec)
    {
        try
        {
            if (_currentSession is not null)
            {
                var timeline = _currentSession.GetTimelineProperties();
                var target = timeline.StartTime + TimeSpan.FromSeconds(Math.Max(0, positionSec));
                _ = await _currentSession.TryChangePlaybackPositionAsync(target.Ticks);
                await RefreshAsync();
            }
        }
        catch
        {
            // Ignore transient SMTC rejections
        }
    }

    private void OnCurrentSessionChanged(GlobalSystemMediaTransportControlsSessionManager sender, CurrentSessionChangedEventArgs args)
    {
        AttachSession(sender.GetCurrentSession());
        _ = RefreshAsync();
    }

    private void AttachSession(GlobalSystemMediaTransportControlsSession? next)
    {
        if (_currentSession is not null)
        {
            _currentSession.MediaPropertiesChanged -= OnSessionChanged;
            _currentSession.PlaybackInfoChanged -= OnSessionChanged;
            _currentSession.TimelinePropertiesChanged -= OnSessionChanged;
        }

        _currentSession = next;
        if (_currentSession is not null)
        {
            _currentSession.MediaPropertiesChanged += OnSessionChanged;
            _currentSession.PlaybackInfoChanged += OnSessionChanged;
            _currentSession.TimelinePropertiesChanged += OnSessionChanged;
        }
    }

    private void OnSessionChanged(GlobalSystemMediaTransportControlsSession sender, object args)
    {
        _ = RefreshAsync();
    }

    private static async Task<string?> ReadThumbnailDataUrlAsync(IRandomAccessStreamReference? thumbnail)
    {
        if (thumbnail is null) return null;
        try
        {
            using var stream = await thumbnail.OpenReadAsync();
            if (stream.Size == 0 || stream.Size > 2_000_000) return null;
            using var reader = new DataReader(stream.GetInputStreamAt(0));
            var len = (uint)stream.Size;
            _ = await reader.LoadAsync(len);
            var bytes = new byte[len];
            reader.ReadBytes(bytes);
            var mime = string.IsNullOrWhiteSpace(stream.ContentType) ? "image/png" : stream.ContentType;
            return $"data:{mime};base64,{Convert.ToBase64String(bytes)}";
        }
        catch
        {
            return null;
        }
    }

    public static string FormatSourceApp(string? aumid)
    {
        if (string.IsNullOrWhiteSpace(aumid)) return "Media";
        var lower = aumid.ToLowerInvariant();
        if (lower.Contains("spotify", StringComparison.Ordinal)) return "Spotify";
        if (lower.Contains("chrome", StringComparison.Ordinal)) return "Chrome";
        if (lower.Contains("msedge", StringComparison.Ordinal)) return "Edge";
        if (lower.Contains("firefox", StringComparison.Ordinal)) return "Firefox";
        if (lower.Contains("vlc", StringComparison.Ordinal)) return "VLC";
        if (lower.Contains("applemusic", StringComparison.Ordinal)) return "Apple Music";
        if (lower.Contains("zune", StringComparison.Ordinal)) return "Media Player";

        var baseName = Path.GetFileNameWithoutExtension(aumid);
        var bang = baseName.IndexOf('!', StringComparison.Ordinal);
        if (bang > 0) baseName = baseName[..bang];
        return string.IsNullOrWhiteSpace(baseName) ? "Media" : baseName;
    }

    public void Dispose()
    {
        AttachSession(null);
        if (_manager is not null)
        {
            _manager.CurrentSessionChanged -= OnCurrentSessionChanged;
            _manager = null;
        }
        _refreshGate.Dispose();
    }
}
