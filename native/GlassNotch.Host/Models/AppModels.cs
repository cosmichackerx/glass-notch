using System.Text.Json.Serialization;

namespace GlassNotch.Host.Models;

public sealed record WidgetToggles
{
    public bool Media { get; init; } = true;
    public bool ClockDate { get; init; } = true;
    public bool BatteryWifi { get; init; } = true;
    public bool Clipboard { get; init; } = true;
    public bool Tools { get; init; } = true;
}

public sealed record AlertToggles
{
    public bool Volume { get; init; } = true;
    public bool Brightness { get; init; } = true;
    public bool Power { get; init; } = true;
    public bool Bluetooth { get; init; } = true;
}

/// <summary>What the island shows while the PC is plugged in.</summary>
public sealed record ChargingSettings
{
    /// <summary>Animated fill style: liquid, cells, ion, trace, spectrum, comet.</summary>
    public string Scene { get; init; } = "liquid";
    /// <summary>Show the charging card when the charger is plugged in.</summary>
    public bool Card { get; init; } = true;
    public bool TimeToFull { get; init; } = true;
    public bool FullAlert { get; init; } = true;
    /// <summary>Charge rate (W) and battery health on the card.</summary>
    public bool Details { get; init; } = true;
    /// <summary>Use the next scene each time the charger is connected.</summary>
    public bool RotateScene { get; init; }
}

/// <summary>The audio-reactive effect drawn around the island.</summary>
public sealed record VisualizerSettings
{
    /// <summary>off, halo, ripple, skirt, sparks, waves</summary>
    public string Template { get; init; } = "halo";
    /// <summary>subtle, normal, bold</summary>
    public string Intensity { get; init; } = "normal";
    /// <summary>Only react while a media session is playing (otherwise any system sound).</summary>
    public bool OnlyWithMedia { get; init; } = true;
    /// <summary>The effect switches between templates by itself.</summary>
    public DynamicColorSettings Cycle { get; init; } = new();
    public BurstSettings Burst { get; init; } = new();
}

/// <summary>The whole-screen effect on the heaviest beats.</summary>
public sealed record BurstSettings
{
    public bool Enabled { get; init; }
    /// <summary>wave, edges, echo, skyline, sweep, sparks, or random (a different one each time)</summary>
    public string Style { get; init; } = "wave";
    /// <summary>rare, balanced, often</summary>
    public string Frequency { get; init; } = "balanced";
}

/// <summary>Rim light, glass and motion fine-tuning of the island.</summary>
public sealed record GlassTuning
{
    /// <summary>none, accent, prism, lagoon, ember, glacier</summary>
    public string Rim { get; init; } = "accent";
    /// <summary>The rim light slowly circulates around the island.</summary>
    public bool RimMotion { get; init; } = true;
    public int RimWidth { get; init; } = 1;
    /// <summary>How solid the glass is, 60..100 %.</summary>
    public int GlassOpacity { get; init; } = 88;
    /// <summary>Extra width/height of the resting island (logical px).</summary>
    public int IdleWidthAdjust { get; init; }
    public int IdleHeightAdjust { get; init; }
    public int ExpandedRadius { get; init; } = 28;
    /// <summary>glide, spring, bouncy</summary>
    public string ExpandFeel { get; init; } = "spring";
    public bool NudgeOnAlert { get; init; } = true;
    /// <summary>The rim light switches between presets by itself.</summary>
    public DynamicColorSettings RimCycle { get; init; } = new();
}

/// <summary>Small readouts that take turns in the resting island.</summary>
public sealed record IdleWidgetSettings
{
    public bool Enabled { get; init; } = true;
    /// <summary>clock, date, battery, network, system</summary>
    public IReadOnlyList<string> Items { get; init; } = ["clock", "date", "network"];
    public int RotateSec { get; init; } = 6;
    /// <summary>A widget always shown first after the island settles, or "none".</summary>
    public string Pinned { get; init; } = "none";
}

public sealed record LiveInfoSettings
{
    /// <summary>The network widget only joins the rotation above this speed.</summary>
    public int NetSpeedThresholdKBps { get; init; } = 64;
    public bool UsbAlerts { get; init; } = true;
    /// <summary>Microphone / camera in-use marks on the island.</summary>
    public bool PrivacyIndicators { get; init; } = true;
    public bool PrivacyAlerts { get; init; } = true;
    /// <summary>off, glow, sweep</summary>
    public string HourlyChime { get; init; } = "glow";
}

