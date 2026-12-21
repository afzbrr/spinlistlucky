import { useState, type FormEvent } from 'react';
import { Crown, KeyRound, Lock, RotateCcw, Trash2, Trophy, X } from 'lucide-react';
import { hashPin } from '../utils/helpers';

interface OwnerPanelProps {
  ownerPinHash: string | null;
  loadingConfig: boolean;
  roomCount: number;
  nextRoomNumber: number;
  busy: boolean;
  onSetupPin: (pin: string) => Promise<void>;
  onChangePin: (newPin: string) => Promise<void>;
  onResetAllWinners: () => Promise<void>;
  onResetCounterOnly: () => Promise<void>;
  onResetAllRooms: () => Promise<void>;
  onClose: () => void;
}

type ConfirmAction = null | 'winners' | 'counter' | 'all';

function onlyDigits(val: string, maxLen = 12): string {
  return val.replace(/\D/g, '').slice(0, maxLen);
}

export function OwnerPanel({
  ownerPinHash,
  loadingConfig,
  roomCount,
  nextRoomNumber,
  busy,
  onSetupPin,
  onChangePin,
  onResetAllWinners,
  onResetCounterOnly,
  onResetAllRooms,
  onClose,
}: OwnerPanelProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [newPin, setNewPin] = useState('');
  const [showChangePin, setShowChangePin] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

  const handleSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanPin = pinInput.trim();
    if (!/^\d{4,12}$/.test(cleanPin)) {
      setPinError('PIN Owner harus berupa 4–12 digit angka.');
      return;
    }
    if (cleanPin !== pinConfirm.trim()) {
      setPinError('Konfirmasi PIN tidak sama.');
      return;
    }
    setPinError(null);
    await onSetupPin(cleanPin);
    setPinInput('');
    setPinConfirm('');
    setUnlocked(true);
  };

  const handleUnlockSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ownerPinHash) return;
    if (!pinInput.trim()) {
      setPinError('Masukkan PIN Owner terlebih dahulu.');
      return;
    }
    setVerifying(true);
    setPinError(null);
    try {
      const hashed = await hashPin(pinInput);
      if (hashed === ownerPinHash) {
        setPinInput('');
        setUnlocked(true);
      } else {
        setPinError('PIN Owner salah. Coba lagi.');
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleSaveNewPin = async (e: FormEvent) => {
    e.preventDefault();
    const clean = newPin.trim();
    if (!/^\d{4,12}$/.test(clean)) {
      setPinError('PIN baru harus 4–12 digit angka.');
      return;
    }
    setPinError(null);
    await onChangePin(clean);
    setNewPin('');
    setShowChangePin(false);
  };

  const runConfirmedAction = async () => {
    const action = confirmAction;
    setConfirmAction(null);
    if (action === 'winners') {
      await onResetAllWinners();
    } else if (action === 'counter') {
      await onResetCounterOnly();
    } else if (action === 'all') {
      await onResetAllRooms();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-panel-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="relative w-full max-w-md max-h-[90dvh] overflow-y-auto custom-scroll bg-[#121726] border border-white/14 rounded-3xl p-6 space-y-5 shadow-[0_24px_80px_rgba(0,0,0,0.7)] animate-modal-pop">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Tutup Panel Owner"
          className="absolute top-3.5 right-3.5 w-11 h-11 rounded-2xl flex items-center justify-center text-[#9AA6BF] hover:text-[#F4F6FB] hover:bg-white/8 transition-colors cursor-pointer disabled:opacity-40"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="space-y-1 pr-10">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F87171]">
            <Crown className="w-3.5 h-3.5" />
            <span>SPIN LIST LUCKY</span>
          </p>
          <h2 id="owner-panel-title" className="font-display text-2xl font-bold text-[#F4F6FB]">
            Panel Owner Web
          </h2>
          <p className="text-xs text-[#9AA6BF]">
            Reset semua pemenang, nomor urut link, atau hapus semua room dari 0.
          </p>
        </div>

        {loadingConfig ? (
          <div className="h-28 rounded-2xl bg-white/5 animate-pulse" />
        ) : !ownerPinHash ? (
          <form onSubmit={handleSetupSubmit} className="space-y-4">
            <p className="text-sm text-[#CBD5E1] leading-relaxed">
              Buat PIN Owner pertama kali agar hanya kamu yang bisa membuka panel reset ini.
            </p>
            <div className="space-y-2.5">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#9AA6BF]">PIN Owner Baru (4–12 digit)</span>
                <input
                  type="password"
                  inputMode="numeric"
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(onlyDigits(e.target.value));
                    setPinError(null);
                  }}
                  placeholder="Ketik PIN Owner"
                  className="w-full h-12 px-4 rounded-xl bg-[#0B0E17] border border-white/12 text-[#F4F6FB] font-mono tracking-[0.2em] text-base focus:outline-none focus:border-[#EF4444]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#9AA6BF]">Ulangi PIN Owner</span>
                <input
                  type="password"
                  inputMode="numeric"
                  value={pinConfirm}
                  onChange={(e) => {
                    setPinConfirm(onlyDigits(e.target.value));
                    setPinError(null);
                  }}
                  placeholder="Ulangi PIN Owner"
                  className="w-full h-12 px-4 rounded-xl bg-[#0B0E17] border border-white/12 text-[#F4F6FB] font-mono tracking-[0.2em] text-base focus:outline-none focus:border-[#EF4444]"
                />
              </label>
            </div>
            {pinError && <p role="alert" className="text-xs font-medium text-[#FCA5A5]">{pinError}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-2xl bg-[#DC2626] hover:bg-[#EF4444] text-white font-bold text-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Menyimpan...' : 'Simpan PIN Owner & Masuk'}
            </button>
          </form>
        ) : !unlocked ? (
          <form onSubmit={handleUnlockSubmit} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#9AA6BF] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>Masukkan PIN Owner</span>
              </span>
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(onlyDigits(e.target.value));
                  setPinError(null);
                }}
                placeholder="PIN Owner"
                className="w-full h-12 px-4 rounded-xl bg-[#0B0E17] border border-white/12 text-[#F4F6FB] font-mono tracking-[0.2em] text-base focus:outline-none focus:border-[#3B82F6]"
              />
            </label>
            {pinError && <p role="alert" className="text-xs font-medium text-[#FCA5A5]">{pinError}</p>}
            <button
              type="submit"
              disabled={verifying || busy}
              className="w-full h-12 rounded-2xl bg-[#2563EB] hover:bg-[#3B82F6] text-white font-bold text-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              {verifying ? 'Memeriksa...' : 'Buka Panel Owner'}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#0B0E17] border border-white/10 rounded-2xl p-3.5">
                <p className="text-xs text-[#9AA6BF]">Room Aktif</p>
                <p className="font-mono tabular-nums text-2xl font-bold text-[#F4F6FB] mt-0.5">
                  {roomCount}
                </p>
              </div>
              <div className="bg-[#0B0E17] border border-white/10 rounded-2xl p-3.5">
                <p className="text-xs text-[#9AA6BF]">Link Berikutnya</p>
                <p className="font-mono text-sm font-bold text-[#60A5FA] mt-2 truncate">
                  spinlistlucky{String(Math.max(1, nextRoomNumber)).padStart(2, '0')}
                </p>
              </div>
            </div>

            {confirmAction ? (
              <div className="bg-[#DC2626]/12 border border-[#EF4444]/40 rounded-2xl p-4 space-y-3">
                <p className="text-sm font-semibold text-[#F4F6FB]">
                  {confirmAction === 'winners' && 'Yakin reset semua pemenang di semua room?'}
                  {confirmAction === 'counter' && 'Yakin reset nomor urut link kembali ke spinlistlucky01?'}
                  {confirmAction === 'all' && 'Yakin hapus SEMUA room, peserta, pemenang, dan mulai dari 0?'}
                </p>
                <p className="text-xs text-[#FCA5A5]">
                  {confirmAction === 'winners' && 'Semua riwayat pemenang dan hitungan putaran spin di semua room akan dikosongkan.'}
                  {confirmAction === 'counter' && 'Room baru berikutnya akan memakai kode spinlistlucky01 (jika belum terpakai).'}
                  {confirmAction === 'all' && 'Tindakan ini tidak dapat dibatalkan. Nomor urut link akan kembali ke spinlistlucky01.'}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runConfirmedAction()}
                    className="flex-1 h-11 rounded-xl bg-[#DC2626] hover:bg-[#EF4444] text-white font-bold text-sm cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Memproses...' : 'Ya, Reset'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmAction(null)}
                    className="flex-1 h-11 rounded-xl bg-[#1A2135] hover:bg-[#222B44] text-[#F4F6FB] font-semibold text-sm cursor-pointer disabled:opacity-50"
                  >
                    Batal
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={busy || roomCount === 0}
                  onClick={() => setConfirmAction('winners')}
                  className="w-full h-12 px-4 rounded-2xl bg-[#1A2135] hover:bg-[#222B44] border border-white/10 text-[#F4F6FB] font-semibold text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-45"
                >
                  <span className="flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-[#60A5FA]" />
                    <span>Reset Semua Pemenang</span>
                  </span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmAction('counter')}
                  className="w-full h-12 px-4 rounded-2xl bg-[#1A2135] hover:bg-[#222B44] border border-white/10 text-[#F4F6FB] font-semibold text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-45"
                >
                  <span className="flex items-center gap-2">
                    <RotateCcw className="w-4 h-4 text-[#60A5FA]" />
                    <span>Reset Urutan Link ke 01</span>
                  </span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmAction('all')}
                  className="w-full h-12 px-4 rounded-2xl bg-[#DC2626] hover:bg-[#EF4444] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Reset Total Semua Room dari 0</span>
                </button>
              </div>
            )}

            <div className="pt-2 border-t border-white/10 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowChangePin((prev) => !prev);
                  setPinError(null);
                }}
                className="w-full h-10 rounded-xl text-xs font-semibold text-[#9AA6BF] hover:text-[#F4F6FB] hover:bg-white/6 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{showChangePin ? 'Tutup Ubah PIN' : 'Ubah PIN Owner'}</span>
              </button>

              {showChangePin && (
                <form onSubmit={handleSaveNewPin} className="flex gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    value={newPin}
                    onChange={(e) => {
                      setNewPin(onlyDigits(e.target.value));
                      setPinError(null);
                    }}
                    placeholder="PIN baru (4–12 digit)"
                    className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-[#0B0E17] border border-white/12 text-[#F4F6FB] font-mono text-sm focus:outline-none focus:border-[#3B82F6]"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-11 px-4 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white font-semibold text-sm shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    Simpan
                  </button>
                </form>
              )}
              {pinError && <p role="alert" className="text-xs font-medium text-[#FCA5A5]">{pinError}</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
