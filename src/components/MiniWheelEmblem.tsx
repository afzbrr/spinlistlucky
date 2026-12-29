import { memo } from 'react';

interface MiniWheelEmblemProps {
  size?: number;
  className?: string;
  dimmed?: boolean;
}

const SEGMENTS = [
  { color: 'url(#mw-sp-red)', start: 0 },
  { color: 'url(#mw-sp-blue)', start: 45 },
  { color: 'url(#mw-sp-red)', start: 90 },
  { color: 'url(#mw-sp-blue)', start: 135 },
  { color: 'url(#mw-sp-red)', start: 180 },
  { color: 'url(#mw-sp-blue)', start: 225 },
  { color: 'url(#mw-sp-red)', start: 270 },
  { color: 'url(#mw-sp-blue)', start: 315 },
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
          <radialGradient id="mw-sp-red" cx="50%" cy="50%" r="75%">
            <stop offset="0%" stopColor="#6B0A10" />
            <stop offset="58%" stopColor="#E62429" />
            <stop offset="100%" stopColor="#FF4D57" />
          </radialGradient>
          <radialGradient id="mw-sp-blue" cx="50%" cy="50%" r="75%">
            <stop offset="0%" stopColor="#081642" />
            <stop offset="60%" stopColor="#1450C8" />
            <stop offset="100%" stopColor="#3B82F6" />
          </radialGradient>
          <linearGradient id="mw-sp-rim" x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="50%" stopColor="#080D1C" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <linearGradient id="mw-sp-silver" x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="50%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#E2E8F0" />
          </linearGradient>
          <linearGradient id="mw-sp-ptr" x1="52" y1="1" x2="68" y2="16" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF5A63" />
            <stop offset="55%" stopColor="#E62429" />
            <stop offset="100%" stopColor="#991B1B" />
          </linearGradient>
        </defs>

        {/* Outer metallic dark suit rim with crisp web-silver edge */}
        <circle cx="60" cy="60" r="57" fill="url(#mw-sp-rim)" stroke="url(#mw-sp-silver)" strokeWidth="2.4" />

        {/* Static Spider-Man red & royal blue alternating wedges */}
        <g>
          {SEGMENTS.map((seg) => (
            <path
              key={seg.start}
              d={wedgePath(60, 60, 45.5, seg.start, seg.start + 45)}
              fill={seg.color}
              stroke="rgba(241, 245, 249, 0.85)"
              strokeWidth="1.25"
            />
          ))}
        </g>

        {/* Concentric spider-web rings across segments */}
        <circle cx="60" cy="60" r="34" stroke="rgba(241,245,249,0.28)" strokeWidth="0.9" fill="none" />
        <circle cx="60" cy="60" r="23" stroke="rgba(241,245,249,0.24)" strokeWidth="0.85" fill="none" />

        {/* Curved glossy top highlight */}
        <ellipse cx="60" cy="36" rx="34" ry="15" fill="#FFFFFF" opacity="0.14" />

        {/* Alternating red & white rim studs */}
        {BULBS.map((b, i) => (
          <circle
            key={i}
            cx={b.cx}
            cy={b.cy}
            r="2.8"
            fill={b.odd ? '#F8FAFC' : '#FF3B47'}
          />
        ))}

        {/* Layered Spider-Man center emblem hub */}
        <circle cx="60" cy="62" r="15" fill="#000000" opacity="0.5" />
        <circle cx="60" cy="60" r="14.5" fill="#E62429" stroke="#F8FAFC" strokeWidth="1.6" />
        <circle cx="60" cy="60" r="11.2" fill="#090F22" />

        {/* Stylized white spider silhouette */}
        <g fill="#F8FAFC">
          {/* Body */}
          <ellipse cx="60" cy="57.8" rx="2.0" ry="2.3" />
          <ellipse cx="60" cy="62.2" rx="2.4" ry="3.2" />
          {/* Left legs */}
          <path d="M58 57.5 L53.5 54.5 L54.5 51.8" stroke="#F8FAFC" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M57.6 59 L52.5 57.8 L52.2 54.8" stroke="#F8FAFC" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M57.7 61 L52.6 62.5 L53.2 65.8" stroke="#F8FAFC" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M58.2 62.8 L54.4 66 L55.4 68.5" stroke="#F8FAFC" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          {/* Right legs */}
          <path d="M62 57.5 L66.5 54.5 L65.5 51.8" stroke="#F8FAFC" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M62.4 59 L67.5 57.8 L67.8 54.8" stroke="#F8FAFC" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M62.3 61 L67.4 62.5 L66.8 65.8" stroke="#F8FAFC" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M61.8 62.8 L65.6 66 L64.6 68.5" stroke="#F8FAFC" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </g>

        {/* Top red & silver pointer triangle */}
        <path
          d="M60 15.5L51.5 2.5C50.9 1.5 51.6 0.5 52.8 0.5H67.2C68.4 0.5 69.1 1.5 68.5 2.5L60 15.5Z"
          fill="url(#mw-sp-ptr)"
          stroke="#F8FAFC"
          strokeWidth="1.2"
        />
      </svg>
    </div>
  );
});
