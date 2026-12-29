import { useState } from 'react';
import { ArrowRight, Check, Copy, Link2, Pencil, Share2, X } from 'lucide-react';
import {
  buildDirectRoomUrl,
  buildShareMessage,
  copyTextToClipboard,
  formatDurationLabel,
  getSavedPublicWebUrl,
  sanitizePrize,
  savePublicWebUrl,
} from '../utils/helpers';
import { SpiderEmblem, WebCorner } from './SpiderMark';

interface ShareRoomModalProps {
  roomTitle: string;
  roomId: string;
  roomCode: string;
  maxParticipants: number;
  durationSeconds?: number;
  prize?: string;
  justCreated?: boolean;
  onEnterRoom?: () => void;
  onClose: () => void;
}

export function ShareRoomModal({
  roomTitle,
  roomId,
  maxParticipants,
  durationSeconds,
  prize,
  justCreated = false,
  onEnterRoom,
  onClose,
}: ShareRoomModalProps) {
  const [webUrl, setWebUrl] = useState<string>(() => getSavedPublicWebUrl());
  const [editingUrl, setEditingUrl] = useState(false);
  const [draftUrl, setDraftUrl] = useState<string>(webUrl);
  const [copied, setCopied] = useState(false);
  const [sharedDone, setSharedDone] = useState(false);

  const cleanPrize = prize ? sanitizePrize(prize) : '';
  const directRoomUrl = buildDirectRoomUrl(webUrl, roomId);
  const shareText = buildShareMessage({
    roomTitle,
    roomId,
    maxParticipants,
    durationSeconds,
    prize: cleanPrize,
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
    const ok = await copyTextToClipboard(shareText);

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

    if (ok) {
      setSharedDone(true);
      window.setTimeout(() => setSharedDone(false), 2500);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-glass-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-room-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !justCreated) onClose();
      }}
    >
      <div className="relative flex flex-col w-full max-w-md max-h-[90dvh] overflow-hidden card-3d-hero rounded-3xl animate-modal-pop">
        <WebCorner position="top-right" size={96} tint="silver" />
        <WebCorner position="bottom-left" size={76} tint="red" />
        {!justCreated && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="absolute top-3 right-3 z-20 w-9 h-9 rounded-xl flex items-center justify-center text-[#9AA6BF] hover:text-[#F4F6FB] hover:bg-white/8 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        {/* Scrollable compact info body */}
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto custom-scroll p-4 pb-3 space-y-2.5">
          <div className="space-y-0.5 pr-9">
            <p className="inline-flex items-center gap-1.5 text-[11.5px] font-normal text-[#FF4D57]">
              <SpiderEmblem size={13} color="#FF4D57" />
              <span>{justCreated ? 'Room berhasil dibuat' : 'Bagikan room spin'}</span>
            </p>
            <h2 id="share-room-title" className="text-[18px] font-bold text-[#EEF2F7] break-words leading-[1.25]">
              {roomTitle}
            </h2>
            <p className="text-[11.5px] font-normal text-[#9AA5BC] leading-snug">
              Maks. {maxParticipants} peserta
              {typeof durationSeconds === 'number' && durationSeconds > 0
                ? ` · Waktu daftar ${formatDurationLabel(durationSeconds)}`
                : ''}
            </p>
            {cleanPrize && (
              <p className="text-[12.5px] font-bold text-[#FDE047] leading-snug">
                Hadiah: {cleanPrize}
              </p>
            )}
          </div>

          {/* Direct clickable Room Link */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#9AA6BF]">
                <Link2 className="w-3.5 h-3.5" />
                <span>Link room</span>
              </span>
              {!editingUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftUrl(webUrl);
                    setEditingUrl(true);
                  }}
                  className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  <span>Ubah domain</span>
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
                  placeholder="https://spinlistlucky.vercel.app"
                  aria-label="Domain web Vercel"
                  className="flex-1 min-w-0 h-10 px-3 rounded-xl input-3d text-xs font-mono text-[#F4F6FB] focus:outline-none focus:border-[#3B82F6]"
                />
                <button
                  type="button"
                  onClick={handleSaveUrl}
                  className="h-10 px-3.5 rounded-xl btn-3d-blue text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  Simpan
                </button>
              </div>
            ) : (
              <div className="px-3 py-2.5 rounded-xl input-3d border-[#3B82F6]/35">
                <p className="text-[11.5px] sm:text-xs font-mono font-semibold text-[#60A5FA] break-all leading-snug">
                  {directRoomUrl}
                </p>
              </div>
            )}
          </div>

          {/* Copyable Share Text Preview */}
          <div className="input-3d rounded-xl p-2.5 space-y-1">
            <p className="text-[11px] font-semibold text-[#F4F6FB]">Isi teks yang disalin:</p>
            <pre className="max-h-[126px] overflow-y-auto custom-scroll text-[11px] font-sans text-[#CBD5E1] whitespace-pre-wrap break-words leading-[1.4]">
              {shareText}
            </pre>
          </div>
        </div>

        {/* Pinned Copy, Share & Enter actions (always visible without scrolling) */}
        <div className="relative z-10 shrink-0 px-4 pt-2.5 pb-4 border-t border-white/10 bg-[#070B1C] space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="h-11 rounded-xl btn-3d-dark text-[#E8EAF0] font-bold text-[14px] flex items-center justify-center gap-1.5 cursor-pointer"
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
              className="h-11 rounded-xl btn-3d-blue text-white font-bold text-[14px] flex items-center justify-center gap-1.5 cursor-pointer"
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
              className="w-full h-11 rounded-xl btn-3d-red text-white font-bold text-[15px] flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Masuk ke Room</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full h-9 rounded-xl text-[#9AA0B0] hover:text-[#E8EAF0] hover:bg-white/6 font-normal text-[13px] transition-colors cursor-pointer"
            >
              Tutup
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
