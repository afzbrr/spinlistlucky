import { memo, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Crown,
  MessageCircle,
  Plus,
  Reply,
  Send,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import {
  CHAT_REACTION_EMOJI,
  CHAT_REACTION_KEYS,
  MAX_CHAT_MESSAGE_LENGTH,
  MAX_NAME_LENGTH,
  type ChatMessageData,
  type ChatReactionKey,
} from '../types';
import { AppleEmoji, EmojiText, PICKER_EMOJI_GROUPS } from './AppleEmoji';

interface RoomChatProps {
  messages: ChatMessageData[];
  loading: boolean;
  myDeviceId: string;
  defaultSenderName: string;
  isAdminUnlocked: boolean;
  isOwnerUnlocked: boolean;
  sending: boolean;
  errorMsg: string | null;
  onSendMessage: (input: {
    senderName: string;
    text: string;
    replyTo: { id: string; senderName: string; text: string } | null;
  }) => Promise<boolean>;
  onToggleReaction: (messageId: string, reactionKey: ChatReactionKey) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onClearError: () => void;
  className?: string;
  compactHeader?: boolean;
}

const QUICK_REACTIONS: ChatReactionKey[] = ['heart', 'fire', 'laugh', 'thumbsup', 'clap', 'party'];

function formatChatTime(msg: ChatMessageData): string {
  const date = msg.createdAt ? msg.createdAt.toDate() : new Date(msg.createdAtMs);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

interface ChatBubbleProps {
  msg: ChatMessageData;
  isMine: boolean;
  canDelete: boolean;
  isMenuOpen: boolean;
  isConfirmDelete: boolean;
  isHighlighted: boolean;
  showMoreReactions: boolean;
  myDeviceId: string;
  onOpenMenu: (id: string | null) => void;
  onToggleMoreReactions: (id: string) => void;
  onReply: (msg: ChatMessageData) => void;
  onReact: (messageId: string, key: ChatReactionKey) => void;
  onRequestDelete: (id: string) => void;
  onConfirmDelete: (id: string) => void;
  onCancelDelete: () => void;
  onJumpToMessage: (id: string) => void;
}

const ChatBubble = memo(function ChatBubble({
  msg,
  isMine,
  canDelete,
  isMenuOpen,
  isConfirmDelete,
  isHighlighted,
  showMoreReactions,
  myDeviceId,
  onOpenMenu,
  onToggleMoreReactions,
  onReply,
  onReact,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
  onJumpToMessage,
}: ChatBubbleProps) {
  const timeText = useMemo(() => formatChatTime(msg), [msg.createdAt, msg.createdAtMs]);

  const activeReactions = useMemo(() => {
    const entries: Array<{ key: ChatReactionKey; count: number; reactedByMe: boolean }> = [];
    for (const key of CHAT_REACTION_KEYS) {
      const list = msg.reactions?.[key];
      if (Array.isArray(list) && list.length > 0) {
        entries.push({
          key,
          count: list.length,
          reactedByMe: list.includes(myDeviceId),
        });
      }
    }
    return entries;
  }, [msg.reactions, myDeviceId]);

  return (
    <div
      id={`chat-msg-${msg.id}`}
      className={`group relative flex flex-col ${isMine ? 'items-end' : 'items-start'} transition-colors duration-500 rounded-2xl ${
        isHighlighted ? 'bg-[#2563EB]/18 px-1.5 py-1 -mx-1.5' : ''
      }`}
    >
      {/* Bubble + Quick Action Bar */}
      <div
        className={`relative max-w-[88%] sm:max-w-[78%] flex flex-col ${
          isMine ? 'items-end' : 'items-start'
        }`}
      >
        <div
          onClick={() => onOpenMenu(isMenuOpen ? null : msg.id)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenMenu(isMenuOpen ? null : msg.id);
            }
          }}
          className={`w-full rounded-2xl px-3.5 py-2.5 cursor-pointer select-text transition-colors ${
            isMine
              ? 'bg-[#1D4ED8] hover:bg-[#2563EB] text-white rounded-br-md'
              : 'bg-[#1A2135] hover:bg-[#222B44] text-[#F4F6FB] border border-white/8 rounded-bl-md'
          }`}
        >
          {/* Sender header */}
          <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
            <span
              className={`text-xs font-bold leading-tight ${
                isMine
                  ? 'text-blue-100'
                  : msg.isHost
                    ? 'text-[#FCA5A5]'
                    : 'text-[#60A5FA]'
              }`}
            >
              <EmojiText text={msg.senderName} size={13} />
            </span>
            {msg.isHost && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#DC2626]/25 text-[#FCA5A5] text-[10px] font-bold leading-none">
                <Crown className="w-2.5 h-2.5" />
                <span>Host</span>
              </span>
            )}
          </div>

          {/* Reply quote block (clickable to jump to original) */}
          {msg.replyToId && msg.replyToText && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onJumpToMessage(msg.replyToId!);
              }}
              className={`w-full text-left mb-2 pl-2.5 pr-2 py-1.5 rounded-lg border-l-2 transition-colors cursor-pointer ${
                isMine
                  ? 'bg-black/20 border-blue-200 hover:bg-black/30'
                  : 'bg-[#0B0E17]/60 border-[#3B82F6] hover:bg-[#0B0E17]/85'
              }`}
            >
              <p
                className={`text-[11px] font-semibold truncate ${
                  isMine ? 'text-blue-100' : 'text-[#60A5FA]'
                }`}
              >
                <EmojiText text={msg.replyToName || 'Pesan'} size={12} />
              </p>
              <p
                className={`text-xs truncate ${
                  isMine ? 'text-blue-100/85' : 'text-[#9AA6BF]'
                }`}
              >
                <EmojiText text={msg.replyToText} size={13} />
              </p>
            </button>
          )}

          {/* Message body with Apple emojis */}
          <p className="text-[14px] leading-relaxed whitespace-pre-wrap break-words">
            <EmojiText text={msg.text} size={20} />
          </p>

          {/* Timestamp */}
          <p
            className={`mt-1 text-[10px] font-mono tabular-nums text-right leading-none ${
              isMine ? 'text-blue-100/75' : 'text-[#6E7B96]'
            }`}
          >
            {timeText}
          </p>
        </div>

        {/* Reaction Pills Row */}
        {activeReactions.length > 0 && (
          <div
            className={`flex flex-wrap gap-1 mt-1 ${isMine ? 'justify-end' : 'justify-start'}`}
          >
            {activeReactions.map(({ key, count, reactedByMe }) => (
              <button
                key={key}
                type="button"
                onClick={() => onReact(msg.id, key)}
                className={`inline-flex items-center gap-1 h-7 px-2 rounded-full text-xs font-semibold transition-all active:scale-95 cursor-pointer border ${
                  reactedByMe
                    ? 'bg-[#2563EB]/30 border-[#60A5FA]/70 text-white'
                    : 'bg-[#1A2135] border-white/10 text-[#CBD5E1] hover:border-white/25'
                }`}
                aria-label={`Reaksi ${CHAT_REACTION_EMOJI[key]} (${count})`}
              >
                <AppleEmoji emoji={CHAT_REACTION_EMOJI[key]} size={15} />
                <span className="font-mono tabular-nums text-[11px]">{count}</span>
              </button>
            ))}
          </div>
        )}

        {/* Telegram-style Action Bar (visible when tapped on mobile or clicked on desktop) */}
        {isMenuOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`mt-1.5 z-20 flex flex-col gap-1.5 bg-[#0F1422] border border-white/14 rounded-2xl p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.6)] animate-modal-pop ${
              isMine ? 'items-end' : 'items-start'
            }`}
          >
            {/* Quick emoji reactions */}
            <div className="flex items-center gap-0.5 flex-wrap">
              {QUICK_REACTIONS.map((key) => {
                const reactedByMe = msg.reactions?.[key]?.includes(myDeviceId);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      onReact(msg.id, key);
                      onOpenMenu(null);
                    }}
                    className={`w-8 h-8 rounded-xl flex items-center justify-center transition-transform hover:scale-125 active:scale-95 cursor-pointer ${
                      reactedByMe ? 'bg-[#2563EB]/35' : 'hover:bg-white/10'
                    }`}
                    aria-label={`Beri reaksi ${CHAT_REACTION_EMOJI[key]}`}
                  >
                    <AppleEmoji emoji={CHAT_REACTION_EMOJI[key]} size={20} />
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => onToggleMoreReactions(msg.id)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-[#9AA6BF] hover:text-[#F4F6FB] hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Emoji reaksi lainnya"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {/* Extra reactions row */}
            {showMoreReactions && (
              <div className="flex items-center gap-0.5 flex-wrap pt-1 border-t border-white/8">
                {CHAT_REACTION_KEYS.filter((k) => !QUICK_REACTIONS.includes(k)).map((key) => {
                  const reactedByMe = msg.reactions?.[key]?.includes(myDeviceId);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        onReact(msg.id, key);
                        onOpenMenu(null);
                      }}
                      className={`w-8 h-8 rounded-xl flex items-center justify-center transition-transform hover:scale-125 active:scale-95 cursor-pointer ${
                        reactedByMe ? 'bg-[#2563EB]/35' : 'hover:bg-white/10'
                      }`}
                      aria-label={`Beri reaksi ${CHAT_REACTION_EMOJI[key]}`}
                    >
                      <AppleEmoji emoji={CHAT_REACTION_EMOJI[key]} size={20} />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Reply / Delete buttons */}
            <div className="flex items-center gap-1 pt-1 border-t border-white/8 w-full justify-end">
              <button
                type="button"
                onClick={() => {
                  onReply(msg);
                  onOpenMenu(null);
                }}
                className="h-8 px-2.5 rounded-xl bg-white/6 hover:bg-white/12 text-xs font-semibold text-[#F4F6FB] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Reply className="w-3.5 h-3.5 text-[#60A5FA]" />
                <span>Balas</span>
              </button>

              {canDelete &&
                (isConfirmDelete ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onConfirmDelete(msg.id);
                        onOpenMenu(null);
                      }}
                      className="h-8 px-2.5 rounded-xl bg-[#DC2626] hover:bg-[#EF4444] text-white text-xs font-bold cursor-pointer"
                    >
                      Ya, Hapus
                    </button>
                    <button
                      type="button"
                      onClick={onCancelDelete}
                      className="h-8 px-2 rounded-xl bg-white/8 hover:bg-white/14 text-xs text-[#CBD5E1] font-medium cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onRequestDelete(msg.id)}
                    className="h-8 px-2.5 rounded-xl bg-[#EF4444]/15 hover:bg-[#EF4444]/28 text-xs font-semibold text-[#FCA5A5] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

const CHAT_NAME_STORAGE_KEY = 'spinlist_chat_name_v1';

export const RoomChat = memo(function RoomChat({
  messages,
  loading,
  myDeviceId,
  defaultSenderName,
  isAdminUnlocked,
  isOwnerUnlocked,
  sending,
  errorMsg,
  onSendMessage,
  onToggleReaction,
  onDeleteMessage,
  onClearError,
  className = '',
  compactHeader = false,
}: RoomChatProps) {
  const [text, setText] = useState('');
  const [customName, setCustomName] = useState<string>(() => {
    try {
      return localStorage.getItem(CHAT_NAME_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [editingName, setEditingName] = useState(false);
  const [replyTo, setReplyTo] = useState<{
    id: string;
    senderName: string;
    text: string;
  } | null>(null);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [activeEmojiGroup, setActiveEmojiGroup] = useState(0);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [moreReactionsId, setMoreReactionsId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const prevMsgCountRef = useRef<number>(0);

  const effectiveSenderName = useMemo(() => {
    const cleanDefault = defaultSenderName.trim();
    if (cleanDefault) return cleanDefault;
    const cleanCustom = customName.trim();
    if (cleanCustom) return cleanCustom;
    if (isAdminUnlocked) return 'Host';
    return '';
  }, [defaultSenderName, customName, isAdminUnlocked]);

  // Auto-scroll to newest message if user is near the bottom or just sent a message
  useEffect(() => {
    const el = scrollContainerRef.current;
    const increased = messages.length > prevMsgCountRef.current;
    const isInitial = prevMsgCountRef.current === 0 && messages.length > 0;
    prevMsgCountRef.current = messages.length;

    if (!el || !increased) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (isInitial || distanceFromBottom < 180) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  const handleSaveCustomName = (val: string) => {
    const cleaned = val.slice(0, MAX_NAME_LENGTH);
    setCustomName(cleaned);
    try {
      localStorage.setItem(CHAT_NAME_STORAGE_KEY, cleaned.trim());
    } catch {
      // ignore storage errors
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (sending) return;
    const cleanText = text.trim();
    if (!cleanText) return;

    let sender = effectiveSenderName.trim();
    if (!sender) {
      setEditingName(true);
      return;
    }

    const ok = await onSendMessage({
      senderName: sender.slice(0, MAX_NAME_LENGTH),
      text: cleanText.slice(0, MAX_CHAT_MESSAGE_LENGTH),
      replyTo,
    });
    if (ok) {
      setText('');
      setReplyTo(null);
      setEmojiPickerOpen(false);
      window.setTimeout(() => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
        }
      }, 60);
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    setText((prev) => `${prev}${emoji}`.slice(0, MAX_CHAT_MESSAGE_LENGTH));
    if (errorMsg) onClearError();
    inputRef.current?.focus();
  };

  const handleReply = (msg: ChatMessageData) => {
    setReplyTo({
      id: msg.id,
      senderName: msg.senderName,
      text: msg.text.length > 120 ? `${msg.text.slice(0, 117)}...` : msg.text,
    });
    inputRef.current?.focus();
  };

  const handleJumpToMessage = (id: string) => {
    const el = document.getElementById(`chat-msg-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedId(id);
    window.setTimeout(() => {
      setHighlightedId((cur) => (cur === id ? null : cur));
    }, 1500);
  };

  return (
    <div
      className={`bg-[#121726] border border-white/10 rounded-2xl overflow-hidden flex flex-col ${className}`}
      onClick={() => {
        if (openMenuId) {
          setOpenMenuId(null);
          setMoreReactionsId(null);
          setConfirmDeleteId(null);
        }
      }}
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between gap-2 px-4 sm:px-5 border-b border-white/8 shrink-0 ${
          compactHeader ? 'py-3' : 'py-3.5'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <MessageCircle className="w-4 h-4 text-[#60A5FA] shrink-0" />
          <h2 className="text-base font-semibold text-[#F4F6FB] truncate">Chat Room</h2>
          <span className="font-mono tabular-nums text-xs text-[#9AA6BF] shrink-0">
            ({messages.length})
          </span>
        </div>
        <p className="text-[11px] text-[#9AA6BF] hidden sm:block truncate">
          Ketuk pesan untuk reaksi, balas, atau hapus
        </p>
      </div>

      {/* Messages List */}
      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 overflow-y-auto custom-scroll px-3.5 sm:px-4 py-3 space-y-2.5 bg-[#0D111C]/70"
      >
        {loading ? (
          <div className="space-y-3 py-4">
            <div className="h-12 w-2/3 rounded-2xl bg-white/5 animate-pulse" />
            <div className="h-12 w-1/2 rounded-2xl bg-white/5 animate-pulse ml-auto" />
            <div className="h-14 w-3/4 rounded-2xl bg-white/5 animate-pulse" />
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center px-4 py-8 space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-[#2563EB]/15 flex items-center justify-center">
              <AppleEmoji emoji="💬" size={24} />
            </div>
            <p className="text-sm font-semibold text-[#F4F6FB]">Belum ada obrolan</p>
            <p className="text-xs text-[#9AA6BF] max-w-xs">
              Sapa peserta lain di sini. Ketuk pesan siapa saja untuk kasih reaksi emoji iPhone, balas, atau hapus pesanmu.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderId === myDeviceId;
            const canDelete = isMine || isAdminUnlocked || isOwnerUnlocked;
            return (
              <ChatBubble
                key={msg.id}
                msg={msg}
                isMine={isMine}
                canDelete={canDelete}
                isMenuOpen={openMenuId === msg.id}
                isConfirmDelete={confirmDeleteId === msg.id}
                isHighlighted={highlightedId === msg.id}
                showMoreReactions={moreReactionsId === msg.id}
                myDeviceId={myDeviceId}
                onOpenMenu={(id) => {
                  setOpenMenuId(id);
                  setConfirmDeleteId(null);
                  setMoreReactionsId(null);
                }}
                onToggleMoreReactions={(id) =>
                  setMoreReactionsId((cur) => (cur === id ? null : id))
                }
                onReply={handleReply}
                onReact={(mid, key) => void onToggleReaction(mid, key)}
                onRequestDelete={(id) => setConfirmDeleteId(id)}
                onConfirmDelete={(id) => {
                  setConfirmDeleteId(null);
                  void onDeleteMessage(id);
                }}
                onCancelDelete={() => setConfirmDeleteId(null)}
                onJumpToMessage={handleJumpToMessage}
              />
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {/* Composer Area */}
      <div className="border-t border-white/8 bg-[#121726] p-3 space-y-2 shrink-0">
        {/* Display name prompt if user hasn't joined list yet */}
        {!defaultSenderName && (editingName || !customName.trim()) && !isAdminUnlocked && (
          <div className="flex items-center gap-2 bg-[#0B0E17] border border-[#3B82F6]/35 rounded-xl px-3 py-1.5">
            <label htmlFor="chat-nickname" className="text-[11px] font-semibold text-[#60A5FA] whitespace-nowrap">
              Nama chat:
            </label>
            <input
              id="chat-nickname"
              type="text"
              value={customName}
              onChange={(e) => handleSaveCustomName(e.target.value)}
              maxLength={MAX_NAME_LENGTH}
              placeholder="Ketik namamu dulu..."
              className="flex-1 min-w-0 bg-transparent text-xs text-[#F4F6FB] placeholder:text-[#6E7B96] focus:outline-none py-1"
            />
            {customName.trim() && (
              <button
                type="button"
                onClick={() => setEditingName(false)}
                className="text-[11px] font-bold text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer px-1.5"
              >
                Simpan
              </button>
            )}
          </div>
        )}

        {!defaultSenderName && !editingName && customName.trim() && (
          <div className="flex items-center justify-between text-[11px] text-[#9AA6BF] px-1">
            <span>
              Chat sebagai:{' '}
              <span className="font-semibold text-[#F4F6FB]">
                <EmojiText text={customName.trim()} size={13} />
              </span>
            </span>
            <button
              type="button"
              onClick={() => setEditingName(true)}
              className="text-[#60A5FA] hover:text-[#93C5FD] font-semibold cursor-pointer"
            >
              Ubah nama
            </button>
          </div>
        )}

        {/* Reply preview bar */}
        {replyTo && (
          <div className="flex items-center gap-2 bg-[#0B0E17] border-l-2 border-[#3B82F6] rounded-xl px-3 py-2">
            <Reply className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-bold text-[#60A5FA] truncate">
                Membalas <EmojiText text={replyTo.senderName} size={12} />
              </p>
              <p className="text-xs text-[#9AA6BF] truncate">
                <EmojiText text={replyTo.text} size={13} />
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              aria-label="Batal balas"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[#9AA6BF] hover:text-[#F4F6FB] hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Apple Emoji Picker Drawer */}
        {emojiPickerOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0B0E17] border border-white/12 rounded-2xl p-2.5 space-y-2 animate-modal-pop"
          >
            <div className="flex items-center gap-1 overflow-x-auto custom-scroll pb-1">
              {PICKER_EMOJI_GROUPS.map((group, idx) => (
                <button
                  key={group.label}
                  type="button"
                  onClick={() => setActiveEmojiGroup(idx)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    activeEmojiGroup === idx
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#9AA6BF] hover:bg-white/8 hover:text-[#F4F6FB]'
                  }`}
                >
                  {group.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-8 gap-1 max-h-[144px] overflow-y-auto custom-scroll">
              {PICKER_EMOJI_GROUPS[activeEmojiGroup].emojis.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handleInsertEmoji(emoji)}
                  className="h-9 rounded-xl hover:bg-white/10 active:scale-90 flex items-center justify-center transition-all cursor-pointer"
                  aria-label={`Sisipkan emoji ${emoji}`}
                >
                  <AppleEmoji emoji={emoji} size={22} />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Message input row */}
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setEmojiPickerOpen((prev) => !prev);
            }}
            aria-label="Pilih emoji"
            className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              emojiPickerOpen
                ? 'bg-[#2563EB]/25 text-[#60A5FA]'
                : 'bg-[#0B0E17] border border-white/10 text-[#9AA6BF] hover:text-[#F4F6FB]'
            }`}
          >
            <Smile className="w-5 h-5" />
          </button>

          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (errorMsg) onClearError();
            }}
            maxLength={MAX_CHAT_MESSAGE_LENGTH}
            placeholder={
              effectiveSenderName
                ? 'Tulis pesan...'
                : 'Isi nama chat di atas lalu ketik pesan...'
            }
            disabled={sending}
            className="flex-1 min-w-0 h-11 px-4 rounded-2xl bg-[#0B0E17] border border-white/12 text-sm text-[#F4F6FB] placeholder:text-[#6E7B96] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#2563EB]/25 disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={sending || !text.trim()}
            aria-label="Kirim pesan"
            className="w-11 h-11 rounded-2xl bg-[#2563EB] hover:bg-[#3B82F6] active:bg-[#1D4ED8] text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        {errorMsg && (
          <p role="alert" className="text-xs font-medium text-[#FCA5A5] px-1">
            {errorMsg}
          </p>
        )}
      </div>
    </div>
  );
});
