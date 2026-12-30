import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  AppSnapshot,
  ClipboardItem,
  ExpandedTab,
  HostCommand,
  IslandMode,
  LiveAlert,
  NotchGeometryPayload,
} from '../types/ipc';
import {
  getCollapseGraceMs,
  getMotionDurationSec,
  getPillDimensions,
  type AlertLayout,
  resolveEffectiveTheme,
  resolveThemeId,
} from '../utils/formatters';
import { ExternalEqualizerWing } from './AudioEqualizer';
import { GlassSurface } from './GlassSurface';
import { IdlePillContent } from './IdlePillContent';
import { LiveAlertContent } from './LiveAlertContent';
import { ChargingCard } from './ChargingCard';
import { ExpandedIslandContent } from './ExpandedIslandContent';
import { useArtworkColor } from '../utils/artColor';
import { useDynamicAccent, useRimCycle } from '../utils/dynamicAccent';
import { VALID_CHARGING_SCENES } from '../utils/settings';
import { resolveDisplayLook } from '../utils/displayLook';

/** Pointer travel (px) while pressed before a press becomes a drag instead of a click. */
const DRAG_THRESHOLD_PX = 5;
/** Horizontal wheel travel that counts as a swipe to skip a track, and the pause before the next one. */
const SWIPE_SKIP_DELTA = 70;
const SWIPE_SKIP_COOLDOWN_MS = 700;

/** Minimum hover time before the Orb opens, so its readouts can be scrolled first. */
const ORB_HOVER_EXPAND_MS = 900;
/** After each wheel step on the Orb, wait this long before hover opens the panel. */
const ORB_WHEEL_HOLD_MS = 1400;

interface NotchOrchestratorProps {
  snapshot: AppSnapshot;
  isNativeHost: boolean;
  forcedMode?: IslandMode | null;
  forcedTab?: ExpandedTab | null;
  activeAlert: LiveAlert | null;
  onDispatchCommand: (cmd: HostCommand) => void;
}

