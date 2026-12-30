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
        var islandShape = input.IslandShape is "capsule" or "flush" or "micro" or "orb" or "tab" or "ledge"
            ? input.IslandShape
            : "capsule";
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
            IslandShape = islandShape,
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
            Charging = NormalizeCharging(input.Charging),
            Visualizer = NormalizeVisualizer(input.Visualizer),
            Glass = NormalizeGlass(input.Glass),
            IdleWidgets = NormalizeIdleWidgets(input.IdleWidgets),
            LiveInfo = NormalizeLiveInfo(input.LiveInfo),
            QuickLaunch = (input.QuickLaunch ?? new NotchSettings().QuickLaunch)
                .Select(QuickLaunchService.NormalizeId).OfType<string>().Distinct().Take(8).ToArray(),
            MediaExtras = input.MediaExtras ?? new MediaExtras(),
            DynamicColor = input.DynamicColor is { } dc
                ? dc with { Mode = dc.Mode is "timed" or "song" or "beat" ? dc.Mode : "timed", IntervalSec = Math.Clamp(dc.IntervalSec, 10, 3600) }
                : new DynamicColorSettings(),
            DisplayTuning = input.DisplayTuning is { } tuning
                ? tuning with { Panel = tuning.Panel is "auto" or "oled" or "lcd" ? tuning.Panel : "auto" }
                : new DisplayTuningSettings(),
            Stage = NormalizeStage(input.Stage),
            ClipStyle = input.ClipStyle is "list" or "cards" or "compact" ? input.ClipStyle : "list",
        };
    }

    private static StageSettings NormalizeStage(StageSettings? input)
    {
        if (input is null) return new StageSettings();
        return input with
        {
            Character = input.Character == "random" || UI.DanceSheet.Has(input.Character) ? input.Character : "auto",
            Group = input.Group is "mix" or "single" or "duo" or "trio" or "team" ? input.Group : "mix",
            Change = input.Change is "beat" or "song" ? input.Change : "beat",
            Size = input.Size is "small" or "medium" or "large" ? input.Size : "medium",
        };
    }

    private static GlassTuning NormalizeGlass(GlassTuning? input)
    {
        if (input is null) return new GlassTuning();
        return input with
        {
            Rim = input.Rim is "none" or "accent" or "prism" or "lagoon" or "ember" or "glacier" ? input.Rim : "accent",
            RimWidth = Math.Clamp(input.RimWidth, 1, 3),
            GlassOpacity = Math.Clamp(input.GlassOpacity, 60, 100),
            IdleWidthAdjust = Math.Clamp(input.IdleWidthAdjust, -24, 48),
            IdleHeightAdjust = Math.Clamp(input.IdleHeightAdjust, -4, 8),
            ExpandedRadius = Math.Clamp(input.ExpandedRadius, 16, 40),
            ExpandFeel = input.ExpandFeel is "glide" or "spring" or "bouncy" ? input.ExpandFeel : "spring",
        };
    }

    private static readonly HashSet<string> ValidIdleWidgets = new(StringComparer.Ordinal)
    {
        "clock", "date", "battery", "network", "system",
    };

    private static IdleWidgetSettings NormalizeIdleWidgets(IdleWidgetSettings? input)
    {
        if (input is null) return new IdleWidgetSettings();
        var items = (input.Items ?? []).Where(ValidIdleWidgets.Contains).Distinct().ToArray();
        return input with
        {
            Items = items.Length > 0 ? items : ["clock"],
            RotateSec = Math.Clamp(input.RotateSec, 3, 30),
            Pinned = input.Pinned == "none" || (input.Pinned is not null && items.Contains(input.Pinned)) ? input.Pinned! : "none",
        };
    }

    private static LiveInfoSettings NormalizeLiveInfo(LiveInfoSettings? input)
    {
        if (input is null) return new LiveInfoSettings();
        return input with
        {
            NetSpeedThresholdKBps = Math.Clamp(input.NetSpeedThresholdKBps, 0, 10240),
            HourlyChime = input.HourlyChime is "off" or "glow" or "sweep" ? input.HourlyChime : "glow",
        };
    }

    private static VisualizerSettings NormalizeVisualizer(VisualizerSettings? input)
    {
        if (input is null) return new VisualizerSettings();
        return input with
        {
            Template = input.Template is "off" or "halo" or "ripple" or "skirt" or "sparks" or "waves" ? input.Template : "halo",
            Intensity = input.Intensity is "subtle" or "normal" or "bold" ? input.Intensity : "normal",
            Burst = input.Burst is { } burst
                ? burst with
                {
                    Style = burst.Style == "random" || UI.ScreenBurstWindow.Styles.Contains(burst.Style) ? burst.Style : "wave",
                    Frequency = burst.Frequency is "rare" or "balanced" or "often" ? burst.Frequency : "balanced",
                }
                : new BurstSettings(),
        };
    }

    private static readonly HashSet<string> ValidChargingScenes = new(StringComparer.Ordinal)
    {
        "liquid", "cells", "ion", "trace", "spectrum", "comet",
    };

    private static ChargingSettings NormalizeCharging(ChargingSettings? input)
    {
        if (input is null) return new ChargingSettings();
        return input with
        {
            Scene = input.Scene is not null && ValidChargingScenes.Contains(input.Scene) ? input.Scene : "liquid",
        };
    }

    [GeneratedRegex("^#[0-9a-fA-F]{6}$")]
    private static partial Regex HexColorRegex();
}
