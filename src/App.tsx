import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  documentId,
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
import { Check, ChevronLeft, Copy, Crown, Disc3, Gift, KeyRound, Lock, RefreshCw, Share2, ShieldCheck, Users, Volume2, VolumeX, Wrench } from 'lucide-react';
import spiderHeroUprightImg from './assets/images/spider_hero_upright_v2_1798537625183.jpg';
import { AdminPanel } from './components/AdminPanel';
import { EmojiText } from './components/AppleEmoji';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LobbyView, type CreateRoomInput } from './components/LobbyView';
import { MiniWheelEmblem } from './components/MiniWheelEmblem';
import { OwnerPanel } from './components/OwnerPanel';
import { ParticipantPanel } from './components/ParticipantPanel';
import { ShareRoomModal } from './components/ShareRoomModal';
import { SpiderEmblem, WebCorner } from './components/SpiderMark';
import { SpinWheel } from './components/SpinWheel';
import { StageBackdrop } from './components/StageBackdrop';
import { TimerBanner } from './components/TimerBanner';
import { Trophy3D } from './components/Trophy3D';
import { WinnerModal } from './components/WinnerModal';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_MAX_PARTICIPANTS,
  DEFAULT_TOTAL_WINNERS,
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
  type ParticipantData,
  type RoomData,
  type RoomSecretData,
  type WinnerLogData,
} from './types';
import {
  copyTextToClipboard,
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
  sanitizePrize,
} from './utils/helpers';

type MobileTab = 'list' | 'wheel' | 'admin';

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

const CREATED_ROOMS_STORAGE_KEY = 'spinlist_created_rooms_v1';
type CreatedRoomEntry = { roomCode: string; createdAtMs: number };
type CreatedRoomsMap = Record<string, CreatedRoomEntry>;

function readCreatedRooms(): CreatedRoomsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CREATED_ROOMS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      return parsed as CreatedRoomsMap;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

function writeCreatedRooms(map: CreatedRoomsMap): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CREATED_ROOMS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

const QUOTA_EXCEEDED_MESSAGE =
  'Kuota gratis harian Firebase sedang habis (data room kamu tetap aman, tidak hilang). Kuota akan reset otomatis sekitar pukul 15.00 WIB (tengah malam waktu Pasifik).';

function isQuotaExceededError(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === 'object' && 'code' in error && (error as { code?: unknown }).code === 'resource-exhausted') {
    return true;
  }
  const msg = error instanceof Error ? error.message : String(error);
  return /quota exceeded|resource[-_ ]exhausted/i.test(msg);
}

