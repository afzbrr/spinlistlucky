import { memo, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Lock, Search, Trash2, UserPlus } from 'lucide-react';
import { MAX_NAME_LENGTH, type ParticipantData } from '../types';
import { formatTimeHHMMSS } from '../utils/helpers';
import { EmojiText } from './AppleEmoji';
import { MiniWheelEmblem } from './MiniWheelEmblem';
import { SpiderEmblem, WebCorner } from './SpiderMark';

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
  const badgeClass =
    order % 3 === 1
      ? 'icon-box-3d-red text-white'
      : order % 3 === 2
        ? 'icon-box-3d-blue text-white'
        : 'icon-box-3d-silver text-[#070B1C]';

  return (
    <li
      className={`animate-row-pop flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border transition-colors ${
        isRecent
          ? 'bg-[#1450C8]/26 border-[#60A5FA]/55'
          : 'bg-[#091024]/88 border-[#E2E8F0]/12 hover:border-[#FF2E38]/40'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span
          className={`w-7 h-7 rounded-full font-mono tabular-nums text-[12px] font-normal flex items-center justify-center shrink-0 ${badgeClass}`}
        >
          {order}
        </span>
        <div className="min-w-0">
          <p className="text-[14px] font-bold text-[#E8EAF0] leading-[1.5] truncate">
            <EmojiText text={participant.name} size={15} />
          </p>
          <p className="font-mono tabular-nums text-[12px] font-normal text-[#9AA0B0] leading-none">
            {timeText}
          </p>
        </div>
      </div>

      {isAdminUnlocked && (
        <button
          type="button"
          onClick={() => onRemoveParticipant(participant)}
          aria-label={`Hapus ${participant.name}`}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[#9AA0B0] hover:text-[#FF657B] hover:bg-[#EF4444]/16 transition-colors shrink-0 cursor-pointer"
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

  const hasName = Boolean(nameInput.trim());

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
      {/* Join Form Card */}
      <div className="relative overflow-hidden card-3d-hero rounded-3xl p-4 sm:p-5">
        <WebCorner position="top-right" size={86} tint="red" />
        <div className="relative z-10">
        {myJoinedEntry ? (
          <div className="flex flex-col items-center justify-center py-3 text-center space-y-2">
            <div className="w-10 h-10 rounded-xl icon-box-3d-blue text-white flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <p className="text-[14px] font-bold text-[#E8EAF0]">Kamu sudah terdaftar</p>
            <p className="text-[13px] font-normal text-[#9AA0B0] leading-[1.5]">
              Terdaftar sebagai{' '}
              <span className="font-bold text-[#60A5FA]">
                <EmojiText text={myJoinedEntry.name} size={15} />
              </span>
              . 1 orang hanya bisa memasukkan 1 nama.
            </p>
          </div>
        ) : isClosed || isFull ? (
          <div className="flex flex-col items-center justify-center py-3 text-center space-y-2">
            <div className="w-10 h-10 rounded-xl icon-box-3d-red text-white flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <p className="text-[14px] font-bold text-[#E8EAF0]">
              {isFull && !isClosed ? 'Kuota peserta sudah penuh' : 'Pendaftaran ditutup'}
            </p>
            <p className="text-[13px] font-normal text-[#9AA0B0] leading-[1.5]">
              {isFull && !isClosed
                ? `Daftar sudah mencapai batas maksimal ${participants.length}/${maxParticipants} peserta.`
                : 'Waktu sudah habis. Nama baru tidak bisa masuk ke daftar.'}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-2.5" noValidate>
            <label
              htmlFor="participant-name"
              className="block text-[13px] font-normal text-[#E8EAF0] leading-[1.5]"
            >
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
                className="w-full sm:flex-1 sm:min-w-0 h-12 shrink-0 px-4 rounded-xl input-3d text-[#E8EAF0] placeholder:text-[#6E7588] text-[14px] focus:outline-none disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={submitting || !hasName}
                className={`h-12 px-5 rounded-xl text-[16px] font-bold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                  hasName
                    ? 'btn-3d-blue text-white'
                    : 'btn-3d-dark text-[#6E7588] opacity-65'
                }`}
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>{submitting ? 'Proses...' : 'Masuk List'}</span>
              </button>
            </div>

            {errorMsg && (
              <p role="alert" className="text-[13px] font-normal text-[#FCA5A5] leading-[1.5]">
                {errorMsg}
              </p>
            )}
            {successMsg && !errorMsg && (
              <p role="status" className="text-[13px] font-normal text-[#60A5FA] leading-[1.5]">
                {successMsg}
              </p>
            )}
          </form>
        )}
        </div>
      </div>

      {/* Realtime Participant List */}
      <div className="relative card-3d rounded-3xl overflow-hidden">
        <WebCorner position="bottom-right" size={92} tint="silver" />
        <div className="relative z-10 flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b web-divider">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-lg icon-box-3d-red flex items-center justify-center text-white shrink-0">
              <SpiderEmblem size={16} color="#FFFFFF" />
            </span>
            <h2 className="text-[16px] font-normal text-[#EEF2F7] leading-[1.5] truncate">
              Daftar Peserta
            </h2>
          </div>
          <span className="font-mono tabular-nums text-[12px] font-normal text-[#9AA5BC] shrink-0">
            {participants.length}/{maxParticipants}
          </span>
        </div>

        {participants.length > 10 && (
          <div className="px-4 sm:px-5 pt-3 pb-2 border-b border-white/8">
            <div className="relative">
              <Search className="w-4 h-4 text-[#9AA0B0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama peserta..."
                aria-label="Cari nama peserta"
                className="w-full h-10 pl-10 pr-4 rounded-xl input-3d text-[13px] text-[#E8EAF0] placeholder:text-[#6E7588] focus:outline-none"
              />
            </div>
          </div>
        )}

        <div className="max-h-[420px] lg:max-h-[470px] overflow-y-auto custom-scroll p-3">
          {loading ? (
            <div className="space-y-2 p-1">
              {[1, 2, 3].map((row) => (
                <div key={row} className="h-12 rounded-2xl bg-white/5" />
              ))}
            </div>
          ) : participants.length === 0 ? (
            <div className="px-4 py-8 text-center space-y-2.5">
              <MiniWheelEmblem size={76} dimmed />
              <div className="space-y-1">
                <p className="text-[13px] font-normal text-[#E8EAF0]">Belum ada peserta</p>
                <p className="text-[12px] font-normal text-[#9AA0B0] leading-[1.5]">
                  Jadilah yang pertama masuk ke daftar di atas.
                </p>
              </div>
            </div>
          ) : visibleParticipants.length === 0 ? (
            <div className="px-5 py-8 text-center text-[13px] font-normal text-[#9AA0B0]">
              Tidak ada nama yang cocok dengan &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            <ul className="space-y-2" aria-label="Daftar peserta SPIN LIST LUCKY">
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