export function NotchOrchestrator({
  snapshot,
  isNativeHost,
  forcedMode = null,
  forcedTab = null,
  activeAlert,
  onDispatchCommand,
}: NotchOrchestratorProps) {
  const { media, telemetry, clipboardItems, isPaused } = snapshot;
  // Dynamic colour swaps the accent everywhere in the island while it is on
  const liveAccent = useDynamicAccent(snapshot.settings, media);
  // Keep the visualizer (drawn by the host) in step with the live accent, at most ~12 updates a second
  const dynamicOn = snapshot.settings.dynamicColor.enabled;
  const lastAccentSentRef = useRef({ color: '', at: 0 });
  useEffect(() => {
    if (!dynamicOn) {
      if (lastAccentSentRef.current.color) {
        lastAccentSentRef.current = { color: '', at: 0 };
        onDispatchCommand({ type: 'visualizer:accent', color: null });
      }
      return;
    }
    const now = performance.now();
    const send = () => {
      lastAccentSentRef.current = { color: liveAccent, at: performance.now() };
      onDispatchCommand({ type: 'visualizer:accent', color: liveAccent });
    };
    const wait = 80 - (now - lastAccentSentRef.current.at);
    if (wait <= 0) {
      send();
      return;
    }
    const id = window.setTimeout(send, wait);
    return () => window.clearTimeout(id);
  }, [dynamicOn, liveAccent, onDispatchCommand]);
  const settings = useMemo(
    () => (liveAccent === snapshot.settings.accentColor ? snapshot.settings : { ...snapshot.settings, accentColor: liveAccent }),
    [snapshot.settings, liveAccent]
  );
  const liveRim = useRimCycle(snapshot.settings, media);

  const [interactionState, setInteractionState] = useState<'idle' | 'hover-peek' | 'expanded'>('idle');
  const [activeTab, setActiveTab] = useState<ExpandedTab>('overview');
  const [now, setNow] = useState(() => new Date());
  // Docked in the lower half of the screen: notch hugs the window bottom and expands upward
  const [dockBottom, setDockBottom] = useState(false);

  const hoverIntentTimer = useRef<number | null>(null);
  const collapseTimer = useRef<number | null>(null);
  const lastGeometryRef = useRef<string>('');

  // Press-and-drag to move the notch anywhere on screen
  const pressRef = useRef<{ x: number; y: number } | null>(null);
  const draggingRef = useRef(false);
  const suppressClickRef = useRef(false);
  const postDragCollapsePendingRef = useRef(false);
  const collapseGraceRef = useRef(getCollapseGraceMs(settings.motionSpeed));
  collapseGraceRef.current = getCollapseGraceMs(settings.motionSpeed);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (activeTab === 'clipboard' && !settings.widgets.clipboard) setActiveTab('overview');
    if (activeTab === 'tools' && !settings.widgets.tools) setActiveTab('overview');
    if (activeTab === 'launch' && settings.quickLaunch.length === 0) setActiveTab('overview');
  }, [activeTab, settings.widgets.clipboard, settings.widgets.tools, settings.quickLaunch.length]);

  useEffect(() => {
    if (forcedTab) {
      setActiveTab(forcedTab);
    }
  }, [forcedTab]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ action: string; value?: boolean }>).detail;
      if (detail.action === 'dock') {
        setDockBottom(Boolean(detail.value));
      } else if (detail.action === 'toggleExpand') {
        setInteractionState((prev) => (prev === 'expanded' ? 'idle' : 'expanded'));
      } else if (detail.action === 'collapse') {
        setInteractionState('idle');
      } else if (detail.action === 'dragEnd') {
        draggingRef.current = false;
        // mouseleave was swallowed during the drag; collapse unless the pointer moves over the notch again
        postDragCollapsePendingRef.current = true;
        if (collapseTimer.current !== null) window.clearTimeout(collapseTimer.current);
        collapseTimer.current = window.setTimeout(() => {
          collapseTimer.current = null;
          postDragCollapsePendingRef.current = false;
          setInteractionState('idle');
        }, collapseGraceRef.current);
      }
    };
    window.addEventListener('glassnotch:uicommand', handler);
    return () => window.removeEventListener('glassnotch:uicommand', handler);
  }, []);

  const clearTimers = useCallback(() => {
    if (hoverIntentTimer.current !== null) {
      window.clearTimeout(hoverIntentTimer.current);
      hoverIntentTimer.current = null;
    }
    if (collapseTimer.current !== null) {
      window.clearTimeout(collapseTimer.current);
      collapseTimer.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const resolvedThemeId = useMemo(
    () => resolveThemeId(settings.theme, telemetry.windowsTheme),
    [settings.theme, telemetry.windowsTheme]
  );

  const effectiveTheme = useMemo(
    () => resolveEffectiveTheme(settings.theme, telemetry.windowsTheme),
    [settings.theme, telemetry.windowsTheme]
  );

  const isAutoHidden = isPaused || (settings.autoHideFullscreen && telemetry.isFullscreenBlocked);

  const currentMode: IslandMode = useMemo(() => {
    if (isAutoHidden) return 'hidden';
    if (forcedMode) return forcedMode;
    if (interactionState === 'expanded') return 'expanded';
    if (activeAlert) return 'alert';
    return interactionState;
  }, [isAutoHidden, forcedMode, interactionState, activeAlert]);

  const showMedia = settings.widgets.media && media.hasMedia;

  const isChargingCard = activeAlert?.kind === 'charging';

  // Rotating scenes: each new charging card (each plug-in) moves on to the next scene
  const sceneStepRef = useRef({ alertId: '', step: 0 });
  if (isChargingCard && activeAlert.id !== sceneStepRef.current.alertId) {
    sceneStepRef.current = {
      alertId: activeAlert.id,
      step: sceneStepRef.current.alertId ? sceneStepRef.current.step + 1 : 0,
    };
  }
  const chargingSettings = useMemo(() => {
    if (!settings.charging.rotateScene) return settings;
    const start = Math.max(0, VALID_CHARGING_SCENES.indexOf(settings.charging.scene));
    const scene = VALID_CHARGING_SCENES[(start + sceneStepRef.current.step) % VALID_CHARGING_SCENES.length] ?? settings.charging.scene;
    return { ...settings, charging: { ...settings.charging, scene } };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-picks when a new card arrives
  }, [settings, activeAlert?.id]);
  const chargingCardHasDetails =
    settings.charging.details && ((telemetry.chargeRateW ?? 0) > 0 || (telemetry.batteryHealthPercent ?? -1) > 0);
  const alertLayout: AlertLayout = isChargingCard ? (chargingCardHasDetails ? 'card' : 'card-compact') : 'standard';

  const dimensions = useMemo(
    () =>
      getPillDimensions(
        settings.size,
        currentMode,
        showMedia,
        settings.equalizerPlacement,
        settings.islandShape,
        alertLayout,
        settings.glass
      ),
    [settings.size, currentMode, showMedia, settings.equalizerPlacement, settings.islandShape, alertLayout, settings.glass]
  );

  const expandedDimensions = useMemo(
    () =>
      getPillDimensions(settings.size, 'expanded', showMedia, settings.equalizerPlacement, settings.islandShape, 'standard', settings.glass),
    [settings.size, showMedia, settings.equalizerPlacement, settings.islandShape, settings.glass]
  );

  // Album-art colour for the glass wash (only while that media is showing)
  const artColor = useArtworkColor(media.artworkDataUrl, settings.mediaExtras.artGlow && showMedia);

  // Hourly chime: plays when the hour turns over (never on start-up)
  const [chimeKey, setChimeKey] = useState(0);
  const lastHourRef = useRef(now.getHours());
  useEffect(() => {
    const hour = now.getHours();
    if (hour !== lastHourRef.current) {
      lastHourRef.current = hour;
      if (settings.liveInfo.hourlyChime !== 'off') setChimeKey(Date.now());
    }
  }, [now, settings.liveInfo.hourlyChime]);

  // Swipe sideways (touchpad) or Shift+wheel over the island to skip tracks
  const swipeRef = useRef({ accum: 0, lockedUntil: 0 });
  const handleSwipe = (e: React.WheelEvent) => {
    if (!settings.mediaExtras.swipeToSkip || !media.hasMedia || currentMode === 'expanded') return false;
    const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
    if (horizontal === 0) return false;
    const s = swipeRef.current;
    if (Date.now() < s.lockedUntil) return true;
    s.accum += horizontal;
    if (Math.abs(s.accum) >= SWIPE_SKIP_DELTA) {
      onDispatchCommand({ type: s.accum > 0 ? 'media:next' : 'media:prev' });
      s.accum = 0;
      s.lockedUntil = Date.now() + SWIPE_SKIP_COOLDOWN_MS;
    }
    return true;
  };

  // The visualizer only plays around a collapsed island, and (by default) only while music is playing
  const visualizerActive =
    settings.visualizer.template !== 'off' &&
    (currentMode === 'idle' || currentMode === 'hover-peek') &&
    (!settings.visualizer.onlyWithMedia || (media.hasMedia && media.isPlaying));

  useEffect(() => {
    const payload: NotchGeometryPayload = {
      width: dimensions.width,
      height: dimensions.height,
      pillWidth: dimensions.pillWidth,
      pillHeight: dimensions.pillHeight,
      radius: dimensions.radius,
      canvasWidth: Math.max(expandedDimensions.width, dimensions.width),
      canvasHeight: Math.max(expandedDimensions.height, dimensions.height),
      docked: dimensions.docked,
      earRadius: dimensions.earRadius,
      externalWings: dimensions.externalWings,
      wingWidth: dimensions.wingWidth,
      wingHeight: dimensions.wingHeight,
      visualizerActive,
      visible: currentMode !== 'hidden',
      interactive: currentMode !== 'hidden',
    };
    const key = `${payload.width}:${payload.height}:${payload.pillWidth}:${payload.radius}:${payload.canvasWidth}:${payload.canvasHeight}:${String(payload.docked)}:${payload.earRadius}:${String(payload.externalWings)}:${payload.wingWidth}x${payload.wingHeight}:${String(payload.visualizerActive)}:${String(payload.visible)}`;
    if (key !== lastGeometryRef.current) {
      lastGeometryRef.current = key;
      onDispatchCommand({ type: 'window:geometry', geometry: payload });
    }
  }, [dimensions, expandedDimensions, currentMode, visualizerActive, onDispatchCommand]);

  const isInteractiveTarget = (target: EventTarget | null) =>
    target instanceof Element &&
    Boolean(target.closest('button, input, textarea, select, a, [role="slider"], [contenteditable="true"]'));

  // Press on a non-interactive part of the notch and move past a small threshold to drag it.
  // A press without movement stays a normal click (expand).
  const handlePointerDownCapture = (e: React.PointerEvent) => {
    pressRef.current = null;
    // A new press: any click swallowed from a previous drag no longer applies
    suppressClickRef.current = false;
    if (!isNativeHost || e.button !== 0 || isInteractiveTarget(e.target)) return;
    pressRef.current = { x: e.screenX, y: e.screenY };
    // A quick drag leaves the small pill before its first move arrives, so follow the press on the whole window
    const follow = (ev: PointerEvent) => {
      trackPress(ev);
      if (!pressRef.current) window.removeEventListener('pointermove', follow);
    };
    window.addEventListener('pointermove', follow);
  };

  const trackPress = (e: Pick<PointerEvent, 'buttons' | 'screenX' | 'screenY'>) => {
    const press = pressRef.current;
    if (!press || draggingRef.current) return;
    if ((e.buttons & 1) === 0) {
      pressRef.current = null;
      return;
    }
    if (Math.hypot(e.screenX - press.x, e.screenY - press.y) < DRAG_THRESHOLD_PX) return;

    pressRef.current = null;
    clearTimers();
    draggingRef.current = true;
    suppressClickRef.current = true;
    onDispatchCommand({ type: 'window:dragStart' });
  };

  const handlePointerUpCapture = () => {
    pressRef.current = null;
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    // Pointer is over the notch after a drag: cancel the post-drag collapse; normal leave handling resumes
    if (postDragCollapsePendingRef.current && collapseTimer.current !== null) {
      window.clearTimeout(collapseTimer.current);
      collapseTimer.current = null;
    }
    postDragCollapsePendingRef.current = false;
    trackPress(e);
  };

  const handleClickCapture = (e: React.MouseEvent) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      e.stopPropagation();
      e.preventDefault();
    }
  };

  const handleMouseEnter = () => {
    if (forcedMode || draggingRef.current) return;
    clearTimers();
    if (interactionState === 'expanded') return;
    setInteractionState('hover-peek');
    if (settings.expandMode === 'hover-and-click') {
      // The orb gives the wheel a moment to scroll its readouts before hover opens the panel
      const delay = settings.islandShape === 'orb' ? Math.max(settings.hoverDelayMs, ORB_HOVER_EXPAND_MS) : settings.hoverDelayMs;
      hoverIntentTimer.current = window.setTimeout(() => {
        setInteractionState('expanded');
      }, delay);
    }
  };

  // Scrolling the hovered orb flips its readouts; keep it an orb while that happens instead of auto-expanding
  const handleWheel = (e: React.WheelEvent) => {
    if (handleSwipe(e)) return;
    if (settings.islandShape !== 'orb' || interactionState !== 'hover-peek') return;
    if (hoverIntentTimer.current === null) return;
    window.clearTimeout(hoverIntentTimer.current);
    hoverIntentTimer.current = window.setTimeout(() => {
      setInteractionState('expanded');
    }, Math.max(settings.hoverDelayMs, ORB_WHEEL_HOLD_MS));
  };

  const handleMouseLeave = () => {
    if (forcedMode || draggingRef.current) return;
    clearTimers();
    if (interactionState === 'expanded') {
      collapseTimer.current = window.setTimeout(() => {
        setInteractionState('idle');
      }, getCollapseGraceMs(settings.motionSpeed));
    } else {
      collapseTimer.current = window.setTimeout(() => {
        setInteractionState('idle');
      }, 160);
    }
  };

  const handlePillClick = () => {
    if (forcedMode) return;
    clearTimers();
    if (interactionState !== 'expanded') {
      setInteractionState('expanded');
    }
  };

  const handleQuickPlayPause = (e: React.MouseEvent) => {
    e.stopPropagation();
    onDispatchCommand({ type: 'media:playPause' });
  };

  const motionDuration = getMotionDurationSec(settings.motionSpeed);

  return (
    <div
      className={`pointer-events-none flex w-full justify-center ${
        isNativeHost && dockBottom ? 'h-full items-end' : 'items-start'
      }`}
      style={{ paddingTop: isNativeHost || dimensions.docked ? 0 : settings.topOffsetPx }}
    >
      <AnimatePresence>
        {currentMode !== 'hidden' && (
          <motion.div
            initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: -6 }}
            transition={{ duration: motionDuration, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto flex items-center justify-center"
            style={{ gap: dimensions.externalWings ? dimensions.wingGap : 8 }}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            onPointerDownCapture={handlePointerDownCapture}
            onPointerUpCapture={handlePointerUpCapture}
            onClickCapture={handleClickCapture}
            onPointerMove={handlePointerMove}
            onWheel={handleWheel}
          >
            <AnimatePresence>
              {dimensions.externalWings && (
                <motion.div
                  key="wing-left"
                  initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, x: 10, scale: 0.85 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, x: 10, scale: 0.85 }}
                  transition={{ duration: motionDuration, ease: [0.22, 1, 0.36, 1] }}
                >
                  <ExternalEqualizerWing
                    side="left"
                    isPlaying={media.isPlaying}
                    accentColor={settings.accentColor}
                    reducedMotion={settings.reducedMotion}
                    motionSpeed={settings.motionSpeed}
                    isDarkSurface={effectiveTheme === 'dark'}
                    width={dimensions.wingWidth}
                    height={dimensions.wingHeight}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            <GlassSurface
              look={resolveDisplayLook(settings.displayTuning, telemetry)}
              resting={currentMode === 'idle'}
              width={dimensions.pillWidth}
              height={dimensions.pillHeight}
              radius={dimensions.radius}
              themeId={resolvedThemeId}
              blurIntensity={settings.blurIntensity}
              accentColor={settings.accentColor}
              motionSpeed={settings.motionSpeed}
              immersiveGlow={settings.immersiveGlow}
              reducedMotion={settings.reducedMotion}
              isNativeHost={isNativeHost}
              isAlert={currentMode === 'alert'}
              docked={dimensions.docked}
              earRadius={dimensions.earRadius}
              dockBottom={isNativeHost && dockBottom}
              rim={liveRim}
              rimMotion={settings.glass.rimMotion}
              rimWidth={settings.glass.rimWidth}
              glassOpacity={settings.glass.glassOpacity}
              tintColor={currentMode === 'expanded' || currentMode === 'alert' ? null : artColor}
              expandFeel={settings.glass.expandFeel}
              chime={settings.liveInfo.hourlyChime}
              chimeKey={chimeKey}
              nudgeKey={settings.glass.nudgeOnAlert && currentMode === 'alert' ? activeAlert?.id ?? null : null}
              onClick={handlePillClick}
              className={currentMode === 'expanded' ? 'cursor-default' : 'cursor-pointer'}
            >
              {/* mode="wait" guarantees Idle content exits cleanly before Expanded mounts (zero overlap) */}
              <AnimatePresence mode="wait" initial={false}>
                {currentMode === 'expanded' ? (
                  <motion.div
                    key="expanded"
                    initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: Math.min(0.22, motionDuration * 0.6), ease: [0.22, 1, 0.36, 1] }}
                    className="flex h-full w-full justify-center overflow-hidden"
                  >
                    <ExpandedIslandContent
                      theme={effectiveTheme}
                      settings={settings}
                      media={media}
                      telemetry={telemetry}
                      clipboardItems={clipboardItems}
                      activeTab={activeTab}
                      now={now}
                      targetWidth={expandedDimensions.pillWidth}
                      onSelectTab={setActiveTab}
                      onPlayPause={() => onDispatchCommand({ type: 'media:playPause' })}
                      onNext={() => onDispatchCommand({ type: 'media:next' })}
                      onSkipAd={() => onDispatchCommand({ type: 'media:skipAd' })}
                      onPrev={() => onDispatchCommand({ type: 'media:prev' })}
                      onSeek={(pos) => onDispatchCommand({ type: 'media:seek', positionSec: pos })}
                      onCopyTrack={() => onDispatchCommand({ type: 'media:copyTrack' })}
                      onVolumeChange={(p) => onDispatchCommand({ type: 'volume:set', percent: p })}
                      onToggleMute={() => onDispatchCommand({ type: 'volume:toggleMute' })}
                      onBrightnessChange={(p) => onDispatchCommand({ type: 'brightness:set', percent: p })}
                      onToggleWifi={() => onDispatchCommand({ type: 'system:toggleWifi' })}
                      onToggleBluetooth={() => onDispatchCommand({ type: 'system:toggleBluetooth' })}
                      onOpenSettings={() => onDispatchCommand({ type: 'settings:open' })}
                      onOpenWindowsSettingsPage={(page) =>
                        onDispatchCommand({ type: 'system:openSettingsPage', page })
                      }
                      onCopyClipboardItem={(item: ClipboardItem) =>
                        onDispatchCommand({ type: 'clipboard:copy', id: item.id, text: item.text })
                      }
                      onDeleteClipboardItem={(id) => onDispatchCommand({ type: 'clipboard:delete', id })}
                      onClipStyleChange={(clipStyle) =>
                        onDispatchCommand({ type: 'settings:save', settings: { ...snapshot.settings, clipStyle } })
                      }
                      onClearClipboard={() => onDispatchCommand({ type: 'clipboard:clear' })}
                      onSnipScreen={() => onDispatchCommand({ type: 'tools:snip' })}
                      onScratchpadChange={(text) => onDispatchCommand({ type: 'scratchpad:save', text })}
                      onLaunchApp={(app) => onDispatchCommand({ type: 'app:launch', app })}
                    />
                  </motion.div>
                ) : currentMode === 'alert' && activeAlert ? (
                  <motion.div
                    key={`alert-${activeAlert.id}`}
                    initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.12 }}
                    className="h-full w-full"
                  >
                    {isChargingCard ? (
                      <ChargingCard alert={activeAlert} settings={chargingSettings} telemetry={telemetry} now={now} />
                    ) : (
                      <LiveAlertContent
                        alert={activeAlert}
                        theme={effectiveTheme}
                        accentColor={settings.accentColor}
                        reducedMotion={settings.reducedMotion}
                        motionSpeed={settings.motionSpeed}
                      />
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="idle-or-peek"
                    initial={{ opacity: 0.5 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.08 }}
                    className="h-full w-full"
                  >
                    <IdlePillContent
                      theme={effectiveTheme}
                      settings={settings}
                      media={media}
                      telemetry={telemetry}
                      isHoverPeek={currentMode === 'hover-peek'}
                      shape={settings.islandShape}
                      now={now}
                      onQuickPlayPause={handleQuickPlayPause}
                      onQuickPrev={(e) => {
                        e.stopPropagation();
                        onDispatchCommand({ type: 'media:prev' });
                      }}
                      onQuickNext={(e) => {
                        e.stopPropagation();
                        onDispatchCommand({ type: 'media:next' });
                      }}
                      onSkipAd={(e) => {
                        e.stopPropagation();
                        onDispatchCommand({ type: 'media:skipAd' });
                      }}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </GlassSurface>

            <AnimatePresence>
              {dimensions.externalWings && (
                <motion.div
                  key="wing-right"
                  initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, x: -10, scale: 0.85 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, x: -10, scale: 0.85 }}
                  transition={{ duration: motionDuration, ease: [0.22, 1, 0.36, 1] }}
                >
                  <ExternalEqualizerWing
                    side="right"
                    isPlaying={media.isPlaying}
                    accentColor={settings.accentColor}
                    reducedMotion={settings.reducedMotion}
                    motionSpeed={settings.motionSpeed}
                    isDarkSurface={effectiveTheme === 'dark'}
                    width={dimensions.wingWidth}
                    height={dimensions.wingHeight}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