function SpinListApp() {
  const [activeRoomId, setActiveRoomId] = useState<string | null>(() => readRoomIdFromUrl());
  const [lobbyRooms, setLobbyRooms] = useState<RoomData[]>([]);
  const [loadingLobby, setLoadingLobby] = useState(false);
  const [lobbyLoadError, setLobbyLoadError] = useState<string | null>(null);
  const lobbyLoadedRef = useRef(false);
  const lobbyFetchingRef = useRef(false);
  const lastLobbyFetchMsRef = useRef(0);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [createRoomError, setCreateRoomError] = useState<string | null>(null);
  const [joinRoomError, setJoinRoomError] = useState<string | null>(null);

  // Share modal (shown after creation OR via "Bagikan" button in room)
  const [shareModalData, setShareModalData] = useState<{
    roomId: string;
    roomCode: string;
    roomTitle: string;
    maxParticipants: number;
    durationSeconds: number;
    prize?: string;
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
  const [loadingList, setLoadingList] = useState(true);
  const [roomReady, setRoomReady] = useState(false);

  const [mobileTab, setMobileTab] = useState<MobileTab>('list');
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [copiedRoomCode, setCopiedRoomCode] = useState(false);
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);
  const [ownerPinHash, setOwnerPinHash] = useState<string | null>(null);
  const [loadingOwnerConfig, setLoadingOwnerConfig] = useState(false);
  const [nextRoomNumber, setNextRoomNumber] = useState(1);
  const [ownerBusy, setOwnerBusy] = useState(false);
  const [deletingRoomId, setDeletingRoomId] = useState<string | null>(null);
  const [ownerRooms, setOwnerRooms] = useState<RoomData[]>([]);
  const [ownerRoomPins, setOwnerRoomPins] = useState<Record<string, string>>({});
  const [loadingOwnerPins, setLoadingOwnerPins] = useState(false);
  const [activeOwnerPin, setActiveOwnerPin] = useState<string | null>(null);
  const [loadingActiveOwnerPin, setLoadingActiveOwnerPin] = useState(false);
  const [copiedOwnerRoomPin, setCopiedOwnerRoomPin] = useState(false);
  const [isOwnerUnlocked, setIsOwnerUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('spinlist_owner_unlocked_v1') === '1';
    } catch {
      return false;
    }
  });
  const [unlockedRooms, setUnlockedRooms] = useState<AdminRoomsMap>(() => readAdminRooms());
  const [createdRooms, setCreatedRooms] = useState<CreatedRoomsMap>(() => readCreatedRooms());
  const [manualLockedRooms, setManualLockedRooms] = useState<Record<string, boolean>>({});

  const isRoomCreator = useMemo(() => {
    if (!activeRoomId) return false;
    const entry = createdRooms[activeRoomId];
    if (!entry) return false;
    if (room?.roomCode && entry.roomCode && entry.roomCode !== room.roomCode) {
      return false;
    }
    return true;
  }, [activeRoomId, createdRooms, room?.roomCode]);

  const createdRoomIds = useMemo(() => {
    const ids = new Set<string>();
    Object.keys(createdRooms).forEach((roomId) => {
      const entry = createdRooms[roomId];
      const matchLobby = lobbyRooms.find((r) => r.id === roomId);
      if (matchLobby?.roomCode && entry?.roomCode && matchLobby.roomCode !== entry.roomCode) {
        return;
      }
      ids.add(roomId);
    });
    return ids;
  }, [createdRooms, lobbyRooms]);

  const isAdminUnlocked = useMemo(() => {
    if (!activeRoomId) return false;
    if (manualLockedRooms[activeRoomId]) return false;
    if (isRoomCreator) return true;
    const stored = unlockedRooms[activeRoomId];
    if (!stored) return false;
    if (typeof stored === 'string') {
      if (room?.roomCode && stored !== room.roomCode) return false;
      return true;
    }
    return stored === true;
  }, [activeRoomId, manualLockedRooms, isRoomCreator, unlockedRooms, room?.roomCode]);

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

  const markRoomCreated = useCallback((roomId: string, roomCode: string) => {
    setCreatedRooms((prev) => {
      const next = {
        ...prev,
        [roomId]: { roomCode, createdAtMs: Date.now() },
      };
      writeCreatedRooms(next);
      return next;
    });
    setManualLockedRooms((prev) => {
      if (!prev[roomId]) return prev;
      const next = { ...prev };
      delete next[roomId];
      return next;
    });
  }, []);

  const setRoomUnlocked = useCallback((roomId: string, unlocked: boolean, roomCode?: string) => {
    setManualLockedRooms((prev) => {
      if (unlocked) {
        if (!prev[roomId]) return prev;
        const next = { ...prev };
        delete next[roomId];
        return next;
      }
      return { ...prev, [roomId]: true };
    });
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

  // Lazy one-time Lobby rooms fetch with 30s cooldown (saves Firestore read & realtime quotas)
  const loadLobbyRooms = useCallback(async (force = false) => {
    if (lobbyFetchingRef.current) return;
    if (!force && lobbyLoadedRef.current && Date.now() - lastLobbyFetchMsRef.current < 30_000) {
      return;
    }
    lobbyFetchingRef.current = true;
    setLoadingLobby(true);
    setLobbyLoadError(null);

    try {
      const q = query(
        collection(db, 'rooms'),
        orderBy('updatedAt', 'desc'),
        limit(MAX_ROOMS_LIST_LIMIT)
      );
      const snapshot = await getDocs(q);
      const list: RoomData[] = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<RoomData, 'id'>),
      }));
      setLobbyRooms(list);
      setOwnerRooms(list);
      lobbyLoadedRef.current = true;
      lastLobbyFetchMsRef.current = Date.now();
      if (isOwnerUnlocked) {
        setLoadingOwnerPins(true);
        try {
          const secretsSnap = await getDocs(
            query(collection(db, 'roomSecrets'), limit(MAX_ROOMS_LIST_LIMIT))
          );
          const pinMap: Record<string, string> = {};
          secretsSnap.docs.forEach((docSnap) => {
            const data = docSnap.data() as Partial<RoomSecretData>;
            if (typeof data.adminPin === 'string' && data.adminPin.trim()) {
              pinMap[docSnap.id] = data.adminPin.trim();
            }
          });
          setOwnerRoomPins(pinMap);
        } catch (pinErr) {
          console.warn('Could not load owner room PINs:', pinErr);
        } finally {
          setLoadingOwnerPins(false);
        }
      }
    } catch (error) {
      if (isQuotaExceededError(error)) {
        console.warn('Firestore daily quota exceeded while loading lobby rooms.');
        setLobbyLoadError(QUOTA_EXCEEDED_MESSAGE);
      } else {
        console.error('Lobby load error:', error);
        setLobbyLoadError('Gagal memuat daftar room. Periksa koneksi internet lalu coba lagi.');
      }
    } finally {
      lobbyFetchingRef.current = false;
      setLoadingLobby(false);
    }
  }, [isOwnerUnlocked]);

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
        if (isQuotaExceededError(error)) {
          console.warn('Firestore daily quota exceeded while loading room.');
          setRoomLoadError(QUOTA_EXCEEDED_MESSAGE);
        } else {
          console.error('Room load error:', error);
          setRoomLoadError('Koneksi bermasalah saat membuka room. Pastikan internet aktif atau coba buka di Chrome / Safari.');
        }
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
        if (isQuotaExceededError(error)) {
          console.warn('Firestore daily quota exceeded while loading participants.');
          setRoomLoadError(QUOTA_EXCEEDED_MESSAGE);
        } else {
          console.error('Participants load error:', error);
        }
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
        if (isQuotaExceededError(error)) {
          console.warn('Firestore daily quota exceeded while loading winners.');
          setRoomLoadError(QUOTA_EXCEEDED_MESSAGE);
        } else {
          console.error('Winners load error:', error);
        }
      }
    );

    return unsubscribe;
  }, [activeRoomId, roomNotFound, roomLoadError, roomRetryKey]);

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
    const id = window.setInterval(tick, 500);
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
    const cleanPrize = sanitizePrize(input.prize || '');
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
          ...(cleanPrize ? { prize: cleanPrize } : {}),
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

        tx.set(doc(db, 'roomSecrets', chosenSlug), {
          roomCode: numericRoomCode,
          roomTitle: input.title,
          adminPin: input.pin,
          updatedAt: serverTimestamp(),
        });

        return { roomId: chosenSlug, roomCode: numericRoomCode, nextNum: candidateNum + 1 };
      });

      setNextRoomNumber(result.nextNum);
      autoClosedKeyRef.current = null;
      setNowMs(getNowMs());
      markRoomCreated(result.roomId, result.roomCode);
      setRoomUnlocked(result.roomId, true, result.roomCode);
      // Guarantee clean registration state if this slug was ever used before
      setJoinedRooms((prev) => {
        if (!prev[result.roomId]) return prev;
        const next = { ...prev };
        delete next[result.roomId];
        writeJoinedRooms(next);
        return next;
      });
      lastLobbyFetchMsRef.current = 0;
      setShareModalData({
        roomId: result.roomId,
        roomCode: result.roomCode,
        roomTitle: input.title,
        maxParticipants: clampedMax,
        durationSeconds: clampedSec,
        prize: cleanPrize,
        justCreated: true,
      });
    } catch (error) {
      console.error('Create room error:', error);
      setCreateRoomError(
        isQuotaExceededError(error)
          ? QUOTA_EXCEEDED_MESSAGE
          : 'Gagal membuat room. Coba periksa koneksi dan ulangi.'
      );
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
        setJoinRoomError(
          isQuotaExceededError(error)
            ? QUOTA_EXCEEDED_MESSAGE
            : 'Gagal mengecek room. Periksa koneksi internet lalu coba lagi.'
        );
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
      setJoinRoomError(
        isQuotaExceededError(error)
          ? QUOTA_EXCEEDED_MESSAGE
          : 'Gagal membuka room. Periksa koneksi internet lalu coba lagi.'
      );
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
          if (isQuotaExceededError(error)) {
            console.warn('Firestore daily quota exceeded while joining room.');
            setJoinError(QUOTA_EXCEEDED_MESSAGE);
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
      spinningRef.current = false;
      setIsSpinning(false);
      pendingWinnerRef.current = null;
      if (isQuotaExceededError(error)) {
        console.warn('Firestore daily quota exceeded while syncing spin.');
        showToast('Kuota harian Firebase habis. Coba lagi setelah reset.');
      } else {
        console.error('Spin sync error:', error);
        showToast('Koneksi bermasalah saat menyimpan hasil spin. Coba lagi.');
      }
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
      if (isQuotaExceededError(error)) {
        console.warn('Firestore daily quota exceeded while removing winner.');
        showToast('Kuota harian Firebase habis. Coba lagi setelah reset.');
      } else {
        console.error('Remove winner error:', error);
        showToast('Gagal menghapus pemenang. Coba lagi.');
      }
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
      if (isQuotaExceededError(error)) {
        console.warn('Firestore daily quota exceeded while logging winner.');
        showToast('Kuota harian Firebase habis. Coba lagi setelah reset.');
      } else {
        console.error('Log winner error:', error);
        showToast('Gagal menyimpan riwayat pemenang.');
      }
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
        if (isQuotaExceededError(error)) {
          console.warn('Firestore daily quota exceeded while saving winner log.');
          showToast('Kuota harian Firebase habis. Coba lagi setelah reset.');
        } else {
          console.error('Close winner log error:', error);
          showToast('Gagal menyimpan riwayat pemenang.');
        }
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
    totalWinners: number,
    prize: string
  ) => {
    if (!activeRoomId) return;
    setAdminBusy(true);
    try {
      const safeTitle = title.trim().slice(0, MAX_TITLE_LENGTH);
      const safePrize = sanitizePrize(prize);
      const safeMax = Math.max(MIN_MAX_PARTICIPANTS, participants.length, Math.min(MAX_MAX_PARTICIPANTS, maxParticipants));
      const safeWinners = Math.max(MIN_TOTAL_WINNERS, Math.min(MAX_TOTAL_WINNERS, totalWinners));
      await updateDoc(doc(db, 'rooms', activeRoomId), {
        title: safeTitle,
        prize: safePrize,
        maxParticipants: safeMax,
        totalWinners: safeWinners,
        updatedAt: serverTimestamp(),
      });
      if (safeTitle) {
        void updateDoc(doc(db, 'roomSecrets', activeRoomId), {
          roomTitle: safeTitle,
          updatedAt: serverTimestamp(),
        }).catch(() => {
          // Ignore for legacy rooms created before roomSecrets existed
        });
      }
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
      const cleanPin = newPin.trim();
      const newHash = await hashPin(cleanPin);
      await updateDoc(doc(db, 'rooms', activeRoomId), {
        pinHash: newHash,
        updatedAt: serverTimestamp(),
      });
      if (/^[0-9]{4,12}$/.test(cleanPin)) {
        const safeCode = (room?.roomCode || activeRoomId).replace(/[^A-Za-z0-9-]/g, '').slice(0, 32);
        const safeTitle = (room?.title || activeRoomId).trim().slice(0, MAX_TITLE_LENGTH) || activeRoomId;
        if (safeCode.length >= 4) {
          await setDoc(doc(db, 'roomSecrets', activeRoomId), {
            roomCode: safeCode,
            roomTitle: safeTitle,
            adminPin: cleanPin,
            updatedAt: serverTimestamp(),
          }).catch(() => {
            // Keep PIN change successful even if roomSecrets sync fails
          });
          setOwnerRoomPins((prev) => ({ ...prev, [activeRoomId]: cleanPin }));
          setActiveOwnerPin(cleanPin);
        }
      }
      showToast('PIN admin diperbarui.');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `rooms/${activeRoomId}`);
    } finally {
      setAdminBusy(false);
    }
  };

  const loadOwnerRoomPins = useCallback(async () => {
    setLoadingOwnerPins(true);
    try {
      const roomsSnap = await getDocs(
        query(
          collection(db, 'rooms'),
          orderBy('updatedAt', 'desc'),
          limit(MAX_ROOMS_LIST_LIMIT)
        )
      );
      const list: RoomData[] = roomsSnap.docs.map((docSnap) => ({
        id: docSnap.id,
        ...(docSnap.data() as Omit<RoomData, 'id'>),
      }));
      setOwnerRooms(list);
      setLobbyRooms(list);
      setLobbyLoadError(null);
      lobbyLoadedRef.current = true;
      lastLobbyFetchMsRef.current = Date.now();
    } catch (error) {
      if (isQuotaExceededError(error)) {
        showToast('Kuota harian Firebase habis saat memuat daftar room.');
        setLobbyLoadError(QUOTA_EXCEEDED_MESSAGE);
      } else {
        console.error('Owner rooms load error:', error);
        showToast('Gagal memuat daftar room. Coba muat ulang.');
      }
    }

    try {
      const secretsSnap = await getDocs(
        query(collection(db, 'roomSecrets'), limit(MAX_ROOMS_LIST_LIMIT))
      );
      const pinMap: Record<string, string> = {};
      secretsSnap.docs.forEach((docSnap) => {
        const data = docSnap.data() as Partial<RoomSecretData>;
        if (typeof data.adminPin === 'string' && data.adminPin.trim()) {
          pinMap[docSnap.id] = data.adminPin.trim();
        }
      });
      setOwnerRoomPins(pinMap);
    } catch (error) {
      console.warn('Owner room PIN load error:', error);
    } finally {
      setLoadingOwnerPins(false);
    }
  }, [showToast]);

  const handleOwnerSetRoomPin = async (
    roomId: string,
    roomCode: string,
    roomTitle: string,
    newPin: string
  ) => {
    const cleanPin = newPin.trim();
    if (!/^[0-9]{4,12}$/.test(cleanPin)) {
      showToast('PIN harus berupa 4–12 angka.');
      return;
    }
    const safeCode = (roomCode || roomId).replace(/[^A-Za-z0-9-]/g, '').slice(0, 32);
    const safeTitle = (roomTitle || roomId).trim().slice(0, MAX_TITLE_LENGTH) || roomId;
    if (safeCode.length < 4) {
      showToast('Kode room tidak valid.');
      return;
    }
    setOwnerBusy(true);
    try {
      const newHash = await hashPin(cleanPin);
      await updateDoc(doc(db, 'rooms', roomId), {
        pinHash: newHash,
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'roomSecrets', roomId), {
        roomCode: safeCode,
        roomTitle: safeTitle,
        adminPin: cleanPin,
        updatedAt: serverTimestamp(),
      });
      setOwnerRoomPins((prev) => ({ ...prev, [roomId]: cleanPin }));
      if (activeRoomId === roomId) {
        setActiveOwnerPin(cleanPin);
      }
      setOwnerRooms((prev) =>
        prev.map((r) => (r.id === roomId ? { ...r, pinHash: newHash } : r))
      );
      setLobbyRooms((prev) =>
        prev.map((r) => (r.id === roomId ? { ...r, pinHash: newHash } : r))
      );
      showToast(`PIN baru room "${safeTitle}" berhasil dibuat.`);
    } catch (error) {
      console.error('Owner set room pin error:', error);
      showToast('Gagal membuat PIN baru. Periksa koneksi lalu coba lagi.');
    } finally {
      setOwnerBusy(false);
    }
  };

  useEffect(() => {
    if (ownerModalOpen && isOwnerUnlocked) {
      void loadOwnerRoomPins();
    }
  }, [ownerModalOpen, isOwnerUnlocked, loadOwnerRoomPins]);

  // Load admin PIN strictly for the active room when Owner is unlocked
  useEffect(() => {
    setCopiedOwnerRoomPin(false);
    if (!activeRoomId || !isOwnerUnlocked || !roomReady || roomNotFound) {
      setActiveOwnerPin(null);
      setLoadingActiveOwnerPin(false);
      return;
    }

    let cancelled = false;
    setLoadingActiveOwnerPin(true);
    setActiveOwnerPin(ownerRoomPins[activeRoomId] ?? null);

    void getDoc(doc(db, 'roomSecrets', activeRoomId))
      .then((snap) => {
        if (cancelled) return;
        if (snap.exists()) {
          const data = snap.data() as Partial<RoomSecretData>;
          const pin = typeof data.adminPin === 'string' && data.adminPin.trim() ? data.adminPin.trim() : null;
          setActiveOwnerPin(pin);
          if (pin) {
            setOwnerRoomPins((prev) => (prev[activeRoomId] === pin ? prev : { ...prev, [activeRoomId]: pin }));
          }
        } else {
          setActiveOwnerPin(null);
        }
      })
      .catch(() => {
        if (cancelled) return;
        // Keep cached PIN if available; avoid interrupting room view
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingActiveOwnerPin(false);
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRoomId, isOwnerUnlocked, roomReady, roomNotFound, room?.pinHash]);

  // Owner Web panel handlers
  const handleOpenOwnerPanel = async () => {
    setOwnerModalOpen(true);
    setLoadingOwnerConfig(true);
    if (!activeRoomId && !lobbyLoadedRef.current) {
      void loadLobbyRooms();
    }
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
      setLobbyRooms((prev) => prev.map((r) => ({ ...r, drawnCount: 0 })));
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
          await deleteDoc(doc(db, 'roomSecrets', roomDoc.id)).catch(() => {});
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
      setCreatedRooms({});
      writeCreatedRooms({});
      setManualLockedRooms({});
      setOwnerRooms([]);
      setOwnerRoomPins({});
      setLobbyRooms([]);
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
      await deleteDoc(doc(db, 'roomSecrets', roomId)).catch(() => {});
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
      setCreatedRooms((prev) => {
        if (!prev[roomId]) return prev;
        const next = { ...prev };
        delete next[roomId];
        writeCreatedRooms(next);
        return next;
      });
      setManualLockedRooms((prev) => {
        if (!prev[roomId]) return prev;
        const next = { ...prev };
        delete next[roomId];
        return next;
      });
      setOwnerRooms((prev) => prev.filter((r) => r.id !== roomId));
      setOwnerRoomPins((prev) => {
        if (!(roomId in prev)) return prev;
        const next = { ...prev };
        delete next[roomId];
        return next;
      });
      setLobbyRooms((prev) => prev.filter((r) => r.id !== roomId));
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

  const winnersSorted = useMemo(() => {
    return [...winners].sort((a, b) => {
      if (a.round !== b.round) return a.round - b.round;
      const at = a.wonAt ? a.wonAt.toMillis() : 0;
      const bt = b.wonAt ? b.wonAt.toMillis() : 0;
      return at - bt;
    });
  }, [winners]);

  const winnerSlotsCount = Math.max(effectiveTotalWinners, winnersSorted.length);

  return (
    <div className="min-h-dvh text-[#F4F7FF] flex flex-col relative">
      {/* Live 60fps TV Game-Show Stage Backdrop */}
      <StageBackdrop />

      {/* Compact Sticky Glass Header */}
      <header className="sticky top-0 z-30 h-13 header-3d">
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 min-w-0">
            {activeRoomId && (
              <button
                type="button"
                onClick={handleBackToLobby}
                aria-label="Kembali ke beranda"
                className="w-10 h-10 -ml-1 rounded-xl flex items-center justify-center text-[#B6C3DE] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={handleBackToLobby}
              className="inline-flex items-center gap-2 whitespace-nowrap truncate cursor-pointer"
            >
              <span className="w-7 h-7 rounded-lg icon-box-3d-red flex items-center justify-center shrink-0">
                <SpiderEmblem size={17} color="#FFFFFF" />
              </span>
              <span className="show-logo-title text-[20px] sm:text-[23px] tracking-wide">
                <span className="text-[#F8FAFC]">SPIN LIST</span>{' '}
                <span className="text-[#FF2E38]">LUCKY</span>
              </span>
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
                    durationSeconds: effectiveDurationSeconds,
                    prize: room.prize || '',
                    justCreated: false,
                  })
                }
                className="h-9 px-3 rounded-xl btn-3d-blue text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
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
                className={`h-9 px-3 rounded-xl text-xs sm:text-sm font-semibold text-[#F4F6FB] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  isOwnerUnlocked
                    ? 'btn-3d-red'
                    : 'btn-3d-dark'
                }`}
              >
                <Crown className={`w-3.5 h-3.5 ${isOwnerUnlocked ? 'text-white' : 'text-[#F87171]'}`} />
                <span>{isOwnerUnlocked ? 'Owner Aktif' : 'Owner'}</span>
              </button>
            )}

            {activeRoomId && room && !roomNotFound && (
              <button
                type="button"
                onClick={() => setAdminModalOpen(true)}
                className="hidden lg:inline-flex h-9 px-3.5 rounded-xl btn-3d-dark text-sm font-semibold text-[#F4F6FB] items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ShieldCheck className={`w-4 h-4 ${isAdminUnlocked ? 'text-[#60A5FA]' : 'text-[#9AA6BF]'}`} />
                <span>Admin</span>
              </button>
            )}
          </div>
        </div>
        <div
          className="h-[2.5px] w-full header-neon-line opacity-90"
          aria-hidden="true"
        />
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 w-full">
        {!activeRoomId ? (
          <LobbyView
            rooms={lobbyRooms}
            loadingRooms={loadingLobby}
            loadError={lobbyLoadError}
            creating={creatingRoom}
            createError={createRoomError}
            joinError={joinRoomError}
            isOwnerUnlocked={isOwnerUnlocked}
            roomPins={ownerRoomPins}
            loadingRoomPins={loadingOwnerPins}
            createdRoomIds={createdRoomIds}
            deletingRoomId={deletingRoomId}
            onCreateRoom={handleCreateRoom}
            onJoinRoomByCode={handleJoinRoomByCode}
            onDeleteRoom={handleOwnerDeleteSingleRoom}
            onSetRoomPin={handleOwnerSetRoomPin}
            onOpenList={() => void loadLobbyRooms(isOwnerUnlocked)}
            onRefreshRooms={() => void loadLobbyRooms(true)}
            onClearErrors={() => {
              setCreateRoomError(null);
              setJoinRoomError(null);
              setLobbyLoadError(null);
            }}
          />
        ) : roomLoadError ? (
          <div className="min-h-[calc(100dvh-56px)] flex items-center justify-center p-6">
            <div className="w-full max-w-md card-3d rounded-3xl p-6 text-center space-y-5">
              <div className="space-y-2">
                <h1 className="font-display text-2xl font-bold text-[#F4F6FB]">
                  {roomLoadError === QUOTA_EXCEEDED_MESSAGE
                    ? 'Kuota harian habis'
                    : 'Gagal memuat room'}
                </h1>
                <p className="text-sm text-[#9AA6BF] leading-relaxed">
                  {roomLoadError}
                </p>
              </div>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setRoomRetryKey((k) => k + 1)}
                  className="w-full h-12 rounded-2xl btn-3d-blue text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Coba Lagi</span>
                </button>
                <button
                  type="button"
                  onClick={handleBackToLobby}
                  className="w-full h-11 rounded-2xl btn-3d-dark text-[#F4F6FB] font-medium text-sm cursor-pointer"
                >
                  Kembali ke Beranda
                </button>
              </div>
            </div>
          </div>
        ) : roomNotFound ? (
          <div className="min-h-[calc(100dvh-56px)] flex items-center justify-center p-6">
            <div className="w-full max-w-md card-3d rounded-3xl p-6 text-center space-y-5">
              <div className="space-y-2">
                <h1 className="font-display text-2xl font-bold text-[#F4F6FB]">Room tidak ditemukan</h1>
                <p className="text-sm text-[#9AA6BF]">
                  Kode room <span className="font-mono text-[#F87171]">{effectiveRoomCode}</span> tidak tersedia atau sudah dihapus.
                </p>
              </div>
              <button
                type="button"
                onClick={handleBackToLobby}
                className="w-full h-12 rounded-2xl btn-3d-blue text-white font-semibold text-sm cursor-pointer"
              >
                Kembali ke Beranda
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-2.5 sm:pt-4 pb-24 lg:pb-10 space-y-3.5 sm:space-y-4">
            {/* Active Room Title & Clickable Digital Code Strip */}
            {roomReady && room && (
              <div className="space-y-1.5 animate-stage-in">
                <div className="flex justify-end">
                  <p className="inline-flex items-center gap-1.5 text-[10px] sm:text-[10.5px] font-medium tracking-[0.07em] text-[#CBD5E1] leading-none whitespace-nowrap">
                    <span className="h-px w-3 bg-[#FF3B47]/80" aria-hidden="true" />
                    <span>
                      web dibuat oleh <span className="font-bold text-white">faiz</span>{' '}
                      <span className="font-mono text-[#60A5FA]">+3721</span>{' '}
                      <span className="font-semibold text-[#FF5A63]">@istamina</span>
                    </span>
                  </p>
                </div>
                {isOwnerUnlocked && (
                  <div className="rounded-xl bg-[#1A1407]/90 border border-[#FACC15]/45 px-3 py-2 flex items-center justify-between gap-2.5 flex-wrap shadow-[0_6px_18px_rgba(0,0,0,0.35)]">
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#FDE047] shrink-0">
                        <Crown className="w-3.5 h-3.5 shrink-0" />
                        <span>Khusus Owner</span>
                      </span>
                      <span className="text-[#FACC15]/40" aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1.5 text-xs text-[#E2E8F0]">
                        <KeyRound className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
                        <span>PIN Admin:</span>
                        {loadingActiveOwnerPin ? (
                          <span className="text-[#9AA6BF] text-xs">Memuat...</span>
                        ) : activeOwnerPin ? (
                          <span className="font-mono font-bold tracking-[0.18em] text-[15px] text-[#FEF08A] tabular-nums">
                            {activeOwnerPin}
                          </span>
                        ) : (
                          <span className="text-xs text-[#FDBA74]">Belum tersimpan (room lama)</span>
                        )}
                      </span>
                    </div>

                    {activeOwnerPin ? (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyTextToClipboard(activeOwnerPin);
                          if (ok) {
                            setCopiedOwnerRoomPin(true);
                            showToast(`PIN ${activeOwnerPin} disalin!`);
                            window.setTimeout(() => setCopiedOwnerRoomPin(false), 2000);
                          }
                        }}
                        className="h-8 px-2.5 rounded-lg bg-[#FACC15]/15 hover:bg-[#FACC15]/25 border border-[#FACC15]/45 text-[#FEF08A] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform shrink-0"
                      >
                        {copiedOwnerRoomPin ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                            <span>Disalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Salin</span>
                          </>
                        )}
                      </button>
                    ) : !loadingActiveOwnerPin && activeRoomId ? (
                      <button
                        type="button"
                        disabled={ownerBusy}
                        onClick={() => {
                          const nextPin = generateNumericRoomCode(6);
                          void handleOwnerSetRoomPin(activeRoomId, effectiveRoomCode, room.title, nextPin);
                        }}
                        className="h-8 px-2.5 rounded-lg btn-3d-blue text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${ownerBusy ? 'animate-spin' : ''}`} />
                        <span>Buat PIN Baru</span>
                      </button>
                    ) : null}
                  </div>
                )}
                <h1 className="font-bold text-[20px] text-[#E8EAF0] break-words leading-[1.3]">
                  <EmojiText text={room.title} size={20} />
                </h1>
                <div className="flex items-center gap-2 flex-wrap text-[12px] font-normal text-[#9AA0B0]">
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextToClipboard(effectiveRoomCode);
                      if (ok) {
                        setCopiedRoomCode(true);
                        showToast(`Kode ${effectiveRoomCode} disalin!`);
                        window.setTimeout(() => setCopiedRoomCode(false), 2000);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg input-3d border-[#60A5FA]/35 text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer active:scale-95 transition-transform"
                    aria-label="Salin kode room"
                  >
                    <span className="font-mono tabular-nums font-normal text-[15px] leading-none">
                      {effectiveRoomCode}
                    </span>
                    {copiedRoomCode ? (
                      <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                    ) : (
                      <Copy className="w-3 h-3 opacity-85" />
                    )}
                  </button>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-[#E8EAF0]">
                    {participants.length}/{effectiveMaxParticipants} peserta
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-[#FACC15]">
                    {effectiveTotalWinners} pemenang
                  </span>
                </div>
                {room.prize?.trim() && (
                  <p className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#FDE047] leading-[1.4]">
                    <Gift className="w-4 h-4 shrink-0" />
                    <span>Hadiah: {room.prize.trim()}</span>
                  </p>
                )}
              </div>
            )}

            {!roomReady ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-7 h-[420px] rounded-3xl card-3d animate-pulse" />
                  <div className="lg:col-span-5 space-y-4">
                    <div className="h-28 rounded-2xl card-3d animate-pulse" />
                    <div className="h-64 rounded-2xl card-3d animate-pulse" />
                  </div>
                </div>
                {roomSlowLoad && (
                  <div className="max-w-md mx-auto card-3d rounded-2xl p-4 text-center space-y-3">
                    <p className="text-xs sm:text-sm text-[#CBD5E1]">
                      Koneksi agak lambat di browser aplikasi ini. Coba muat ulang atau buka link lewat Chrome / Safari.
                    </p>
                    <button
                      type="button"
                      onClick={() => setRoomRetryKey((k) => k + 1)}
                      className="h-10 px-4 rounded-xl btn-3d-blue text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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
                    mobileTab === 'wheel' ? 'flex animate-tab-in' : 'hidden lg:flex'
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

                  <div className="relative w-full card-3d-hero rounded-3xl px-2.5 py-5 sm:p-7 flex flex-col items-center gap-5 overflow-hidden">
                    <WebCorner position="top-left" size={110} tint="red" />
                    <WebCorner position="top-right" size={110} tint="blue" />
                    <WebCorner position="bottom-left" size={82} tint="silver" />
                    <WebCorner position="bottom-right" size={82} tint="silver" />
                    {/* Photorealistic Upright Spider-Man — Left (head on top, gripping web line straight up) */}
                    <img
                      src={spiderHeroUprightImg}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      loading="eager"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="pointer-events-none select-none absolute -left-4 sm:left-0 md:left-2 top-0 z-[6] w-[104px] sm:w-[144px] md:w-[168px] h-auto object-contain mix-blend-lighten opacity-95"
                    />
                    {/* Photorealistic Upright Spider-Man — Right (mirrored, head on top, facing the wheel) */}
                    <img
                      src={spiderHeroUprightImg}
                      alt=""
                      aria-hidden="true"
                      draggable={false}
                      loading="eager"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="pointer-events-none select-none absolute -right-4 sm:right-0 md:right-2 top-0 z-[6] w-[98px] sm:w-[136px] md:w-[158px] h-auto object-contain mix-blend-lighten -scale-x-100 opacity-95"
                    />
                    <div className="relative z-10 w-full flex flex-col items-center gap-5">
                    <SpinWheel
                      participants={participants}
                      rotationDeg={wheelRotation}
                      targetRotationDeg={targetRotation}
                      spinTriggerKey={spinTriggerKey}
                      muted={muted}
                      onSpinComplete={handleSpinComplete}
                    />

                    <div className="w-full max-w-sm px-2 space-y-2.5 text-center">
                      <button
                        type="button"
                        disabled={!isAdminUnlocked || isSpinning || participants.length === 0 || allWinnersDrawn}
                        onClick={() => void triggerSpin()}
                        className="w-full h-14 rounded-2xl btn-3d-red text-white font-bold text-[16px] tracking-wide flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        {!isAdminUnlocked && !isSpinning && !allWinnersDrawn ? (
                          <>
                            <Lock className="w-4 h-4 shrink-0" />
                            <span>KHUSUS PEMBUAT ROOM</span>
                          </>
                        ) : (
                          <>
                            <Disc3 className={`w-5 h-5 shrink-0 ${isSpinning ? 'animate-spin' : ''}`} />
                            <span>
                              {isSpinning
                                ? 'BERPUTAR...'
                                : allWinnersDrawn
                                  ? 'SELESAI'
                                  : 'SPIN!'}
                            </span>
                          </>
                        )}
                      </button>

                      {!isAdminUnlocked && !isSpinning ? (
                        <div className="space-y-1">
                          <p className="text-[12px] font-normal text-[#9AA0B0]">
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
                            className="text-[12px] font-normal text-[#60A5FA] hover:text-[#93C5FD] underline underline-offset-2 cursor-pointer"
                          >
                            Pembuat room? Buka akses Admin
                          </button>
                        </div>
                      ) : participants.length === 0 ? (
                        <p className="text-[12px] font-normal text-[#9AA0B0]">
                          Tambahkan minimal 1 peserta di Daftar untuk memutar roda.
                        </p>
                      ) : allWinnersDrawn && !isSpinning ? (
                        <div className="space-y-0.5">
                          <p className="text-[13px] font-normal text-[#F87171]">
                            {effectiveTotalWinners > 1
                              ? `Semua ${effectiveTotalWinners} pemenang sudah terpilih.`
                              : 'Pemenang sudah terpilih.'}
                          </p>
                          <p className="text-[12px] font-normal text-[#9AA0B0]">
                            Reset putaran di menu Admin jika ingin spin ulang.
                          </p>
                        </div>
                      ) : !isSpinning && effectiveTotalWinners > 1 && effectiveDrawnCount > 0 ? (
                        <div className="space-y-0.5">
                          <p className="text-[13px] font-normal text-[#60A5FA]">
                            {remainingSpins}x spin lagi ya!
                          </p>
                          {room?.spinTargetName && (
                            <p className="text-[12px] font-normal text-[#9AA0B0]">
                              Terakhir:{' '}
                              <span className="font-bold text-[#E8EAF0]">
                                <EmojiText text={room.spinTargetName} size={13} />
                              </span>
                            </p>
                          )}
                        </div>
                      ) : room?.spinTargetName && !isSpinning ? (
                        <p className="text-[13px] font-normal text-[#9AA0B0]">
                          Pemenang terakhir:{' '}
                          <span className="font-bold text-[#E8EAF0]">
                            <EmojiText text={room.spinTargetName} size={14} />
                          </span>
                        </p>
                      ) : (
                        <p className="text-[12px] font-normal text-[#9AA0B0]">
                          Target {effectiveTotalWinners} pemenang · {participants.length} nama siap diundi.
                        </p>
                      )}
                    </div>
                    </div>
                  </div>

                  {winnersSorted.length > 0 && (
                    <div className="relative w-full card-3d-hero rounded-3xl overflow-hidden animate-stage-in">
                      <WebCorner position="top-right" size={96} tint="silver" />
                      <div className="relative z-10 flex items-center justify-between gap-3 px-5 py-3 border-b web-divider">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-7 h-7 rounded-lg icon-box-3d-gold flex items-center justify-center shrink-0">
                            <Trophy3D size={19} variant="gold" />
                          </span>
                          <h2 className="text-[16px] font-normal text-[#EEF2F7] leading-[1.5] truncate">
                            Pemenang
                          </h2>
                        </div>
                        <span className="font-mono tabular-nums text-[12px] font-normal text-[#9AA0B0] shrink-0">
                          {winnersSorted.length}/{effectiveTotalWinners} slot
                        </span>
                      </div>

                      <ol className="p-3 space-y-2 max-h-[420px] overflow-y-auto custom-scroll">
                        {Array.from({ length: winnerSlotsCount }, (_, idx) => {
                          const rank = idx + 1;
                          const winnerEntry = winnersSorted[idx];
                          const isTopGold = winnerEntry && rank === 1;
                          const isSilver = winnerEntry && rank === 2;
                          const isBronze = winnerEntry && rank === 3;
                          const cardClass = isTopGold
                            ? 'bg-gradient-to-r from-[#FACC15]/18 via-[#D97706]/10 to-[#141828] border-[#FDE047]/55'
                            : isSilver
                              ? 'bg-gradient-to-r from-[#CBD5E1]/15 via-[#64748B]/10 to-[#141828] border-[#E2E8F0]/40'
                              : isBronze
                                ? 'bg-gradient-to-r from-[#FB923C]/15 via-[#B45309]/10 to-[#141828] border-[#FDBA74]/38'
                                : winnerEntry
                                  ? 'bg-[#12182A] border-white/12'
                                  : 'bg-white/[0.02] border-dashed border-white/12 opacity-60';
                          const rankColor =
                            rank === 1
                              ? 'text-[#FEF08A]'
                              : rank === 2
                                ? 'text-[#E2E8F0]'
                                : rank === 3
                                  ? 'text-[#FDBA74]'
                                  : 'text-[#60A5FA]';

                          return (
                            <li
                              key={winnerEntry ? winnerEntry.id : `slot-${rank}`}
                              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border ${cardClass}`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="w-9 h-9 rounded-xl pill-3d flex items-center justify-center shrink-0">
                                  {rank === 1 ? (
                                    <Trophy3D size={24} variant="gold" />
                                  ) : rank === 2 ? (
                                    <Trophy3D size={22} variant="silver" />
                                  ) : rank === 3 ? (
                                    <Trophy3D size={20} variant="bronze" />
                                  ) : (
                                    <span className="font-mono font-normal text-[12px] text-[#60A5FA]">
                                      #{rank}
                                    </span>
                                  )}
                                </span>
                                <div className="min-w-0">
                                  <p className={`text-[12px] font-normal leading-tight ${rankColor}`}>
                                    Juara {rank}
                                  </p>
                                  {winnerEntry ? (
                                    <p className="text-[14px] font-bold text-[#E8EAF0] truncate leading-[1.5]">
                                      <EmojiText text={winnerEntry.name} size={15} />
                                    </p>
                                  ) : (
                                    <p className="text-[12px] font-normal text-[#9AA0B0]">
                                      Menunggu hasil spin...
                                    </p>
                                  )}
                                </div>
                              </div>

                              <span
                                className={`font-mono tabular-nums text-[12px] font-normal shrink-0 ${
                                  winnerEntry ? rankColor : 'text-[#9AA0B0]'
                                }`}
                              >
                                #{rank}
                              </span>
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  )}
                </section>

                {/* TIMER + JOIN + LIST COLUMN */}
                <section
                  className={`lg:col-span-5 space-y-4 ${
                    mobileTab === 'list' ? 'block animate-tab-in' : 'hidden lg:block'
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

                {/* MOBILE ADMIN TAB */}
                <section
                  className={`lg:hidden ${mobileTab === 'admin' ? 'block animate-tab-in' : 'hidden'}`}
                  aria-label="Panel admin"
                >
                  {room && (
                    <AdminPanel
                      isUnlocked={isAdminUnlocked}
                      isRoomCreator={isRoomCreator}
                      roomTitle={room.title}
                      prize={room.prize || ''}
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
              </div>
            )}
          </div>
        )}
      </main>

      {/* Solid Floating Mobile Bottom Dock (Daftar blue, Roda Spin red, Admin gold) */}
      {activeRoomId && room && !roomNotFound && (
        <nav
          aria-label="Navigasi utama"
          className="lg:hidden fixed bottom-2.5 left-3 right-3 z-30 max-w-md mx-auto rounded-2xl nav-3d-dock px-1.5 py-1.5"
        >
          <div className="grid grid-cols-3 gap-1 h-12">
            <button
              type="button"
              onClick={() => setMobileTab('list')}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer ${
                mobileTab === 'list'
                  ? 'text-[#60A5FA] bg-[#2563EB]/25 border border-[#60A5FA]/45'
                  : 'text-[#9AA0B0] border border-transparent hover:bg-white/6'
              }`}
            >
              <Users className="w-4 h-4" />
              <span className="text-[12px] font-normal whitespace-nowrap leading-none">
                Daftar
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileTab('wheel')}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer ${
                mobileTab === 'wheel'
                  ? 'text-[#FFFFFF] bg-[#E62429]/30 border border-[#FF434D]/65'
                  : 'text-[#9AA5BC] border border-transparent hover:bg-white/6'
              }`}
            >
              <Disc3 className={`w-4 h-4 ${isSpinning ? 'animate-spin' : ''}`} />
              <span className="text-[12px] font-normal whitespace-nowrap leading-none">Spin</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileTab('admin')}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer ${
                mobileTab === 'admin'
                  ? 'text-[#F8FAFC] bg-white/16 border border-[#E2E8F0]/55'
                  : 'text-[#9AA5BC] border border-transparent hover:bg-white/6'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span className="text-[12px] font-normal whitespace-nowrap leading-none">Admin</span>
            </button>
          </div>
        </nav>
      )}

      {/* Desktop Admin Modal */}
      {adminModalOpen && activeRoomId && room && (
        <div
          className="hidden lg:flex fixed inset-0 z-40 items-center justify-center p-6 modal-glass-backdrop"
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
              isRoomCreator={isRoomCreator}
              roomTitle={room.title}
              prize={room.prize || ''}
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
          durationSeconds={shareModalData.durationSeconds}
          prize={shareModalData.prize}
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
          rooms={ownerRooms.length > 0 ? ownerRooms : lobbyRooms}
          roomPins={ownerRoomPins}
          loadingRoomPins={loadingOwnerPins}
          roomCount={ownerRooms.length || lobbyRooms.length}
          nextRoomNumber={nextRoomNumber}
          busy={ownerBusy}
          onOwnerUnlock={() => setOwnerUnlockedState(true)}
          onOwnerLock={() => setOwnerUnlockedState(false)}
          onSetupPin={handleSetupOwnerPin}
          onChangePin={handleChangeOwnerPin}
          onRefreshRoomPins={loadOwnerRoomPins}
          onSetRoomPin={handleOwnerSetRoomPin}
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
          prize={room?.prize || ''}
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
          className="fixed bottom-18 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#0C142B] border border-[#E62429]/55 text-sm font-medium text-[#EEF2F7] shadow-[0_12px_32px_rgba(0,0,0,0.65)] whitespace-nowrap"
        >
          <EmojiText text={toast} size={16} />
        </div>
      )}
    </div>
  );
}

// Ubah ke true jika ingin menutup web sementara
const MAINTENANCE_MODE = false;

function MaintenanceScreen() {
  return (
    <div className="min-h-dvh flex items-center justify-center px-5 py-10">
      <div className="relative overflow-hidden w-full max-w-md card-3d-hero rounded-3xl p-6 sm:p-8 text-center space-y-5 animate-stage-in">
        <WebCorner position="top-left" size={102} tint="red" />
        <WebCorner position="top-right" size={102} tint="blue" />
        <div className="relative z-10 flex justify-center">
          <MiniWheelEmblem size={88} />
        </div>

        <div className="space-y-2">
          <h1 className="show-logo-title text-[32px] sm:text-[38px] tracking-tight">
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
        </div>

        <div className="rounded-2xl bg-[#0B1020] border border-white/10 px-5 py-4 flex flex-col items-center gap-3">
          <span className="w-10 h-10 rounded-xl icon-box-3d-red flex items-center justify-center text-white">
            <Wrench className="w-5 h-5" />
          </span>
          <p className="text-[16px] font-bold text-[#E8EAF0] leading-[1.5]">
            web ditutup, lagi di perbaiki sama faiz
          </p>
          <p className="text-[13px] font-normal text-[#9AA0B0] leading-[1.5]">
            Semua data room tetap aman. Silakan cek lagi beberapa saat lagi.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      {MAINTENANCE_MODE ? <MaintenanceScreen /> : <SpinListApp />}
    </ErrorBoundary>
  );
}
