import { useMemo, useState, type FormEvent } from 'react';
import { Check, Copy, Crown, Eye, EyeOff, KeyRound, Lock, RefreshCw, RotateCcw, Search, Trash2, Trophy, X } from 'lucide-react';
import type { RoomData } from '../types';
import { copyTextToClipboard, generateNumericRoomCode, hashPin } from '../utils/helpers';
import { SpiderEmblem, WebCorner } from './SpiderMark';

interface OwnerPanelProps {
  ownerPinHash: string | null;
  loadingConfig: boolean;
  isOwnerUnlocked: boolean;
  rooms: RoomData[];
  roomPins: Record<string, string>;
  loadingRoomPins: boolean;
  roomCount: number;
  nextRoomNumber: number;
  busy: boolean;
  onOwnerUnlock: () => void;
  onOwnerLock: () => void;
  onSetupPin: (pin: string) => Promise<void>;
  onChangePin: (newPin: string) => Promise<void>;
  onRefreshRoomPins: () => Promise<void>;
  onSetRoomPin: (roomId: string, roomCode: string, roomTitle: string, newPin: string) => Promise<void>;
  onResetAllWinners: () => Promise<void>;
  onResetCounterOnly: () => Promise<void>;
  onResetAllRooms: () => Promise<void>;
  onClose: () => void;
}

type ConfirmAction = null | 'winners' | 'counter' | 'all';

const MIN_OWNER_PASSWORD_LEN = 4;
const MAX_OWNER_PASSWORD_LEN = 32;

