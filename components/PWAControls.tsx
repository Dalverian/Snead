import React, { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { DownloadIcon, RadiationSymbol } from './Icons';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, offlineReady, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-2 rounded-lg border border-[#C8008F]/70 bg-[#C8008F] text-[#FFE100] font-semibold transition-colors hover:bg-[#ad007c] whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'min-h-[44px] sm:min-h-[36px] px-3 py-2 sm:py-1.5 text-xs' : 'min-h-[44px] px-4 py-2.5 text-sm'
        }`}
      >
        <DownloadIcon className="w-4 h-4 shrink-0" />
        <span>{isInstallable ? 'Install App' : isIOS ? 'Install on iOS' : 'Play Offline'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 safe-x safe-top safe-bottom"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-xl border border-slate-700 bg-[#111824] p-5 sm:p-6 text-left shadow-2xl">
            <div className="flex items-center gap-3 mb-4">
              <RadiationSymbol className="w-11 h-11 shrink-0" />
              <div>
                <h2 id="pwa-install-title" className="font-display text-lg font-bold text-slate-100">
                  Install for Local Offline Play
                </h2>
                <p className="text-xs text-slate-400">
                  {offlineReady
                    ? 'Offline cache is active — all 3D assets are stored locally.'
                    : 'Install as a local app to play without an internet connection.'}
                </p>
              </div>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-300 mb-6 list-decimal list-inside">
                <li>
                  Tap the <strong className="text-white">Share</strong> button in the Safari toolbar.
                </li>
                <li>
                  Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                </li>
                <li>
                  Launch <strong className="text-[#FFE100]">Rad-Con 3D</strong> anytime, even in Airplane Mode.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-300 mb-6 list-decimal list-inside">
                <li>
                  Open this app in Chrome on Android (or Edge / Brave on desktop).
                </li>
                <li>
                  Tap the browser menu and select{' '}
                  <strong className="text-white">Install app</strong> or{' '}
                  <strong className="text-white">Add to Home screen</strong>.
                </li>
                <li>
                  Launch from your home screen fullscreen with its magenta-and-yellow trefoil icon — works 100% offline.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 py-2.5 px-4 text-sm font-semibold transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed top-2 left-1/2 -translate-x-1/2 z-40 safe-top rounded-lg border border-amber-400/50 bg-[#1a160c] px-4 py-1.5 text-xs font-medium text-amber-200 shadow-lg whitespace-nowrap">
      Offline Mode — Running locally from cached assets
    </div>
  );
};
