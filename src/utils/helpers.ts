import { ID_REGEX, MAX_ID_LENGTH, MAX_NAME_LENGTH, ROOM_CODE_PREFIX, ROOM_CODE_REGEX } from '../types';

export function sanitizeDisplayName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH);
}

/**
 * Produces a deterministic, Firestore-safe document ID from a display name.
 * Ensures duplicate names (case/spacing insensitive) map to the exact same key.
 */
export function normalizeParticipantId(raw: string): string {
  const cleaned = sanitizeDisplayName(raw)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, '')
    .trim()
    .replace(/[\s]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_ID_LENGTH);

  if (!cleaned || !ID_REGEX.test(cleaned)) {
    return '';
  }
  return cleaned;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return code;
}

export function generateNumericRoomCode(length = 4): string {
  const min = Math.pow(10, length - 1);
  const max = Math.pow(10, length) - min;
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(min + (arr[0] % max));
}

export function isFourDigitCode(raw: string): boolean {
  return /^\d{4}$/.test(raw.trim());
}

export function formatSequentialRoomCode(num: number): string {
  const safeNum = Math.max(1, Math.floor(num));
  return `${ROOM_CODE_PREFIX}${String(safeNum).padStart(2, '0')}`;
}

export function normalizeRoomId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Support pasting full URL like https://.../?spinlistlucky01 or ?room=spinlistlucky01
  let candidate = trimmed;
  if (candidate.includes('?') || candidate.includes('://')) {
    try {
      const parsed = new URL(
        candidate.includes('://')
          ? candidate
          : `https://example.com/${candidate.startsWith('?') ? '' : '?'}${candidate.replace(/^\?/, '')}`
      );
      const roomParam = parsed.searchParams.get('room') || parsed.searchParams.get('kode');
      if (roomParam) {
        candidate = roomParam;
      } else {
        const bareKey = Array.from(parsed.searchParams.keys())[0];
        if (bareKey) {
          candidate = bareKey;
        } else if (parsed.pathname && parsed.pathname !== '/') {
          candidate = parsed.pathname.replace(/^\/+|\/+$/g, '');
        }
      }
    } catch {
      // Fall through to plain text normalization
    }
  }

  const cleaned = candidate
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  if (!ROOM_CODE_REGEX.test(cleaned)) return '';
  return cleaned;
}

export function getRoomShareUrl(roomId: string): string {
  const slug = roomId.trim().toLowerCase();
  if (typeof window === 'undefined') return `?${slug}`;
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  return `${url.origin}${url.pathname}?${slug}`;
}

const DEFAULT_PUBLIC_WEB_URL = 'https://spin-list-lucky.vercel.app';
const CUSTOM_WEB_URL_KEY = 'spinlist_custom_web_url';

export function getSavedPublicWebUrl(): string {
  if (typeof window === 'undefined') return DEFAULT_PUBLIC_WEB_URL;
  try {
    const saved = localStorage.getItem(CUSTOM_WEB_URL_KEY)?.trim();
    if (saved && /^https?:\/\/.+/i.test(saved)) {
      return saved.replace(/\/+$/, '');
    }
  } catch {
    // ignore storage errors
  }
  const host = window.location.hostname;
  if (host && !host.includes('run.app') && host !== 'localhost' && host !== '127.0.0.1') {
    return window.location.origin;
  }
  return DEFAULT_PUBLIC_WEB_URL;
}

export function savePublicWebUrl(raw: string): string {
  const cleaned = raw.trim().replace(/\/+$/, '');
  const normalized = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  try {
    if (cleaned) {
      localStorage.setItem(CUSTOM_WEB_URL_KEY, normalized);
    } else {
      localStorage.removeItem(CUSTOM_WEB_URL_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return cleaned ? normalized : getSavedPublicWebUrl();
}

export function buildShareMessage(params: {
  roomTitle: string;
  roomCode: string;
  maxParticipants: number;
  webUrl: string;
}): string {
  const url = params.webUrl.trim().replace(/\/+$/, '') || DEFAULT_PUBLIC_WEB_URL;
  return [
    'Ayo ikut SPIN LIST LUCKY!',
    `Room: ${params.roomTitle}`,
    `Kode Room: ${params.roomCode} (Maks. ${params.maxParticipants} peserta)`,
    '',
    'Cara masuk:',
    `1. Buka web: ${url}`,
    '2. Pilih tombol "DAFTAR SPIN"',
    `3. Masukkan kode room: ${params.roomCode}`,
    '4. Ketik nama kamu lalu klik "Masuk List"',
  ].join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function formatTimeHHMMSS(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function formatCountdown(remainingMs: number): string {
  const clamped = Math.max(0, Math.ceil(remainingMs / 1000));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatDurationShort(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  if (m > 0 && s > 0) return `${m}m ${s}d`;
  if (m > 0) return `${m} menit`;
  return `${s} detik`;
}

export async function hashPin(pin: string): Promise<string> {
  const data = new TextEncoder().encode(`spinlist-pin-v1:${pin.trim()}`);
  const buffer = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(buffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function pickRandomIndex(length: number): number {
  if (length <= 1) return 0;
  const max = Math.floor(0xffffffff / length) * length;
  const arr = new Uint32Array(1);
  let value = 0;
  do {
    crypto.getRandomValues(arr);
    value = arr[0];
  } while (value >= max);
  return value % length;
}

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return null;
    audioCtx = new AudioContextCtor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playTickSound(muted: boolean): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(680, now);
  osc.frequency.exponentialRampToValueAtTime(220, now + 0.035);

  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.045);
}

export function playWinSound(muted: boolean): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const notes = [523.25, 659.25, 783.99, 1046.5];
  const base = ctx.currentTime;

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const start = base + idx * 0.09;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.12, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.45);
  });
}

export const WHEEL_SLICE_COLORS: string[] = [
  '#DC2626', // vivid red
  '#2563EB', // vivid blue
  '#E11D48', // crimson red
  '#1D4ED8', // deep cobalt blue
  '#EF4444', // bright red
  '#3B82F6', // electric blue
  '#B91C1C', // dark ruby red
  '#0284C7', // cerulean blue
];

export function getContrastText(hexColor: string): string {
  const hex = hexColor.replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0E0F12' : '#F8FAFC';
}
