import React, { useCallback, useEffect, useRef, useState } from 'react';
import Game from './components/Game';
import {
  ChevronIcon,
  FullscreenEnterIcon,
  FullscreenExitIcon,
  GamepadIcon,
  PauseIcon,
  PlayIcon,
  RadiationSymbol,
  ResetIcon,
  SoundOffIcon,
  SoundOnIcon,
} from './components/Icons';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { TouchControls } from './components/TouchControls';
import {
  CRITICALITY_TARGET,
  RADIATION_ORDER,
  RADIATION_SPECS,
  STORAGE_HIGHEST_LEVEL_KEY,
  STORAGE_WINS_KEY,
  createEmptyCounts,
  getRamTargetForLevel,
} from './constants';
import { useFullscreen, useTouchDevice, useWakeLock } from './hooks/useAndroidFeatures';
import type { GameStatus, HudSnapshot, MobileInputState, RunSummary } from './types';

function formatTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem.toFixed(1).padStart(4, '0')}`;
}

export default function App() {
  const isTouchDevice = useTouchDevice();
  const { isSupported: fullscreenSupported, isFullscreen, toggleFullscreen } = useFullscreen();

  const [status, setStatus] = useState<GameStatus>('menu');
  const [isPaused, setIsPaused] = useState(false);
  const [level, setLevel] = useState<number>(1);
  const [runNonce, setRunNonce] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [dockOpen, setDockOpen] = useState(() => !isTouchDevice);
  const [touchControlsOverride, setTouchControlsOverride] = useState<boolean | null>(null);
  const [inspectingScene, setInspectingScene] = useState(false);
  const [flashActive, setFlashActive] = useState(false);
  const [nextLevelCountdown, setNextLevelCountdown] = useState<number>(3);

  const showTouchControls = touchControlsOverride ?? isTouchDevice;

  // Keep Android screen awake while actively playing (releases cleanly when paused or on menus)
  useWakeLock(status === 'playing' && !isPaused);

  // Default hazard dock collapsed on touch devices for an unobstructed mobile viewport
  useEffect(() => {
    if (isTouchDevice) {
      setDockOpen(false);
    }
  }, [isTouchDevice]);

  const [hud, setHud] = useState<HudSnapshot>({
    level: 1,
    ramCollected: 0,
    ramTarget: getRamTargetForLevel(1),
    dose: 0,
    maxDose: CRITICALITY_TARGET,
    decayStage: 'Nominal',
    counts: createEmptyCounts(),
    cpm: 60,
    kEff: 0.65,
    elapsedSeconds: 0,
    damageFlashId: 0,
    lastEvent: null,
  });

  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [highestLevel, setHighestLevel] = useState<number>(0);
  const [completedLevels, setCompletedLevels] = useState<number>(0);

  const lastFlashIdRef = useRef<number>(0);
  const backGuardActiveRef = useRef(false);
  const mobileInputRef = useRef<MobileInputState>({
    moveX: 0,
    moveZ: 0,
    jump: false,
    turnDelta: 0,
    recenterCamera: false,
  });

  const refreshRecords = useCallback(() => {
    try {
      const rawHighest = window.localStorage.getItem(STORAGE_HIGHEST_LEVEL_KEY);
      setHighestLevel(rawHighest ? Number(rawHighest) : 0);
      const rawWins = window.localStorage.getItem(STORAGE_WINS_KEY);
      setCompletedLevels(rawWins ? Number(rawWins) : 0);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    refreshRecords();
  }, [refreshRecords]);

  // Brief edge flash when hit by a radiation particle
  useEffect(() => {
    if (hud.damageFlashId > lastFlashIdRef.current) {
      lastFlashIdRef.current = hud.damageFlashId;
      setFlashActive(true);
      const t = window.setTimeout(() => setFlashActive(false), 240);
      return () => window.clearTimeout(t);
    }
  }, [hud.damageFlashId]);

  // Auto-pause when Android app is backgrounded, receives a call, or loses visibility
  useEffect(() => {
    const pauseIfPlaying = () => {
      if (status === 'playing') {
        setIsPaused(true);
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        pauseIfPlaying();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', pauseIfPlaying);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', pauseIfPlaying);
    };
  }, [status]);

  // Intercept Android hardware / gesture Back button during gameplay to pause instead of exiting
  useEffect(() => {
    if (status === 'playing' && !backGuardActiveRef.current) {
      try {
        window.history.pushState({ radconPlaying: true }, '');
        backGuardActiveRef.current = true;
      } catch {
        // Ignore history restrictions inside sandboxed frames
      }
    } else if (status !== 'playing') {
      backGuardActiveRef.current = false;
    }
  }, [status]);

  useEffect(() => {
    const onPopState = () => {
      if (status === 'playing') {
        setIsPaused(true);
        try {
          window.history.pushState({ radconPlaying: true }, '');
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [status]);

  // Keyboard shortcuts (H = Hazard Guide, Escape / P = Pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (status !== 'playing') return;
      if (e.code === 'KeyH') {
        setDockOpen((prev) => !prev);
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        setIsPaused((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status]);

  const startLevel = useCallback((targetLevel: number) => {
    const safeLevel = Math.max(1, targetLevel);
    setLevel(safeLevel);
    setSummary(null);
    setInspectingScene(false);
    setIsPaused(false);
    setRunNonce((n) => n + 1);
    setStatus('playing');
  }, []);

  const handleRunEnd = useCallback(
    (runSummary: RunSummary) => {
      setSummary(runSummary);
      setInspectingScene(false);
      setIsPaused(false);
      setStatus(runSummary.outcome);
      if (runSummary.outcome === 'win') {
        setNextLevelCountdown(3);
      }
      refreshRecords();
    },
    [refreshRecords]
  );

  // Automatically take the player to the next level after completing a level (unless inspecting scene)
  useEffect(() => {
    if (status !== 'win' || !summary || inspectingScene) return;

    const interval = window.setInterval(() => {
      setNextLevelCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          startLevel(summary.level + 1);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [status, summary, inspectingScene, startLevel]);

  const dosePct = Math.min(100, (hud.dose / hud.maxDose) * 100);
  const ramPct = Math.min(100, (hud.ramCollected / Math.max(1, hud.ramTarget)) * 100);

  const decayTextColor =
    hud.decayStage === 'Fatal Criticality' || hud.decayStage === 'Severe Decay'
      ? 'text-rose-400'
      : hud.decayStage === 'Degraded'
        ? 'text-amber-400'
        : hud.decayStage === 'Contaminated'
          ? 'text-lime-300'
          : 'text-emerald-400';

  const levelOneTarget = getRamTargetForLevel(1);

  return (
    <main className="relative w-screen h-[100dvh] overflow-hidden bg-[#0B1018] text-slate-100 select-none">
      {/* Live 3D Three.js Containment Hall Viewport */}
      <div className="absolute inset-0">
        <Game
          status={status}
          isPaused={isPaused}
          level={level}
          runNonce={runNonce}
          isMuted={isMuted}
          mobileInputRef={mobileInputRef}
          onHudUpdate={setHud}
          onRunEnd={handleRunEnd}
        />
      </div>

      {/* Subtle edge radiation hit vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-200"
        style={{
          opacity: flashActive ? 0.65 : hud.dose >= 75 && status === 'playing' && !isPaused ? 0.25 : 0,
          boxShadow: 'inset 0 0 90px 26px rgba(220, 38, 38, 0.72)',
        }}
      />

      <OfflineIndicator />

      {/* Top HUD Row with Android cutout/safe-area inset protection */}
      <header className="pointer-events-none absolute top-0 inset-x-0 z-20 flex items-start justify-between gap-2.5 sm:gap-4 safe-top safe-x p-3 sm:p-5">
        <div className="pointer-events-auto flex flex-col gap-2 rounded-xl border border-slate-700/80 bg-[#0B1018]/92 px-3 py-2.5 sm:px-4 sm:py-3 shadow-lg min-w-0 w-full max-w-[238px] sm:max-w-[330px]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <RadiationSymbol className="w-6 h-6 sm:w-7 sm:h-7 shrink-0" />
              <span className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-50 truncate">
                Rad-Con Scroller
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-mono-num text-[11px] sm:text-xs text-slate-300 shrink-0">
              {status !== 'menu' ? (
                <>
                  <span className="font-bold text-[#FFE100]">L{hud.level}</span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-slate-400">{formatTime(hud.elapsedSeconds)}</span>
                </>
              ) : (
                <span className="text-slate-400">RAM</span>
              )}
            </div>
          </div>

          {status !== 'menu' && (
            <div className="space-y-2">
              {/* Primary Goal: RAM Bags Collected */}
              <div className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-300 truncate">
                    RAM Bags
                  </span>
                  <div className="font-mono-num text-sm sm:text-base font-bold text-[#FDE047] shrink-0">
                    {hud.ramCollected}{' '}
                    <span className="text-[11px] sm:text-xs font-normal text-slate-400">
                      / {hud.ramTarget}
                    </span>
                  </div>
                </div>
                <div className="h-1.5 sm:h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-[#FDE047] transition-transform duration-200 origin-left"
                    style={{ transform: `scaleX(${Math.max(0.02, ramPct / 100)})` }}
                  />
                </div>
              </div>

              {/* Lethal Dose / Criticality Gauge */}
              <div className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-300 truncate">
                    Dose · <span className={decayTextColor}>{hud.decayStage}</span>
                  </span>
                  <div className="font-mono-num text-xs sm:text-sm font-bold text-slate-100 shrink-0">
                    <span
                      className={
                        dosePct >= 75
                          ? 'text-rose-400'
                          : dosePct >= 45
                            ? 'text-amber-300'
                            : 'text-slate-100'
                      }
                    >
                      {hud.dose}
                    </span>
                    <span className="text-[11px] sm:text-xs font-normal text-slate-400">
                      {' '}
                      / {hud.maxDose}
                    </span>
                  </div>
                </div>
                <div className="h-1.5 sm:h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-transform duration-200 origin-left ${
                      dosePct >= 75
                        ? 'bg-rose-500'
                        : dosePct >= 45
                          ? 'bg-amber-400'
                          : 'bg-lime-400'
                    }`}
                    style={{ transform: `scaleX(${Math.max(0.015, dosePct / 100)})` }}
                  />
                </div>
              </div>

              {/* Geiger Meter CPM & Latest Event */}
              <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] sm:text-xs">
                <span className="font-mono-num text-slate-400 shrink-0">
                  <strong className={hud.cpm > 450 ? 'text-amber-300' : 'text-slate-200'}>
                    {hud.cpm} CPM
                  </strong>
                </span>
                {hud.lastEvent && status === 'playing' && (
                  <span
                    className="font-mono-num font-semibold truncate text-right"
                    style={{ color: hud.lastEvent.hexColor }}
                  >
                    {hud.lastEvent.label}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Top-Right Utility Actions (44px touch targets on Android) */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          {(status === 'menu' || !isTouchDevice) && <PWAInstallButton compact />}

          {fullscreenSupported && (
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0B1018]/90 text-slate-200 hover:bg-slate-800 active:scale-95 transition-colors cursor-pointer"
            >
              {isFullscreen ? (
                <FullscreenExitIcon className="w-4 h-4" />
              ) : (
                <FullscreenEnterIcon className="w-4 h-4" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsMuted((m) => !m)}
            aria-label={isMuted ? 'Unmute Geiger counter audio' : 'Mute Geiger counter audio'}
            title={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0B1018]/90 text-slate-200 hover:bg-slate-800 active:scale-95 transition-colors cursor-pointer"
          >
            {isMuted ? <SoundOffIcon className="w-4 h-4" /> : <SoundOnIcon className="w-4 h-4" />}
          </button>

          {status === 'playing' && (
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              aria-label={isPaused ? 'Resume game' : 'Pause game'}
              title={isPaused ? 'Resume (Esc)' : 'Pause (Esc)'}
              className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0B1018]/90 text-slate-200 hover:bg-slate-800 active:scale-95 transition-colors cursor-pointer"
            >
              {isPaused ? <PlayIcon className="w-4 h-4 text-[#FFE100]" /> : <PauseIcon className="w-4 h-4" />}
            </button>
          )}

          {status !== 'menu' && !isTouchDevice && (
            <button
              type="button"
              onClick={() => startLevel(1)}
              aria-label="Restart from Level 1"
              title="Restart from Level 1"
              className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0B1018]/90 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <ResetIcon className="w-3.5 h-3.5" />
              <span>Level 1</span>
            </button>
          )}
        </div>
      </header>

      {/* Start Menu Overlay (Scrollable for short Android landscape screens) */}
      {status === 'menu' && (
        <section className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center safe-x safe-bottom p-3 sm:p-6">
          <div className="pointer-events-auto w-full max-w-2xl max-h-[76dvh] overflow-y-auto rounded-2xl border border-slate-700/85 bg-[#0B1018]/94 p-4 sm:p-6 shadow-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 pb-3.5 sm:pb-4 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <RadiationSymbol className="w-10 h-10 sm:w-12 sm:h-12 shrink-0" />
                <div>
                  <h1 className="font-display text-xl sm:text-3xl font-bold text-slate-50 leading-tight text-balance">
                    Rad-Con Scroller 3D
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                    Collect all {levelOneTarget} yellow red-taped RAM bags in Level 1 and advance through escalating levels without reaching 100 criticality.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => startLevel(1)}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-[#FFE100] text-[#0B1018] font-display text-base font-bold hover:bg-yellow-300 active:scale-[0.98] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start Level 1
              </button>
            </div>

            <div className="pt-3.5 sm:pt-4">
              <div className="text-xs font-semibold text-slate-400 mb-2">
                Avoid Floating Radiation Hazards (100 pts = Fatal Criticality)
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 sm:gap-3">
                {RADIATION_ORDER.map((kind) => {
                  const spec = RADIATION_SPECS[kind];
                  return (
                    <div key={kind} className="flex flex-col">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: spec.hexColor }}
                          aria-hidden="true"
                        />
                        <span className="text-xs font-semibold text-slate-100 whitespace-nowrap">
                          {spec.shortLabel}
                        </span>
                      </div>
                      <span
                        className="font-mono-num text-xs sm:text-sm font-bold mt-0.5"
                        style={{ color: spec.hexColor }}
                      >
                        +{spec.points} {spec.points === 1 ? 'pt' : 'pts'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-3.5 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>
                {isTouchDevice
                  ? 'Left Stick Move · Drag Screen Rotate · Pinch Zoom · Jump Button'
                  : 'WASD / Arrows Run · Space Jump · Drag / Q-E Rotate · Scroll Zoom'}
              </span>
              {highestLevel > 0 && (
                <span className="font-mono-num text-slate-300">
                  Best Level: {highestLevel} · {completedLevels}{' '}
                  {completedLevels === 1 ? 'clear' : 'clears'}
                </span>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Android & Touch Multi-Touch Controls (Portrait + Landscape phones & tablets) */}
      <TouchControls
        visible={status === 'playing' && !isPaused && showTouchControls}
        inputRef={mobileInputRef}
      />

      {/* Collapsible Bottom Hazard Legend Dock during active gameplay */}
      {status === 'playing' && !isPaused && (
        <div
          className={`pointer-events-none fixed bottom-0 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center safe-bottom pb-3 sm:pb-4 ${
            showTouchControls ? 'w-[min(480px,54vw)]' : 'w-[min(940px,94vw)]'
          }`}
        >
          <button
            type="button"
            onClick={() => setDockOpen((o) => !o)}
            className="pointer-events-auto mb-1.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0B1018]/90 px-3 py-1 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <ChevronIcon up={!dockOpen} className="w-3.5 h-3.5" />
            <span>
              {dockOpen
                ? isTouchDevice
                  ? 'Hide Hazards'
                  : 'Hide Hazard Guide (H)'
                : isTouchDevice
                  ? 'Hazards'
                  : 'Show Hazard Guide (H)'}
            </span>
          </button>

          {dockOpen && (
            <div className="pointer-events-auto w-full rounded-xl border border-slate-700/80 bg-[#0B1018]/92 px-3.5 py-2.5 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs pr-2 border-r border-slate-700">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#FDE047] border border-red-600 shrink-0" />
                    <span className="text-[#FDE047] font-semibold whitespace-nowrap">
                      L{hud.level} RAM
                    </span>
                    <span className="font-mono-num font-bold text-white">
                      {hud.ramCollected}/{hud.ramTarget}
                    </span>
                  </div>

                  {RADIATION_ORDER.map((kind) => {
                    const spec = RADIATION_SPECS[kind];
                    const hits = hud.counts[kind];
                    return (
                      <div key={kind} className="flex items-center gap-1.5 text-xs">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: spec.hexColor }}
                          aria-hidden="true"
                        />
                        <span className="text-slate-300 font-medium whitespace-nowrap">
                          {spec.shortLabel}
                        </span>
                        <span className="font-mono-num text-slate-500">+{spec.points}</span>
                        <span className="font-mono-num font-bold text-slate-200">×{hits}</span>
                      </div>
                    );
                  })}
                </div>

                {!showTouchControls && (
                  <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400 whitespace-nowrap">
                    <span>WASD / Arrows</span>
                    <span aria-hidden="true">·</span>
                    <span>Space Jump</span>
                    <span aria-hidden="true">·</span>
                    <span>Esc Pause</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pause Modal Overlay (Triggered via Pause button, Android Back button, or app backgrounding) */}
      {status === 'playing' && isPaused && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4 safe-x safe-top safe-bottom"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-heading"
        >
          <div className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-700/90 bg-[#0B1018]/96 p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center gap-3 mb-4">
              <RadiationSymbol className="w-10 h-10 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-[#FFE100]">
                  Level {hud.level} · {hud.ramCollected}/{hud.ramTarget} RAM Secured
                </p>
                <h2 id="pause-heading" className="font-display text-2xl font-bold text-slate-50">
                  Mission Paused
                </h2>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setIsPaused(false)}
                className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#FFE100] text-[#0B1018] font-display text-base font-bold hover:bg-yellow-300 active:scale-[0.98] transition-colors cursor-pointer"
              >
                <PlayIcon className="w-4 h-4" />
                <span>Resume Level {hud.level}</span>
              </button>

              <button
                type="button"
                onClick={() => startLevel(hud.level)}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ResetIcon className="w-4 h-4" />
                <span>Restart Level {hud.level}</span>
              </button>

              <button
                type="button"
                onClick={() => setTouchControlsOverride((prev) => !(prev ?? isTouchDevice))}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 text-slate-200 text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <GamepadIcon className="w-4 h-4" />
                <span>Touch Controls: {showTouchControls ? 'On' : 'Off'}</span>
              </button>

              {hud.level > 1 && (
                <button
                  type="button"
                  onClick={() => startLevel(1)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-slate-950 text-slate-300 text-sm font-semibold hover:bg-slate-900 transition-colors cursor-pointer"
                >
                  Restart from Level 1
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setIsPaused(false);
                  setStatus('menu');
                }}
                className="w-full min-h-[44px] rounded-xl border border-slate-800 bg-transparent text-slate-400 text-sm font-medium hover:text-slate-200 hover:bg-slate-900/60 transition-colors cursor-pointer"
              >
                Return to Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SPECIAL ZERO-RAM FAILURE: Flying Vertical White Badge ("White Badge: No Access" + "You got time out the gate!") */}
      {status === 'death' && summary && summary.zeroRamFailure && (
        <div
          className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-black/72 p-4 safe-x safe-top safe-bottom overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="white-badge-heading"
        >
          <div className="animate-white-badge-fly flex flex-col items-center my-auto">
            {/* Vertical White Security Badge Rectangle */}
            <div className="relative flex w-[265px] sm:w-[300px] min-h-[370px] sm:min-h-[470px] max-h-[84dvh] overflow-y-auto flex-col items-center justify-between rounded-2xl border-2 border-slate-300 bg-white px-5 py-5 sm:px-6 sm:py-7 text-slate-950 shadow-[0_28px_70px_rgba(0,0,0,0.75)]">
              {/* Top Lanyard Slot Cutout */}
              <div className="flex flex-col items-center w-full">
                <div
                  className="h-3.5 w-16 rounded-full border border-slate-300 bg-slate-900 shadow-inner mb-4 sm:mb-6"
                  aria-hidden="true"
                />
                <div className="w-full border-y-2 border-slate-900 py-1.5 sm:py-2 text-center">
                  <span className="font-display text-xs font-bold tracking-[0.2em] text-slate-700">
                    SITE ACCESS CREDENTIAL
                  </span>
                </div>
              </div>

              {/* Center Badge Message */}
              <div className="flex flex-col items-center text-center my-4 sm:my-6 space-y-3.5 sm:space-y-5">
                <div className="w-full rounded-md bg-red-600 px-3 py-1.5 sm:py-2 text-center">
                  <span className="font-display text-xs sm:text-sm font-extrabold tracking-widest text-white">
                    ACCESS REVOKED
                  </span>
                </div>

                <h2
                  id="white-badge-heading"
                  className="font-display text-2xl sm:text-4xl font-extrabold leading-tight text-slate-950 text-balance"
                >
                  White Badge: No Access
                </h2>

                <p className="text-base sm:text-lg font-bold text-red-700 leading-snug text-balance">
                  You got time out the gate!
                </p>

                <p className="text-xs font-medium text-slate-600 font-mono-num">
                  Level {summary.level} · 0 / {summary.ramTarget} RAM Collected · {summary.dose} Dose
                </p>
              </div>

              {/* Bottom Badge Barcode Accent + Action */}
              <div className="w-full space-y-3 sm:space-y-4">
                <div
                  className="h-6 sm:h-8 w-full opacity-80"
                  aria-hidden="true"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(90deg, #0f172a 0px, #0f172a 3px, transparent 3px, transparent 6px, #0f172a 6px, #0f172a 8px, transparent 8px, transparent 13px)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => startLevel(summary.level)}
                  className="w-full min-h-[46px] rounded-xl bg-slate-950 py-3 px-4 font-display text-base font-bold text-white hover:bg-slate-800 active:scale-[0.98] transition-colors cursor-pointer"
                >
                  Retry Level {summary.level}
                </button>
              </div>
            </div>

            {summary.level > 1 && (
              <button
                type="button"
                onClick={() => startLevel(1)}
                className="mt-3 min-h-[44px] rounded-lg border border-slate-600 bg-[#0B1018]/90 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Restart from Level 1
              </button>
            )}
          </div>
        </div>
      )}

      {/* Level Complete Screen (Automatically advances to Next Level with more RAM bags!) */}
      {status === 'win' && summary && !inspectingScene && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-end sm:items-center justify-center p-3 sm:p-4 safe-x safe-top safe-bottom">
          <div className="pointer-events-auto w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-2xl border border-emerald-400/65 bg-[#0B1018]/95 p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center gap-3 mb-3">
              <RadiationSymbol className="w-10 h-10 sm:w-11 sm:h-11 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-emerald-400">
                  Level {summary.level} Cleared · All {summary.ramTarget} RAM Bags Secured
                </p>
                <h2 className="font-display text-xl sm:text-3xl font-bold text-slate-50 leading-tight">
                  Advancing to Level {summary.level + 1}
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 sm:gap-4 py-3.5 sm:py-4 border-y border-slate-800 my-3.5 sm:my-4">
              <div>
                <div className="text-xs text-slate-400">Next Target</div>
                <div className="font-mono-num text-xl sm:text-2xl font-bold text-[#FDE047] mt-0.5">
                  {getRamTargetForLevel(summary.level + 1)} RAM
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Dose Absorbed</div>
                <div className="font-mono-num text-xl sm:text-2xl font-bold text-emerald-300 mt-0.5">
                  {summary.dose} pts
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Clear Time</div>
                <div className="font-mono-num text-xl sm:text-2xl font-bold text-slate-100 mt-0.5">
                  {formatTime(summary.elapsedSeconds)}
                </div>
                {summary.isNewBestLevel && (
                  <div className="text-xs font-semibold text-emerald-400 mt-0.5">New Record</div>
                )}
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-300 mb-4 sm:mb-5">
              Suit decontaminated for next entry. Level {summary.level + 1} requires{' '}
              <strong className="text-[#FDE047]">
                {getRamTargetForLevel(summary.level + 1)} yellow RAM bags
              </strong>{' '}
              with faster radiological hazards. Starting automatically in{' '}
              <span className="font-mono-num font-bold text-white">{nextLevelCountdown}s</span>...
            </p>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => startLevel(summary.level + 1)}
                className="flex-1 min-h-[48px] py-3 px-5 rounded-xl bg-[#FFE100] text-[#0B1018] font-display text-base font-bold hover:bg-yellow-300 active:scale-[0.98] transition-colors whitespace-nowrap cursor-pointer"
              >
                Start Level {summary.level + 1} Now
              </button>
              <button
                type="button"
                onClick={() => setInspectingScene(true)}
                className="min-h-[48px] py-3 px-4 rounded-xl border border-slate-700 bg-slate-900 text-slate-200 text-sm font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                Pause & Inspect
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Standard Criticality Death Screen (When player collected at least 1 RAM bag before dying) */}
      {status === 'death' && summary && !summary.zeroRamFailure && !inspectingScene && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-end sm:items-center justify-center p-3 sm:p-4 safe-x safe-top safe-bottom">
          <div className="pointer-events-auto w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-2xl border border-rose-500/70 bg-[#0B1018]/95 p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center gap-3 mb-3">
              <RadiationSymbol className="w-10 h-10 sm:w-11 sm:h-11 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-rose-400">
                  Level {summary.level} · Criticality Reached (100+ pts) · Fatal Radiation Poisoning
                </p>
                <h2 className="font-display text-xl sm:text-3xl font-bold text-slate-50 leading-tight">
                  Technician Terminated
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 sm:gap-4 py-3.5 sm:py-4 border-y border-slate-800 my-3.5 sm:my-4">
              <div>
                <div className="text-xs text-slate-400">RAM Secured</div>
                <div className="font-mono-num text-xl sm:text-2xl font-bold text-[#FDE047] mt-0.5">
                  {summary.ramCollected}/{summary.ramTarget}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Absorbed Dose</div>
                <div className="font-mono-num text-xl sm:text-2xl font-bold text-rose-400 mt-0.5">
                  {summary.dose} pts
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Elapsed Time</div>
                <div className="font-mono-num text-xl sm:text-2xl font-bold text-slate-100 mt-0.5">
                  {formatTime(summary.elapsedSeconds)}
                </div>
              </div>
            </div>

            <div className="space-y-1.5 sm:space-y-2 mb-5">
              <div className="text-xs font-semibold text-slate-400 mb-1">
                Radiation Exposure Breakdown
              </div>
              {RADIATION_ORDER.map((kind) => {
                const spec = RADIATION_SPECS[kind];
                const count = summary.counts[kind];
                const subtotal = count * spec.points;
                return (
                  <div
                    key={kind}
                    className="flex items-center justify-between text-xs sm:text-sm py-1 border-b border-slate-800/60 last:border-b-0"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: spec.hexColor }}
                        aria-hidden="true"
                      />
                      <span className="text-slate-200 font-medium">{spec.label}</span>
                      <span className="text-xs text-slate-500 font-mono-num hidden sm:inline">
                        ({spec.points} pts each)
                      </span>
                    </div>
                    <div className="font-mono-num text-slate-200">
                      <span>{count}</span>
                      <span className="text-slate-500 mx-1.5">·</span>
                      <span className="font-bold" style={{ color: spec.hexColor }}>
                        +{subtotal} pts
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => startLevel(summary.level)}
                className="flex-1 min-h-[48px] py-3 px-5 rounded-xl bg-[#FFE100] text-[#0B1018] font-display text-base font-bold hover:bg-yellow-300 active:scale-[0.98] transition-colors whitespace-nowrap cursor-pointer"
              >
                Retry Level {summary.level}
              </button>
              {summary.level > 1 && (
                <button
                  type="button"
                  onClick={() => startLevel(1)}
                  className="min-h-[48px] py-3 px-4 rounded-xl border border-slate-700 bg-slate-900 text-slate-200 text-sm font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Level 1
                </button>
              )}
              <button
                type="button"
                onClick={() => setInspectingScene(true)}
                className="min-h-[48px] py-3 px-4 rounded-xl border border-slate-700 bg-slate-900 text-slate-200 text-sm font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                Inspect Scene
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact bar when inspecting the scene after win/death */}
      {(status === 'win' || status === 'death') && summary && inspectingScene && (
        <div className="pointer-events-none fixed bottom-0 left-1/2 -translate-x-1/2 z-30 safe-bottom pb-4 px-3">
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 sm:gap-3 rounded-xl border border-slate-600/70 bg-[#0B1018]/92 px-3.5 py-2.5 shadow-xl">
            <span
              className={`text-xs sm:text-sm font-semibold whitespace-nowrap ${
                status === 'win' ? 'text-emerald-300' : 'text-rose-400'
              }`}
            >
              {status === 'win'
                ? `Level ${summary.level} Cleared`
                : `Level ${summary.level} · Fatal Criticality`}
            </span>
            <button
              type="button"
              onClick={() => setInspectingScene(false)}
              className="min-h-[40px] rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Show Summary
            </button>
            <button
              type="button"
              onClick={() => startLevel(status === 'win' ? summary.level + 1 : summary.level)}
              className="min-h-[40px] rounded-lg bg-[#FFE100] px-3 py-1.5 text-xs font-bold text-[#0B1018] hover:bg-yellow-300 transition-colors cursor-pointer"
            >
              {status === 'win' ? `Start Level ${summary.level + 1}` : `Retry Level ${summary.level}`}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
