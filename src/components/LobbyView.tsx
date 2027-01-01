import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Clock,
  Copy,
  Gift,
  KeyRound,
  ListChecks,
  Lock,
  PlusCircle,
  RefreshCw,
  Search,
  Trash2,
  Trophy,
  Type,
  Users,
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
  type RoomData,
} from '../types';
import {
  copyTextToClipboard,
  formatDurationShort,
  generateNumericRoomCode,
  isFourDigitCode,
  normalizeRoomId,
  sanitizePrize,
} from '../utils/helpers';
import { EmojiText } from './AppleEmoji';
import { MiniWheelEmblem } from './MiniWheelEmblem';
import { SpiderEmblem, WebCorner } from './SpiderMark';

export interface CreateRoomInput {
  title: string;
  prize: string;
  maxParticipants: number;
  totalWinners: number;
  durationSeconds: number;
  pin: string;
}

interface LobbyViewProps {
  rooms: RoomData[];
  loadingRooms: boolean;
  loadError?: string | null;
  creating: boolean;
  createError: string | null;
  joinError: string | null;
  isOwnerUnlocked?: boolean;
  roomPins?: Record<string, string>;
  loadingRoomPins?: boolean;
  createdRoomIds?: Set<string>;
  deletingRoomId?: string | null;
  onCreateRoom: (input: CreateRoomInput) => Promise<void>;
  onJoinRoomByCode: (rawCode: string) => Promise<void>;
  onDeleteRoom?: (roomId: string, roomTitle: string) => Promise<void>;
  onSetRoomPin?: (roomId: string, roomCode: string, roomTitle: string, newPin: string) => Promise<void>;
  onOpenList?: () => void;
  onRefreshRooms?: () => void;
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
  loadError = null,
  creating,
  createError,
  joinError,
  isOwnerUnlocked = false,
  roomPins,
  loadingRoomPins = false,
  createdRoomIds,
  deletingRoomId = null,
  onCreateRoom,
  onJoinRoomByCode,
  onDeleteRoom,
  onSetRoomPin,
  onOpenList,
  onRefreshRooms,
  onClearErrors,
}: LobbyViewProps) {
  const [mode, setMode] = useState<LobbyMode>('home');

  const [title, setTitle] = useState('');
  const [prize, setPrize] = useState('');
  const [maxInput, setMaxInput] = useState('');
  const [winnersInput, setWinnersInput] = useState('');
  const [minutesInput, setMinutesInput] = useState('5');
  const [secondsInput, setSecondsInput] = useState('0');
  const [pin, setPin] = useState<string>(() => generateNumericRoomCode(6));
  const [copiedPin, setCopiedPin] = useState(false);
  const [localCreateError, setLocalCreateError] = useState<string | null>(null);

  const [codeInput, setCodeInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedRoomPinId, setCopiedRoomPinId] = useState<string | null>(null);
  const [generatingPinRoomId, setGeneratingPinRoomId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const hasRunningRoom = rooms.some((r) => r.status === 'running');

  useEffect(() => {
    if (mode !== 'list') {
      setConfirmDeleteId(null);
      return;
    }
    if (!hasRunningRoom || loadError) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, hasRunningRoom, loadError]);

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

  const handleCopyPin = async () => {
    if (!pin.trim()) return;
    const ok = await copyTextToClipboard(pin.trim());
    if (ok) {
      setCopiedPin(true);
      window.setTimeout(() => setCopiedPin(false), 2000);
    }
  };

  const openMode = (next: LobbyMode) => {
    setMode(next);
    setLocalCreateError(null);
    onClearErrors();
    if (next === 'create') {
      setPin(generateNumericRoomCode(6));
      setCopiedPin(false);
    }
    if (next === 'list' && onOpenList) {
      onOpenList();
    }
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim().replace(/\s+/g, ' ');
    if (!cleanTitle) {
      setLocalCreateError('Nama room spin wajib diisi.');
      return;
    }

    const cleanPrize = sanitizePrize(prize);
    if (!cleanPrize) {
      setLocalCreateError('Hadiah wajib diisi.');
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
      prize: cleanPrize,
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
    const steps = [
      <span key="1">
        Klik link{' '}
        <a
          href="https://spinlistlucky.vercel.app"
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#60A5FA] hover:text-[#93C5FD] underline underline-offset-2 font-semibold break-all"
        >
          https://spinlistlucky.vercel.app
        </a>
      </span>,
      <span key="2">Klik buat spin</span>,
      <span key="3">Isi semua pertanyaan</span>,
      <span key="4">
        Scroll ke bawah klik <span className="font-bold text-white">Buat Room Spin</span>
      </span>,
      <span key="5">Salin lalu bagikan</span>,
      <span key="6">Tunggu waktu habis atau jumlah peserta full bisa langsung spin</span>,
    ];

    return (
      <div className="min-h-[calc(100dvh-56px)] flex items-center justify-center py-6 sm:py-10 px-4">
        <div className="w-full max-w-lg space-y-6">
          {/* TV Game-Show Hero Emblem & Slanted Title (TITLE FONT, SIZE, AND GLOW UNCHANGED!) */}
          <div className="text-center space-y-3 animate-stage-in">
            <div className="flex justify-center">
              <MiniWheelEmblem size={96} />
            </div>

            <div className="space-y-2">
              <h1 className="show-logo-title text-[36px] sm:text-[44px] tracking-tight">
                <span className="show-logo-white">SPIN LIST</span>{' '}
                <span className="show-logo-lucky-wrap">
                  <span className="show-logo-red">LUCKY</span>
                </span>
              </h1>
              <div className="flex justify-center pt-0.5">
                <p className="inline-flex items-center gap-2 text-[10.5px] sm:text-[11px] font-medium tracking-[0.08em] text-[#CBD5E1] leading-none">
                  <span className="h-px w-4 bg-gradient-to-r from-transparent to-[#FF3B47]/80" aria-hidden="true" />
                  <span>
                    web dibuat oleh <span className="font-bold text-white">faiz</span>{' '}
                    <span className="font-mono text-[#60A5FA]">+3721</span>{' '}
                    <span className="font-semibold text-[#FF5A63]">@istamina</span>
                  </span>
                  <span className="h-px w-4 bg-gradient-to-l from-transparent to-[#3B82F6]/80" aria-hidden="true" />
                </p>
              </div>
              <p className="text-[13px] font-normal text-[#9AA0B0] max-w-md mx-auto leading-[1.5]">
                Undian nama dengan batas peserta, jumlah pemenang, dan timer otomatis yang praktis di HP.
              </p>
            </div>
          </div>

          {/* Primary 3D Physical Show CTAs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 animate-stage-in">
            <button
              type="button"
              onClick={() => openMode('create')}
              className="h-14 px-5 rounded-2xl btn-3d-red text-white cursor-pointer flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <PlusCircle className="w-5 h-5 shrink-0" />
                <span className="text-[16px] font-bold tracking-wide whitespace-nowrap leading-none">
                  BUAT SPIN
                </span>
              </span>
              <ArrowRight className="w-4 h-4 text-white shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => openMode('list')}
              className="h-14 px-5 rounded-2xl btn-3d-blue text-white cursor-pointer flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <ListChecks className="w-5 h-5 shrink-0" />
                <span className="text-[16px] font-bold tracking-wide whitespace-nowrap leading-none">
                  DAFTAR SPIN
                </span>
              </span>
              <ArrowRight className="w-4 h-4 text-white shrink-0" />
            </button>
          </div>

          {/* Spider-Man Stepper Guide Card */}
          <section
            aria-label="Cara membuat Spin List Lucky"
            className="relative overflow-hidden card-3d-hero rounded-3xl p-5 sm:p-6 space-y-4 animate-stage-in"
          >
            <WebCorner position="top-right" size={112} tint="silver" />
            <WebCorner position="bottom-left" size={84} tint="red" />
            <div className="relative z-10 flex items-center gap-3">
              <span className="w-8 h-8 rounded-xl icon-box-3d-red flex items-center justify-center shrink-0 text-white">
                <SpiderEmblem size={18} color="#FFFFFF" />
              </span>
              <h2 className="text-[16px] font-normal text-[#EEF2F7] leading-[1.5]">
                Cara membuat Spin List Lucky
              </h2>
            </div>

            {/* Connected web-strand timeline stepper */}
            <ol className="relative z-10 space-y-3 text-[13px] font-normal text-[#EEF2F7] leading-[1.5] pl-0">
              {steps.map((content, idx) => (
                <li key={idx} className="relative flex items-start gap-3">
                  {idx < steps.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="absolute left-[11px] top-6 bottom-[-12px] w-[1.5px] bg-[#E2E8F0]/30"
                    />
                  )}
                  <span
                    className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center shrink-0 font-mono text-[12px] font-normal mt-0.5 ${
                      idx === steps.length - 1
                        ? 'icon-box-3d-silver text-[#070B1C]'
                        : idx % 2 === 0
                          ? 'icon-box-3d-blue text-white'
                          : 'icon-box-3d-red text-white'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className="min-w-0 pt-0.5">{content}</span>
                </li>
              ))}
            </ol>

            <div className="relative z-10 pt-4 border-t web-divider flex items-start gap-3 text-[13px] font-normal leading-[1.5]">
              <span className="mt-0.5 w-7 h-7 rounded-lg icon-box-3d-blue text-white flex items-center justify-center shrink-0">
                <ListChecks className="w-3.5 h-3.5" />
              </span>
              <p className="text-[#9AA5BC]">
                <span className="text-[#60A5FA]">Daftar Spin</span> adalah menu untuk melihat semua room spin yang tersedia. Di sini kamu bisa langsung memilih room, menempel link, atau memasukkan kode 4 angka untuk masuk dan mendaftarkan nama (peserta juga bisa langsung klik link dari host tanpa mengetik kode).
              </p>
            </div>
          </section>
        </div>
      </div>
    );
  }

  if (mode === 'create') {
    const activeError = localCreateError || createError;

    return (
      <div className="max-w-lg mx-auto py-5 sm:py-8 px-4 space-y-4">
        <button
          type="button"
          onClick={() => openMode('home')}
          className="inline-flex items-center gap-1.5 h-10 px-3 -ml-2 rounded-xl text-[13px] font-normal text-[#9AA0B0] hover:text-[#E8EAF0] hover:bg-white/6 transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Kembali</span>
        </button>

        <div className="relative overflow-hidden card-3d-hero rounded-3xl p-5 sm:p-6 space-y-5 animate-stage-in">
          <WebCorner position="top-right" size={118} tint="silver" />
          <WebCorner position="bottom-left" size={86} tint="blue" />
          <div className="relative z-10 flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl icon-box-3d-red flex items-center justify-center text-white shrink-0">
              <SpiderEmblem size={22} color="#FFFFFF" />
            </span>
            <div>
              <h1 className="text-[20px] font-bold text-[#EEF2F7] leading-[1.3]">
                Buat Room Spin
              </h1>
              <p className="text-[13px] font-normal text-[#9AA5BC] leading-[1.5]">
                Atur nama room, hadiah, peserta, pemenang, dan durasi undian.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateSubmit} className="relative z-10 space-y-5" noValidate>
            {/* Room Name */}
            <div className="space-y-2">
              <label htmlFor="room-title" className="flex items-center gap-2 text-[13px] font-normal text-[#EEF2F7]">
                <span className="w-6 h-6 rounded-lg icon-box-3d-red flex items-center justify-center text-white shrink-0">
                  <Type className="w-3.5 h-3.5" />
                </span>
                <span>Nama room spin</span>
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
                className="w-full h-12 px-4 rounded-xl input-3d input-3d-red text-[#EEF2F7] placeholder:text-[#6E7891] text-[14px] focus:outline-none"
              />
            </div>

            {/* Prize / Hadiah */}
            <div className="space-y-2">
              <label htmlFor="room-prize" className="flex items-center gap-2 text-[13px] font-normal text-[#EEF2F7]">
                <span className="w-6 h-6 rounded-lg icon-box-3d-gold flex items-center justify-center text-[#451A03] shrink-0">
                  <Gift className="w-3.5 h-3.5" />
                </span>
                <span>Isi hadiah (saldo / daget)</span>
              </label>
              <input
                id="room-prize"
                type="text"
                required
                value={prize}
                onChange={(e) => {
                  setPrize(e.target.value);
                  if (localCreateError || createError) {
                    setLocalCreateError(null);
                    onClearErrors();
                  }
                }}
                maxLength={MAX_PRIZE_LENGTH}
                placeholder="Contoh: saldo 5k atau daget 5k"
                className="w-full h-12 px-4 rounded-xl input-3d text-[#EEF2F7] placeholder:text-[#6E7891] text-[14px] focus:outline-none focus:border-[#FACC15]"
              />
            </div>

            {/* Max Participants */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="max-participants" className="flex items-center gap-2 text-[13px] font-normal text-[#E8EAF0]">
                  <span className="w-6 h-6 rounded-lg icon-box-3d-blue flex items-center justify-center text-white shrink-0">
                    <Users className="w-3.5 h-3.5" />
                  </span>
                  <span>Maksimal peserta</span>
                </label>
                <span className="font-mono tabular-nums text-[12px] font-normal text-[#9AA0B0]">
                  {MIN_MAX_PARTICIPANTS}–{MAX_MAX_PARTICIPANTS} orang
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {MAX_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setMaxInput(String(preset));
                      setLocalCreateError(null);
                    }}
                    className={`h-10 rounded-xl font-mono tabular-nums text-[13px] font-normal cursor-pointer ${
                      parsedMax === preset ? 'chip-3d-active-blue' : 'chip-3d-idle'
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
                className="w-full h-11 px-4 rounded-xl input-3d text-[#E8EAF0] placeholder:text-[#6E7588] font-mono tabular-nums text-[14px] focus:outline-none"
              />
            </div>

            {/* Total Winners */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="total-winners" className="flex items-center gap-2 text-[13px] font-normal text-[#E8EAF0]">
                  <span className="w-6 h-6 rounded-lg icon-box-3d-gold flex items-center justify-center text-[#451A03] shrink-0">
                    <Trophy className="w-3.5 h-3.5" />
                  </span>
                  <span>Jumlah pemenang</span>
                </label>
                <span className="font-mono tabular-nums text-[12px] font-normal text-[#FACC15]">
                  {parsedWinners > 0 ? `${parsedWinners}x spin` : `1–${MAX_TOTAL_WINNERS}`}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {WINNER_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setWinnersInput(String(preset));
                      setLocalCreateError(null);
                    }}
                    className={`h-10 rounded-xl font-mono tabular-nums text-[13px] font-normal cursor-pointer ${
                      parsedWinners === preset ? 'chip-3d-active-red' : 'chip-3d-idle'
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
                className="w-full h-11 px-4 rounded-xl input-3d input-3d-red text-[#E8EAF0] placeholder:text-[#6E7588] font-mono tabular-nums text-[14px] focus:outline-none"
              />
            </div>

            {/* Duration */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[13px] font-normal text-[#E8EAF0]">
                  <span className="w-6 h-6 rounded-lg icon-box-3d-blue flex items-center justify-center text-white shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                  </span>
                  <span>Durasi pendaftaran</span>
                </span>
                <span className="font-mono tabular-nums text-[12px] font-normal text-[#9AA0B0]">
                  {formatDurationShort(selectedTotalSeconds)}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {DURATION_PRESETS.map((preset) => (
                  <button
                    key={preset.seconds}
                    type="button"
                    onClick={() => {
                      setMinutesInput(String(Math.floor(preset.seconds / 60)));
                      setSecondsInput(String(preset.seconds % 60));
                      setLocalCreateError(null);
                    }}
                    className={`h-10 rounded-xl font-mono tabular-nums text-[12px] font-normal cursor-pointer ${
                      parsedMinutes * 60 + parsedSeconds === preset.seconds
                        ? 'chip-3d-active-blue'
                        : 'chip-3d-idle'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="block text-[12px] font-normal text-[#9AA0B0]">Menit</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={minutesInput}
                    onChange={(e) => {
                      setMinutesInput(onlyDigits(e.target.value, 3));
                      setLocalCreateError(null);
                    }}
                    placeholder="0"
                    className="w-full h-11 px-3 rounded-xl input-3d text-[#E8EAF0] placeholder:text-[#6E7588] font-mono tabular-nums text-center text-[14px] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[12px] font-normal text-[#9AA0B0]">Detik</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={secondsInput}
                    onChange={(e) => {
                      setSecondsInput(onlyDigits(e.target.value, 2));
                      setLocalCreateError(null);
                    }}
                    placeholder="0"
                    className="w-full h-11 px-3 rounded-xl input-3d text-[#E8EAF0] placeholder:text-[#6E7588] font-mono tabular-nums text-center text-[14px] focus:outline-none"
                  />
                </label>
              </div>
              <p className="text-[12px] font-normal text-[#9AA0B0] leading-[1.5]">
                Waktu pendaftaran langsung berjalan begitu room selesai dibuat.
              </p>
            </div>

            {/* Admin PIN (automatically unique per room) */}
            <div className="space-y-2">
              <label htmlFor="create-pin" className="flex items-center gap-2 text-[13px] font-normal text-[#EEF2F7]">
                <span className="w-6 h-6 rounded-lg icon-box-3d-silver flex items-center justify-center text-[#070B1C] shrink-0">
                  <KeyRound className="w-3.5 h-3.5" />
                </span>
                <span>PIN admin room</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="create-pin"
                  type="text"
                  inputMode="numeric"
                  value={pin}
                  onChange={(e) => {
                    setPin(onlyDigits(e.target.value, 12));
                    setCopiedPin(false);
                    setLocalCreateError(null);
                  }}
                  placeholder="PIN admin 4–12 digit"
                  className="flex-1 min-w-0 h-11 px-4 rounded-xl input-3d text-[#EEF2F7] font-mono font-bold tracking-[0.22em] text-[15px] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyPin()}
                  aria-label="Salin PIN admin"
                  className="h-11 px-3.5 rounded-xl chip-3d-active-blue text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {copiedPin ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedPin ? 'Disalin' : 'Salin'}</span>
                </button>
              </div>
              <p className="text-[12px] font-semibold text-[#FF4D57] leading-[1.4]">
                Jangan sebar PIN admin room ini ke peserta!
              </p>
            </div>

            {activeError && (
              <p role="alert" className="text-[13px] font-normal text-[#FCA5A5] leading-[1.5]">
                {activeError}
              </p>
            )}

            <button
              type="submit"
              disabled={creating}
              className="w-full h-14 rounded-2xl btn-3d-red text-white text-[16px] font-bold tracking-wide flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <PlusCircle className="w-5 h-5" />
              <span>{creating ? 'MEMBUAT ROOM...' : 'BUAT ROOM SPIN'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  // DAFTAR SPIN view
  return (
    <div className="max-w-2xl mx-auto py-5 sm:py-8 px-4 space-y-4">
      <button
        type="button"
        onClick={() => openMode('home')}
        className="inline-flex items-center gap-1.5 h-10 px-3 -ml-2 rounded-xl text-[13px] font-normal text-[#9AA0B0] hover:text-[#E8EAF0] hover:bg-white/6 transition-colors cursor-pointer"
      >
        <ChevronLeft className="w-4 h-4" />
        <span>Kembali</span>
      </button>

      {/* Join by code */}
      <div className="relative overflow-hidden card-3d-hero rounded-3xl p-5 space-y-4 animate-stage-in">
        <WebCorner position="top-right" size={112} tint="silver" />
        <div className="relative z-10 flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl icon-box-3d-blue flex items-center justify-center text-white shrink-0">
            <SpiderEmblem size={22} color="#FFFFFF" />
          </span>
          <div>
            <h1 className="text-[20px] font-bold text-[#EEF2F7] leading-[1.3]">
              Daftar Spin
            </h1>
            <p className="text-[13px] font-normal text-[#9AA5BC] leading-[1.5]">
              Masukkan kode 4 angka, tempel link room, atau pilih dari daftar.
            </p>
          </div>
        </div>

        <form onSubmit={handleJoinCodeSubmit} className="relative z-10 flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={codeInput}
            onChange={(e) => {
              setCodeInput(e.target.value);
              if (joinError) onClearErrors();
            }}
            placeholder="Tempel link atau kode 4 angka"
            aria-label="Link Room atau Kode 4 Angka"
            className="w-full sm:flex-1 sm:min-w-0 h-12 shrink-0 px-4 rounded-xl input-3d text-[#EEF2F7] placeholder:text-[#6E7891] font-mono text-[14px] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!isFourDigitCode(codeInput) && !normalizeRoomId(codeInput)}
            className="h-12 px-6 rounded-xl btn-3d-blue text-white text-[16px] font-bold tracking-wide flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
          >
            <span>MASUK</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {joinError && (
          <p role="alert" className="relative z-10 text-[13px] font-normal text-[#FCA5A5] leading-[1.5]">
            {joinError}
          </p>
        )}
      </div>

      {/* Active Rooms List */}
      <div className="relative card-3d rounded-3xl overflow-hidden animate-stage-in">
        <WebCorner position="bottom-right" size={88} tint="blue" />
        <div className="relative z-10 flex items-center justify-between gap-3 px-5 py-3.5 border-b web-divider">
          <h2 className="text-[16px] font-normal text-[#EEF2F7] leading-[1.5]">
            Room Tersedia
          </h2>
          <div className="flex items-center gap-2.5">
            {!loadError && (
              <span className="font-mono tabular-nums text-[12px] font-normal text-[#9AA0B0]">
                {rooms.length} room
              </span>
            )}
            {onRefreshRooms && (
              <button
                type="button"
                disabled={loadingRooms}
                onClick={onRefreshRooms}
                aria-label="Muat ulang daftar room"
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg btn-3d-dark text-[#E8EAF0] text-[12px] font-normal cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                <span>Muat ulang</span>
              </button>
            )}
          </div>
        </div>

        {!loadError && rooms.length > 5 && (
          <div className="px-5 pt-3 pb-2 border-b border-white/8">
            <div className="relative">
              <Search className="w-4 h-4 text-[#9AA0B0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama atau kode room..."
                className="w-full h-10 pl-10 pr-4 rounded-xl input-3d text-[13px] text-[#E8EAF0] placeholder:text-[#6E7588] focus:outline-none"
              />
            </div>
          </div>
        )}

        <div className="divide-y divide-white/8 max-h-[440px] overflow-y-auto custom-scroll">
          {loadingRooms ? (
            <div className="p-5 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-14 rounded-2xl bg-white/5" />
              ))}
            </div>
          ) : loadError ? (
            <div className="px-5 py-10 text-center space-y-3.5">
              <p role="alert" className="text-[13px] font-normal text-[#FCA5A5] max-w-md mx-auto leading-[1.5]">
                {loadError}
              </p>
              {onRefreshRooms && (
                <button
                  type="button"
                  onClick={onRefreshRooms}
                  className="inline-flex h-11 px-5 rounded-2xl btn-3d-blue text-white text-[14px] font-bold items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Coba Lagi</span>
                </button>
              )}
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="px-5 py-10 text-center space-y-3">
              <MiniWheelEmblem size={72} dimmed />
              <p className="text-[13px] font-normal text-[#E8EAF0]">
                {rooms.length === 0 ? 'Belum ada room spin yang dibuat' : 'Room tidak ditemukan'}
              </p>
              {rooms.length === 0 && (
                <button
                  type="button"
                  onClick={() => openMode('create')}
                  className="inline-flex h-12 px-6 rounded-2xl btn-3d-red text-white text-[16px] font-bold items-center gap-2 cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>BUAT SPIN</span>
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
              const savedPin = isOwnerUnlocked ? roomPins?.[roomSlug] : undefined;
              const isGeneratingPin = generatingPinRoomId === roomSlug;

              return (
                <div
                  key={roomSlug || roomCode}
                  className="w-full px-5 py-3.5 space-y-2 hover:bg-white/[0.03] transition-colors"
                >
                  {isOwnerUnlocked && (
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-[#1A1407]/85 border border-[#FACC15]/35 px-2.5 py-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <KeyRound className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
                        <span className="text-[11px] font-medium text-[#CBD5E1] shrink-0">PIN:</span>
                        {savedPin ? (
                          <span className="font-mono font-bold tracking-[0.16em] text-[13px] text-[#FEF08A] tabular-nums">
                            {savedPin}
                          </span>
                        ) : loadingRoomPins ? (
                          <span className="text-[11px] text-[#9AA6BF]">Memuat...</span>
                        ) : (
                          <span className="text-[11px] text-[#FDBA74]">Belum tersimpan</span>
                        )}
                      </div>

                      {savedPin ? (
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await copyTextToClipboard(savedPin);
                            if (ok) {
                              setCopiedRoomPinId(roomSlug);
                              window.setTimeout(() => {
                                setCopiedRoomPinId((cur) => (cur === roomSlug ? null : cur));
                              }, 2000);
                            }
                          }}
                          className="h-6 px-2 rounded-md bg-[#FACC15]/15 hover:bg-[#FACC15]/25 border border-[#FACC15]/40 text-[#FEF08A] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          {copiedRoomPinId === roomSlug ? (
                            <>
                              <Check className="w-3 h-3 text-[#4ADE80]" />
                              <span>Disalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Salin</span>
                            </>
                          )}
                        </button>
                      ) : !loadingRoomPins && onSetRoomPin && roomSlug ? (
                        <button
                          type="button"
                          disabled={isGeneratingPin}
                          onClick={async () => {
                            setGeneratingPinRoomId(roomSlug);
                            try {
                              await onSetRoomPin(roomSlug, roomCode, r.title, generateNumericRoomCode(6));
                            } finally {
                              setGeneratingPinRoomId(null);
                            }
                          }}
                          className="h-6 px-2 rounded-md btn-3d-blue text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          <RefreshCw className={`w-3 h-3 ${isGeneratingPin ? 'animate-spin' : ''}`} />
                          <span>{isGeneratingPin ? 'Membuat...' : 'Buat PIN'}</span>
                        </button>
                      ) : null}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    disabled={isDeletingThis}
                    onClick={() => void onJoinRoomByCode(roomSlug || roomCode)}
                    className="flex-1 min-w-0 text-left space-y-1 cursor-pointer disabled:opacity-50"
                  >
                    <p className="text-[14px] font-bold text-[#EEF2F7] leading-[1.5] flex items-center gap-1.5 min-w-0">
                      <span className="truncate"><EmojiText text={r.title} size={15} /></span>
                      {createdRoomIds?.has(roomSlug) && (
                        <span className="shrink-0 text-[10.5px] font-semibold text-[#FDE047]">
                          · Room Kamu
                        </span>
                      )}
                    </p>
                    <p className="text-[12px] font-normal text-[#9AA5BC] flex items-center gap-1.5 flex-wrap leading-[1.5]">
                      <span className="font-mono text-[#60A5FA]">
                        /{roomSlug}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {count}/{max} peserta
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{targetW} pemenang</span>
                      {r.prize?.trim() && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#FDE047]">Hadiah: {r.prize.trim()}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className={closed ? 'text-[#FF4D57]' : 'text-[#60A5FA]'}>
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
                        className="h-9 px-3 rounded-xl btn-3d-red text-white text-[12px] font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {isDeletingThis ? 'Hapus...' : 'Hapus'}
                      </button>
                      <button
                        type="button"
                        disabled={isDeletingThis}
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-9 px-2.5 rounded-xl btn-3d-dark text-[#E8EAF0] text-[12px] font-normal cursor-pointer disabled:opacity-50"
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
                          className="w-10 h-10 rounded-xl bg-[#EF4444]/14 hover:bg-[#EF4444]/24 text-[#FF657B] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isDeletingThis}
                        onClick={() => void onJoinRoomByCode(roomSlug || roomCode)}
                        aria-label={`Masuk ke room ${r.title}`}
                        className="w-10 h-10 rounded-xl btn-3d-dark text-[#E8EAF0] flex items-center justify-center cursor-pointer disabled:opacity-50"
                      >
                        {closed ? <Lock className="w-4 h-4 text-[#FF657B]" /> : <ArrowRight className="w-4 h-4 text-[#60A5FA]" />}
                      </button>
                    </div>
                  )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
