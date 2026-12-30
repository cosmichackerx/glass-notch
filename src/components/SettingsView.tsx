import {
  BatteryCharging,
  Bell,
  Check,
  FolderOpen,
  Gem,
  LayoutGrid,
  Maximize2,
  Monitor,
  Move,
  Music,
  Palette,
  PartyPopper,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  X,
} from "lucide-react";
import { useState } from "react";
import { MoveIslandSection } from "./MoveIslandSection";
import type { HostCommand } from "../types/ipc";

type SettingsTab =
  | "look"
  | "island"
  | "alerts"
  | "media"
  | "charging"
  | "stage"
  | "apps"
  | "move"
  | "behavior";

const SETTINGS_TABS: {
  id: SettingsTab;
  label: string;
  hint: string;
  Icon: typeof Palette;
}[] = [
  {
    id: "look",
    label: "Look",
    hint: "Theme, shape, colour, size",
    Icon: Palette,
  },
  {
    id: "island",
    label: "Island & glass",
    hint: "Screen, rim light, readouts",
    Icon: Gem,
  },
  {
    id: "alerts",
    label: "Alerts & info",
    hint: "Widgets, pop-ups, live info",
    Icon: Bell,
  },
  { id: "media", label: "Music", hint: "Controls, visualizer", Icon: Music },
  {
    id: "charging",
    label: "Charging",
    hint: "Plug-in card, scenes",
    Icon: BatteryCharging,
  },
  {
    id: "stage",
    label: "Music stage",
    hint: "Dancers by the clock",
    Icon: PartyPopper,
  },
  { id: "apps", label: "Apps", hint: "Quick launch", Icon: LayoutGrid },
  {
    id: "move",
    label: "Move island",
    hint: "Joystick, jump to a spot",
    Icon: Move,
  },
  {
    id: "behavior",
    label: "Behaviour",
    hint: "Startup, motion, hotkey",
    Icon: Sliders,
  },
];

const TAB_STORAGE_KEY = "gn-settings-tab";

function readStoredTab(): SettingsTab {
  try {
    const v = window.localStorage.getItem(TAB_STORAGE_KEY);
    return SETTINGS_TABS.some((t) => t.id === v) ? (v as SettingsTab) : "look";
  } catch {
    return "look";
  }
}
import type {
  EffectiveTheme,
  EqualizerPlacement,
  ExpandMode,
  MotionSpeed,
  NotchSettings,
  NotchSizePreset,
  SystemTelemetry,
  TextScale,
  TimeFormat,
} from "../types/ipc";
import {
  ACCENT_PRESETS,
  DEFAULT_SETTINGS,
  THEME_OPTIONS,
} from "../utils/settings";
import { IslandShapePicker } from "./IslandShapePicker";
import { ChargingSettingsSection } from "./ChargingSettingsSection";
import { VisualizerSettingsSection } from "./VisualizerSettingsSection";
import { ChangeScheduleSelect, describeSchedule } from "./ChangeScheduleSelect";
import {
  GlassStudioSection,
  IdleReadoutsSection,
  LiveInfoSection,
  MediaExtrasSection,
} from "./StudioSettingsSections";
import { DisplayTuningSection } from "./DisplayTuningSection";
import { QuickLaunchSection } from "./QuickLaunchSection";
import { StageSettingsSection } from "./StageSettingsSection";

interface SettingsViewProps {
  settings: NotchSettings;
  telemetry: SystemTelemetry;
  theme: EffectiveTheme;
  configDir: string;
  appVersion: string;
  isStandaloneWindow: boolean;
  onChange: (next: NotchSettings) => void;
  onReset: () => void;
  onOpenConfigFolder: () => void;
  /** Show the charging card in the island now (native host only). */
  onPreviewCharging?: () => void;
  onPreviewBurst?: () => void;
  /** Show the music stage for a few seconds (native host only). */
  onPreviewStage?: () => void;
  /** Move the island back to its default spot (native host only). */
  onResetPosition?: () => void;
  /** Sends island move commands to the host (joystick); absent in the browser preview. */
  onIslandCommand?: (command: HostCommand) => void;
  onClose?: () => void;
}

