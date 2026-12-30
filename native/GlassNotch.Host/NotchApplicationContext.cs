using System.Diagnostics;
using System.Reflection;
using System.Text.Json;
using GlassNotch.Host.Interop;
using GlassNotch.Host.Models;
using GlassNotch.Host.Services;

namespace GlassNotch.Host.UI;

public sealed class NotchApplicationContext : ApplicationContext
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
    };

    private readonly SettingsService _settingsService;
    private readonly MediaService _mediaService;
    private readonly AudioService _audioService;
    private readonly BluetoothService _bluetoothService;
    private readonly FullscreenMonitorService _fullscreenService;
    private readonly RadioService _radioService;
    private readonly ClipboardService _clipboardService;

    private readonly NotchForm _notchForm;
    private readonly SettingsForm _settingsForm;
    private readonly NotifyIcon _trayIcon;
    private readonly ToolStripMenuItem _pauseMenuItem;
    private readonly EventMessageWindow _messageWindow;
    private readonly System.Windows.Forms.Timer _pollTimer;
    private readonly Icon _appIcon;

    private NotchSettings _settings;
    private SystemTelemetry _telemetry = new();
    private string _lastTelemetryJson = string.Empty;
    private bool _isPaused;
    private bool _pcBusy;
    private bool _lastChargingState;
    private int _lastBatteryPercent = -1;
    private bool _fullAlertShown;
    private readonly BatteryReportService _batteryReport = new();
    private readonly AudioLevelService _audioLevels = new();
    private readonly SystemStatsService _stats = new();
    // Beat-synced colour: forwards detected beats to the island, at most ~3 per second
    private readonly System.Windows.Forms.Timer _beatTimer = new() { Interval = 60 };
    private long _lastBeatSeen;
    private long _lastBeatSentMs;
    private string? _lastTrackKey;
    private readonly AdSkipService _adSkip = new();
    private readonly DisplayProfileService _display = new();
    private IReadOnlyList<InstalledApp>? _installedApps;
    private long _appsScannedMs;
    private bool _scanningApps;

    private MediaState WithAdState(MediaState media) => media with { AdSkippable = media.HasMedia && _adSkip.Available };
    private bool _lastMicInUse;
    private bool _lastCameraInUse;
    private readonly HashSet<char> _removableDrives = [];
    private readonly VisualizerWindow _visualizer;
    private readonly StageWindow _stage;
    private int _lastVolumePercent = -1;
    private bool _lastMutedState;
    private int _lastBrightnessPercent = -1;
    private bool _suppressVolumeAlertOnce;
    private bool _suppressBrightnessAlertOnce;
    private bool _suppressClipboardCaptureOnce;
    private int _radioPollTick;

    public NotchApplicationContext(string? customConfigDir, string? devUrl, bool openSettingsOnLaunch)
    {
        _settingsService = new SettingsService(customConfigDir);
        _settings = _settingsService.Load();

        _mediaService = new MediaService();
        _audioService = new AudioService();
        _bluetoothService = new BluetoothService();
        _fullscreenService = new FullscreenMonitorService();
        _radioService = new RadioService();
        _clipboardService = new ClipboardService();

        _appIcon = LoadAppIcon();

        _notchForm = new NotchForm(_settingsService.ConfigDirectory, devUrl);
        _settingsForm = new SettingsForm(_settingsService.ConfigDirectory, devUrl, _appIcon);
        _visualizer = new VisualizerWindow(_notchForm, _audioLevels);
        _stage = new StageWindow(_audioLevels);
        _messageWindow = new EventMessageWindow();

        _pauseMenuItem = new ToolStripMenuItem("Pause / Hide Notch") { CheckOnClick = true };
        _pauseMenuItem.Click += (_, _) => SetPaused(_pauseMenuItem.Checked);

        var menu = new ContextMenuStrip();
        menu.Items.Add($"Toggle Notch ({_settings.Hotkey})", null, (_, _) => BroadcastUiCommand("toggleExpand"));
        menu.Items.Add(_pauseMenuItem);
        menu.Items.Add("Reset Notch Position", null, (_, _) => _notchForm.ResetPosition());
        menu.Items.Add("Settings...", null, async (_, _) => await OpenSettingsAsync());
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Quit Glass Notch", null, (_, _) => ExitApplication());

        _trayIcon = new NotifyIcon
        {
            Icon = _appIcon,
            Text = "Glass Notch",
            Visible = true,
            ContextMenuStrip = menu,
        };
        _trayIcon.MouseClick += (_, e) =>
        {
            if (e.Button == MouseButtons.Left)
            {
                BroadcastUiCommand("toggleExpand");
            }
        };

        _notchForm.FrontendMessageReceived += HandleFrontendMessage;
        _notchForm.NavigationReady += () =>
        {
            Broadcast("state:snapshot", BuildSnapshot());
            BroadcastUiCommand("dock", _notchForm.GrowsUp);
        };
        _notchForm.DragEnded += () => BroadcastUiCommand("dragEnd");
        _notchForm.NotchDockChanged += growUp => BroadcastUiCommand("dock", growUp);
        _settingsForm.FrontendMessageReceived += HandleFrontendMessage;
        _settingsForm.NavigationReady += () => Broadcast("state:snapshot", BuildSnapshot());

        _adSkip.AvailabilityChanged += _ => Broadcast("media:update", WithAdState(_mediaService.GetSnapshot()));
        _mediaService.MediaChanged += media =>
        {
            _adSkip.SetWatching(media.HasMedia && AdSkipService.IsBrowserSource(media.SourceApp));
            Broadcast("media:update", WithAdState(media));
            var key = media.HasMedia ? media.Title + "|" + media.Artist : string.Empty;
            if (_notchForm.IsHandleCreated)
            {
                var playing = media is { HasMedia: true, IsPlaying: true };
                _notchForm.BeginInvoke(() => _stage.SetMusic(playing, key));
            }
            if (key.Length > 0 && key != _lastTrackKey && !_notchForm.IsDisposed)
            {
                var first = _lastTrackKey is null;
                _lastTrackKey = key;
                if (!first) _notchForm.BeginInvoke(_visualizer.OnTrackChanged);
            }
        };
        _audioService.VolumeChanged += OnSystemVolumeChanged;
        _bluetoothService.DeviceConnectionChanged += OnBluetoothConnectionChanged;
        _messageWindow.HotkeyPressed += () => BroadcastUiCommand("toggleExpand");
        _messageWindow.PowerStatusChanged += OnSystemPowerChanged;
        _messageWindow.ClipboardUpdated += OnSystemClipboardUpdated;
        _messageWindow.VolumeArrivedOrRemoved += OnDriveChanged;

        _pollTimer = new System.Windows.Forms.Timer { Interval = 1000 };
        _pollTimer.Tick += (_, _) => RefreshTelemetryAndFullscreen();
        _beatTimer.Tick += (_, _) =>
        {
            var count = _audioLevels.BeatCount;
            if (count == _lastBeatSeen) return;
            _lastBeatSeen = count;
            var now = Environment.TickCount64;
            if (now - _lastBeatSentMs < 330) return;
            _lastBeatSentMs = now;
            _notchForm.SendEventJson("{\"type\":\"audio:beat\",\"payload\":null}");
        };

        _ = InitializeAsync(openSettingsOnLaunch);
    }

    private async Task InitializeAsync(bool openSettingsOnLaunch)
    {
        RefreshTelemetrySnapshot(initial: true);

        await _notchForm.InitializeAsync();
        _fullscreenService.RegisterOwnWindow(_notchForm.Handle);
        _fullscreenService.RegisterOwnWindow(_settingsForm.Handle);
        _notchForm.UpdateVisualSettings(_settings);
        ApplyVisualizerSettings();

        _ = _messageWindow.RegisterListeners();
        CaptureInitialClipboard();
        await _radioService.InitializeAsync();
        _radioService.RadiosChanged += () =>
        {
            if (!_notchForm.IsDisposed)
            {
                _notchForm.BeginInvoke(() => RefreshTelemetrySnapshot(initial: false));
            }
        };
        _bluetoothService.Start();
        await _mediaService.InitializeAsync();
        RefreshTelemetrySnapshot(initial: false);
        _pollTimer.Start();

        if (openSettingsOnLaunch)
        {
            await OpenSettingsAsync();
        }
    }

    private void CaptureInitialClipboard()
    {
        try
        {
            if (Clipboard.ContainsText())
            {
                _ = _clipboardService.CaptureText(Clipboard.GetText());
            }
        }
        catch
        {
            // Clipboard may be locked by another process
        }
    }

    private void OnSystemClipboardUpdated()
    {
        if (!_settings.Widgets.Clipboard) return;
        if (_suppressClipboardCaptureOnce)
        {
            _suppressClipboardCaptureOnce = false;
            return;
        }

        try
        {
            if (Clipboard.ContainsText() && _clipboardService.CaptureText(Clipboard.GetText()))
            {
                Broadcast("clipboard:update", _clipboardService.GetItems());
            }
        }
        catch
        {
            // Ignore transient clipboard access denial
        }
    }

    private void HandleFrontendMessage(string rawJson)
    {
        try
        {
            using var doc = JsonDocument.Parse(rawJson);
            if (!doc.RootElement.TryGetProperty("type", out var typeProp)) return;
            var type = typeProp.GetString();
            if (string.IsNullOrWhiteSpace(type)) return;
            switch (type)
            {
                case "ready":
                    Broadcast("state:snapshot", BuildSnapshot());
                    _ = PublishPinnedAppsAsync();
                    BroadcastUiCommand("dock", _notchForm.GrowsUp);
                    break;
                case "media:playPause":
                    _ = _mediaService.TogglePlayPauseAsync();
                    break;
                case "media:next":
                    _ = _mediaService.NextAsync();
                    break;
                case "media:prev":
                    _ = _mediaService.PreviousAsync();
                    break;
                case "media:seek":
                    if (doc.RootElement.TryGetProperty("positionSec", out var posProp))
                    {
                        _ = _mediaService.SeekAsync(posProp.GetDouble());
                    }
                    break;
                case "media:copyTrack":
                    CopyCurrentTrackToClipboard();
                    break;
                case "volume:set":
                    if (doc.RootElement.TryGetProperty("percent", out var volProp))
                    {
                        _suppressVolumeAlertOnce = true;
                        _audioService.SetVolume(volProp.GetInt32());
                        RefreshTelemetrySnapshot(initial: false);
                    }
                    break;
                case "volume:toggleMute":
                    _suppressVolumeAlertOnce = true;
                    _audioService.ToggleMute();
                    RefreshTelemetrySnapshot(initial: false);
                    break;
                case "brightness:set":
                    if (doc.RootElement.TryGetProperty("percent", out var brightProp))
                    {
                        _suppressBrightnessAlertOnce = true;
                        _ = BrightnessService.SetBrightness(brightProp.GetInt32());
                        RefreshTelemetrySnapshot(initial: false);
                    }
                    break;
                case "settings:save":
                    if (doc.RootElement.TryGetProperty("settings", out var settingsProp))
                    {
                        var incoming = settingsProp.Deserialize<NotchSettings>(JsonOptions);
                        if (incoming is not null)
                        {
                            ApplyNewSettings(_settingsService.Save(incoming));
                        }
                    }
                    break;
                case "settings:reset":
                    ApplyNewSettings(_settingsService.Reset());
                    break;
                case "settings:open":
                    _ = OpenSettingsAsync();
                    break;
                case "settings:close":
                    _settingsForm.Hide();
                    break;
                case "settings:openFolder":
                    OpenPathInShell(_settingsService.ConfigDirectory);
                    break;
                case "scratchpad:save":
                    if (doc.RootElement.TryGetProperty("text", out var textProp))
                    {
                        _settings = _settingsService.Save(_settings with { Scratchpad = textProp.GetString() ?? string.Empty });
                    }
                    break;
                case "system:toggleWifi":
                    _ = ToggleWifiAsync();
                    break;
                case "system:toggleBluetooth":
                    _ = ToggleBluetoothAsync();
                    break;
                case "system:toggleWindowsTheme":
                    ToggleWindowsTheme();
                    break;
                case "system:openSettingsPage":
                    if (doc.RootElement.TryGetProperty("page", out var pageProp))
                    {
                        OpenWindowsSettingsPage(pageProp.GetString() ?? "main");
                    }
                    break;
                case "clipboard:copy":
                    if (doc.RootElement.TryGetProperty("text", out var clipTextProp) && clipTextProp.GetString() is { } clipText)
                    {
                        SetClipboardTextSafely(clipText, "Copied to Clipboard", ClipboardService.BuildPreview(clipText));
                    }
                    break;
                case "clipboard:delete":
                    if (doc.RootElement.TryGetProperty("id", out var clipIdProp) && clipIdProp.GetString() is { } clipId)
                    {
                        _clipboardService.DeleteItem(clipId);
                        Broadcast("clipboard:update", _clipboardService.GetItems());
                    }
                    break;
                case "clipboard:clear":
                    _clipboardService.Clear();
                    Broadcast("clipboard:update", _clipboardService.GetItems());
                    break;
                case "tools:snip":
                    LaunchScreenSnip();
                    break;
                case "apps:scan":
                    _ = ScanAppsAsync(doc.RootElement.TryGetProperty("force", out var forceProp) && forceProp.ValueKind == JsonValueKind.True);
                    break;
                case "app:launch":
                    // Only what the user pinned can be opened
                    if (doc.RootElement.TryGetProperty("app", out var appProp) && appProp.GetString() is { } appId && _settings.QuickLaunch.Contains(appId))
                    {
                        _notchForm.BeginInvoke(() =>
                        {
                            if (QuickLaunchService.Launch(appId)) BroadcastUiCommand("collapse");
                        });
                    }
                    break;
                case "charging:preview":
                    // Settings' "Preview" button: show the card with live numbers (or a sample when unplugged)
                    _notchForm.BeginInvoke(() => PushChargingCard(preview: true));
                    break;
                case "window:geometry":
                    if (doc.RootElement.TryGetProperty("geometry", out var geoProp))
                    {
                        var geo = geoProp.Deserialize<NotchGeometryPayload>(JsonOptions);
                        if (geo is not null)
                        {
                            _notchForm.BeginInvoke(() => _notchForm.UpdateGeometry(geo));
                        }
                    }
                    break;
                case "window:dragStart":
                    _notchForm.BeginInvoke(() => _notchForm.BeginDrag());
                    break;
                case "stage:preview":
                    _notchForm.BeginInvoke(_stage.Preview);
                    break;
                case "visualizer:previewBurst":
                    _notchForm.BeginInvoke(_visualizer.PreviewBurst);
                    break;
                case "visualizer:accent":
                    var liveHex = doc.RootElement.TryGetProperty("color", out var colorProp) && colorProp.ValueKind == JsonValueKind.String
                        ? colorProp.GetString()
                        : null;
                    _notchForm.BeginInvoke(() => _visualizer.SetLiveAccent(liveHex));
                    break;
                case "media:skipAd":
                    _adSkip.Skip();
                    break;
                case "island:nudge":
                    {
                        var root = doc.RootElement;
                        var dx = root.TryGetProperty("dx", out var dxProp) ? dxProp.GetInt32() : 0;
                        var dy = root.TryGetProperty("dy", out var dyProp) ? dyProp.GetInt32() : 0;
                        var done = root.TryGetProperty("done", out var doneProp) && doneProp.ValueKind == JsonValueKind.True;
                        _notchForm.BeginInvoke(() => _notchForm.NudgeBy(Math.Clamp(dx, -400, 400), Math.Clamp(dy, -400, 400), done));
                    }
                    break;
                case "island:moveTo":
                    {
                        var root = doc.RootElement;
                        var fx = root.TryGetProperty("fx", out var fxProp) ? fxProp.GetDouble() : 0.5;
                        var fy = root.TryGetProperty("fy", out var fyProp) ? fyProp.GetDouble() : 0;
                        _notchForm.BeginInvoke(() => _notchForm.GlideTo(fx, fy));
                    }
                    break;
                case "window:resetPosition":
                    _notchForm.BeginInvoke(() => _notchForm.ResetPosition());
                    break;
                case "app:togglePause":
                    SetPaused(!_isPaused);
                    break;
                case "app:quit":
                    ExitApplication();
                    break;
            }
        }
        catch
        {
            // Ignore malformed bridge payloads safely
        }
    }

    private void CopyCurrentTrackToClipboard()
    {
        var media = _mediaService.GetSnapshot();
        if (!media.HasMedia) return;
        var summary = string.IsNullOrWhiteSpace(media.Artist)
            ? media.Title
            : $"{media.Artist} - {media.Title}";
        SetClipboardTextSafely(summary, "Track Copied", summary);
    }

    private void SetClipboardTextSafely(string text, string alertTitle, string alertSubtitle)
    {
        _notchForm.BeginInvoke(() =>
        {
            try
            {
                _suppressClipboardCaptureOnce = true;
                Clipboard.SetText(text);
                PushAlert(new LiveAlert
                {
                    Id = Guid.NewGuid().ToString("N")[..8],
                    Kind = "clipboard",
                    Title = alertTitle,
                    Subtitle = alertSubtitle,
                    IsPositive = true,
                    CreatedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
                });
            }
            catch
            {
                _suppressClipboardCaptureOnce = false;
            }
        });
    }

    private static void LaunchScreenSnip()
    {
        try
        {
            _ = Process.Start(new ProcessStartInfo
            {
                FileName = "ms-screenclip:",
                UseShellExecute = true,
            });
        }
        catch
        {
            // Ignore on older builds without ms-screenclip protocol
        }
    }

    private void ApplyNewSettings(NotchSettings updated)
    {
        var pinsChanged = !updated.QuickLaunch.SequenceEqual(_settings.QuickLaunch);
        var startupChanged = updated.LaunchAtStartup != _settings.LaunchAtStartup;
        _settings = updated;
        if (pinsChanged) _ = PublishPinnedAppsAsync();

        if (startupChanged)
        {
            StartupService.SetLaunchAtStartup(_settings.LaunchAtStartup);
        }

        _notchForm.UpdateVisualSettings(_settings);
        _settingsForm.ApplyTheme(_settings, _telemetry.WindowsTheme);
        ApplyVisualizerSettings();
        Broadcast("settings:update", _settings);
    }

    private async Task OpenSettingsAsync()
    {
        await _settingsForm.EnsureInitializedAsync();
        _settingsForm.ApplyTheme(_settings, _telemetry.WindowsTheme);
        _settingsForm.Show();
        _settingsForm.Activate();
        Broadcast("state:snapshot", BuildSnapshot());
    }

    private void SetPaused(bool paused)
    {
        _isPaused = paused;
        _pauseMenuItem.Checked = paused;
        _notchForm.SetOverlayHidden(paused);
        BroadcastUiCommand("paused", paused);
    }

    private async Task ToggleWifiAsync()
    {
        var (success, isOn) = await _radioService.ToggleWifiAsync();
        if (_notchForm.IsDisposed) return;
        _notchForm.BeginInvoke(() =>
        {
            RefreshTelemetrySnapshot(initial: false);
            PushAlert(new LiveAlert
            {
                Id = Guid.NewGuid().ToString("N")[..8],
                Kind = "wifi",
                Title = success ? (isOn ? "Wi-Fi Enabled" : "Wi-Fi Disabled") : "Wi-Fi Unavailable",
                Subtitle = success ? (isOn ? "Wireless radio turned on" : "Wireless radio turned off") : "No Wi-Fi adapter available",
                IsPositive = success && isOn,
                CreatedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
            });
        });
    }

    private async Task ToggleBluetoothAsync()
    {
        var (success, isOn) = await _radioService.ToggleBluetoothAsync();
        if (_notchForm.IsDisposed) return;
        _notchForm.BeginInvoke(() =>
        {
            RefreshTelemetrySnapshot(initial: false);
            PushAlert(new LiveAlert
            {
                Id = Guid.NewGuid().ToString("N")[..8],
                Kind = "bluetooth",
                Title = success ? (isOn ? "Bluetooth Enabled" : "Bluetooth Disabled") : "Bluetooth Unavailable",
                Subtitle = success ? (isOn ? "Bluetooth radio turned on" : "Bluetooth radio turned off") : "No Bluetooth adapter available",
                IsPositive = success && isOn,
                CreatedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
            });
        });
    }

    private void ToggleWindowsTheme()
    {
        _ = PowerNetworkService.ToggleWindowsTheme();
        RefreshTelemetrySnapshot(initial: false);
        _notchForm.UpdateVisualSettings(_settings);
        _settingsForm.ApplyTheme(_settings, _telemetry.WindowsTheme);
    }

    private static void OpenWindowsSettingsPage(string page)
    {
        var uri = page switch
        {
            "wifi" => "ms-settings:network-wifi",
            "bluetooth" => "ms-settings:bluetooth",
            "display" => "ms-settings:display",
            _ => "ms-settings:",
        };
        try
        {
            _ = Process.Start(new ProcessStartInfo
            {
                FileName = uri,
                UseShellExecute = true,
            });
        }
        catch
        {
            // Ignore shell URI failures
        }
    }

    private void OnSystemVolumeChanged(int percent, bool muted)
    {
        if (_notchForm.IsDisposed) return;
        _notchForm.BeginInvoke(() =>
        {
            RefreshTelemetrySnapshot(initial: false);
            if (_suppressVolumeAlertOnce)
            {
                _suppressVolumeAlertOnce = false;
                return;
            }

            if (_settings.Alerts.Volume && (percent != _lastVolumePercent || muted != _lastMutedState))
            {
                _lastVolumePercent = percent;
                _lastMutedState = muted;
                PushAlert(new LiveAlert
                {
                    Id = Guid.NewGuid().ToString("N")[..8],
                    Kind = "volume",
                    Title = muted ? "Audio Muted" : "Volume",
                    ValuePercent = percent,
                    IsMuted = muted,
                    CreatedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
                });
            }
        });
    }

    // Plug/unplug and full-charge alerts are raised from RefreshTelemetrySnapshot, so whichever of the power
    // broadcast or the 1s poll notices the change first raises it exactly once.
    private void OnSystemPowerChanged() => RefreshTelemetrySnapshot(initial: false);

    /// <summary>Audio is only captured while something moves to it.</summary>
    private void ApplyVisualizerSettings()
    {
        var beatSync = (_settings.DynamicColor.Enabled && _settings.DynamicColor.Mode == "beat")
            || (_settings.Glass.RimCycle is { Enabled: true, Mode: "beat" });
        if (_settings.Visualizer.Template == "off" && !beatSync && !_settings.Stage.Enabled) _audioLevels.Stop();
        else _audioLevels.Start();
        if (beatSync) { _lastBeatSeen = _audioLevels.BeatCount; _beatTimer.Start(); }
        else _beatTimer.Stop();
        _visualizer.ApplySettings(_settings.Visualizer, _settings.AccentColor, _settings.ReducedMotion);
        _stage.ApplySettings(_settings.Stage, _settings.ReducedMotion);
    }

    private void OnPlugStateChanged(bool pluggedIn)
    {
        if (!_telemetry.HasBattery) return;
        if (pluggedIn && _settings.Charging.Card)
        {
            PushChargingCard(preview: false);
            return;
        }
        if (!_settings.Alerts.Power) return;
        PushAlert(new LiveAlert
        {
            Id = Guid.NewGuid().ToString("N")[..8],
            Kind = "power",
            Title = pluggedIn ? "Charger Connected" : "On Battery Power",
            Subtitle = $"{_telemetry.BatteryPercent}%",
            IsPositive = pluggedIn,
            CreatedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
        });
    }

    private void PushChargingCard(bool preview)
    {
        // The card itself reads live numbers from telemetry; the alert only carries the moment it appeared
        PushAlert(new LiveAlert
        {
            Id = Guid.NewGuid().ToString("N")[..8],
            Kind = "charging",
            Title = _telemetry.IsCharging ? "Charging" : "Charging preview",
            ValuePercent = _telemetry.HasBattery ? _telemetry.BatteryPercent : 64,
            IsPositive = true,
            DurationMs = preview ? 6500 : 5200,
            CreatedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
        });
    }

    private void CheckFullCharge(int previousPercent)
    {
        if (!_telemetry.IsCharging || _telemetry.BatteryPercent < 95)
        {
            _fullAlertShown = false; // re-arm once unplugged or drained
            return;
        }
        if (_fullAlertShown || !_settings.Charging.FullAlert || !_telemetry.HasBattery) return;
        if (_telemetry.BatteryPercent >= 100 && previousPercent is >= 0 and < 100)
        {
            _fullAlertShown = true;
            PushAlert(new LiveAlert
            {
                Id = Guid.NewGuid().ToString("N")[..8],
                Kind = "charged",
                Title = "Fully charged",
                Subtitle = "You can unplug anytime",
                ValuePercent = 100,
                IsPositive = true,
                DurationMs = 4200,
                CreatedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
            });
        }
    }

    private void OnBluetoothConnectionChanged(string deviceName, bool connected)
    {
        if (!_settings.Alerts.Bluetooth || _notchForm.IsDisposed) return;
        _notchForm.BeginInvoke(() =>
        {
            PushAlert(new LiveAlert
            {
                Id = Guid.NewGuid().ToString("N")[..8],
                Kind = "bluetooth",
                Title = deviceName,
                Subtitle = connected ? "Bluetooth Connected" : "Bluetooth Disconnected",
                IsPositive = connected,
                CreatedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
            });
        });
    }

    private void RefreshTelemetryAndFullscreen()
    {
        RefreshTelemetrySnapshot(initial: false);

        if (_settings.Alerts.Brightness && _telemetry.SupportsBrightness && _lastBrightnessPercent >= 0 && _telemetry.BrightnessPercent != _lastBrightnessPercent)
        {
            if (_suppressBrightnessAlertOnce)
            {
                _suppressBrightnessAlertOnce = false;
            }
            else
            {
                PushAlert(new LiveAlert
                {
                    Id = Guid.NewGuid().ToString("N")[..8],
                    Kind = "brightness",
                    Title = "Display Brightness",
                    ValuePercent = _telemetry.BrightnessPercent,
                    CreatedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
                });
            }
        }
        _lastBrightnessPercent = _telemetry.BrightnessPercent;

        if (++_radioPollTick >= 5)
        {
            _radioPollTick = 0;
            _ = _radioService.RefreshAsync();
        }

        if (_mediaService.GetSnapshot().IsPlaying)
        {
            _ = _mediaService.RefreshAsync();
        }
    }

    private void RefreshTelemetrySnapshot(bool initial)
    {
        var (hasBattery, batPct, charging, saver) = PowerNetworkService.ReadPowerStatus();
        var (wifiConn, wifiSsid, wifiSig) = PowerNetworkService.ReadWifiStatus();
        var (volPct, muted) = _audioService.GetVolume();
        var (supportsBright, brightPct) = BrightnessService.ReadBrightness();
        var (winTheme, transEnabled) = PowerNetworkService.ReadPersonalization();
        var monitors = PowerNetworkService.EnumerateMonitors();
        var fullscreenBlocked = _settings.AutoHideFullscreen && _fullscreenService.IsFullscreenActive(_notchForm.GetTargetMonitorHandle());

        var plugChanged = !initial && charging != _lastChargingState;
        var previousPercent = _lastBatteryPercent;
        if (initial)
        {
            _lastVolumePercent = volPct;
            _lastMutedState = muted;
            _lastBrightnessPercent = brightPct;
            _fullAlertShown = charging && batPct >= 100; // don't announce "full" for a PC that started full
        }
        _lastChargingState = charging;
        _lastBatteryPercent = batPct;

        var battery = hasBattery ? _batteryReport.Read(charging, batPct) : BatteryReportService.Unknown;
        var stats = _stats.Sample();
        var watchPrivacy = _settings.LiveInfo.PrivacyIndicators || _settings.LiveInfo.PrivacyAlerts;
        var mic = watchPrivacy ? PrivacyMonitorService.Read("microphone") : default;
        var cam = watchPrivacy ? PrivacyMonitorService.Read("webcam") : default;

        _telemetry = new SystemTelemetry
        {
            HasBattery = hasBattery,
            BatteryPercent = batPct,
            IsCharging = charging,
            IsBatterySaver = saver,
            ChargeRateW = battery.ChargeRateW,
            MinutesToFull = battery.MinutesToFull,
            BatteryHealthPercent = battery.HealthPercent,
            WifiConnected = wifiConn,
            WifiAvailable = _radioService.WifiAvailable || wifiConn,
            WifiRadioOn = _radioService.WifiAvailable ? _radioService.WifiOn : wifiConn,
            WifiSsid = wifiSsid,
            WifiSignal = wifiSig,
            BluetoothAvailable = _radioService.BluetoothAvailable,
            BluetoothOn = _radioService.BluetoothOn,
            VolumePercent = volPct,
            IsMuted = muted,
            SupportsBrightness = supportsBright,
            BrightnessPercent = brightPct,
            Monitors = monitors,
            IsFullscreenBlocked = fullscreenBlocked,
            WindowsTheme = winTheme,
            IsWindows11 = OperatingSystem.IsWindowsVersionAtLeast(10, 0, 22000),
            TransparencyEnabled = transEnabled,
            NetDownBps = stats.DownBps,
            NetUpBps = stats.UpBps,
            CpuPercent = stats.CpuPercent,
            MemoryPercent = stats.MemoryPercent,
            MicInUse = mic.InUse,
            MicApp = mic.App ?? string.Empty,
            CameraInUse = cam.InUse,
            CameraApp = cam.App ?? string.Empty,
            Display = _display.Read(Screen.FromControl(_notchForm)),
        };

        var tuning = _settings.DisplayTuning;
        _visualizer.SetFrameRate(onBattery: hasBattery && !charging, saveBattery: tuning.Auto && tuning.SaveBattery, smooth: tuning.Auto, pcBusy: _pcBusy = SystemStatsService.IsBusy(stats.CpuPercent, _pcBusy));
        _stage.SetFrameRate(hasBattery && !charging && tuning.Auto && tuning.SaveBattery);

        _notchForm.SetOverlayHidden(_isPaused || fullscreenBlocked);
        _stage.SetSuppressed(_isPaused || fullscreenBlocked);

        var telemetryEnvelope = JsonSerializer.Serialize(new HostEnvelope<SystemTelemetry>("telemetry:update", _telemetry), JsonOptions);
        if (!string.Equals(telemetryEnvelope, _lastTelemetryJson, StringComparison.Ordinal))
        {
            _lastTelemetryJson = telemetryEnvelope;
            _notchForm.SendEventJson(telemetryEnvelope);
            _settingsForm.SendEventJson(telemetryEnvelope);
        }

        // Alerts go out after the telemetry they describe, so the card opens with fresh numbers
        if (plugChanged) OnPlugStateChanged(charging);
        if (!initial) CheckFullCharge(previousPercent);
        CheckPrivacy(initial);
    }

    private void CheckPrivacy(bool initial)
    {
        var micStarted = _telemetry.MicInUse && !_lastMicInUse;
        var camStarted = _telemetry.CameraInUse && !_lastCameraInUse;
        _lastMicInUse = _telemetry.MicInUse;
        _lastCameraInUse = _telemetry.CameraInUse;
        if (initial || !_settings.LiveInfo.PrivacyAlerts || !(micStarted || camStarted)) return;

        var what = camStarted && _telemetry.MicInUse ? "Camera & microphone" : camStarted ? "Camera" : "Microphone";
        var app = camStarted ? _telemetry.CameraApp : _telemetry.MicApp;
        PushAlert(new LiveAlert
        {
            Id = Guid.NewGuid().ToString("N")[..8],
            Kind = "privacy",
            Title = $"{what} in use",
            Subtitle = string.IsNullOrEmpty(app) ? null : app,
            IsPositive = false,
            DurationMs = 3400,
            CreatedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
        });
    }

    private void OnDriveChanged(char letter, bool arrived)
    {
        if (_notchForm.IsDisposed) return;
        _notchForm.BeginInvoke(() =>
        {
            string? label = null;
            if (arrived)
            {
                try
                {
                    var drive = new DriveInfo(letter.ToString());
                    if (drive.DriveType != DriveType.Removable) return;
                    label = drive.IsReady && !string.IsNullOrWhiteSpace(drive.VolumeLabel) ? drive.VolumeLabel : null;
                }
                catch
                {
                    return;
                }
                _removableDrives.Add(letter);
            }
            else if (!_removableDrives.Remove(letter))
            {
                return; // not a USB drive we announced
            }

            if (!_settings.LiveInfo.UsbAlerts) return;
            PushAlert(new LiveAlert
            {
                Id = Guid.NewGuid().ToString("N")[..8],
                Kind = "usb",
                Title = arrived ? (label ?? "USB drive") : "USB drive removed",
                Subtitle = arrived ? $"Connected as {letter}:" : $"{letter}: is safe to unplug",
                IsPositive = arrived,
                CreatedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
            });
        });
    }

    private AppSnapshot BuildSnapshot() => new()
    {
        Settings = _settings,
        Media = WithAdState(_mediaService.GetSnapshot()),
        Telemetry = _telemetry,
        ClipboardItems = _clipboardService.GetItems(),
        IsPaused = _isPaused,
        ConfigDir = _settingsService.ConfigDirectory,
        AppVersion = "1.3.0",
    };

    private void PushAlert(LiveAlert alert)
    {
        Broadcast("alert:push", alert);
    }

    /// <summary>Send the installed apps to Settings: right away when known, and again after a fresh look.</summary>
    private async Task ScanAppsAsync(bool force)
    {
        const int FreshMs = 120_000;
        var fresh = _installedApps is not null && Environment.TickCount64 - _appsScannedMs < FreshMs;
        if (_scanningApps || (fresh && !force))
        {
            Broadcast("apps:list", new { apps = _installedApps, scanning = _scanningApps, failed = false });
            return;
        }
        _scanningApps = true;
        if (_installedApps is not null) Broadcast("apps:list", new { apps = _installedApps, scanning = true, failed = false });
        var failed = false;
        try
        {
            var icons = new AppIconCache(_settingsService.ConfigDirectory);
            await Task.Run(icons.Load);
            var now = DateTimeOffset.UtcNow;
            _installedApps = await QuickLaunchService.ScanAsync(names =>
            {
                var early = names.Select(a => a with { Icon = icons.Any(a.Id) }).ToArray();
                _notchForm.BeginInvoke(() =>
                {
                    if (_scanningApps) Broadcast("apps:list", new { apps = early, scanning = true, failed = false });
                });
            }, id => icons.Fresh(id, now));
            var scanned = _installedApps;
            await Task.Run(() => icons.Save(scanned, now));
            _appsScannedMs = Environment.TickCount64;
        }
        catch (Exception ex) when (ex is System.Runtime.InteropServices.ExternalException or InvalidCastException)
        {
            failed = true;
        }
        _scanningApps = false;
        Broadcast("apps:list", new { apps = _installedApps, scanning = false, failed });
        await PublishPinnedAppsAsync();
    }

    private async Task PublishPinnedAppsAsync()
    {
        try
        {
            Broadcast("apps:pinned", await QuickLaunchService.ResolveAsync(_settings.QuickLaunch));
        }
        catch (Exception ex) when (ex is System.Runtime.InteropServices.ExternalException or InvalidCastException)
        {
            // The island keeps the icons it already has
        }
    }

    private void BroadcastUiCommand(string action, bool? value = null)
    {
        var json = JsonSerializer.Serialize(
            new HostEnvelope<object>("ui:command", new { action, value }),
            JsonOptions);
        _notchForm.SendEventJson(json);
    }

    private void Broadcast<T>(string type, T payload)
    {
        var json = JsonSerializer.Serialize(new HostEnvelope<T>(type, payload), JsonOptions);
        _notchForm.SendEventJson(json);
        _settingsForm.SendEventJson(json);
    }

    private static void OpenPathInShell(string path)
    {
        try
        {
            if (Directory.Exists(path) || File.Exists(path))
            {
                _ = Process.Start(new ProcessStartInfo
                {
                    FileName = path,
                    UseShellExecute = true,
                });
            }
        }
        catch
        {
            // Ignore shell launch failures
        }
    }

    private static Icon LoadAppIcon()
    {
        try
        {
            var localPath = Path.Combine(AppContext.BaseDirectory, "glass-notch.ico");
            if (File.Exists(localPath))
            {
                return new Icon(localPath);
            }

            var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("GlassNotch.Assets.glass-notch.ico");
            if (stream is not null)
            {
                return new Icon(stream);
            }
        }
        catch
        {
            // Fall back to generated glass pill icon
        }

        using var bmp = new Bitmap(32, 32);
        using (var g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            g.Clear(Color.Transparent);
            using var pillBrush = new SolidBrush(Color.FromArgb(235, 14, 18, 28));
            using var borderPen = new Pen(Color.FromArgb(200, 56, 189, 248), 2f);
            g.FillRectangle(pillBrush, 3, 9, 26, 14);
            g.DrawRectangle(borderPen, 3, 9, 26, 14);
            using var dotBrush = new SolidBrush(Color.FromArgb(255, 56, 189, 248));
            g.FillEllipse(dotBrush, 7, 13, 6, 6);
        }
        return Icon.FromHandle(bmp.GetHicon());
    }

    private void ExitApplication()
    {
        _pollTimer.Stop();
        _beatTimer.Dispose();
        _trayIcon.Visible = false;
        _trayIcon.Dispose();
        _messageWindow.Dispose();
        _radioService.Dispose();
        _bluetoothService.Dispose();
        _audioService.Dispose();
        _audioLevels.Dispose();
        _visualizer.Dispose();
        _stage.Dispose();
        _mediaService.Dispose();
        _adSkip.Dispose();
        _settingsForm.Dispose();
        _notchForm.Dispose();
        ExitThread();
    }

    private sealed class EventMessageWindow : NativeWindow, IDisposable
    {
        private const int HotkeyId = 0x474E; // 'GN'

        public event Action? HotkeyPressed;
        public event Action? PowerStatusChanged;
        public event Action? ClipboardUpdated;
        /// <summary>A drive letter appeared (true) or went away (false).</summary>
        public event Action<char, bool>? VolumeArrivedOrRemoved;

        private const int WM_DEVICECHANGE = 0x0219;
        private const int DBT_DEVICEARRIVAL = 0x8000;
        private const int DBT_DEVICEREMOVECOMPLETE = 0x8004;
        private const int DBT_DEVTYP_VOLUME = 2;

        public EventMessageWindow()
        {
            CreateHandle(new CreateParams());
        }

        public bool RegisterListeners()
        {
            const uint vkN = 0x4E;
            _ = NativeMethods.AddClipboardFormatListener(Handle);
            return NativeMethods.RegisterHotKey(
                Handle,
                HotkeyId,
                NativeMethods.MOD_CONTROL | NativeMethods.MOD_ALT | NativeMethods.MOD_NOREPEAT,
                vkN);
        }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == NativeMethods.WM_HOTKEY && m.WParam.ToInt32() == HotkeyId)
            {
                HotkeyPressed?.Invoke();
            }
            else if (m.Msg == NativeMethods.WM_POWERBROADCAST && m.WParam.ToInt32() == NativeMethods.PBT_APMPOWERSTATUSCHANGE)
            {
                PowerStatusChanged?.Invoke();
            }
            else if (m.Msg == NativeMethods.WM_CLIPBOARDUPDATE)
            {
                ClipboardUpdated?.Invoke();
            }
            else if (m.Msg == WM_DEVICECHANGE && m.LParam != IntPtr.Zero
                && (m.WParam.ToInt32() == DBT_DEVICEARRIVAL || m.WParam.ToInt32() == DBT_DEVICEREMOVECOMPLETE)
                && System.Runtime.InteropServices.Marshal.ReadInt32(m.LParam, 4) == DBT_DEVTYP_VOLUME)
            {
                // DEV_BROADCAST_VOLUME: size, devicetype, reserved, unitmask (bit 0 = A:)
                var mask = System.Runtime.InteropServices.Marshal.ReadInt32(m.LParam, 12);
                var arrived = m.WParam.ToInt32() == DBT_DEVICEARRIVAL;
                for (var i = 0; i < 26; i++)
                {
                    if ((mask & (1 << i)) != 0) VolumeArrivedOrRemoved?.Invoke((char)('A' + i), arrived);
                }
            }
            base.WndProc(ref m);
        }

        public void Dispose()
        {
            _ = NativeMethods.RemoveClipboardFormatListener(Handle);
            _ = NativeMethods.UnregisterHotKey(Handle, HotkeyId);
            DestroyHandle();
        }
    }
}
