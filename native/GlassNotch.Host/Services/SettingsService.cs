using System.Text.Json;
using System.Text.RegularExpressions;
using GlassNotch.Host.Models;

namespace GlassNotch.Host.Services;

public sealed partial class SettingsService
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        WriteIndented = true,
    };

    private static readonly HashSet<string> ValidThemes = new(StringComparer.Ordinal)
    {
        "dark",
        "light",
        "auto",
        "aurora",
        "emerald-mist",
        "crimson-velvet",
        "high-contrast",
    };

    public string ConfigDirectory { get; }
    public string SettingsFilePath => Path.Combine(ConfigDirectory, "settings.json");

    public SettingsService(string? customConfigDir = null)
    {
        if (!string.IsNullOrWhiteSpace(customConfigDir))
        {
            ConfigDirectory = customConfigDir;
        }
        else
        {
            var envOverride = Environment.GetEnvironmentVariable("GLASSNOTCH_CONFIG_DIR");
            ConfigDirectory = !string.IsNullOrWhiteSpace(envOverride)
                ? envOverride
                : Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
                    "GlassNotch");
        }
    }

    public NotchSettings Load()
    {
        try
        {
            if (!File.Exists(SettingsFilePath))
            {
                var defaults = new NotchSettings();
                _ = Save(defaults);
                return defaults;
            }

            var json = File.ReadAllText(SettingsFilePath);
            var parsed = JsonSerializer.Deserialize<NotchSettings>(json, JsonOptions);
            return Normalize(parsed);
        }
        catch
        {
            return new NotchSettings();
        }
    }

    public NotchSettings Save(NotchSettings settings)
    {
        var normalized = Normalize(settings);
        Directory.CreateDirectory(ConfigDirectory);

        var tempPath = SettingsFilePath + ".tmp";
        var json = JsonSerializer.Serialize(normalized, JsonOptions);
        File.WriteAllText(tempPath, json);

        if (File.Exists(SettingsFilePath))
        {
            File.Replace(tempPath, SettingsFilePath, null);
        }
        else
        {
            File.Move(tempPath, SettingsFilePath);
        }

        return normalized;
    }

    public NotchSettings Reset() => Save(new NotchSettings());

    public static NotchSettings Normalize(NotchSettings? input)
    {
        if (input is null)
        {
            return new NotchSettings();
        }

        var theme = input.Theme is not null && ValidThemes.Contains(input.Theme) ? input.Theme : "dark";
        var size = input.Size is "compact" or "standard" or "large" ? input.Size : "standard";
        var expandMode = input.ExpandMode is "hover-and-click" or "click-only" ? input.ExpandMode : "hover-and-click";
        var timeFormat = input.TimeFormat is "24h" or "12h" ? input.TimeFormat : "24h";
        var motionSpeed = input.MotionSpeed is "slow" or "balanced" or "snappy" ? input.MotionSpeed : "slow";
        var equalizerPlacement = input.EqualizerPlacement is "outside" or "inside" or "off" ? input.EqualizerPlacement : "outside";
        var textScale = input.TextScale is "normal" or "large" ? input.TextScale : "normal";
        var accent = HexColorRegex().IsMatch(input.AccentColor ?? string.Empty)
            ? input.AccentColor!.Trim().ToUpperInvariant()
            : "#38BDF8";
        var scratchpad = input.Scratchpad is not null
            ? (input.Scratchpad.Length > 2000 ? input.Scratchpad[..2000] : input.Scratchpad)
            : string.Empty;

        return new NotchSettings
        {
            Version = 3,
            Theme = theme,
            BlurIntensity = Math.Clamp(input.BlurIntensity, 0, 100),
            AccentColor = accent,
            Size = size,
            TopOffsetPx = Math.Clamp(input.TopOffsetPx, 4, 24),
            MonitorIndex = Math.Max(0, input.MonitorIndex),
            AutoHideFullscreen = input.AutoHideFullscreen,
            ExpandMode = expandMode,
            HoverDelayMs = Math.Clamp(input.HoverDelayMs, 60, 500),
            MotionSpeed = motionSpeed,
            EqualizerPlacement = equalizerPlacement,
            ImmersiveGlow = input.ImmersiveGlow,
            TextScale = textScale,
            LaunchAtStartup = input.LaunchAtStartup,
            ReducedMotion = input.ReducedMotion,
            TimeFormat = timeFormat,
            Hotkey = string.IsNullOrWhiteSpace(input.Hotkey) ? "Ctrl+Alt+N" : input.Hotkey.Trim(),
            Scratchpad = scratchpad,
            Widgets = input.Widgets ?? new WidgetToggles(),
            Alerts = input.Alerts ?? new AlertToggles(),
        };
    }

    [GeneratedRegex("^#[0-9a-fA-F]{6}$")]
    private static partial Regex HexColorRegex();
}
