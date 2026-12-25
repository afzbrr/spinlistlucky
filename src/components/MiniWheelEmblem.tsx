import { memo } from 'react';

interface MiniWheelEmblemProps {
  size?: number;
  className?: string;
  dimmed?: boolean;
}

const SEGMENTS = [
  { color: 'url(#mw-red)', start: 0 },
  { color: 'url(#mw-blue)', start: 45 },
  { color: 'url(#mw-gold)', start: 90 },
  { color: 'url(#mw-red)', start: 135 },
  { color: 'url(#mw-blue)', start: 180 },
  { color: 'url(#mw-gold)', start: 225 },
  { color: 'url(#mw-red)', start: 270 },
  { color: 'url(#mw-blue)', start: 315 },
];

const BULBS = Array.from({ length: 16 }, (_, i) => {
  const angle = (i * Math.PI * 2) / 16 - Math.PI / 2;
  return {
    cx: 60 + Math.cos(angle) * 51.5,
    cy: 60 + Math.sin(angle) * 51.5,
    odd: i % 2 === 0,
  };
});

function wedgePath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const s = ((startDeg - 90) * Math.PI) / 180;
  const e = ((endDeg - 90) * Math.PI) / 180;
  const x1 = cx + Math.cos(s) * r;
  const y1 = cy + Math.sin(s) * r;
  const x2 = cx + Math.cos(e) * r;
  const y2 = cy + Math.sin(e) * r;
  return `M${cx} ${cy} L${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
}

export const MiniWheelEmblem = memo(function MiniWheelEmblem({
  size = 92,
  className = '',
  dimmed = false,
}: MiniWheelEmblemProps) {
  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${dimmed ? 'opacity-45' : ''} ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        className="relative z-10 overflow-visible"
      >
        <defs>
          <radialGradient id="mw-red" cx="50%" cy="50%" r="75%">
            <stop offset="0%" stopColor="#7F1D1D" />
            <stop offset="62%" stopColor="#DC2626" />
            <stop offset="100%" stopColor="#FF4D67" />
          </radialGradient>
          <radialGradient id="mw-blue" cx="50%" cy="50%" r="75%">
            <stop offset="0%" stopColor="#172554" />
            <stop offset="62%" stopColor="#1D4ED8" />
            <stop offset="100%" stopColor="#60A5FA" />
          </radialGradient>
          <radialGradient id="mw-gold" cx="50%" cy="50%" r="75%">
            <stop offset="0%" stopColor="#78350F" />
            <stop offset="60%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#FEF08A" />
          </radialGradient>
          <linearGradient id="mw-rim" x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="50%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
          <linearGradient id="mw-gold-line" x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
        </defs>

        {/* Outer metallic rim */}
        <circle cx="60" cy="60" r="57" fill="url(#mw-rim)" stroke="url(#mw-gold-line)" strokeWidth="2.5" />

        {/* Static crisp 3D segmented wheel face (zero continuous rotation cost) */}
        <g>
          {SEGMENTS.map((seg) => (
            <path
              key={seg.start}
              d={wedgePath(60, 60, 45.5, seg.start, seg.start + 45)}
              fill={seg.color}
              stroke="#FACC15"
              strokeWidth="1.2"
            />
          ))}
        </g>

        {/* Curved glass sheen overlay */}
        <ellipse cx="60" cy="36" rx="34" ry="16" fill="#FFFFFF" opacity="0.16" />

        {/* Static rim studs */}
        {BULBS.map((b, i) => (
          <circle
            key={i}
            cx={b.cx}
            cy={b.cy}
            r="2.9"
            fill={b.odd ? '#FEF08A' : '#93C5FD'}
          />
        ))}

        {/* Layered 3D center machine hub */}
        <circle cx="60" cy="62" r="14" fill="#000000" opacity="0.45" />
        <circle cx="60" cy="60" r="13.5" fill="url(#mw-gold-line)" />
        <circle cx="60" cy="60" r="10.2" fill="#0F172A" />
        <circle cx="60" cy="60" r="6.8" fill="#FF2E4C" />
        <circle cx="57.8" cy="57.8" r="2.2" fill="#FFFFFF" opacity="0.82" />

        {/* Top gold pointer triangle */}
        <path
          d="M60 15L52 2.5C51.4 1.5 52.1 0.5 53.3 0.5H66.7C67.9 0.5 68.6 1.5 68 2.5L60 15Z"
          fill="url(#mw-gold-line)"
          stroke="#451A03"
          strokeWidth="1"
        />
      </svg>
    </div>
  );
});
