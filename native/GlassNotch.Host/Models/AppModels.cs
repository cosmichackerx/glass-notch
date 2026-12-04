using System.Text.Json.Serialization;

namespace GlassNotch.Host.Models;

public sealed record WidgetToggles
{
    public bool Media { get; init; } = true;
    public bool ClockDate { get; init; } = true;
    public bool BatteryWifi { get; init; } = true;
    public bool QuickTray { get; init; } = true;
    public bool Clipboard { get; init; } = true;
    public bool Tools { get; init; } = true;
}

public sealed record AlertToggles
{
    public bool Volume { get; init; } = true;
    public bool Brightness { get; init; } = true;
    public bool Power { get; init; } = true;
    public bool Bluetooth { get; init; } = true;
    public bool TrayDrop { get; init; } = true;
}

public sealed record NotchSettings
{
    public int Version { get; init; } = 2;
    public string Theme { get; init; } = "dark";
    public int BlurIntensity { get; init; } = 78;
    public string AccentColor { get; init; } = "#38BDF8";
    public string Size { get; init; } = "standard";
    public int TopOffsetPx { get; init; } = 8;
    public int MonitorIndex { get; init; }
    public bool AutoHideFullscreen { get; init; } = true;
    public string ExpandMode { get; init; } = "hover-and-click";
    public int HoverDelayMs { get; init; } = 220;
    public string MotionSpeed { get; init; } = "slow";
    public string EqualizerPlacement { get; init; } = "outside";
    public bool ImmersiveGlow { get; init; } = true;
    public string TextScale { get; init; } = "normal";
    public bool LaunchAtStartup { get; init; }
    public bool ReducedMotion { get; init; }
    public string TimeFormat { get; init; } = "24h";
    public string Hotkey { get; init; } = "Ctrl+Alt+N";
    public string Scratchpad { get; init; } = string.Empty;
    public WidgetToggles Widgets { get; init; } = new();
    public AlertToggles Alerts { get; init; } = new();
}

public sealed record MediaState
{
    public bool HasMedia { get; init; }
    public bool IsPlaying { get; init; }
    public string Title { get; init; } = string.Empty;
    public string Artist { get; init; } = string.Empty;
    public string Album { get; init; } = string.Empty;
    public string SourceApp { get; init; } = string.Empty;
    public string? ArtworkDataUrl { get; init; }
    public double PositionSec { get; init; }
    public double DurationSec { get; init; }
    public bool CanSeek { get; init; }
    public bool CanNext { get; init; }
    public bool CanPrev { get; init; }
}

public sealed record MonitorDescriptor
{
    public int Index { get; init; }
    public string Name { get; init; } = string.Empty;
    public int Width { get; init; }
    public int Height { get; init; }
    public double DpiScale { get; init; } = 1.0;
    public bool IsPrimary { get; init; }
}

public sealed record SystemTelemetry
{
    public bool HasBattery { get; init; }
    public int BatteryPercent { get; init; }
    public bool IsCharging { get; init; }
    public bool IsBatterySaver { get; init; }
    public bool WifiConnected { get; init; }
    public string WifiSsid { get; init; } = string.Empty;
    public int WifiSignal { get; init; }
    public int VolumePercent { get; init; }
    public bool IsMuted { get; init; }
    public bool SupportsBrightness { get; init; }
    public int BrightnessPercent { get; init; }
    public IReadOnlyList<MonitorDescriptor> Monitors { get; init; } = Array.Empty<MonitorDescriptor>();
    public bool IsFullscreenBlocked { get; init; }
    public string WindowsTheme { get; init; } = "dark";
    public bool IsWindows11 { get; init; } = true;
    public bool TransparencyEnabled { get; init; } = true;
}

public sealed record TrayFileItem
{
    public string Id { get; init; } = string.Empty;
    public string Name { get; init; } = string.Empty;
    public string Path { get; init; } = string.Empty;
    public long SizeBytes { get; init; }
    public string Extension { get; init; } = string.Empty;
    public long AddedAt { get; init; }
    public string? IconDataUrl { get; init; }
}

public sealed record ClipboardItem
{
    public string Id { get; init; } = string.Empty;
    public string Text { get; init; } = string.Empty;
    public string Preview { get; init; } = string.Empty;
    public long CopiedAt { get; init; }
}

public sealed record LiveAlert
{
    public string Id { get; init; } = string.Empty;
    public string Kind { get; init; } = "volume";
    public string Title { get; init; } = string.Empty;
    public string? Subtitle { get; init; }
    public int? ValuePercent { get; init; }
    public bool? IsPositive { get; init; }
    public bool? IsMuted { get; init; }
    public long CreatedAt { get; init; }
}

public sealed record NotchGeometryPayload
{
    public int Width { get; init; } = 194;
    public int Height { get; init; } = 34;
    public int PillWidth { get; init; } = 194;
    public int PillHeight { get; init; } = 34;
    public int Radius { get; init; } = 17;
    public bool ExternalWings { get; init; }
    public bool Visible { get; init; } = true;
    public bool Interactive { get; init; } = true;
}

public sealed record AppSnapshot
{
    public NotchSettings Settings { get; init; } = new();
    public MediaState Media { get; init; } = new();
    public SystemTelemetry Telemetry { get; init; } = new();
    public IReadOnlyList<TrayFileItem> TrayItems { get; init; } = Array.Empty<TrayFileItem>();
    public IReadOnlyList<ClipboardItem> ClipboardItems { get; init; } = Array.Empty<ClipboardItem>();
    public bool IsPaused { get; init; }
    public string ConfigDir { get; init; } = string.Empty;
    public string AppVersion { get; init; } = "1.0.0";
}

public sealed record HostEnvelope<T>(
    [property: JsonPropertyName("type")] string Type,
    [property: JsonPropertyName("payload")] T Payload
);