public sealed record MediaExtras
{
    /// <summary>Horizontal swipe / Shift+wheel on the island skips tracks.</summary>
    public bool SwipeToSkip { get; init; } = true;
    /// <summary>Previous / next buttons in the hover peek.</summary>
    public bool PeekControls { get; init; } = true;
    /// <summary>Tint the glass with the album art's colour.</summary>
    public bool ArtGlow { get; init; } = true;
}

/// <summary>Accent colour that changes by itself: on a timer, with each song, or on the beat.</summary>
public sealed record DynamicColorSettings
{
    public bool Enabled { get; init; }
    /// <summary>timed, song, beat</summary>
    public string Mode { get; init; } = "timed";
    public int IntervalSec { get; init; } = 60;
}

/// <summary>Adapts the look and the effort to the screen and the PC.</summary>
public sealed record DisplayTuningSettings
{
    public bool Auto { get; init; } = true;
    public string Panel { get; init; } = "auto"; // "auto" | "oled" | "lcd"
    /// <summary>OLED: shift the content by a pixel now and then, and dim the resting island.</summary>
    public bool BurnInGuard { get; init; } = true;
    /// <summary>Fewer animation frames while a laptop runs on battery.</summary>
    public bool SaveBattery { get; init; } = true;
}

/// <summary>What is known about the island's screen and this PC.</summary>
public sealed record DisplayProfile
{
    public string Panel { get; init; } = "unknown"; // "oled" | "lcd" | "unknown"
    public string PanelSource { get; init; } = "none"; // "reported" | "estimated" | "none"
    public bool IsInternal { get; init; }
    public string FormFactor { get; init; } = "desktop"; // "laptop" | "tablet" | "desktop"
    public int RefreshHz { get; init; } = 60;
    public int MaxNits { get; init; }
    public string Gamut { get; init; } = "srgb"; // "narrow" | "srgb" | "wide"
    public double SizeInches { get; init; }
}

/// <summary>The dancers by the clock while music plays.</summary>
public sealed record StageSettings
{
    public bool Enabled { get; init; }
    /// <summary>auto (one picked to match the song), random (changing line-ups) or one of DanceSheet.Characters</summary>
    public string Character { get; init; } = "auto";
    /// <summary>Who comes in random mode: mix, single, duo, trio, team</summary>
    public string Group { get; init; } = "mix";
    /// <summary>When a random line-up changes: beat (drops and changes of pace) or song</summary>
    public string Change { get; init; } = "beat";
    /// <summary>small, medium, large</summary>
    public string Size { get; init; } = "medium";
}

/// <summary>An app installed on this PC; the icon is a PNG data address, empty when it has none.</summary>
public sealed record InstalledApp(string Id, string Name, string Icon);

