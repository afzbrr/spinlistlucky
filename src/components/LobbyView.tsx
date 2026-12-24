import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  Clock,
  KeyRound,
  ListChecks,
  Lock,
  PlusCircle,
  Search,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import {
  DEFAULT_ADMIN_PIN,
  MAX_DURATION_SECONDS,
  MAX_MAX_PARTICIPANTS,
  MAX_TITLE_LENGTH,
  MAX_TOTAL_WINNERS,
  MIN_DURATION_SECONDS,
  MIN_MAX_PARTICIPANTS,
  MIN_TOTAL_WINNERS,
  type RoomData,
} from '../types';
import { formatDurationShort, isFourDigitCode, normalizeRoomId } from '../utils/helpers';

export interface CreateRoomInput {
  title: string;
  maxParticipants: number;
  totalWinners: number;
  durationSeconds: number;
  pin: string;
}

interface LobbyViewProps {
  rooms: RoomData[];
  loadingRooms: boolean;
  creating: boolean;
  createError: string | null;
  joinError: string | null;
  isOwnerUnlocked?: boolean;
  deletingRoomId?: string | null;
  onCreateRoom: (input: CreateRoomInput) => Promise<void>;
  onJoinRoomByCode: (rawCode: string) => Promise<void>;
  onDeleteRoom?: (roomId: string, roomTitle: string) => Promise<void>;
  onClearErrors: () => void;
}

type LobbyMode = 'home' | 'create' | 'list';

const MAX_PRESETS = [10, 20, 50, 100, 200];
const WINNER_PRESETS = [1, 2, 3, 5, 10];
const DURATION_PRESETS = [
  { label: '30d', seconds: 30 },
  { label: '1m', seconds: 60 },
  { label: '2m', seconds: 120 },
  { label: '5m', seconds: 300 },
  { label: '10m', seconds: 600 },
];

function onlyDigits(val: string, maxLen = 4): string {
  return val.replace(/\D/g, '').slice(0, maxLen);
}

