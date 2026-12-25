export type PlayerColor = 'w' | 'b';
export type ColorPreference = 'w' | 'b' | 'random';
export type PlayerStatus = 'idle' | 'queued' | 'playing' | 'spectating';
export type GameMode = 'matchmaking' | 'seek' | 'direct' | 'private' | 'bot';
export type GameStatus = 'waiting' | 'active' | 'finished' | 'aborted';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export type TimeControlCategory = 'bullet' | 'blitz' | 'rapid' | 'extended' | 'custom';

export interface TimeControl {
  id: string;
  label: string;
  category: TimeControlCategory;
  baseSeconds: number;
  incrementSeconds: number;
  untimed?: boolean;
  description?: string;
}

export interface PlayerSummary {
  playerId: string;
  displayName: string;
  handle: string;
  isGuest: boolean;
  rating: number;
  provisional: boolean;
  status: PlayerStatus;
  currentGameId: string | null;
  gamesPlayed: number;
  connectedAt: number;
  lastActiveAt: number;
}

export interface OpenSeek {
  seekId: string;
  playerId: string;
  displayName: string;
  handle: string;
  rating: number;
  timeControl: TimeControl;
  colorPreference: ColorPreference;
  rated: boolean;
  createdAt: number;
}

export type ChallengeStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired';

export interface Challenge {
  challengeId: string;
  fromPlayerId: string;
  fromDisplayName: string;
  fromRating: number;
  toPlayerId: string | null;
  roomCode: string | null;
  timeControl: TimeControl;
  colorPreference: ColorPreference;
  rated: boolean;
  createdAt: number;
  expiresAt: number;
  status: ChallengeStatus;
}

export type BotTier =
  | 'beginner'
  | 'casual'
  | 'club'
  | 'advanced'
  | 'master'
  | 'grandmaster'
  | 'engine'
  | 'max';

export interface BotEngineConfig {
  /** Whether to activate Stockfish UCI_LimitStrength + UCI_Elo (valid only for 1320..3190). */
  useUciElo: boolean;
  /** Target UCI_Elo value when useUciElo is true (strictly within [1320, 3190]). */
  uciElo: number | null;
  /** Stockfish Skill Level (0..20). Used directly when useUciElo is false. */
  skillLevel: number;
  /** Hard search depth cap, or null for uncapped depth (bounded by movetime/clock). */
  depthCap: number | null;
  /** Target thinking time per move in milliseconds (scaled down under low clock). */
  movetimeMs: number;
  /** MultiPV count used for candidate sampling on human-calibrated tiers. */
  multiPv: number;
  /** Probability [0..1] of intentionally selecting a weak/blundering move. */
  blunderRate: number;
  /** Probability [0..1] of selecting a random legal move (very low-Elo bots only). */
  randomMoveRate: number;
  /** Number of top MultiPV candidates eligible for softmax sampling. */
  randomTopK: number;
  /** Softmax temperature in centipawns (0 means deterministic best move). */
  temperatureCp: number;
  /** Upper centipawn loss cap when injecting a controlled blunder. */
  maxBlunderCpLoss: number;
  /** Requested search threads (clamped at runtime to host hardware concurrency). */
  threads: number;
  /** Requested transposition table hash size in MB (clamped at runtime). */
  hashMb: number;
}

export interface BotProfile {
  id: string;
  name: string;
  title: string | null;
  /** Numeric Elo rating, or null for the theoretical uncapped Max tier. */
  elo: number | null;
  /** Short badge text such as "500" or "MAX". */
  eloLabel: string;
  /** Secondary descriptor such as "Beginner" or "Uncapped". */
  ratingBadge: string;
  tier: BotTier;
  /** True only for the uncapped full-strength Overdrive tier. */
  isTheoreticalMax: boolean;
  initials: string;
  accentColor: string;
  secondaryColor: string;
  playstyle: string;
  openingTendencies: string[];
  bio: string;
  engineNotes: string;
  engine: BotEngineConfig;
}

export interface GameParticipant {
  id: string;
  displayName: string;
  handle: string;
  rating: number;
  isBot: boolean;
  botId?: string;
  botEloLabel?: string;
  botTitle?: string | null;
  accentColor?: string;
  connected: boolean;
  color: PlayerColor;
}

export interface ClockState {
  whiteMs: number;
  blackMs: number;
  activeColor: PlayerColor | null;
  running: boolean;
  lastUpdatedAt: number;
  baseMs: number;
  incrementMs: number;
  untimed: boolean;
  firstMoveGraceEndsAt: number | null;
}

export interface MoveRecord {
  ply: number;
  moveNumber: number;
  color: PlayerColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: PromotionPiece;
  fen: string;
  timestamp: number;
  spentMs: number;
  clockAfterMs: number;
  isCheck: boolean;
  isCapture: boolean;
}

export type ChatSenderRole = 'white' | 'black' | 'spectator' | 'system' | 'bot';

