import { useState } from 'react';
import { ArrowRight, Check, Copy, Pencil, Share2, X } from 'lucide-react';
import {
  buildShareMessage,
  copyTextToClipboard,
  getSavedPublicWebUrl,
  savePublicWebUrl,
} from '../utils/helpers';

interface ShareRoomModalProps {
  roomTitle: string;
  roomId: string;
  roomCode: string;
  maxParticipants: number;
  justCreated?: boolean;
  onEnterRoom?: () => void;
  onClose: () => void;
}

export function ShareRoomModal({
  roomTitle,
  roomCode,
  maxParticipants,
  justCreated = false,
  onEnterRoom,
  onClose,
}: ShareRoomModalProps) {
  const [webUrl, setWebUrl] = useState<string>(() => getSavedPublicWebUrl());
  const [editingUrl, setEditingUrl] = useState(false);
  const [draftUrl, setDraftUrl] = useState<string>(webUrl);
  const [copied, setCopied] = useState(false);
  const [sharedDone, setSharedDone] = useState(false);

  const shareText = buildShareMessage({
    roomTitle,
    roomCode,
    maxParticipants,
    webUrl,
  });

  const handleSaveUrl = () => {
    const cleaned = draftUrl.trim();
    if (!cleaned) {
      setEditingUrl(false);
      return;
    }
    const saved = savePublicWebUrl(cleaned);
    setWebUrl(saved);
    setDraftUrl(saved);
    setEditingUrl(false);
  };

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(shareText);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleShare = async () => {
    // Always copy to clipboard first so user has it ready even if share dialog is cancelled
    const copied = await copyTextToClipboard(shareText);

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `SPIN LIST LUCKY - ${roomTitle}`,
          text: shareText,
        });
        setSharedDone(true);
        window.setTimeout(() => setSharedDone(false), 2500);
        return;
      } catch {
        // User cancelled or share failed; fall back to clipboard feedback
      }
    }

    if (copied) {
      setSharedDone(true);
      window.setTimeout(() => setSharedDone(false), 2500);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-room-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !justCreated) onClose();
      }}
    >
      <div className="relative w-full max-w-md max-h-[90dvh] overflow-y-auto custom-scroll bg-[#121726] border border-white/14 rounded-3xl p-6 space-y-5 shadow-[0_24px_80px_rgba(0,0,0,0.7)] animate-modal-pop">
        {!justCreated && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="absolute top-3.5 right-3.5 w-11 h-11 rounded-2xl flex items-center justify-center text-[#9AA6BF] hover:text-[#F4F6FB] hover:bg-white/8 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        <div className="space-y-1 pr-10">
          <p className="text-xs font-semibold text-[#60A5FA]">
            {justCreated ? 'Room berhasil dibuat' : 'Bagikan room spin'}
          </p>
          <h2 id="share-room-title" className="font-display text-2xl font-bold text-[#F4F6FB] break-words">
            {roomTitle}
          </h2>
          <p className="text-xs text-[#9AA6BF]">
            Maksimal {maxParticipants} peserta
          </p>
        </div>

        {/* 4-digit Room Code */}
        <div className="bg-[#0B0E17] border border-white/10 rounded-2xl p-4 text-center space-y-0.5">
          <p className="text-xs text-[#9AA6BF]">Kode Room</p>
          <p className="font-mono tabular-nums text-4xl font-bold tracking-[0.22em] text-[#F4F6FB] pl-[0.22em]">
            {roomCode}
          </p>
        </div>

        {/* Editable Vercel Web URL */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#9AA6BF]">Link web untuk dibagikan</span>
            {!editingUrl && (
              <button
                type="button"
                onClick={() => {
                  setDraftUrl(webUrl);
                  setEditingUrl(true);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                <span>Ubah link</span>
              </button>
            )}
          </div>

          {editingUrl ? (
            <div className="flex gap-2">
              <input
                type="url"
                value={draftUrl}
                onChange={(e) => setDraftUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveUrl();
                }}
                placeholder="https://nama-web.vercel.app"
                aria-label="Link web Vercel"
                className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-[#0B0E17] border border-[#3B82F6] text-xs font-mono text-[#F4F6FB] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveUrl}
                className="h-11 px-4 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs font-bold shrink-0 cursor-pointer"
              >
                Simpan
              </button>
            </div>
          ) : (
            <p className="px-3 py-2.5 rounded-xl bg-[#0B0E17] border border-white/8 text-xs font-mono text-[#60A5FA] truncate">
              {webUrl}
            </p>
          )}
        </div>

        {/* Tutorial & Share Message Preview */}
        <div className="bg-[#0B0E17] border border-white/10 rounded-2xl p-4 space-y-2.5">
          <p className="text-xs font-semibold text-[#F4F6FB]">Cara masuk untuk peserta:</p>
          <ol className="text-xs text-[#CBD5E1] space-y-1.5 list-decimal list-inside leading-relaxed">
            <li>
              Buka web <span className="font-mono text-[#60A5FA] break-all">{webUrl}</span>
            </li>
            <li>
              Pilih tombol <span className="font-semibold text-[#F4F6FB]">DAFTAR SPIN</span>
            </li>
            <li>
              Masukkan kode room:{' '}
              <span className="font-mono font-bold text-[#F87171]">{roomCode}</span>
            </li>
            <li>
              Ketik nama kamu lalu klik <span className="font-semibold text-[#F4F6FB]">Masuk List</span>
            </li>
          </ol>
        </div>

        {/* Copy & Share actions (both include link + code + tutorial) */}
        <div className="space-y-2.5 pt-1">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="h-13 rounded-2xl bg-[#1A2135] hover:bg-[#222B44] border border-white/12 text-[#F4F6FB] font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-[#60A5FA]" />
                  <span>Disalin!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Salin</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              className={`h-13 rounded-2xl text-white font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                sharedDone
                  ? 'bg-[#1D4ED8]'
                  : 'bg-[#2563EB] hover:bg-[#3B82F6] active:bg-[#1D4ED8]'
              }`}
            >
              {sharedDone ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Dibagikan!</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4" />
                  <span>Bagikan</span>
                </>
              )}
            </button>
          </div>

          {justCreated && onEnterRoom ? (
            <button
              type="button"
              onClick={onEnterRoom}
              className="w-full h-13 rounded-2xl bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] text-white font-display font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Masuk ke Room</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full h-11 rounded-2xl text-[#9AA6BF] hover:text-[#F4F6FB] hover:bg-white/6 font-medium text-sm transition-colors cursor-pointer"
            >
              Tutup
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
