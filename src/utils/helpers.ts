import { ID_REGEX, MAX_ID_LENGTH, MAX_NAME_LENGTH, MAX_PRIZE_LENGTH, ROOM_CODE_PREFIX, ROOM_CODE_REGEX } from '../types';

export function sanitizeDisplayName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH);
}

export function sanitizePrize(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, MAX_PRIZE_LENGTH);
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

function getRandomUint32(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0];
  }
  return Math.floor(Math.random() * 0x100000000);
}

export function generateNumericRoomCode(length = 4): string {
  const min = Math.pow(10, length - 1);
  const max = Math.pow(10, length) - min;
  return String(min + (getRandomUint32() % max));
}

export function isFourDigitCode(raw: string): boolean {
  return /^\d{4}$/.test(raw.trim());
}

export function formatSequentialRoomCode(num: number): string {
  const safeNum = Math.max(1, Math.floor(num));
  return `${ROOM_CODE_PREFIX}${String(safeNum).padStart(2, '0')}`;
}

const IGNORED_SOCIAL_QUERY_PARAMS = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'ttclid',
  'twclid',
  'yclid',
  'igshid',
  'igsh',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'ref',
  'ref_src',
  'ref_url',
  'si',
  'feature',
  'share',
  'app',
  'open',
  'src',
  'source',
  'mibextid',
  'sfnsn',
  'wa_id',
  'context',
  'sender_device',
  'sender_web_id',
  'is_from_webapp',
  'dl_branch',
  '_branch_match_id',
  'zarsrc',
  'gi',
  's',
  't',
  'e',
  'v',
  'r',
  'lang',
  'hl',
  'locale',
]);

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function stripChatPunctuation(value: string): string {
  return value.trim().replace(/^[<("'`[\s]+|[>),.;:!?"'`\]\s]+$/g, '');
}

function cleanSlugCandidate(raw: string): string {
  const decoded = stripChatPunctuation(safeDecodeURIComponent(raw));
  if (!decoded) return '';
  if (decoded.toLowerCase() === 'index.html' || decoded.includes('.')) return '';
  const cleaned = decoded.toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (!ROOM_CODE_REGEX.test(cleaned)) return '';
  return cleaned;
}

function extractSlugFromPathname(pathname: string): string {
  const parts = pathname
    .split('/')
    .map((p) => stripChatPunctuation(safeDecodeURIComponent(p)))
    .filter(Boolean);
  if (parts.length === 0) return '';

  // Support /spinlistlucky01, /room/spinlistlucky01, /r/spinlistlucky01
  if (parts.length >= 2 && (parts[0].toLowerCase() === 'room' || parts[0].toLowerCase() === 'r')) {
    return cleanSlugCandidate(parts[1]);
  }
  return cleanSlugCandidate(parts[0]);
}

function extractSlugFromHash(hash: string): string {
  const trimmed = hash.replace(/^#\/?/, '').trim();
  if (!trimmed) return '';
  const firstSegment = trimmed.split('?')[0];
  return extractSlugFromPathname(firstSegment);
}

/**
 * Extracts a room slug from any full URL (including links modified by
 * WhatsApp, Instagram, TikTok, Facebook, Telegram, X, LINE, etc.).
 */
export function extractRoomIdFromUrl(rawUrl: string): string | null {
  const cleanedInput = stripChatPunctuation(rawUrl);
  if (!cleanedInput) return null;

  try {
    const parsed = new URL(
      cleanedInput.includes('://')
        ? cleanedInput
        : `https://example.com/${cleanedInput.startsWith('/') || cleanedInput.startsWith('?') || cleanedInput.startsWith('#') ? cleanedInput.replace(/^\/+/, '') : cleanedInput}`
    );

    // 1. Explicit room/kode query params always win
    const explicitParam = parsed.searchParams.get('room') || parsed.searchParams.get('kode');
    if (explicitParam) {
      const explicitSlug = cleanSlugCandidate(explicitParam);
      if (explicitSlug) return explicitSlug;
    }

    // 2. Direct path segment (e.g. /spinlistlucky01 or /spinlistlucky01?fbclid=...)
    const pathSlug = extractSlugFromPathname(parsed.pathname);
    if (pathSlug) return pathSlug;

    // 3. Hash fallback (e.g. #/spinlistlucky01)
    if (parsed.hash) {
      const hashSlug = extractSlugFromHash(parsed.hash);
      if (hashSlug) return hashSlug;
    }

    // 4. Legacy bare query param (e.g. /?spinlistlucky01), ignoring social tracking params
    for (const [key, value] of parsed.searchParams.entries()) {
      const lowerKey = key.toLowerCase();
      if (
        value === '' &&
        !lowerKey.startsWith('utm_') &&
        !lowerKey.startsWith('fb_') &&
        !lowerKey.startsWith('ig_') &&
        !IGNORED_SOCIAL_QUERY_PARAMS.has(lowerKey)
      ) {
        const bareSlug = cleanSlugCandidate(key);
        if (bareSlug) return bareSlug;
      }
    }
  } catch {
    // Fallback below
  }

  return null;
}

export function normalizeRoomId(raw: string): string {
  const trimmed = stripChatPunctuation(raw);
  if (!trimmed) return '';

  if (trimmed.includes('?') || trimmed.includes('://') || trimmed.includes('/') || trimmed.includes('#')) {
    return extractRoomIdFromUrl(trimmed) ?? '';
  }

  return cleanSlugCandidate(trimmed);
}

export function getRoomShareUrl(roomId: string): string {
  const slug = roomId.trim().toLowerCase();
  if (typeof window === 'undefined') return `/${slug}`;
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  return `${url.origin}/${slug}`;
}

const DEFAULT_PUBLIC_WEB_URL = 'https://spinlistlucky.vercel.app';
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

function sanitizePublicBaseUrl(raw: string): string {
  const cleaned = raw.trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  const withScheme = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

export function savePublicWebUrl(raw: string): string {
  const cleaned = raw.trim().replace(/\/+$/, '');
  const normalized = sanitizePublicBaseUrl(cleaned);
  try {
    if (normalized) {
      localStorage.setItem(CUSTOM_WEB_URL_KEY, normalized);
    } else if (!cleaned) {
      localStorage.removeItem(CUSTOM_WEB_URL_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return normalized || getSavedPublicWebUrl();
}

export function buildDirectRoomUrl(webUrl: string, roomId: string): string {
  const base = sanitizePublicBaseUrl(webUrl) || DEFAULT_PUBLIC_WEB_URL;
  const slug = roomId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return slug ? `${base}/${slug}` : base;
}

export function formatDurationLabel(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h} jam`);
  if (m > 0) parts.push(`${m} menit`);
  if (s > 0 || parts.length === 0) parts.push(`${s} detik`);
  return parts.join(' ');
}

export function buildShareMessage(params: {
  roomTitle: string;
  roomId: string;
  maxParticipants: number;
  durationSeconds?: number;
  prize?: string;
  webUrl: string;
}): string {
  const directUrl = buildDirectRoomUrl(params.webUrl, params.roomId);
  const cleanPrize = params.prize ? sanitizePrize(params.prize) : '';
  const lines = [
    'Ayo ikut SPIN LIST LUCKY!',
    `Room: ${params.roomTitle} (Maks. ${params.maxParticipants} peserta)`,
  ];
  if (typeof params.durationSeconds === 'number' && params.durationSeconds > 0) {
    lines.push(`Waktu daftar list: ${formatDurationLabel(params.durationSeconds)}`);
  }
  if (cleanPrize) {
    lines.push(`Hadiah: ${cleanPrize}`);
  }
  lines.push(
    '',
    'Klik link ini untuk langsung masuk:',
    directUrl,
    '',
    'Cara masuk:',
    '1. Klik link di atas (langsung masuk room, tanpa kode)',
    '2. Ketik nama kamu lalu klik "Masuk List"',
    '(1 perangkat hanya bisa daftar 1 nama)'
  );
  return lines.join('\n');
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
  let value = 0;
  do {
    value = getRandomUint32();
  } while (value >= max);
  return value % length;
}

let audioCtx: AudioContext | null = null;
let lastTickSoundMs = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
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
  } catch {
    return null;
  }
}

export function playTickSound(muted: boolean): void {
  if (muted) return;
  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (nowMs - lastTickSoundMs < 45) return;
  lastTickSoundMs = nowMs;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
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
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // ignore disconnect errors
      }
    };
    osc.start(now);
    osc.stop(now + 0.045);
  } catch {
    // ignore WebView audio restrictions
  }
}

export function playWinSound(muted: boolean): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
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
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // ignore disconnect errors
        }
      };
      osc.start(start);
      osc.stop(start + 0.45);
    });
  } catch {
    // ignore WebView audio restrictions
  }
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
