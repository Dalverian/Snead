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