export interface ChatMessage {
  id: string;
  gameId: string;
  senderId: string;
  senderName: string;
  senderRole: ChatSenderRole;
  text: string;
  timestamp: number;
}

export type GameEndReason =
  | 'checkmate'
  | 'timeout'
  | 'resignation'
  | 'agreement'
  | 'stalemate'
  | 'threefold_repetition'
  | 'insufficient_material'
  | 'fifty_move_rule'
  | 'aborted'
  | 'disconnect_forfeit';

export interface GameResult {
  winner: PlayerColor | 'draw' | 'none';
  reason: GameEndReason;
  message: string;
  endedAt: number;
  ratingChanges?: {
    white: number;
    black: number;
  };
}

export interface DrawOfferState {
  offeredBy: PlayerColor;
  createdAt: number;
}

export interface RematchOfferState {
  offeredBy: PlayerColor;
  createdAt: number;
  swapColors: boolean;
}

export interface SpectatorInfo {
  playerId: string;
  displayName: string;
  handle: string;
  joinedAt: number;
}

export interface GameSnapshot {
  gameId: string;
  roomCode: string | null;
  mode: GameMode;
  status: GameStatus;
  rated: boolean;
  timeControl: TimeControl;
  white: GameParticipant | null;
  black: GameParticipant | null;
  fen: string;
  initialFen: string;
  pgn: string;
  turn: PlayerColor;
  inCheck: boolean;
  moveHistory: MoveRecord[];
  clock: ClockState;
  drawOffer: DrawOfferState | null;
  rematchOffer: RematchOfferState | null;
  result: GameResult | null;
  spectators: SpectatorInfo[];
  chat: ChatMessage[];
  botThinking: boolean;
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  version: number;
}

export interface GameListItem {
  gameId: string;
  roomCode: string | null;
  mode: GameMode;
  status: GameStatus;
  rated: boolean;
  timeControl: TimeControl;
  whiteName: string;
  whiteRating: number;
  whiteIsBot: boolean;
  blackName: string | null;
  blackRating: number | null;
  blackIsBot: boolean;
  moveCount: number;
  spectatorCount: number;
  startedAt: number | null;
}

export interface PresenceSnapshot {
  onlineCount: number;
  idleCount: number;
  queuedCount: number;
  playingCount: number;
  players: PlayerSummary[];
  openSeeks: OpenSeek[];
  activeGames: GameListItem[];
}

export interface ProtocolErrorPayload {
  code: string;
  message: string;
  gameId?: string;
  requestId?: string;
}

export interface BotMoveScore {
  type: 'cp' | 'mate';
  value: number;
  normalizedCp: number;
  display: string;
}

export interface BotMoveRequest {
  fen: string;
  botId: string;
  remainingTimeMs?: number;
  incrementMs?: number;
  maxMovetimeMs?: number;
}

export interface BotMoveResult {
  botId: string;
  uci: string;
  san: string;
  from: string;
  to: string;
  promotion?: PromotionPiece;
  ponder?: string;
  score?: BotMoveScore;
  depth: number;
  nodes: number;
  nps: number;
  timeMs: number;
  wasBlunder: boolean;
  wasRandom: boolean;
  engineId: string;
}

export type TimeControlInput =
  | string
  | {
      id?: string;
      baseSeconds: number;
      incrementSeconds: number;
      untimed?: boolean;
      label?: string;
    };

export interface MoveSubmission {
  from: string;
  to: string;
  promotion?: PromotionPiece;
}

/* -------------------------------------------------------------------------- */
/* WebSocket Client -> Server Protocol                                        */
/* -------------------------------------------------------------------------- */

