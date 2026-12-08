import { apiRequest } from './auth.api';

export interface ChessProfileResponse {
  rating?: number;
  wins?: number;
  losses?: number;
  draws?: number;
  gamesPlayed?: number;
  puzzleRating?: number;
  habitStatus?: {
    playedLocalDates?: string[];
  };
}

export interface ChessPuzzleItem {
  _id?: string;
  id?: string;
  puzzleId?: string;
  fen?: string;
  rating?: number;
  themes?: string[];
  moves?: string[];
  solution?: string[];
  prompt?: string;
}

export function fetchChessProfile() {
  return apiRequest<ChessProfileResponse>('/chess/profile');
}

export function fetchChessGames() {
  return apiRequest<{ games?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>>(
    '/chess/games'
  );
}

export function fetchChessLeaks() {
  return apiRequest<{ leaks?: Array<Record<string, unknown>> } | Record<string, unknown>>(
    '/chess/leaks'
  );
}

export function fetchNextChessPuzzle() {
  return apiRequest<{ puzzle?: ChessPuzzleItem } & ChessPuzzleItem>('/chess/puzzles/next');
}

export function submitChessPuzzleAttempt(
  puzzleId: string,
  payload: { solved: boolean; timeSpentMs?: number; attemptId?: string }
) {
  return apiRequest(`/chess/puzzles/${encodeURIComponent(puzzleId)}/attempt`, {
    method: 'POST',
    body: payload,
  });
}
