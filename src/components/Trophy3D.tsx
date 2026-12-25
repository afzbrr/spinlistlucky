import { memo } from 'react';

interface Trophy3DProps {
  size?: number;
  variant?: 'gold' | 'silver' | 'bronze';
  className?: string;
}

const PALETTES = {
  gold: {
    bright: '#FEF08A',
    mid: '#F59E0B',
    dark: '#92400E',
    deep: '#451A03',
    gem: '#FF2E4C',
    id: 'tr-gold',
  },
  silver: {
    bright: '#F8FAFC',
    mid: '#94A3B8',
    dark: '#475569',
    deep: '#0F172A',
    gem: '#3B82F6',
    id: 'tr-silver',
  },
  bronze: {
    bright: '#FED7AA',
    mid: '#EA580C',
    dark: '#7C2D12',
    deep: '#431407',
    gem: '#FACC15',
    id: 'tr-bronze',
  },
};

export const Trophy3D = memo(function Trophy3D({
  size = 64,
  variant = 'gold',
  className = '',
}: Trophy3DProps) {
  const p = PALETTES[variant];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${p.id}-cup`} x1="20" y1="12" x2="60" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={p.bright} />
          <stop offset="42%" stopColor={p.mid} />
          <stop offset="85%" stopColor={p.dark} />
          <stop offset="100%" stopColor={p.deep} />
        </linearGradient>
        <linearGradient id={`${p.id}-shine`} x1="26" y1="14" x2="36" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${p.id}-base`} x1="20" y1="58" x2="60" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={p.mid} />
          <stop offset="50%" stopColor={p.dark} />
          <stop offset="100%" stopColor={p.deep} />
        </linearGradient>
      </defs>

      {/* Left handle */}
      <path
        d="M22 18H12C11 32 16 39 26 40"
        stroke={`url(#${p.id}-cup)`}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Right handle */}
      <path
        d="M58 18H68C69 32 64 39 54 40"
        stroke={`url(#${p.id}-cup)`}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Cup body */}
      <path
        d="M20 12H60V28C60 40.5 51 49.5 40 49.5C29 49.5 20 40.5 20 28V12Z"
        fill={`url(#${p.id}-cup)`}
        stroke={p.bright}
        strokeWidth="1.2"
      />

      {/* Curved specular highlight */}
      <path
        d="M26 16H33V28C33 35.5 35.5 41 38 44.5C30.5 42.5 26 36.2 26 28V16Z"
        fill={`url(#${p.id}-shine)`}
      />

      {/* Center star emblem */}
      <path
        d="M40 20L42.8 25.8L49.2 26.6L44.5 31.1L45.7 37.4L40 34.3L34.3 37.4L35.5 31.1L30.8 26.6L37.2 25.8L40 20Z"
        fill={p.bright}
        stroke={p.deep}
        strokeWidth="0.9"
      />

      {/* Stem & pedestal */}
      <rect x="35" y="48.5" width="10" height="10" rx="2" fill={`url(#${p.id}-cup)`} />
      <rect x="27" y="57.5" width="26" height="5" rx="2.5" fill={p.bright} opacity="0.92" />
      <path
        d="M22 63.5C22 62.4 22.9 61.5 24 61.5H56C57.1 61.5 58 62.4 58 63.5V70.5C58 71.6 57.1 72.5 56 72.5H24C22.9 72.5 22 71.6 22 70.5V63.5Z"
        fill={`url(#${p.id}-base)`}
        stroke={p.bright}
        strokeWidth="1"
      />
      <circle cx="40" cy="67" r="2.6" fill={p.gem} />
    </svg>
  );
});
