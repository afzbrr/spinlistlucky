import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ParticipantData } from '../types';

export interface SpinWheelProps {
  participants: ParticipantData[];
  rotationDeg: number;
  targetRotationDeg: number;
  spinTriggerKey: number;
  durationMs?: number;
  muted: boolean;
  onSpinComplete: () => void;
}

function truncateLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(1, maxChars - 1))}…`;
}

const SLICE_PALETTE_PAIRS = [
  { c0: '#4C0519', c1: '#DC2626', c2: '#FF4D67' },
  { c0: '#0F1E4A', c1: '#1D4ED8', c2: '#3B82F6' },
  { c0: '#5C0B1C', c1: '#E11D48', c2: '#FB7185' },
  { c0: '#0C2454', c1: '#2563EB', c2: '#60A5FA' },
];

const BULB_COUNT = 24;
const BULB_ODD_COORDS: Array<{ left: string; top: string }> = [];
const BULB_EVEN_COORDS: Array<{ left: string; top: string }> = [];
for (let i = 0; i < BULB_COUNT; i++) {
  const angleRad = (i * Math.PI * 2) / BULB_COUNT - Math.PI / 2;
  const rPct = 47.4;
  const coord = {
    left: `${(50 + Math.cos(angleRad) * rPct).toFixed(2)}%`,
    top: `${(50 + Math.sin(angleRad) * rPct).toFixed(2)}%`,
  };
  if (i % 2 === 0) {
    BULB_ODD_COORDS.push(coord);
  } else {
    BULB_EVEN_COORDS.push(coord);
  }
}

/**
 * Schedules gentle slowing click sounds natively on the Web Audio clock.
 * ZERO setInterval, ZERO requestAnimationFrame, ZERO main-thread overhead during spin!
 */
let sharedAudioCtx: AudioContext | null = null;
function scheduleSpinClicks(durationMs: number, muted: boolean) {
  if (muted || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    const ctx = sharedAudioCtx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime + 0.02;
    const totalSec = durationMs / 1000;
    // Play ~18 slowing clicks distributed along ease-out curve
    const tickTimes = [
      0.0, 0.09, 0.19, 0.3, 0.42, 0.56, 0.72, 0.9, 1.11, 1.35, 1.62, 1.94, 2.31, 2.74, 3.25, 3.84, 4.48,
    ];
    for (const offset of tickTimes) {
      if (offset >= totalSec - 0.15) break;
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(760, t);
      osc.frequency.exponentialRampToValueAtTime(240, t + 0.032);
      gain.gain.setValueAtTime(0.055, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.04);
    }
  } catch {
    // Ignore audio restrictions silently
  }
}

/** Draws text gently curved along a circular arc inside a wheel segment */
function drawCurvedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  radius: number,
  midAngleRad: number,
  maxArcAngle: number,
  fontSize: number
) {
  if (!text) return;
  ctx.save();
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width + 0.4);
  const totalWidth = widths.reduce((a, b) => a + b, 0);
  const totalAngle = totalWidth / radius;
  const fitScale = totalAngle > maxArcAngle ? maxArcAngle / totalAngle : 1;

  const norm = ((midAngleRad % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const isBottom = norm > 0.08 && norm < Math.PI - 0.08;

  let cursor = midAngleRad + (isBottom ? totalAngle * fitScale : -totalAngle * fitScale) / 2;

  for (let i = 0; i < chars.length; i++) {
    const charArc = (widths[i] / radius) * fitScale;
    const angle = isBottom ? cursor - charArc / 2 : cursor + charArc / 2;
    cursor += isBottom ? -charArc : charArc;

    ctx.save();
    ctx.rotate(angle + (isBottom ? -Math.PI / 2 : Math.PI / 2));
    ctx.translate(0, isBottom ? radius : -radius);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  }

  ctx.restore();
}

export const SpinWheel = memo(function SpinWheel({
  participants,
  rotationDeg,
  targetRotationDeg,
  spinTriggerKey,
  durationMs = 5200,
  muted,
  onSpinComplete,
}: SpinWheelProps) {
  const wheelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotatorRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const isSpinningRef = useRef<boolean>(false);
  const onSpinCompleteRef = useRef(onSpinComplete);
  const mutedRef = useRef(muted);

  const [isSpinningVisual, setIsSpinningVisual] = useState(false);
  const [flashKey, setFlashKey] = useState(0);

  onSpinCompleteRef.current = onSpinComplete;
  mutedRef.current = muted;

  const listSignature = useMemo(() => {
    if (participants.length === 0) return 'empty';
    return `${participants.length}:${participants.map((p) => `${p.id}|${p.name}`).join(',')}`;
  }, [participants]);

  // Draw the static wheel face ONCE whenever participants or container width changes.
  // Never redrawn during the spin animation!
  const paintStaticWheel = useCallback(
    (list: ParticipantData[]) => {
      const canvas = wheelCanvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const measuredWidth = container.clientWidth;
      if (measuredWidth <= 0) return;

      const cssSize = Math.min(measuredWidth, 388);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelSize = Math.round(cssSize * dpr);

      if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
        canvas.width = pixelSize;
        canvas.height = pixelSize;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, pixelSize, pixelSize);
      ctx.scale(dpr, dpr);

      const cx = cssSize / 2;
      const cy = cssSize / 2;
      const outerRadius = cssSize / 2 - 2;
      const bezelThickness = Math.max(18, cssSize * 0.058);
      const wheelRadius = outerRadius - bezelThickness;

      // Dark sculpted metallic outer bezel
      const bezelGrad = ctx.createRadialGradient(
        cx - outerRadius * 0.2,
        cy - outerRadius * 0.24,
        wheelRadius * 0.88,
        cx,
        cy,
        outerRadius
      );
      bezelGrad.addColorStop(0, '#334155');
      bezelGrad.addColorStop(0.45, '#131C31');
      bezelGrad.addColorStop(1, '#080D1B');

      ctx.beginPath();
      ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
      ctx.fillStyle = bezelGrad;
      ctx.fill();

      // Outer gold trim ring
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#FACC15';
      ctx.stroke();

      // Inner gold bevel ring framing slices
      ctx.beginPath();
      ctx.arc(cx, cy, wheelRadius + 2, 0, Math.PI * 2);
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#F59E0B';
      ctx.stroke();

      const realCount = list.length;
      const drawCount = realCount <= 1 ? 8 : realCount;
      const sliceRad = (Math.PI * 2) / drawCount;
      const baseRad = -Math.PI / 2;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(baseRad);

      for (let i = 0; i < drawCount; i++) {
        const start = i * sliceRad;
        const end = start + sliceRad;
        const mid = start + sliceRad / 2;
        const pal = SLICE_PALETTE_PAIRS[i % SLICE_PALETTE_PAIRS.length];

        const sliceGrad = ctx.createRadialGradient(0, 0, wheelRadius * 0.14, 0, 0, wheelRadius);
        sliceGrad.addColorStop(0, pal.c0);
        sliceGrad.addColorStop(0.56, pal.c1);
        sliceGrad.addColorStop(1, pal.c2);

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, wheelRadius, start, end);
        ctx.closePath();
        ctx.fillStyle = sliceGrad;
        ctx.fill();

        // Crisp golden divider line between segments
        ctx.lineWidth = drawCount > 80 ? 0.7 : drawCount > 36 ? 1.2 : 2;
        ctx.strokeStyle = drawCount > 60 ? 'rgba(250, 204, 21, 0.55)' : 'rgba(250, 204, 21, 0.88)';
        ctx.stroke();

        // Labels (14px bold for readable participant names)
        if (realCount === 1) {
          if (i === 0 || i === 4) {
            const loneName = truncateLabel(list[0].name, 13);
            ctx.save();
            ctx.rotate(mid);
            ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(loneName, wheelRadius - 14, 0);
            ctx.restore();
          }
        } else if (realCount >= 2 && realCount <= 180) {
          const name = list[i].name;
          if (realCount <= 10) {
            const maxChars = realCount <= 4 ? 15 : realCount <= 6 ? 13 : 11;
            drawCurvedText(
              ctx,
              truncateLabel(name, maxChars),
              wheelRadius * 0.74,
              mid,
              sliceRad * 0.82,
              14
            );
          } else {
            let fontSize = 14;
            let maxChars = 12;
            if (realCount <= 16) {
              fontSize = 12.5;
              maxChars = 12;
            } else if (realCount <= 28) {
              fontSize = 11;
              maxChars = 10;
            } else if (realCount <= 48) {
              fontSize = 9.5;
              maxChars = 8;
            } else if (realCount <= 80) {
              fontSize = 8;
              maxChars = 6;
            } else {
              fontSize = 7;
              maxChars = 5;
            }
            ctx.save();
            ctx.rotate(mid);
            ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(truncateLabel(name, maxChars), wheelRadius - 12, 0);
            ctx.restore();
          }
        }
      }

      ctx.restore();
      ctx.restore();
    },
    []
  );

  // Redraw static wheel whenever participant list changes
  useEffect(() => {
    paintStaticWheel(participants);
  }, [listSignature, participants, paintStaticWheel]);

  // Redraw static wheel cleanly on container resize (debounced via rAF)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let rafId: number | null = null;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || entry.contentRect.width <= 0) return;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        paintStaticWheel(participants);
      });
    });
    observer.observe(el);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [participants, paintStaticWheel]);

  // Sync static resting rotation angle when not actively spinning
  useEffect(() => {
    if (spinTriggerKey !== 0 && isSpinningRef.current) return;
    const el = rotatorRef.current;
    if (!el) return;
    el.style.transition = 'none';
    el.style.transform = `rotate(${rotationDeg}deg)`;
  }, [rotationDeg, spinTriggerKey]);

  // Perform the spin purely via ONE GPU-accelerated CSS transform transition!
  // Zero requestAnimationFrame loop, zero React re-renders during the entire spin!
  useEffect(() => {
    if (spinTriggerKey === 0) return;
    const el = rotatorRef.current;
    if (!el) return;

    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      el.style.transition = 'none';
      el.style.transform = `rotate(${targetRotationDeg}deg)`;
      onSpinCompleteRef.current();
      return;
    }

    isSpinningRef.current = true;
    setIsSpinningVisual(true);
    scheduleSpinClicks(durationMs, mutedRef.current);

    // Force browser to commit current starting angle before applying the smooth ease-out transition
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    el.offsetHeight;

    el.style.transition = `transform ${durationMs}ms cubic-bezier(0.12, 0.88, 0.16, 1)`;
    el.style.transform = `rotate(${targetRotationDeg}deg)`;

    const finalize = () => {
      if (!isSpinningRef.current) return;
      isSpinningRef.current = false;
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
      setIsSpinningVisual(false);
      setFlashKey((k) => k + 1);
      onSpinCompleteRef.current();
    };

    const handleEnd = (e: TransitionEvent) => {
      if (e.propertyName === 'transform') {
        el.removeEventListener('transitionend', handleEnd);
        finalize();
      }
    };
    el.addEventListener('transitionend', handleEnd);

    // Safety fallback timer in case transitionend doesn't fire in backgrounded WebView
    finishTimerRef.current = window.setTimeout(() => {
      el.removeEventListener('transitionend', handleEnd);
      finalize();
    }, durationMs + 120);

    return () => {
      el.removeEventListener('transitionend', handleEnd);
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
      isSpinningRef.current = false;
    };
  }, [spinTriggerKey, targetRotationDeg, durationMs]);

  return (
    <div
      ref={containerRef}
      className="relative w-full max-w-[340px] sm:max-w-[388px] mx-auto aspect-square flex items-center justify-center select-none pt-3 pb-2"
    >
      {/* Subtle grounded shadow under wheel */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 w-[72%] h-5 rounded-[100%]"
        style={{
          background: 'radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0.65) 0%, transparent 72%)',
        }}
      />

      {/* SINGLE GPU-accelerated rotating wheel layer (will-change: transform lives ONLY here!) */}
      <div
        ref={rotatorRef}
        className="wheel-rotator relative z-10 w-full h-full rounded-full"
        style={{ transform: `rotate(${rotationDeg}deg)` }}
      >
        <canvas
          ref={wheelCanvasRef}
          className="block w-full h-full rounded-full"
          aria-label={`Roda spin berisi ${participants.length} peserta`}
        />
      </div>

      {/* Stationary subtle top glass highlight dome (never redrawn) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[6%] z-15 rounded-full overflow-hidden"
      >
        <div
          className="w-full h-1/2 rounded-b-[100%]"
          style={{
            background: 'linear-gradient(180deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0) 85%)',
          }}
        />
      </div>

      {/* Marquee Bulbs — strictly 2 CSS groups alternating when idle, STOPPED during spin! */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-20 rounded-full ${
          isSpinningVisual ? 'bulbs-paused' : ''
        }`}
      >
        <div className="bulb-group-odd absolute inset-0">
          {BULB_ODD_COORDS.map((b, idx) => (
            <span
              key={idx}
              className="absolute w-[9px] h-[9px] sm:w-[10px] sm:h-[10px] -ml-[4.5px] -mt-[4.5px] sm:-ml-[5px] sm:-mt-[5px] rounded-full"
              style={{
                left: b.left,
                top: b.top,
                background: '#FEF08A',
              }}
            />
          ))}
        </div>
        <div className="bulb-group-even absolute inset-0">
          {BULB_EVEN_COORDS.map((b, idx) => (
            <span
              key={idx}
              className="absolute w-[9px] h-[9px] sm:w-[10px] sm:h-[10px] -ml-[4.5px] -mt-[4.5px] sm:-ml-[5px] sm:-mt-[5px] rounded-full"
              style={{
                left: b.left,
                top: b.top,
                background: '#93C5FD',
              }}
            />
          ))}
        </div>
      </div>

      {/* Stationary Layered 3D Center Machine Hub Button */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute z-25 w-[21%] h-[21%] min-w-[60px] min-h-[60px] max-w-[78px] max-h-[78px] rounded-full flex items-center justify-center"
        style={{
          background: 'linear-gradient(145deg, #FEF08A 0%, #D97706 55%, #78350F 100%)',
          boxShadow: '0 4px 10px rgba(0, 0, 0, 0.55)',
          padding: '4px',
        }}
      >
        <div
          className="w-full h-full rounded-full flex items-center justify-center"
          style={{
            background: '#090F1E',
            padding: '3px',
          }}
        >
          <div
            className="w-full h-full rounded-full flex items-center justify-center"
            style={{
              background:
                participants.length === 0
                  ? 'radial-gradient(circle at 32% 28%, #475569 0%, #1E293B 68%, #020617 100%)'
                  : 'radial-gradient(circle at 32% 28%, #FF99AA 0%, #FF2E4C 36%, #991B1B 84%, #450A0A 100%)',
            }}
          >
            <span className="text-[12px] font-bold text-white tracking-wide leading-none">
              {participants.length === 0 ? 'Kosong' : 'Lucky'}
            </span>
          </div>
        </div>
      </div>

      {/* One-shot winner flash ring */}
      {flashKey > 0 && (
        <div
          key={flashKey}
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 z-25 rounded-full border-4 border-[#FEF08A] animate-winner-flash"
        />
      )}

      {/* 3D Sculpted Gold Triangle Pointer at 12 o'clock */}
      <div
        className="absolute -top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-none"
        aria-hidden="true"
      >
        <svg width="38" height="44" viewBox="0 0 44 52" fill="none">
          <defs>
            <linearGradient id="ptr-gold-l" x1="6" y1="6" x2="22" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF9C3" />
              <stop offset="45%" stopColor="#FACC15" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
            <linearGradient id="ptr-gold-r" x1="38" y1="6" x2="22" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#78350F" />
            </linearGradient>
          </defs>
          <path
            d="M22 49L4.5 14C2.4 9.6 5.6 4 10.6 4H33.4C38.4 4 41.6 9.6 39.5 14L22 49Z"
            fill="#451A03"
          />
          <path d="M22 45L8.2 15.5C6.8 12.6 8.9 7.5 12.2 7.5H22V45Z" fill="url(#ptr-gold-l)" />
          <path d="M22 45L35.8 15.5C37.2 12.6 35.1 7.5 31.8 7.5H22V45Z" fill="url(#ptr-gold-r)" />
          <circle cx="22" cy="14.5" r="5.5" fill="#FF2E4C" stroke="#FEF08A" strokeWidth="2.2" />
          <circle cx="20.4" cy="13" r="1.8" fill="#FFFFFF" opacity="0.9" />
        </svg>
      </div>
    </div>
  );
});
