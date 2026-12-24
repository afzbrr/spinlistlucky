import { memo, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Lock, Search, Trash2, UserPlus, Users } from 'lucide-react';
import { MAX_NAME_LENGTH, type ParticipantData } from '../types';
import { formatTimeHHMMSS } from '../utils/helpers';
import { EmojiText } from './AppleEmoji';

interface ParticipantPanelProps {
  participants: ParticipantData[];
  maxParticipants: number;
  isClosed: boolean;
  isFull: boolean;
  loading: boolean;
  submitting: boolean;
  errorMsg: string | null;
  successMsg: string | null;
  isAdminUnlocked: boolean;
  onJoin: (rawName: string) => Promise<boolean>;
  onClearFeedback: () => void;
  onRemoveParticipant: (participant: ParticipantData) => void;
  lastJoinedId: string | null;
  myJoinedEntry: { id: string; name: string } | null;
}

interface ParticipantRowProps {
  participant: ParticipantData;
  order: number;
  timeText: string;
  isRecent: boolean;
  isAdminUnlocked: boolean;
  onRemoveParticipant: (participant: ParticipantData) => void;
}

const ParticipantRow = memo(function ParticipantRow({
  participant,
  order,
  timeText,
  isRecent,
  isAdminUnlocked,
  onRemoveParticipant,
}: ParticipantRowProps) {
  const numColor = order % 2 === 1 ? 'text-[#F87171]' : 'text-[#60A5FA]';

  return (
    <li
      className={`flex items-center justify-between gap-3 px-4 sm:px-5 min-h-[54px] transition-colors ${
        isRecent ? 'bg-[#2563EB]/16' : 'hover:bg-white/[0.025]'
      }`}
    >
      <p className="text-[15px] text-[#F4F6FB] leading-snug min-w-0 truncate py-2.5">
        <span className={`font-mono tabular-nums font-semibold mr-1.5 ${numColor}`}>
          {order}.
        </span>
        <span className="font-medium">
          <EmojiText text={participant.name} size={17} />
        </span>
        <span className="text-[#6E7B96] mx-2" aria-hidden="true">
          -
        </span>
        <span className="font-mono tabular-nums text-xs sm:text-sm text-[#9AA6BF]">
          {timeText}
        </span>
      </p>

      {isAdminUnlocked && (
        <button
          type="button"
          onClick={() => onRemoveParticipant(participant)}
          aria-label={`Hapus ${participant.name}`}
          className="w-11 h-11 -mr-2 rounded-xl flex items-center justify-center text-[#9AA6BF] hover:text-[#F87171] hover:bg-[#EF4444]/15 transition-colors shrink-0 cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      )}
    </li>
  );
});

export const ParticipantPanel = memo(function ParticipantPanel({
  participants,
  maxParticipants,
  isClosed,
  isFull,
  loading,
  submitting,
  errorMsg,
  successMsg,
  isAdminUnlocked,
  onJoin,
  onClearFeedback,
  onRemoveParticipant,
  lastJoinedId,
  myJoinedEntry,
}: ParticipantPanelProps) {
  const [nameInput, setNameInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isClosed || isFull || submitting || myJoinedEntry) return;
    const ok = await onJoin(nameInput);
    if (ok) {
      setNameInput('');
    }
  };

  const formattedRows = useMemo(() => {
    return participants.map((participant, index) => {
      const dateObj = participant.joinedAt
        ? participant.joinedAt.toDate()
        : new Date(participant.joinedAtMs);
      return {
        participant,
        order: index + 1,
        timeText: formatTimeHHMMSS(dateObj),
        lowerName: participant.name.toLowerCase(),
      };
    });
  }, [participants]);

  const visibleParticipants = useMemo(() => {
    const trimmedSearch = searchQuery.trim().toLowerCase();
    if (!trimmedSearch) return formattedRows;
    return formattedRows.filter((row) => row.lowerName.includes(trimmedSearch));
  }, [formattedRows, searchQuery]);

  return (
    <div className="space-y-4">
      {/* Join Form */}
      <div className="bg-[#121726] border border-white/10 rounded-2xl p-4 sm:p-5">
        {myJoinedEntry ? (
          <div className="flex flex-col items-center justify-center py-5 text-center space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-[#2563EB]/20 text-[#60A5FA] flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <p className="text-base font-semibold text-[#F4F6FB]">
              Kamu sudah terdaftar
            </p>
            <p className="text-sm text-[#9AA6BF]">
              Terdaftar sebagai{' '}
              <span className="font-semibold text-[#F4F6FB]">
                <EmojiText text={myJoinedEntry.name} size={16} />
              </span>
              . 1 orang hanya bisa memasukkan 1 nama.
            </p>
          </div>
        ) : isClosed || isFull ? (
          <div className="flex flex-col items-center justify-center py-5 text-center space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-[#EF4444]/18 text-[#F87171] flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <p className="text-base font-semibold text-[#F4F6FB]">
              {isFull && !isClosed ? 'Kuota peserta sudah penuh' : 'Pendaftaran ditutup'}
            </p>
            <p className="text-sm text-[#9AA6BF]">
              {isFull && !isClosed
                ? `Daftar sudah mencapai batas maksimal ${participants.length}/${maxParticipants} peserta.`
                : 'Waktu sudah habis. Nama baru tidak bisa masuk ke daftar.'}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3" noValidate>
            <label htmlFor="participant-name" className="block text-sm font-semibold text-[#F4F6FB]">
              Masukkan namamu
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="participant-name"
                type="text"
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  if (errorMsg || successMsg) onClearFeedback();
                }}
                maxLength={MAX_NAME_LENGTH}
                placeholder="Contoh: Budi"
                autoComplete="name"
                disabled={submitting}
                className="w-full sm:flex-1 sm:min-w-0 h-13 shrink-0 px-4 rounded-2xl bg-[#0B0E17] border border-white/12 text-[#F4F6FB] placeholder:text-[#6E7B96] text-base focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#2563EB]/30 transition-colors disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={submitting || !nameInput.trim()}
                className="h-13 px-6 rounded-2xl bg-[#2563EB] hover:bg-[#3B82F6] active:bg-[#1D4ED8] text-white font-bold text-base flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <UserPlus className="w-5 h-5 shrink-0" />
                <span>{submitting ? 'Menyimpan...' : 'Masuk List'}</span>
              </button>
            </div>

            {errorMsg && (
              <p role="alert" className="text-sm font-medium text-[#FCA5A5] pt-0.5">
                {errorMsg}
              </p>
            )}
            {successMsg && !errorMsg && (
              <p role="status" className="text-sm font-medium text-[#60A5FA] pt-0.5">
                {successMsg}
              </p>
            )}
          </form>
        )}
      </div>

      {/* Realtime Participant List */}
      <div className="bg-[#121726] border border-white/10 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-white/8">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="w-4 h-4 text-[#60A5FA] shrink-0" />
            <h2 className="text-base font-semibold text-[#F4F6FB] truncate">Daftar Peserta</h2>
          </div>
          <span className="font-mono tabular-nums text-sm text-[#9AA6BF] shrink-0">
            {participants.length}/{maxParticipants}
          </span>
        </div>

        {participants.length > 10 && (
          <div className="px-4 sm:px-5 pt-3 pb-2 border-b border-white/6">
            <div className="relative">
              <Search className="w-4 h-4 text-[#6E7B96] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama peserta..."
                aria-label="Cari nama peserta"
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#0B0E17] border border-white/10 text-sm text-[#F4F6FB] placeholder:text-[#6E7B96] focus:outline-none focus:border-[#3B82F6]/80"
              />
            </div>
          </div>
        )}

        <div className="max-h-[420px] lg:max-h-[470px] overflow-y-auto custom-scroll">
          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((row) => (
                <div key={row} className="h-10 rounded-xl bg-white/5 animate-pulse" />
              ))}
            </div>
          ) : participants.length === 0 ? (
            <div className="px-5 py-12 text-center space-y-1.5">
              <p className="text-sm font-medium text-[#F4F6FB]">Belum ada peserta</p>
              <p className="text-xs text-[#9AA6BF]">
                Jadilah yang pertama masuk ke daftar di atas.
              </p>
            </div>
          ) : visibleParticipants.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-[#9AA6BF]">
              Tidak ada nama yang cocok dengan &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            <ul className="divide-y divide-white/6" aria-label="Daftar peserta SPIN LIST LUCKY">
              {visibleParticipants.map(({ participant, order, timeText }) => (
                <ParticipantRow
                  key={participant.id}
                  participant={participant}
                  order={order}
                  timeText={timeText}
                  isRecent={lastJoinedId === participant.id}
                  isAdminUnlocked={isAdminUnlocked}
                  onRemoveParticipant={onRemoveParticipant}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
});
