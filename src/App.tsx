import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  documentId,
  FieldPath,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Query,
  type QuerySnapshot,
} from 'firebase/firestore';
import { ChevronLeft, Crown, Disc3, Lock, MessageCircle, RefreshCw, Share2, ShieldCheck, Users, Volume2, VolumeX } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { EmojiText } from './components/AppleEmoji';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LobbyView, type CreateRoomInput } from './components/LobbyView';
import { OwnerPanel } from './components/OwnerPanel';
import { ParticipantPanel } from './components/ParticipantPanel';
import { RoomChat } from './components/RoomChat';
import { ShareRoomModal } from './components/ShareRoomModal';
import { SpinWheel } from './components/SpinWheel';
import { TimerBanner } from './components/TimerBanner';
import { WinnerModal } from './components/WinnerModal';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_MAX_PARTICIPANTS,
  DEFAULT_TOTAL_WINNERS,
  MAX_CHAT_MESSAGE_LENGTH,
  MAX_CHAT_MESSAGES_LIMIT,
  MAX_CHAT_REPLY_PREVIEW_LENGTH,
  MAX_DURATION_MINUTES,
  MAX_DURATION_SECONDS,
  MAX_MAX_PARTICIPANTS,
  MAX_PARTICIPANTS_LIMIT,
  MAX_ROOMS_LIST_LIMIT,
  MAX_TITLE_LENGTH,
  MAX_TOTAL_WINNERS,
  MAX_WINNERS_LIMIT,
  MIN_DURATION_MINUTES,
  MIN_DURATION_SECONDS,
  MIN_MAX_PARTICIPANTS,
  MIN_TOTAL_WINNERS,
  type ChatMessageData,
  type ChatReactionKey,
  type ParticipantData,
  type RoomData,
  type WinnerLogData,
} from './types';
import {
  extractRoomIdFromUrl,
  formatDurationShort,
  formatSequentialRoomCode,
  generateNumericRoomCode,
  hashPin,
  isFourDigitCode,
  normalizeParticipantId,
  normalizeRoomId,
  pickRandomIndex,
  sanitizeDisplayName,
} from './utils/helpers';

type MobileTab = 'list' | 'wheel' | 'chat' | 'admin';

const DEVICE_ID_STORAGE_KEY = 'spinlist_device_id_v1';

function getOrCreateDeviceId(): string {
  const fallback = () => {
    const rnd = Math.random().toString(36).slice(2, 10);
    return `dev_${Date.now().toString(36)}_${rnd}`.replace(/[^a-z0-9_-]/g, '').slice(0, 64);
  };
  if (typeof window === 'undefined') return fallback();
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && /^[a-z0-9_-]{4,64}$/.test(existing)) {
      return existing;
    }
    const created = fallback();
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return fallback();
  }
}

function readRoomIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  return extractRoomIdFromUrl(window.location.href);
}

function setRoomIdInUrl(roomId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    const target = roomId
      ? `${url.origin}/${roomId.toLowerCase()}`
      : `${url.origin}/`;
    window.history.replaceState({}, '', target);
  } catch {
    // Ignore history API restrictions in embedded/in-app WebViews
  }
}

const JOINED_ROOMS_STORAGE_KEY = 'spinlist_joined_rooms_v1';
type JoinedEntry = { id: string; name: string; roomCode?: string; joinedAtMs?: number };