export function LobbyView({
  rooms,
  loadingRooms,
  creating,
  createError,
  joinError,
  isOwnerUnlocked = false,
  deletingRoomId = null,
  onCreateRoom,
  onJoinRoomByCode,
  onDeleteRoom,
  onClearErrors,
}: LobbyViewProps) {
  const [mode, setMode] = useState<LobbyMode>('home');

  // Create form state (leave max peserta & jumlah pemenang empty so user types freely)
  const [title, setTitle] = useState('');
  const [maxInput, setMaxInput] = useState('');
  const [winnersInput, setWinnersInput] = useState('');
  const [minutesInput, setMinutesInput] = useState('5');
  const [secondsInput, setSecondsInput] = useState('0');
  const [pin, setPin] = useState(DEFAULT_ADMIN_PIN);
  const [localCreateError, setLocalCreateError] = useState<string | null>(null);

  // Join by code state
  const [codeInput, setCodeInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (mode !== 'list') {
      setConfirmDeleteId(null);
      return;
    }
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode]);

  useEffect(() => {
    if (!isOwnerUnlocked && confirmDeleteId !== null) {
      setConfirmDeleteId(null);
    }
  }, [isOwnerUnlocked, confirmDeleteId]);

  const parsedMinutes = Math.min(180, parseInt(minutesInput || '0', 10) || 0);
  const parsedSeconds = Math.min(59, parseInt(secondsInput || '0', 10) || 0);
  const selectedTotalSeconds = Math.max(
    MIN_DURATION_SECONDS,
    Math.min(MAX_DURATION_SECONDS, parsedMinutes * 60 + parsedSeconds)
  );
  const parsedMax = parseInt(maxInput || '0', 10) || 0;
  const parsedWinners = parseInt(winnersInput || '0', 10) || 0;

  const openMode = (next: LobbyMode) => {
    setMode(next);
    setLocalCreateError(null);
    onClearErrors();
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim().replace(/\s+/g, ' ');
    if (!cleanTitle) {
      setLocalCreateError('Nama room spin wajib diisi.');
      return;
    }

    const safeMax = parseInt(maxInput, 10);
    if (Number.isNaN(safeMax) || safeMax < MIN_MAX_PARTICIPANTS || safeMax > MAX_MAX_PARTICIPANTS) {
      setLocalCreateError(`Maksimal peserta harus antara ${MIN_MAX_PARTICIPANTS} sampai ${MAX_MAX_PARTICIPANTS} orang.`);
      return;
    }

    const safeWinners = parseInt(winnersInput, 10);
    if (Number.isNaN(safeWinners) || safeWinners < MIN_TOTAL_WINNERS || safeWinners > MAX_TOTAL_WINNERS) {
      setLocalCreateError(`Jumlah pemenang harus antara ${MIN_TOTAL_WINNERS} sampai ${MAX_TOTAL_WINNERS}.`);
      return;
    }

    if (parsedMinutes * 60 + parsedSeconds < MIN_DURATION_SECONDS) {
      setLocalCreateError(`Durasi waktu minimal ${MIN_DURATION_SECONDS} detik.`);
      return;
    }

    const cleanPin = pin.trim();
    if (!/^\d{4,12}$/.test(cleanPin)) {
      setLocalCreateError('PIN admin harus berupa 4–12 digit angka.');
      return;
    }

    setLocalCreateError(null);
    await onCreateRoom({
      title: cleanTitle.slice(0, MAX_TITLE_LENGTH),
      maxParticipants: safeMax,
      totalWinners: safeWinners,
      durationSeconds: selectedTotalSeconds,
      pin: cleanPin,
    });
  };

  const handleJoinCodeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onJoinRoomByCode(codeInput);
  };

  const filteredRooms = rooms.filter((r) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const code = (r.roomCode || r.id || '').toLowerCase();
    return r.title.toLowerCase().includes(q) || code.includes(q);
  });

  if (mode === 'home') {
    return (
      <div className="min-h-[calc(100dvh-56px)] flex items-center justify-center py-8 px-4">
        <div className="w-full max-w-lg space-y-6">
          <div className="text-center space-y-2">
            <h1
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#F4F6FB] leading-[1.1]"
              style={{ textWrap: 'balance' }}
            >
              SPIN LIST <span className="text-[#EF4444]">LUCKY</span>
            </h1>
            <p className="text-xs font-medium text-[#60A5FA] tracking-wide">
              web dibuat oleh faiz +3721 @istamina
            </p>
            <p className="text-sm text-[#9AA6BF] max-w-md mx-auto leading-relaxed pt-1">
              Undian nama dengan batas peserta, jumlah pemenang, dan timer otomatis yang praktis di HP.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => openMode('create')}
              className="group h-14 px-5 rounded-2xl bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] active:scale-[0.99] text-white transition-all cursor-pointer shadow-[0_8px_24px_rgba(220,38,38,0.28)] flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <PlusCircle className="w-5 h-5 shrink-0" />
                <span className="font-display text-base font-bold tracking-tight whitespace-nowrap">
                  BUAT SPIN
                </span>
              </span>
              <ArrowRight className="w-4 h-4 text-white/85 group-hover:translate-x-0.5 transition-transform shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => openMode('list')}
              className="group h-14 px-5 rounded-2xl bg-[#2563EB] hover:bg-[#3B82F6] active:bg-[#1D4ED8] active:scale-[0.99] text-white transition-all cursor-pointer shadow-[0_8px_24px_rgba(37,99,235,0.28)] flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <ListChecks className="w-5 h-5 shrink-0" />
                <span className="font-display text-base font-bold tracking-tight whitespace-nowrap">
                  DAFTAR SPIN
                </span>
              </span>
              <ArrowRight className="w-4 h-4 text-white/85 group-hover:translate-x-0.5 transition-transform shrink-0" />
            </button>
          </div>

          {/* Tutorial / Petunjuk Penggunaan */}
          <section
            aria-label="Petunjuk penggunaan"
            className="bg-[#121726] border border-white/10 rounded-2xl p-5 space-y-4"
          >
            <h2 className="text-sm font-bold text-[#F4F6FB]">Petunjuk Penggunaan</h2>

            <div className="space-y-3 text-sm leading-relaxed">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 w-6 h-6 rounded-lg bg-[#DC2626]/20 text-[#F87171] flex items-center justify-center shrink-0">
                  <PlusCircle className="w-3.5 h-3.5" />
                </span>
                <p className="text-[#CBD5E1]">
                  <span className="font-bold text-[#F87171]">BUAT SPIN</span> — Untuk pembuat (host) bikin room baru, atur nama room, maksimal peserta, jumlah pemenang, dan durasi. Setelah jadi, timer langsung berjalan dan kamu dapat{' '}
                  <span className="font-semibold text-[#F4F6FB]">link langsung</span> sesuai urutan (contoh:{' '}
                  <span className="font-mono text-xs text-[#60A5FA] break-all">spinlistlucky.vercel.app/spinlistlucky01</span>).
                </p>
              </div>

              <div className="flex items-start gap-3">
                <span className="mt-0.5 w-6 h-6 rounded-lg bg-[#2563EB]/20 text-[#60A5FA] flex items-center justify-center shrink-0">
                  <ListChecks className="w-3.5 h-3.5" />
                </span>
                <p className="text-[#CBD5E1]">
                  <span className="font-bold text-[#60A5FA]">DAFTAR SPIN</span> — Untuk melihat dan memilih room yang tersedia. Peserta juga bisa{' '}
                  <span className="font-semibold text-[#F4F6FB]">langsung klik link dari host</span> untuk masuk ke room tanpa perlu mengetik kode.
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-white/8 space-y-1.5 text-xs text-[#9AA6BF]">
              <p className="font-semibold text-[#F4F6FB]">Cara main singkat:</p>
              <ol className="space-y-1 list-decimal list-inside">
                <li>Host buat room lalu bagikan link (timer langsung berjalan).</li>
                <li>Peserta langsung klik link, ketik nama, lalu klik <span className="text-[#F4F6FB] font-medium">Masuk List</span> (1 perangkat = 1 nama).</li>
                <li>Setelah waktu habis atau peserta penuh, host putar roda sampai semua pemenang terpilih.</li>
              </ol>
            </div>
          </section>
        </div>
      </div>
    );
  }

  if (mode === 'create') {
    const activeError = localCreateError || createError;

    return (
      <div className="max-w-lg mx-auto py-5 sm:py-8 px-4 space-y-5">
        <button
          type="button"
          onClick={() => openMode('home')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#9AA6BF] hover:text-[#F4F6FB] transition-colors cursor-pointer min-h-[44px]"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Kembali</span>
        </button>

        <div className="bg-[#121726] border border-white/10 rounded-3xl p-5 sm:p-7 space-y-6">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold text-[#F4F6FB]">BUAT SPIN</h1>
            <p className="text-sm text-[#9AA6BF]">
              Atur nama room, maksimal peserta, jumlah pemenang, dan durasi pendaftaran.
            </p>
          </div>

          <form onSubmit={handleCreateSubmit} className="space-y-5" noValidate>
            {/* Room Name */}
            <div className="space-y-2">
              <label htmlFor="room-title" className="block text-sm font-semibold text-[#F4F6FB]">
                Nama Room Spin
              </label>
              <input
                id="room-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (localCreateError || createError) {
                    setLocalCreateError(null);
                    onClearErrors();
                  }
                }}
                maxLength={MAX_TITLE_LENGTH}
                placeholder="Contoh: Giveaway Malam Minggu"
                className="w-full h-13 px-4 rounded-2xl bg-[#0B0E17] border border-white/12 text-[#F4F6FB] placeholder:text-[#6E7B96] text-base focus:outline-none focus:border-[#EF4444] focus:ring-2 focus:ring-[#EF4444]/25"
              />
            </div>

            {/* Max Participants */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="max-participants" className="flex items-center gap-1.5 text-sm font-semibold text-[#F4F6FB]">
                  <Users className="w-4 h-4 text-[#60A5FA]" />
                  <span>Maksimal Peserta</span>
                </label>
                <span className="font-mono tabular-nums text-xs text-[#9AA6BF]">
                  {MIN_MAX_PARTICIPANTS}–{MAX_MAX_PARTICIPANTS} orang
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {MAX_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setMaxInput(String(preset));
                      setLocalCreateError(null);
                    }}
                    className={`h-10 rounded-xl font-mono tabular-nums text-sm font-semibold transition-colors cursor-pointer ${
                      parsedMax === preset
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-[#0B0E17] text-[#F4F6FB] border border-white/10 hover:border-[#3B82F6]/60'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <input
                id="max-participants"
                type="text"
                inputMode="numeric"
                value={maxInput}
                onChange={(e) => {
                  setMaxInput(onlyDigits(e.target.value, 3));
                  setLocalCreateError(null);
                }}
                placeholder="Ketik maksimal peserta"
                className="w-full h-12 px-4 rounded-xl bg-[#0B0E17] border border-white/12 text-[#F4F6FB] placeholder:text-[#6E7B96] font-mono tabular-nums text-base focus:outline-none focus:border-[#3B82F6]"
              />
            </div>

            {/* Total Winners */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="total-winners" className="flex items-center gap-1.5 text-sm font-semibold text-[#F4F6FB]">
                  <Trophy className="w-4 h-4 text-[#F87171]" />
                  <span>Jumlah Pemenang</span>
                </label>
                <span className="font-mono tabular-nums text-xs text-[#9AA6BF]">
                  {parsedWinners > 0 ? `${parsedWinners}x spin` : `1–${MAX_TOTAL_WINNERS}`}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {WINNER_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setWinnersInput(String(preset));
                      setLocalCreateError(null);
                    }}
                    className={`h-10 rounded-xl font-mono tabular-nums text-sm font-semibold transition-colors cursor-pointer ${
                      parsedWinners === preset
                        ? 'bg-[#DC2626] text-white'
                        : 'bg-[#0B0E17] text-[#F4F6FB] border border-white/10 hover:border-[#EF4444]/60'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <input
                id="total-winners"
                type="text"
                inputMode="numeric"
                value={winnersInput}
                onChange={(e) => {
                  setWinnersInput(onlyDigits(e.target.value, 3));
                  setLocalCreateError(null);
                }}
                placeholder="Ketik jumlah pemenang"
                className="w-full h-12 px-4 rounded-xl bg-[#0B0E17] border border-white/12 text-[#F4F6FB] placeholder:text-[#6E7B96] font-mono tabular-nums text-base focus:outline-none focus:border-[#EF4444]"
              />
            </div>

            {/* Duration */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-[#F4F6FB]">
                  <Clock className="w-4 h-4 text-[#60A5FA]" />
                  <span>Durasi Pendaftaran</span>
                </span>
                <span className="font-mono tabular-nums text-xs text-[#9AA6BF]">
                  {formatDurationShort(selectedTotalSeconds)}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {DURATION_PRESETS.map((preset) => (
                  <button
                    key={preset.seconds}
                    type="button"
                    onClick={() => {
                      setMinutesInput(String(Math.floor(preset.seconds / 60)));
                      setSecondsInput(String(preset.seconds % 60));
                      setLocalCreateError(null);
                    }}
                    className={`h-10 rounded-xl font-mono tabular-nums text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                      parsedMinutes * 60 + parsedSeconds === preset.seconds
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-[#0B0E17] text-[#F4F6FB] border border-white/10 hover:border-[#3B82F6]/60'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="block text-xs text-[#9AA6BF]">Menit</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={minutesInput}
                    onChange={(e) => {
                      setMinutesInput(onlyDigits(e.target.value, 3));
                      setLocalCreateError(null);
                    }}
                    placeholder="0"
                    className="w-full h-12 px-3 rounded-xl bg-[#0B0E17] border border-white/12 text-[#F4F6FB] placeholder:text-[#6E7B96] font-mono tabular-nums text-center text-base focus:outline-none focus:border-[#3B82F6]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-xs text-[#9AA6BF]">Detik</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={secondsInput}
                    onChange={(e) => {
                      setSecondsInput(onlyDigits(e.target.value, 2));
                      setLocalCreateError(null);
                    }}
                    placeholder="0"
                    className="w-full h-12 px-3 rounded-xl bg-[#0B0E17] border border-white/12 text-[#F4F6FB] placeholder:text-[#6E7B96] font-mono tabular-nums text-center text-base focus:outline-none focus:border-[#3B82F6]"
                  />
                </label>
              </div>
              <p className="text-xs text-[#9AA6BF]">
                Waktu pendaftaran langsung berjalan begitu room selesai dibuat.
              </p>
            </div>

            {/* Admin PIN */}
            <div className="space-y-2">
              <label htmlFor="create-pin" className="flex items-center gap-1.5 text-sm font-semibold text-[#F4F6FB]">
                <KeyRound className="w-4 h-4 text-[#9AA6BF]" />
                <span>PIN Admin Room (4–12 digit)</span>
              </label>
              <input
                id="create-pin"
                type="text"
                inputMode="numeric"
                value={pin}
                onChange={(e) => {
                  setPin(onlyDigits(e.target.value, 12));
                  setLocalCreateError(null);
                }}
                placeholder="1234"
                className="w-full h-12 px-4 rounded-xl bg-[#0B0E17] border border-white/12 text-[#F4F6FB] font-mono tracking-[0.2em] text-base focus:outline-none focus:border-[#3B82F6]"
              />
            </div>

            {activeError && (
              <p role="alert" className="text-sm font-medium text-[#FCA5A5]">
                {activeError}
              </p>
            )}

            <button
              type="submit"
              disabled={creating}
              className="w-full h-14 rounded-2xl bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] text-white font-display font-bold text-lg flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <PlusCircle className="w-5 h-5" />
              <span>{creating ? 'Membuat Room...' : 'Buat Room Spin'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  // DAFTAR SPIN view
  return (
    <div className="max-w-2xl mx-auto py-5 sm:py-8 px-4 space-y-5">
      <button
        type="button"
        onClick={() => openMode('home')}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#9AA6BF] hover:text-[#F4F6FB] transition-colors cursor-pointer min-h-[44px]"
      >
        <ChevronLeft className="w-4 h-4" />
        <span>Kembali</span>
      </button>

      {/* Join by code */}
      <div className="bg-[#121726] border border-white/10 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-[#F4F6FB]">DAFTAR SPIN</h1>
          <p className="text-sm text-[#9AA6BF]">
            Masukkan kode 4 angka, tempel link room, atau pilih langsung dari daftar di bawah.
          </p>
        </div>

        <form onSubmit={handleJoinCodeSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={codeInput}
            onChange={(e) => {
              setCodeInput(e.target.value);
              if (joinError) onClearErrors();
            }}
            placeholder="Tempel link atau kode 4 angka"
            aria-label="Link Room atau Kode 4 Angka"
            className="w-full sm:flex-1 sm:min-w-0 h-13 shrink-0 px-4 rounded-2xl bg-[#0B0E17] border border-white/12 text-[#F4F6FB] placeholder:text-[#6E7B96] font-mono text-sm sm:text-base focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#2563EB]/30"
          />
          <button
            type="submit"
            disabled={!isFourDigitCode(codeInput) && !normalizeRoomId(codeInput)}
            className="h-13 px-6 rounded-2xl bg-[#2563EB] hover:bg-[#3B82F6] active:bg-[#1D4ED8] text-white font-bold text-base flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-45"
          >
            <span>Masuk Room</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {joinError && (
          <p role="alert" className="text-sm font-medium text-[#FCA5A5]">
            {joinError}
          </p>
        )}
      </div>

      {/* Active Rooms List */}
      <div className="bg-[#121726] border border-white/10 rounded-3xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/8">
          <h2 className="text-base font-semibold text-[#F4F6FB]">Room Tersedia</h2>
          <span className="font-mono tabular-nums text-xs text-[#9AA6BF]">
            {rooms.length} room
          </span>
        </div>

        {rooms.length > 5 && (
          <div className="px-5 pt-3 pb-2 border-b border-white/6">
            <div className="relative">
              <Search className="w-4 h-4 text-[#6E7B96] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama atau kode room..."
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#0B0E17] border border-white/10 text-sm text-[#F4F6FB] placeholder:text-[#6E7B96] focus:outline-none focus:border-[#3B82F6]"
              />
            </div>
          </div>
        )}

        <div className="divide-y divide-white/6 max-h-[420px] overflow-y-auto custom-scroll">
          {loadingRooms ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-16 rounded-2xl bg-white/5 animate-pulse" />
              ))}
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="px-5 py-12 text-center space-y-3">
              <p className="text-sm font-medium text-[#F4F6FB]">
                {rooms.length === 0 ? 'Belum ada room spin yang dibuat' : 'Room tidak ditemukan'}
              </p>
              {rooms.length === 0 && (
                <button
                  type="button"
                  onClick={() => openMode('create')}
                  className="inline-flex h-11 px-5 rounded-xl bg-[#DC2626] hover:bg-[#EF4444] text-white text-sm font-semibold items-center gap-2 cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>BUAT SPIN Pertama</span>
                </button>
              )}
            </div>
          ) : (
            filteredRooms.map((r) => {
              const roomSlug = (r.id || '').toLowerCase();
              const roomCode = r.roomCode || roomSlug;
              const count = typeof r.participantCount === 'number' ? r.participantCount : 0;
              const max = typeof r.maxParticipants === 'number' ? r.maxParticipants : 50;
              const targetW = typeof r.totalWinners === 'number' ? r.totalWinners : 1;
              const drawn = typeof r.drawnCount === 'number' ? r.drawnCount : 0;
              const isFinished = targetW > 0 && drawn >= targetW;
              const isFull = count >= max;
              const roomEndsMs = r.endsAt ? r.endsAt.toMillis() : r.endsAtMs;
              const isTimeUp =
                r.status === 'closed' ||
                (r.status === 'running' && typeof roomEndsMs === 'number' && roomEndsMs <= nowMs);
              const closed = isFinished || isFull || isTimeUp;
              const statusLabel = isFinished
                ? 'Selesai'
                : isFull
                  ? 'Penuh'
                  : isTimeUp
                    ? 'Ditutup'
                    : r.status === 'running'
                      ? 'Berjalan'
                      : 'Terbuka';

              const isConfirming = isOwnerUnlocked && confirmDeleteId === roomSlug;
              const isDeletingThis = deletingRoomId === roomSlug;

              return (
                <div
                  key={roomSlug || roomCode}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-2.5 hover:bg-white/[0.03] transition-colors"
                >
                  <button
                    type="button"
                    disabled={isDeletingThis}
                    onClick={() => void onJoinRoomByCode(roomSlug || roomCode)}
                    className="flex-1 min-w-0 text-left space-y-1 cursor-pointer disabled:opacity-50"
                  >
                    <p className="text-[15px] font-semibold text-[#F4F6FB] truncate">
                      {r.title}
                    </p>
                    <p className="text-xs text-[#9AA6BF] flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-semibold text-[#60A5FA]">/{roomSlug}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {count}/{max} peserta
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{targetW} pemenang</span>
                      <span aria-hidden="true">·</span>
                      <span className={closed ? 'text-[#F87171]' : 'text-[#60A5FA]'}>
                        {statusLabel}
                      </span>
                    </p>
                  </button>

                  {isConfirming ? (
                    <div className="shrink-0 flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isDeletingThis}
                        onClick={async () => {
                          if (!onDeleteRoom || !roomSlug) return;
                          await onDeleteRoom(roomSlug, r.title);
                          setConfirmDeleteId(null);
                        }}
                        className="h-9 px-3 rounded-xl bg-[#DC2626] hover:bg-[#EF4444] text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {isDeletingThis ? 'Hapus...' : 'Hapus'}
                      </button>
                      <button
                        type="button"
                        disabled={isDeletingThis}
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-9 px-2.5 rounded-xl bg-[#1A2135] hover:bg-[#222B44] text-[#CBD5E1] text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <div className="shrink-0 flex items-center gap-1.5">
                      {isOwnerUnlocked && onDeleteRoom && roomSlug && (
                        <button
                          type="button"
                          disabled={Boolean(deletingRoomId)}
                          onClick={() => setConfirmDeleteId(roomSlug)}
                          aria-label={`Hapus room ${r.title}`}
                          title={`Hapus room ${r.title}`}
                          className="w-10 h-10 rounded-xl bg-[#EF4444]/12 hover:bg-[#EF4444]/24 text-[#F87171] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isDeletingThis}
                        onClick={() => void onJoinRoomByCode(roomSlug || roomCode)}
                        aria-label={`Masuk ke room ${r.title}`}
                        className="w-10 h-10 rounded-xl bg-[#1A2135] hover:bg-[#222B44] text-[#F4F6FB] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {closed ? <Lock className="w-4 h-4 text-[#F87171]" /> : <ArrowRight className="w-4 h-4 text-[#60A5FA]" />}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
