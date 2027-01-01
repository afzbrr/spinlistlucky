import type { Timestamp } from 'firebase/firestore';

export const DEFAULT_ROOM_ID = 'main';
export const MAX_TITLE_LENGTH = 60;
export const MAX_PRIZE_LENGTH = 60;
export const MAX_NAME_LENGTH = 40;
export const MAX_ID_LENGTH = 64;
export const MIN_MAX_PARTICIPANTS = 2;
export const MAX_MAX_PARTICIPANTS = 300;
export const DEFAULT_MAX_PARTICIPANTS = 50;
export const MIN_TOTAL_WINNERS = 1;
export const MAX_TOTAL_WINNERS = 100;
export const DEFAULT_TOTAL_WINNERS = 1;
export const MIN_DURATION_MINUTES = 1;
export const MAX_DURATION_MINUTES = 180;
export const MIN_DURATION_SECONDS = 10;
export const MAX_DURATION_SECONDS = 10800;
export const MAX_PARTICIPANTS_LIMIT = 300;
export const MAX_WINNERS_LIMIT = 100;
export const MAX_ROOMS_LIST_LIMIT = 30;
export const ROOM_CODE_PREFIX = 'spinlistlucky';
export const ID_REGEX = /^[a-z0-9_-]+$/;
export const ROOM_CODE_REGEX = /^[a-z0-9_-]{4,32}$/;
export const PIN_HASH_REGEX = /^[a-f0-9]{64}$/;
export const DEFAULT_ADMIN_PIN = '1234';

export type RoomStatus = 'idle' | 'running' | 'closed';

export interface RoomData {
  id?: string;
  title: string;
  prize?: string;
  roomCode?: string;
  maxParticipants?: number;
  participantCount?: number;
  totalWinners?: number;
  drawnCount?: number;
  status: RoomStatus;
  durationMinutes: number;
  durationSeconds?: number;
  endsAt: Timestamp | null;
  endsAtMs: number | null;
  pinHash: string;
  spinNonce: number;
  spinTargetId: string | null;
  spinTargetName: string | null;
  spinTargetIndex: number | null;
  spinAngle: number;
  updatedAt: Timestamp | null;
}

export interface RoomSecretData {
  id?: string;
  roomCode: string;
  roomTitle: string;
  adminPin: string;
  updatedAt: Timestamp | null;
}

export interface ParticipantData {
  id: string;
  name: string;
  normalizedName: string;
  joinedAt: Timestamp | null;
  joinedAtMs: number;
}

export interface WinnerLogData {
  id: string;
  name: string;
  participantId: string;
  round: number;
  wonAt: Timestamp | null;
}

export const MAX_CHAT_MESSAGE_LENGTH = 500;
export const MAX_CHAT_REPLY_PREVIEW_LENGTH = 120;
export const MAX_CHAT_MESSAGES_LIMIT = 25;

export const CHAT_REACTION_KEYS = [
  'heart',
  'fire',
  'laugh',
  'thumbsup',
  'clap',
  'party',
  'wow',
  'cry',
  'love',
  'pray',
  'cool',
  'hundred',
] as const;

export type ChatReactionKey = (typeof CHAT_REACTION_KEYS)[number];

export const CHAT_REACTION_EMOJI: Record<ChatReactionKey, string> = {
  heart: '❤️',
  fire: '🔥',
  laugh: '😂',
  thumbsup: '👍',
  clap: '👏',
  party: '🎉',
  wow: '😮',
  cry: '😭',
  love: '😍',
  pray: '🙏',
  cool: '😎',
  hundred: '💯',
};

export interface ChatMessageData {
  id: string;
  senderId: string;
  senderName: string;
  isHost: boolean;
  text: string;
  replyToId: string | null;
  replyToName: string | null;
  replyToText: string | null;
  reactions: Partial<Record<ChatReactionKey, string[]>>;
  createdAt: Timestamp | null;
  createdAtMs: number;
}