function readJoinedRooms(): Record<string, JoinedEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(JOINED_ROOMS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, JoinedEntry>;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

function writeJoinedRooms(map: Record<string, JoinedEntry>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(JOINED_ROOMS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

const ADMIN_ROOMS_STORAGE_KEY = 'spinlist_admin_rooms_v1';
type AdminRoomsMap = Record<string, boolean | string>;

function readAdminRooms(): AdminRoomsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(ADMIN_ROOMS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      return parsed as AdminRoomsMap;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

function writeAdminRooms(map: AdminRoomsMap): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ADMIN_ROOMS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function SpinListApp() {
  const [activeRoomId, setActiveRoomId] = useState<string | null>(() => readRoomIdFromUrl());
  const [lobbyRooms, setLobbyRooms] = useState<RoomData[]>([]);
  const [loadingLobby, setLoadingLobby] = useState(true);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [createRoomError, setCreateRoomError] = useState<string | null>(null);
  const [joinRoomError, setJoinRoomError] = useState<string | null>(null);

  // Share modal (shown after creation OR via "Bagikan" button in room)
  const [shareModalData, setShareModalData] = useState<{
    roomId: string;
    roomCode: string;
    roomTitle: string;
    maxParticipants: number;
    justCreated: boolean;
  } | null>(null);

  // Active Room state
  const [room, setRoom] = useState<RoomData | null>(null);
  const [roomNotFound, setRoomNotFound] = useState(false);
  const [roomLoadError, setRoomLoadError] = useState<string | null>(null);
  const [roomSlowLoad, setRoomSlowLoad] = useState(false);
  const [roomRetryKey, setRoomRetryKey] = useState(0);
  const [participants, setParticipants] = useState<ParticipantData[]>([]);
  const [winners, setWinners] = useState<WinnerLogData[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageData[]>([]);
  const [loadingChat, setLoadingChat] = useState(true);
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [loadingList, setLoadingList] = useState(true);
  const [roomReady, setRoomReady] = useState(false);

  const [myDeviceId] = useState<string>(() => getOrCreateDeviceId());
  const mobileTabRef = useRef<MobileTab>('list');
  const lastSeenChatIdRef = useRef<string | null>(null);
  const chatLoadedOnceRef = useRef(false);
  const chatSendingRef = useRef(false);
  const chatMessagesRef = useRef<ChatMessageData[]>([]);
  chatMessagesRef.current = chatMessages;

  const [mobileTab, setMobileTab] = useState<MobileTab>('list');
  mobileTabRef.current = mobileTab;
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);
  const [ownerPinHash, setOwnerPinHash] = useState<string | null>(null);
  const [loadingOwnerConfig, setLoadingOwnerConfig] = useState(false);
  const [nextRoomNumber, setNextRoomNumber] = useState(1);
  const [ownerBusy, setOwnerBusy] = useState(false);
  const [deletingRoomId, setDeletingRoomId] = useState<string | null>(null);
  const [isOwnerUnlocked, setIsOwnerUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('spinlist_owner_unlocked_v1') === '1';
    } catch {
      return false;
    }
  });
  const [unlockedRooms, setUnlockedRooms] = useState<AdminRoomsMap>(() => readAdminRooms());
  const isAdminUnlocked = useMemo(() => {
    if (!activeRoomId) return false;
    const stored = unlockedRooms[activeRoomId];
    if (!stored) return false;
    if (typeof stored === 'string') {
      if (room?.roomCode && stored !== room.roomCode) return false;
      return true;
    }
    return stored === true;
  }, [activeRoomId, unlockedRooms, room?.roomCode]);

  const setOwnerUnlockedState = useCallback((unlocked: boolean) => {
    setIsOwnerUnlocked(unlocked);
    try {
      if (unlocked) {
        sessionStorage.setItem('spinlist_owner_unlocked_v1', '1');
      } else {
        sessionStorage.removeItem('spinlist_owner_unlocked_v1');
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const setRoomUnlocked = useCallback((roomId: string, unlocked: boolean, roomCode?: string) => {
    setUnlockedRooms((prev) => {
      const next = { ...prev };
      if (unlocked) {
        next[roomId] = roomCode || true;
      } else {
        delete next[roomId];
      }
      writeAdminRooms(next);
      return next;
    });
  }, []);

  const [muted, setMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem('spinlist_muted') === '1';
    } catch {
      return false;
    }
  });

  // Join form states
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinSuccess, setJoinSuccess] = useState<string | null>(null);
  const [lastJoinedId, setLastJoinedId] = useState<string | null>(null);
  const [joinedRooms, setJoinedRooms] = useState<Record<string, JoinedEntry>>(() => readJoinedRooms());

  // Timer / Admin busy flag & toast
  const [adminBusy, setAdminBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Server-adjusted clock for accurate countdown across devices
  const serverClockOffsetRef = useRef<number>(0);
  const getNowMs = useCallback(() => Date.now() + serverClockOffsetRef.current, []);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Wheel animation states
  const [wheelRotation, setWheelRotation] = useState<number>(0);
  const [targetRotation, setTargetRotation] = useState<number>(0);
  const [spinTriggerKey, setSpinTriggerKey] = useState<number>(0);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [activeWinner, setActiveWinner] = useState<{ id: string; name: string } | null>(null);

  const lastHandledNonceRef = useRef<number | null>(null);
  const pendingWinnerRef = useRef<{ id: string; name: string } | null>(null);
  const autoClosedKeyRef = useRef<string | null>(null);
  const isLocalSpinRef = useRef(false);
  const winnerLoggedForCurrentModalRef = useRef(false);
  const joiningRef = useRef(false);
  const spinningRef = useRef(false);
  const wheelAngleRef = useRef(0);
  const participantsRef = useRef<ParticipantData[]>([]);
  participantsRef.current = participants;
  const roomRefLatest = useRef<RoomData | null>(null);
  roomRefLatest.current = room;
  const isClosedRef = useRef(false);
  const isFullRef = useRef(false);
  const myJoinedEntryRef = useRef<JoinedEntry | null>(null);
  const effectiveMaxParticipantsRef = useRef(DEFAULT_MAX_PARTICIPANTS);

  // Validate joined entry against current room instance & live participant list
  // so a reused link slug (e.g. after room deletion/reset) or removed name never falsely locks the user out
  const myJoinedEntry = useMemo(() => {
    if (!activeRoomId) return null;
    const entry = joinedRooms[activeRoomId];
    if (!entry) return null;
    if (entry.roomCode && room?.roomCode && entry.roomCode !== room.roomCode) {
      return null;
    }
    if (roomReady && !loadingList) {
      const inList = participants.some((p) => p.id === entry.id);
      const isFreshJoin = typeof entry.joinedAtMs === 'number' && Date.now() - entry.joinedAtMs < 5000;
      if (!inList && !isFreshJoin) {
        return null;
      }
    }
    return entry;
  }, [activeRoomId, joinedRooms, room?.roomCode, roomReady, loadingList, participants]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('spinlist_muted', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Keep activeRoomId synced with browser Back/Forward inside in-app browsers
  useEffect(() => {
    const handlePopState = () => {
      setActiveRoomId(readRoomIdFromUrl());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // If the link arrived with a room slug + social tracking query params, clean URL cleanly
  useEffect(() => {
    if (activeRoomId && typeof window !== 'undefined' && (window.location.search || window.location.hash)) {
      setRoomIdInUrl(activeRoomId);
    }
  }, [activeRoomId]);

  // Realtime Lobby rooms listener (only active when on lobby screen)
  useEffect(() => {
    if (activeRoomId) return;
    setLoadingLobby(true);

    const q = query(
      collection(db, 'rooms'),
      orderBy('updatedAt', 'desc'),
      limit(MAX_ROOMS_LIST_LIMIT)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: RoomData[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<RoomData, 'id'>),
        }));
        setLobbyRooms(list);
        setLoadingLobby(false);
      },
      (error) => {
        setLoadingLobby(false);
        console.error('Lobby load error:', error);
      }
    );

    return unsubscribe;
  }, [activeRoomId]);

  // Show a gentle retry hint if loading a room takes too long in slow mobile WebViews
  useEffect(() => {
    if (!activeRoomId || roomReady || roomLoadError) {
      setRoomSlowLoad(false);
      return;
    }
    const timerId = window.setTimeout(() => {
      setRoomSlowLoad(true);
    }, 8000);
    return () => window.clearTimeout(timerId);
  }, [activeRoomId, roomReady, roomLoadError, roomRetryKey]);

  // Realtime Active Room document listener
  useEffect(() => {
    if (!activeRoomId) {
      setRoom(null);
      setRoomReady(false);
      setRoomNotFound(false);
      setRoomLoadError(null);
      setRoomSlowLoad(false);
      setParticipants([]);
      setWinners([]);
      setChatMessages([]);
      setUnreadChatCount(0);
      setChatError(null);
      chatLoadedOnceRef.current = false;
      lastSeenChatIdRef.current = null;
      lastHandledNonceRef.current = null;
      spinningRef.current = false;
      joiningRef.current = false;
      return;
    }

    setRoomReady(false);
    setRoomNotFound(false);
    setRoomLoadError(null);
    setRoomSlowLoad(false);
    setLoadingList(true);
    setJoinError(null);
    setJoinSuccess(null);
    setActiveWinner(null);
    setIsSpinning(false);
    lastHandledNonceRef.current = null;
    pendingWinnerRef.current = null;
    spinningRef.current = false;
    joiningRef.current = false;

    const roomRef = doc(db, 'rooms', activeRoomId);

    const unsubscribe = onSnapshot(
      roomRef,
      (snap) => {
        setRoomLoadError(null);
        setRoomSlowLoad(false);
        if (!snap.exists()) {
          setRoom(null);
          setRoomNotFound(true);
          setRoomReady(true);
          setLoadingList(false);
          return;
        }
        const data: RoomData = { id: snap.id, ...(snap.data() as Omit<RoomData, 'id'>) };
        setRoom(data);
        setRoomNotFound(false);
        setRoomReady(true);

        if (lastHandledNonceRef.current === null) {
          lastHandledNonceRef.current = data.spinNonce;
          const initialAngle = typeof data.spinAngle === 'number' ? data.spinAngle : 0;
          wheelAngleRef.current = initialAngle;
          setWheelRotation(initialAngle);
          setTargetRotation(initialAngle);
        } else if (data.spinNonce > lastHandledNonceRef.current) {
          lastHandledNonceRef.current = data.spinNonce;
          if (data.spinTargetId && data.spinTargetName) {
            const currentAngle = wheelAngleRef.current;
            let nextAngle = data.spinAngle;
            if (typeof nextAngle !== 'number' || nextAngle <= currentAngle + 360) {
              nextAngle = currentAngle + 360 * 6;
            }
            isLocalSpinRef.current = false;
            pendingWinnerRef.current = { id: data.spinTargetId, name: data.spinTargetName };
            wheelAngleRef.current = nextAngle;
            setTargetRotation(nextAngle);
            setIsSpinning(true);
            setSpinTriggerKey((k) => k + 1);
          }
        }
      },
      (error) => {
        console.error('Room load error:', error);
        setRoomLoadError('Koneksi bermasalah saat membuka room. Pastikan internet aktif atau coba buka di Chrome / Safari.');
        setLoadingList(false);
      }
    );

    return unsubscribe;
  }, [activeRoomId, roomRetryKey]);

  // Realtime Participants listener for active room
  useEffect(() => {
    if (!activeRoomId || roomNotFound || roomLoadError) return;

    const q = query(
      collection(db, 'rooms', activeRoomId, 'participants'),
      orderBy('joinedAt', 'asc'),
      limit(MAX_PARTICIPANTS_LIMIT)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: ParticipantData[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data() as Omit<ParticipantData, 'id'>;
          return {
            id: docSnap.id,
            name: data.name,
            normalizedName: data.normalizedName,
            joinedAt: data.joinedAt ?? null,
            joinedAtMs: typeof data.joinedAtMs === 'number' ? data.joinedAtMs : Date.now(),
          };
        });
        setParticipants(items);
        setLoadingList(false);
      },
      (error) => {
        setLoadingList(false);
        console.error('Participants load error:', error);
      }
    );

    return unsubscribe;
  }, [activeRoomId, roomNotFound, roomLoadError, roomRetryKey]);

  // Realtime Winners listener for active room
  useEffect(() => {
    if (!activeRoomId || roomNotFound || roomLoadError) return;

    const q = query(
      collection(db, 'rooms', activeRoomId, 'winners'),
      orderBy('wonAt', 'desc'),
      limit(MAX_WINNERS_LIMIT)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: WinnerLogData[] = snapshot.docs.map((docSnap) => {
          const data = docSnap.data() as Omit<WinnerLogData, 'id'>;
          return {
            id: docSnap.id,
            name: data.name,
            participantId: data.participantId,
            round: data.round,
            wonAt: data.wonAt ?? null,
          };
        });
        setWinners(items);
      },
      (error) => {
        console.error('Winners load error:', error);
      }
    );

    return unsubscribe;
  }, [activeRoomId, roomNotFound, roomLoadError, roomRetryKey]);

  // Realtime Room Chat listener for active room (bounded to latest 60 messages)
  useEffect(() => {
    if (!activeRoomId || roomNotFound || roomLoadError) return;
    setLoadingChat(true);
    chatLoadedOnceRef.current = false;
    lastSeenChatIdRef.current = null;

    const q = query(
      collection(db, 'rooms', activeRoomId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(MAX_CHAT_MESSAGES_LIMIT)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: ChatMessageData[] = snapshot.docs
          .map((docSnap) => {
            const data = docSnap.data() as Omit<ChatMessageData, 'id'>;
            return {
              id: docSnap.id,
              senderId: typeof data.senderId === 'string' ? data.senderId : '',
              senderName: typeof data.senderName === 'string' ? data.senderName : 'Peserta',
              isHost: Boolean(data.isHost),
              text: typeof data.text === 'string' ? data.text : '',
              replyToId: typeof data.replyToId === 'string' ? data.replyToId : null,
              replyToName: typeof data.replyToName === 'string' ? data.replyToName : null,
              replyToText: typeof data.replyToText === 'string' ? data.replyToText : null,
              reactions: data.reactions && typeof data.reactions === 'object' ? data.reactions : {},
              createdAt: data.createdAt ?? null,
              createdAtMs: typeof data.createdAtMs === 'number' ? data.createdAtMs : Date.now(),
            };
          })
          .reverse();

        const newest = items.length > 0 ? items[items.length - 1] : null;
        if (chatLoadedOnceRef.current && newest && newest.id !== lastSeenChatIdRef.current) {
          if (newest.senderId !== myDeviceId && mobileTabRef.current !== 'chat') {
            setUnreadChatCount((c) => Math.min(99, c + 1));
          }
        }
        lastSeenChatIdRef.current = newest ? newest.id : null;
        chatLoadedOnceRef.current = true;
        setChatMessages(items);
        setLoadingChat(false);
      },
      (error) => {
        setLoadingChat(false);
        console.error('Chat load error:', error);
      }
    );

    return unsubscribe;
  }, [activeRoomId, roomNotFound, roomLoadError, roomRetryKey, myDeviceId]);

  useEffect(() => {
    if (mobileTab === 'chat' && unreadChatCount > 0) {
      setUnreadChatCount(0);
    }
  }, [mobileTab, unreadChatCount]);

  // Sync lightweight clock offset from same-origin server Date header (ignoring stale CDN-cached responses)
  useEffect(() => {
    let cancelled = false;
    const syncClock = async () => {
      try {
        const before = Date.now();
        const res = await fetch(`${window.location.origin}/?_t=${before}`, {
          method: 'HEAD',
          cache: 'no-store',
        });
        const after = Date.now();
        const dateHeader = res.headers.get('date');
        const ageSec = parseInt(res.headers.get('age') || '0', 10) || 0;
        if (!cancelled && dateHeader && after - before < 5000 && ageSec <= 2) {
          const serverMs = Date.parse(dateHeader);
          if (Number.isFinite(serverMs)) {
            serverClockOffsetRef.current = serverMs - Math.round((before + after) / 2);
            setNowMs(Date.now() + serverClockOffsetRef.current);
          }
        }
      } catch {
        // Fallback to local clock silently
      }
    };
    void syncClock();
    return () => {
      cancelled = true;
    };
  }, []);

  const roomEndsAtMsValue = room ? (room.endsAt ? room.endsAt.toMillis() : room.endsAtMs) : null;

  // Local countdown ticker while timer is running (250ms poll, updates state only when displayed second changes)
  useEffect(() => {
    if (!room || room.status !== 'running') return;
    const tick = () => {
      const next = getNowMs();
      setNowMs((prev) => (Math.floor(prev / 1000) === Math.floor(next / 1000) ? prev : next));
    };
    setNowMs(getNowMs());
    const id = window.setInterval(tick, 250);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNowMs(getNowMs());
      }
    };
    window.addEventListener('focus', handleVisibility);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', handleVisibility);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [room?.status, roomEndsAtMsValue, getNowMs]);

  // Persist status='closed' in Firestore ONLY from the host device once timer hits 0
  // so participants with skewed/fast phone clocks can never prematurely close registration
  useEffect(() => {
    if (!activeRoomId || !isAdminUnlocked || !room || room.status !== 'running') return;
    const roomEndsMs = room.endsAt ? room.endsAt.toMillis() : room.endsAtMs;
    if (typeof roomEndsMs !== 'number' || roomEndsMs <= 0 || nowMs < roomEndsMs) return;

    const key = `${activeRoomId}:${roomEndsMs}`;
    if (autoClosedKeyRef.current === key) return;
    autoClosedKeyRef.current = key;

    void updateDoc(doc(db, 'rooms', activeRoomId), {
      status: 'closed',
      endsAt: null,
      endsAtMs: null,
      updatedAt: serverTimestamp(),
    }).catch(() => {
      // Allow retry if transient write error occurs
      if (autoClosedKeyRef.current === key) {
        autoClosedKeyRef.current = null;
      }
    });
  }, [activeRoomId, isAdminUnlocked, room, nowMs]);

  // Automatically clear stale localStorage join lock if room was recreated (different roomCode),
  // list was reset, or this participant was removed from the list
  useEffect(() => {
    if (!activeRoomId || !roomReady || !room || loadingList) return;
    const entry = joinedRooms[activeRoomId];
    if (!entry) return;

    const differentRoom = Boolean(entry.roomCode && room.roomCode && entry.roomCode !== room.roomCode);
    const inList = participants.some((p) => p.id === entry.id);
    const isFreshJoin = typeof entry.joinedAtMs === 'number' && Date.now() - entry.joinedAtMs < 5000;

    if (differentRoom || participants.length === 0 || (!inList && !isFreshJoin)) {
      setJoinedRooms((prev) => {
        if (!prev[activeRoomId]) return prev;
        const next = { ...prev };
        delete next[activeRoomId];
        writeJoinedRooms(next);
        return next;
      });
    }
  }, [activeRoomId, roomReady, room, loadingList, participants, joinedRooms]);

  const effectiveRoomCode = useMemo(() => {
    if (room?.roomCode) return room.roomCode.toLowerCase();
    return activeRoomId ? activeRoomId.toLowerCase() : '';
  }, [room?.roomCode, activeRoomId]);

  const effectiveMaxParticipants = useMemo(() => {
    if (room && typeof room.maxParticipants === 'number' && room.maxParticipants >= MIN_MAX_PARTICIPANTS) {
      return room.maxParticipants;
    }
    return DEFAULT_MAX_PARTICIPANTS;
  }, [room]);

  const effectiveTotalWinners = useMemo(() => {
    if (room && typeof room.totalWinners === 'number' && room.totalWinners >= MIN_TOTAL_WINNERS) {
      return room.totalWinners;
    }
    return DEFAULT_TOTAL_WINNERS;
  }, [room]);

  const effectiveDrawnCount = useMemo(() => {
    if (room && typeof room.drawnCount === 'number' && room.drawnCount >= 0) {
      return room.drawnCount;
    }
    return 0;
  }, [room]);

  const remainingSpins = Math.max(0, effectiveTotalWinners - effectiveDrawnCount);
  const allWinnersDrawn = effectiveDrawnCount >= effectiveTotalWinners;

  const effectiveDurationSeconds = useMemo(() => {
    if (!room) return 300;
    if (typeof room.durationSeconds === 'number' && room.durationSeconds >= MIN_DURATION_SECONDS) {
      return room.durationSeconds;
    }
    return Math.max(MIN_DURATION_SECONDS, (room.durationMinutes || 5) * 60);
  }, [room]);

  const endsAtMs = useMemo(() => {
    if (!room) return null;
    if (room.endsAt) return room.endsAt.toMillis();
    return room.endsAtMs;
  }, [room]);

  const remainingMs = useMemo(() => {
    if (!room || room.status !== 'running' || !endsAtMs) return 0;
    return Math.max(0, endsAtMs - nowMs);
  }, [room, endsAtMs, nowMs]);

  const isClosed = useMemo(() => {
    if (!room) return false;
    if (room.status === 'closed') return true;
    if (room.status === 'running' && typeof endsAtMs === 'number' && endsAtMs > 0 && nowMs >= endsAtMs) return true;
    return false;
  }, [room, endsAtMs, nowMs]);

  const isFull = participants.length >= effectiveMaxParticipants;
  isClosedRef.current = isClosed;
  isFullRef.current = isFull;
  myJoinedEntryRef.current = myJoinedEntry;
  effectiveMaxParticipantsRef.current = effectiveMaxParticipants;

  // Create a new Shareable Spin Room with sequential code (spinlistlucky01, spinlistlucky02, ...)
  const handleCreateRoom = async (input: CreateRoomInput) => {
    setCreatingRoom(true);
    setCreateRoomError(null);
    const clampedSec = Math.max(MIN_DURATION_SECONDS, Math.min(MAX_DURATION_SECONDS, Math.round(input.durationSeconds)));
    const clampedMin = Math.max(MIN_DURATION_MINUTES, Math.min(MAX_DURATION_MINUTES, Math.ceil(clampedSec / 60)));
    const clampedMax = Math.max(MIN_MAX_PARTICIPANTS, Math.min(MAX_MAX_PARTICIPANTS, Math.round(input.maxParticipants)));
    const clampedWinners = Math.max(MIN_TOTAL_WINNERS, Math.min(MAX_TOTAL_WINNERS, Math.round(input.totalWinners)));
    const pinHash = await hashPin(input.pin);

    try {
      // Pick a unique 4-digit numeric room code (e.g. 4821)
      let numericRoomCode = generateNumericRoomCode(4);
      for (let i = 0; i < 6; i++) {
        const candidate = generateNumericRoomCode(4);
        const dupSnap = await getDocs(
          query(collection(db, 'rooms'), where('roomCode', '==', candidate), limit(1))
        );
        if (dupSnap.empty) {
          numericRoomCode = candidate;
          break;
        }
      }

      const counterRef = doc(db, 'meta', 'roomCounter');
      const result = await runTransaction(db, async (tx) => {
        const counterSnap = await tx.get(counterRef);
        let candidateNum = 1;
        if (counterSnap.exists()) {
          const data = counterSnap.data() as { nextNumber?: number };
          if (typeof data.nextNumber === 'number' && data.nextNumber >= 1) {
            candidateNum = Math.floor(data.nextNumber);
          }
        }

        let chosenSlug = '';
        let chosenRef = doc(db, 'rooms', formatSequentialRoomCode(candidateNum));
        for (let step = 0; step < 50; step++) {
          const slug = formatSequentialRoomCode(candidateNum);
          const ref = doc(db, 'rooms', slug);
          const existing = await tx.get(ref);
          if (!existing.exists()) {
            chosenSlug = slug;
            chosenRef = ref;
            break;
          }
          candidateNum += 1;
        }

        if (!chosenSlug) {
          throw new Error('NO_CODE_AVAILABLE');
        }

        const startEndsMs = getNowMs() + clampedSec * 1000;
        tx.set(chosenRef, {
          title: input.title,
          roomCode: numericRoomCode,
          maxParticipants: clampedMax,
          participantCount: 0,
          totalWinners: clampedWinners,
          drawnCount: 0,
          status: 'running',
          durationMinutes: clampedMin,
          durationSeconds: clampedSec,
          endsAt: Timestamp.fromMillis(startEndsMs),
          endsAtMs: startEndsMs,
          pinHash,
          spinNonce: 0,
          spinTargetId: null,
          spinTargetName: null,
          spinTargetIndex: null,
          spinAngle: 0,
          updatedAt: serverTimestamp(),
        });

        tx.set(counterRef, {
          nextNumber: candidateNum + 1,
          updatedAt: serverTimestamp(),
        });

        return { roomId: chosenSlug, roomCode: numericRoomCode, nextNum: candidateNum + 1 };
      });

      setNextRoomNumber(result.nextNum);
      autoClosedKeyRef.current = null;
      setNowMs(getNowMs());
      setRoomUnlocked(result.roomId, true, result.roomCode);
      // Guarantee clean registration state if this slug was ever used before
      setJoinedRooms((prev) => {
        if (!prev[result.roomId]) return prev;
        const next = { ...prev };
        delete next[result.roomId];
        writeJoinedRooms(next);
        return next;
      });
      setShareModalData({
        roomId: result.roomId,
        roomCode: result.roomCode,
        roomTitle: input.title,
        maxParticipants: clampedMax,
        justCreated: true,
      });
    } catch (error) {
      console.error('Create room error:', error);
      setCreateRoomError('Gagal membuat room. Coba periksa koneksi dan ulangi.');
    } finally {
      setCreatingRoom(false);
    }
  };

  // Enter room from Lobby by 4-digit room code, link, or slug
  const handleJoinRoomByCode = async (rawCode: string) => {
    const trimmed = rawCode.trim();
    if (!trimmed) {
      setJoinRoomError('Masukkan kode 4 angka atau link room.');
      return;
    }

    setJoinRoomError(null);

    // 1. Lookup by 4-digit numeric roomCode
    if (isFourDigitCode(trimmed)) {
      try {
        const snap = await getDocs(
          query(collection(db, 'rooms'), where('roomCode', '==', trimmed), limit(1))
        );
        if (!snap.empty) {
          const foundId = snap.docs[0].id;
          setRoomIdInUrl(foundId);
          setActiveRoomId(foundId);
          setMobileTab('list');
          return;
        }
        // Fallback: check direct doc ID for any legacy 4-digit room ID
        const directSnap = await getDoc(doc(db, 'rooms', trimmed));
        if (directSnap.exists()) {
          setRoomIdInUrl(directSnap.id);
          setActiveRoomId(directSnap.id);
          setMobileTab('list');
          return;
        }
        setJoinRoomError(`Room dengan kode "${trimmed}" tidak ditemukan.`);
        return;
      } catch (error) {
        console.error('Join by code error:', error);
        setJoinRoomError('Gagal mengecek room. Periksa koneksi internet lalu coba lagi.');
        return;
      }
    }

    // 2. Lookup by link slug (e.g. spinlistlucky01 or pasted URL)
    const roomId = normalizeRoomId(trimmed);
    if (!roomId) {
      setJoinRoomError('Kode 4 angka atau link room tidak valid.');
      return;
    }

    try {
      const snap = await getDoc(doc(db, 'rooms', roomId));
      if (!snap.exists()) {
        setJoinRoomError(`Room "${trimmed}" tidak ditemukan.`);
        return;
      }
      setRoomIdInUrl(roomId);
      setActiveRoomId(roomId);
      setMobileTab('list');
    } catch (error) {
      console.error('Join by link error:', error);
      setJoinRoomError('Gagal membuka room. Periksa koneksi internet lalu coba lagi.');
    }
  };

  const handleBackToLobby = () => {
    setRoomIdInUrl(null);
    setActiveRoomId(null);
    setAdminModalOpen(false);
    setShareModalData(null);
    setJoinRoomError(null);
    setCreateRoomError(null);
  };

  const handleClearJoinFeedback = useCallback(() => {
    setJoinError(null);
    setJoinSuccess(null);
  }, []);

  // Duplicate-proof, 1-per-device, max-cap-proof & burst-contention-proof atomic join
  const handleJoin = useCallback(async (rawName: string): Promise<boolean> => {
    if (!activeRoomId || joiningRef.current) return false;
    const existingMine = myJoinedEntryRef.current;
    if (existingMine) {
      setJoinError(`Kamu sudah terdaftar sebagai "${existingMine.name}". 1 orang hanya bisa memasukkan 1 nama.`);
      return false;
    }
    const cleanName = sanitizeDisplayName(rawName);
    if (!cleanName) {
      setJoinError('Nama tidak boleh kosong.');
      return false;
    }

    const normalizedId = normalizeParticipantId(cleanName);
    if (!normalizedId) {
      setJoinError('Gunakan huruf atau angka untuk nama peserta.');
      return false;
    }

    if (isClosedRef.current) {
      setJoinError('Waktu sudah habis. Pendaftaran sudah ditutup.');
      return false;
    }

    const maxCap = effectiveMaxParticipantsRef.current;
    if (isFullRef.current) {
      setJoinError(`Kuota peserta sudah penuh (${maxCap}/${maxCap}).`);
      return false;
    }

    if (participantsRef.current.some((p) => p.id === normalizedId)) {
      setJoinError(`Nama "${cleanName}" sudah terdaftar di list.`);
      return false;
    }

    joiningRef.current = true;
    setJoining(true);
    setJoinError(null);
    setJoinSuccess(null);

    const participantRef = doc(db, 'rooms', activeRoomId, 'participants', normalizedId);
    const roomRef = doc(db, 'rooms', activeRoomId);
    const MAX_ATTEMPTS = 3;

    try {
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        try {
          await runTransaction(db, async (tx) => {
            const roomSnap = await tx.get(roomRef);
            if (!roomSnap.exists()) {
              throw new Error('ROOM_NOT_FOUND');
            }
            const r = roomSnap.data() as RoomData;
            const rEndsMs = r.endsAt ? r.endsAt.toMillis() : r.endsAtMs;
            if (
              r.status === 'closed' ||
              (r.status === 'running' && typeof rEndsMs === 'number' && rEndsMs > 0 && getNowMs() >= rEndsMs)
            ) {
              throw new Error('ROOM_CLOSED');
            }
            const currentCount = typeof r.participantCount === 'number' ? r.participantCount : participantsRef.current.length;
            const cap = typeof r.maxParticipants === 'number' ? r.maxParticipants : DEFAULT_MAX_PARTICIPANTS;
            if (currentCount >= cap) {
              throw new Error('ROOM_FULL');
            }

            const existingSnap = await tx.get(participantRef);
            if (existingSnap.exists()) {
              throw new Error('DUPLICATE_NAME');
            }

            tx.set(participantRef, {
              name: cleanName,
              normalizedName: normalizedId,
              joinedAt: serverTimestamp(),
              joinedAtMs: getNowMs(),
            });

            tx.update(roomRef, {
              participantCount: currentCount + 1,
              updatedAt: serverTimestamp(),
            });
          });

          setJoinedRooms((prev) => {
            const next = {
              ...prev,
              [activeRoomId]: {
                id: normalizedId,
                name: cleanName,
                roomCode: roomRefLatest.current?.roomCode || '',
                joinedAtMs: Date.now(),
              },
            };
            writeJoinedRooms(next);
            return next;
          });
          setLastJoinedId(normalizedId);
          setJoinSuccess(`${cleanName} berhasil masuk list!`);
          window.setTimeout(() => {
            setLastJoinedId((cur) => (cur === normalizedId ? null : cur));
          }, 2200);
          return true;
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          const code = (error as { code?: string })?.code ?? '';
          const isRetryable =
            code === 'aborted' ||
            code === 'failed-precondition' ||
            code === 'unavailable' ||
            code === 'deadline-exceeded' ||
            msg.toLowerCase().includes('contention') ||
            msg.toLowerCase().includes('aborted') ||
            msg.toLowerCase().includes('unavailable');

          if (isRetryable && attempt < MAX_ATTEMPTS) {
            const jitterMs = 160 + Math.floor(Math.random() * 280) * attempt;
            await new Promise((resolve) => window.setTimeout(resolve, jitterMs));
            continue;
          }

          if (msg === 'DUPLICATE_NAME') {
            setJoinError(`Nama "${cleanName}" sudah terdaftar di list.`);
            return false;
          }
          if (msg === 'ROOM_CLOSED') {
            setJoinError('Waktu sudah habis. Pendaftaran sudah ditutup.');
            return false;
          }
          if (msg === 'ROOM_FULL') {
            setJoinError(`Kuota peserta sudah penuh (${maxCap}/${maxCap}).`);
            return false;
          }
          if (msg === 'ROOM_NOT_FOUND') {
            setJoinError('Room sudah tidak tersedia.');
            return false;
          }
          if (msg.toLowerCase().includes('permission')) {
            setJoinError('Pendaftaran ditutup, kuota penuh, atau nama tidak valid.');
            return false;
          }
          console.error('Join error:', error);
          setJoinError(
            isRetryable
              ? 'Sedang ramai yang masuk bersamaan. Coba klik Masuk List sekali lagi.'
              : 'Gagal menyimpan nama. Periksa koneksi internet lalu coba lagi.'
          );
          return false;
        }
      }
      return false;
    } finally {
      joiningRef.current = false;
      setJoining(false);
    }
  }, [activeRoomId, getNowMs]);

  // Trigger a fair synchronized wheel spin (host / admin only)
  const triggerSpin = useCallback(async (overrideList?: ParticipantData[]) => {
    if (!activeRoomId || spinningRef.current) return;
    if (!isAdminUnlocked) {
      showToast('Hanya pembuat room / admin yang bisa memutar roda.');
      return;
    }
    if (effectiveDrawnCount >= effectiveTotalWinners) {
      showToast(`Semua ${effectiveTotalWinners} pemenang sudah terpilih.`);
      return;
    }
    const list = overrideList ?? participantsRef.current;
    if (list.length === 0 || isSpinning) return;

    spinningRef.current = true;
    const winningIndex = pickRandomIndex(list.length);
    const winner = list[winningIndex];
    const sliceDeg = 360 / list.length;

    const safeJitter = (Math.random() - 0.5) * sliceDeg * 0.65;
    const centerOnWheel = winningIndex * sliceDeg + sliceDeg / 2 + safeJitter;
    const desiredMod = ((360 - (centerOnWheel % 360)) + 360) % 360;

    const current = wheelAngleRef.current;
    const currentMod = ((current % 360) + 360) % 360;
    const deltaToTarget = ((desiredMod - currentMod) + 360) % 360;
    const extraSpins = 6 + (list.length > 1 ? 1 : 0);
    const nextAngle = current + extraSpins * 360 + deltaToTarget;

    const nextNonce = Math.max(roomRefLatest.current?.spinNonce ?? 0, lastHandledNonceRef.current ?? 0) + 1;

    lastHandledNonceRef.current = nextNonce;
    isLocalSpinRef.current = true;
    winnerLoggedForCurrentModalRef.current = false;
    pendingWinnerRef.current = { id: winner.id, name: winner.name };
    wheelAngleRef.current = nextAngle;
    setActiveWinner(null);
    setTargetRotation(nextAngle);
    setIsSpinning(true);
    setSpinTriggerKey((k) => k + 1);

    try {
      await updateDoc(doc(db, 'rooms', activeRoomId), {
        spinNonce: nextNonce,
        spinTargetId: winner.id,
        spinTargetName: winner.name,
        spinTargetIndex: winningIndex,
        spinAngle: nextAngle,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.error('Spin sync error:', error);
      spinningRef.current = false;
      setIsSpinning(false);
      pendingWinnerRef.current = null;
      showToast('Koneksi bermasalah saat menyimpan hasil spin. Coba lagi.');
    }
  }, [activeRoomId, effectiveDrawnCount, effectiveTotalWinners, isAdminUnlocked, isSpinning, showToast]);

  const handleSpinComplete = useCallback(() => {
    spinningRef.current = false;
    setIsSpinning(false);
    setWheelRotation(wheelAngleRef.current);
    if (pendingWinnerRef.current) {
      const winner = pendingWinnerRef.current;
      pendingWinnerRef.current = null;
      setActiveWinner(winner);
    }
  }, []);

  // Records a drawn winner once and increments drawnCount (only triggered from local spinner actions)
  const recordWinnerIfNeeded = async (target: { id: string; name: string }, removeParticipant: boolean) => {
    if (!activeRoomId) return;
    const remaining = removeParticipant ? participants.filter((p) => p.id !== target.id) : participants;
    const nextRound = winners.length > 0 ? Math.max(...winners.map((w) => w.round)) + 1 : 1;
    const shouldLog = isLocalSpinRef.current && !winnerLoggedForCurrentModalRef.current;
    const nextDrawn = Math.min(MAX_TOTAL_WINNERS, effectiveDrawnCount + (shouldLog ? 1 : 0));

    const batch = writeBatch(db);
    if (removeParticipant) {
      batch.delete(doc(db, 'rooms', activeRoomId, 'participants', target.id));
    }
    if (shouldLog) {
      batch.set(doc(collection(db, 'rooms', activeRoomId, 'winners')), {
        name: target.name,
        participantId: target.id,
        round: nextRound,
        wonAt: serverTimestamp(),
      });
      winnerLoggedForCurrentModalRef.current = true;
    }

    const roomUpdates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (removeParticipant) {
      roomUpdates.participantCount = Math.max(0, remaining.length);
    }
    if (shouldLog) {
      roomUpdates.drawnCount = nextDrawn;
    }

    if (removeParticipant || shouldLog) {
      batch.update(doc(db, 'rooms', activeRoomId), roomUpdates);
      await batch.commit();
    }
    return { remaining, nextDrawn };
  };

  // Remove winner from list, decrement count, log to winners history, optionally spin again
  const handleRemoveWinnerAndSpin = async () => {
    if (!activeRoomId || !activeWinner || adminBusy) return;
    const target = activeWinner;

    setAdminBusy(true);
    try {
      const result = await recordWinnerIfNeeded(target, true);
      setActiveWinner(null);
      const leftAfter = result ? Math.max(0, effectiveTotalWinners - result.nextDrawn) : remainingSpins;
      showToast(
        leftAfter > 0
          ? `${target.name} dihapus · ${leftAfter}x spin lagi ya!`
          : `${target.name} dihapus dari list.`
      );

      if (result && result.remaining.length > 0 && leftAfter > 0) {
        window.setTimeout(() => {
          void triggerSpin(result.remaining);
        }, 280);
      }
    } catch (error) {
      console.error('Remove winner error:', error);
      showToast('Gagal menghapus pemenang. Coba lagi.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleSpinAgainOnly = async () => {
    if (!activeWinner || adminBusy) return;
    const target = activeWinner;
    setAdminBusy(true);
    try {
      await recordWinnerIfNeeded(target, false);
    } catch (error) {
      console.error('Log winner error:', error);
      showToast('Gagal menyimpan riwayat pemenang.');
    } finally {
      setAdminBusy(false);
    }
    setActiveWinner(null);
    window.setTimeout(() => {
      void triggerSpin();
    }, 180);
  };

  const handleCloseWinnerModal = async () => {
    if (activeWinner && isLocalSpinRef.current && !winnerLoggedForCurrentModalRef.current) {
      const target = activeWinner;
      setActiveWinner(null);
      try {
        await recordWinnerIfNeeded(target, false);
      } catch (error) {
        console.error('Close winner log error:', error);
        showToast('Gagal menyimpan riwayat pemenang.');
      }
      return;
    }
    setActiveWinner(null);
  };

  const handleRemoveParticipant = useCallback(async (participant: ParticipantData) => {
    if (!activeRoomId) return;
    const remainingCount = Math.max(0, participantsRef.current.length - 1);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'rooms', activeRoomId, 'participants', participant.id));
      batch.update(doc(db, 'rooms', activeRoomId), {
        participantCount: remainingCount,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast(`${participant.name} dihapus.`);
    } catch (error) {
      console.error('Remove participant error:', error);
      showToast('Gagal menghapus peserta. Periksa koneksi lalu coba lagi.');
    }
  }, [activeRoomId, showToast]);

  // Room Chat actions (send, react, delete)
  const handleSendChatMessage = useCallback(
    async (input: {
      senderName: string;
      text: string;
      replyTo: { id: string; senderName: string; text: string } | null;
    }): Promise<boolean> => {
      if (!activeRoomId || chatSendingRef.current) return false;
      const cleanName = sanitizeDisplayName(input.senderName);
      const cleanText = input.text.trim().slice(0, MAX_CHAT_MESSAGE_LENGTH);
      if (!cleanName || !cleanText) {
        setChatError('Nama dan pesan tidak boleh kosong.');
        return false;
      }

      const replyId =
        input.replyTo && /^[a-zA-Z0-9_-]{1,128}$/.test(input.replyTo.id)
          ? input.replyTo.id
          : null;
      const replyName = replyId
        ? sanitizeDisplayName(input.replyTo!.senderName).slice(0, 40) || 'Peserta'
        : null;
      const replyText = replyId
        ? input.replyTo!.text.trim().slice(0, MAX_CHAT_REPLY_PREVIEW_LENGTH) || null
        : null;

      chatSendingRef.current = true;
      setSendingChat(true);
      setChatError(null);
      try {
        await addDoc(collection(db, 'rooms', activeRoomId, 'messages'), {
          senderId: myDeviceId,
          senderName: cleanName,
          isHost: isAdminUnlocked,
          text: cleanText,
          replyToId: replyId,
          replyToName: replyId ? replyName : null,
          replyToText: replyId ? replyText : null,
          reactions: {},
          createdAt: serverTimestamp(),
          createdAtMs: getNowMs(),
        });
        return true;
      } catch (error) {
        console.error('Send chat error:', error);
        setChatError('Gagal mengirim pesan. Periksa koneksi lalu coba lagi.');
        return false;
      } finally {
        chatSendingRef.current = false;
        setSendingChat(false);
      }
    },
    [activeRoomId, myDeviceId, isAdminUnlocked, getNowMs]
  );

  const handleToggleChatReaction = useCallback(
    async (messageId: string, reactionKey: ChatReactionKey) => {
      if (!activeRoomId || !messageId) return;
      const target = chatMessagesRef.current.find((m) => m.id === messageId);
      const existingList = target?.reactions?.[reactionKey];
      const alreadyReacted = Array.isArray(existingList) && existingList.includes(myDeviceId);

      try {
        const msgRef = doc(db, 'rooms', activeRoomId, 'messages', messageId);
        await updateDoc(
          msgRef,
          new FieldPath('reactions', reactionKey),
          alreadyReacted ? arrayRemove(myDeviceId) : arrayUnion(myDeviceId)
        );
      } catch (error) {
        console.error('Toggle reaction error:', error);
        showToast('Gagal menyimpan reaksi.');
      }
    },
    [activeRoomId, myDeviceId, showToast]
  );

  const handleDeleteChatMessage = useCallback(
    async (messageId: string) => {
      if (!activeRoomId || !messageId) return;
      const target = chatMessagesRef.current.find((m) => m.id === messageId);
      if (!target) return;
      if (target.senderId !== myDeviceId && !isAdminUnlocked && !isOwnerUnlocked) {
        showToast('Kamu hanya bisa menghapus pesan sendiri.');
        return;
      }
      try {
        await deleteDoc(doc(db, 'rooms', activeRoomId, 'messages', messageId));
        showToast('Pesan dihapus.');
      } catch (error) {
        console.error('Delete chat error:', error);
        showToast('Gagal menghapus pesan.');
      }
    },
    [activeRoomId, myDeviceId, isAdminUnlocked, isOwnerUnlocked, showToast]
  );

  const handleClearChatError = useCallback(() => {
    setChatError(null);
  }, []);

  const deleteRoomMessagesInBatches = async (roomId: string) => {
    while (true) {
      const mSnap = await getDocs(
        query(collection(db, 'rooms', roomId, 'messages'), limit(100))
      );
      if (mSnap.empty) break;
      const batch = writeBatch(db);
      for (const mDoc of mSnap.docs) {
        batch.delete(mDoc.ref);
      }
      await batch.commit();
      if (mSnap.docs.length < 100) break;
    }
  };

  // Timer controls (host / admin only)
  const handleStartTimer = async (totalSeconds: number) => {
    if (!activeRoomId || !isAdminUnlocked) return;
    const clampedSec = Math.max(MIN_DURATION_SECONDS, Math.min(MAX_DURATION_SECONDS, Math.round(totalSeconds)));
    const clampedMin = Math.max(MIN_DURATION_MINUTES, Math.min(MAX_DURATION_MINUTES, Math.ceil(clampedSec / 60)));
    const nowAdjusted = getNowMs();
    const endsMs = nowAdjusted + clampedSec * 1000;
    setAdminBusy(true);
    try {
      await updateDoc(doc(db, 'rooms', activeRoomId), {
        status: 'running',
        durationMinutes: clampedMin,
        durationSeconds: clampedSec,
        endsAt: Timestamp.fromMillis(endsMs),
        endsAtMs: endsMs,
        updatedAt: serverTimestamp(),
      });
      autoClosedKeyRef.current = null;
      setNowMs(nowAdjusted);
      showToast(`Timer ${formatDurationShort(clampedSec)} dimulai!`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `rooms/${activeRoomId}`);
    } finally {
      setAdminBusy(false);
    }
  };

  const handleStopTimer = async () => {
    if (!activeRoomId || !isAdminUnlocked) return;
    setAdminBusy(true);
    try {
      await updateDoc(doc(db, 'rooms', activeRoomId), {
        status: 'closed',
        endsAt: null,
        endsAtMs: null,
        updatedAt: serverTimestamp(),
      });
      showToast('Pendaftaran ditutup.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `rooms/${activeRoomId}`);
    } finally {
      setAdminBusy(false);
    }
  };

  const handleResetTimer = async (totalSeconds: number) => {
    if (!activeRoomId || !isAdminUnlocked) return;
    const clampedSec = Math.max(MIN_DURATION_SECONDS, Math.min(MAX_DURATION_SECONDS, Math.round(totalSeconds)));
    const clampedMin = Math.max(MIN_DURATION_MINUTES, Math.min(MAX_DURATION_MINUTES, Math.ceil(clampedSec / 60)));
    setAdminBusy(true);
    try {
      await updateDoc(doc(db, 'rooms', activeRoomId), {
        status: 'idle',
        durationMinutes: clampedMin,
        durationSeconds: clampedSec,
        endsAt: null,
        endsAtMs: null,
        updatedAt: serverTimestamp(),
      });
      autoClosedKeyRef.current = null;
      showToast(`Timer diatur ke ${formatDurationShort(clampedSec)}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `rooms/${activeRoomId}`);
    } finally {
      setAdminBusy(false);
    }
  };

  const handleResetList = async () => {
    if (!activeRoomId) return;
    setAdminBusy(true);
    try {
      const snap = await getDocs(collection(db, 'rooms', activeRoomId, 'participants'));
      const docs = snap.docs;

      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db);
        for (const d of docs.slice(i, i + 400)) {
          batch.delete(d.ref);
        }
        await batch.commit();
      }

      await updateDoc(doc(db, 'rooms', activeRoomId), {
        spinTargetId: null,
        spinTargetName: null,
        spinTargetIndex: null,
        participantCount: 0,
        drawnCount: 0,
        updatedAt: serverTimestamp(),
      });

      setJoinedRooms((prev) => {
        if (!prev[activeRoomId]) return prev;
        const next = { ...prev };
        delete next[activeRoomId];
        writeJoinedRooms(next);
        return next;
      });
      setActiveWinner(null);
      showToast('Semua peserta berhasil direset.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `rooms/${activeRoomId}/participants`);
    } finally {
      setAdminBusy(false);
    }
  };

  const handleResetDrawnCount = async () => {
    if (!activeRoomId) return;
    setAdminBusy(true);
    try {
      await updateDoc(doc(db, 'rooms', activeRoomId), {
        drawnCount: 0,
        updatedAt: serverTimestamp(),
      });
      showToast('Hitungan putaran pemenang direset.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `rooms/${activeRoomId}`);
    } finally {
      setAdminBusy(false);
    }
  };

  const handleClearWinners = async () => {
    if (!activeRoomId) return;
    setAdminBusy(true);
    try {
      const snap = await getDocs(collection(db, 'rooms', activeRoomId, 'winners'));
      for (let i = 0; i < snap.docs.length; i += 400) {
        const batch = writeBatch(db);
        for (const d of snap.docs.slice(i, i + 400)) {
          batch.delete(d.ref);
        }
        await batch.commit();
      }
      showToast('Riwayat pemenang dibersihkan.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `rooms/${activeRoomId}/winners`);
    } finally {
      setAdminBusy(false);
    }
  };

  const handleUpdateRoomSettings = async (
    title: string,
    maxParticipants: number,
    totalWinners: number
  ) => {
    if (!activeRoomId) return;
    setAdminBusy(true);
    try {
      const safeTitle = title.trim().slice(0, MAX_TITLE_LENGTH);
      const safeMax = Math.max(MIN_MAX_PARTICIPANTS, participants.length, Math.min(MAX_MAX_PARTICIPANTS, maxParticipants));
      const safeWinners = Math.max(MIN_TOTAL_WINNERS, Math.min(MAX_TOTAL_WINNERS, totalWinners));
      await updateDoc(doc(db, 'rooms', activeRoomId), {
        title: safeTitle,
        maxParticipants: safeMax,
        totalWinners: safeWinners,
        updatedAt: serverTimestamp(),
      });
      showToast('Pengaturan room diperbarui.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `rooms/${activeRoomId}`);
    } finally {
      setAdminBusy(false);
    }
  };

  const handleChangePin = async (newPin: string) => {
    if (!activeRoomId) return;
    setAdminBusy(true);
    try {
      const newHash = await hashPin(newPin);
      await updateDoc(doc(db, 'rooms', activeRoomId), {
        pinHash: newHash,
        updatedAt: serverTimestamp(),
      });
      showToast('PIN admin diperbarui.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `rooms/${activeRoomId}`);
    } finally {
      setAdminBusy(false);
    }
  };

  // Owner Web panel handlers
  const handleOpenOwnerPanel = async () => {
    setOwnerModalOpen(true);
    setLoadingOwnerConfig(true);
    try {
      const [cfgSnap, counterSnap] = await Promise.all([
        getDoc(doc(db, 'meta', 'ownerConfig')),
        getDoc(doc(db, 'meta', 'roomCounter')),
      ]);
      if (cfgSnap.exists()) {
        const cfgData = cfgSnap.data() as { pinHash?: string };
        setOwnerPinHash(typeof cfgData.pinHash === 'string' ? cfgData.pinHash : null);
      } else {
        setOwnerPinHash(null);
      }
      if (counterSnap.exists()) {
        const cData = counterSnap.data() as { nextNumber?: number };
        setNextRoomNumber(typeof cData.nextNumber === 'number' && cData.nextNumber >= 1 ? cData.nextNumber : 1);
      } else {
        setNextRoomNumber(1);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, 'meta/ownerConfig');
    } finally {
      setLoadingOwnerConfig(false);
    }
  };

  const handleSetupOwnerPin = async (pin: string) => {
    setOwnerBusy(true);
    try {
      const newHash = await hashPin(pin);
      await setDoc(doc(db, 'meta', 'ownerConfig'), {
        pinHash: newHash,
        updatedAt: serverTimestamp(),
      });
      setOwnerPinHash(newHash);
      showToast('PIN Owner berhasil disimpan.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'meta/ownerConfig');
    } finally {
      setOwnerBusy(false);
    }
  };

  const handleChangeOwnerPin = async (newPin: string) => {
    setOwnerBusy(true);
    try {
      const newHash = await hashPin(newPin);
      await setDoc(doc(db, 'meta', 'ownerConfig'), {
        pinHash: newHash,
        updatedAt: serverTimestamp(),
      });
      setOwnerPinHash(newHash);
      showToast('PIN Owner berhasil diubah.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'meta/ownerConfig');
    } finally {
      setOwnerBusy(false);
    }
  };

  const handleOwnerResetAllWinners = async () => {
    setOwnerBusy(true);
    try {
      let lastDocId: string | null = null;
      let hasMore = true;
      while (hasMore) {
        const currentCursor: string | null = lastDocId;
        const roomsQuery: Query<DocumentData> = currentCursor
          ? query(
              collection(db, 'rooms'),
              orderBy(documentId()),
              startAfter(currentCursor),
              limit(MAX_ROOMS_LIST_LIMIT)
            )
          : query(
              collection(db, 'rooms'),
              orderBy(documentId()),
              limit(MAX_ROOMS_LIST_LIMIT)
            );
        const roomsSnap: QuerySnapshot<DocumentData> = await getDocs(roomsQuery);
        if (roomsSnap.empty) {
          hasMore = false;
          break;
        }

        for (const roomDoc of roomsSnap.docs) {
          const winnersSnap = await getDocs(collection(db, 'rooms', roomDoc.id, 'winners'));
          for (let i = 0; i < winnersSnap.docs.length; i += 400) {
            const batch = writeBatch(db);
            for (const w of winnersSnap.docs.slice(i, i + 400)) {
              batch.delete(w.ref);
            }
            await batch.commit();
          }
          await updateDoc(roomDoc.ref, {
            drawnCount: 0,
            updatedAt: serverTimestamp(),
          });
        }

        if (roomsSnap.docs.length < MAX_ROOMS_LIST_LIMIT) {
          hasMore = false;
        } else {
          lastDocId = roomsSnap.docs[roomsSnap.docs.length - 1].id;
        }
      }
      showToast('Semua pemenang berhasil direset dari 0.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'rooms');
    } finally {
      setOwnerBusy(false);
    }
  };

  const handleOwnerResetCounterOnly = async () => {
    setOwnerBusy(true);
    try {
      await setDoc(doc(db, 'meta', 'roomCounter'), {
        nextNumber: 1,
        updatedAt: serverTimestamp(),
      });
      setNextRoomNumber(1);
      showToast('Urutan link direset ke spinlistlucky01.');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'meta/roomCounter');
    } finally {
      setOwnerBusy(false);
    }
  };

  const handleOwnerResetAllRooms = async () => {
    setOwnerBusy(true);
    try {
      while (true) {
        const roomsSnap = await getDocs(
          query(collection(db, 'rooms'), limit(MAX_ROOMS_LIST_LIMIT))
        );
        if (roomsSnap.empty) break;

        for (const roomDoc of roomsSnap.docs) {
          const [pSnap, wSnap] = await Promise.all([
            getDocs(collection(db, 'rooms', roomDoc.id, 'participants')),
            getDocs(collection(db, 'rooms', roomDoc.id, 'winners')),
          ]);
          const subDocs = [...pSnap.docs, ...wSnap.docs];
          for (let i = 0; i < subDocs.length; i += 400) {
            const batch = writeBatch(db);
            for (const s of subDocs.slice(i, i + 400)) {
              batch.delete(s.ref);
            }
            await batch.commit();
          }
          await deleteRoomMessagesInBatches(roomDoc.id);
          await deleteDoc(roomDoc.ref);
        }

        if (roomsSnap.docs.length < MAX_ROOMS_LIST_LIMIT) break;
      }

      await setDoc(doc(db, 'meta', 'roomCounter'), {
        nextNumber: 1,
        updatedAt: serverTimestamp(),
      });
      setJoinedRooms({});
      writeJoinedRooms({});
      setUnlockedRooms({});
      writeAdminRooms({});
      setNextRoomNumber(1);
      setOwnerModalOpen(false);
      showToast('Semua room dihapus & link mulai lagi dari spinlistlucky01.');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'rooms');
    } finally {
      setOwnerBusy(false);
    }
  };

  const handleOwnerDeleteSingleRoom = async (roomId: string, roomTitle: string) => {
    if (!isOwnerUnlocked || !roomId || deletingRoomId) return;
    setDeletingRoomId(roomId);
    try {
      const [pSnap, wSnap] = await Promise.all([
        getDocs(collection(db, 'rooms', roomId, 'participants')),
        getDocs(collection(db, 'rooms', roomId, 'winners')),
      ]);
      const subDocs = [...pSnap.docs, ...wSnap.docs];
      for (let i = 0; i < subDocs.length; i += 400) {
        const batch = writeBatch(db);
        for (const s of subDocs.slice(i, i + 400)) {
          batch.delete(s.ref);
        }
        await batch.commit();
      }
      await deleteRoomMessagesInBatches(roomId);
      await deleteDoc(doc(db, 'rooms', roomId));

      setJoinedRooms((prev) => {
        if (!prev[roomId]) return prev;
        const next = { ...prev };
        delete next[roomId];
        writeJoinedRooms(next);
        return next;
      });
      setUnlockedRooms((prev) => {
        if (!prev[roomId]) return prev;
        const next = { ...prev };
        delete next[roomId];
        writeAdminRooms(next);
        return next;
      });
      if (activeRoomId === roomId) {
        setRoomIdInUrl(null);
        setActiveRoomId(null);
      }
      showToast(`Room "${roomTitle}" dihapus.`);
    } catch (error) {
      console.error('Delete single room error:', error);
      showToast('Gagal menghapus room. Periksa koneksi lalu coba lagi.');
    } finally {
      setDeletingRoomId(null);
    }
  };

  const activeWinnerStillInList = activeWinner
    ? participants.some((p) => p.id === activeWinner.id)
    : false;

  const canSpinAgainAfterWinner = activeWinnerStillInList
    ? participants.length > 1
    : participants.length > 0;

  return (
    <div className="min-h-dvh bg-[#0B0E17] text-[#F4F6FB] flex flex-col">
      {/* Compact Sticky Header */}
      <header className="sticky top-0 z-30 h-13 bg-[#0B0E17]/92 backdrop-blur-md border-b border-white/10">
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 min-w-0">
            {activeRoomId && (
              <button
                type="button"
                onClick={handleBackToLobby}
                aria-label="Kembali ke beranda"
                className="w-10 h-10 -ml-1 rounded-xl flex items-center justify-center text-[#9AA6BF] hover:text-[#F4F6FB] hover:bg-white/8 transition-colors cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={handleBackToLobby}
              className="font-display text-[15px] sm:text-lg font-bold tracking-tight text-[#F4F6FB] whitespace-nowrap truncate cursor-pointer"
            >
              SPIN LIST <span className="text-[#EF4444]">LUCKY</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeRoomId && room && !roomNotFound && (
              <button
                type="button"
                onClick={() =>
                  setShareModalData({
                    roomId: activeRoomId,
                    roomCode: effectiveRoomCode,
                    roomTitle: room.title,
                    maxParticipants: effectiveMaxParticipants,
                    justCreated: false,
                  })
                }
                className="h-9 px-3 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Bagikan</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-[#9AA6BF] hover:text-[#F4F6FB] hover:bg-white/8 transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>

            {!activeRoomId && (
              <button
                type="button"
                onClick={() => void handleOpenOwnerPanel()}
                className={`h-9 px-3 rounded-xl border text-xs sm:text-sm font-semibold text-[#F4F6FB] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isOwnerUnlocked
                    ? 'bg-[#DC2626]/20 hover:bg-[#DC2626]/30 border-[#EF4444]/70'
                    : 'bg-[#121726] hover:bg-[#1A2135] border-[#EF4444]/40'
                }`}
              >
                <Crown className={`w-3.5 h-3.5 ${isOwnerUnlocked ? 'text-[#FCA5A5]' : 'text-[#F87171]'}`} />
                <span>{isOwnerUnlocked ? 'Owner Aktif' : 'Owner'}</span>
              </button>
            )}

            {activeRoomId && room && !roomNotFound && (
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('room-chat-section');
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                }}
                className="hidden lg:inline-flex h-9 px-3 rounded-xl bg-[#121726] hover:bg-[#1A2135] border border-white/15 text-sm font-semibold text-[#F4F6FB] items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-4 h-4 text-[#60A5FA]" />
                <span>Chat</span>
                {chatMessages.length > 0 && (
                  <span className="font-mono tabular-nums text-[11px] text-[#9AA6BF]">
                    {chatMessages.length}
                  </span>
                )}
              </button>
            )}

            {activeRoomId && room && !roomNotFound && (
              <button
                type="button"
                onClick={() => setAdminModalOpen(true)}
                className="hidden lg:inline-flex h-9 px-3.5 rounded-xl bg-[#121726] hover:bg-[#1A2135] border border-[#2563EB]/40 text-sm font-semibold text-[#F4F6FB] items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ShieldCheck className={`w-4 h-4 ${isAdminUnlocked ? 'text-[#60A5FA]' : 'text-[#9AA6BF]'}`} />
                <span>Admin</span>
              </button>
            )}
          </div>
        </div>
        <div
          className="h-[2px] w-full bg-gradient-to-r from-[#DC2626] via-[#2563EB] to-[#DC2626] opacity-80"
          aria-hidden="true"
        />
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full">
        {!activeRoomId ? (
          <LobbyView
            rooms={lobbyRooms}
            loadingRooms={loadingLobby}
            creating={creatingRoom}
            createError={createRoomError}
            joinError={joinRoomError}
            isOwnerUnlocked={isOwnerUnlocked}
            deletingRoomId={deletingRoomId}
            onCreateRoom={handleCreateRoom}
            onJoinRoomByCode={handleJoinRoomByCode}
            onDeleteRoom={handleOwnerDeleteSingleRoom}
            onClearErrors={() => {
              setCreateRoomError(null);
              setJoinRoomError(null);
            }}
          />
        ) : roomLoadError ? (
          <div className="min-h-[calc(100dvh-56px)] flex items-center justify-center p-6">
            <div className="w-full max-w-md bg-[#121726] border border-white/10 rounded-3xl p-6 text-center space-y-5">
              <div className="space-y-2">
                <h1 className="font-display text-2xl font-bold text-[#F4F6FB]">Gagal memuat room</h1>
                <p className="text-sm text-[#9AA6BF] leading-relaxed">
                  {roomLoadError}
                </p>
              </div>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setRoomRetryKey((k) => k + 1)}
                  className="w-full h-12 rounded-2xl bg-[#2563EB] hover:bg-[#3B82F6] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Coba Lagi</span>
                </button>
                <button
                  type="button"
                  onClick={handleBackToLobby}
                  className="w-full h-11 rounded-2xl bg-[#1A2135] hover:bg-[#222B44] text-[#F4F6FB] font-medium text-sm cursor-pointer"
                >
                  Kembali ke Beranda
                </button>
              </div>
            </div>
          </div>
        ) : roomNotFound ? (
          <div className="min-h-[calc(100dvh-56px)] flex items-center justify-center p-6">
            <div className="w-full max-w-md bg-[#121726] border border-white/10 rounded-3xl p-6 text-center space-y-5">
              <div className="space-y-2">
                <h1 className="font-display text-2xl font-bold text-[#F4F6FB]">Room tidak ditemukan</h1>
                <p className="text-sm text-[#9AA6BF]">
                  Kode room <span className="font-mono text-[#F87171]">{effectiveRoomCode}</span> tidak tersedia atau sudah dihapus.
                </p>
              </div>
              <button
                type="button"
                onClick={handleBackToLobby}
                className="w-full h-12 rounded-2xl bg-[#2563EB] hover:bg-[#3B82F6] text-white font-semibold text-sm cursor-pointer"
              >
                Kembali ke Beranda
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-2.5 sm:pt-4 pb-24 lg:pb-10 space-y-3.5 sm:space-y-4">
            {/* Active Room Title & Code Strip */}
            {roomReady && room && (
              <div className="space-y-1">
                <p className="text-[11px] sm:text-xs font-medium text-[#F4F6FB] text-right leading-tight whitespace-nowrap">
                  web dibuat oleh faiz +3721 @istamina
                </p>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F4F6FB] tracking-tight break-words">
                  <EmojiText text={room.title} size={22} />
                </h1>
                <p className="text-xs sm:text-sm text-[#9AA6BF] whitespace-nowrap">
                  Kode <span className="font-mono font-semibold text-[#60A5FA]">{effectiveRoomCode}</span>
                  <span className="mx-2" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {participants.length}/{effectiveMaxParticipants} peserta
                  </span>
                  <span className="mx-2" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {effectiveTotalWinners} pemenang
                  </span>
                </p>
              </div>
            )}

            {!roomReady ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-7 h-[420px] rounded-3xl bg-[#121726] border border-white/10 animate-pulse" />
                  <div className="lg:col-span-5 space-y-4">
                    <div className="h-28 rounded-2xl bg-[#121726] border border-white/10 animate-pulse" />
                    <div className="h-64 rounded-2xl bg-[#121726] border border-white/10 animate-pulse" />
                  </div>
                </div>
                {roomSlowLoad && (
                  <div className="max-w-md mx-auto bg-[#121726] border border-white/10 rounded-2xl p-4 text-center space-y-3">
                    <p className="text-xs sm:text-sm text-[#CBD5E1]">
                      Koneksi agak lambat di browser aplikasi ini. Coba muat ulang atau buka link lewat Chrome / Safari.
                    </p>
                    <button
                      type="button"
                      onClick={() => setRoomRetryKey((k) => k + 1)}
                      className="h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#3B82F6] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Coba Lagi</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                {/* WHEEL COLUMN */}
                <section
                  className={`lg:col-span-7 flex flex-col items-center space-y-5 ${
                    mobileTab === 'wheel' ? 'flex' : 'hidden lg:flex'
                  }`}
                  aria-label="Roda spin undian"
                >
                  <div className="w-full lg:hidden">
                    <TimerBanner
                      status={room?.status ?? 'idle'}
                      durationSeconds={effectiveDurationSeconds}
                      remainingMs={remainingMs}
                      isClosed={isClosed}
                      isFull={isFull}
                      participantCount={participants.length}
                      maxParticipants={effectiveMaxParticipants}
                      busy={adminBusy}
                      isAdminUnlocked={isAdminUnlocked}
                      onStartTimer={handleStartTimer}
                      onStopTimer={handleStopTimer}
                      onResetTimer={handleResetTimer}
                    />
                  </div>

                  <div className="w-full bg-[#121726] border border-white/10 rounded-3xl px-4 py-6 sm:p-8 flex flex-col items-center gap-6">
                    <SpinWheel
                      participants={participants}
                      rotationDeg={wheelRotation}
                      targetRotationDeg={targetRotation}
                      spinTriggerKey={spinTriggerKey}
                      muted={muted}
                      onSpinComplete={handleSpinComplete}
                    />

                    <div className="w-full max-w-sm space-y-2.5 text-center">
                      <button
                        type="button"
                        disabled={!isAdminUnlocked || isSpinning || participants.length === 0 || allWinnersDrawn}
                        onClick={() => void triggerSpin()}
                        className="w-full h-15 rounded-2xl bg-[#DC2626] hover:bg-[#EF4444] active:bg-[#B91C1C] active:scale-[0.98] text-white font-display font-bold text-base sm:text-lg tracking-wide flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-[0_8px_28px_rgba(220,38,38,0.38)] disabled:opacity-45 disabled:shadow-none disabled:cursor-not-allowed"
                      >
                        {!isAdminUnlocked && !isSpinning && !allWinnersDrawn ? (
                          <>
                            <Lock className="w-5 h-5 shrink-0" />
                            <span>KHUSUS PEMBUAT ROOM</span>
                          </>
                        ) : (
                          <>
                            <Disc3 className={`w-6 h-6 shrink-0 ${isSpinning ? 'animate-spin' : ''}`} />
                            <span>
                              {isSpinning
                                ? 'MEMUTAR...'
                                : allWinnersDrawn
                                  ? 'SEMUA PEMENANG TERPILIH'
                                  : 'SPIN'}
                            </span>
                          </>
                        )}
                      </button>

                      {!isAdminUnlocked && !isSpinning ? (
                        <div className="space-y-1">
                          <p className="text-xs text-[#9AA6BF]">
                            Hanya pembuat room yang bisa memutar roda.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
                                setAdminModalOpen(true);
                              } else {
                                setMobileTab('admin');
                              }
                            }}
                            className="text-xs font-semibold text-[#60A5FA] hover:text-[#93C5FD] underline underline-offset-2 cursor-pointer"
                          >
                            Pembuat room? Buka akses Admin
                          </button>
                        </div>
                      ) : participants.length === 0 ? (
                        <p className="text-xs text-[#9AA6BF]">
                          Tambahkan minimal 1 peserta di Daftar untuk memutar roda.
                        </p>
                      ) : allWinnersDrawn && !isSpinning ? (
                        <div className="space-y-0.5">
                          <p className="text-sm font-bold text-[#F87171]">
                            {effectiveTotalWinners > 1
                              ? `Semua ${effectiveTotalWinners} pemenang sudah terpilih!`
                              : 'Pemenang sudah terpilih!'}
                          </p>
                          <p className="text-xs text-[#9AA6BF]">
                            Reset putaran di menu Admin jika ingin spin ulang.
                          </p>
                        </div>
                      ) : !isSpinning && effectiveTotalWinners > 1 && effectiveDrawnCount > 0 ? (
                        <div className="space-y-0.5">
                          <p className="text-sm font-bold text-[#60A5FA]">
                            {remainingSpins}x spin lagi ya!
                          </p>
                          {room?.spinTargetName && (
                            <p className="text-xs text-[#9AA6BF]">
                              Terakhir: <span className="font-semibold text-[#F4F6FB]">{room.spinTargetName}</span>
                            </p>
                          )}
                        </div>
                      ) : room?.spinTargetName && !isSpinning ? (
                        <p className="text-sm text-[#9AA6BF]">
                          Pemenang terakhir:{' '}
                          <span className="font-semibold text-[#F4F6FB]">{room.spinTargetName}</span>
                        </p>
                      ) : (
                        <p className="text-xs text-[#9AA6BF]">
                          Target {effectiveTotalWinners} pemenang · {participants.length} nama siap diundi.
                        </p>
                      )}
                    </div>
                  </div>

                  {winners.length > 0 && (
                    <div className="w-full bg-[#121726] border border-white/10 rounded-2xl px-5 py-4 space-y-2">
                      <p className="text-xs font-medium text-[#60A5FA]">Pemenang sebelumnya</p>
                      <p className="text-sm text-[#F4F6FB] leading-relaxed">
                        {winners.slice(0, 8).map((w, idx) => (
                          <span key={w.id}>
                            {idx > 0 && ' · '}
                            #{w.round} <EmojiText text={w.name} size={15} />
                          </span>
                        ))}
                      </p>
                    </div>
                  )}
                </section>

                {/* TIMER + JOIN + LIST COLUMN */}
                <section
                  className={`lg:col-span-5 space-y-4 ${
                    mobileTab === 'list' ? 'block' : 'hidden lg:block'
                  }`}
                  aria-label="Timer dan daftar peserta"
                >
                  <TimerBanner
                    status={room?.status ?? 'idle'}
                    durationSeconds={effectiveDurationSeconds}
                    remainingMs={remainingMs}
                    isClosed={isClosed}
                    isFull={isFull}
                    participantCount={participants.length}
                    maxParticipants={effectiveMaxParticipants}
                    busy={adminBusy}
                    isAdminUnlocked={isAdminUnlocked}
                    onStartTimer={handleStartTimer}
                    onStopTimer={handleStopTimer}
                    onResetTimer={handleResetTimer}
                  />

                  <ParticipantPanel
                    participants={participants}
                    maxParticipants={effectiveMaxParticipants}
                    isClosed={isClosed}
                    isFull={isFull}
                    loading={loadingList}
                    submitting={joining}
                    errorMsg={joinError}
                    successMsg={joinSuccess}
                    isAdminUnlocked={isAdminUnlocked}
                    onJoin={handleJoin}
                    onClearFeedback={handleClearJoinFeedback}
                    onRemoveParticipant={handleRemoveParticipant}
                    lastJoinedId={lastJoinedId}
                    myJoinedEntry={myJoinedEntry}
                  />
                </section>

                {/* MOBILE CHAT TAB */}
                <section
                  className={`lg:hidden ${mobileTab === 'chat' ? 'block' : 'hidden'}`}
                  aria-label="Chat room"
                >
                  <RoomChat
                    messages={chatMessages}
                    loading={loadingChat}
                    myDeviceId={myDeviceId}
                    defaultSenderName={myJoinedEntry?.name || ''}
                    isAdminUnlocked={isAdminUnlocked}
                    isOwnerUnlocked={isOwnerUnlocked}
                    sending={sendingChat}
                    errorMsg={chatError}
                    onSendMessage={handleSendChatMessage}
                    onToggleReaction={handleToggleChatReaction}
                    onDeleteMessage={handleDeleteChatMessage}
                    onClearError={handleClearChatError}
                    compactHeader
                    className="h-[calc(100dvh-13.5rem)] min-h-[420px]"
                  />
                </section>

                {/* MOBILE ADMIN TAB */}
                <section
                  className={`lg:hidden ${mobileTab === 'admin' ? 'block' : 'hidden'}`}
                  aria-label="Panel admin"
                >
                  {room && (
                    <AdminPanel
                      isUnlocked={isAdminUnlocked}
                      roomTitle={room.title}
                      roomCode={effectiveRoomCode}
                      pinHash={room.pinHash}
                      status={room.status}
                      durationSeconds={effectiveDurationSeconds}
                      participantCount={participants.length}
                      maxParticipants={effectiveMaxParticipants}
                      totalWinners={effectiveTotalWinners}
                      drawnCount={effectiveDrawnCount}
                      winners={winners}
                      busy={adminBusy}
                      onUnlock={() => setRoomUnlocked(activeRoomId, true, room.roomCode)}
                      onLock={() => setRoomUnlocked(activeRoomId, false)}
                      onStartTimer={handleStartTimer}
                      onStopTimer={handleStopTimer}
                      onResetTimer={handleResetTimer}
                      onResetList={handleResetList}
                      onResetDrawnCount={handleResetDrawnCount}
                      onClearWinners={handleClearWinners}
                      onUpdateRoomSettings={handleUpdateRoomSettings}
                      onChangePin={handleChangePin}
                    />
                  )}
                </section>

                {/* DESKTOP ROOM CHAT SECTION */}
                <section
                  id="room-chat-section"
                  aria-label="Chat room"
                  className="hidden lg:block lg:col-span-12 scroll-mt-20"
                >
                  <RoomChat
                    messages={chatMessages}
                    loading={loadingChat}
                    myDeviceId={myDeviceId}
                    defaultSenderName={myJoinedEntry?.name || ''}
                    isAdminUnlocked={isAdminUnlocked}
                    isOwnerUnlocked={isOwnerUnlocked}
                    sending={sendingChat}
                    errorMsg={chatError}
                    onSendMessage={handleSendChatMessage}
                    onToggleReaction={handleToggleChatReaction}
                    onDeleteMessage={handleDeleteChatMessage}
                    onClearError={handleClearChatError}
                    className="h-[460px]"
                  />
                </section>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Mobile Bottom Tab Bar (only inside an active room) */}
      {activeRoomId && room && !roomNotFound && (
        <nav
          aria-label="Navigasi utama"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0B0E17]/95 backdrop-blur-md border-t border-white/10 pb-safe"
        >
          <div className="grid grid-cols-4 h-14 max-w-md mx-auto">
            <button
              type="button"
              onClick={() => setMobileTab('list')}
              className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                mobileTab === 'list' ? 'text-[#60A5FA]' : 'text-[#9AA6BF]'
              }`}
            >
              <Users className="w-5 h-5" />
              <span className="text-[11px] font-semibold whitespace-nowrap">
                Daftar ({participants.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileTab('wheel')}
              className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                mobileTab === 'wheel' ? 'text-[#F87171]' : 'text-[#9AA6BF]'
              }`}
            >
              <Disc3 className={`w-5 h-5 ${isSpinning ? 'animate-spin' : ''}`} />
              <span className="text-[11px] font-semibold whitespace-nowrap">Roda Spin</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileTab('chat');
                setUnreadChatCount(0);
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                mobileTab === 'chat' ? 'text-[#60A5FA]' : 'text-[#9AA6BF]'
              }`}
            >
              <span className="relative">
                <MessageCircle className="w-5 h-5" />
                {unreadChatCount > 0 && mobileTab !== 'chat' && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center leading-none font-mono">
                    {unreadChatCount > 99 ? '99+' : unreadChatCount}
                  </span>
                )}
              </span>
              <span className="text-[11px] font-semibold whitespace-nowrap">Chat</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileTab('admin')}
              className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                mobileTab === 'admin' ? 'text-[#60A5FA]' : 'text-[#9AA6BF]'
              }`}
            >
              <ShieldCheck className="w-5 h-5" />
              <span className="text-[11px] font-semibold whitespace-nowrap">Admin</span>
            </button>
          </div>
        </nav>
      )}

      {/* Desktop Admin Modal */}
      {adminModalOpen && activeRoomId && room && (
        <div
          className="hidden lg:flex fixed inset-0 z-40 items-center justify-center p-6 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Panel Admin"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAdminModalOpen(false);
          }}
        >
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto custom-scroll animate-modal-pop">
            <AdminPanel
              isUnlocked={isAdminUnlocked}
              roomTitle={room.title}
              roomCode={effectiveRoomCode}
              pinHash={room.pinHash}
              status={room.status}
              durationSeconds={effectiveDurationSeconds}
              participantCount={participants.length}
              maxParticipants={effectiveMaxParticipants}
              totalWinners={effectiveTotalWinners}
              drawnCount={effectiveDrawnCount}
              winners={winners}
              busy={adminBusy}
              onUnlock={() => setRoomUnlocked(activeRoomId, true, room.roomCode)}
              onLock={() => setRoomUnlocked(activeRoomId, false)}
              onStartTimer={handleStartTimer}
              onStopTimer={handleStopTimer}
              onResetTimer={handleResetTimer}
              onResetList={handleResetList}
              onResetDrawnCount={handleResetDrawnCount}
              onClearWinners={handleClearWinners}
              onUpdateRoomSettings={handleUpdateRoomSettings}
              onChangePin={handleChangePin}
              onCloseModal={() => setAdminModalOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Share Room Modal (after creation or clicking Bagikan) */}
      {shareModalData && (
        <ShareRoomModal
          roomTitle={shareModalData.roomTitle}
          roomId={shareModalData.roomId}
          roomCode={shareModalData.roomCode}
          maxParticipants={shareModalData.maxParticipants}
          justCreated={shareModalData.justCreated}
          onEnterRoom={() => {
            const targetId = shareModalData.roomId;
            setShareModalData(null);
            autoClosedKeyRef.current = null;
            setNowMs(getNowMs());
            setRoomIdInUrl(targetId);
            setActiveRoomId(targetId);
            setMobileTab('list');
          }}
          onClose={() => setShareModalData(null)}
        />
      )}

      {/* Owner Web Panel (from Lobby header) */}
      {ownerModalOpen && (
        <OwnerPanel
          ownerPinHash={ownerPinHash}
          loadingConfig={loadingOwnerConfig}
          isOwnerUnlocked={isOwnerUnlocked}
          roomCount={lobbyRooms.length}
          nextRoomNumber={nextRoomNumber}
          busy={ownerBusy}
          onOwnerUnlock={() => setOwnerUnlockedState(true)}
          onOwnerLock={() => setOwnerUnlockedState(false)}
          onSetupPin={handleSetupOwnerPin}
          onChangePin={handleChangeOwnerPin}
          onResetAllWinners={handleOwnerResetAllWinners}
          onResetCounterOnly={handleOwnerResetCounterOnly}
          onResetAllRooms={handleOwnerResetAllRooms}
          onClose={() => setOwnerModalOpen(false)}
        />
      )}

      {/* Winner Reveal Modal */}
      {activeWinner && (
        <WinnerModal
          winnerName={activeWinner.name}
          winnerId={activeWinner.id}
          winnerOrderNumber={Math.min(effectiveTotalWinners, effectiveDrawnCount + 1)}
          totalWinners={effectiveTotalWinners}
          remainingSpins={Math.max(0, effectiveTotalWinners - (effectiveDrawnCount + 1))}
          canRemove={activeWinnerStillInList}
          canSpinAgain={canSpinAgainAfterWinner && effectiveDrawnCount + 1 < effectiveTotalWinners}
          isHost={isAdminUnlocked}
          muted={muted}
          busy={adminBusy}
          onRemoveAndSpin={() => void handleRemoveWinnerAndSpin()}
          onSpinAgain={() => void handleSpinAgainOnly()}
          onClose={() => void handleCloseWinnerModal()}
        />
      )}

      {/* Subtle Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-18 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#1A2135] border border-[#3B82F6]/40 text-sm font-medium text-[#F4F6FB] shadow-[0_12px_32px_rgba(0,0,0,0.55)] whitespace-nowrap"
        >
          <EmojiText text={toast} size={16} />
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SpinListApp />
    </ErrorBoundary>
  );
}
