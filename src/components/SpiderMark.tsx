import { memo } from 'react';

interface SpiderEmblemProps {
  size?: number;
  color?: string;
  className?: string;
}

/**
 * Crisp geometric Spider-Man chest emblem silhouette.
 * Pure static SVG — zero blur, zero animation, zero lag.
 */
export const SpiderEmblem = memo(function SpiderEmblem({
  size = 20,
  color = 'currentColor',
  className = '',
}: SpiderEmblemProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Head + Thorax + Abdomen */}
      <path
        d="M16 7.5C17.4 7.5 18.4 8.7 18.4 10.2C18.4 11.4 17.7 12.3 16.9 12.8C18.3 13.7 19.3 15.8 19.3 18.2C19.3 21.3 17.8 24 16 24C14.2 24 12.7 21.3 12.7 18.2C12.7 15.8 13.7 13.7 15.1 12.8C14.3 12.3 13.6 11.4 13.6 10.2C13.6 8.7 14.6 7.5 16 7.5Z"
        fill={color}
      />
      {/* 8 angular hero legs */}
      <g stroke={color} strokeWidth="2.05" strokeLinecap="round" strokeLinejoin="round">
        {/* Left */}
        <path d="M13.5 12L8.2 9.2L7 4.2" />
        <path d="M13 14.5L6.5 13L5.2 8.2" />
        <path d="M12.9 17.2L6.4 18.8L5.2 24.4" />
        <path d="M13.6 20L8.8 22.8L9.6 28" />
        {/* Right */}
        <path d="M18.5 12L23.8 9.2L25 4.2" />
        <path d="M19 14.5L25.5 13L26.8 8.2" />
        <path d="M19.1 17.2L25.6 18.8L26.8 24.4" />
        <path d="M18.4 20L23.2 22.8L22.4 28" />
      </g>
    </svg>
  );
});

interface WebCornerProps {
  position?: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
  size?: number;
  tint?: 'silver' | 'red' | 'blue';
  className?: string;
}

/**
 * Pure static corner spider-web decal placed inside cards and modals.
 * Always pointer-events-none and aria-hidden.
 */
export const WebCorner = memo(function WebCorner({
  position = 'top-right',
  size = 96,
  tint = 'silver',
  className = '',
}: WebCornerProps) {
  const strokeColor =
    tint === 'red' ? '#FF3B47' : tint === 'blue' ? '#60A5FA' : '#E2E8F0';
  const posClass =
    position === 'top-left'
      ? 'top-0 left-0'
      : position === 'bottom-right'
        ? 'bottom-0 right-0 -scale-x-100 -scale-y-100'
        : position === 'bottom-left'
          ? 'bottom-0 left-0 -scale-y-100'
          : 'top-0 right-0 -scale-x-100';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 110 110"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none absolute ${posClass} ${className}`}
    >
      <g stroke={strokeColor} strokeWidth="1.05" strokeLinecap="round" opacity="0.24">
        <line x1="0" y1="0" x2="108" y2="10" />
        <line x1="0" y1="0" x2="96" y2="44" />
        <line x1="0" y1="0" x2="74" y2="78" />
        <line x1="0" y1="0" x2="40" y2="98" />
        <line x1="0" y1="0" x2="9" y2="108" />
        <path d="M26 2.5Q22 10 23 11Q18 17 17 18Q12 22 10 24Q5 25 2.5 26" />
        <path d="M54 5Q46 20 48 23Q38 35 37 39Q26 48 20 50Q11 52 5 54" />
        <path d="M84 8Q73 30 75 35Q60 53 58 60Q42 74 32 78Q17 81 8 85" />
      </g>
    </svg>
  );
});
