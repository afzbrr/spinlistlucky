import { memo, useMemo, useState } from 'react';

const APPLE_EMOJI_CDN_BASE = 'https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64';

/**
 * Converts a Unicode emoji sequence to emoji-datasource-apple unified hex codepoints.
 * Returns primary candidate and an alternate (with/without fe0f) for resilient loading.
 */
function toUnifiedCandidates(emoji: string): [string, string | null] {
  const codepoints: string[] = [];
  for (const ch of Array.from(emoji)) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined) {
      codepoints.push(cp.toString(16));
    }
  }
  const full = codepoints.join('-');
  const withoutFe0f = codepoints.filter((cp) => cp !== 'fe0f').join('-');
  if (full !== withoutFe0f && withoutFe0f.length > 0) {
    return [full, withoutFe0f];
  }
  // Some single BMP emojis in emoji-datasource-apple require trailing -fe0f
  if (codepoints.length === 1 && !codepoints[0].startsWith('1f')) {
    return [full, `${full}-fe0f`];
  }
  return [full, null];
}

interface AppleEmojiProps {
  emoji: string;
  size?: number;
  className?: string;
}

/**
 * Renders any Unicode emoji using Apple/iPhone emoji artwork (same style as Telegram).
 * Automatically falls back between variation-selector variants and native text if offline.
 */
export const AppleEmoji = memo(function AppleEmoji({
  emoji,
  size = 20,
  className = '',
}: AppleEmojiProps) {
  const [primary, alternate] = useMemo(() => toUnifiedCandidates(emoji), [emoji]);
  const [stage, setStage] = useState<'primary' | 'alt' | 'fallback'>('primary');

  if (stage === 'fallback' || !primary) {
    return (
      <span
        className={`inline-block leading-none align-middle ${className}`}
        style={{ fontSize: `${Math.max(12, size - 1)}px` }}
        role="img"
        aria-label={emoji}
      >
        {emoji}
      </span>
    );
  }

  const code = stage === 'primary' ? primary : alternate ?? primary;

  return (
    <img
      src={`${APPLE_EMOJI_CDN_BASE}/${code}.png`}
      alt={emoji}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => {
        if (stage === 'primary' && alternate) {
          setStage('alt');
        } else {
          setStage('fallback');
        }
      }}
      className={`inline-block align-[-0.2em] select-none shrink-0 pointer-events-none ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
    />
  );
});

// Matches single emojis, variation selectors, skin tones, keycaps, flags, and ZWJ sequences
const EMOJI_TOKEN_REGEX =
  /((?:\p{Regional_Indicator}{2})|(?:[#*0-9]\uFE0F?\u20E3)|(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*))/gu;

interface EmojiTextProps {
  text: string;
  size?: number;
  className?: string;
}

/**
 * Splits any string and renders embedded Unicode emojis as crisp iPhone/Apple emojis.
 */
export const EmojiText = memo(function EmojiText({
  text,
  size = 18,
  className = '',
}: EmojiTextProps) {
  const parts = useMemo(() => {
    if (!text) return [];
    const result: Array<{ kind: 'text' | 'emoji'; value: string }> = [];
    let lastIndex = 0;
    EMOJI_TOKEN_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = EMOJI_TOKEN_REGEX.exec(text)) !== null) {
      if (match.index > lastIndex) {
        result.push({ kind: 'text', value: text.slice(lastIndex, match.index) });
      }
      result.push({ kind: 'emoji', value: match[0] });
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < text.length) {
      result.push({ kind: 'text', value: text.slice(lastIndex) });
    }
    return result;
  }, [text]);

  if (parts.length === 0) return null;

  // Fast path: plain text with no emojis
  if (parts.length === 1 && parts[0].kind === 'text') {
    return <span className={className}>{parts[0].value}</span>;
  }

  return (
    <span className={className}>
      {parts.map((part, idx) =>
        part.kind === 'emoji' ? (
          <AppleEmoji
            key={`${idx}-${part.value}`}
            emoji={part.value}
            size={size}
            className="mx-[1px]"
          />
        ) : (
          <span key={idx}>{part.value}</span>
        )
      )}
    </span>
  );
});

export const PICKER_EMOJI_GROUPS: Array<{ label: string; emojis: string[] }> = [
  {
    label: 'Populer',
    emojis: [
      '😂', '🤣', '😍', '🥰', '😘', '😭', '🥺', '😅',
      '😊', '😎', '🤩', '🥳', '😮', '😱', '🤔', '😏',
      '❤️', '🔥', '👍', '👎', '👏', '🙏', '🙌', '💯',
    ],
  },
  {
    label: 'Reaksi & Spin',
    emojis: [
      '🎉', '🎊', '🏆', '🥇', '🎯', '🍀', '⭐', '✨',
      '💥', '⚡', '👑', '💎', '💸', '🎁', '🎈', '🫶',
      '🤝', '✌️', '👌', '🤞', '🫡', '💪', '👀', '💬',
    ],
  },
  {
    label: 'Ekspresi Lain',
    emojis: [
      '😁', '😆', '😇', '🙃', '😉', '😌', '😋', '😜',
      '🤪', '🤨', '😒', '😔', '😤', '😡', '🤬', '🤯',
      '😳', '🥵', '🥶', '😴', '🤤', '🫠', '💀', '🤡',
    ],
  },
];
