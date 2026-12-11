import React, { useCallback, useEffect, useRef, useState } from 'react';
import Game from './components/Game';
import {
  ChevronIcon,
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
  STORAGE_BEST_TIME_KEY,
  STORAGE_RUNS_COMPLETED_KEY,
  createEmptyCounts,
} from './constants';
import type { GameStatus, HudSnapshot, MobileInputState, RunSummary } from './types';

function formatTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem.toFixed(1).padStart(4, '0')}`;
}

export default function App() {
  const [status, setStatus] = useState<GameStatus>('menu');
  const [runNonce, setRunNonce] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [inspectingCore, setInspectingCore] = useState(false);

  const [hud, setHud] = useState<HudSnapshot>({
    score: 0,
    targetScore: CRITICALITY_TARGET,
    counts: createEmptyCounts(),
    cpm: 60,
    kEff: 0.65,
    elapsedSeconds: 0,
    nearestKind: null,
    lastPickup: null,
  });

  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [bestTime, setBestTime] = useState<number | null>(null);
  const [completedRuns, setCompletedRuns] = useState<number>(0);

  const mobileInputRef = useRef<MobileInputState>({
    moveX: 0,
    moveZ: 0,
    jump: false,
    turnDelta: 0,
  });

  const refreshRecords = useCallback(() => {
    try {
      const rawBest = window.localStorage.getItem(STORAGE_BEST_TIME_KEY);
      setBestTime(rawBest ? Number(rawBest) : null);
      const rawRuns = window.localStorage.getItem(STORAGE_RUNS_COMPLETED_KEY);
      setCompletedRuns(rawRuns ? Number(rawRuns) : 0);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    refreshRecords();
  }, [refreshRecords]);

  // Keyboard shortcut 'H' to toggle collapsible bottom dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && status === 'playing') {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status]);

  const handleStart = useCallback(() => {
    setSummary(null);
    setInspectingCore(false);
    setRunNonce((n) => n + 1);
    setStatus('playing');
  }, []);

  const handleCriticality = useCallback(
    (runSummary: RunSummary) => {
      setSummary(runSummary);
      setInspectingCore(false);
      setStatus('criticality');
      refreshRecords();
    },
    [refreshRecords]
  );

  const progressPct = Math.min(100, (hud.score / hud.targetScore) * 100);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0B1018] text-slate-100">
      {/* Live 3D Three.js Containment Hall Viewport (100% full-bleed) */}
      <div className="absolute inset-0">
        <Game
          status={status}
          runNonce={runNonce}
          isMuted={isMuted}
          mobileInputRef={mobileInputRef}
          onHudUpdate={setHud}
          onCriticality={handleCriticality}
        />
      </div>

      {/* Offline Mode Indicator */}
      <OfflineIndicator />

      {/* Top HUD Row (Zero Center Occlusion, Solid High-Contrast Dark Surfaces — No backdrop-blur over WebGL) */}
      <header className="pointer-events-none absolute top-0 inset-x-0 z-20 flex items-start justify-between gap-4 p-4 sm:p-5">
        {/* Top-Left Brand + Live Criticality Readout */}
        <div className="pointer-events-auto flex flex-col gap-2.5 rounded-xl border border-slate-700/80 bg-[#0B1018]/90 px-4 py-3 shadow-lg min-w-[235px] sm:min-w-[280px]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <RadiationSymbol className="w-7 h-7 shrink-0" />
              <span className="font-display text-base font-bold tracking-tight text-slate-50 whitespace-nowrap">
                Rad-Con Scroller
              </span>
            </div>
            <span className="font-mono-num text-xs font-medium text-slate-400">
              {status === 'playing' || status === 'criticality'
                ? formatTime(hud.elapsedSeconds)
                : '3D Containment'}
            </span>
          </div>

          {status !== 'menu' && (
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-4">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono-num text-2xl font-bold text-[#FFE100]">
                    {hud.score}
                  </span>
                  <span className="font-mono-num text-xs text-slate-400">
                    / {hud.targetScore} pts
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-300 font-mono-num">
                  <span>k-eff {hud.kEff.toFixed(3)}</span>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className={hud.cpm > 450 ? 'text-amber-300 font-semibold' : 'text-slate-300'}>
                    {hud.cpm} CPM
                  </span>
                </div>
              </div>

              {/* Criticality progress bar */}
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-transform duration-200 origin-left ${
                    progressPct >= 100
                      ? 'bg-sky-400'
                      : progressPct >= 75
                        ? 'bg-amber-400'
                        : 'bg-[#FFE100]'
                  }`}
                  style={{ transform: `scaleX(${Math.max(0.02, progressPct / 100)})` }}
                />
              </div>

              {/* Latest pickup readout */}
              {hud.lastPickup && status === 'playing' && (
                <div className="flex items-center justify-between text-xs pt-0.5">
                  <span className="text-slate-400">Geiger Capture</span>
                  <span
                    className="font-mono-num font-semibold"
                    style={{ color: hud.lastPickup.hexColor }}
                  >
                    +{hud.lastPickup.points} pts · {hud.lastPickup.label} ({hud.lastPickup.symbol})
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Top-Right Compact Utility Actions */}
        <div className="pointer-events-auto flex items-center gap-2">
          <PWAInstallButton compact />

          <button
            type="button"
            onClick={() => setIsMuted((m) => !m)}
            aria-label={isMuted ? 'Unmute Geiger counter audio' : 'Mute Geiger counter audio'}
            title={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0B1018]/90 text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {isMuted ? <SoundOffIcon className="w-4 h-4" /> : <SoundOnIcon className="w-4 h-4" />}
          </button>

          {status !== 'menu' && (
            <button
              type="button"
              onClick={handleStart}
              aria-label="Restart mission"
              title="Restart run"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0B1018]/90 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <ResetIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Restart</span>
            </button>
          )}
        </div>
      </header>

      {/* Start Menu Overlay (Compact Bottom-Left Card leaving central 3D Technician & Reactor clearly visible!) */}
      {status === 'menu' && (
        <section className="pointer-events-none absolute inset-x-0 bottom-6 z-20 flex justify-center px-4">
          <div className="pointer-events-auto w-full max-w-2xl rounded-2xl border border-slate-700/85 bg-[#0B1018]/92 p-6 shadow-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-800">
              <div className="flex items-center gap-3.5">
                <RadiationSymbol className="w-12 h-12 shrink-0" />
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-50 leading-tight text-balance">
                    Rad-Con Scroller 3D
                  </h1>
                  <p className="text-sm text-slate-300 mt-0.5">
                    Sweep the containment hall with your Geiger counter and collect 100 points to bring the reactor to criticality.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleStart}
                className="px-6 py-3 rounded-xl bg-[#FFE100] text-[#0B1018] font-display text-base font-bold hover:bg-yellow-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start Mission
              </button>
            </div>

            {/* Clean unboxed radiation scoring table */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-4">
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
                    <span className="font-mono-num text-sm font-bold mt-0.5" style={{ color: spec.hexColor }}>
                      +{spec.points} {spec.points === 1 ? 'pt' : 'pts'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>WASD / Arrow Keys to Run · Space to Jump · Drag or Q / E to Rotate Camera</span>
              {bestTime !== null && (
                <span className="font-mono-num text-slate-300">
                  Best Criticality: {formatTime(bestTime)} · {completedRuns} {completedRuns === 1 ? 'run' : 'runs'}
                </span>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Touch Controls for Offline Mobile Play */}
      {status === 'playing' && <TouchControls inputRef={mobileInputRef} />}

      {/* Unified Collapsible Bottom HUD Dock during active gameplay */}
      {status === 'playing' && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-[min(920px,94vw)]">
          <button
            type="button"
            onClick={() => setDockOpen((o) => !o)}
            className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0B1018]/90 px-3 py-1 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <ChevronIcon up={!dockOpen} className="w-3.5 h-3.5" />
            <span>{dockOpen ? 'Hide Legend (H)' : 'Show Legend (H)'}</span>
          </button>

          {dockOpen && (
            <div className="pointer-events-auto w-full rounded-xl border border-slate-700/80 bg-[#0B1018]/92 px-4 py-2.5 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  {RADIATION_ORDER.map((kind) => {
                    const spec = RADIATION_SPECS[kind];
                    const count = hud.counts[kind];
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
                        <span className="font-mono-num font-bold text-slate-100">×{count}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400 whitespace-nowrap">
                  <span>WASD / Arrows Move</span>
                  <span aria-hidden="true">·</span>
                  <span>Space Jump</span>
                  <span aria-hidden="true">·</span>
                  <span>Drag / Q-E Camera</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Reactor Criticality Reached Celebration Overlay */}
      {status === 'criticality' && summary && !inspectingCore && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-end sm:items-center justify-center p-4 pb-8">
          <div className="pointer-events-auto w-full max-w-lg rounded-2xl border border-sky-400/60 bg-[#0B1018]/94 p-6 shadow-2xl">
            <div className="flex items-center gap-3 mb-3">
              <RadiationSymbol className="w-11 h-11 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-sky-400">
                  k-effective = 1.000 · Chain Reaction Sustained
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-50 leading-tight">
                  Reactor Reached Criticality
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 py-4 border-y border-slate-800 my-4">
              <div>
                <div className="text-xs text-slate-400">Total Points</div>
                <div className="font-mono-num text-2xl font-bold text-[#FFE100] mt-0.5">
                  {summary.score}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Time to Critical</div>
                <div className="font-mono-num text-2xl font-bold text-sky-300 mt-0.5">
                  {formatTime(summary.elapsedSeconds)}
                </div>
                {summary.isNewBestTime && (
                  <div className="text-xs font-semibold text-emerald-400 mt-0.5">New Best</div>
                )}
              </div>
              <div>
                <div className="text-xs text-slate-400">Particles Swept</div>
                <div className="font-mono-num text-2xl font-bold text-slate-100 mt-0.5">
                  {summary.totalCollected}
                </div>
              </div>
            </div>

            <div className="space-y-2 mb-6">
              {RADIATION_ORDER.map((kind) => {
                const spec = RADIATION_SPECS[kind];
                const count = summary.counts[kind];
                const subtotal = count * spec.points;
                return (
                  <div
                    key={kind}
                    className="flex items-center justify-between text-sm py-1 border-b border-slate-800/60 last:border-b-0"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: spec.hexColor }}
                        aria-hidden="true"
                      />
                      <span className="text-slate-200 font-medium">{spec.label}</span>
                      <span className="text-xs text-slate-500 font-mono-num">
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

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleStart}
                className="flex-1 py-3 px-5 rounded-xl bg-[#FFE100] text-[#0B1018] font-display text-base font-bold hover:bg-yellow-300 transition-colors whitespace-nowrap cursor-pointer"
              >
                Play Again
              </button>
              <button
                type="button"
                onClick={() => setInspectingCore(true)}
                className="py-3 px-4 rounded-xl border border-slate-700 bg-slate-900 text-slate-200 text-sm font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                View Critical Core
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact bar when inspecting the critical core */}
      {status === 'criticality' && inspectingCore && (
        <div className="pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2 z-30">
          <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-sky-400/50 bg-[#0B1018]/92 px-4 py-2.5 shadow-xl">
            <span className="text-sm font-semibold text-sky-300 whitespace-nowrap">
              Reactor Criticality Active
            </span>
            <button
              type="button"
              onClick={() => setInspectingCore(false)}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Show Summary
            </button>
            <button
              type="button"
              onClick={handleStart}
              className="rounded-lg bg-[#FFE100] px-3 py-1.5 text-xs font-bold text-[#0B1018] hover:bg-yellow-300 transition-colors cursor-pointer"
            >
              Play Again
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
