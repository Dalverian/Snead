import React from 'react';

export const RadiationSymbol = ({ className = 'w-8 h-8' }: { className?: string }) => (
  <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
    <rect width="512" height="512" rx="84" fill="#C8008F" />
    <g fill="#FFE100">
      <circle cx="256" cy="256" r="40" />
      <path d="M 287.00 202.31 L 356.00 82.79 A 200 200 0 0 1 456.00 256.00 L 318.00 256.00 A 62 62 0 0 0 287.00 202.31 Z" />
      <path d="M 194.00 256.00 L 56.00 256.00 A 200 200 0 0 1 156.00 82.79 L 225.00 202.31 A 62 62 0 0 0 194.00 256.00 Z" />
      <path d="M 287.00 309.69 L 356.00 429.21 A 200 200 0 0 1 156.00 429.21 L 225.00 309.69 A 62 62 0 0 0 287.00 309.69 Z" />
    </g>
  </svg>
);

export const DownloadIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V4" />
  </svg>
);

export const SoundOnIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H2v6h4l5 4V5z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.54 8.46a5 5 0 010 7.07M19.07 4.93a10 10 0 010 14.14" />
  </svg>
);

export const SoundOffIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6" />
  </svg>
);

export const ResetIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v5h5" />
  </svg>
);

export const ChevronIcon = ({ up = false, className = 'w-4 h-4' }: { up?: boolean; className?: string }) => (
  <svg
    className={`${className} transition-transform duration-200 ${up ? 'rotate-180' : ''}`}
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
  </svg>
);

export const PauseIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2.2} viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5v14M15 5v14" />
  </svg>
);

export const PlayIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8 5.14v13.72a1 1 0 001.52.85l11.02-6.86a1 1 0 000-1.7L9.52 4.29A1 1 0 008 5.14z" />
  </svg>
);

export const FullscreenEnterIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </svg>
);

export const FullscreenExitIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
  </svg>
);

export const GamepadIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 12h4m-2-2v4m7-3h.01M17 13h.01" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 6h9a4.5 4.5 0 014.37 5.56l-.8 3.2A3 3 0 0117.16 17a2.5 2.5 0 01-2.15-1.22l-.76-1.28a1 1 0 00-.86-.5h-2.78a1 1 0 00-.86.5l-.76 1.28A2.5 2.5 0 016.84 17a3 3 0 01-2.91-2.24l-.8-3.2A4.5 4.5 0 017.5 6z" />
  </svg>
);

export const CameraResetIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="3" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 2v3m0 14v3M2 12h3m14 0h3" />
  </svg>
);

