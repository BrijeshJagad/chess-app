'use client';

/**
 * useGameSocket — Strongly typed WebSocket client hook for Grandmaster Club
 *
 * Connects to the Express/ws `/ws` endpoint, persists player profile in
 * `localStorage`, auto-reconnects with exponential backoff, tracks server time
 * offset for smooth clock interpolation, and exposes typed helpers matching
 * every `ClientMessage` in `types/multiplayer.ts`.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type {
  BotProfile,
  Challenge,
  ClientMessage,
  ColorPreference,
  GameSnapshot,
  OpenSeek,
  PlayerColor,
  PlayerSummary,
  PresenceSnapshot,
  PromotionPiece,
  ProtocolErrorPayload,
  ServerMessage,
  TimeControl,
  TimeControlInput,
} from '@types-shared/multiplayer';
import { resolveWsUrl } from '../config';
import { playSound } from './sounds';
import type { PieceType } from './pieceSets';

const PROFILE_STORAGE_KEY = 'gmclub_player_profile_v1';

interface StoredProfile {
  playerId: string;
  displayName: string;
  rating: number;
}

function getWsUrl(): string {
  return resolveWsUrl();
}

function loadOrCreateProfile(): StoredProfile {
  if (typeof window === 'undefined') {
    return { playerId: '', displayName: 'Club Guest', rating: 1200 };
  }
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredProfile>;
      if (
        typeof parsed.playerId === 'string' &&
        parsed.playerId.length > 0 &&
        typeof parsed.displayName === 'string' &&
        parsed.displayName.length > 0
      ) {
        return {
          playerId: parsed.playerId,
          displayName: parsed.displayName.slice(0, 32),
          rating: typeof parsed.rating === 'number' && Number.isFinite(parsed.rating) ? Math.round(parsed.rating) : 1200,
        };
      }
    }
  } catch {
    /* ignore storage errors */
  }
  const num = Math.floor(100 + Math.random() * 900);
  const randId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `p_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`
      : `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const profile: StoredProfile = {
    playerId: randId,
    displayName: `Player ${num}`,
    rating: 1200,
  };
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    /* ignore storage errors */
  }
  return profile;
}

function persistProfile(profile: StoredProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    /* ignore storage errors */
  }
}

export interface CreatedRoomInfo {
  gameId: string;
  roomCode: string;
  sharePath: string;
}

export interface UseGameSocketResult {
  connected: boolean;
  connecting: boolean;
  serverTimeOffsetMs: number;
  player: PlayerSummary | null;
  presence: PresenceSnapshot;
  players: PlayerSummary[];
  openSeeks: OpenSeek[];
  activeGames: PresenceSnapshot['activeGames'];
  bots: BotProfile[];
  timeControls: TimeControl[];
  pendingChallenges: Challenge[];
  activeSeek: OpenSeek | null;
  activeGame: GameSnapshot | null;
  yourColor: PlayerColor | 'spectator' | null;
  createdRoom: CreatedRoomInfo | null;
  lastError: ProtocolErrorPayload | null;
  clearError: () => void;
  clearCreatedRoom: () => void;
  clearActiveGame: () => void;
  updateProfile: (displayName: string, handle?: string) => void;
  refreshLobby: () => void;
  joinQueue: (timeControl: TimeControlInput, colorPreference?: ColorPreference, rated?: boolean) => void;
  leaveQueue: () => void;
  createSeek: (timeControl: TimeControlInput, colorPreference?: ColorPreference, rated?: boolean) => void;
  acceptSeek: (seekId: string) => void;
  cancelSeek: (seekId: string) => void;
  createChallenge: (
    toPlayerId: string,
    timeControl: TimeControlInput,
    colorPreference?: ColorPreference,
    rated?: boolean
  ) => void;
  acceptChallenge: (challengeId: string) => void;
  declineChallenge: (challengeId: string) => void;
  cancelChallenge: (challengeId: string) => void;
  createPrivateRoom: (
    timeControl: TimeControlInput,
    colorPreference?: ColorPreference,
    rated?: boolean
  ) => void;
  joinRoomByCode: (roomCode: string) => void;
  createBotGame: (
    botId: string,
    timeControl: TimeControlInput,
    colorPreference?: ColorPreference
  ) => void;
  joinGame: (gameId: string, asSpectator?: boolean) => void;
  leaveGame: (gameId?: string) => void;
  makeMove: (from: string, to: string, promotion?: PromotionPiece) => void;
  resignGame: () => void;
  abortGame: () => void;
  offerDraw: () => void;
  respondDraw: (accept: boolean) => void;
  offerRematch: (swapColors?: boolean) => void;
  respondRematch: (accept: boolean) => void;
  sendChat: (text: string) => void;
}

const EMPTY_PRESENCE: PresenceSnapshot = {
  onlineCount: 0,
  idleCount: 0,
  queuedCount: 0,
  playingCount: 0,
  players: [],
  openSeeks: [],
  activeGames: [],
};

export function useGameSocket(options?: {
  /** If true, clears activeGame when leaving game route instead of keeping snapshot open. */
  playLifecycleSounds?: boolean;
}): UseGameSocketResult {
  const playLifecycleSounds = options?.playLifecycleSounds ?? true;

  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(true);
  const [serverTimeOffsetMs, setServerTimeOffsetMs] = useState(0);
  const [player, setPlayer] = useState<PlayerSummary | null>(null);
  const [presence, setPresence] = useState<PresenceSnapshot>(EMPTY_PRESENCE);
  const [bots, setBots] = useState<BotProfile[]>([]);
  const [timeControls, setTimeControls] = useState<TimeControl[]>([]);
  const [pendingChallenges, setPendingChallenges] = useState<Challenge[]>([]);
  const [activeSeek, setActiveSeek] = useState<OpenSeek | null>(null);
  const [activeGame, setActiveGame] = useState<GameSnapshot | null>(null);
  const [yourColor, setYourColor] = useState<PlayerColor | 'spectator' | null>(null);
  const [createdRoom, setCreatedRoom] = useState<CreatedRoomInfo | null>(null);
  const [lastError, setLastError] = useState<ProtocolErrorPayload | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const backoffMsRef = useRef(600);
  const disposedRef = useRef(false);
  const profileRef = useRef<StoredProfile | null>(null);
  const yourColorRef = useRef<PlayerColor | 'spectator' | null>(null);
  const activeGameIdRef = useRef<string | null>(null);
  const soundEnabledRef = useRef(playLifecycleSounds);

  soundEnabledRef.current = playLifecycleSounds;
  yourColorRef.current = yourColor;
  activeGameIdRef.current = activeGame?.gameId ?? null;

  const sendRaw = useCallback((msg: ClientMessage): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setLastError({ code: 'DISCONNECTED', message: 'Not connected to game server.' });
      return false;
    }
    try {
      ws.send(JSON.stringify(msg));
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    disposedRef.current = false;
    const stored = loadOrCreateProfile();
    profileRef.current = stored;

    const connect = (): void => {
      if (disposedRef.current) return;
      const url = getWsUrl();
      if (!url) return;

      setConnecting(true);
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        setConnecting(false);
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposedRef.current) {
          ws.close();
          return;
        }
        backoffMsRef.current = 600;
        setConnected(true);
        setConnecting(false);

        const prof = profileRef.current ?? loadOrCreateProfile();
        ws.send(
          JSON.stringify({
            type: 'hello',
            playerId: prof.playerId,
            displayName: prof.displayName,
            rating: prof.rating,
          } satisfies ClientMessage)
        );

        if (pingTimerRef.current !== null) window.clearInterval(pingTimerRef.current);
        pingTimerRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping', clientTime: Date.now() } satisfies ClientMessage));
          }
        }, 25000);
      };

      ws.onmessage = (event: MessageEvent<string>) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(event.data) as ServerMessage;
        } catch {
          return;
        }

        switch (msg.type) {
          case 'welcome': {
            setServerTimeOffsetMs(msg.serverTime - Date.now());
            setPlayer(msg.player);
            setPresence(msg.presence);
            setBots(msg.bots);
            setTimeControls(msg.timeControls);
            const updated: StoredProfile = {
              playerId: msg.player.playerId,
              displayName: msg.player.displayName,
              rating: msg.player.rating,
            };
            profileRef.current = updated;
            persistProfile(updated);
            break;
          }
          case 'profile_updated': {
            setPlayer(msg.player);
            const updated: StoredProfile = {
              playerId: msg.player.playerId,
              displayName: msg.player.displayName,
              rating: msg.player.rating,
            };
            profileRef.current = updated;
            persistProfile(updated);
            break;
          }
          case 'presence_update': {
            setPresence(msg.presence);
            break;
          }
          case 'lobby_state': {
            setPresence(msg.presence);
            setPendingChallenges(msg.pendingChallenges);
            break;
          }
          case 'queue_joined': {
            setActiveSeek(msg.seek);
            break;
          }
          case 'queue_left': {
            setActiveSeek(null);
            break;
          }
          case 'seek_list_update': {
            setPresence((prev) => ({ ...prev, openSeeks: msg.openSeeks }));
            setActiveSeek((prev) => {
              if (!prev) return null;
              return msg.openSeeks.some((s) => s.seekId === prev.seekId) ? prev : null;
            });
            break;
          }
          case 'challenge_received': {
            setPendingChallenges((prev) => [
              msg.challenge,
              ...prev.filter((c) => c.challengeId !== msg.challenge.challengeId),
            ]);
            if (soundEnabledRef.current) playSound('drawOffer', { volumeScale: 0.75 });
            break;
          }
          case 'challenge_sent': {
            setPendingChallenges((prev) => [
              msg.challenge,
              ...prev.filter((c) => c.challengeId !== msg.challenge.challengeId),
            ]);
            break;
          }
          case 'challenge_updated': {
            setPendingChallenges((prev) =>
              msg.challenge.status === 'pending'
                ? prev.map((c) => (c.challengeId === msg.challenge.challengeId ? msg.challenge : c))
                : prev.filter((c) => c.challengeId !== msg.challenge.challengeId)
            );
            break;
          }
          case 'room_created': {
            setCreatedRoom({
              gameId: msg.game.gameId,
              roomCode: msg.roomCode,
              sharePath: msg.sharePath,
            });
            setActiveGame(msg.game);
            const myId = profileRef.current?.playerId;
            if (msg.game.white?.id === myId) setYourColor('w');
            else if (msg.game.black?.id === myId) setYourColor('b');
            else setYourColor('spectator');
            break;
          }
          case 'game_started': {
            setActiveSeek(null);
            setCreatedRoom(null);
            setActiveGame(msg.game);
            setYourColor(msg.yourColor);
            if (soundEnabledRef.current) playSound('gameStart');
            break;
          }
          case 'game_state': {
            setActiveGame(msg.game);
            setYourColor(msg.yourColor);
            break;
          }
          case 'move_made': {
            setActiveGame((prev) => {
              if (!prev || prev.gameId !== msg.gameId) return prev;
              const alreadyHave = prev.moveHistory.some((m) => m.ply === msg.move.ply);
              return {
                ...prev,
                fen: msg.fen,
                turn: msg.turn,
                inCheck: msg.inCheck,
                clock: msg.clock,
                pgn: msg.pgn,
                version: msg.version,
                drawOffer: null,
                moveHistory: alreadyHave ? prev.moveHistory : [...prev.moveHistory, msg.move],
              };
            });
            break;
          }
          case 'clock_sync': {
            setServerTimeOffsetMs(msg.serverTime - Date.now());
            setActiveGame((prev) => {
              if (!prev || prev.gameId !== msg.gameId) return prev;
              return { ...prev, clock: msg.clock };
            });
            break;
          }
          case 'game_over': {
            setActiveGame(msg.game);
            if (soundEnabledRef.current) {
              const color = yourColorRef.current;
              const flavor =
                msg.result.winner === 'draw' || msg.result.winner === 'none'
                  ? 'draw'
                  : color === 'w' || color === 'b'
                  ? msg.result.winner === color
                    ? 'win'
                    : 'loss'
                  : 'draw';
              playSound('gameEnd', { endFlavor: flavor });
            }
            break;
          }
          case 'draw_offered': {
            setActiveGame((prev) => {
              if (!prev || prev.gameId !== msg.gameId) return prev;
              return { ...prev, drawOffer: msg.drawOffer };
            });
            if (soundEnabledRef.current && msg.drawOffer.offeredBy !== yourColorRef.current) {
              playSound('drawOffer');
            }
            break;
          }
          case 'draw_declined': {
            setActiveGame((prev) => {
              if (!prev || prev.gameId !== msg.gameId) return prev;
              return { ...prev, drawOffer: null };
            });
            break;
          }
          case 'rematch_offered': {
            setActiveGame((prev) => {
              if (!prev || prev.gameId !== msg.gameId) return prev;
              return { ...prev, rematchOffer: msg.rematchOffer };
            });
            if (soundEnabledRef.current && msg.rematchOffer.offeredBy !== yourColorRef.current) {
              playSound('drawOffer');
            }
            break;
          }
          case 'rematch_declined': {
            setActiveGame((prev) => {
              if (!prev || prev.gameId !== msg.gameId) return prev;
              return { ...prev, rematchOffer: null };
            });
            break;
          }
          case 'rematch_started': {
            setActiveGame(msg.game);
            setYourColor(msg.yourColor);
            if (soundEnabledRef.current) playSound('gameStart');
            break;
          }
          case 'chat_message': {
            setActiveGame((prev) => {
              if (!prev || prev.gameId !== msg.gameId) return prev;
              if (prev.chat.some((c) => c.id === msg.message.id)) return prev;
              return { ...prev, chat: [...prev.chat, msg.message] };
            });
            break;
          }
          case 'spectator_update': {
            setActiveGame((prev) => {
              if (!prev || prev.gameId !== msg.gameId) return prev;
              return { ...prev, spectators: msg.spectators };
            });
            break;
          }
          case 'bot_thinking': {
            setActiveGame((prev) => {
              if (!prev || prev.gameId !== msg.gameId) return prev;
              return { ...prev, botThinking: msg.thinking };
            });
            break;
          }
          case 'error': {
            setLastError(msg.error);
            break;
          }
          case 'pong': {
            setServerTimeOffsetMs(msg.serverTime - Date.now());
            break;
          }
        }
      };

      ws.onclose = () => {
        setConnected(false);
        setConnecting(false);
        if (pingTimerRef.current !== null) {
          window.clearInterval(pingTimerRef.current);
          pingTimerRef.current = null;
        }
        if (!disposedRef.current) {
          const delay = backoffMsRef.current;
          backoffMsRef.current = Math.min(8000, Math.round(delay * 1.8));
          reconnectTimerRef.current = window.setTimeout(connect, delay);
        }
      };

      ws.onerror = () => {
        /* onclose handles reconnect */
      };
    };

    connect();

    return () => {
      disposedRef.current = true;
      if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current);
      if (pingTimerRef.current !== null) window.clearInterval(pingTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  const clearError = useCallback(() => setLastError(null), []);
  const clearCreatedRoom = useCallback(() => setCreatedRoom(null), []);
  const clearActiveGame = useCallback(() => {
    setActiveGame(null);
    setYourColor(null);
    setCreatedRoom(null);
  }, []);

  const updateProfile = useCallback(
    (displayName: string, handle?: string) => {
      sendRaw({ type: 'update_profile', displayName, handle });
    },
    [sendRaw]
  );

  const refreshLobby = useCallback(() => {
    sendRaw({ type: 'list_lobby' });
  }, [sendRaw]);

  const joinQueue = useCallback(
    (timeControl: TimeControlInput, colorPreference: ColorPreference = 'random', rated = true) => {
      sendRaw({ type: 'queue_join', timeControl, colorPreference, rated, asOpenSeek: true });
    },
    [sendRaw]
  );

  const leaveQueue = useCallback(() => {
    sendRaw({ type: 'queue_leave' });
  }, [sendRaw]);

  const createSeek = useCallback(
    (timeControl: TimeControlInput, colorPreference: ColorPreference = 'random', rated = true) => {
      sendRaw({ type: 'seek_create', timeControl, colorPreference, rated });
    },
    [sendRaw]
  );

  const acceptSeek = useCallback(
    (seekId: string) => {
      sendRaw({ type: 'seek_accept', seekId });
    },
    [sendRaw]
  );

  const cancelSeek = useCallback(
    (seekId: string) => {
      sendRaw({ type: 'seek_cancel', seekId });
    },
    [sendRaw]
  );

  const createChallenge = useCallback(
    (
      toPlayerId: string,
      timeControl: TimeControlInput,
      colorPreference: ColorPreference = 'random',
      rated = true
    ) => {
      sendRaw({ type: 'challenge_create', toPlayerId, timeControl, colorPreference, rated });
    },
    [sendRaw]
  );

  const acceptChallenge = useCallback(
    (challengeId: string) => {
      sendRaw({ type: 'challenge_accept', challengeId });
    },
    [sendRaw]
  );

  const declineChallenge = useCallback(
    (challengeId: string) => {
      sendRaw({ type: 'challenge_decline', challengeId });
    },
    [sendRaw]
  );

  const cancelChallenge = useCallback(
    (challengeId: string) => {
      sendRaw({ type: 'challenge_cancel', challengeId });
    },
    [sendRaw]
  );

  const createPrivateRoom = useCallback(
    (timeControl: TimeControlInput, colorPreference: ColorPreference = 'random', rated = false) => {
      sendRaw({ type: 'room_create', timeControl, colorPreference, rated });
    },
    [sendRaw]
  );

  const joinRoomByCode = useCallback(
    (roomCode: string) => {
      sendRaw({ type: 'room_join', roomCode: roomCode.trim().toUpperCase() });
    },
    [sendRaw]
  );

  const createBotGame = useCallback(
    (botId: string, timeControl: TimeControlInput, colorPreference: ColorPreference = 'random') => {
      sendRaw({ type: 'bot_game_create', botId, timeControl, colorPreference });
    },
    [sendRaw]
  );

  const joinGame = useCallback(
    (gameId: string, asSpectator = false) => {
      sendRaw({ type: 'game_join', gameId, asSpectator });
    },
    [sendRaw]
  );

  const leaveGame = useCallback(
    (gameId?: string) => {
      const target = gameId ?? activeGameIdRef.current;
      if (target) sendRaw({ type: 'game_leave', gameId: target });
      setActiveGame(null);
      setYourColor(null);
      setCreatedRoom(null);
    },
    [sendRaw]
  );

  const makeMove = useCallback(
    (from: string, to: string, promotion?: PromotionPiece) => {
      const gameId = activeGameIdRef.current;
      if (!gameId) return;
      sendRaw({
        type: 'move_make',
        gameId,
        from,
        to,
        promotion,
        clientTimestamp: Date.now(),
      });
    },
    [sendRaw]
  );

  const resignGame = useCallback(() => {
    const gameId = activeGameIdRef.current;
    if (gameId) sendRaw({ type: 'game_resign', gameId });
  }, [sendRaw]);

  const abortGame = useCallback(() => {
    const gameId = activeGameIdRef.current;
    if (gameId) sendRaw({ type: 'game_abort', gameId });
  }, [sendRaw]);

  const offerDraw = useCallback(() => {
    const gameId = activeGameIdRef.current;
    if (gameId) sendRaw({ type: 'draw_offer', gameId });
  }, [sendRaw]);

  const respondDraw = useCallback(
    (accept: boolean) => {
      const gameId = activeGameIdRef.current;
      if (gameId) sendRaw({ type: 'draw_respond', gameId, accept });
    },
    [sendRaw]
  );

  const offerRematch = useCallback(
    (swapColors = true) => {
      const gameId = activeGameIdRef.current;
      if (gameId) sendRaw({ type: 'rematch_offer', gameId, swapColors });
    },
    [sendRaw]
  );

  const respondRematch = useCallback(
    (accept: boolean) => {
      const gameId = activeGameIdRef.current;
      if (gameId) sendRaw({ type: 'rematch_respond', gameId, accept });
    },
    [sendRaw]
  );

  const sendChat = useCallback(
    (text: string) => {
      const gameId = activeGameIdRef.current;
      const trimmed = text.trim();
      if (gameId && trimmed) sendRaw({ type: 'chat_send', gameId, text: trimmed });
    },
    [sendRaw]
  );

  return {
    connected,
    connecting,
    serverTimeOffsetMs,
    player,
    presence,
    players: presence.players,
    openSeeks: presence.openSeeks,
    activeGames: presence.activeGames,
    bots,
    timeControls,
    pendingChallenges,
    activeSeek,
    activeGame,
    yourColor,
    createdRoom,
    lastError,
    clearError,
    clearCreatedRoom,
    clearActiveGame,
    updateProfile,
    refreshLobby,
    joinQueue,
    leaveQueue,
    createSeek,
    acceptSeek,
    cancelSeek,
    createChallenge,
    acceptChallenge,
    declineChallenge,
    cancelChallenge,
    createPrivateRoom,
    joinRoomByCode,
    createBotGame,
    joinGame,
    leaveGame,
    makeMove,
    resignGame,
    abortGame,
    offerDraw,
    respondDraw,
    offerRematch,
    respondRematch,
    sendChat,
  };
}

/* ==========================================================================
 * Shared Chess UI Helpers (Clocks & Captured Material)
 * ========================================================================== */

export function formatClockMs(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  if (safe < 20000) {
    const secs = Math.floor(safe / 1000);
    const tenths = Math.floor((safe % 1000) / 100);
    return `00:${String(secs).padStart(2, '0')}.${tenths}`;
  }
  const totalSec = Math.ceil(safe / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface CapturedSummary {
  whiteCaptured: PieceType[]; // black pieces captured BY white
  blackCaptured: PieceType[]; // white pieces captured BY black
  materialAdvantage: number; // positive = white leads
}

const START_COUNTS: Record<PieceType, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
const PIECE_VALUE: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const DISPLAY_ORDER: readonly PieceType[] = ['q', 'r', 'b', 'n', 'p'];

export function computeCapturedMaterial(fen: string): CapturedSummary {
  const whiteCounts: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const blackCounts: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };

  try {
    const chess = new Chess(fen);
    const board = chess.board();
    for (const row of board) {
      for (const cell of row) {
        if (!cell) continue;
        if (cell.color === 'w') whiteCounts[cell.type] += 1;
        else blackCounts[cell.type] += 1;
      }
    }
  } catch {
    return { whiteCaptured: [], blackCaptured: [], materialAdvantage: 0 };
  }

  const whiteCaptured: PieceType[] = [];
  const blackCaptured: PieceType[] = [];
  let whiteScore = 0;
  let blackScore = 0;

  for (const t of DISPLAY_ORDER) {
    whiteScore += whiteCounts[t] * PIECE_VALUE[t];
    blackScore += blackCounts[t] * PIECE_VALUE[t];

    const missingBlack = Math.max(0, START_COUNTS[t] - blackCounts[t]);
    for (let i = 0; i < missingBlack; i++) whiteCaptured.push(t);

    const missingWhite = Math.max(0, START_COUNTS[t] - whiteCounts[t]);
    for (let i = 0; i < missingWhite; i++) blackCaptured.push(t);
  }

  return {
    whiteCaptured,
    blackCaptured,
    materialAdvantage: whiteScore - blackScore,
  };
}

export function computeLiveClocks(
  game: GameSnapshot | null,
  serverTimeOffsetMs: number
): { whiteMs: number; blackMs: number } {
  if (!game) return { whiteMs: 0, blackMs: 0 };
  if (game.clock.untimed || !game.clock.running || !game.clock.activeColor) {
    return { whiteMs: game.clock.whiteMs, blackMs: game.clock.blackMs };
  }
  const serverNow = Date.now() + serverTimeOffsetMs;
  const elapsed = Math.max(0, serverNow - game.clock.lastUpdatedAt);
  return {
    whiteMs:
      game.clock.activeColor === 'w' ? Math.max(0, game.clock.whiteMs - elapsed) : game.clock.whiteMs,
    blackMs:
      game.clock.activeColor === 'b' ? Math.max(0, game.clock.blackMs - elapsed) : game.clock.blackMs,
  };
}
