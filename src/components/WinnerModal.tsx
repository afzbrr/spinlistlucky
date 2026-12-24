import { useEffect, useRef } from 'react';
import { RotateCw, Trash2, Trophy, X } from 'lucide-react';
import { playWinSound } from '../utils/helpers';
import { EmojiText } from './AppleEmoji';

interface WinnerModalProps {
  winnerName: string;
  winnerId: string;
  winnerOrderNumber: number;
  totalWinners: number;
  remainingSpins: number;
  canRemove: boolean;
  canSpinAgain: boolean;
  isHost?: boolean;
  muted: boolean;
  busy: boolean;
  onRemoveAndSpin: () => void;
  onSpinAgain: () => void;
  onClose: () => void;
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  alpha: number;
}

const CONFETTI_COLORS = ['#EF4444', '#DC2626', '#2563EB', '#3B82F6', '#60A5FA', '#F8FAFC'];

export function WinnerModal({
  winnerName,
  winnerId,
  winnerOrderNumber,
  totalWinners,
  remainingSpins,
  canRemove,
  canSpinAgain,
  isHost = true,
  muted,
  busy,
  onRemoveAndSpin,
  onSpinAgain,
  onClose,
}: WinnerModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    playWinSound(muted);
  }, [winnerId, winnerName, muted]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const particleCount = w < 640 ? 44 : 60;
    const particles: ConfettiParticle[] = Array.from({ length: particleCount }, () => ({
      x: w / 2 + (Math.random() - 0.5) * 180,
      y: h * 0.35 + (Math.random() - 0.5) * 60,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 12 - 4,
      size: 6 + Math.random() * 5,
      color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.25,
      alpha: 1,
    }));

    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, w, h);

      let alive = 0;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.34;
        p.vx *= 0.99;
        p.rotation += p.vRot;
        p.alpha = Math.max(0, 1 - elapsed / 2600);

        if (p.alpha > 0.02 && p.y < h + 40) {
          alive++;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.55);
          ctx.restore();
        }
      }

      if (alive > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [winnerId, winnerName]);

  const showNextPrompt = remainingSpins > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="winner-heading"
    >
      <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none z-0" aria-hidden="true" />

      <div className="relative z-10 w-full max-w-md bg-[#121726] border border-white/15 rounded-3xl p-6 sm:p-7 shadow-[0_24px_80px_rgba(0,0,0,0.7)] animate-modal-pop text-center">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Tutup"
          className="absolute top-3.5 right-3.5 w-11 h-11 rounded-2xl flex items-center justify-center text-[#9AA6BF] hover:text-[#F4F6FB] hover:bg-white/8 transition-colors cursor-pointer disabled:opacity-40"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="w-16 h-16 mx-auto rounded-2xl bg-[#EF4444]/18 text-[#F87171] flex items-center justify-center mb-4">
          <Trophy className="w-8 h-8" />
        </div>

        <p className="text-sm font-medium text-[#9AA6BF] mb-1">
          {totalWinners > 1 ? `Pemenang #${winnerOrderNumber} dari ${totalWinners}` : 'Pemenang terpilih'}
        </p>

        <h2
          id="winner-heading"
          className="text-3xl sm:text-4xl font-bold tracking-tight text-[#F4F6FB] break-words leading-tight"
          style={{ textWrap: 'balance' }}
        >
          <EmojiText text={winnerName} size={32} />
        </h2>

        <p
          className={`mt-3 mb-6 text-base font-bold ${
            showNextPrompt ? 'text-[#60A5FA]' : 'text-[#F87171]'
          }`}
        >
          {showNextPrompt
            ? `${remainingSpins}x spin lagi ya!`
            : totalWinners > 1
              ? `Semua ${totalWinners} pemenang sudah terpilih!`
              : 'Pemenang sudah terpilih!'}
        </p>

        <div className="space-y-2.5">
          {!isHost ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full h-12 px-5 rounded-2xl bg-[#2563EB] hover:bg-[#3B82F6] text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              Tutup
            </button>
          ) : showNextPrompt ? (
            <>
              {canRemove && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onRemoveAndSpin}
                  className="w-full h-14 px-5 rounded-2xl bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] text-white font-bold text-base flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-5 h-5 shrink-0" />
                  <span className="whitespace-nowrap">
                    {canSpinAgain
                      ? `Hapus & Spin Lagi (${remainingSpins}x lagi)`
                      : 'Hapus dari List'}
                  </span>
                </button>
              )}

              {canSpinAgain && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onSpinAgain}
                  className="w-full h-12 px-5 rounded-2xl bg-[#2563EB] hover:bg-[#3B82F6] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RotateCw className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">Spin Lagi (Tanpa Hapus)</span>
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="w-full h-11 px-5 rounded-2xl text-[#9AA6BF] hover:text-[#F4F6FB] hover:bg-white/6 font-medium text-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                Tutup
              </button>
            </>
          ) : (
            <>
              {canRemove && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onRemoveAndSpin}
                  className="w-full h-13 px-5 rounded-2xl bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] text-white font-bold text-base flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-5 h-5 shrink-0" />
                  <span className="whitespace-nowrap">Hapus dari List & Selesai</span>
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className={`w-full h-12 px-5 rounded-2xl font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50 ${
                  canRemove
                    ? 'bg-[#2563EB] hover:bg-[#3B82F6] text-white'
                    : 'bg-[#DC2626] hover:bg-[#EF4444] text-white'
                }`}
              >
                Selesai
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
