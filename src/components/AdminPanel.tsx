import { useEffect, useState, type FormEvent } from 'react';
import {
  Clock,
  KeyRound,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
  Square,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import {
  MAX_DURATION_SECONDS,
  MAX_MAX_PARTICIPANTS,
  MAX_PRIZE_LENGTH,
  MAX_TITLE_LENGTH,
  MAX_TOTAL_WINNERS,
  MIN_DURATION_SECONDS,
  MIN_MAX_PARTICIPANTS,
  MIN_TOTAL_WINNERS,
  type RoomStatus,
  type WinnerLogData,
} from '../types';
import { formatTimeHHMMSS, hashPin, sanitizePrize } from '../utils/helpers';
import { SpiderEmblem, WebCorner } from './SpiderMark';

interface AdminPanelProps {
  isUnlocked: boolean;
  isRoomCreator?: boolean;
  roomTitle: string;
  prize?: string;
  roomCode: string;
  pinHash: string;
  status: RoomStatus;
  durationSeconds: number;
  participantCount: number;
  maxParticipants: number;
  totalWinners: number;
  drawnCount: number;
  winners: WinnerLogData[];
  busy: boolean;
  onUnlock: () => void;
  onLock: () => void;
  onStartTimer: (totalSeconds: number) => Promise<void>;
  onStopTimer: () => Promise<void>;
  onResetTimer: (totalSeconds: number) => Promise<void>;
  onResetList: () => Promise<void>;
  onResetDrawnCount: () => Promise<void>;
  onClearWinners: () => Promise<void>;
  onUpdateRoomSettings: (title: string, maxParticipants: number, totalWinners: number, prize: string) => Promise<void>;
  onChangePin: (newPin: string) => Promise<void>;
  onCloseModal?: () => void;
}

const DURATION_PRESETS = [
  { label: '30d', seconds: 30 },
  { label: '1m', seconds: 60 },
  { label: '3m', seconds: 180 },
  { label: '5m', seconds: 300 },
  { label: '10m', seconds: 600 },
];

function onlyDigits(val: string, maxLen: number): string {
  return val.replace(/\D/g, '').slice(0, maxLen);
}

export function AdminPanel({
  isUnlocked,
  isRoomCreator = false,
  roomTitle,
  prize = '',
  roomCode,
  pinHash,
  status,
  durationSeconds,
  participantCount,
  maxParticipants,
  totalWinners,
  drawnCount,
  winners,
  busy,
  onUnlock,
  onLock,
  onStartTimer,
  onStopTimer,
  onResetTimer,
  onResetList,
  onResetDrawnCount,
  onClearWinners,
  onUpdateRoomSettings,
  onChangePin,
  onCloseModal,
}: AdminPanelProps) {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  // String states so users can clear & type any number freely
  const [minutesInput, setMinutesInput] = useState(String(Math.floor(durationSeconds / 60)));
  const [secondsInput, setSecondsInput] = useState(String(durationSeconds % 60));
  const [editTitle, setEditTitle] = useState(roomTitle);
  const [editPrize, setEditPrize] = useState(prize);
  const [editMaxInput, setEditMaxInput] = useState(String(maxParticipants));
  const [editWinnersInput, setEditWinnersInput] = useState(String(totalWinners));
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [confirmResetList, setConfirmResetList] = useState(false);
  const [confirmClearWinners, setConfirmClearWinners] = useState(false);

  const [newPin, setNewPin] = useState('');
  const [pinChangeMsg, setPinChangeMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setMinutesInput(String(Math.floor(durationSeconds / 60)));
    setSecondsInput(String(durationSeconds % 60));
  }, [durationSeconds]);

  useEffect(() => {
    setEditTitle(roomTitle);
    setEditPrize(prize);
    setEditMaxInput(String(maxParticipants));
    setEditWinnersInput(String(totalWinners));
  }, [roomTitle, prize, maxParticipants, totalWinners]);

  const parsedMinutes = Math.min(180, parseInt(minutesInput || '0', 10) || 0);
  const parsedSeconds = Math.min(59, parseInt(secondsInput || '0', 10) || 0);
  const selectedTotalSeconds = Math.max(
    MIN_DURATION_SECONDS,
    Math.min(MAX_DURATION_SECONDS, parsedMinutes * 60 + parsedSeconds)
  );

  const handleSaveSettings = async () => {
    const cleanTitle = editTitle.trim().slice(0, MAX_TITLE_LENGTH);
    if (!cleanTitle) {
      setSettingsError('Nama room tidak boleh kosong.');
      return;
    }
    const minCap = Math.max(MIN_MAX_PARTICIPANTS, participantCount);
    const parsedMax = parseInt(editMaxInput, 10);
    if (Number.isNaN(parsedMax) || parsedMax < minCap || parsedMax > MAX_MAX_PARTICIPANTS) {
      setSettingsError(`Max peserta harus antara ${minCap}–${MAX_MAX_PARTICIPANTS}.`);
      return;
    }
    const parsedWinners = parseInt(editWinnersInput, 10);
    if (Number.isNaN(parsedWinners) || parsedWinners < MIN_TOTAL_WINNERS || parsedWinners > MAX_TOTAL_WINNERS) {
      setSettingsError(`Jumlah pemenang harus antara ${MIN_TOTAL_WINNERS}–${MAX_TOTAL_WINNERS}.`);
      return;
    }
    setSettingsError(null);
    await onUpdateRoomSettings(cleanTitle, parsedMax, parsedWinners, sanitizePrize(editPrize));
  };

  const handleUnlockSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.trim();
    if (!cleaned) {
      setPinError('Masukkan PIN terlebih dahulu.');
      return;
    }

    setVerifying(true);
    setPinError(null);
    try {
      const hashed = await hashPin(cleaned);
      if (hashed === pinHash) {
        setPinInput('');
        onUnlock();
      } else {
        setPinError('PIN salah. Silakan coba lagi.');
      }
    } finally {
      setVerifying(false);
    }
  };

  const handlePinUpdate = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = newPin.trim();
    if (!/^\d{4,12}$/.test(cleaned)) {
      setPinChangeMsg({ type: 'err', text: 'PIN harus berupa 4–12 digit angka.' });
      return;
    }
    await onChangePin(cleaned);
    setNewPin('');
    setPinChangeMsg({ type: 'ok', text: 'PIN admin berhasil diperbarui.' });
  };

  if (!isUnlocked) {
    return (
      <div className="relative overflow-hidden card-3d-hero rounded-3xl p-5 sm:p-6 space-y-5">
        <WebCorner position="top-right" size={104} tint="silver" />
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[#FF4D57]">
              <SpiderEmblem size={16} color="#FF4D57" />
              <h2 className="text-[16px] font-normal text-[#EEF2F7]">Akses Admin</h2>
            </div>
            <p className="text-[13px] font-normal text-[#9AA5BC] leading-[1.5]">
              Masukkan PIN sederhana untuk reset daftar, timer, dan pengaturan room.
            </p>
          </div>
          {onCloseModal && (
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="Tutup panel admin"
              className="w-11 h-11 -mt-1 -mr-1 rounded-2xl flex items-center justify-center text-[#9AA6BF] hover:text-[#F4F6FB] hover:bg-white/8 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {isRoomCreator && (
          <button
            type="button"
            onClick={onUnlock}
            className="w-full h-12 rounded-2xl btn-3d-red text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Masuk Sebagai Pembuat Room (Tanpa PIN)</span>
          </button>
        )}

        <form onSubmit={handleUnlockSubmit} className="space-y-3">
          <input
            type="password"
            inputMode="numeric"
            value={pinInput}
            onChange={(e) => {
              setPinInput(onlyDigits(e.target.value, 12));
              if (pinError) setPinError(null);
            }}
            maxLength={12}
            placeholder="Masukkan PIN"
            autoComplete="off"
            aria-label="PIN Admin"
            className="w-full h-14 px-4 rounded-2xl input-3d text-[#F4F6FB] placeholder:text-[#6E7B96] text-center font-mono tracking-[0.35em] text-xl focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#2563EB]/30"
          />

          {pinError && (
            <p role="alert" className="text-sm font-medium text-[#FCA5A5] text-center">
              {pinError}
            </p>
          )}

          <button
            type="submit"
            disabled={verifying || !pinInput.trim()}
            className="w-full h-13 rounded-2xl btn-3d-blue shimmer-btn text-white font-bold text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
          >
            <KeyRound className="w-5 h-5" />
            <span>{verifying ? 'Memeriksa...' : 'Buka Admin'}</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden card-3d-hero rounded-3xl p-5 sm:p-6 space-y-6">
      <WebCorner position="top-right" size={112} tint="silver" />
      <WebCorner position="bottom-left" size={82} tint="red" />
      {/* Header */}
      <div className="relative z-10 flex items-center justify-between gap-3 pb-4 border-b web-divider">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#FF4D57] shrink-0" />
            <h2 className="text-[16px] font-normal text-[#EEF2F7] truncate">Kontrol Admin</h2>
          </div>
          <p className="text-[12px] font-normal text-[#9AA5BC] font-mono mt-0.5">Kode: {roomCode}</p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onLock}
            className="h-10 px-3.5 rounded-xl btn-3d-dark text-xs font-semibold text-[#F4F6FB] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Kunci</span>
          </button>
          {onCloseModal && (
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="Tutup panel admin"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-[#9AA6BF] hover:text-[#F4F6FB] hover:bg-white/8 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Room Name, Max Participants & Total Winners */}
      <div className="space-y-3 pb-4 border-b border-white/8">
        <p className="text-sm font-semibold text-[#F4F6FB]">Pengaturan Room</p>
        <div className="space-y-2.5">
          <label className="block space-y-1">
            <span className="text-xs text-[#9AA5BC]">Nama Room</span>
            <input
              type="text"
              maxLength={MAX_TITLE_LENGTH}
              value={editTitle}
              onChange={(e) => {
                setEditTitle(e.target.value);
                setSettingsError(null);
              }}
              className="w-full h-11 px-3.5 rounded-xl input-3d text-sm text-[#EEF2F7] focus:outline-none focus:border-[#3B82F6]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-[#9AA5BC]">Isi hadiah (saldo / daget)</span>
            <input
              type="text"
              maxLength={MAX_PRIZE_LENGTH}
              value={editPrize}
              onChange={(e) => {
                setEditPrize(e.target.value);
                setSettingsError(null);
              }}
              placeholder="Contoh: saldo 5k atau daget 5k"
              className="w-full h-11 px-3.5 rounded-xl input-3d text-sm text-[#EEF2F7] placeholder:text-[#6E7891] focus:outline-none focus:border-[#FF2E38]"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-xs text-[#9AA6BF]">Max Peserta</span>
              <input
                type="text"
                inputMode="numeric"
                value={editMaxInput}
                onChange={(e) => {
                  setEditMaxInput(onlyDigits(e.target.value, 3));
                  setSettingsError(null);
                }}
                placeholder="50"
                className="w-full h-11 px-3 rounded-xl input-3d text-sm font-mono tabular-nums text-center text-[#F4F6FB] focus:outline-none focus:border-[#3B82F6]"
              />
            </label>

            <label className="space-y-1">
              <span className="text-xs text-[#9AA6BF]">Jumlah Pemenang</span>
              <input
                type="text"
                inputMode="numeric"
                value={editWinnersInput}
                onChange={(e) => {
                  setEditWinnersInput(onlyDigits(e.target.value, 3));
                  setSettingsError(null);
                }}
                placeholder="1"
                className="w-full h-11 px-3 rounded-xl input-3d text-sm font-mono tabular-nums text-center text-[#F4F6FB] focus:outline-none focus:border-[#EF4444]"
              />
            </label>
          </div>

          {settingsError && (
            <p className="text-xs font-medium text-[#FCA5A5]">{settingsError}</p>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveSettings()}
              className="flex-1 h-11 px-4 rounded-xl btn-3d-blue text-white text-sm font-semibold cursor-pointer disabled:opacity-40 whitespace-nowrap"
            >
              Simpan Pengaturan
            </button>
            {drawnCount > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onResetDrawnCount()}
                className="h-11 px-3.5 rounded-xl btn-3d-dark text-xs font-semibold text-[#F4F6FB] cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                Reset Putaran
              </button>
            )}
          </div>
          <p className="text-xs text-[#9AA6BF]">
            Progres undian: <span className="font-mono tabular-nums text-[#F4F6FB]">{drawnCount}/{totalWinners}</span> pemenang terpilih.
          </p>
        </div>
      </div>

      {/* Timer Controls */}
      <div className="space-y-3.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F6FB]">
          <Clock className="w-4 h-4 text-[#60A5FA]" />
          <span>Atur Durasi Timer</span>
        </div>

        <div className="grid grid-cols-5 gap-2">
          {DURATION_PRESETS.map((preset) => {
            const active = parsedMinutes * 60 + parsedSeconds === preset.seconds;
            return (
              <button
                key={preset.seconds}
                type="button"
                onClick={() => {
                  setMinutesInput(String(Math.floor(preset.seconds / 60)));
                  setSecondsInput(String(preset.seconds % 60));
                }}
                className={`h-11 rounded-xl font-mono tabular-nums text-sm font-semibold cursor-pointer ${
                  active
                    ? 'btn-3d-blue text-white'
                    : 'btn-3d-dark text-[#F4F6FB]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <span className="block text-xs text-[#9AA6BF]">Menit</span>
            <input
              type="text"
              inputMode="numeric"
              value={minutesInput}
              onChange={(e) => setMinutesInput(onlyDigits(e.target.value, 3))}
              placeholder="0"
              className="w-full h-11 px-3 rounded-xl input-3d text-[#F4F6FB] font-mono tabular-nums text-center text-base focus:outline-none focus:border-[#3B82F6]"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-xs text-[#9AA6BF]">Detik</span>
            <input
              type="text"
              inputMode="numeric"
              value={secondsInput}
              onChange={(e) => setSecondsInput(onlyDigits(e.target.value, 2))}
              placeholder="0"
              className="w-full h-11 px-3 rounded-xl input-3d text-[#F4F6FB] font-mono tabular-nums text-center text-base focus:outline-none focus:border-[#3B82F6]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => onStartTimer(selectedTotalSeconds)}
            className="h-12 px-4 rounded-2xl btn-3d-blue shimmer-btn text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span>{status === 'running' ? 'Ulangi Timer' : 'Mulai Timer'}</span>
          </button>

          {status === 'running' ? (
            <button
              type="button"
              disabled={busy}
              onClick={onStopTimer}
              className="h-12 px-4 rounded-2xl btn-3d-red text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              <Square className="w-4 h-4 fill-current shrink-0" />
              <span>Tutup Sekarang</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => onResetTimer(selectedTotalSeconds)}
              className="h-12 px-4 rounded-2xl btn-3d-dark text-[#F4F6FB] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>Reset Timer</span>
            </button>
          )}
        </div>

        {status === 'running' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onResetTimer(selectedTotalSeconds)}
            className="w-full h-11 px-4 rounded-2xl border border-white/10 hover:bg-white/6 text-[#F4F6FB] font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>Reset Timer (Buka Kembali)</span>
          </button>
        )}
      </div>

      {/* Reset List */}
      <div className="pt-4 border-t border-white/8 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-[#F4F6FB]">Reset Daftar Peserta</span>
          <span className="font-mono tabular-nums text-xs text-[#9AA6BF]">
            {participantCount} peserta
          </span>
        </div>

        {!confirmResetList ? (
          <button
            type="button"
            disabled={busy || participantCount === 0}
            onClick={() => setConfirmResetList(true)}
            className="w-full h-12 px-4 rounded-2xl bg-[#EF4444]/18 hover:bg-[#EF4444]/28 text-[#FCA5A5] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span>Reset Semua List</span>
          </button>
        ) : (
          <div className="p-3.5 rounded-2xl bg-[#EF4444]/12 border border-[#EF4444]/30 space-y-2.5">
            <p className="text-sm font-medium text-[#F4F6FB] text-center">
              Hapus semua {participantCount} peserta sekarang?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmResetList(false)}
                className="h-11 rounded-xl btn-3d-dark text-[#F4F6FB] text-sm font-medium cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  await onResetList();
                  setConfirmResetList(false);
                }}
                className="h-11 rounded-xl btn-3d-red text-white text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Winner History */}
      <div className="pt-4 border-t border-white/8 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F6FB]">
            <Trophy className="w-4 h-4 text-[#F87171]" />
            <span>Riwayat Pemenang</span>
          </div>
          {winners.length > 0 && !confirmClearWinners && (
            <button
              type="button"
              onClick={() => setConfirmClearWinners(true)}
              className="text-xs font-medium text-[#9AA6BF] hover:text-[#FCA5A5] transition-colors cursor-pointer"
            >
              Bersihkan
            </button>
          )}
        </div>

        {confirmClearWinners && (
          <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white/5 text-xs">
            <span className="text-[#F4F6FB]">Hapus riwayat?</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearWinners(false)}
                className="px-2.5 py-1.5 rounded-lg bg-[#1A2135] text-[#F4F6FB] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  await onClearWinners();
                  setConfirmClearWinners(false);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#DC2626] text-white font-semibold cursor-pointer"
              >
                Hapus
              </button>
            </div>
          </div>
        )}

        {winners.length === 0 ? (
          <p className="text-xs text-[#6E7B96]">Belum ada pemenang yang tercatat.</p>
        ) : (
          <ul className="max-h-40 overflow-y-auto custom-scroll divide-y divide-white/6">
            {winners.map((w) => (
              <li key={w.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span className="truncate text-[#F4F6FB]">
                  <span className="font-mono tabular-nums text-[#F87171] mr-1.5">#{w.round}</span>
                  {w.name}
                </span>
                <span className="font-mono tabular-nums text-xs text-[#9AA6BF] shrink-0">
                  {w.wonAt ? formatTimeHHMMSS(w.wonAt.toDate()) : '—'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Change PIN */}
      <div className="pt-4 border-t border-white/8 space-y-2.5">
        <p className="text-sm font-semibold text-[#F4F6FB]">Ubah PIN Admin</p>
        <form onSubmit={handlePinUpdate} className="flex gap-2">
          <input
            type="password"
            inputMode="numeric"
            value={newPin}
            onChange={(e) => {
              setNewPin(onlyDigits(e.target.value, 12));
              if (pinChangeMsg) setPinChangeMsg(null);
            }}
            maxLength={12}
            placeholder="PIN baru (4–12 digit)"
            aria-label="PIN baru"
            className="flex-1 min-w-0 h-11 px-3.5 rounded-xl input-3d text-sm font-mono text-[#F4F6FB] placeholder:text-[#6E7B96] focus:outline-none focus:border-[#3B82F6]"
          />
          <button
            type="submit"
            disabled={busy || !newPin.trim()}
            className="h-11 px-4 rounded-xl btn-3d-blue text-sm font-semibold text-white cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Simpan
          </button>
        </form>
        {pinChangeMsg && (
          <p
            className={`text-xs font-medium ${
              pinChangeMsg.type === 'ok' ? 'text-[#60A5FA]' : 'text-[#FCA5A5]'
            }`}
          >
            {pinChangeMsg.text}
          </p>
        )}
      </div>
    </div>
  );
}
