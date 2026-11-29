import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  AppSnapshot,
  ExpandedTab,
  HostCommand,
  IslandMode,
  LiveAlert,
  NotchGeometryPayload,
} from '../types/ipc';
import { getPillDimensions, resolveEffectiveTheme } from '../utils/formatters';
import { useTimer } from '../state/useTimer';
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
  onPreviewDropFiles?: (files: FileList) => void;
}

export function NotchOrchestrator({
  snapshot,
  isNativeHost,
  forcedMode = null,
  forcedTab = null,
  activeAlert,
  onDispatchCommand,
  onPreviewDropFiles,
}: NotchOrchestratorProps) {
  const { settings, media, telemetry, trayItems, isPaused } = snapshot;

  const [interactionState, setInteractionState] = useState<'idle' | 'hover-peek' | 'expanded'>('idle');
  const [activeTab, setActiveTab] = useState<ExpandedTab>('overview');
  const [isDragTarget, setIsDragTarget] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const hoverIntentTimer = useRef<number | null>(null);
  const collapseTimer = useRef<number | null>(null);
  const lastGeometryRef = useRef<string>('');

  const timer = useTimer();

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Ensure activeTab remains valid if a widget is disabled in Settings
  useEffect(() => {
    if (activeTab === 'tray' && !settings.widgets.quickTray) setActiveTab('overview');
    if (activeTab === 'utilities' && !settings.widgets.utilities) setActiveTab('overview');
  }, [activeTab, settings.widgets.quickTray, settings.widgets.utilities]);

  // Apply external forced tab in preview or from native drag/hotkey
  useEffect(() => {
    if (forcedTab) {
      setActiveTab(forcedTab);
    }
  }, [forcedTab]);

  // Listen for imperative UI commands exposed via custom DOM event from App.tsx
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ action: string }>).detail;
      if (detail.action === 'toggleExpand') {
        setInteractionState((prev) => (prev === 'expanded' ? 'idle' : 'expanded'));
      } else if (detail.action === 'collapse') {
        setInteractionState('idle');
      } else if (detail.action === 'expandTray') {
        setActiveTab('tray');
        setInteractionState('expanded');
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

  const dimensions = useMemo(
    () =>
      getPillDimensions(
        settings.size,
        currentMode,
        settings.widgets.media && media.hasMedia,
        timer.isActiveBadgeVisible,
        settings.widgets.quickTray && trayItems.length > 0
      ),
    [
      settings.size,
      currentMode,
      settings.widgets.media,
      media.hasMedia,
      timer.isActiveBadgeVisible,
      settings.widgets.quickTray,
      trayItems.length,
    ]
  );

  // Inform native C# host whenever pill dimensions or visibility change so SetWindowRgn matches cleanly
  useEffect(() => {
    const payload: NotchGeometryPayload = {
      width: dimensions.width,
      height: dimensions.height,
      radius: dimensions.radius,
      visible: currentMode !== 'hidden',
      interactive: currentMode !== 'hidden',
    };
    const key = `${payload.width}:${payload.height}:${payload.radius}:${String(payload.visible)}`;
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
      }, 280);
    } else {
      setInteractionState('idle');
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

  return (
    <div
      className="pointer-events-none flex w-full justify-center"
      style={{ paddingTop: isNativeHost ? 0 : settings.topOffsetPx }}
      onDragOver={(e) => {
        if (!settings.widgets.quickTray) return;
        e.preventDefault();
        setIsDragTarget(true);
        if (interactionState !== 'expanded') {
          setActiveTab('tray');
          setInteractionState('expanded');
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) {
          setIsDragTarget(false);
        }
      }}
      onDrop={(e) => {
        if (!settings.widgets.quickTray) return;
        e.preventDefault();
        setIsDragTarget(false);
        if (e.dataTransfer.files.length > 0 && onPreviewDropFiles) {
          onPreviewDropFiles(e.dataTransfer.files);
        }
      }}
    >
      <AnimatePresence>
        {currentMode !== 'hidden' && (
          <motion.div
            initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: -8 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto"
          >
            <GlassSurface
              width={dimensions.width}
              height={dimensions.height}
              radius={dimensions.radius}
              theme={effectiveTheme}
              blurIntensity={settings.blurIntensity}
              accentColor={settings.accentColor}
              reducedMotion={settings.reducedMotion}
              isNativeHost={isNativeHost}
              isDragTarget={isDragTarget}
              isAlert={currentMode === 'alert'}
              onMouseEnter={handleMouseEnter}
              onMouseLeave={handleMouseLeave}
              onClick={handlePillClick}
              className={currentMode === 'expanded' ? 'cursor-default' : 'cursor-pointer'}
            >
              <AnimatePresence mode="popLayout" initial={false}>
                {currentMode === 'expanded' ? (
                  <motion.div
                    key="expanded"
                    initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full w-full"
                  >
                    <ExpandedIslandContent
                      theme={effectiveTheme}
                      settings={settings}
                      media={media}
                      telemetry={telemetry}
                      trayItems={trayItems}
                      activeTab={activeTab}
                      now={now}
                      isDragTarget={isDragTarget}
                      timerState={timer.state}
                      onSelectTab={setActiveTab}
                      onPlayPause={() => onDispatchCommand({ type: 'media:playPause' })}
                      onNext={() => onDispatchCommand({ type: 'media:next' })}
                      onPrev={() => onDispatchCommand({ type: 'media:prev' })}
                      onSeek={(pos) => onDispatchCommand({ type: 'media:seek', positionSec: pos })}
                      onVolumeChange={(p) => onDispatchCommand({ type: 'volume:set', percent: p })}
                      onToggleMute={() => onDispatchCommand({ type: 'volume:toggleMute' })}
                      onBrightnessChange={(p) => onDispatchCommand({ type: 'brightness:set', percent: p })}
                      onOpenSettings={() => onDispatchCommand({ type: 'settings:open' })}
                      onRemoveTrayItem={(id) => onDispatchCommand({ type: 'tray:removeItem', id })}
                      onClearTray={() => onDispatchCommand({ type: 'tray:clear' })}
                      onOpenTrayItem={(path) => onDispatchCommand({ type: 'tray:openItem', path })}
                      onStartTrayDrag={(paths) => onDispatchCommand({ type: 'tray:startDrag', paths })}
                      onPreviewDropFiles={(files) => onPreviewDropFiles?.(files)}
                      onTimerModeChange={timer.setMode}
                      onTimerPreset={timer.setPresetMinutes}
                      onTimerToggle={timer.toggleRunning}
                      onTimerReset={timer.reset}
                    />
                  </motion.div>
                ) : currentMode === 'alert' && activeAlert ? (
                  <motion.div
                    key={`alert-${activeAlert.id}`}
                    initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                    transition={{ duration: 0.14 }}
                    className="h-full w-full"
                  >
                    <LiveAlertContent
                      alert={activeAlert}
                      theme={effectiveTheme}
                      accentColor={settings.accentColor}
                      reducedMotion={settings.reducedMotion}
                    />
                  </motion.div>
                ) : (
                  <motion.div
                    key="idle-or-peek"
                    initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0.4 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.12 }}
                    className="h-full w-full"
                  >
                    <IdlePillContent
                      theme={effectiveTheme}
                      settings={settings}
                      media={media}
                      telemetry={telemetry}
                      trayCount={trayItems.length}
                      isHoverPeek={currentMode === 'hover-peek'}
                      now={now}
                      timerSeconds={timer.activeSeconds}
                      showTimerBadge={timer.isActiveBadgeVisible}
                      onQuickPlayPause={handleQuickPlayPause}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </GlassSurface>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
