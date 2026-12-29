import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import { MAX_DURATION_SECONDS, MIN_DURATION_SECONDS, type RoomStatus } from '../types';
import { formatCountdown, formatDurationShort } from '../utils/helpers';
import { WebCorner } from './SpiderMark';

interface TimerBannerProps {
  status: RoomStatus;
  durationSeconds: number;
  remainingMs: number;
  isClosed: boolean;
  isFull?: boolean;
  participantCount: number;
  maxParticipants: number;
  busy: boolean;
  isAdminUnlocked?: boolean;
  onStartTimer: (totalSeconds: number) => Promise<void>;
  onStopTimer: () => Promise<void>;
  onResetTimer: (totalSeconds: number) => Promise<void>;
}

const PRESET_OPTIONS = [
  { label: '30d', seconds: 30 },
  { label: '1m', seconds: 60 },
  { label: '2m', seconds: 120 },
  { label: '5m', seconds: 300 },
  { label: '10m', seconds: 600 },
  { label: '15m', seconds: 900 },
];

function onlyDigits(val: string, maxLen: number): string {
  return val.replace(/\D/g, '').slice(0, maxLen);
}

export function TimerBanner({
  status,
  durationSeconds,
  remainingMs,
  isClosed,
  isFull = false,
  participantCount,
  maxParticipants,
  busy,
  isAdminUnlocked = false,
  onStartTimer,
  onStopTimer,
  onResetTimer,
}: TimerBannerProps) {
  const [showPicker, setShowPicker] = useState(false);
  const [minutesInput, setMinutesInput] = useState(String(Math.floor(durationSeconds / 60)));
  const [secondsInput, setSecondsInput] = useState(String(durationSeconds % 60));

  useEffect(() => {
    setMinutesInput(String(Math.floor(durationSeconds / 60)));
    setSecondsInput(String(durationSeconds % 60));
  }, [durationSeconds]);

  useEffect(() => {
    if (!isAdminUnlocked && showPicker) {
      setShowPicker(false);
    }
  }, [isAdminUnlocked, showPicker]);

  const totalMs = Math.max(1, durationSeconds * 1000);
  const clampedRemainingMs = Math.max(0, Math.min(totalMs, remainingMs));
  const progress =
    status === 'running' && !isClosed
      ? clampedRemainingMs / totalMs
      : isClosed
        ? 0
        : 1;

  const isUrgent = status === 'running' && !isClosed && clampedRemainingMs <= 30_000;

  let displayTime = formatCountdown(totalMs);
  if (status === 'running') {
    displayTime = isClosed ? '00:00' : formatCountdown(clampedRemainingMs);
  } else if (status === 'closed') {
    displayTime = '00:00';
  }

  let statusLabel = 'Pendaftaran Dibuka';
  let statusColor = 'text-[#60A5FA]';
  let barGradient = 'linear-gradient(90deg, #1450C8 0%, #3B82F6 60%, #F8FAFC 100%)';
  let tipColor = '#F8FAFC';
  let StatusIcon = CheckCircle2;

  if (isClosed) {
    statusLabel = 'Waktu Habis · Ditutup';
    statusColor = 'text-[#FF4D57]';
    barGradient = 'linear-gradient(90deg, #8F1016 0%, #FF2E38 100%)';
    tipColor = '#FF4D57';
    StatusIcon = Lock;
  } else if (isFull) {
    statusLabel = 'Kuota Penuh · Siap Spin!';
    statusColor = 'text-[#FF4D57]';
    barGradient = 'linear-gradient(90deg, #8F1016 0%, #FF2E38 100%)';
    tipColor = '#FF4D57';
    StatusIcon = Lock;
  } else if (isUrgent) {
    statusLabel = 'Segera Habis · Buruan!';
    statusColor = 'text-[#FF6B73]';
    barGradient = 'linear-gradient(90deg, #E62429 0%, #F8FAFC 100%)';
    tipColor = '#FFFFFF';
    StatusIcon = AlertTriangle;
  } else if (status === 'running') {
    statusLabel = 'Pendaftaran Dibuka';
    statusColor = 'text-[#60A5FA]';
    barGradient = 'linear-gradient(90deg, #E62429 0%, #F8FAFC 48%, #2563EB 100%)';
    tipColor = '#F8FAFC';
    StatusIcon = CheckCircle2;
  }

  const parsedMinutes = Math.min(180, parseInt(minutesInput || '0', 10) || 0);
  const parsedSeconds = Math.min(59, parseInt(secondsInput || '0', 10) || 0);
  const selectedTotalSeconds = Math.max(
    MIN_DURATION_SECONDS,
    Math.min(MAX_DURATION_SECONDS, parsedMinutes * 60 + parsedSeconds)
  );

  const handlePreset = (sec: number) => {
    setMinutesInput(String(Math.floor(sec / 60)));
    setSecondsInput(String(sec % 60));
  };

  return (
    <div className="relative overflow-hidden card-3d-hero rounded-3xl p-4 sm:p-5 space-y-3">
      <WebCorner position="top-right" size={88} tint="silver" />
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <h2 className="text-[16px] font-normal text-[#E8EAF0] leading-[1.5]">
            Timer Pendaftaran
          </h2>
          <div className={`flex items-center gap-1.5 text-[12px] font-normal ${statusColor}`}>
            <StatusIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{statusLabel}</span>
          </div>
          <p className="text-[12px] font-normal text-[#9AA0B0] leading-[1.5]">
            Durasi {formatDurationShort(durationSeconds)} <span aria-hidden="true">·</span>{' '}
            <span className="font-mono tabular-nums text-[#E8EAF0]">
              {participantCount}/{maxParticipants}
            </span>{' '}
            peserta
          </p>
        </div>

        {/* Scoreboard Digital Clock Display — Spider-Man red/silver bezel */}
        <div
          className={`input-3d px-3.5 py-2 rounded-2xl border shrink-0 ${
            isUrgent || isClosed
              ? 'border-[#FF2E38]/65'
              : 'border-[#E2E8F0]/35'
          }`}
          aria-live="off"
        >
          <span
            className={`block scoreboard-digits text-[28px] font-normal leading-none ${
              isClosed || isUrgent ? 'text-[#FF434D]' : 'text-[#F8FAFC]'
            }`}
          >
            {displayTime}
          </span>
        </div>
      </div>

      {/* Shrinking progress bar (strictly transform: scaleX) */}
      <div className="relative h-2.5 w-full rounded-full input-3d overflow-hidden p-[2px]">
        <div
          className="relative h-full w-full rounded-full origin-left transition-transform duration-200 ease-linear"
          style={{
            background: barGradient,
            transform: `scaleX(${Math.max(0, Math.min(1, progress))})`,
          }}
        >
          {progress > 0.02 && (
            <span
              aria-hidden="true"
              className="absolute right-0 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full"
              style={{ backgroundColor: tipColor }}
            />
          )}
        </div>
      </div>

      {isAdminUnlocked && (
        <button
          type="button"
          onClick={() => setShowPicker((prev) => !prev)}
          className="w-full h-10 px-3.5 rounded-xl btn-3d-dark text-[#E8EAF0] text-[13px] font-bold flex items-center justify-between cursor-pointer"
          aria-expanded={showPicker}
        >
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#60A5FA]" />
            <span>Atur Waktu Timer</span>
          </span>
          {showPicker ? (
            <ChevronUp className="w-4 h-4 text-[#9AA0B0]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#9AA0B0]" />
          )}
        </button>
      )}

      {isAdminUnlocked && showPicker && (
        <div className="pt-3 border-t border-white/10 space-y-3.5 animate-tab-in">
          <div className="grid grid-cols-6 gap-1.5">
            {PRESET_OPTIONS.map((preset) => {
              const active = parsedMinutes * 60 + parsedSeconds === preset.seconds;
              return (
                <button
                  key={preset.seconds}
                  type="button"
                  onClick={() => handlePreset(preset.seconds)}
                  className={`h-10 rounded-xl font-mono tabular-nums text-xs sm:text-sm font-extrabold cursor-pointer ${
                    active ? 'chip-3d-active-blue' : 'chip-3d-idle'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="block text-xs text-[#B6C3DE] font-semibold">Menit</span>
              <input
                type="text"
                inputMode="numeric"
                value={minutesInput}
                onChange={(e) => setMinutesInput(onlyDigits(e.target.value, 3))}
                placeholder="0"
                className="w-full h-11 px-3 rounded-xl input-3d text-[#F8FAFC] font-mono tabular-nums text-center text-base focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="block text-xs text-[#B6C3DE] font-semibold">Detik</span>
              <input
                type="text"
                inputMode="numeric"
                value={secondsInput}
                onChange={(e) => setSecondsInput(onlyDigits(e.target.value, 2))}
                placeholder="0"
                className="w-full h-11 px-3 rounded-xl input-3d text-[#F8FAFC] font-mono tabular-nums text-center text-base focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                await onStartTimer(selectedTotalSeconds);
                setShowPicker(false);
              }}
              className="h-12 px-4 rounded-xl btn-3d-blue shimmer-btn text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>{status === 'running' ? 'Mulai Ulang' : 'Mulai Timer'}</span>
            </button>

            {status === 'running' && !isClosed ? (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  await onStopTimer();
                  setShowPicker(false);
                }}
                className="h-12 px-4 rounded-xl btn-3d-red text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                <Square className="w-4 h-4 fill-current shrink-0" />
                <span>Tutup List</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  await onResetTimer(selectedTotalSeconds);
                  setShowPicker(false);
                }}
                className="h-12 px-4 rounded-xl btn-3d-dark text-[#F8FAFC] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>Simpan & Reset</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
