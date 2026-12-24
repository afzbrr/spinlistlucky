import { memo, useEffect, useRef } from 'react';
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

export const SpinWheel = memo(function SpinWheel({
  participants,
  rotationDeg,
  targetRotationDeg,
  spinTriggerKey,
  durationMs = 5200,
  muted,
  onSpinComplete,
}: SpinWheelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const cacheKeyRef = useRef<string>('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef<HTMLDivElement | null>(null);
  const currentAngleRef = useRef<number>(rotationDeg);
  const animFrameRef = useRef<number | null>(null);
  const lastSliceRef = useRef<number>(-1);
  const kickTimeoutRef = useRef<number | null>(null);
  const onSpinCompleteRef = useRef(onSpinComplete);
  const mutedRef = useRef(muted);
  const participantsRef = useRef(participants);

  onSpinCompleteRef.current = onSpinComplete;
  mutedRef.current = muted;
  participantsRef.current = participants;

  const setPointerAngle = (deg: number) => {
    const el = pointerRef.current;
    if (!el) return;
    el.style.transform = `translateX(-50%) rotate(${deg}deg)`;
  };

  // Pre-render the static wheel bitmap once per participant/size change
  // so every animation frame only rotates & blits a single cached image (60fps even with 300 names)
  const ensureWheelCache = (cssSize: number, dpr: number, list: ParticipantData[]): HTMLCanvasElement | null => {
    const pixelSize = Math.round(cssSize * dpr);
    const listSig =
      list.length === 0
        ? 'empty'
        : `${list.length}:${list.map((p) => `${p.id}|${p.name}`).join(',')}`;
    const key = `${pixelSize}:${dpr}:${listSig}`;

    if (offscreenRef.current && cacheKeyRef.current === key) {
      return offscreenRef.current;
    }

    const off = offscreenRef.current ?? document.createElement('canvas');
    offscreenRef.current = off;
    if (off.width !== pixelSize || off.height !== pixelSize) {
      off.width = pixelSize;
      off.height = pixelSize;
    }
    cacheKeyRef.current = key;

    const ctx = off.getContext('2d');
    if (!ctx) return null;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pixelSize, pixelSize);
    ctx.scale(dpr, dpr);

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

    const count = list.length;

    if (count === 0) {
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
      ctx.restore();
      return off;
    }

    const sliceRad = (Math.PI * 2) / count;
    const baseRad = -Math.PI / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(baseRad);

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
    } else if (count <= 80) {
      fontSize = 8.5;
      maxChars = 6;
    } else {
      fontSize = 7;
      maxChars = 5;
    }

    const strokeW = count > 80 ? 0.5 : count > 40 ? 0.75 : 2;
    const skipLabels = count > 180;
    ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = count === 1 ? 'center' : 'right';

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
        ctx.lineWidth = strokeW;
        ctx.strokeStyle = '#0B0E17';
        ctx.stroke();
      }

      if (!skipLabels) {
        ctx.save();
        ctx.rotate(mid);
        ctx.fillStyle = getContrastText(color);
        const label = truncateLabel(list[i].name, maxChars);
        if (count === 1) {
          ctx.fillText(label, wheelRadius * 0.52, 0);
        } else {
          ctx.fillText(label, wheelRadius - 14, 0);
        }
        ctx.restore();
      }
    }

    // Perimeter pegs at each slice boundary
    if (count <= 60) {
      const pegRadius = count > 28 ? 2 : 3.2;
      ctx.fillStyle = '#F4F5F7';
      for (let i = 0; i < count; i++) {
        const pegAngle = i * sliceRad;
        const px = Math.cos(pegAngle) * (outerRadius - 4);
        const py = Math.sin(pegAngle) * (outerRadius - 4);
        ctx.beginPath();
        ctx.arc(px, py, pegRadius, 0, Math.PI * 2);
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

    ctx.restore();
    return off;
  };

  const drawFrame = (angleDeg: number) => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const measuredWidth = container.clientWidth;
    if (measuredWidth <= 0) return;

    const cssSize = Math.min(measuredWidth, 440);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelSize = Math.round(cssSize * dpr);

    if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
      canvas.width = pixelSize;
      canvas.height = pixelSize;
    }

    const list = participantsRef.current;
    const cache = ensureWheelCache(cssSize, dpr, list);
    const ctx = canvas.getContext('2d');
    if (!ctx || !cache) return;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pixelSize, pixelSize);
    ctx.scale(dpr, dpr);

    const cx = cssSize / 2;
    const cy = cssSize / 2;

    // Single GPU-friendly rotated image blit
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((angleDeg * Math.PI) / 180);
    ctx.drawImage(cache, -cx, -cy, cssSize, cssSize);
    ctx.restore();

    // Static center hub cap
    if (list.length === 0) {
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
    } else {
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
    }

    ctx.restore();
  };

  const drawFrameRef = useRef(drawFrame);
  drawFrameRef.current = drawFrame;

  // Redraw when participants or resting rotation changes
  useEffect(() => {
    drawFrameRef.current(currentAngleRef.current);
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
        drawFrameRef.current(currentAngleRef.current);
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
      drawFrameRef.current(rotationDeg);
      return;
    }

    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
    }

    const startAngle = currentAngleRef.current;
    const endAngle = targetRotationDeg;
    const startTime = performance.now();
    const spinCount = Math.max(1, participantsRef.current.length);
    const sliceDeg = 360 / spinCount;
    lastSliceRef.current = Math.floor((((startAngle % 360) + 360) % 360) / sliceDeg);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      currentAngleRef.current = endAngle;
      drawFrameRef.current(endAngle);
      onSpinCompleteRef.current();
      return;
    }

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = easeOutQuint(progress);
      const angle = startAngle + (endAngle - startAngle) * eased;

      currentAngleRef.current = angle;
      drawFrameRef.current(angle);

      if (spinCount > 1) {
        const normalized = ((angle % 360) + 360) % 360;
        const currentSlice = Math.floor(normalized / sliceDeg);
        if (currentSlice !== lastSliceRef.current) {
          lastSliceRef.current = currentSlice;
          playTickSound(mutedRef.current);
          setPointerAngle(-16);
          if (kickTimeoutRef.current !== null) {
            window.clearTimeout(kickTimeoutRef.current);
          }
          kickTimeoutRef.current = window.setTimeout(() => {
            setPointerAngle(0);
          }, 55);
        }
      }

      if (progress < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        animFrameRef.current = null;
        currentAngleRef.current = endAngle;
        drawFrameRef.current(endAngle);
        setPointerAngle(0);
        onSpinCompleteRef.current();
      }
    };

    animFrameRef.current = requestAnimationFrame(step);

    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      if (kickTimeoutRef.current !== null) {
        window.clearTimeout(kickTimeoutRef.current);
        kickTimeoutRef.current = null;
      }
    };
  }, [spinTriggerKey, targetRotationDeg, durationMs]);

  return (
    <div ref={containerRef} className="relative w-full max-w-[440px] mx-auto aspect-square flex items-center justify-center select-none">
      {/* Top 12 o'clock pointer (animated directly via DOM ref for zero React re-renders) */}
      <div
        ref={pointerRef}
        className="absolute -top-1 left-1/2 z-20 pointer-events-none origin-top transition-transform duration-75"
        style={{ transform: 'translateX(-50%) rotate(0deg)' }}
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
});
