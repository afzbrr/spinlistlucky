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
  { c0: '#5C080E', c1: '#E62429', c2: '#FF434D' },
  { c0: '#081845', c1: '#1450C8', c2: '#3B82F6' },
  { c0: '#4A0710', c1: '#CC1D26', c2: '#F43F5E' },
  { c0: '#0A225A', c1: '#1D4ED8', c2: '#60A5FA' },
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

      // Outer silver-white trim ring (Spider-Man web rim)
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#E2E8F0';
      ctx.stroke();

      // Inner crimson trim ring framing slices
      ctx.beginPath();
      ctx.arc(cx, cy, wheelRadius + 2, 0, Math.PI * 2);
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#E62429';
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

        // Crisp silver spider-web divider line between segments
        ctx.lineWidth = drawCount > 80 ? 0.7 : drawCount > 36 ? 1.15 : 1.9;
        ctx.strokeStyle = drawCount > 60 ? 'rgba(241, 245, 249, 0.5)' : 'rgba(241, 245, 249, 0.88)';
        ctx.stroke();

        // Subtle concentric web arcs inside each slice
        if (drawCount <= 48) {
          ctx.lineWidth = 0.85;
          ctx.strokeStyle = 'rgba(241, 245, 249, 0.22)';
          ctx.beginPath();
          ctx.arc(0, 0, wheelRadius * 0.42, start, end);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, wheelRadius * 0.7, start, end);
          ctx.stroke();
        }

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
                background: '#F8FAFC',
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
                background: '#FF3B47',
              }}
            />
          ))}
        </div>
      </div>

      {/* Stationary Movie-Grade Metallic 3D Spider Crest Center Hub (stays upright while wheel spins) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute z-25 w-[24%] h-[24%] min-w-[72px] min-h-[72px] max-w-[92px] max-h-[92px] rounded-full flex items-center justify-center"
        style={{
          background: 'conic-gradient(from 210deg, #F8FAFC 0%, #94A3B8 18%, #334155 36%, #E2E8F0 52%, #1E293B 72%, #CBD5E1 88%, #F8FAFC 100%)',
          boxShadow: '0 8px 22px rgba(0, 0, 0, 0.8), 0 0 0 1.5px rgba(255,255,255,0.18)',
          padding: '3.5px',
        }}
      >
        <div
          className="w-full h-full rounded-full flex items-center justify-center"
          style={{
            background:
              participants.length === 0
                ? 'linear-gradient(155deg, #334155 0%, #0F172A 100%)'
                : 'linear-gradient(155deg, #FF3B47 0%, #B91C1C 45%, #1E3A8A 100%)',
            padding: '2.5px',
          }}
        >
          <div className="w-full h-full rounded-full overflow-hidden bg-[#060A16] flex items-center justify-center">
            <svg viewBox="0 0 120 120" className="w-full h-full" fill="none">
              <defs>
                <radialGradient id="sp-core-bg" cx="50%" cy="38%" r="65%">
                  <stop offset="0%" stopColor={participants.length === 0 ? '#1E293B' : '#7F1D1D'} />
                  <stop offset="48%" stopColor="#0C142B" />
                  <stop offset="100%" stopColor="#030611" />
                </radialGradient>
                <linearGradient id="sp-metal-red-l" x1="25" y1="20" x2="60" y2="95" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FF5A63" />
                  <stop offset="45%" stopColor="#E62429" />
                  <stop offset="100%" stopColor="#7F1D1D" />
                </linearGradient>
                <linearGradient id="sp-metal-red-r" x1="95" y1="20" x2="60" y2="95" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#DC2626" />
                  <stop offset="55%" stopColor="#991B1B" />
                  <stop offset="100%" stopColor="#450A0A" />
                </linearGradient>
                <linearGradient id="sp-chrome" x1="20" y1="15" x2="100" y2="105" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="30%" stopColor="#CBD5E1" />
                  <stop offset="65%" stopColor="#64748B" />
                  <stop offset="100%" stopColor="#E2E8F0" />
                </linearGradient>
                <linearGradient id="sp-glass" x1="60" y1="0" x2="60" y2="62" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                </linearGradient>
              </defs>

              {/* Recessed midnight carbon dial */}
              <circle cx="60" cy="60" r="60" fill="url(#sp-core-bg)" />

              {/* Precision micro-engraved spider web grid */}
              <g stroke="#CBD5E1" strokeWidth="0.65" opacity="0.22">
                <line x1="60" y1="0" x2="60" y2="120" />
                <line x1="0" y1="60" x2="120" y2="60" />
                <line x1="17" y1="17" x2="103" y2="103" />
                <line x1="103" y1="17" x2="17" y2="103" />
                <line x1="60" y1="60" x2="36" y2="4" />
                <line x1="60" y1="60" x2="84" y2="4" />
                <line x1="60" y1="60" x2="116" y2="36" />
                <line x1="60" y1="60" x2="116" y2="84" />
                <line x1="60" y1="60" x2="84" y2="116" />
                <line x1="60" y1="60" x2="36" y2="116" />
                <line x1="60" y1="60" x2="4" y2="84" />
                <line x1="60" y1="60" x2="4" y2="36" />
                <circle cx="60" cy="60" r="22" />
                <circle cx="60" cy="60" r="36" />
                <circle cx="60" cy="60" r="50" />
              </g>

              {/* Outer brushed-chrome bezel ticks */}
              <g stroke="#E2E8F0" strokeWidth="1.4" opacity="0.55" strokeLinecap="round">
                <line x1="60" y1="4" x2="60" y2="8" />
                <line x1="60" y1="112" x2="60" y2="116" />
                <line x1="4" y1="60" x2="8" y2="60" />
                <line x1="112" y1="60" x2="116" y2="60" />
              </g>

              {/* Razor-Sharp Cinematic Metallic Spider Crest */}
              <g stroke="#030712" strokeWidth="1.2" strokeLinejoin="round">
                {/* Left upper swept-back blade legs */}
                <path d="M55 48 L39 36 L31 15 L36 33 L53 45 Z" fill="url(#sp-chrome)" />
                <path d="M53 53 L28 45 L16 26 L31 41 L52 49 Z" fill="url(#sp-chrome)" />
                {/* Left lower swept blade legs */}
                <path d="M52 59 L28 67 L17 89 L32 71 L53 63 Z" fill="url(#sp-chrome)" />
                <path d="M55 66 L39 81 L32 104 L43 84 L57 70 Z" fill="url(#sp-chrome)" />

                {/* Right upper swept-back blade legs */}
                <path d="M65 48 L81 36 L89 15 L84 33 L67 45 Z" fill="url(#sp-chrome)" />
                <path d="M67 53 L92 45 L104 26 L89 41 L68 49 Z" fill="url(#sp-chrome)" />
                {/* Right lower swept blade legs */}
                <path d="M68 59 L92 67 L103 89 L88 71 L67 63 Z" fill="url(#sp-chrome)" />
                <path d="M65 66 L81 81 L88 104 L77 84 L63 70 Z" fill="url(#sp-chrome)" />

                {/* Faceted 3D Crimson Armored Spider Thorax & Abdomen */}
                {/* Head/Thorax left & right facets */}
                <path d="M60 36 L52 45 L53 56 L60 59 Z" fill="url(#sp-metal-red-l)" />
                <path d="M60 36 L68 45 L67 56 L60 59 Z" fill="url(#sp-metal-red-r)" />
                {/* Mandible fangs */}
                <path d="M56 38 L53 31 L59 37 Z" fill="#F8FAFC" />
                <path d="M64 38 L67 31 L61 37 Z" fill="#CBD5E1" />
                {/* Abdomen left & right diamond facets */}
                <path d="M60 61 L51 67 L54 81 L60 90 Z" fill="url(#sp-metal-red-l)" />
                <path d="M60 61 L69 67 L66 81 L60 90 Z" fill="url(#sp-metal-red-r)" />
                {/* Sharp center metallic ridge highlight */}
                <path d="M60 38 L60 88" stroke="#FFFFFF" strokeWidth="0.9" opacity="0.55" />
              </g>

              {/* Subtle royal-blue inner rim arc */}
              <circle cx="60" cy="60" r="56.5" stroke="#3B82F6" strokeWidth="1" opacity="0.38" />

              {/* Curved sapphire glass dome reflection */}
              <path d="M8 52 C14 18 42 4 60 4 C78 4 106 18 112 52 C92 40 76 36 60 36 C44 36 28 40 8 52 Z" fill="url(#sp-glass)" />
            </svg>
          </div>
        </div>
      </div>

      {/* One-shot winner flash ring */}
      {flashKey > 0 && (
        <div
          key={flashKey}
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 z-25 rounded-full border-4 border-[#F8FAFC] animate-winner-flash"
        />
      )}

      {/* Sleek Armored Chrome & Crimson Fang Pointer at 12 o'clock */}
      <div
        className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-30 pointer-events-none"
        aria-hidden="true"
      >
        <svg width="42" height="50" viewBox="0 0 48 58" fill="none">
          <defs>
            <linearGradient id="ptr-chrome-frame" x1="24" y1="2" x2="24" y2="56" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="48%" stopColor="#94A3B8" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
            <linearGradient id="ptr-crimson-l" x1="8" y1="8" x2="24" y2="52" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF5A63" />
              <stop offset="50%" stopColor="#E62429" />
              <stop offset="100%" stopColor="#7F1D1D" />
            </linearGradient>
            <linearGradient id="ptr-crimson-r" x1="40" y1="8" x2="24" y2="52" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#B91C1C" />
              <stop offset="100%" stopColor="#450A0A" />
            </linearGradient>
          </defs>
          {/* Metallic spearhead bezel */}
          <path
            d="M24 55 L5 13 L15 4 H33 L43 13 L24 55 Z"
            fill="url(#ptr-chrome-frame)"
            stroke="#030712"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Left crimson facet */}
          <path d="M24 49 L9.5 14 L16.5 7.5 H24 V49 Z" fill="url(#ptr-crimson-l)" />
          {/* Right crimson facet */}
          <path d="M24 49 L38.5 14 L31.5 7.5 H24 V49 Z" fill="url(#ptr-crimson-r)" />
          {/* Center glowing spine ridge */}
          <path d="M24 7.5 L24 49" stroke="#FFFFFF" strokeWidth="1.1" opacity="0.65" />
          {/* Top royal-blue rivet core */}
          <polygon points="24,10 29,15 24,20 19,15" fill="#0B1120" stroke="#E2E8F0" strokeWidth="1.3" />
          <polygon points="24,12.2 26.8,15 24,17.8 21.2,15" fill="#3B82F6" />
        </svg>
      </div>
    </div>
  );
});
