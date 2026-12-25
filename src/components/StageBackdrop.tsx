import { memo } from 'react';

/**
 * Lightweight no-op backdrop placeholder.
 * The static midnight/red/blue stage gradient is applied directly on <body>
 * so there are zero fixed animated layers, zero particles, and zero blur cost.
 */
export const StageBackdrop = memo(function StageBackdrop() {
  return null;
});
