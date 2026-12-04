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
  resolveEffectiveTheme,
  resolveThemeId,
} from '../utils/formatters';
import { ExternalEqualizerWing } from './AudioEqualizer';
import { GlassSurface } from './GlassSurface';
import { IdlePillContent } from './IdlePillContent';
import { LiveAlertContent } from './LiveAlertContent';
import { ExpandedIslandContent } from './ExpandedIslandContent';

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
  const { settings, media, telemetry, clipboardItems, isPaused } = snapshot;

  const [interactionState, setInteractionState] = useState<'idle' | 'hover-peek' | 'expanded'>('idle');
  const [activeTab, setActiveTab] = useState<ExpandedTab>('overview');
  const [now, setNow] = useState(() => new Date());

  const hoverIntentTimer = useRef<number | null>(null);
  const collapseTimer = useRef<number | null>(null);
  const lastGeometryRef = useRef<string>('');

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (activeTab === 'clipboard' && !settings.widgets.clipboard) setActiveTab('overview');
    if (activeTab === 'tools' && !settings.widgets.tools) setActiveTab('overview');
  }, [activeTab, settings.widgets.clipboard, settings.widgets.tools]);

  useEffect(() => {
    if (forcedTab) {
      setActiveTab(forcedTab);
    }
  }, [forcedTab]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ action: string }>).detail;
      if (detail.action === 'toggleExpand') {
        setInteractionState((prev) => (prev === 'expanded' ? 'idle' : 'expanded'));
      } else if (detail.action === 'collapse') {
        setInteractionState('idle');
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

  const dimensions = useMemo(
    () =>
      getPillDimensions(
        settings.size,
        currentMode,
        showMedia,
        settings.equalizerPlacement
      ),
    [settings.size, currentMode, showMedia, settings.equalizerPlacement]
  );

  const expandedDimensions = useMemo(
    () => getPillDimensions(settings.size, 'expanded', showMedia, settings.equalizerPlacement),
    [settings.size, showMedia, settings.equalizerPlacement]
  );

  useEffect(() => {
    const payload: NotchGeometryPayload = {
      width: dimensions.width,
      height: dimensions.height,
      pillWidth: dimensions.pillWidth,
      pillHeight: dimensions.pillHeight,
      radius: dimensions.radius,
      externalWings: dimensions.externalWings,
      visible: currentMode !== 'hidden',
      interactive: currentMode !== 'hidden',
    };
    const key = `${payload.width}:${payload.height}:${payload.pillWidth}:${payload.radius}:${String(payload.externalWings)}:${String(payload.visible)}`;
    if (key !== lastGeometryRef.current) {
      lastGeometryRef.current = key;
      onDispatchCommand({ type: 'window:geometry', geometry: payload });
    }
  }, [dimensions, currentMode, onDispatchCommand]);

  const handleMouseEnter = () => {
    if (forcedMode) return;
    clearTimers();
    if (interactionState === 'expanded') return;
    setInteractionState('hover-peek');
    if (settings.expandMode === 'hover-and-click') {
      hoverIntentTimer.current = window.setTimeout(() => {
        setInteractionState('expanded');
      }, settings.hoverDelayMs);
    }
  };

  const handleMouseLeave = () => {
    if (forcedMode) return;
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
      className="pointer-events-none flex w-full justify-center"
      style={{ paddingTop: isNativeHost ? 0 : settings.topOffsetPx }}
    >
      <AnimatePresence>
        {currentMode !== 'hidden' && (
          <motion.div
            initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: -6 }}
            transition={{ duration: motionDuration, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto flex items-center justify-center gap-2"
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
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
                  />
                </motion.div>
              )}
            </AnimatePresence>

            <GlassSurface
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
                      onPrev={() => onDispatchCommand({ type: 'media:prev' })}
                      onSeek={(pos) => onDispatchCommand({ type: 'media:seek', positionSec: pos })}
                      onCopyTrack={() => onDispatchCommand({ type: 'media:copyTrack' })}
                      onVolumeChange={(p) => onDispatchCommand({ type: 'volume:set', percent: p })}
                      onToggleMute={() => onDispatchCommand({ type: 'volume:toggleMute' })}
                      onBrightnessChange={(p) => onDispatchCommand({ type: 'brightness:set', percent: p })}
                      onToggleWifi={() => onDispatchCommand({ type: 'system:toggleWifi' })}
                      onToggleBluetooth={() => onDispatchCommand({ type: 'system:toggleBluetooth' })}
                      onToggleWindowsTheme={() => onDispatchCommand({ type: 'system:toggleWindowsTheme' })}
                      onOpenSettings={() => onDispatchCommand({ type: 'settings:open' })}
                      onOpenWindowsSettingsPage={(page) =>
                        onDispatchCommand({ type: 'system:openSettingsPage', page })
                      }
                      onCopyClipboardItem={(item: ClipboardItem) =>
                        onDispatchCommand({ type: 'clipboard:copy', id: item.id, text: item.text })
                      }
                      onDeleteClipboardItem={(id) => onDispatchCommand({ type: 'clipboard:delete', id })}
                      onClearClipboard={() => onDispatchCommand({ type: 'clipboard:clear' })}
                      onSnipScreen={() => onDispatchCommand({ type: 'tools:snip' })}
                      onScratchpadChange={(text) => onDispatchCommand({ type: 'scratchpad:save', text })}
                      onToggleFocusGuard={() =>
                        onDispatchCommand({
                          type: 'settings:save',
                          settings: {
                            ...settings,
                            expandMode: settings.expandMode === 'click-only' ? 'hover-and-click' : 'click-only',
                          },
                        })
                      }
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
                    <LiveAlertContent
                      alert={activeAlert}
                      theme={effectiveTheme}
                      accentColor={settings.accentColor}
                      reducedMotion={settings.reducedMotion}
                      motionSpeed={settings.motionSpeed}
                    />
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
                      now={now}
                      onQuickPlayPause={handleQuickPlayPause}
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