export type ClientMessage =
  | {
      type: 'hello';
      playerId?: string;
      displayName?: string;
      handle?: string;
      rating?: number;
      requestId?: string;
    }
  | {
      type: 'update_profile';
      displayName?: string;
      handle?: string;
      requestId?: string;
    }
  | {
      type: 'list_lobby';
      requestId?: string;
    }
  | {
      type: 'queue_join';
      timeControl: TimeControlInput;
      colorPreference?: ColorPreference;
      rated?: boolean;
      asOpenSeek?: boolean;
      requestId?: string;
    }
  | {
      type: 'queue_leave';
      requestId?: string;
    }
  | {
      type: 'seek_create';
      timeControl: TimeControlInput;
      colorPreference?: ColorPreference;
      rated?: boolean;
      requestId?: string;
    }
  | {
      type: 'seek_accept';
      seekId: string;
      requestId?: string;
    }
  | {
      type: 'seek_cancel';
      seekId: string;
      requestId?: string;
    }
  | {
      type: 'challenge_create';
      toPlayerId: string;
      timeControl: TimeControlInput;
      colorPreference?: ColorPreference;
      rated?: boolean;
      requestId?: string;
    }
  | {
      type: 'challenge_accept';
      challengeId: string;
      requestId?: string;
    }
  | {
      type: 'challenge_decline';
      challengeId: string;
      requestId?: string;
    }
  | {
      type: 'challenge_cancel';
      challengeId: string;
      requestId?: string;
    }
  | {
      type: 'room_create';
      timeControl: TimeControlInput;
      colorPreference?: ColorPreference;
      rated?: boolean;
      requestId?: string;
    }
  | {
      type: 'room_join';
      roomCode: string;
      requestId?: string;
    }
  | {
      type: 'bot_game_create';
      botId: string;
      timeControl: TimeControlInput;
      colorPreference?: ColorPreference;
      requestId?: string;
    }
  | {
      type: 'game_join';
      gameId: string;
      asSpectator?: boolean;
      requestId?: string;
    }
  | {
      type: 'game_leave';
      gameId: string;
      requestId?: string;
    }
  | {
      type: 'move_make';
      gameId: string;
      from: string;
      to: string;
      promotion?: string;
      clientTimestamp?: number;
      requestId?: string;
    }
  | {
      type: 'game_resign';
      gameId: string;
      requestId?: string;
    }
  | {
      type: 'game_abort';
      gameId: string;
      requestId?: string;
    }
  | {
      type: 'draw_offer';
      gameId: string;
      requestId?: string;
    }
  | {
      type: 'draw_respond';
      gameId: string;
      accept: boolean;
      requestId?: string;
    }
  | {
      type: 'rematch_offer';
      gameId: string;
      swapColors?: boolean;
      requestId?: string;
    }
  | {
      type: 'rematch_respond';
      gameId: string;
      accept: boolean;
      requestId?: string;
    }
  | {
      type: 'chat_send';
      gameId: string;
      text: string;
      requestId?: string;
    }
  | {
      type: 'ping';
      clientTime?: number;
    };

/* -------------------------------------------------------------------------- */
/* WebSocket Server -> Client Protocol                                        */
/* -------------------------------------------------------------------------- */

export type ServerMessage =
  | {
      type: 'welcome';
      player: PlayerSummary;
      presence: PresenceSnapshot;
      bots: BotProfile[];
      timeControls: TimeControl[];
      activeGameIds: string[];
      serverTime: number;
    }
  | {
      type: 'profile_updated';
      player: PlayerSummary;
    }
  | {
      type: 'presence_update';
      presence: PresenceSnapshot;
    }
  | {
      type: 'lobby_state';
      presence: PresenceSnapshot;
      pendingChallenges: Challenge[];
    }
  | {
      type: 'queue_joined';
      seek: OpenSeek;
    }
  | {
      type: 'queue_left';
      seekId?: string;
    }
  | {
      type: 'seek_list_update';
      openSeeks: OpenSeek[];
    }
  | {
      type: 'challenge_received';
      challenge: Challenge;
    }
  | {
      type: 'challenge_sent';
      challenge: Challenge;
    }
  | {
      type: 'challenge_updated';
      challenge: Challenge;
    }
  | {
      type: 'room_created';
      game: GameSnapshot;
      roomCode: string;
      sharePath: string;
    }
  | {
      type: 'game_started';
      game: GameSnapshot;
      yourColor: PlayerColor | 'spectator';
    }
  | {
      type: 'game_state';
      game: GameSnapshot;
      yourColor: PlayerColor | 'spectator';
    }
  | {
      type: 'move_made';
      gameId: string;
      move: MoveRecord;
      fen: string;
      turn: PlayerColor;
      inCheck: boolean;
      clock: ClockState;
      pgn: string;
      version: number;
    }
  | {
      type: 'clock_sync';
      gameId: string;
      clock: ClockState;
      serverTime: number;
    }
  | {
      type: 'game_over';
      gameId: string;
      result: GameResult;
      game: GameSnapshot;
    }
  | {
      type: 'draw_offered';
      gameId: string;
      drawOffer: DrawOfferState;
    }
  | {
      type: 'draw_declined';
      gameId: string;
      by: PlayerColor;
    }
  | {
      type: 'rematch_offered';
      gameId: string;
      rematchOffer: RematchOfferState;
    }
  | {
      type: 'rematch_declined';
      gameId: string;
      by: PlayerColor;
    }
  | {
      type: 'rematch_started';
      previousGameId: string;
      game: GameSnapshot;
      yourColor: PlayerColor | 'spectator';
    }
  | {
      type: 'chat_message';
      gameId: string;
      message: ChatMessage;
    }
  | {
      type: 'spectator_update';
      gameId: string;
      spectators: SpectatorInfo[];
    }
  | {
      type: 'bot_thinking';
      gameId: string;
      botId: string;
      thinking: boolean;
    }
  | {
      type: 'error';
      error: ProtocolErrorPayload;
    }
  | {
      type: 'pong';
      clientTime?: number;
      serverTime: number;
    };
