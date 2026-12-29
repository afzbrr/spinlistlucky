import { useEffect, useRef } from 'react';
import { Gift, RotateCw, Trash2, X } from 'lucide-react';
import { playWinSound, sanitizePrize } from '../utils/helpers';
import { EmojiText } from './AppleEmoji';
import { WebCorner } from './SpiderMark';
import { Trophy3D } from './Trophy3D';

interface WinnerModalProps {
  winnerName: string;
  winnerId: string;
  winnerOrderNumber: number;
  totalWinners: number;
  remainingSpins: number;
  prize?: string;
  canRemove: boolean;
  canSpinAgain: boolean;
  isHost?: boolean;
  muted: boolean;
  busy: boolean;
  onRemoveAndSpin: () => void;
  onSpinAgain: () => void;
  onClose: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  isCoin: boolean;
  alpha: number;
}

const CONFETTI_COLORS = ['#E62429', '#FF434D', '#1450C8', '#3B82F6', '#F8FAFC', '#FACC15'];

export function WinnerModal({
  winnerName,
  winnerId,
  winnerOrderNumber,
  totalWinners,
  remainingSpins,
  prize,
  canRemove,
  canSpinAgain,
  isHost = true,
  muted,
  busy,
  onRemoveAndSpin,
  onSpinAgain,
  onClose,
}: WinnerModalProps) {
  const cleanPrize = prize ? sanitizePrize(prize) : '';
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

    // Max 40 particles (mix of confetti strips + spinning gold coins), stops completely at 2000ms
    const count = 40;
    const particles: Particle[] = Array.from({ length: count }, (_, i) => {
      const isCoin = i % 3 === 0;
      return {
        x: w / 2 + (Math.random() - 0.5) * 180,
        y: h * 0.34 + (Math.random() - 0.5) * 60,
        vx: (Math.random() - 0.5) * 14,
        vy: -Math.random() * 12 - 5,
        size: isCoin ? 6 + Math.random() * 3.5 : 6 + Math.random() * 4,
        color: isCoin ? '#FACC15' : CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25,
        isCoin,
        alpha: 1,
      };
    });

    let rafId = 0;
    const start = performance.now();
    const MAX_DURATION_MS = 2000;

    const tick = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, w, h);

      if (elapsed >= MAX_DURATION_MS) {
        return;
      }

      const fadeAlpha = Math.max(0, 1 - elapsed / MAX_DURATION_MS);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.38;
        p.vx *= 0.99;
        p.rotation += p.vRot;

        if (p.y < h + 40) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.globalAlpha = fadeAlpha;
          if (p.isCoin) {
            const sx = Math.max(0.25, Math.abs(Math.cos(p.rotation)));
            ctx.scale(sx, 1);
            ctx.beginPath();
            ctx.arc(0, 0, p.size, 0, Math.PI * 2);
            ctx.fillStyle = '#FACC15';
            ctx.fill();
            ctx.lineWidth = 1.4;
            ctx.strokeStyle = '#B45309';
            ctx.stroke();
          } else {
            ctx.rotate(p.rotation);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.55);
          }
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [winnerId, winnerName]);

  const showNextPrompt = remainingSpins > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-glass-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="winner-heading"
    >
      <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none z-0" aria-hidden="true" />

      <div className="relative z-10 w-full max-w-md card-3d-hero rounded-3xl p-6 animate-modal-pop text-center border-[#E62429]/55 overflow-hidden">
        <WebCorner position="top-left" size={108} tint="red" />
        <WebCorner position="top-right" size={108} tint="blue" />
        <WebCorner position="bottom-left" size={78} tint="silver" />
        <WebCorner position="bottom-right" size={78} tint="silver" />

        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Tutup"
          className="absolute top-3.5 right-3.5 z-20 w-10 h-10 rounded-xl flex items-center justify-center text-[#9AA5BC] hover:text-[#EEF2F7] hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40"
        >
          <X className="w-5 h-5" />
        </button>

        {/* 3D gold trophy with static subtle halo */}
        <div className="relative z-10 w-24 h-24 mx-auto flex items-center justify-center mb-3">
          <div
            aria-hidden="true"
            className="absolute -inset-4 rounded-full winner-rays pointer-events-none"
          />
          <div className="relative z-10">
            <Trophy3D size={84} variant="gold" />
          </div>
        </div>

        <p className="relative z-10 text-[12px] font-normal text-[#FDE047] mb-1 leading-[1.5]">
          {totalWinners > 1 ? `Pemenang #${winnerOrderNumber} dari ${totalWinners}` : 'Pemenang Terpilih'}
        </p>

        <h2
          id="winner-heading"
          className="relative z-10 font-bold text-[26px] sm:text-[28px] text-[#EEF2F7] break-words leading-[1.25]"
          style={{ textWrap: 'balance' }}
        >
          <EmojiText text={winnerName} size={26} />
        </h2>

        {cleanPrize && (
          <p className="relative z-10 mt-2 inline-flex items-center justify-center gap-1.5 text-[13px] font-bold text-[#FDE047] leading-[1.4]">
            <Gift className="w-4 h-4 shrink-0" />
            <span>Hadiah: {cleanPrize}</span>
          </p>
        )}

        <p
          className={`relative z-10 mt-2 mb-5 text-[13px] font-normal leading-[1.5] ${
            showNextPrompt ? 'text-[#60A5FA]' : 'text-[#9AA5BC]'
          }`}
        >
          {showNextPrompt
            ? `${remainingSpins}x spin lagi ya!`
            : totalWinners > 1
              ? `Semua ${totalWinners} pemenang sudah terpilih.`
              : 'Selamat kepada pemenang.'}
        </p>

        <div className="space-y-2.5">
          {!isHost ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full h-12 px-5 rounded-2xl btn-3d-blue text-white text-[16px] font-bold tracking-wide cursor-pointer"
            >
              TUTUP
            </button>
          ) : showNextPrompt ? (
            <>
              {canRemove && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onRemoveAndSpin}
                  className="w-full h-12 px-5 rounded-2xl btn-3d-red text-white font-bold text-[15px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">
                    {canSpinAgain
                      ? `Hapus & Spin Lagi (${remainingSpins}x)`
                      : 'Hapus dari List'}
                  </span>
                </button>
              )}

              {canSpinAgain && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onSpinAgain}
                  className="w-full h-11 px-5 rounded-2xl btn-3d-blue text-white font-bold text-[14px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <RotateCw className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">Spin Lagi (Tanpa Hapus)</span>
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="w-full h-10 px-5 rounded-2xl text-[#9AA0B0] hover:text-[#E8EAF0] hover:bg-white/8 font-normal text-[13px] transition-colors cursor-pointer disabled:opacity-50"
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
                  className="w-full h-12 px-5 rounded-2xl btn-3d-red text-white font-bold text-[15px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">Hapus dari List & Selesai</span>
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className={`w-full h-12 px-5 rounded-2xl font-bold text-[16px] tracking-wide cursor-pointer disabled:opacity-50 ${
                  canRemove
                    ? 'btn-3d-blue text-white'
                    : 'btn-3d-red text-white'
                }`}
              >
                SELESAI
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