public sealed record NotchSettings
{
    public int Version { get; init; } = 3;
    public string Theme { get; init; } = "dark";
    public int BlurIntensity { get; init; } = 78;
    public string AccentColor { get; init; } = "#38BDF8";
    public string Size { get; init; } = "standard";
    public string IslandShape { get; init; } = "capsule";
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
    public ChargingSettings Charging { get; init; } = new();
    public VisualizerSettings Visualizer { get; init; } = new();
    public GlassTuning Glass { get; init; } = new();
    public IdleWidgetSettings IdleWidgets { get; init; } = new();
    public LiveInfoSettings LiveInfo { get; init; } = new();
    /// <summary>Pinned apps, by their id in the Windows list of installed apps (see QuickLaunchService).</summary>
    public IReadOnlyList<string> QuickLaunch { get; init; } =
    [
        "Microsoft.Windows.Explorer",
        "Microsoft.WindowsCalculator_8wekyb3d8bbwe!App",
        "Microsoft.WindowsTerminal_8wekyb3d8bbwe!App",
        "windows.immersivecontrolpanel_cw5n1h2txyewy!microsoft.windows.immersivecontrolpanel",
    ];
    public MediaExtras MediaExtras { get; init; } = new();
    public DynamicColorSettings DynamicColor { get; init; } = new();
    public DisplayTuningSettings DisplayTuning { get; init; } = new();
    public StageSettings Stage { get; init; } = new();
    /// <summary>How the clipboard history is laid out: list, cards, compact.</summary>
    public string ClipStyle { get; init; } = "list";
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
    /// <summary>The browser playing this shows its own Skip ad button right now.</summary>
    public bool AdSkippable { get; init; }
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
    /// <summary>Smoothed charge rate in watts; 0 when unknown or not charging.</summary>
    public double ChargeRateW { get; init; }
    /// <summary>Estimated minutes until full; -1 when unknown.</summary>
    public int MinutesToFull { get; init; } = -1;
    /// <summary>Full-charge capacity as a % of design capacity; -1 when unknown.</summary>
    public int BatteryHealthPercent { get; init; } = -1;
    public bool WifiConnected { get; init; }
    public bool WifiAvailable { get; init; }
    public bool WifiRadioOn { get; init; }
    public string WifiSsid { get; init; } = string.Empty;
    public int WifiSignal { get; init; }
    public bool BluetoothAvailable { get; init; }
    public bool BluetoothOn { get; init; }
    public int VolumePercent { get; init; }
    public bool IsMuted { get; init; }
    public bool SupportsBrightness { get; init; }
    public int BrightnessPercent { get; init; }
    public IReadOnlyList<MonitorDescriptor> Monitors { get; init; } = Array.Empty<MonitorDescriptor>();
    public bool IsFullscreenBlocked { get; init; }
    public string WindowsTheme { get; init; } = "dark";
    public bool IsWindows11 { get; init; } = true;
    public bool TransparencyEnabled { get; init; } = true;
    /// <summary>Total network throughput across adapters, bytes per second.</summary>
    public long NetDownBps { get; init; }
    public long NetUpBps { get; init; }
    public int CpuPercent { get; init; }
    public int MemoryPercent { get; init; }
    /// <summary>Some app is using the microphone / camera right now (and which one, best effort).</summary>
    public bool MicInUse { get; init; }
    public string MicApp { get; init; } = string.Empty;
    public bool CameraInUse { get; init; }
    public string CameraApp { get; init; } = string.Empty;
    public DisplayProfile Display { get; init; } = new();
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
    /// <summary>How long the alert stays up (ms); null = the UI default.</summary>
    public int? DurationMs { get; init; }
    public long CreatedAt { get; init; }
}

public sealed record NotchGeometryPayload
{
    public int Width { get; init; } = 194;
    public int Height { get; init; } = 34;
    public int PillWidth { get; init; } = 194;
    public int PillHeight { get; init; } = 34;
    public int Radius { get; init; } = 17;
    /// <summary>Fixed window size (logical px) that fits every state; 0 = use Width/Height.</summary>
    public int CanvasWidth { get; init; }
    public int CanvasHeight { get; init; }
    /// <summary>Square on the anchored screen edge; only the free side's corners are rounded.</summary>
    public bool Docked { get; init; }
    /// <summary>Concave fillet radius (logical px) joining a docked shape to the screen edge.</summary>
    public int EarRadius { get; init; }
    public bool ExternalWings { get; init; }
    /// <summary>Exact external wing size (logical px); 0 = legacy estimate.</summary>
    public int WingWidth { get; init; }
    public int WingHeight { get; init; }
    /// <summary>The UI's verdict that the visualizer may show now (collapsed island, media rule satisfied).</summary>
    public bool VisualizerActive { get; init; }
    public bool Visible { get; init; } = true;
    public bool Interactive { get; init; } = true;
}

public sealed record AppSnapshot
{
    public NotchSettings Settings { get; init; } = new();
    public MediaState Media { get; init; } = new();
    public SystemTelemetry Telemetry { get; init; } = new();
    public IReadOnlyList<ClipboardItem> ClipboardItems { get; init; } = Array.Empty<ClipboardItem>();
    public bool IsPaused { get; init; }
    public string ConfigDir { get; init; } = string.Empty;
    public string AppVersion { get; init; } = "1.2.0";
}

public sealed record HostEnvelope<T>(
    [property: JsonPropertyName("type")] string Type,
    [property: JsonPropertyName("payload")] T Payload
);
