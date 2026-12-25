import crypto from 'crypto';
import type http from 'http';
import type { Duplex } from 'stream';
import type { RawData, WebSocket, WebSocketServer } from 'ws';
import { Chess, Square } from 'chess.js';
import logger from '../services/logger';
import {
  BotMoveResult,
  BotProfile,
  Challenge,
  ChatMessage,
  ClientMessage,
  ClockState,
  ColorPreference,
  DrawOfferState,
  GameListItem,
  GameMode,
  GameParticipant,
  GameResult,
  GameSnapshot,
  GameStatus,
  MoveRecord,
  MoveSubmission,
  OpenSeek,
  PlayerColor,
  PlayerStatus,
  PlayerSummary,
  PresenceSnapshot,
  PromotionPiece,
  RematchOfferState,
  ServerMessage,
  SpectatorInfo,
  TimeControl,
  TimeControlInput,
} from '../../types/multiplayer';
import { getBotById, listBots } from '../bots/catalog';
import { generateBotMove, shutdownBotEngine, BotMoveExecutor } from '../bots/botPlayer';
import {
  listTimeControls,
  resolveTimeControl,
  TimeControlValidationError,
} from './timeControls';

const WS_OPEN = 1;
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;
const DEFAULT_TICK_INTERVAL_MS = 200;
const DEFAULT_FIRST_MOVE_GRACE_MS = 30000;
const DEFAULT_CHALLENGE_TTL_MS = 120000;
const DEFAULT_CLOCK_SYNC_INTERVAL_MS = 1000;
const DEFAULT_MAX_CHAT_LENGTH = 300;
const DEFAULT_MAX_CHAT_HISTORY = 200;
const DEFAULT_STARTING_RATING = 1200;
const MAX_WS_PAYLOAD_BYTES = 64 * 1024;
const SQUARE_REGEX = /^[a-h][1-8]$/;

export interface ClientSocket {
  readonly readyState: number;
  send(data: string): void;
  close?(code?: number, reason?: string): void;
}

export class GameActionError extends Error {
  public readonly code: string;
  public readonly gameId?: string;

  constructor(code: string, message: string, gameId?: string) {
    super(message);
    this.name = 'GameActionError';
    this.code = code;
    this.gameId = gameId;
  }
}

export interface GameManagerOptions {
  tickIntervalMs?: number;
  firstMoveGraceMs?: number;
  challengeTtlMs?: number;
  clockSyncIntervalMs?: number;
  maxChatLength?: number;
  maxChatHistory?: number;
  autoStartSweep?: boolean;
  now?: () => number;
  botMoveExecutor?: BotMoveExecutor;
}

export interface AttachWebSocketOptions {
  path?: string;
  manager?: GameManager;
  /** Optional fallback handler for non-wsPath upgrade requests (e.g. Next.js HMR). */
  onUnhandledUpgrade?: (
    req: http.IncomingMessage,
    socket: Duplex,
    head: Buffer
  ) => void | Promise<void>;
}

interface InternalPlayer {
  playerId: string;
  displayName: string;
  handle: string;
  isGuest: boolean;
  rating: number;
  gamesPlayed: number;
  connectedAt: number;
  lastActiveAt: number;
  currentGameId: string | null;
  sockets: Set<ClientSocket>;
}

interface InternalGame {
  gameId: string;
  roomCode: string | null;
  mode: GameMode;
  status: GameStatus;
  rated: boolean;
  timeControl: TimeControl;
  chess: Chess;
  initialFen: string;
  white: GameParticipant | null;
  black: GameParticipant | null;
  hostColorPreference: ColorPreference;
  moveHistory: MoveRecord[];
  clock: ClockState;
  drawOffer: DrawOfferState | null;
  rematchOffer: RematchOfferState | null;
  result: GameResult | null;
  spectators: Map<string, SpectatorInfo>;
  chat: ChatMessage[];
  botThinking: boolean;
  botId: string | null;
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  version: number;
  lastClockBroadcastAt: number;
  turnStartedAt: number;
  rematchGameId: string | null;
}

