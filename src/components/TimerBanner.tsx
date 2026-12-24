import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Clock, Lock, Play, RotateCcw, SlidersHorizontal, Square } from 'lucide-react';
import { MAX_DURATION_SECONDS, MIN_DURATION_SECONDS, type RoomStatus } from '../types';
import { formatCountdown, formatDurationShort } from '../utils/helpers';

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

  let statusLabel = 'Siap dimulai · Pendaftaran terbuka';
  let statusColor = 'text-[#60A5FA]';
  let StatusIcon = CheckCircle2;

  if (isClosed) {
    statusLabel = 'Waktu habis · Pendaftaran ditutup';
    statusColor = 'text-[#F87171]';
    StatusIcon = Lock;
  } else if (isFull) {
    statusLabel = 'Kuota penuh · Siap diundi!';
    statusColor = 'text-[#F87171]';
    StatusIcon = Lock;
  } else if (status === 'running') {
    statusLabel = isUrgent ? 'Segera habis · Buruan masuk!' : 'Timer berjalan · Pendaftaran terbuka';
    statusColor = isUrgent ? 'text-[#F87171]' : 'text-[#60A5FA]';
    StatusIcon = Clock;
  }

  const barColor = isClosed || isUrgent ? 'bg-[#EF4444]' : status === 'running' ? 'bg-[#2563EB]' : 'bg-white/20';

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
    <div className="bg-[#121726] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className={`flex items-center gap-1.5 text-xs sm:text-sm font-semibold ${statusColor}`}>
            <StatusIcon className="w-4 h-4 shrink-0" />
            <span className="truncate">{statusLabel}</span>
          </div>
          <p className="text-xs text-[#9AA6BF]">
            Durasi {formatDurationShort(durationSeconds)} <span aria-hidden="true">·</span>{' '}
            <span className="font-mono tabular-nums">
              {participantCount}/{maxParticipants}
            </span>{' '}
            peserta
          </p>
        </div>

        <div
          className={`font-mono tabular-nums text-3xl sm:text-4xl font-bold tracking-tight shrink-0 ${
            isClosed || isUrgent ? 'text-[#F87171]' : 'text-[#F4F6FB]'
          }`}
          aria-live="off"
        >
          {displayTime}
        </div>
      </div>

      <div className="h-2 w-full rounded-full bg-[#0B0E17] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ease-linear ${barColor}`}
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </div>

      {isAdminUnlocked && (
        <button
          type="button"
          onClick={() => setShowPicker((prev) => !prev)}
          className="w-full h-11 px-3.5 rounded-xl bg-[#1A2135] hover:bg-[#222B44] text-[#F4F6FB] text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer"
          aria-expanded={showPicker}
        >
          <span className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#60A5FA]" />
            <span>Atur Waktu Timer</span>
          </span>
          {showPicker ? (
            <ChevronUp className="w-4 h-4 text-[#9AA6BF]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#9AA6BF]" />
          )}
        </button>
      )}

      {isAdminUnlocked && showPicker && (
        <div className="pt-3 border-t border-white/8 space-y-3.5">
          <div className="grid grid-cols-6 gap-1.5">
            {PRESET_OPTIONS.map((preset) => {
              const active = parsedMinutes * 60 + parsedSeconds === preset.seconds;
              return (
                <button
                  key={preset.seconds}
                  type="button"
                  onClick={() => handlePreset(preset.seconds)}
                  className={`h-10 rounded-xl font-mono tabular-nums text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#0B0E17] text-[#F4F6FB] border border-white/10 hover:border-[#3B82F6]/60'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="block text-xs text-[#9AA6BF] font-medium">Menit</span>
              <input
                type="text"
                inputMode="numeric"
                value={minutesInput}
                onChange={(e) => setMinutesInput(onlyDigits(e.target.value, 3))}
                placeholder="0"
                className="w-full h-11 px-3 rounded-xl bg-[#0B0E17] border border-white/12 text-[#F4F6FB] font-mono tabular-nums text-center text-base focus:outline-none focus:border-[#3B82F6]"
              />
            </label>

            <label className="space-y-1">
              <span className="block text-xs text-[#9AA6BF] font-medium">Detik</span>
              <input
                type="text"
                inputMode="numeric"
                value={secondsInput}
                onChange={(e) => setSecondsInput(onlyDigits(e.target.value, 2))}
                placeholder="0"
                className="w-full h-11 px-3 rounded-xl bg-[#0B0E17] border border-white/12 text-[#F4F6FB] font-mono tabular-nums text-center text-base focus:outline-none focus:border-[#3B82F6]"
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
              className="h-12 px-4 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] active:bg-[#1D4ED8] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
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
                className="h-12 px-4 rounded-xl bg-[#EF4444]/18 hover:bg-[#EF4444]/28 text-[#FCA5A5] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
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
                className="h-12 px-4 rounded-xl bg-[#1A2135] hover:bg-[#222B44] text-[#F4F6FB] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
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