export function OwnerPanel({
  ownerPinHash,
  loadingConfig,
  isOwnerUnlocked,
  rooms,
  roomPins,
  loadingRoomPins,
  roomCount,
  nextRoomNumber,
  busy,
  onOwnerUnlock,
  onOwnerLock,
  onSetupPin,
  onChangePin,
  onRefreshRoomPins,
  onSetRoomPin,
  onResetAllWinners,
  onResetCounterOnly,
  onResetAllRooms,
  onClose,
}: OwnerPanelProps) {
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [newPin, setNewPin] = useState('');
  const [showChangePin, setShowChangePin] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

  const [pinSearch, setPinSearch] = useState('');
  const [copiedRoomId, setCopiedRoomId] = useState<string | null>(null);
  const [updatingPinRoomId, setUpdatingPinRoomId] = useState<string | null>(null);

  const filteredRooms = useMemo(() => {
    const q = pinSearch.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter((r) => {
      const id = (r.id || '').toLowerCase();
      const code = (r.roomCode || '').toLowerCase();
      return r.title.toLowerCase().includes(q) || id.includes(q) || code.includes(q);
    });
  }, [rooms, pinSearch]);

  const handleCopyRoomPin = async (roomId: string, adminPin: string) => {
    const ok = await copyTextToClipboard(adminPin);
    if (ok) {
      setCopiedRoomId(roomId);
      window.setTimeout(() => {
        setCopiedRoomId((prev) => (prev === roomId ? null : prev));
      }, 2000);
    }
  };

  const handleGenerateAndSetPin = async (r: RoomData) => {
    const roomId = (r.id || '').toLowerCase();
    if (!roomId || updatingPinRoomId) return;
    setUpdatingPinRoomId(roomId);
    try {
      const freshPin = generateNumericRoomCode(6);
      await onSetRoomPin(roomId, r.roomCode || roomId, r.title, freshPin);
    } finally {
      setUpdatingPinRoomId(null);
    }
  };

  const handleSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanPin = pinInput.trim();
    if (cleanPin.length < MIN_OWNER_PASSWORD_LEN || cleanPin.length > MAX_OWNER_PASSWORD_LEN) {
      setPinError(`Sandi Owner harus ${MIN_OWNER_PASSWORD_LEN}–${MAX_OWNER_PASSWORD_LEN} karakter.`);
      return;
    }
    if (cleanPin !== pinConfirm.trim()) {
      setPinError('Konfirmasi sandi tidak sama.');
      return;
    }
    setPinError(null);
    await onSetupPin(cleanPin);
    setPinInput('');
    setPinConfirm('');
    onOwnerUnlock();
  };

  const handleUnlockSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ownerPinHash) return;
    if (!pinInput.trim()) {
      setPinError('Masukkan sandi Owner terlebih dahulu.');
      return;
    }
    setVerifying(true);
    setPinError(null);
    try {
      const hashed = await hashPin(pinInput);
      if (hashed === ownerPinHash) {
        setPinInput('');
        onOwnerUnlock();
      } else {
        setPinError('Sandi Owner salah. Coba lagi.');
      }
    } finally {
      setVerifying(false);
    }
  };

  const handleSaveNewPin = async (e: FormEvent) => {
    e.preventDefault();
    const clean = newPin.trim();
    if (clean.length < MIN_OWNER_PASSWORD_LEN || clean.length > MAX_OWNER_PASSWORD_LEN) {
      setPinError(`Sandi baru harus ${MIN_OWNER_PASSWORD_LEN}–${MAX_OWNER_PASSWORD_LEN} karakter.`);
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-glass-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="owner-panel-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="relative overflow-hidden w-full max-w-md max-h-[90dvh] overflow-y-auto custom-scroll card-3d-hero rounded-3xl p-5 sm:p-6 space-y-4 animate-modal-pop">
        <WebCorner position="top-right" size={112} tint="silver" />
        <WebCorner position="bottom-left" size={82} tint="red" />
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Tutup Panel Owner"
          className="absolute top-3.5 right-3.5 z-20 w-10 h-10 rounded-2xl flex items-center justify-center text-[#9AA6BF] hover:text-[#F4F6FB] hover:bg-white/8 transition-colors cursor-pointer disabled:opacity-40"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="relative z-10 space-y-1 pr-10">
          <p className="inline-flex items-center gap-1.5 text-[12px] font-normal text-[#FF4D57]">
            <SpiderEmblem size={14} color="#FF4D57" />
            <span>SPIN LIST LUCKY</span>
            <Crown className="w-3.5 h-3.5" />
          </p>
          <h2 id="owner-panel-title" className="text-[16px] font-bold text-[#E8EAF0] leading-[1.4]">
            Panel Owner Web
          </h2>
          <p className="text-[12.5px] font-normal text-[#9AA0B0] leading-[1.45]">
            Cek semua PIN admin room, reset pemenang, nomor urut link, atau hapus room.
          </p>
        </div>

        {loadingConfig ? (
          <div className="h-28 rounded-2xl bg-white/5 animate-pulse" />
        ) : !ownerPinHash ? (
          <form onSubmit={handleSetupSubmit} className="space-y-4">
            <p className="text-sm text-[#CBD5E1] leading-relaxed">
              Buat sandi Owner pertama kali agar hanya kamu yang bisa membuka panel ini.
            </p>
            <div className="space-y-2.5">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#9AA6BF]">Sandi Owner Baru (4–32 karakter)</span>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    maxLength={MAX_OWNER_PASSWORD_LEN}
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value);
                      setPinError(null);
                    }}
                    placeholder="Ketik sandi Owner"
                    className="w-full h-12 pl-4 pr-12 rounded-xl input-3d text-[#F4F6FB] font-mono text-base focus:outline-none focus:border-[#EF4444]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-[#9AA6BF] hover:text-[#F4F6FB] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#9AA6BF]">Ulangi Sandi Owner</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  maxLength={MAX_OWNER_PASSWORD_LEN}
                  value={pinConfirm}
                  onChange={(e) => {
                    setPinConfirm(e.target.value);
                    setPinError(null);
                  }}
                  placeholder="Ulangi sandi Owner"
                  className="w-full h-12 px-4 rounded-xl input-3d text-[#F4F6FB] font-mono text-base focus:outline-none focus:border-[#EF4444]"
                />
              </label>
            </div>
            {pinError && <p role="alert" className="text-xs font-medium text-[#FCA5A5]">{pinError}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full h-12 rounded-2xl btn-3d-red shimmer-btn text-white font-bold text-sm cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Menyimpan...' : 'Simpan Sandi Owner & Masuk'}
            </button>
          </form>
        ) : !isOwnerUnlocked ? (
          <form onSubmit={handleUnlockSubmit} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#9AA6BF] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>Masukkan Sandi Owner</span>
              </span>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  maxLength={MAX_OWNER_PASSWORD_LEN}
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    setPinError(null);
                  }}
                  placeholder="Sandi Owner"
                  className="w-full h-12 pl-4 pr-12 rounded-xl input-3d text-[#F4F6FB] font-mono text-base focus:outline-none focus:border-[#3B82F6]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-[#9AA6BF] hover:text-[#F4F6FB] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>
            {pinError && <p role="alert" className="text-xs font-medium text-[#FCA5A5]">{pinError}</p>}
            <button
              type="submit"
              disabled={verifying || busy}
              className="w-full h-12 rounded-2xl btn-3d-blue shimmer-btn text-white font-bold text-sm cursor-pointer disabled:opacity-50"
            >
              {verifying ? 'Memeriksa...' : 'Buka Panel Owner'}
            </button>
          </form>
        ) : (
          <div className="relative z-10 space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="input-3d rounded-2xl p-3">
                <p className="text-[11.5px] font-normal text-[#9AA0B0]">Room Aktif</p>
                <p className="font-mono tabular-nums text-[20px] font-normal text-[#E8EAF0] mt-0.5">
                  {Math.max(roomCount, rooms.length)}
                </p>
              </div>
              <div className="input-3d rounded-2xl p-3">
                <p className="text-[11.5px] font-normal text-[#9AA0B0]">Link Berikutnya</p>
                <p className="font-mono text-[12.5px] font-normal text-[#60A5FA] mt-1.5 truncate">
                  spinlistlucky{String(Math.max(1, nextRoomNumber)).padStart(2, '0')}
                </p>
              </div>
            </div>

            {/* Owner-Only: All Room Admin PINs */}
            <div className="input-3d rounded-2xl p-3.5 space-y-2.5 border border-[#3B82F6]/30">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#EEF2F7]">
                  <KeyRound className="w-3.5 h-3.5 text-[#FDE047]" />
                  <span>PIN Admin Semua Room</span>
                </span>
                <button
                  type="button"
                  disabled={loadingRoomPins || busy}
                  onClick={() => void onRefreshRoomPins()}
                  aria-label="Muat ulang daftar PIN room"
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-white/8 hover:bg-white/14 text-[11px] font-semibold text-[#93C5FD] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingRoomPins ? 'animate-spin' : ''}`} />
                  <span>Muat</span>
                </button>
              </div>

              {rooms.length > 3 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#6E7891] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={pinSearch}
                    onChange={(e) => setPinSearch(e.target.value)}
                    placeholder="Cari nama atau kode room..."
                    className="w-full h-9 pl-8 pr-3 rounded-xl bg-[#070B1C] border border-white/10 text-[12px] text-[#EEF2F7] placeholder:text-[#6E7891] focus:outline-none focus:border-[#3B82F6]"
                  />
                </div>
              )}

              {loadingRoomPins ? (
                <div className="space-y-2">
                  {[0, 1].map((i) => (
                    <div key={i} className="h-12 rounded-xl bg-white/6 animate-pulse" />
                  ))}
                </div>
              ) : filteredRooms.length === 0 ? (
                <p className="text-[12px] text-[#9AA5BC] text-center py-3">
                  {rooms.length === 0 ? 'Belum ada room yang aktif.' : 'Room tidak ditemukan.'}
                </p>
              ) : (
                <div className="max-h-[210px] overflow-y-auto custom-scroll space-y-2 pr-0.5">
                  {filteredRooms.map((r) => {
                    const roomSlug = (r.id || '').toLowerCase();
                    const savedPin = roomPins[roomSlug];
                    const isCopying = copiedRoomId === roomSlug;
                    const isUpdating = updatingPinRoomId === roomSlug;

                    return (
                      <div
                        key={roomSlug}
                        className="rounded-xl bg-[#070B1C]/85 border border-white/10 px-3 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-[12.5px] font-bold text-[#EEF2F7] truncate">
                            {r.title}
                          </p>
                          <p className="text-[11px] font-mono text-[#60A5FA] truncate">
                            /{roomSlug}
                          </p>
                        </div>

                        {savedPin ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="font-mono font-bold text-[13px] tracking-[0.14em] text-[#FDE047] bg-[#FACC15]/10 border border-[#FACC15]/30 rounded-lg px-2 py-1">
                              {savedPin}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyRoomPin(roomSlug, savedPin)}
                              aria-label={`Salin PIN room ${r.title}`}
                              className="h-7 w-7 rounded-lg bg-white/8 hover:bg-white/15 flex items-center justify-center text-[#EEF2F7] cursor-pointer"
                            >
                              {isCopying ? <Check className="w-3.5 h-3.5 text-[#60A5FA]" /> : <Copy className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isUpdating || busy}
                            onClick={() => void handleGenerateAndSetPin(r)}
                            className="shrink-0 h-7 px-2.5 rounded-lg bg-[#2563EB]/25 hover:bg-[#2563EB]/40 border border-[#3B82F6]/45 text-[11px] font-semibold text-[#93C5FD] cursor-pointer disabled:opacity-50"
                          >
                            {isUpdating ? 'Menyimpan...' : 'Buat PIN Baru'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
              <p className="text-[11px] text-[#9AA5BC] leading-snug">
                Room lama yang dibuat sebelum fitur ini bisa langsung dibuatkan PIN baru lewat tombol <span className="text-[#93C5FD]">Buat PIN Baru</span>.
              </p>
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
                    className="flex-1 h-11 rounded-xl btn-3d-red text-white font-bold text-sm cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Memproses...' : 'Ya, Reset'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmAction(null)}
                    className="flex-1 h-11 rounded-xl btn-3d-dark text-[#F4F6FB] font-semibold text-sm cursor-pointer disabled:opacity-50"
                  >
                    Batal
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busy || Math.max(roomCount, rooms.length) === 0}
                  onClick={() => setConfirmAction('winners')}
                  className="w-full h-11 px-4 rounded-2xl btn-3d-dark text-[#F4F6FB] font-semibold text-sm flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45"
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
                  className="w-full h-11 px-4 rounded-2xl btn-3d-dark text-[#F4F6FB] font-semibold text-sm flex items-center justify-between gap-2 cursor-pointer disabled:opacity-45"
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
                  className="w-full h-11 px-4 rounded-2xl btn-3d-red shimmer-btn text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Reset Total Semua Room dari 0</span>
                </button>
              </div>
            )}

            <div className="pt-2 border-t border-white/10 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setShowChangePin((prev) => !prev);
                  setPinError(null);
                }}
                className="w-full h-9 rounded-xl text-xs font-semibold text-[#9AA6BF] hover:text-[#F4F6FB] hover:bg-white/6 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{showChangePin ? 'Tutup Ubah Sandi' : 'Ubah Sandi Owner'}</span>
              </button>

              {showChangePin && (
                <form onSubmit={handleSaveNewPin} className="flex gap-2">
                  <div className="relative flex-1 min-w-0">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      maxLength={MAX_OWNER_PASSWORD_LEN}
                      value={newPin}
                      onChange={(e) => {
                        setNewPin(e.target.value);
                        setPinError(null);
                      }}
                      placeholder="Sandi baru (4–32 karakter)"
                      className="w-full h-11 pl-3 pr-10 rounded-xl input-3d text-[#F4F6FB] font-mono text-sm focus:outline-none focus:border-[#3B82F6]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#9AA6BF] hover:text-[#F4F6FB] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-11 px-4 rounded-xl btn-3d-blue text-white font-semibold text-sm shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    Simpan
                  </button>
                </form>
              )}
              {pinError && <p role="alert" className="text-xs font-medium text-[#FCA5A5]">{pinError}</p>}

              <button
                type="button"
                disabled={busy}
                onClick={onOwnerLock}
                className="w-full h-9 rounded-xl text-xs font-semibold text-[#FCA5A5] hover:bg-[#EF4444]/12 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Kunci Mode Owner</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
