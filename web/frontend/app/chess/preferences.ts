'use client';

/**
 * Persistent Board, Piece, Sound & Gameplay Preferences
 *
 * Syncs across components within the same tab via a custom window event
 * (`sf-prefs-updated`) and across browser tabs via the `storage` event.
 * Keeps the Web Audio sound engine mute/volume state aligned automatically.
 */

import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_BOARD_THEME_ID, BOARD_THEME_MAP } from './boardThemes';
import { DEFAULT_PIECE_SET_ID, PIECE_SET_MAP } from './pieceSets';
import { setSoundMuted, setSoundVolume } from './sounds';

export type AnimationSpeed = 'instant' | 'fast' | 'normal' | 'smooth';

export interface BoardPreferences {
  boardThemeId: string;
  pieceSetId: string;
  showCoords: boolean;
  showLegalMoves: boolean;
  animationSpeed: AnimationSpeed;
  soundEnabled: boolean;
  soundVolume: number;
  autoQueen: boolean;
}

export const PREFS_STORAGE_KEY = 'sf_board_preferences_v1';
export const PREFS_UPDATED_EVENT = 'sf-prefs-updated';

export const ANIMATION_DURATION_MS: Record<AnimationSpeed, number> = {
  instant: 0,
  fast: 110,
  normal: 200,
  smooth: 320,
};

export const DEFAULT_BOARD_PREFERENCES: BoardPreferences = {
  boardThemeId: DEFAULT_BOARD_THEME_ID,
  pieceSetId: DEFAULT_PIECE_SET_ID,
  showCoords: true,
  showLegalMoves: true,
  animationSpeed: 'normal',
  soundEnabled: true,
  soundVolume: 0.72,
  autoQueen: false,
};

function isValidAnimationSpeed(value: unknown): value is AnimationSpeed {
  return value === 'instant' || value === 'fast' || value === 'normal' || value === 'smooth';
}

function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

function sanitizePreferences(raw: unknown): BoardPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_BOARD_PREFERENCES };
  }
  const obj = raw as Partial<Record<keyof BoardPreferences, unknown>>;

  const boardThemeId =
    typeof obj.boardThemeId === 'string' && BOARD_THEME_MAP.has(obj.boardThemeId)
      ? obj.boardThemeId
      : DEFAULT_BOARD_PREFERENCES.boardThemeId;

  const pieceSetId =
    typeof obj.pieceSetId === 'string' && PIECE_SET_MAP.has(obj.pieceSetId)
      ? obj.pieceSetId
      : DEFAULT_BOARD_PREFERENCES.pieceSetId;

  return {
    boardThemeId,
    pieceSetId,
    showCoords:
      typeof obj.showCoords === 'boolean' ? obj.showCoords : DEFAULT_BOARD_PREFERENCES.showCoords,
    showLegalMoves:
      typeof obj.showLegalMoves === 'boolean'
        ? obj.showLegalMoves
        : DEFAULT_BOARD_PREFERENCES.showLegalMoves,
    animationSpeed: isValidAnimationSpeed(obj.animationSpeed)
      ? obj.animationSpeed
      : DEFAULT_BOARD_PREFERENCES.animationSpeed,
    soundEnabled:
      typeof obj.soundEnabled === 'boolean'
        ? obj.soundEnabled
        : DEFAULT_BOARD_PREFERENCES.soundEnabled,
    soundVolume: clampVolume(obj.soundVolume, DEFAULT_BOARD_PREFERENCES.soundVolume),
    autoQueen:
      typeof obj.autoQueen === 'boolean' ? obj.autoQueen : DEFAULT_BOARD_PREFERENCES.autoQueen,
  };
}

export function loadBoardPreferences(): BoardPreferences {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_BOARD_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BOARD_PREFERENCES };
    return sanitizePreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_BOARD_PREFERENCES };
  }
}

export function saveBoardPreferences(next: BoardPreferences): BoardPreferences {
  const sanitized = sanitizePreferences(next);
  setSoundMuted(!sanitized.soundEnabled);
  setSoundVolume(sanitized.soundVolume);

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      /* ignore quota or privacy restrictions */
    }
    window.dispatchEvent(new CustomEvent<BoardPreferences>(PREFS_UPDATED_EVENT, { detail: sanitized }));
  }
  return sanitized;
}

export interface UseBoardPreferencesResult {
  prefs: BoardPreferences;
  hydrated: boolean;
  updatePrefs: (patch: Partial<BoardPreferences>) => void;
  setPref: <K extends keyof BoardPreferences>(key: K, value: BoardPreferences[K]) => void;
  resetPrefs: () => void;
}

export function useBoardPreferences(): UseBoardPreferencesResult {
  // Start with deterministic defaults to prevent SSR/client hydration mismatch
  const [prefs, setPrefs] = useState<BoardPreferences>(() => ({ ...DEFAULT_BOARD_PREFERENCES }));
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const loaded = loadBoardPreferences();
    setPrefs(loaded);
    setSoundMuted(!loaded.soundEnabled);
    setSoundVolume(loaded.soundVolume);
    setHydrated(true);

    const handleCustomUpdate = (event: Event): void => {
      const custom = event as CustomEvent<BoardPreferences>;
      const next = custom.detail ? sanitizePreferences(custom.detail) : loadBoardPreferences();
      setPrefs(next);
    };

    const handleStorage = (event: StorageEvent): void => {
      if (event.key === PREFS_STORAGE_KEY) {
        const next = loadBoardPreferences();
        setPrefs(next);
        setSoundMuted(!next.soundEnabled);
        setSoundVolume(next.soundVolume);
      }
    };

    window.addEventListener(PREFS_UPDATED_EVENT, handleCustomUpdate);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(PREFS_UPDATED_EVENT, handleCustomUpdate);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const updatePrefs = useCallback((patch: Partial<BoardPreferences>): void => {
    const current = loadBoardPreferences();
    const saved = saveBoardPreferences({ ...current, ...patch });
    setPrefs(saved);
  }, []);

  const setPref = useCallback(
    <K extends keyof BoardPreferences>(key: K, value: BoardPreferences[K]): void => {
      updatePrefs({ [key]: value } as Partial<BoardPreferences>);
    },
    [updatePrefs]
  );

  const resetPrefs = useCallback((): void => {
    const saved = saveBoardPreferences({ ...DEFAULT_BOARD_PREFERENCES });
    setPrefs(saved);
  }, []);

  return { prefs, hydrated, updatePrefs, setPref, resetPrefs };
}