function sanitizeText(raw: string | undefined, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizeHandle(raw: string | undefined, fallback: string): string {
  const cleaned = sanitizeText(raw, 24)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  return cleaned.length >= 2 ? cleaned : fallback;
}

function makeShortId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function isPromotionPiece(value: string | undefined): value is PromotionPiece {
  return value === 'q' || value === 'r' || value === 'b' || value === 'n';
}

function colorsCompatible(a: ColorPreference, b: ColorPreference): boolean {
  if (a === 'random' || b === 'random') return true;
  return a !== b;
}

function resolveColors(
  prefA: ColorPreference,
  prefB: ColorPreference,
  rng: () => number = Math.random
): { a: PlayerColor; b: PlayerColor } {
  if (prefA === 'w' && prefB !== 'w') return { a: 'w', b: 'b' };
  if (prefA === 'b' && prefB !== 'b') return { a: 'b', b: 'w' };
  if (prefB === 'w' && prefA !== 'w') return { a: 'b', b: 'w' };
  if (prefB === 'b' && prefA !== 'b') return { a: 'w', b: 'b' };
  return rng() < 0.5 ? { a: 'w', b: 'b' } : { a: 'b', b: 'w' };
}

function hasSufficientMatingMaterial(chess: Chess, color: PlayerColor): boolean {
  const board = chess.board();
  let knights = 0;
  let bishops = 0;
  for (const row of board) {
    for (const sq of row) {
      if (!sq || sq.color !== color) continue;
      if (sq.type === 'p' || sq.type === 'r' || sq.type === 'q') return true;
      if (sq.type === 'n') knights += 1;
      if (sq.type === 'b') bishops += 1;
    }
  }
  return knights + bishops >= 2;
}

function computeEloChanges(
  whiteRating: number,
  blackRating: number,
  whiteScore: 1 | 0.5 | 0,
  whiteGamesPlayed: number,
  blackGamesPlayed: number
): { white: number; black: number } {
  const expectedWhite = 1 / (1 + Math.pow(10, (blackRating - whiteRating) / 400));
  const expectedBlack = 1 - expectedWhite;
  const kWhite = whiteGamesPlayed < 15 ? 32 : 20;
  const kBlack = blackGamesPlayed < 15 ? 32 : 20;
  return {
    white: Math.round(kWhite * (whiteScore - expectedWhite)),
    black: Math.round(kBlack * (1 - whiteScore - expectedBlack)),
  };
}

function rawDataToString(data: RawData): string {
  if (typeof data === 'string') return data;
  if (Buffer.isBuffer(data)) return data.toString('utf8');
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  return Buffer.from(data).toString('utf8');
}

export class GameManager {
  private readonly players = new Map<string, InternalPlayer>();
  private readonly socketToPlayerId = new Map<ClientSocket, string>();
  private readonly seeks = new Map<string, OpenSeek>();
  private readonly playerSeekId = new Map<string, string>();
  private readonly challenges = new Map<string, Challenge>();
  private readonly games = new Map<string, InternalGame>();
  private readonly roomCodeToGameId = new Map<string, string>();

  private readonly tickIntervalMs: number;
  private readonly firstMoveGraceMs: number;
  private readonly challengeTtlMs: number;
  private readonly clockSyncIntervalMs: number;
  private readonly maxChatLength: number;
  private readonly maxChatHistory: number;
  private readonly now: () => number;
  private readonly botMoveExecutor: BotMoveExecutor;

  private sweepTimer: NodeJS.Timeout | null = null;
  private guestCounter = 1;
  private destroyed = false;

  constructor(options: GameManagerOptions = {}) {
    this.tickIntervalMs = Math.max(50, options.tickIntervalMs ?? DEFAULT_TICK_INTERVAL_MS);
    this.firstMoveGraceMs = Math.max(1000, options.firstMoveGraceMs ?? DEFAULT_FIRST_MOVE_GRACE_MS);
    this.challengeTtlMs = Math.max(5000, options.challengeTtlMs ?? DEFAULT_CHALLENGE_TTL_MS);
    this.clockSyncIntervalMs = Math.max(
      200,
      options.clockSyncIntervalMs ?? DEFAULT_CLOCK_SYNC_INTERVAL_MS
    );
    this.maxChatLength = Math.max(50, options.maxChatLength ?? DEFAULT_MAX_CHAT_LENGTH);
    this.maxChatHistory = Math.max(10, options.maxChatHistory ?? DEFAULT_MAX_CHAT_HISTORY);
    this.now = options.now ?? ((): number => Date.now());
    this.botMoveExecutor = options.botMoveExecutor ?? generateBotMove;

    if (options.autoStartSweep) {
      this.startClockSweep();
    }
  }

  public startClockSweep(): void {
    if (this.sweepTimer || this.destroyed) return;
    this.sweepTimer = setInterval(() => {
      this.tick(this.now());
    }, this.tickIntervalMs);
    this.sweepTimer.unref?.();
  }

  public stopClockSweep(): void {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
  }

  public destroy(): void {
    this.destroyed = true;
    this.stopClockSweep();
    this.socketToPlayerId.clear();
  }

  /* ------------------------------------------------------------------------ */
  /* Serialization & Messaging Helpers                                        */
  /* ------------------------------------------------------------------------ */

  private sendToSocket(socket: ClientSocket, message: ServerMessage): void {
    if (socket.readyState !== WS_OPEN) return;
    try {
      socket.send(JSON.stringify(message));
    } catch {
      // Ignore send errors on closing sockets
    }
  }

  private sendToPlayer(playerId: string, message: ServerMessage): void {
    const player = this.players.get(playerId);
    if (!player) return;
    for (const socket of player.sockets) {
      this.sendToSocket(socket, message);
    }
  }

  private broadcastAll(message: ServerMessage): void {
    for (const player of this.players.values()) {
      for (const socket of player.sockets) {
        this.sendToSocket(socket, message);
      }
    }
  }

  private broadcastToGame(game: InternalGame, message: ServerMessage): void {
    const recipients = new Set<string>();
    if (game.white && !game.white.isBot) recipients.add(game.white.id);
    if (game.black && !game.black.isBot) recipients.add(game.black.id);
    for (const spectatorId of game.spectators.keys()) {
      recipients.add(spectatorId);
    }
    for (const pid of recipients) {
      this.sendToPlayer(pid, message);
    }
  }

  private getPlayerStatus(player: InternalPlayer): PlayerStatus {
    if (player.currentGameId) {
      const game = this.games.get(player.currentGameId);
      if (game && (game.status === 'active' || game.status === 'waiting')) {
        if (
          game.white?.id === player.playerId ||
          game.black?.id === player.playerId
        ) {
          return 'playing';
        }
        if (game.spectators.has(player.playerId)) {
          return 'spectating';
        }
      }
    }
    if (this.playerSeekId.has(player.playerId)) {
      return 'queued';
    }
    return 'idle';
  }

  private serializePlayer(player: InternalPlayer): PlayerSummary {
    return {
      playerId: player.playerId,
      displayName: player.displayName,
      handle: player.handle,
      isGuest: player.isGuest,
      rating: player.rating,
      provisional: player.gamesPlayed < 15,
      status: this.getPlayerStatus(player),
      currentGameId: player.currentGameId,
      gamesPlayed: player.gamesPlayed,
      connectedAt: player.connectedAt,
      lastActiveAt: player.lastActiveAt,
    };
  }

  private serializeGame(game: InternalGame): GameSnapshot {
    return {
      gameId: game.gameId,
      roomCode: game.roomCode,
      mode: game.mode,
      status: game.status,
      rated: game.rated,
      timeControl: { ...game.timeControl },
      white: game.white ? { ...game.white } : null,
      black: game.black ? { ...game.black } : null,
      fen: game.chess.fen(),
      initialFen: game.initialFen,
      pgn: game.chess.pgn(),
      turn: game.chess.turn(),
      inCheck: game.chess.isCheck(),
      moveHistory: game.moveHistory.map((m) => ({ ...m })),
      clock: { ...game.clock },
      drawOffer: game.drawOffer ? { ...game.drawOffer } : null,
      rematchOffer: game.rematchOffer ? { ...game.rematchOffer } : null,
      result: game.result
        ? {
            ...game.result,
            ratingChanges: game.result.ratingChanges
              ? { ...game.result.ratingChanges }
              : undefined,
          }
        : null,
      spectators: Array.from(game.spectators.values()).map((s) => ({ ...s })),
      chat: game.chat.map((c) => ({ ...c })),
      botThinking: game.botThinking,
      createdAt: game.createdAt,
      startedAt: game.startedAt,
      endedAt: game.endedAt,
      version: game.version,
    };
  }

  private serializeGameListItem(game: InternalGame): GameListItem {
    return {
      gameId: game.gameId,
      roomCode: game.roomCode,
      mode: game.mode,
      status: game.status,
      rated: game.rated,
      timeControl: { ...game.timeControl },
      whiteName: game.white?.displayName ?? 'Waiting...',
      whiteRating: game.white?.rating ?? 0,
      whiteIsBot: game.white?.isBot ?? false,
      blackName: game.black?.displayName ?? null,
      blackRating: game.black?.rating ?? null,
      blackIsBot: game.black?.isBot ?? false,
      moveCount: game.moveHistory.length,
      spectatorCount: game.spectators.size,
      startedAt: game.startedAt,
    };
  }

  private emitPresenceUpdate(): void {
    this.broadcastAll({
      type: 'presence_update',
      presence: this.getPresenceSnapshot(),
    });
  }

  private emitSeekListUpdate(): void {
    this.broadcastAll({
      type: 'seek_list_update',
      openSeeks: this.getOpenSeeks(),
    });
  }

  /* ------------------------------------------------------------------------ */
  /* Public Read API                                                          */
  /* ------------------------------------------------------------------------ */

  public getPlayers(): PlayerSummary[] {
    return Array.from(this.players.values())
      .filter((p) => p.sockets.size > 0)
      .map((p) => this.serializePlayer(p));
  }

  public getOpenSeeks(): OpenSeek[] {
    return Array.from(this.seeks.values())
      .sort((a, b) => a.createdAt - b.createdAt)
      .map((s) => ({ ...s, timeControl: { ...s.timeControl } }));
  }

  public getActiveGamesList(): GameListItem[] {
    return Array.from(this.games.values())
      .filter((g) => g.status === 'active' && g.mode !== 'private')
      .sort((a, b) => (b.startedAt ?? b.createdAt) - (a.startedAt ?? a.createdAt))
      .map((g) => this.serializeGameListItem(g));
  }

  public getPresenceSnapshot(): PresenceSnapshot {
    const players = this.getPlayers();
    let idleCount = 0;
    let queuedCount = 0;
    let playingCount = 0;
    for (const p of players) {
      if (p.status === 'idle') idleCount += 1;
      else if (p.status === 'queued') queuedCount += 1;
      else if (p.status === 'playing') playingCount += 1;
    }
    return {
      onlineCount: players.length,
      idleCount,
      queuedCount,
      playingCount,
      players,
      openSeeks: this.getOpenSeeks(),
      activeGames: this.getActiveGamesList(),
    };
  }

  public getGameSnapshot(gameId: string): GameSnapshot | null {
    const game = this.games.get(gameId);
    return game ? this.serializeGame(game) : null;
  }

  public getPlayerSummary(playerId: string): PlayerSummary | null {
    const player = this.players.get(playerId);
    return player ? this.serializePlayer(player) : null;
  }

  public getPendingChallengesForPlayer(playerId: string): Challenge[] {
    return Array.from(this.challenges.values())
      .filter(
        (c) =>
          c.status === 'pending' &&
          (c.toPlayerId === playerId || c.fromPlayerId === playerId)
      )
      .map((c) => ({ ...c, timeControl: { ...c.timeControl } }));
  }

  /* ------------------------------------------------------------------------ */
  /* Player Registry & Presence                                               */
  /* ------------------------------------------------------------------------ */

  public registerPlayer(
    socket: ClientSocket,
    options?: {
      playerId?: string;
      displayName?: string;
      handle?: string;
      rating?: number;
    }
  ): PlayerSummary {
    const existingMappedId = this.socketToPlayerId.get(socket);
    if (existingMappedId) {
      const existingPlayer = this.players.get(existingMappedId);
      if (existingPlayer) {
        if (options?.playerId && options.playerId !== existingMappedId) {
          this.detachSocketFromPlayer(socket, existingPlayer);
        } else {
          if (options?.displayName || options?.handle) {
            return this.updatePlayerProfile(existingPlayer.playerId, options);
          }
          existingPlayer.lastActiveAt = this.now();
          return this.serializePlayer(existingPlayer);
        }
      }
    }

    const now = this.now();
    const requestedId = sanitizeText(options?.playerId, 64);
    let player = requestedId ? this.players.get(requestedId) : undefined;

    if (player) {
      player.sockets.add(socket);
      player.lastActiveAt = now;
      if (options?.displayName) {
        const clean = sanitizeText(options.displayName, 28);
        if (clean.length >= 2) {
          player.displayName = clean;
          player.isGuest = false;
        }
      }
      if (options?.handle) {
        player.handle = sanitizeHandle(options.handle, player.handle);
      }
      // Restore connected indicator on any active game seat
      if (player.currentGameId) {
        const game = this.games.get(player.currentGameId);
        if (game) {
          if (game.white?.id === player.playerId) game.white.connected = true;
          if (game.black?.id === player.playerId) game.black.connected = true;
        }
      }
    } else {
      const seq = this.guestCounter++;
      const playerId =
        requestedId && /^[a-zA-Z0-9_-]{4,64}$/.test(requestedId)
          ? requestedId
          : makeShortId('plr');
      const customName = sanitizeText(options?.displayName, 28);
      const isGuest = customName.length < 2;
      const displayName = isGuest ? `Guest ${seq}` : customName;
      const fallbackHandle = `guest-${seq}`;
      const handle = sanitizeHandle(options?.handle ?? (isGuest ? fallbackHandle : customName), fallbackHandle);
      const rating =
        typeof options?.rating === 'number' && Number.isFinite(options.rating)
          ? Math.max(200, Math.min(3500, Math.round(options.rating)))
          : DEFAULT_STARTING_RATING;

      player = {
        playerId,
        displayName,
        handle,
        isGuest,
        rating,
        gamesPlayed: 0,
        connectedAt: now,
        lastActiveAt: now,
        currentGameId: null,
        sockets: new Set([socket]),
      };
      this.players.set(playerId, player);
    }

    this.socketToPlayerId.set(socket, player.playerId);
    this.emitPresenceUpdate();
    return this.serializePlayer(player);
  }

  private detachSocketFromPlayer(socket: ClientSocket, player: InternalPlayer): void {
    player.sockets.delete(socket);
    this.socketToPlayerId.delete(socket);
    player.lastActiveAt = this.now();

    if (player.sockets.size > 0) return;

    // Remove pending seek if player fully disconnected
    this.removeSeekForPlayer(player.playerId, true);

    // Mark disconnected on active game (keep seat alive for reconnection)
    if (player.currentGameId) {
      const game = this.games.get(player.currentGameId);
      if (game) {
        if (game.white?.id === player.playerId) game.white.connected = false;
        if (game.black?.id === player.playerId) game.black.connected = false;
        if (game.spectators.delete(player.playerId)) {
          this.broadcastToGame(game, {
            type: 'spectator_update',
            gameId: game.gameId,
            spectators: Array.from(game.spectators.values()),
          });
        }
      }
    }

    // Cancel outbound pending challenges
    for (const challenge of this.challenges.values()) {
      if (challenge.status === 'pending' && challenge.fromPlayerId === player.playerId) {
        challenge.status = 'cancelled';
        if (challenge.toPlayerId) {
          this.sendToPlayer(challenge.toPlayerId, {
            type: 'challenge_updated',
            challenge: { ...challenge },
          });
        }
      }
    }
  }

  public unregisterSocket(socket: ClientSocket): void {
    const playerId = this.socketToPlayerId.get(socket);
    if (!playerId) return;
    const player = this.players.get(playerId);
    if (!player) {
      this.socketToPlayerId.delete(socket);
      return;
    }
    this.detachSocketFromPlayer(socket, player);
    this.emitPresenceUpdate();
  }

  public updatePlayerProfile(
    playerId: string,
    updates: { displayName?: string; handle?: string }
  ): PlayerSummary {
    const player = this.requirePlayer(playerId);
    if (updates.displayName !== undefined) {
      const clean = sanitizeText(updates.displayName, 28);
      if (clean.length < 2) {
        throw new GameActionError('INVALID_NAME', 'Display name must be at least 2 characters');
      }
      player.displayName = clean;
      player.isGuest = false;
    }
    if (updates.handle !== undefined) {
      player.handle = sanitizeHandle(updates.handle, player.handle);
    }
    player.lastActiveAt = this.now();

    // Sync updated display name to active game seat if present
    if (player.currentGameId) {
      const game = this.games.get(player.currentGameId);
      if (game) {
        if (game.white?.id === playerId) {
          game.white.displayName = player.displayName;
          game.white.handle = player.handle;
        }
        if (game.black?.id === playerId) {
          game.black.displayName = player.displayName;
          game.black.handle = player.handle;
        }
      }
    }

    const summary = this.serializePlayer(player);
    this.sendToPlayer(playerId, { type: 'profile_updated', player: summary });
    this.emitPresenceUpdate();
    return summary;
  }

  private requirePlayer(playerId: string): InternalPlayer {
    const player = this.players.get(playerId);
    if (!player) {
      throw new GameActionError('PLAYER_NOT_FOUND', `Player "${playerId}" not found`);
    }
    return player;
  }

  private ensureNotInActiveGame(player: InternalPlayer): void {
    if (!player.currentGameId) return;
    const current = this.games.get(player.currentGameId);
    if (
      current &&
      (current.status === 'active' || current.status === 'waiting') &&
      (current.white?.id === player.playerId || current.black?.id === player.playerId)
    ) {
      throw new GameActionError(
        'ALREADY_IN_GAME',
        'Finish or leave your current game before starting another',
        current.gameId
      );
    }
    player.currentGameId = null;
  }

  private makeParticipant(player: InternalPlayer, color: PlayerColor): GameParticipant {
    return {
      id: player.playerId,
      displayName: player.displayName,
      handle: player.handle,
      rating: player.rating,
      isBot: false,
      connected: player.sockets.size > 0,
      color,
    };
  }

  private makeBotParticipant(bot: BotProfile, color: PlayerColor): GameParticipant {
    return {
      id: `bot:${bot.id}`,
      displayName: bot.name,
      handle: bot.id,
      rating: bot.elo ?? 3600,
      isBot: true,
      botId: bot.id,
      botEloLabel: bot.eloLabel,
      botTitle: bot.title,
      accentColor: bot.accentColor,
      connected: true,
      color,
    };
  }

  private generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      const bytes = crypto.randomBytes(ROOM_CODE_LENGTH);
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
        const byte = bytes[i] ?? 0;
        code += ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length] ?? 'A';
      }
      if (!this.roomCodeToGameId.has(code)) {
        return code;
      }
    }
    throw new GameActionError('ROOM_CODE_EXHAUSTED', 'Failed to allocate unique room code');
  }

  private createInitialClock(timeControl: TimeControl, mode: GameMode, now: number): ClockState {
    const untimed = timeControl.untimed === true;
    const baseMs = untimed ? 0 : timeControl.baseSeconds * 1000;
    const incrementMs = untimed ? 0 : timeControl.incrementSeconds * 1000;
    return {
      whiteMs: baseMs,
      blackMs: baseMs,
      activeColor: untimed ? null : 'w',
      running: !untimed,
      lastUpdatedAt: now,
      baseMs,
      incrementMs,
      untimed,
      firstMoveGraceEndsAt:
        !untimed && mode !== 'bot' ? now + this.firstMoveGraceMs : null,
    };
  }

  private createStartedGame(params: {
    mode: GameMode;
    timeControl: TimeControl;
    rated: boolean;
    white: GameParticipant;
    black: GameParticipant;
    roomCode?: string | null;
    botId?: string | null;
    eventType?: 'game_started' | 'rematch_started';
    previousGameId?: string;
  }): InternalGame {
    const now = this.now();
    const gameId = makeShortId('gm');
    const chess = new Chess();
    const game: InternalGame = {
      gameId,
      roomCode: params.roomCode ?? null,
      mode: params.mode,
      status: 'active',
      rated: params.mode === 'bot' ? false : params.rated,
      timeControl: { ...params.timeControl },
      chess,
      initialFen: chess.fen(),
      white: params.white,
      black: params.black,
      hostColorPreference: 'random',
      moveHistory: [],
      clock: this.createInitialClock(params.timeControl, params.mode, now),
      drawOffer: null,
      rematchOffer: null,
      result: null,
      spectators: new Map(),
      chat: [],
      botThinking: false,
      botId: params.botId ?? null,
      createdAt: now,
      startedAt: now,
      endedAt: null,
      version: 1,
      lastClockBroadcastAt: now,
      turnStartedAt: now,
      rematchGameId: null,
    };

    this.games.set(gameId, game);
    if (game.roomCode) {
      this.roomCodeToGameId.set(game.roomCode, gameId);
    }

    if (!params.white.isBot) {
      this.removeSeekForPlayer(params.white.id, false);
      const wp = this.players.get(params.white.id);
      if (wp) wp.currentGameId = gameId;
    }
    if (!params.black.isBot) {
      this.removeSeekForPlayer(params.black.id, false);
      const bp = this.players.get(params.black.id);
      if (bp) bp.currentGameId = gameId;
    }

    this.appendSystemChat(
      game,
      `Game started: ${params.white.displayName} vs ${params.black.displayName} (${params.timeControl.label})`
    );

    const snapshot = this.serializeGame(game);
    const eventType = params.eventType ?? 'game_started';

    if (!params.white.isBot) {
      if (eventType === 'rematch_started' && params.previousGameId) {
        this.sendToPlayer(params.white.id, {
          type: 'rematch_started',
          previousGameId: params.previousGameId,
          game: snapshot,
          yourColor: 'w',
        });
      } else {
        this.sendToPlayer(params.white.id, {
          type: 'game_started',
          game: snapshot,
          yourColor: 'w',
        });
      }
    }

    if (!params.black.isBot) {
      if (eventType === 'rematch_started' && params.previousGameId) {
        this.sendToPlayer(params.black.id, {
          type: 'rematch_started',
          previousGameId: params.previousGameId,
          game: snapshot,
          yourColor: 'b',
        });
      } else {
        this.sendToPlayer(params.black.id, {
          type: 'game_started',
          game: snapshot,
          yourColor: 'b',
        });
      }
    }

    this.emitSeekListUpdate();
    this.emitPresenceUpdate();

    if (game.mode === 'bot' && game.chess.turn() === 'b' && game.black?.isBot) {
      // White is human; wait for human move
    } else if (game.mode === 'bot' && game.white?.isBot) {
      this.scheduleBotTurn(game);
    }

    return game;
  }

  /* ------------------------------------------------------------------------ */
  /* Matchmaking Queue & Open Seeks                                           */
  /* ------------------------------------------------------------------------ */

  private removeSeekForPlayer(playerId: string, emit: boolean): OpenSeek | null {
    const seekId = this.playerSeekId.get(playerId);
    if (!seekId) return null;
    this.playerSeekId.delete(playerId);
    const seek = this.seeks.get(seekId) ?? null;
    this.seeks.delete(seekId);
    if (emit && seek) {
      this.emitSeekListUpdate();
      this.emitPresenceUpdate();
    }
    return seek;
  }

  public joinQueue(
    playerId: string,
    timeControlInput: TimeControlInput,
    colorPreference: ColorPreference = 'random',
    rated = true,
    asOpenSeek = false
  ): { matched: true; game: GameSnapshot } | { matched: false; seek: OpenSeek } {
    const player = this.requirePlayer(playerId);
    this.ensureNotInActiveGame(player);

    const timeControl = resolveTimeControl(timeControlInput);
    const effectiveRated = timeControl.untimed ? false : rated;

    // Replace any prior seek from this player
    this.removeSeekForPlayer(playerId, false);

    // Attempt auto-pairing unless explicitly posting only as an open seek
    if (!asOpenSeek) {
      for (const candidate of this.seeks.values()) {
        if (candidate.playerId === playerId) continue;
        if (candidate.timeControl.id !== timeControl.id) continue;
        if (candidate.rated !== effectiveRated) continue;
        if (!colorsCompatible(candidate.colorPreference, colorPreference)) continue;

        const opponent = this.players.get(candidate.playerId);
        if (!opponent || opponent.sockets.size === 0 || opponent.currentGameId) {
          this.removeSeekForPlayer(candidate.playerId, false);
          continue;
        }

        this.removeSeekForPlayer(candidate.playerId, false);
        const assignment = resolveColors(candidate.colorPreference, colorPreference);
        const whitePlayer = assignment.a === 'w' ? opponent : player;
        const blackPlayer = assignment.a === 'w' ? player : opponent;

        const game = this.createStartedGame({
          mode: 'matchmaking',
          timeControl,
          rated: effectiveRated,
          white: this.makeParticipant(whitePlayer, 'w'),
          black: this.makeParticipant(blackPlayer, 'b'),
        });

        return { matched: true, game: this.serializeGame(game) };
      }
    }

    const seek: OpenSeek = {
      seekId: makeShortId('sk'),
      playerId: player.playerId,
      displayName: player.displayName,
      handle: player.handle,
      rating: player.rating,
      timeControl,
      colorPreference,
      rated: effectiveRated,
      createdAt: this.now(),
    };

    this.seeks.set(seek.seekId, seek);
    this.playerSeekId.set(player.playerId, seek.seekId);
    player.lastActiveAt = this.now();

    this.sendToPlayer(playerId, { type: 'queue_joined', seek: { ...seek } });
    this.emitSeekListUpdate();
    this.emitPresenceUpdate();

    return { matched: false, seek: { ...seek } };
  }

  public leaveQueue(playerId: string): boolean {
    const removed = this.removeSeekForPlayer(playerId, true);
    if (removed) {
      this.sendToPlayer(playerId, { type: 'queue_left', seekId: removed.seekId });
      return true;
    }
    this.sendToPlayer(playerId, { type: 'queue_left' });
    return false;
  }

  public acceptSeek(playerId: string, seekId: string): GameSnapshot {
    const acceptor = this.requirePlayer(playerId);
    this.ensureNotInActiveGame(acceptor);

    const seek = this.seeks.get(seekId);
    if (!seek) {
      throw new GameActionError('SEEK_NOT_FOUND', 'That open seek is no longer available');
    }
    if (seek.playerId === playerId) {
      throw new GameActionError('CANNOT_ACCEPT_OWN_SEEK', 'You cannot accept your own seek');
    }

    const creator = this.players.get(seek.playerId);
    if (!creator || creator.sockets.size === 0) {
      this.removeSeekForPlayer(seek.playerId, true);
      throw new GameActionError('OPPONENT_OFFLINE', 'Seek creator is no longer connected');
    }
    if (creator.currentGameId) {
      this.removeSeekForPlayer(seek.playerId, true);
      throw new GameActionError('OPPONENT_BUSY', 'Seek creator is already in a game');
    }

    this.removeSeekForPlayer(seek.playerId, false);
    this.removeSeekForPlayer(playerId, false);

    const assignment = resolveColors(seek.colorPreference, 'random');
    const whitePlayer = assignment.a === 'w' ? creator : acceptor;
    const blackPlayer = assignment.a === 'w' ? acceptor : creator;

    const game = this.createStartedGame({
      mode: 'seek',
      timeControl: seek.timeControl,
      rated: seek.rated,
      white: this.makeParticipant(whitePlayer, 'w'),
      black: this.makeParticipant(blackPlayer, 'b'),
    });

    return this.serializeGame(game);
  }

  public cancelSeek(playerId: string, seekId: string): boolean {
    const seek = this.seeks.get(seekId);
    if (!seek || seek.playerId !== playerId) {
      return false;
    }
    return this.leaveQueue(playerId);
  }

  /* ------------------------------------------------------------------------ */
  /* Direct Challenges & Private Shareable Rooms                              */
  /* ------------------------------------------------------------------------ */

  public createChallenge(
    fromPlayerId: string,
    toPlayerId: string,
    timeControlInput: TimeControlInput,
    colorPreference: ColorPreference = 'random',
    rated = true
  ): Challenge {
    const from = this.requirePlayer(fromPlayerId);
    const to = this.requirePlayer(toPlayerId);
    if (fromPlayerId === toPlayerId) {
      throw new GameActionError('INVALID_TARGET', 'You cannot challenge yourself');
    }
    this.ensureNotInActiveGame(from);
    if (to.sockets.size === 0) {
      throw new GameActionError('OPPONENT_OFFLINE', `${to.displayName} is offline`);
    }

    const timeControl = resolveTimeControl(timeControlInput);
    const now = this.now();
    const challenge: Challenge = {
      challengeId: makeShortId('ch'),
      fromPlayerId: from.playerId,
      fromDisplayName: from.displayName,
      fromRating: from.rating,
      toPlayerId: to.playerId,
      roomCode: null,
      timeControl,
      colorPreference,
      rated: timeControl.untimed ? false : rated,
      createdAt: now,
      expiresAt: now + this.challengeTtlMs,
      status: 'pending',
    };

    this.challenges.set(challenge.challengeId, challenge);
    this.sendToPlayer(fromPlayerId, { type: 'challenge_sent', challenge: { ...challenge } });
    this.sendToPlayer(toPlayerId, { type: 'challenge_received', challenge: { ...challenge } });
    return { ...challenge };
  }

  public acceptChallenge(playerId: string, challengeId: string): GameSnapshot {
    const challenge = this.challenges.get(challengeId);
    if (!challenge || challenge.status !== 'pending') {
      throw new GameActionError('CHALLENGE_NOT_FOUND', 'Challenge is no longer active');
    }
    if (challenge.toPlayerId !== playerId) {
      throw new GameActionError('FORBIDDEN', 'Only the challenged player can accept');
    }
    if (this.now() > challenge.expiresAt) {
      challenge.status = 'expired';
      this.sendToPlayer(challenge.fromPlayerId, {
        type: 'challenge_updated',
        challenge: { ...challenge },
      });
      throw new GameActionError('CHALLENGE_EXPIRED', 'Challenge has expired');
    }

    const challenger = this.requirePlayer(challenge.fromPlayerId);
    const target = this.requirePlayer(playerId);
    this.ensureNotInActiveGame(challenger);
    this.ensureNotInActiveGame(target);

    challenge.status = 'accepted';
    this.sendToPlayer(challenger.playerId, {
      type: 'challenge_updated',
      challenge: { ...challenge },
    });
    this.sendToPlayer(target.playerId, {
      type: 'challenge_updated',
      challenge: { ...challenge },
    });

    const assignment = resolveColors(challenge.colorPreference, 'random');
    const whitePlayer = assignment.a === 'w' ? challenger : target;
    const blackPlayer = assignment.a === 'w' ? target : challenger;

    const game = this.createStartedGame({
      mode: 'direct',
      timeControl: challenge.timeControl,
      rated: challenge.rated,
      white: this.makeParticipant(whitePlayer, 'w'),
      black: this.makeParticipant(blackPlayer, 'b'),
    });

    return this.serializeGame(game);
  }

  public declineChallenge(playerId: string, challengeId: string): Challenge {
    const challenge = this.challenges.get(challengeId);
    if (!challenge || challenge.status !== 'pending') {
      throw new GameActionError('CHALLENGE_NOT_FOUND', 'Challenge is no longer active');
    }
    if (challenge.toPlayerId !== playerId) {
      throw new GameActionError('FORBIDDEN', 'Only the challenged player can decline');
    }
    challenge.status = 'declined';
    this.sendToPlayer(challenge.fromPlayerId, {
      type: 'challenge_updated',
      challenge: { ...challenge },
    });
    this.sendToPlayer(playerId, {
      type: 'challenge_updated',
      challenge: { ...challenge },
    });
    return { ...challenge };
  }

  public cancelChallenge(playerId: string, challengeId: string): Challenge {
    const challenge = this.challenges.get(challengeId);
    if (!challenge || challenge.status !== 'pending') {
      throw new GameActionError('CHALLENGE_NOT_FOUND', 'Challenge is no longer active');
    }
    if (challenge.fromPlayerId !== playerId) {
      throw new GameActionError('FORBIDDEN', 'Only the challenger can cancel');
    }
    challenge.status = 'cancelled';
    if (challenge.toPlayerId) {
      this.sendToPlayer(challenge.toPlayerId, {
        type: 'challenge_updated',
        challenge: { ...challenge },
      });
    }
    this.sendToPlayer(playerId, {
      type: 'challenge_updated',
      challenge: { ...challenge },
    });
    return { ...challenge };
  }

  public createPrivateRoom(
    hostPlayerId: string,
    timeControlInput: TimeControlInput,
    colorPreference: ColorPreference = 'random',
    rated = false
  ): { game: GameSnapshot; roomCode: string; sharePath: string } {
    const host = this.requirePlayer(hostPlayerId);
    this.ensureNotInActiveGame(host);
    this.removeSeekForPlayer(hostPlayerId, true);

    const timeControl = resolveTimeControl(timeControlInput);
    const roomCode = this.generateUniqueRoomCode();
    const gameId = makeShortId('gm');
    const now = this.now();
    const chess = new Chess();

    const hostColor: PlayerColor =
      colorPreference === 'w' ? 'w' : colorPreference === 'b' ? 'b' : Math.random() < 0.5 ? 'w' : 'b';
    const hostSeat = this.makeParticipant(host, hostColor);

    const game: InternalGame = {
      gameId,
      roomCode,
      mode: 'private',
      status: 'waiting',
      rated: timeControl.untimed ? false : rated,
      timeControl,
      chess,
      initialFen: chess.fen(),
      white: hostColor === 'w' ? hostSeat : null,
      black: hostColor === 'b' ? hostSeat : null,
      hostColorPreference: colorPreference,
      moveHistory: [],
      clock: this.createInitialClock(timeControl, 'private', now),
      drawOffer: null,
      rematchOffer: null,
      result: null,
      spectators: new Map(),
      chat: [],
      botThinking: false,
      botId: null,
      createdAt: now,
      startedAt: null,
      endedAt: null,
      version: 1,
      lastClockBroadcastAt: now,
      turnStartedAt: now,
      rematchGameId: null,
    };
    game.clock.running = false;
    game.clock.firstMoveGraceEndsAt = null;

    this.games.set(gameId, game);
    this.roomCodeToGameId.set(roomCode, gameId);
    host.currentGameId = gameId;

    const snapshot = this.serializeGame(game);
    const sharePath = `/play?room=${roomCode}`;
    this.sendToPlayer(hostPlayerId, {
      type: 'room_created',
      game: snapshot,
      roomCode,
      sharePath,
    });
    this.emitPresenceUpdate();

    return { game: snapshot, roomCode, sharePath };
  }

  public joinRoomByCode(playerId: string, rawCode: string): GameSnapshot {
    const code = sanitizeText(rawCode, 12).toUpperCase();
    const gameId = this.roomCodeToGameId.get(code);
    if (!gameId) {
      throw new GameActionError('ROOM_NOT_FOUND', `No room found with code "${code}"`);
    }

    const game = this.games.get(gameId);
    if (!game) {
      throw new GameActionError('ROOM_NOT_FOUND', `Room "${code}" is no longer available`);
    }

    // Rejoin if already seated
    if (game.white?.id === playerId || game.black?.id === playerId) {
      return this.joinGame(gameId, playerId, false).game;
    }

    if (game.status !== 'waiting') {
      throw new GameActionError('ROOM_FULL', 'That room has already started');
    }

    const joiner = this.requirePlayer(playerId);
    this.ensureNotInActiveGame(joiner);
    this.removeSeekForPlayer(playerId, false);

    const now = this.now();
    if (!game.white) {
      game.white = this.makeParticipant(joiner, 'w');
    } else if (!game.black) {
      game.black = this.makeParticipant(joiner, 'b');
    } else {
      throw new GameActionError('ROOM_FULL', 'That room is already full');
    }

    if (!game.white || !game.black) {
      throw new GameActionError('ROOM_FULL', 'Room seats could not be initialized');
    }
    const whiteSeat = game.white;
    const blackSeat = game.black;

    game.status = 'active';
    game.startedAt = now;
    game.clock = this.createInitialClock(game.timeControl, 'private', now);
    game.lastClockBroadcastAt = now;
    game.turnStartedAt = now;
    game.version += 1;
    joiner.currentGameId = gameId;

    this.appendSystemChat(
      game,
      `${joiner.displayName} joined room ${code}. ${whiteSeat.displayName} (White) vs ${blackSeat.displayName} (Black).`
    );

    const snapshot = this.serializeGame(game);
    this.sendToPlayer(whiteSeat.id, {
      type: 'game_started',
      game: snapshot,
      yourColor: 'w',
    });
    this.sendToPlayer(blackSeat.id, {
      type: 'game_started',
      game: snapshot,
      yourColor: 'b',
    });

    this.emitSeekListUpdate();
    this.emitPresenceUpdate();
    return snapshot;
  }

  /* ------------------------------------------------------------------------ */
  /* Unified Bot Game Creation                                                */
  /* ------------------------------------------------------------------------ */

  public createBotGame(
    playerId: string,
    botId: string,
    timeControlInput: TimeControlInput,
    colorPreference: ColorPreference = 'w'
  ): GameSnapshot {
    const player = this.requirePlayer(playerId);
    this.ensureNotInActiveGame(player);

    const bot = getBotById(botId);
    if (!bot) {
      throw new GameActionError('BOT_NOT_FOUND', `Unknown bot "${botId}"`);
    }

    const timeControl = resolveTimeControl(timeControlInput);
    const humanColor: PlayerColor =
      colorPreference === 'w' ? 'w' : colorPreference === 'b' ? 'b' : Math.random() < 0.5 ? 'w' : 'b';

    const white =
      humanColor === 'w'
        ? this.makeParticipant(player, 'w')
        : this.makeBotParticipant(bot, 'w');
    const black =
      humanColor === 'b'
        ? this.makeParticipant(player, 'b')
        : this.makeBotParticipant(bot, 'b');

    const game = this.createStartedGame({
      mode: 'bot',
      timeControl,
      rated: false,
      white,
      black,
      botId: bot.id,
    });

    return this.serializeGame(game);
  }

  private scheduleBotTurn(game: InternalGame): void {
    if (this.destroyed || game.status !== 'active' || game.mode !== 'bot' || !game.botId) return;
    const turn = game.chess.turn();
    const actor = turn === 'w' ? game.white : game.black;
    if (!actor || !actor.isBot || game.botThinking) return;

    const botId = game.botId;
    const expectedFen = game.chess.fen();
    const remainingTimeMs = game.clock.untimed
      ? undefined
      : turn === 'w'
        ? game.clock.whiteMs
        : game.clock.blackMs;
    const incrementMs = game.clock.untimed ? undefined : game.clock.incrementMs;

    game.botThinking = true;
    this.broadcastToGame(game, {
      type: 'bot_thinking',
      gameId: game.gameId,
      botId,
      thinking: true,
    });

    Promise.resolve()
      .then(() =>
        this.botMoveExecutor({
          fen: expectedFen,
          botId,
          remainingTimeMs,
          incrementMs,
        })
      )
      .then((result: BotMoveResult) => {
        if (this.destroyed) return;
        const current = this.games.get(game.gameId);
        if (!current || current.status !== 'active') return;
        current.botThinking = false;
        this.broadcastToGame(current, {
          type: 'bot_thinking',
          gameId: current.gameId,
          botId,
          thinking: false,
        });
        if (current.chess.fen() !== expectedFen || current.chess.turn() !== turn) {
          return;
        }
        try {
          this.applyMoveInternal(current, actor.id, {
            from: result.from,
            to: result.to,
            promotion: result.promotion,
          });
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          logger.error('multiplayer.bot_illegal_move', `Bot ${botId} produced rejected move: ${msg}`, {
            gameId: current.gameId,
            uci: result.uci,
          });
        }
      })
      .catch((err: unknown) => {
        if (this.destroyed) return;
        const current = this.games.get(game.gameId);
        if (!current) return;
        current.botThinking = false;
        this.broadcastToGame(current, {
          type: 'bot_thinking',
          gameId: current.gameId,
          botId,
          thinking: false,
        });
        const msg = err instanceof Error ? err.message : String(err);
        logger.error('multiplayer.bot_move_failed', `Bot ${botId} move failed: ${msg}`, {
          gameId: current.gameId,
        });
        this.broadcastToGame(current, {
          type: 'error',
          error: {
            code: 'BOT_MOVE_FAILED',
            message: `Bot engine failed to calculate a move: ${msg}`,
            gameId: current.gameId,
          },
        });
      });
  }

  /* ------------------------------------------------------------------------ */
  /* Game Joining, Moves, Clocks, Resign, Draw, Rematch, Chat                 */
  /* ------------------------------------------------------------------------ */

  public joinGame(
    gameId: string,
    playerId: string,
    asSpectator = false
  ): { game: GameSnapshot; yourColor: PlayerColor | 'spectator' } {
    const game = this.games.get(gameId);
    if (!game) {
      throw new GameActionError('GAME_NOT_FOUND', `Game "${gameId}" not found`, gameId);
    }
    const player = this.requirePlayer(playerId);

    let yourColor: PlayerColor | 'spectator' = 'spectator';
    if (!asSpectator && game.white?.id === playerId) {
      game.white.connected = true;
      player.currentGameId = gameId;
      yourColor = 'w';
    } else if (!asSpectator && game.black?.id === playerId) {
      game.black.connected = true;
      player.currentGameId = gameId;
      yourColor = 'b';
    } else {
      game.spectators.set(playerId, {
        playerId,
        displayName: player.displayName,
        handle: player.handle,
        joinedAt: this.now(),
      });
      if (!player.currentGameId) {
        player.currentGameId = gameId;
      }
      this.broadcastToGame(game, {
        type: 'spectator_update',
        gameId,
        spectators: Array.from(game.spectators.values()),
      });
    }

    const snapshot = this.serializeGame(game);
    this.sendToPlayer(playerId, {
      type: 'game_state',
      game: snapshot,
      yourColor,
    });
    return { game: snapshot, yourColor };
  }

  public leaveGame(gameId: string, playerId: string): void {
    const game = this.games.get(gameId);
    const player = this.players.get(playerId);
    if (!game) return;

    if (game.spectators.delete(playerId)) {
      if (player && player.currentGameId === gameId) {
        player.currentGameId = null;
      }
      this.broadcastToGame(game, {
        type: 'spectator_update',
        gameId,
        spectators: Array.from(game.spectators.values()),
      });
      this.emitPresenceUpdate();
      return;
    }

    // Seated players who leave a waiting room cancel it; finished games just clear currentGameId
    if (game.status === 'waiting' && (game.white?.id === playerId || game.black?.id === playerId)) {
      this.finishGame(game, {
        winner: 'none',
        reason: 'aborted',
        message: 'Room closed by host',
        endedAt: this.now(),
      }, 'aborted');
      return;
    }

    if (
      (game.status === 'finished' || game.status === 'aborted') &&
      player &&
      player.currentGameId === gameId
    ) {
      player.currentGameId = null;
      this.emitPresenceUpdate();
    }
  }

  private deductActiveClock(game: InternalGame, now: number): { elapsedMs: number; flaggedColor: PlayerColor | null } {
    if (game.status !== 'active' || game.clock.untimed || !game.clock.running || !game.clock.activeColor) {
      game.clock.lastUpdatedAt = now;
      return { elapsedMs: 0, flaggedColor: null };
    }

    const shouldDeduct = game.mode === 'bot' || game.moveHistory.length >= 2;
    const elapsedMs = Math.max(0, now - game.clock.lastUpdatedAt);
    game.clock.lastUpdatedAt = now;

    if (!shouldDeduct) {
      return { elapsedMs: 0, flaggedColor: null };
    }

    const active = game.clock.activeColor;
    if (active === 'w') {
      game.clock.whiteMs = Math.max(0, game.clock.whiteMs - elapsedMs);
      if (game.clock.whiteMs <= 0) {
        return { elapsedMs, flaggedColor: 'w' };
      }
    } else {
      game.clock.blackMs = Math.max(0, game.clock.blackMs - elapsedMs);
      if (game.clock.blackMs <= 0) {
        return { elapsedMs, flaggedColor: 'b' };
      }
    }
    return { elapsedMs, flaggedColor: null };
  }

  private resolveTimeout(game: InternalGame, flaggedColor: PlayerColor, now: number): void {
    const winnerColor: PlayerColor = flaggedColor === 'w' ? 'b' : 'w';
    const opponentHasMaterial = hasSufficientMatingMaterial(game.chess, winnerColor);

    if (!opponentHasMaterial) {
      this.finishGame(game, {
        winner: 'draw',
        reason: 'insufficient_material',
        message: `${flaggedColor === 'w' ? 'White' : 'Black'} ran out of time, draw by insufficient material`,
        endedAt: now,
      });
      return;
    }

    const loserName = flaggedColor === 'w' ? game.white?.displayName : game.black?.displayName;
    this.finishGame(game, {
      winner: winnerColor,
      reason: 'timeout',
      message: `${loserName ?? (flaggedColor === 'w' ? 'White' : 'Black')} ran out of time`,
      endedAt: now,
    });
  }

  public makeMove(gameId: string, playerId: string, move: MoveSubmission): MoveRecord {
    const game = this.games.get(gameId);
    if (!game) {
      throw new GameActionError('GAME_NOT_FOUND', `Game "${gameId}" not found`, gameId);
    }
    return this.applyMoveInternal(game, playerId, move);
  }

  private applyMoveInternal(
    game: InternalGame,
    actorId: string,
    submission: MoveSubmission
  ): MoveRecord {
    if (game.status !== 'active') {
      throw new GameActionError('GAME_NOT_ACTIVE', 'This game is no longer active', game.gameId);
    }

    const seatColor: PlayerColor | null =
      game.white?.id === actorId ? 'w' : game.black?.id === actorId ? 'b' : null;
    if (!seatColor) {
      throw new GameActionError('NOT_A_PLAYER', 'Only seated players can make moves', game.gameId);
    }

    const turn = game.chess.turn();
    if (seatColor !== turn) {
      throw new GameActionError('NOT_YOUR_TURN', 'It is not your turn to move', game.gameId);
    }

    const now = this.now();
    const shouldCountSpent =
      !game.clock.untimed && (game.mode === 'bot' || game.moveHistory.length >= 2);
    const totalSpentMs = shouldCountSpent ? Math.max(0, now - game.turnStartedAt) : 0;
    const { flaggedColor } = this.deductActiveClock(game, now);
    if (flaggedColor) {
      this.resolveTimeout(game, flaggedColor, now);
      throw new GameActionError('TIME_EXPIRED', 'Your clock has run out', game.gameId);
    }

    const from = typeof submission.from === 'string' ? submission.from.trim().toLowerCase() : '';
    const to = typeof submission.to === 'string' ? submission.to.trim().toLowerCase() : '';
    if (!SQUARE_REGEX.test(from) || !SQUARE_REGEX.test(to)) {
      throw new GameActionError('INVALID_SQUARE', 'Move squares must be valid algebraic coordinates (e.g. e2, e4)', game.gameId);
    }

    const rawPromotion = submission.promotion as string | undefined;
    if (rawPromotion !== undefined && !isPromotionPiece(rawPromotion)) {
      throw new GameActionError('INVALID_PROMOTION', 'Promotion piece must be one of q, r, b, n', game.gameId);
    }
    const promotion = rawPromotion;

    let executed;
    try {
      executed = game.chess.move({
        from: from as Square,
        to: to as Square,
        promotion,
      });
    } catch {
      throw new GameActionError(
        'ILLEGAL_MOVE',
        `Illegal move: ${from}${to}${promotion ?? ''}`,
        game.gameId
      );
    }

    if (!executed) {
      throw new GameActionError(
        'ILLEGAL_MOVE',
        `Illegal move: ${from}${to}${promotion ?? ''}`,
        game.gameId
      );
    }

    // Add increment strictly AFTER validating & applying the move
    let clockAfterMs = 0;
    if (!game.clock.untimed) {
      if (seatColor === 'w') {
        game.clock.whiteMs += game.clock.incrementMs;
        clockAfterMs = game.clock.whiteMs;
      } else {
        game.clock.blackMs += game.clock.incrementMs;
        clockAfterMs = game.clock.blackMs;
      }
      game.clock.activeColor = game.chess.turn();
      game.clock.lastUpdatedAt = now;
      if (game.mode === 'bot') {
        game.clock.firstMoveGraceEndsAt = null;
      } else if (game.moveHistory.length === 0) {
        // Ply 1 complete -> give Black first-move grace
        game.clock.firstMoveGraceEndsAt = now + this.firstMoveGraceMs;
      } else {
        // Ply 2+ complete -> normal clocks running
        game.clock.firstMoveGraceEndsAt = null;
      }
    }

    // Clear any stale draw offer after a move is played
    game.drawOffer = null;

    const ply = game.moveHistory.length + 1;
    const moveRecord: MoveRecord = {
      ply,
      moveNumber: Math.ceil(ply / 2),
      color: seatColor,
      san: executed.san,
      uci: `${executed.from}${executed.to}${executed.promotion ?? ''}`,
      from: executed.from,
      to: executed.to,
      promotion: executed.promotion as PromotionPiece | undefined,
      fen: game.chess.fen(),
      timestamp: now,
      spentMs: totalSpentMs,
      clockAfterMs,
      isCheck: game.chess.isCheck(),
      isCapture: executed.captured !== undefined,
    };

    game.moveHistory.push(moveRecord);
    game.version += 1;
    game.lastClockBroadcastAt = now;
    game.turnStartedAt = now;

    this.broadcastToGame(game, {
      type: 'move_made',
      gameId: game.gameId,
      move: { ...moveRecord },
      fen: moveRecord.fen,
      turn: game.chess.turn(),
      inCheck: moveRecord.isCheck,
      clock: { ...game.clock },
      pgn: game.chess.pgn(),
      version: game.version,
    });

    // Check chess.js terminal conditions
    if (game.chess.isCheckmate()) {
      const winnerName = seatColor === 'w' ? game.white?.displayName : game.black?.displayName;
      this.finishGame(game, {
        winner: seatColor,
        reason: 'checkmate',
        message: `Checkmate! ${winnerName ?? (seatColor === 'w' ? 'White' : 'Black')} wins`,
        endedAt: now,
      });
      return moveRecord;
    }

    if (game.chess.isStalemate()) {
      this.finishGame(game, {
        winner: 'draw',
        reason: 'stalemate',
        message: 'Draw by stalemate',
        endedAt: now,
      });
      return moveRecord;
    }

    if (game.chess.isThreefoldRepetition()) {
      this.finishGame(game, {
        winner: 'draw',
        reason: 'threefold_repetition',
        message: 'Draw by threefold repetition',
        endedAt: now,
      });
      return moveRecord;
    }

    if (game.chess.isInsufficientMaterial()) {
      this.finishGame(game, {
        winner: 'draw',
        reason: 'insufficient_material',
        message: 'Draw by insufficient material',
        endedAt: now,
      });
      return moveRecord;
    }

    if (game.chess.isDrawByFiftyMoves()) {
      this.finishGame(game, {
        winner: 'draw',
        reason: 'fifty_move_rule',
        message: 'Draw by fifty-move rule',
        endedAt: now,
      });
      return moveRecord;
    }

    // Trigger bot response if opponent is a bot
    if (game.mode === 'bot' && game.status === 'active') {
      this.scheduleBotTurn(game);
    }

    return moveRecord;
  }

  public resignGame(gameId: string, playerId: string): GameResult {
    const game = this.games.get(gameId);
    if (!game) {
      throw new GameActionError('GAME_NOT_FOUND', `Game "${gameId}" not found`, gameId);
    }
    if (game.status !== 'active') {
      throw new GameActionError('GAME_NOT_ACTIVE', 'Cannot resign a finished game', gameId);
    }
    const color: PlayerColor | null =
      game.white?.id === playerId ? 'w' : game.black?.id === playerId ? 'b' : null;
    if (!color) {
      throw new GameActionError('NOT_A_PLAYER', 'Only seated players can resign', gameId);
    }

    const winner: PlayerColor = color === 'w' ? 'b' : 'w';
    const resigningName = color === 'w' ? game.white?.displayName : game.black?.displayName;
    return this.finishGame(game, {
      winner,
      reason: 'resignation',
      message: `${resigningName ?? (color === 'w' ? 'White' : 'Black')} resigned`,
      endedAt: this.now(),
    });
  }

  public abortGame(gameId: string, playerId: string): GameResult {
    const game = this.games.get(gameId);
    if (!game) {
      throw new GameActionError('GAME_NOT_FOUND', `Game "${gameId}" not found`, gameId);
    }
    const isPlayer = game.white?.id === playerId || game.black?.id === playerId;
    if (!isPlayer) {
      throw new GameActionError('NOT_A_PLAYER', 'Only seated players can abort', gameId);
    }
    if (game.status === 'finished' || game.status === 'aborted') {
      throw new GameActionError('GAME_ALREADY_ENDED', 'Game has already ended', gameId);
    }
    if (game.status === 'active' && game.moveHistory.length >= 2) {
      throw new GameActionError(
        'CANNOT_ABORT',
        'Games cannot be aborted after both players have moved; resign instead',
        gameId
      );
    }

    return this.finishGame(
      game,
      {
        winner: 'none',
        reason: 'aborted',
        message: 'Game aborted',
        endedAt: this.now(),
      },
      'aborted'
    );
  }

  public offerDraw(gameId: string, playerId: string): DrawOfferState {
    const game = this.games.get(gameId);
    if (!game) {
      throw new GameActionError('GAME_NOT_FOUND', `Game "${gameId}" not found`, gameId);
    }
    if (game.status !== 'active') {
      throw new GameActionError('GAME_NOT_ACTIVE', 'Cannot offer a draw right now', gameId);
    }
    const color: PlayerColor | null =
      game.white?.id === playerId ? 'w' : game.black?.id === playerId ? 'b' : null;
    if (!color) {
      throw new GameActionError('NOT_A_PLAYER', 'Only seated players can offer a draw', gameId);
    }

    const offer: DrawOfferState = { offeredBy: color, createdAt: this.now() };
    game.drawOffer = offer;
    game.version += 1;

    this.broadcastToGame(game, {
      type: 'draw_offered',
      gameId,
      drawOffer: { ...offer },
    });

    // Against bots, auto-decline draw politely unless opponent already offered
    if (game.mode === 'bot') {
      const botColor: PlayerColor = color === 'w' ? 'b' : 'w';
      game.drawOffer = null;
      this.broadcastToGame(game, {
        type: 'draw_declined',
        gameId,
        by: botColor,
      });
      this.appendSystemChat(game, 'The bot politely declined the draw offer.');
    }

    return offer;
  }

  public respondDraw(gameId: string, playerId: string, accept: boolean): GameResult | null {
    const game = this.games.get(gameId);
    if (!game) {
      throw new GameActionError('GAME_NOT_FOUND', `Game "${gameId}" not found`, gameId);
    }
    if (game.status !== 'active') {
      throw new GameActionError('GAME_NOT_ACTIVE', 'Game is no longer active', gameId);
    }
    const color: PlayerColor | null =
      game.white?.id === playerId ? 'w' : game.black?.id === playerId ? 'b' : null;
    if (!color) {
      throw new GameActionError('NOT_A_PLAYER', 'Only seated players can respond to a draw offer', gameId);
    }
    if (!game.drawOffer || game.drawOffer.offeredBy === color) {
      throw new GameActionError('NO_DRAW_OFFER', 'There is no pending draw offer from your opponent', gameId);
    }

    game.drawOffer = null;
    game.version += 1;

    if (!accept) {
      this.broadcastToGame(game, {
        type: 'draw_declined',
        gameId,
        by: color,
      });
      return null;
    }

    return this.finishGame(game, {
      winner: 'draw',
      reason: 'agreement',
      message: 'Game drawn by mutual agreement',
      endedAt: this.now(),
    });
  }

  public offerRematch(gameId: string, playerId: string, swapColors = true): RematchOfferState | GameSnapshot {
    const game = this.games.get(gameId);
    if (!game) {
      throw new GameActionError('GAME_NOT_FOUND', `Game "${gameId}" not found`, gameId);
    }
    if (game.status !== 'finished' && game.status !== 'aborted') {
      throw new GameActionError('GAME_STILL_ACTIVE', 'Finish the current game before requesting a rematch', gameId);
    }
    const color: PlayerColor | null =
      game.white?.id === playerId ? 'w' : game.black?.id === playerId ? 'b' : null;
    if (!color) {
      throw new GameActionError('NOT_A_PLAYER', 'Only participants can request a rematch', gameId);
    }

    // Immediate rematch in bot games
    if (game.mode === 'bot' && game.botId) {
      const nextColor: ColorPreference = swapColors ? (color === 'w' ? 'b' : 'w') : color;
      return this.startRematchGame(game, nextColor === 'w' ? playerId : `bot:${game.botId}`, nextColor === 'b' ? playerId : `bot:${game.botId}`);
    }

    // If opponent already offered, accept automatically
    if (game.rematchOffer && game.rematchOffer.offeredBy !== color) {
      return this.acceptRematchInternal(game);
    }

    const offer: RematchOfferState = {
      offeredBy: color,
      createdAt: this.now(),
      swapColors,
    };
    game.rematchOffer = offer;
    game.version += 1;

    this.broadcastToGame(game, {
      type: 'rematch_offered',
      gameId,
      rematchOffer: { ...offer },
    });
    return offer;
  }

  public respondRematch(
    gameId: string,
    playerId: string,
    accept: boolean
  ): GameSnapshot | null {
    const game = this.games.get(gameId);
    if (!game) {
      throw new GameActionError('GAME_NOT_FOUND', `Game "${gameId}" not found`, gameId);
    }
    const color: PlayerColor | null =
      game.white?.id === playerId ? 'w' : game.black?.id === playerId ? 'b' : null;
    if (!color) {
      throw new GameActionError('NOT_A_PLAYER', 'Only participants can respond to a rematch', gameId);
    }
    if (!game.rematchOffer || game.rematchOffer.offeredBy === color) {
      throw new GameActionError('NO_REMATCH_OFFER', 'There is no pending rematch offer from your opponent', gameId);
    }

    if (!accept) {
      game.rematchOffer = null;
      game.version += 1;
      this.broadcastToGame(game, {
        type: 'rematch_declined',
        gameId,
        by: color,
      });
      return null;
    }

    return this.acceptRematchInternal(game);
  }

  private acceptRematchInternal(game: InternalGame): GameSnapshot {
    const swap = game.rematchOffer?.swapColors ?? true;
    game.rematchOffer = null;
    const prevWhiteId = game.white?.id;
    const prevBlackId = game.black?.id;
    if (!prevWhiteId || !prevBlackId) {
      throw new GameActionError('OPPONENT_MISSING', 'Cannot start rematch without both players', game.gameId);
    }
    const nextWhiteId = swap ? prevBlackId : prevWhiteId;
    const nextBlackId = swap ? prevWhiteId : prevBlackId;
    return this.startRematchGame(game, nextWhiteId, nextBlackId);
  }

  private startRematchGame(
    prevGame: InternalGame,
    nextWhiteId: string,
    nextBlackId: string
  ): GameSnapshot {
    const makeSeat = (id: string, color: PlayerColor): GameParticipant => {
      if (id.startsWith('bot:')) {
        const bot = getBotById(id.slice(4));
        if (!bot) throw new GameActionError('BOT_NOT_FOUND', 'Bot profile no longer available');
        return this.makeBotParticipant(bot, color);
      }
      const p = this.requirePlayer(id);
      return this.makeParticipant(p, color);
    };

    const nextGame = this.createStartedGame({
      mode: prevGame.mode,
      timeControl: prevGame.timeControl,
      rated: prevGame.rated,
      white: makeSeat(nextWhiteId, 'w'),
      black: makeSeat(nextBlackId, 'b'),
      botId: prevGame.botId,
      eventType: 'rematch_started',
      previousGameId: prevGame.gameId,
    });
    prevGame.rematchGameId = nextGame.gameId;
    return this.serializeGame(nextGame);
  }

  public sendChat(gameId: string, playerId: string, rawText: string): ChatMessage {
    const game = this.games.get(gameId);
    if (!game) {
      throw new GameActionError('GAME_NOT_FOUND', `Game "${gameId}" not found`, gameId);
    }
    const player = this.requirePlayer(playerId);
    const text = sanitizeText(rawText, this.maxChatLength);
    if (!text) {
      throw new GameActionError('EMPTY_CHAT', 'Chat message cannot be empty', gameId);
    }

    const senderRole =
      game.white?.id === playerId
        ? 'white'
        : game.black?.id === playerId
          ? 'black'
          : 'spectator';

    const message: ChatMessage = {
      id: makeShortId('msg'),
      gameId,
      senderId: player.playerId,
      senderName: player.displayName,
      senderRole,
      text,
      timestamp: this.now(),
    };

    game.chat.push(message);
    if (game.chat.length > this.maxChatHistory) {
      game.chat.splice(0, game.chat.length - this.maxChatHistory);
    }
    game.version += 1;

    this.broadcastToGame(game, {
      type: 'chat_message',
      gameId,
      message: { ...message },
    });
    return message;
  }

  private appendSystemChat(game: InternalGame, text: string): void {
    const message: ChatMessage = {
      id: makeShortId('sys'),
      gameId: game.gameId,
      senderId: 'system',
      senderName: 'Clubhouse',
      senderRole: 'system',
      text,
      timestamp: this.now(),
    };
    game.chat.push(message);
    if (game.chat.length > this.maxChatHistory) {
      game.chat.splice(0, game.chat.length - this.maxChatHistory);
    }
  }

  private finishGame(
    game: InternalGame,
    baseResult: GameResult,
    terminalStatus: 'finished' | 'aborted' = 'finished'
  ): GameResult {
    const finalResult: GameResult = { ...baseResult };

    if (
      terminalStatus === 'finished' &&
      game.rated &&
      game.white &&
      game.black &&
      !game.white.isBot &&
      !game.black.isBot &&
      finalResult.winner !== 'none'
    ) {
      const wp = this.players.get(game.white.id);
      const bp = this.players.get(game.black.id);
      if (wp && bp) {
        const whiteScore: 1 | 0.5 | 0 =
          finalResult.winner === 'w' ? 1 : finalResult.winner === 'b' ? 0 : 0.5;
        const deltas = computeEloChanges(
          wp.rating,
          bp.rating,
          whiteScore,
          wp.gamesPlayed,
          bp.gamesPlayed
        );
        wp.rating = Math.max(100, wp.rating + deltas.white);
        bp.rating = Math.max(100, bp.rating + deltas.black);
        wp.gamesPlayed += 1;
        bp.gamesPlayed += 1;
        game.white.rating = wp.rating;
        game.black.rating = bp.rating;
        finalResult.ratingChanges = deltas;
      }
    }

    game.status = terminalStatus;
    game.clock.running = false;
    game.clock.activeColor = null;
    game.clock.firstMoveGraceEndsAt = null;
    game.drawOffer = null;
    game.botThinking = false;
    game.result = finalResult;
    game.endedAt = finalResult.endedAt;
    game.version += 1;

    if (game.white && !game.white.isBot) {
      const wp = this.players.get(game.white.id);
      if (wp && wp.currentGameId === game.gameId) wp.currentGameId = null;
    }
    if (game.black && !game.black.isBot) {
      const bp = this.players.get(game.black.id);
      if (bp && bp.currentGameId === game.gameId) bp.currentGameId = null;
    }

    if (game.roomCode) {
      this.roomCodeToGameId.delete(game.roomCode);
    }

    this.appendSystemChat(game, finalResult.message);
    const snapshot = this.serializeGame(game);

    this.broadcastToGame(game, {
      type: 'game_over',
      gameId: game.gameId,
      result: finalResult,
      game: snapshot,
    });
    this.emitPresenceUpdate();
    return finalResult;
  }

  /* ------------------------------------------------------------------------ */
  /* Periodic Clock & Expiry Sweep                                            */
  /* ------------------------------------------------------------------------ */

  public tick(now: number = this.now()): void {
    // Expire stale direct challenges
    for (const challenge of this.challenges.values()) {
      if (challenge.status === 'pending' && now >= challenge.expiresAt) {
        challenge.status = 'expired';
        this.sendToPlayer(challenge.fromPlayerId, {
          type: 'challenge_updated',
          challenge: { ...challenge },
        });
        if (challenge.toPlayerId) {
          this.sendToPlayer(challenge.toPlayerId, {
            type: 'challenge_updated',
            challenge: { ...challenge },
          });
        }
      }
    }

    for (const game of this.games.values()) {
      if (game.status !== 'active' || game.clock.untimed || !game.clock.running) {
        continue;
      }

      // First-move grace abort for human games
      if (
        game.mode !== 'bot' &&
        game.moveHistory.length < 2 &&
        game.clock.firstMoveGraceEndsAt !== null
      ) {
        if (now >= game.clock.firstMoveGraceEndsAt) {
          const waitingColor = game.chess.turn();
          this.finishGame(
            game,
            {
              winner: 'none',
              reason: 'aborted',
              message: `${waitingColor === 'w' ? 'White' : 'Black'} did not make a first move in time — game aborted`,
              endedAt: now,
            },
            'aborted'
          );
          continue;
        }
        game.clock.lastUpdatedAt = now;
        continue;
      }

      const { flaggedColor } = this.deductActiveClock(game, now);
      if (flaggedColor) {
        this.resolveTimeout(game, flaggedColor, now);
        continue;
      }

      if (now - game.lastClockBroadcastAt >= this.clockSyncIntervalMs) {
        game.lastClockBroadcastAt = now;
        this.broadcastToGame(game, {
          type: 'clock_sync',
          gameId: game.gameId,
          clock: { ...game.clock },
          serverTime: now,
        });
      }
    }
  }

  /* ------------------------------------------------------------------------ */
  /* WebSocket Message Dispatch                                               */
  /* ------------------------------------------------------------------------ */

  public handleSocketConnection(socket: ClientSocket): void {
    const player = this.registerPlayer(socket);
    this.sendToSocket(socket, {
      type: 'welcome',
      player,
      presence: this.getPresenceSnapshot(),
      bots: listBots(),
      timeControls: listTimeControls(true),
      activeGameIds: this.getActiveGamesList().map((g) => g.gameId),
      serverTime: this.now(),
    });
  }

  public handleRawMessage(socket: ClientSocket, raw: string): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      this.sendToSocket(socket, {
        type: 'error',
        error: { code: 'INVALID_JSON', message: 'Message must be valid JSON' },
      });
      return;
    }

    if (typeof parsed !== 'object' || parsed === null || typeof (parsed as { type?: unknown }).type !== 'string') {
      this.sendToSocket(socket, {
        type: 'error',
        error: { code: 'INVALID_MESSAGE', message: 'Message must be an object with a string type' },
      });
      return;
    }

    this.handleMessage(socket, parsed as ClientMessage);
  }

  public handleMessage(socket: ClientSocket, message: ClientMessage): void {
    const requestId = 'requestId' in message ? message.requestId : undefined;
    try {
      if (message.type === 'ping') {
        this.sendToSocket(socket, {
          type: 'pong',
          clientTime: message.clientTime,
          serverTime: this.now(),
        });
        return;
      }

      if (message.type === 'hello') {
        const player = this.registerPlayer(socket, {
          playerId: message.playerId,
          displayName: message.displayName,
          handle: message.handle,
          rating: message.rating,
        });
        this.sendToSocket(socket, {
          type: 'welcome',
          player,
          presence: this.getPresenceSnapshot(),
          bots: listBots(),
          timeControls: listTimeControls(true),
          activeGameIds: this.getActiveGamesList().map((g) => g.gameId),
          serverTime: this.now(),
        });
        // If reconnecting into an existing active game, resend its full snapshot
        if (player.currentGameId) {
          const game = this.games.get(player.currentGameId);
          if (game) {
            const yourColor: PlayerColor | 'spectator' =
              game.white?.id === player.playerId
                ? 'w'
                : game.black?.id === player.playerId
                  ? 'b'
                  : 'spectator';
            this.sendToSocket(socket, {
              type: 'game_state',
              game: this.serializeGame(game),
              yourColor,
            });
          }
        }
        return;
      }

      let playerId = this.socketToPlayerId.get(socket);
      if (!playerId) {
        playerId = this.registerPlayer(socket).playerId;
      }
      const player = this.players.get(playerId);
      if (player) player.lastActiveAt = this.now();

      switch (message.type) {
        case 'update_profile':
          this.updatePlayerProfile(playerId, {
            displayName: message.displayName,
            handle: message.handle,
          });
          break;
        case 'list_lobby':
          this.sendToSocket(socket, {
            type: 'lobby_state',
            presence: this.getPresenceSnapshot(),
            pendingChallenges: this.getPendingChallengesForPlayer(playerId),
          });
          break;
        case 'queue_join':
          this.joinQueue(
            playerId,
            message.timeControl,
            message.colorPreference ?? 'random',
            message.rated ?? true,
            message.asOpenSeek ?? false
          );
          break;
        case 'queue_leave':
          this.leaveQueue(playerId);
          break;
        case 'seek_create':
          this.joinQueue(
            playerId,
            message.timeControl,
            message.colorPreference ?? 'random',
            message.rated ?? true,
            true
          );
          break;
        case 'seek_accept':
          this.acceptSeek(playerId, message.seekId);
          break;
        case 'seek_cancel':
          this.cancelSeek(playerId, message.seekId);
          break;
        case 'challenge_create':
          this.createChallenge(
            playerId,
            message.toPlayerId,
            message.timeControl,
            message.colorPreference ?? 'random',
            message.rated ?? true
          );
          break;
        case 'challenge_accept':
          this.acceptChallenge(playerId, message.challengeId);
          break;
        case 'challenge_decline':
          this.declineChallenge(playerId, message.challengeId);
          break;
        case 'challenge_cancel':
          this.cancelChallenge(playerId, message.challengeId);
          break;
        case 'room_create':
          this.createPrivateRoom(
            playerId,
            message.timeControl,
            message.colorPreference ?? 'random',
            message.rated ?? false
          );
          break;
        case 'room_join':
          this.joinRoomByCode(playerId, message.roomCode);
          break;
        case 'bot_game_create':
          this.createBotGame(
            playerId,
            message.botId,
            message.timeControl,
            message.colorPreference ?? 'w'
          );
          break;
        case 'game_join':
          this.joinGame(message.gameId, playerId, message.asSpectator ?? false);
          break;
        case 'game_leave':
          this.leaveGame(message.gameId, playerId);
          break;
        case 'move_make':
          this.makeMove(message.gameId, playerId, {
            from: message.from,
            to: message.to,
            promotion: message.promotion as PromotionPiece | undefined,
          });
          break;
        case 'game_resign':
          this.resignGame(message.gameId, playerId);
          break;
        case 'game_abort':
          this.abortGame(message.gameId, playerId);
          break;
        case 'draw_offer':
          this.offerDraw(message.gameId, playerId);
          break;
        case 'draw_respond':
          this.respondDraw(message.gameId, playerId, message.accept);
          break;
        case 'rematch_offer':
          this.offerRematch(message.gameId, playerId, message.swapColors ?? true);
          break;
        case 'rematch_respond':
          this.respondRematch(message.gameId, playerId, message.accept);
          break;
        case 'chat_send':
          this.sendChat(message.gameId, playerId, message.text);
          break;
        default: {
          this.sendToSocket(socket, {
            type: 'error',
            error: {
              code: 'UNKNOWN_MESSAGE_TYPE',
              message: `Unsupported message type`,
              requestId,
            },
          });
        }
      }
    } catch (err: unknown) {
      if (err instanceof GameActionError || err instanceof TimeControlValidationError) {
        this.sendToSocket(socket, {
          type: 'error',
          error: {
            code: err.code,
            message: err.message,
            gameId: err instanceof GameActionError ? err.gameId : undefined,
            requestId,
          },
        });
        return;
      }
      const msg = err instanceof Error ? err.message : String(err);
      logger.error('multiplayer.ws_error', `Unhandled WebSocket message error: ${msg}`);
      this.sendToSocket(socket, {
        type: 'error',
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Server failed to process multiplayer action',
          requestId,
        },
      });
    }
  }
}