interface SwitchRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  accentColor: string;
  isDark: boolean;
  onToggle: (checked: boolean) => void;
}

function SwitchRow({
  id,
  label,
  description,
  checked,
  accentColor,
  isDark,
  onToggle,
}: SwitchRowProps) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <label htmlFor={id} className="cursor-pointer">
        <div className="text-[13px] font-medium">{label}</div>
        <div
          className={`text-[11px] ${isDark ? "text-slate-400" : "text-slate-600"}`}
        >
          {description}
        </div>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onToggle(!checked)}
        className="relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
        style={{
          backgroundColor: checked
            ? accentColor
            : isDark
              ? "rgba(255,255,255,0.16)"
              : "rgba(15,23,42,0.16)",
        }}
      >
        <span
          className={`block h-[18px] w-[18px] rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-[22px]" : "translate-x-[3px]"
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsView({
  settings,
  telemetry,
  theme,
  configDir,
  appVersion,
  isStandaloneWindow,
  onChange,
  onReset,
  onOpenConfigFolder,
  onPreviewCharging,
  onPreviewBurst,
  onPreviewStage,
  onResetPosition,
  onIslandCommand,
  onClose,
}: SettingsViewProps) {
  const isDark = theme === "dark";
  const [tab, setTabState] = useState<SettingsTab>(readStoredTab);
  const setTab = (next: SettingsTab) => {
    setTabState(next);
    try {
      window.localStorage.setItem(TAB_STORAGE_KEY, next);
    } catch {
      /* storage unavailable: the tab just is not remembered */
    }
  };

  const cardClass = isDark
    ? "bg-white/[0.05] border border-white/[0.08]"
    : "bg-white/75 border border-slate-900/[0.08] shadow-sm";
  const mutedText = isDark ? "text-slate-400" : "text-slate-600";

  const update = (patch: Partial<NotchSettings>) => {
    onChange({ ...settings, ...patch });
  };

  return (
    <div
      className={`gn-settings ${isDark ? "gn-dark" : ""} flex h-full w-full flex-col ${
        isDark
          ? "bg-[#0c0f16]/90 text-slate-100"
          : "bg-[#f4f7fb]/92 text-slate-900"
      }`}
      // Native dropdown pop-ups follow color-scheme; without it they open as a white Windows list
      style={{
        colorScheme: isDark ? "dark" : "light",
        ["--gn-accent" as string]: settings.accentColor,
      }}
    >
      <header
        className={`flex items-center justify-between border-b px-6 py-4 ${
          isDark ? "border-white/[0.08]" : "border-slate-900/[0.08]"
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 shadow-inner"
            style={{
              background: `linear-gradient(135deg, ${settings.accentColor}40, rgba(15,23,42,0.75))`,
            }}
          >
            <Sparkles
              className="h-4 w-4"
              style={{ color: settings.accentColor }}
            />
          </div>
          <div>
            <h1 className="text-[15px] font-semibold tracking-tight">
              Glass Notch Settings
            </h1>
            <p className={`text-[11px] ${mutedText}`}>
              v{appVersion} · Changes apply live to the floating island
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenConfigFolder}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              isDark
                ? "bg-white/[0.08] hover:bg-white/14"
                : "bg-slate-900/6 hover:bg-slate-900/12"
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            Config Folder
          </button>
          <button
            type="button"
            onClick={onReset}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              isDark
                ? "bg-white/[0.08] hover:bg-white/14"
                : "bg-slate-900/6 hover:bg-slate-900/12"
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          {!isStandaloneWindow && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                isDark ? "hover:bg-white/10" : "hover:bg-slate-900/10"
              }`}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <nav
          aria-label="Settings categories"
          role="tablist"
          aria-orientation="vertical"
          className={`glass-scroll flex w-56 shrink-0 flex-col gap-1 overflow-y-auto border-r p-3 ${isDark ? "border-white/[0.06]" : "border-slate-900/[0.08]"}`}
        >
          {SETTINGS_TABS.map(({ id, label, hint, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(id)}
                className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                  active
                    ? isDark
                      ? "bg-white/[0.08]"
                      : "bg-slate-900/[0.06]"
                    : isDark
                      ? "hover:bg-white/[0.04]"
                      : "hover:bg-slate-900/[0.04]"
                }`}
              >
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                  style={{
                    backgroundColor: active
                      ? settings.accentColor + "26"
                      : "transparent",
                    color: active ? settings.accentColor : undefined,
                  }}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold">
                    {label}
                  </span>
                  <span className={`block truncate text-[10.5px] ${mutedText}`}>
                    {hint}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>
        <main
          role="tabpanel"
          className="glass-scroll flex-1 space-y-5 overflow-y-auto p-6"
        >
          {tab === "look" && (
            <section
              aria-labelledby="section-appearance"
              className={`rounded-2xl p-4 ${cardClass}`}
            >
              <h2
                id="section-appearance"
                className="mb-3 flex items-center gap-2 text-[13px] font-semibold"
              >
                <Sliders
                  className="h-4 w-4"
                  style={{ color: settings.accentColor }}
                />
                Themes & Immersive Glass
              </h2>

              <div className="space-y-4">
                <div>
                  <div className="mb-2 text-[13px] font-medium">
                    Glass Theme Studio
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {THEME_OPTIONS.map((opt) => {
                      const active = settings.theme === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => update({ theme: opt.id })}
                          aria-label={`Theme: ${opt.label}`}
                          aria-pressed={active}
                          className={`flex items-center gap-2 rounded-xl border p-2 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                            active
                              ? isDark
                                ? "border-sky-400/70 bg-white/12"
                                : "border-sky-500 bg-white shadow-sm"
                              : isDark
                                ? "border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07]"
                                : "border-slate-900/[0.08] bg-white/50 hover:bg-white"
                          }`}
                        >
                          <span
                            className="h-5 w-5 shrink-0 rounded-full ring-1 ring-white/25"
                            style={{ backgroundColor: opt.swatch }}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-[11px] font-semibold">
                              {opt.label}
                            </div>
                            <div className={`truncate text-[9px] ${mutedText}`}>
                              {opt.description}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-baseline justify-between">
                    <div className="text-[13px] font-medium">Island Shape</div>
                    <div className={`text-[10px] ${mutedText}`}>
                      Docked shapes sit flush with the screen edge
                    </div>
                  </div>
                  <IslandShapePicker
                    value={settings.islandShape}
                    accentColor={settings.accentColor}
                    isDark={isDark}
                    onChange={(islandShape) => update({ islandShape })}
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between rounded-xl border border-white/[0.06] px-3 py-2">
                    <div>
                      <div className="text-[12px] font-medium">
                        Compact Equalizer
                      </div>
                      <div className={`text-[10px] ${mutedText}`}>
                        Ambient bars outside or inside pill
                      </div>
                    </div>
                    <select
                      aria-label="Compact Equalizer Placement"
                      value={settings.equalizerPlacement}
                      onChange={(e) =>
                        update({
                          equalizerPlacement: e.target
                            .value as EqualizerPlacement,
                        })
                      }
                      className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                        isDark
                          ? "bg-slate-900 text-slate-100"
                          : "bg-white text-slate-900"
                      }`}
                    >
                      <option value="outside">Outside Pill</option>
                      <option value="inside">Inside Pill</option>
                      <option value="off">Off</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-white/[0.06] px-3 py-2">
                    <div>
                      <div className="text-[12px] font-medium">
                        Motion Speed
                      </div>
                      <div className={`text-[10px] ${mutedText}`}>
                        Slow silky morphing vs snappy
                      </div>
                    </div>
                    <select
                      aria-label="Motion Speed"
                      value={settings.motionSpeed}
                      onChange={(e) =>
                        update({ motionSpeed: e.target.value as MotionSpeed })
                      }
                      className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                        isDark
                          ? "bg-slate-900 text-slate-100"
                          : "bg-white text-slate-900"
                      }`}
                    >
                      <option value="slow">Slow (Smooth)</option>
                      <option value="balanced">Balanced</option>
                      <option value="snappy">Snappy</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[13px] font-medium">Accent Color</div>
                    <div className={`text-[11px] ${mutedText}`}>
                      Applied to equalizer wings, sliders & highlights
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {ACCENT_PRESETS.map((preset) => {
                      const selected =
                        settings.accentColor.toUpperCase() ===
                        preset.hex.toUpperCase();
                      return (
                        <button
                          key={preset.hex}
                          type="button"
                          aria-label={preset.name}
                          title={preset.name}
                          onClick={() => update({ accentColor: preset.hex })}
                          className="flex h-6 w-6 items-center justify-center rounded-full ring-offset-2 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                          style={{
                            backgroundColor: preset.hex,
                            boxShadow: selected
                              ? `0 0 0 2px ${isDark ? "#0c0f16" : "#f4f7fb"}, 0 0 0 4px ${preset.hex}`
                              : undefined,
                          }}
                        >
                          {selected && (
                            <Check className="h-3.5 w-3.5 text-slate-950" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div
                  className={`rounded-xl border px-3 py-1 ${isDark ? "border-white/[0.06]" : "border-slate-900/[0.08]"}`}
                >
                  <SwitchRow
                    id="dynamic-color"
                    label="Dynamic colours"
                    description="The accent changes by itself, easing from one colour to the next"
                    checked={settings.dynamicColor.enabled}
                    accentColor={settings.accentColor}
                    isDark={isDark}
                    onToggle={(v) =>
                      update({
                        dynamicColor: { ...settings.dynamicColor, enabled: v },
                      })
                    }
                  />
                  {settings.dynamicColor.enabled && (
                    <div className="flex items-center justify-between gap-3 pb-2">
                      <span className={`text-[11px] ${mutedText}`}>
                        {settings.dynamicColor.mode === "song"
                          ? "Takes each new song’s cover colour"
                          : describeSchedule(
                              settings.dynamicColor,
                              "The colour",
                            )}
                      </span>
                      <ChangeScheduleSelect
                        label="Change colour"
                        value={settings.dynamicColor}
                        isDark={isDark}
                        onChange={(dynamicColor) => update({ dynamicColor })}
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[13px] font-medium">Notch Size</div>
                    <div className={`text-[11px] ${mutedText}`}>
                      Scale pill and expanded dimensions
                    </div>
                  </div>
                  <div
                    className={`flex rounded-xl p-1 ${isDark ? "bg-black/25" : "bg-slate-900/6"}`}
                  >
                    {(
                      ["compact", "standard", "large"] as NotchSizePreset[]
                    ).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => update({ size: sz })}
                        className={`rounded-lg px-3 py-1 text-[12px] font-semibold capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                          settings.size === sz
                            ? isDark
                              ? "bg-white/15 text-white"
                              : "bg-white text-slate-900 shadow-sm"
                            : mutedText
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[13px] font-medium">Auto-fit</div>
                    <div className={`text-[11px] ${mutedText}`}>
                      Snap the island back to the top centre at its natural size
                      and spacing
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      update({
                        topOffsetPx: DEFAULT_SETTINGS.topOffsetPx,
                        glass: {
                          ...settings.glass,
                          idleWidthAdjust: 0,
                          idleHeightAdjust: 0,
                        },
                      });
                      onResetPosition?.();
                    }}
                    className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-semibold text-slate-950 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    style={{ backgroundColor: settings.accentColor }}
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    Auto-fit
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[13px] font-medium">
                      Display Monitor
                    </div>
                    <div className={`text-[11px] ${mutedText}`}>
                      Supports independent DPI scaling (100%–200%)
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Monitor className={`h-4 w-4 ${mutedText}`} />
                    <select
                      aria-label="Display Monitor"
                      value={settings.monitorIndex}
                      onChange={(e) =>
                        update({ monitorIndex: Number(e.target.value) })
                      }
                      className={`rounded-lg border px-2.5 py-1.5 text-[12px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        isDark
                          ? "border-white/12 bg-slate-900 text-slate-100"
                          : "border-slate-900/12 bg-white text-slate-900"
                      }`}
                    >
                      {telemetry.monitors.map((m) => (
                        <option key={m.index} value={m.index}>
                          {m.name} ({Math.round(m.dpiScale * 100)}% DPI)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </section>
          )}

          {tab === "behavior" && (
            <section
              aria-labelledby="section-behavior"
              className={`rounded-2xl p-4 ${cardClass}`}
            >
              <h2
                id="section-behavior"
                className="mb-2 text-[13px] font-semibold"
              >
                Behavior & Assistive Controls
              </h2>

              <div className="divide-y divide-white/[0.06]">
                <SwitchRow
                  id="switch-glow"
                  label="Immersive Ambient Halo"
                  description="Soft accent aura inside glass & around external equalizer"
                  checked={settings.immersiveGlow}
                  accentColor={settings.accentColor}
                  isDark={isDark}
                  onToggle={(v) => update({ immersiveGlow: v })}
                />
                <SwitchRow
                  id="switch-fullscreen"
                  label="Auto-hide in Fullscreen Apps & Games"
                  description="Automatically conceals the notch during exclusive/borderless fullscreen"
                  checked={settings.autoHideFullscreen}
                  accentColor={settings.accentColor}
                  isDark={isDark}
                  onToggle={(v) => update({ autoHideFullscreen: v })}
                />
                <SwitchRow
                  id="switch-startup"
                  label="Launch at Windows Startup"
                  description="Register Glass Notch in current user startup apps"
                  checked={settings.launchAtStartup}
                  accentColor={settings.accentColor}
                  isDark={isDark}
                  onToggle={(v) => update({ launchAtStartup: v })}
                />
                <SwitchRow
                  id="switch-reduced-motion"
                  label="Reduced Motion"
                  description="Use instant opacity fades instead of spring physics & oscillating bars"
                  checked={settings.reducedMotion}
                  accentColor={settings.accentColor}
                  isDark={isDark}
                  onToggle={(v) => update({ reducedMotion: v })}
                />
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="flex items-center justify-between rounded-xl border border-white/[0.06] px-3 py-2">
                  <span className="text-[12px] font-medium">Trigger</span>
                  <select
                    aria-label="Expand Trigger"
                    value={settings.expandMode}
                    onChange={(e) =>
                      update({ expandMode: e.target.value as ExpandMode })
                    }
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                      isDark
                        ? "bg-slate-900 text-slate-100"
                        : "bg-white text-slate-900"
                    }`}
                  >
                    <option value="hover-and-click">Hover & Click</option>
                    <option value="click-only">Click Only</option>
                  </select>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-white/[0.06] px-3 py-2">
                  <span className="text-[12px] font-medium">Clock</span>
                  <select
                    aria-label="Clock Format"
                    value={settings.timeFormat}
                    onChange={(e) =>
                      update({ timeFormat: e.target.value as TimeFormat })
                    }
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                      isDark
                        ? "bg-slate-900 text-slate-100"
                        : "bg-white text-slate-900"
                    }`}
                  >
                    <option value="24h">24-hour</option>
                    <option value="12h">12-hour</option>
                  </select>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-white/[0.06] px-3 py-2">
                  <span className="text-[12px] font-medium">Text Size</span>
                  <select
                    aria-label="Assistive Text Size"
                    value={settings.textScale}
                    onChange={(e) =>
                      update({ textScale: e.target.value as TextScale })
                    }
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                      isDark
                        ? "bg-slate-900 text-slate-100"
                        : "bg-white text-slate-900"
                    }`}
                  >
                    <option value="normal">Standard</option>
                    <option value="large">Large</option>
                  </select>
                </div>
              </div>
            </section>
          )}

          {tab === "alerts" && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <section
                aria-labelledby="section-widgets"
                className={`rounded-2xl p-4 ${cardClass}`}
              >
                <h2
                  id="section-widgets"
                  className="mb-2 text-[13px] font-semibold"
                >
                  Enabled Widgets
                </h2>
                <div className="divide-y divide-white/[0.06]">
                  <SwitchRow
                    id="widget-media"
                    label="Media Player (SMTC)"
                    description="Spotify, Chrome, Edge, VLC"
                    checked={settings.widgets.media}
                    accentColor={settings.accentColor}
                    isDark={isDark}
                    onToggle={(v) =>
                      update({ widgets: { ...settings.widgets, media: v } })
                    }
                  />
                  <SwitchRow
                    id="widget-clock"
                    label="Clock & Date"
                    description="Tabular time & weekday badge"
                    checked={settings.widgets.clockDate}
                    accentColor={settings.accentColor}
                    isDark={isDark}
                    onToggle={(v) =>
                      update({ widgets: { ...settings.widgets, clockDate: v } })
                    }
                  />
                  <SwitchRow
                    id="widget-telemetry"
                    label="Battery & Wi-Fi"
                    description="Adapts cleanly on desktop PCs"
                    checked={settings.widgets.batteryWifi}
                    accentColor={settings.accentColor}
                    isDark={isDark}
                    onToggle={(v) =>
                      update({
                        widgets: { ...settings.widgets, batteryWifi: v },
                      })
                    }
                  />
                  <SwitchRow
                    id="widget-clipboard"
                    label="Clipboard History"
                    description="Recent copied text snippets"
                    checked={settings.widgets.clipboard}
                    accentColor={settings.accentColor}
                    isDark={isDark}
                    onToggle={(v) =>
                      update({ widgets: { ...settings.widgets, clipboard: v } })
                    }
                  />
                  <SwitchRow
                    id="widget-tools"
                    label="Quick Controls & Tools"
                    description="Wi-Fi, Bluetooth, Snip, sliders, scratchpad"
                    checked={settings.widgets.tools}
                    accentColor={settings.accentColor}
                    isDark={isDark}
                    onToggle={(v) =>
                      update({ widgets: { ...settings.widgets, tools: v } })
                    }
                  />
                </div>
              </section>

              <section
                aria-labelledby="section-alerts"
                className={`rounded-2xl p-4 ${cardClass}`}
              >
                <h2
                  id="section-alerts"
                  className="mb-2 text-[13px] font-semibold"
                >
                  Live Activity Pop-Ups
                </h2>
                <div className="divide-y divide-white/[0.06]">
                  <SwitchRow
                    id="alert-volume"
                    label="Volume & Mute"
                    description="Compact level pop-up on change"
                    checked={settings.alerts.volume}
                    accentColor={settings.accentColor}
                    isDark={isDark}
                    onToggle={(v) =>
                      update({ alerts: { ...settings.alerts, volume: v } })
                    }
                  />
                  <SwitchRow
                    id="alert-brightness"
                    label="Display Brightness"
                    description="Shown when supported by panel"
                    checked={settings.alerts.brightness}
                    accentColor={settings.accentColor}
                    isDark={isDark}
                    onToggle={(v) =>
                      update({ alerts: { ...settings.alerts, brightness: v } })
                    }
                  />
                  <SwitchRow
                    id="alert-power"
                    label="Charger Plugged / Unplugged"
                    description="Unplug pop-up (and plug-in, when the charging card is off)"
                    checked={settings.alerts.power}
                    accentColor={settings.accentColor}
                    isDark={isDark}
                    onToggle={(v) =>
                      update({ alerts: { ...settings.alerts, power: v } })
                    }
                  />
                  <SwitchRow
                    id="alert-bluetooth"
                    label="Bluetooth Connections"
                    description="Headphones & peripheral connect toast"
                    checked={settings.alerts.bluetooth}
                    accentColor={settings.accentColor}
                    isDark={isDark}
                    onToggle={(v) =>
                      update({ alerts: { ...settings.alerts, bluetooth: v } })
                    }
                  />
                </div>
              </section>
              <div className="md:col-span-2">
                <LiveInfoSection
                  settings={settings}
                  isDark={isDark}
                  cardClass={cardClass}
                  onChange={update}
                  renderSwitch={(props) => (
                    <SwitchRow
                      {...props}
                      accentColor={settings.accentColor}
                      isDark={isDark}
                    />
                  )}
                />
              </div>
            </div>
          )}

          {tab === "island" && (
            <>
              <DisplayTuningSection
                settings={settings}
                telemetry={telemetry}
                isDark={isDark}
                cardClass={cardClass}
                onChange={update}
                renderSwitch={(props) => (
                  <SwitchRow
                    {...props}
                    accentColor={settings.accentColor}
                    isDark={isDark}
                  />
                )}
              />
              <GlassStudioSection
                settings={settings}
                isDark={isDark}
                cardClass={cardClass}
                onChange={update}
                renderSwitch={(props) => (
                  <SwitchRow
                    {...props}
                    accentColor={settings.accentColor}
                    isDark={isDark}
                  />
                )}
              />

              <IdleReadoutsSection
                settings={settings}
                isDark={isDark}
                cardClass={cardClass}
                onChange={update}
                renderSwitch={(props) => (
                  <SwitchRow
                    {...props}
                    accentColor={settings.accentColor}
                    isDark={isDark}
                  />
                )}
              />
            </>
          )}

          {tab === "media" && (
            <>
              <MediaExtrasSection
                settings={settings}
                isDark={isDark}
                cardClass={cardClass}
                onChange={update}
                renderSwitch={(props) => (
                  <SwitchRow
                    {...props}
                    accentColor={settings.accentColor}
                    isDark={isDark}
                  />
                )}
              />
              <VisualizerSettingsSection
                settings={settings}
                isDark={isDark}
                cardClass={cardClass}
                onChange={(visualizer) => update({ visualizer })}
                onPreviewBurst={onPreviewBurst}
                renderSwitch={(props) => (
                  <SwitchRow
                    {...props}
                    accentColor={settings.accentColor}
                    isDark={isDark}
                  />
                )}
              />
            </>
          )}

          {tab === "stage" && (
            <StageSettingsSection
              settings={settings}
              isDark={isDark}
              cardClass={cardClass}
              onChange={(stage) => update({ stage })}
              onPreview={onPreviewStage}
              renderSwitch={(props) => (
                <SwitchRow
                  {...props}
                  accentColor={settings.accentColor}
                  isDark={isDark}
                />
              )}
            />
          )}

          {tab === "apps" && (
            <QuickLaunchSection
              settings={settings}
              isDark={isDark}
              cardClass={cardClass}
              onChange={update}
            />
          )}

          {tab === "move" && (
            <MoveIslandSection
              accentColor={settings.accentColor}
              isDark={isDark}
              cardClass={cardClass}
              mutedText={mutedText}
              onCommand={onIslandCommand}
              onResetPosition={onResetPosition}
            />
          )}

          {tab === "charging" && (
            <ChargingSettingsSection
              settings={settings}
              telemetry={telemetry}
              isDark={isDark}
              cardClass={cardClass}
              onChange={(charging) => update({ charging })}
              onPreview={onPreviewCharging}
              renderSwitch={(props) => (
                <SwitchRow
                  {...props}
                  accentColor={settings.accentColor}
                  isDark={isDark}
                />
              )}
            />
          )}

          <section
            className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-[11px] ${cardClass} ${mutedText}`}
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>
                Global Hotkey:{" "}
                <strong
                  className={isDark ? "text-slate-200" : "text-slate-900"}
                >
                  {settings.hotkey}
                </strong>{" "}
                · Backdrop:{" "}
                {telemetry.isWindows11
                  ? "Windows 11 DWM Glass"
                  : "Windows 10 Blur"}
              </span>
            </div>
            <span className="truncate font-mono text-[10px]">{configDir}</span>
          </section>
        </main>
      </div>
    </div>
  );
}
