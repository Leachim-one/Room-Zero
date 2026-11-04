/**
 * chessPromotion.js
 * Unified promotion helpers for Chess Lab (Play, Puzzles, Learn).
 *
 * Requirements:
 * - Legal promotion pieces: Queen, Rook, Bishop, Knight ONLY (Queen first).
 * - King must NEVER be offered or accepted.
 * - Works with drag-and-drop, click-to-move, and touch.
 * - Cancel via Esc or clicking outside restores pawn to original square.
 */

import { useEffect } from 'react';

export const LEGAL_PROMOTION_PIECES = ['q', 'r', 'b', 'n'];

/**
 * Checks whether a move from -> to is a legal pawn promotion in the current chess.js instance.
 */
export function isLegalPromotion(chessInstance, from, to) {
  if (!chessInstance || !from || !to) return false;
  try {
    const piece = chessInstance.get(from);
    if (!piece || piece.type !== 'p') return false;

    // White promotes on rank 8, Black on rank 1
    if (piece.color === 'w' && to[1] !== '8') return false;
    if (piece.color === 'b' && to[1] !== '1') return false;

    const moves = chessInstance.moves({ square: from, verbose: true });
    return moves.some((m) => m.to === to && Boolean(m.promotion));
  } catch {
    return false;
  }
}

/**
 * Normalizes promotion selection input (e.g. "wQ", "bN", "q", "n") into a valid single-letter code ('q'|'r'|'b'|'n').
 * Returns null if piece is invalid or king.
 */
export function extractPromotionPiece(option) {
  if (!option || typeof option !== 'string') return null;
  const trimmed = option.trim().toLowerCase();

  // If passed as "wq", "bn", etc.
  if (trimmed.length >= 2) {
    const char = trimmed[1];
    if (LEGAL_PROMOTION_PIECES.includes(char)) return char;
  }

  // If passed as "q", "r", "b", "n"
  if (trimmed.length === 1 && LEGAL_PROMOTION_PIECES.includes(trimmed)) {
    return trimmed;
  }

  return null;
}

/**
 * Hook for keyboard accessibility when promotion dialog is active:
 * - Esc: cancel promotion and restore pawn
 * - Q or 1: promote to Queen
 * - R or 2: promote to Rook
 * - B or 3: promote to Bishop
 * - N or 4: promote to Knight
 */
export function usePromotionKeyboard({ isOpen, onSelect, onCancel }) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCancel?.();
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'q' || key === '1') {
        e.preventDefault();
        onSelect?.('q');
      } else if (key === 'r' || key === '2') {
        e.preventDefault();
        onSelect?.('r');
      } else if (key === 'b' || key === '3') {
        e.preventDefault();
        onSelect?.('b');
      } else if (key === 'n' || key === '4') {
        e.preventDefault();
        onSelect?.('n');
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, onSelect, onCancel]);
}
