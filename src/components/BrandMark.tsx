import React from 'react';
import type { StreamingProviderId } from '@/src/types/media';

export const ShaniFlixMark: React.FC<{ className?: string }> = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="shaniflix-bar-top" x1="10" y1="9" x2="90" y2="9" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#99050c" />
        <stop offset="0.35" stopColor="#b1060f" />
        <stop offset="1" stopColor="#c40812" />
      </linearGradient>
      <linearGradient id="shaniflix-bar-bot" x1="10" y1="91" x2="90" y2="91" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#c40812" />
        <stop offset="0.65" stopColor="#b1060f" />
        <stop offset="1" stopColor="#99050c" />
      </linearGradient>
      <linearGradient id="shaniflix-diag" x1="14" y1="0" x2="86" y2="100" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#f40a16" />
        <stop offset="0.5" stopColor="#e50914" />
        <stop offset="1" stopColor="#d50914" />
      </linearGradient>
      <filter id="shaniflix-fold-shadow" x="-15%" y="-15%" width="130%" height="130%">
        <feDropShadow dx="0" dy="0" stdDeviation="2.6" floodColor="#000000" floodOpacity="0.55" />
      </filter>
      <clipPath id="shaniflix-bounds">
        <rect x="10" y="0" width="80" height="100" />
      </clipPath>
    </defs>
    <g clipPath="url(#shaniflix-bounds)">
      {/* Top parallel horizontal ribbon */}
      <path fill="url(#shaniflix-bar-top)" d="M10 0h80v18H10z" />
      {/* Bottom parallel horizontal ribbon (spaced cleanly apart for tall S silhouette) */}
      <path fill="url(#shaniflix-bar-bot)" d="M10 82h80v18H10z" />
      {/* Seamless Netflix-style diagonal fold connecting top-left to bottom-right to form S */}
      <path
        fill="url(#shaniflix-diag)"
        filter="url(#shaniflix-fold-shadow)"
        d="M10 0h8l72 82v18h-8L10 18z"
      />
    </g>
  </svg>
);

export const MoviesxMark = ShaniFlixMark;

export const ProviderWordmark: React.FC<{ id: StreamingProviderId; active?: boolean }> = ({
  id,
  active = false,
}) => {
  switch (id) {
    case 'netflix':
      return (
        <span
          className={`font-display text-sm md:text-base font-extrabold tracking-wider uppercase whitespace-nowrap ${
            active ? 'text-[#FF3B44]' : 'text-white/80'
          }`}
        >
          NETFLIX
        </span>
      );
    case 'primevideo':
      return (
        <span
          className={`font-display text-sm md:text-base font-bold tracking-tight whitespace-nowrap ${
            active ? 'text-[#00A8E1]' : 'text-white/80'
          }`}
        >
          prime video
        </span>
      );
    case 'hbomax':
      return (
        <span
          className={`font-display text-sm md:text-base font-extrabold tracking-tight whitespace-nowrap ${
            active ? 'text-[#7C9BFF]' : 'text-white/80'
          }`}
        >
          MAX
        </span>
      );
    case 'disney':
      return (
        <span
          className={`font-display text-sm md:text-base font-extrabold tracking-tight whitespace-nowrap ${
            active ? 'text-[#38BDF8]' : 'text-white/80'
          }`}
        >
          Disney+
        </span>
      );
    case 'appletv':
      return (
        <span
          className={`font-display text-sm md:text-base font-bold tracking-tight whitespace-nowrap ${
            active ? 'text-white' : 'text-white/80'
          }`}
        >
          Apple TV+
        </span>
      );
    case 'paramount':
      return (
        <span
          className={`font-display text-sm md:text-base font-bold tracking-tight whitespace-nowrap ${
            active ? 'text-[#60A5FA]' : 'text-white/80'
          }`}
        >
          Paramount+
        </span>
      );
    case 'hulu':
      return (
        <span
          className={`font-display text-sm md:text-base font-extrabold tracking-wide lowercase whitespace-nowrap ${
            active ? 'text-[#1CE783]' : 'text-white/80'
          }`}
        >
          hulu
        </span>
      );
  }
};
