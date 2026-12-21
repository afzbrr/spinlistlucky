import { useEffect, useRef, useState } from 'react';
import type { ParticipantData } from '../types';
import { getContrastText, playTickSound, WHEEL_SLICE_COLORS } from '../utils/helpers';

export interface SpinWheelProps {
  participants: ParticipantData[];
  rotationDeg: number;
  targetRotationDeg: number;
  spinTriggerKey: number;
  durationMs?: number;
  muted: boolean;
  onSpinComplete: () => void;
}

function easeOutQuint(t: number): number {
  return 1 - Math.pow(1 - t, 5);
}

function truncateLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(1, maxChars - 1))}…`;
}

export function SpinWheel({
  participants,
  rotationDeg,
  targetRotationDeg,
  spinTriggerKey,
  durationMs = 5200,
  muted,
  onSpinComplete,
}: SpinWheelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const currentAngleRef = useRef<number>(rotationDeg);
  const animFrameRef = useRef<number | null>(null);
  const lastSliceRef = useRef<number>(-1);
  const [pointerKick, setPointerKick] = useState(0);
  const kickTimeoutRef = useRef<number | null>(null);
  const onSpinCompleteRef = useRef(onSpinComplete);
  const mutedRef = useRef(muted);

  onSpinCompleteRef.current = onSpinComplete;
  mutedRef.current = muted;

  const drawWheel = (angleDeg: number) => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const measuredWidth = container.clientWidth;
    if (measuredWidth <= 0) return;

    const cssSize = Math.min(measuredWidth, 440);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const pixelSize = Math.round(cssSize * dpr);

    if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
      canvas.width = pixelSize;
      canvas.height = pixelSize;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssSize, cssSize);

    const cx = cssSize / 2;
    const cy = cssSize / 2;
    const outerRadius = cssSize / 2 - 10;
    const wheelRadius = outerRadius - 8;

    // Outer metallic rim
    ctx.beginPath();
    ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#1A2135';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.45)';
    ctx.stroke();

    const count = participants.length;

    if (count === 0) {
      // Clean empty red-blue studio wheel
      const segments = 8;
      const step = (Math.PI * 2) / segments;
      for (let i = 0; i < segments; i++) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, wheelRadius, i * step, (i + 1) * step);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? 'rgba(220, 38, 38, 0.22)' : 'rgba(37, 99, 235, 0.24)';
        ctx.fill();
        ctx.strokeStyle = '#0B0E17';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(cx, cy, 34, 0, Math.PI * 2);
      ctx.fillStyle = '#0B0E17';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#3B82F6';
      ctx.stroke();

      ctx.fillStyle = '#F4F6FB';
      ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Kosong', cx, cy);

      ctx.restore();
      return;
    }

    const sliceRad = (Math.PI * 2) / count;
    const baseRad = ((angleDeg - 90) * Math.PI) / 180;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(baseRad);

    for (let i = 0; i < count; i++) {
      const start = i * sliceRad;
      const end = start + sliceRad;
      const mid = start + sliceRad / 2;
      const color = WHEEL_SLICE_COLORS[i % WHEEL_SLICE_COLORS.length];

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, wheelRadius, start, end);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      if (count > 1) {
        ctx.lineWidth = count > 40 ? 0.75 : 2;
        ctx.strokeStyle = '#0B0E17';
        ctx.stroke();
      }

      // Draw name label radially
      ctx.save();
      ctx.rotate(mid);

      const textColor = getContrastText(color);
      ctx.fillStyle = textColor;
      ctx.textBaseline = 'middle';

      let fontSize = 15;
      let maxChars = 16;
      if (count <= 4) {
        fontSize = 17;
        maxChars = 18;
      } else if (count <= 8) {
        fontSize = 15;
        maxChars = 15;
      } else if (count <= 14) {
        fontSize = 13;
        maxChars = 13;
      } else if (count <= 24) {
        fontSize = 11.5;
        maxChars = 11;
      } else if (count <= 40) {
        fontSize = 10;
        maxChars = 9;
      } else {
        fontSize = 8.5;
        maxChars = 6;
      }

      const label = truncateLabel(participants[i].name, maxChars);
      ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;

      if (count === 1) {
        ctx.textAlign = 'center';
        ctx.fillText(label, wheelRadius * 0.52, 0);
      } else {
        ctx.textAlign = 'right';
        ctx.fillText(label, wheelRadius - 14, 0);
      }
      ctx.restore();
    }

    // Perimeter pegs at each slice boundary
    if (count <= 60) {
      for (let i = 0; i < count; i++) {
        const pegAngle = i * sliceRad;
        const px = Math.cos(pegAngle) * (outerRadius - 4);
        const py = Math.sin(pegAngle) * (outerRadius - 4);
        ctx.beginPath();
        ctx.arc(px, py, count > 28 ? 2 : 3.2, 0, Math.PI * 2);
        ctx.fillStyle = '#F4F5F7';
        ctx.fill();
      }
    }

    ctx.restore();

    // Inner subtle ring
    ctx.beginPath();
    ctx.arc(cx, cy, wheelRadius, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.stroke();

    // Center hub cap
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(22, cssSize * 0.072), 0, Math.PI * 2);
    ctx.fillStyle = '#0B0E17';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#3B82F6';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(8, cssSize * 0.025), 0, Math.PI * 2);
    ctx.fillStyle = '#EF4444';
    ctx.fill();

    ctx.restore();
  };

  const drawWheelRef = useRef(drawWheel);
  drawWheelRef.current = drawWheel;

  // Redraw when participants or resting rotation changes
  useEffect(() => {
    drawWheelRef.current(currentAngleRef.current);
  }, [participants, rotationDeg]);

  // Attach ResizeObserver once to keep wheel crisp on mobile tab switch or resize
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let rafId: number | null = null;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || entry.contentRect.width <= 0) return;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      rafId = requestAnimationFrame(() => {
        rafId = null;
        drawWheelRef.current(currentAngleRef.current);
      });
    });

    observer.observe(el);
    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      observer.disconnect();
    };
  }, []);

  // Trigger smooth spin animation when spinTriggerKey increments
  useEffect(() => {
    if (spinTriggerKey === 0) {
      currentAngleRef.current = rotationDeg;
      drawWheel(rotationDeg);
      return;
    }

    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
    }

    const startAngle = currentAngleRef.current;
    const endAngle = targetRotationDeg;
    const startTime = performance.now();
    const sliceDeg = participants.length > 0 ? 360 / participants.length : 360;
    lastSliceRef.current = Math.floor((((startAngle % 360) + 360) % 360) / sliceDeg);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      currentAngleRef.current = endAngle;
      drawWheel(endAngle);
      onSpinCompleteRef.current();
      return;
    }

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = easeOutQuint(progress);
      const angle = startAngle + (endAngle - startAngle) * eased;

      currentAngleRef.current = angle;
      drawWheel(angle);

      if (participants.length > 1) {
        const normalized = ((angle % 360) + 360) % 360;
        const currentSlice = Math.floor(normalized / sliceDeg);
        if (currentSlice !== lastSliceRef.current) {
          lastSliceRef.current = currentSlice;
          playTickSound(mutedRef.current);
          setPointerKick(-16);
          if (kickTimeoutRef.current !== null) {
            window.clearTimeout(kickTimeoutRef.current);
          }
          kickTimeoutRef.current = window.setTimeout(() => {
            setPointerKick(0);
          }, 55);
        }
      }

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        animFrameRef.current = null;
        currentAngleRef.current = endAngle;
        drawWheel(endAngle);
        setPointerKick(0);
        onSpinCompleteRef.current();
      }
    };

    animFrameRef.current = requestAnimationFrame(step);

    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
      if (kickTimeoutRef.current !== null) {
        window.clearTimeout(kickTimeoutRef.current);
      }
    };
  }, [spinTriggerKey, targetRotationDeg, durationMs]);

  return (
    <div ref={containerRef} className="relative w-full max-w-[440px] mx-auto aspect-square flex items-center justify-center select-none">
      {/* Top 12 o'clock pointer */}
      <div
        className="absolute -top-1 left-1/2 -translate-x-1/2 z-20 pointer-events-none origin-top transition-transform duration-75"
        style={{ transform: `translateX(-50%) rotate(${pointerKick}deg)` }}
        aria-hidden="true"
      >
        <svg width="36" height="44" viewBox="0 0 36 44" fill="none" className="drop-shadow-[0_6px_12px_rgba(0,0,0,0.7)]">
          <path
            d="M18 42L4.5 14C2.6 10.1 5.4 5.5 9.8 5.5H26.2C30.6 5.5 33.4 10.1 31.5 14L18 42Z"
            fill="#EF4444"
            stroke="#F4F6FB"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="14" r="4" fill="#2563EB" />
        </svg>
      </div>

      <canvas
        ref={canvasRef}
        className="block w-full h-full rounded-full drop-shadow-[0_20px_48px_rgba(0,0,0,0.55)]"
        aria-label={`Roda spin berisi ${participants.length} peserta`}
      />
    </div>
  );
}