export const gameManager = new GameManager();

export function attachWebSocketServer(
  httpServer: http.Server,
  options: AttachWebSocketOptions = {}
): WebSocketServer {
  // Loaded lazily so unit tests importing GameManager can run even before ws is installed.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const wsModule = require('ws') as typeof import('ws');
  const manager = options.manager ?? gameManager;
  const wsPath = options.path ?? '/ws';

  const wss = new wsModule.WebSocketServer({
    noServer: true,
    maxPayload: MAX_WS_PAYLOAD_BYTES,
  });

  const upgradeListener = (
    req: http.IncomingMessage,
    socket: Duplex,
    head: Buffer
  ): void => {
    let pathname = '/';
    try {
      pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    } catch {
      pathname = '/';
    }

    if (pathname === wsPath) {
      wss.handleUpgrade(req, socket, head, (ws: WebSocket) => {
        wss.emit('connection', ws, req);
      });
      return;
    }

    if (options.onUnhandledUpgrade) {
      void Promise.resolve(options.onUnhandledUpgrade(req, socket, head)).catch(
        (err: unknown) => {
          const msg = err instanceof Error ? err.message : String(err);
          logger.warn(
            'multiplayer.upgrade_error',
            `Unhandled WebSocket upgrade delegation failed for ${pathname}: ${msg}`
          );
          if (!socket.destroyed) {
            socket.destroy();
          }
        }
      );
    }
  };

  httpServer.on('upgrade', upgradeListener);
  manager.startClockSweep();

  wss.on('connection', (socket: WebSocket) => {
    manager.handleSocketConnection(socket);

    socket.on('message', (data: RawData) => {
      manager.handleRawMessage(socket, rawDataToString(data));
    });

    socket.on('close', () => {
      manager.unregisterSocket(socket);
    });

    socket.on('error', (err: Error) => {
      logger.warn('multiplayer.socket_error', `WebSocket client error: ${err.message}`);
      manager.unregisterSocket(socket);
    });
  });

  wss.on('close', () => {
    httpServer.off('upgrade', upgradeListener);
    manager.stopClockSweep();
  });

  logger.info('multiplayer.ws_attached', `Multiplayer WebSocket server attached at ${wsPath} (noServer upgrade router)`);
  return wss;
}

export { shutdownBotEngine };
