import { Chess } from 'chess.js';

export interface Env {
  CHESS_LOBBY: DurableObjectNamespace;
}

type PlayerColor = 'w' | 'b';
type GameMode = 'matchmaking' | 'seek' | 'direct' | 'private' | 'bot';
type GameStatus = 'waiting' | 'active' | 'finished' | 'aborted';
type GameEndReason =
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

interface TimeControl {
  id: string;
  label: string;
  category: 'bullet' | 'blitz' | 'rapid' | 'extended' | 'custom';
  baseSeconds: number;
  incrementSeconds: number;
  untimed?: boolean;
}

interface PlayerSummary {
  playerId: string;
  displayName: string;
  handle: string;
  isGuest: boolean;
  rating: number;
  provisional: boolean;
  status: 'idle' | 'queued' | 'playing' | 'spectating';
  currentGameId: string | null;
  gamesPlayed: number;
  connectedAt: number;
  lastActiveAt: number;
}

interface OpenSeek {
  seekId: string;
  playerId: string;
  displayName: string;
  handle: string;
  rating: number;
  timeControl: TimeControl;
  colorPreference: 'w' | 'b' | 'random';
  rated: boolean;
  createdAt: number;
}

interface GameParticipant {
  id: string;
  displayName: string;
  handle: string;
  rating: number;
  isBot: false;
  connected: boolean;
  color: PlayerColor;
}

interface MoveRecord {
  ply: number;
  moveNumber: number;
  color: PlayerColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: 'q' | 'r' | 'b' | 'n';
  fen: string;
  timestamp: number;
  spentMs: number;
  clockAfterMs: number;
  isCheck: boolean;
  isCapture: boolean;
}

interface GameRecord {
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
  clock: {
    whiteMs: number;
    blackMs: number;
    activeColor: PlayerColor | null;
    running: boolean;
    lastUpdatedAt: number;
    baseMs: number;
    incrementMs: number;
    untimed: boolean;
    firstMoveGraceEndsAt: number | null;
  };
  drawOffer: { offeredBy: PlayerColor; createdAt: number } | null;
  rematchOffer: { offeredBy: PlayerColor; createdAt: number; swapColors: boolean } | null;
  result: { winner: PlayerColor | 'draw' | 'none'; reason: GameEndReason; message: string; endedAt: number } | null;
  spectators: Array<{ playerId: string; displayName: string; handle: string; joinedAt: number }>;
  chat: Array<{ id: string; gameId: string; senderId: string; senderName: string; senderRole: 'white' | 'black' | 'spectator' | 'system'; text: string; timestamp: number }>;
  botThinking: boolean;
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  version: number;
}

const STANDARD_TCS: TimeControl[] = [
  { id: '1+0', label: '1 | 0', category: 'bullet', baseSeconds: 60, incrementSeconds: 0, untimed: false },
  { id: '1+1', label: '1 | 1', category: 'bullet', baseSeconds: 60, incrementSeconds: 1, untimed: false },
  { id: '2+1', label: '2 | 1', category: 'bullet', baseSeconds: 120, incrementSeconds: 1, untimed: false },
  { id: '3+0', label: '3 | 0', category: 'blitz', baseSeconds: 180, incrementSeconds: 0, untimed: false },
  { id: '3+2', label: '3 | 2', category: 'blitz', baseSeconds: 180, incrementSeconds: 2, untimed: false },
  { id: '5+0', label: '5 | 0', category: 'blitz', baseSeconds: 300, incrementSeconds: 0, untimed: false },
  { id: '5+3', label: '5 | 3', category: 'blitz', baseSeconds: 300, incrementSeconds: 3, untimed: false },
  { id: '10+0', label: '10 | 0', category: 'rapid', baseSeconds: 600, incrementSeconds: 0, untimed: false },
  { id: '10+1', label: '10 | 1', category: 'rapid', baseSeconds: 600, incrementSeconds: 1, untimed: false },
  { id: '15+0', label: '15 | 0', category: 'rapid', baseSeconds: 900, incrementSeconds: 0, untimed: false },
  { id: '15+10', label: '15 | 10', category: 'rapid', baseSeconds: 900, incrementSeconds: 10, untimed: false },
  { id: '1+5', label: '1 | 5', category: 'extended', baseSeconds: 60, incrementSeconds: 5, untimed: false },
  { id: '30+0', label: '30 | 0', category: 'extended', baseSeconds: 1800, incrementSeconds: 0, untimed: false },
];

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function resolveTc(input: unknown): TimeControl {
  if (typeof input === 'string') {
    const found = STANDARD_TCS.find((t) => t.id === input);
    if (found) return found;
  } else if (input && typeof input === 'object') {
    const obj = input as { baseSeconds?: number; incrementSeconds?: number };
    const base = Math.max(30, Math.min(7200, Math.round(Number(obj.baseSeconds || 600))));
    const inc = Math.max(0, Math.min(180, Math.round(Number(obj.incrementSeconds || 0))));
    return { id: `custom_${base}_${inc}`, label: `${Math.round(base / 60)} | ${inc}`, category: 'custom', baseSeconds: base, incrementSeconds: inc, untimed: false };
  }
  return STANDARD_TCS[7]!;
}

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)] ?? 'A';
  return out;
}

function makeHandle(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'guest';
}

function makeParticipant(p: PlayerSummary, color: PlayerColor): GameParticipant {
  return { id: p.playerId, displayName: p.displayName, handle: p.handle, rating: p.rating, isBot: false, connected: true, color };
}

export class ChessLobby implements DurableObject {
  private sockets = new Map<WebSocket, string>();
  private playerSockets = new Map<string, WebSocket>();
  private players = new Map<string, PlayerSummary>();
  private seeks = new Map<string, OpenSeek>();
  private games = new Map<string, GameRecord>();
  private roomCodes = new Map<string, string>();

  constructor(private readonly state: DurableObjectState) {}

  private send(ws: WebSocket | undefined, msg: unknown): void {
    if (!ws) return;
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Closed socket
    }
  }

  private broadcast(msg: unknown): void {
    const raw = JSON.stringify(msg);
    for (const ws of this.sockets.keys()) {
      try {
        ws.send(raw);
      } catch {
        // Ignore broken sockets
      }
    }
  }

  private presenceSnapshot() {
    const players = Array.from(this.players.values());
    return {
      onlineCount: players.length,
      idleCount: players.filter((p) => p.status === 'idle').length,
      queuedCount: players.filter((p) => p.status === 'queued').length,
      playingCount: players.filter((p) => p.status === 'playing').length,
      players,
      openSeeks: Array.from(this.seeks.values()),
      activeGames: Array.from(this.games.values())
        .filter((g) => g.status === 'active' || g.status === 'waiting')
        .map((g) => ({
          gameId: g.gameId,
          roomCode: g.roomCode,
          mode: g.mode,
          status: g.status,
          rated: g.rated,
          timeControl: g.timeControl,
          whiteName: g.white?.displayName ?? 'Waiting...',
          whiteRating: g.white?.rating ?? 1200,
          whiteIsBot: false,
          blackName: g.black?.displayName ?? null,
          blackRating: g.black?.rating ?? null,
          blackIsBot: false,
          moveCount: g.moveHistory.length,
          spectatorCount: g.spectators.length,
          createdAt: g.createdAt,
        })),
    };
  }

  private broadcastPresence(): void {
    this.broadcast({ type: 'presence_update', presence: this.presenceSnapshot(), serverTime: Date.now() });
  }

  private emitGame(g: GameRecord): void {
    const targets = new Set<string>();
    if (g.white) targets.add(g.white.id);
    if (g.black) targets.add(g.black.id);
    for (const sp of g.spectators) targets.add(sp.playerId);

    const now = Date.now();
    for (const pid of targets) {
      const yourColor: PlayerColor | 'spectator' =
        g.white?.id === pid ? 'w' : g.black?.id === pid ? 'b' : 'spectator';
      this.send(this.playerSockets.get(pid), {
        type: 'game_state',
        game: g,
        yourColor,
        serverTime: now,
      });
    }
  }

  private async scheduleNextAlarm(): Promise<void> {
    let soonest = Infinity;
    for (const g of this.games.values()) {
      if (g.status !== 'active' || g.clock.untimed) continue;
      if (g.clock.running && g.clock.activeColor) {
        const rem = g.clock.activeColor === 'w' ? g.clock.whiteMs : g.clock.blackMs;
        soonest = Math.min(soonest, g.clock.lastUpdatedAt + rem);
      } else if (g.clock.firstMoveGraceEndsAt) {
        soonest = Math.min(soonest, g.clock.firstMoveGraceEndsAt);
      }
    }
    if (Number.isFinite(soonest)) {
      await this.state.storage.setAlarm(Math.max(Date.now() + 250, soonest));
    }
  }

  async alarm(): Promise<void> {
    const now = Date.now();
    let changed = false;
    for (const g of this.games.values()) {
      if (g.status !== 'active' || g.clock.untimed) continue;
      if (g.clock.running && g.clock.activeColor) {
        const elapsed = Math.max(0, now - g.clock.lastUpdatedAt);
        const active = g.clock.activeColor;
        const rem = (active === 'w' ? g.clock.whiteMs : g.clock.blackMs) - elapsed;
        if (rem <= 0) {
          if (active === 'w') g.clock.whiteMs = 0;
          else g.clock.blackMs = 0;
          g.clock.running = false;
          g.clock.activeColor = null;
          g.status = 'finished';
          g.endedAt = now;
          g.version += 1;
          const winner: PlayerColor = active === 'w' ? 'b' : 'w';
          g.result = { winner, reason: 'timeout', message: `${active === 'w' ? 'White' : 'Black'} flagged on time.`, endedAt: now };
          this.releasePlayers(g);
          this.emitGame(g);
          changed = true;
        }
      } else if (g.clock.firstMoveGraceEndsAt && now >= g.clock.firstMoveGraceEndsAt) {
        g.status = 'aborted';
        g.endedAt = now;
        g.version += 1;
        g.result = { winner: 'none', reason: 'aborted', message: 'Game aborted â€” first move timeout.', endedAt: now };
        this.releasePlayers(g);
        this.emitGame(g);
        changed = true;
      }
    }
    if (changed) this.broadcastPresence();
    await this.scheduleNextAlarm();
  }

  private releasePlayers(g: GameRecord): void {
    for (const pObj of [g.white, g.black]) {
      if (!pObj) continue;
      const p = this.players.get(pObj.id);
      if (p && p.currentGameId === g.gameId) {
        p.status = 'idle';
        p.currentGameId = null;
        p.gamesPlayed += 1;
      }
    }
  }

  private createMatch(p1: PlayerSummary, p2: PlayerSummary, tc: TimeControl, pref1: 'w' | 'b' | 'random', rated: boolean, mode: GameMode): GameRecord {
    const p1White = pref1 === 'w' ? true : pref1 === 'b' ? false : Math.random() < 0.5;
    const whiteP = p1White ? p1 : p2;
    const blackP = p1White ? p2 : p1;
    const now = Date.now();
    const gameId = `gm_${crypto.randomUUID().slice(0, 12)}`;
    const startFen = new Chess().fen();
    const baseMs = tc.baseSeconds * 1000;
    const game: GameRecord = {
      gameId,
      roomCode: null,
      mode,
      status: 'active',
      rated,
      timeControl: tc,
      white: makeParticipant(whiteP, 'w'),
      black: makeParticipant(blackP, 'b'),
      fen: startFen,
      initialFen: startFen,
      pgn: '',
      turn: 'w',
      inCheck: false,
      moveHistory: [],
      clock: {
        whiteMs: baseMs,
        blackMs: baseMs,
        activeColor: null,
        running: false,
        lastUpdatedAt: now,
        baseMs,
        incrementMs: tc.incrementSeconds * 1000,
        untimed: baseMs === 0,
        firstMoveGraceEndsAt: baseMs === 0 ? null : now + 30000,
      },
      drawOffer: null,
      rematchOffer: null,
      result: null,
      spectators: [],
      chat: [],
      botThinking: false,
      createdAt: now,
      startedAt: now,
      endedAt: null,
      version: 1,
    };
    this.games.set(gameId, game);
    whiteP.status = 'playing';
    whiteP.currentGameId = gameId;
    blackP.status = 'playing';
    blackP.currentGameId = gameId;
    this.seeks.delete(whiteP.playerId);
    this.seeks.delete(blackP.playerId);
    this.emitGame(game);
    this.broadcastPresence();
    void this.scheduleNextAlarm();
    return game;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS_HEADERS });
    if (url.pathname === '/api/health') {
      return Response.json(
        { status: 'ok', runtime: 'cloudflare-durable-object', onlinePlayers: this.players.size, activeGames: this.games.size, timestamp: new Date().toISOString() },
        { headers: CORS_HEADERS }
      );
    }
    if (url.pathname === '/api/lobby/snapshot') {
      return Response.json({ success: true, presence: this.presenceSnapshot() }, { headers: CORS_HEADERS });
    }
    if (url.pathname === '/api/time-controls') {
      return Response.json({ success: true, timeControls: STANDARD_TCS }, { headers: CORS_HEADERS });
    }
    if (url.pathname === '/ws' && request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
      server.accept();
      this.handleSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }
    return new Response('Grandmaster Club WS Relay', { status: 200, headers: CORS_HEADERS });
  }

  private handleSocket(ws: WebSocket): void {
    ws.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        this.handleMessage(ws, msg);
      } catch {
        this.send(ws, { type: 'error', code: 'BAD_JSON', message: 'Invalid JSON message' });
      }
    });
    ws.addEventListener('close', () => {
      const pid = this.sockets.get(ws);
      this.sockets.delete(ws);
      if (pid && this.playerSockets.get(pid) === ws) {
        this.playerSockets.delete(pid);
        this.players.delete(pid);
        this.seeks.delete(pid);
        this.broadcastPresence();
      }
    });
  }

  private handleMessage(ws: WebSocket, msg: Record<string, unknown>): void {
    const type = String(msg['type'] || '');
    const now = Date.now();
    if (type === 'ping') {
      this.send(ws, { type: 'pong', serverTime: now, clientTime: msg['clientTime'] });
      return;
    }

    if (type === 'hello') {
      const pid = typeof msg['playerId'] === 'string' && msg['playerId'] ? msg['playerId'].slice(0, 48) : `p_${crypto.randomUUID().slice(0, 10)}`;
      const name = typeof msg['displayName'] === 'string' && msg['displayName'].trim() ? msg['displayName'].trim().slice(0, 32) : 'Club Guest';
      const rating = typeof msg['rating'] === 'number' && Number.isFinite(msg['rating']) ? Math.max(200, Math.min(3500, Math.round(msg['rating']))) : 1200;
      const player: PlayerSummary = {
        playerId: pid,
        displayName: name,
        handle: makeHandle(name),
        isGuest: true,
        rating,
        provisional: true,
        status: 'idle',
        currentGameId: null,
        gamesPlayed: 0,
        connectedAt: now,
        lastActiveAt: now,
      };
      this.sockets.set(ws, pid);
      this.playerSockets.set(pid, ws);
      this.players.set(pid, player);
      this.send(ws, {
        type: 'welcome',
        player,
        timeControls: STANDARD_TCS,
        bots: [],
        presence: this.presenceSnapshot(),
        serverTime: now,
      });
      this.broadcastPresence();
      return;
    }

    const pid = this.sockets.get(ws);
    const player = pid ? this.players.get(pid) : undefined;
    if (!pid || !player) {
      this.send(ws, { type: 'error', code: 'NOT_REGISTERED', message: 'Send hello first' });
      return;
    }
    player.lastActiveAt = now;

    if (type === 'profile_update') {
      if (typeof msg['displayName'] === 'string' && msg['displayName'].trim()) {
        player.displayName = msg['displayName'].trim().slice(0, 32);
        player.handle = makeHandle(player.displayName);
      }
      this.broadcastPresence();
      return;
    }

    if (type === 'lobby_refresh') {
      this.send(ws, { type: 'presence_update', presence: this.presenceSnapshot(), serverTime: now });
      return;
    }

    if (type === 'queue_join' || type === 'seek_create') {
      const tc = resolveTc(msg['timeControl']);
      const colorPreference: 'w' | 'b' | 'random' = msg['colorPreference'] === 'w' || msg['colorPreference'] === 'b' ? msg['colorPreference'] : 'random';
      const rated = Boolean(msg['rated']);

      if (type === 'queue_join') {
        for (const [otherPid, seek] of this.seeks.entries()) {
          if (otherPid === pid || seek.timeControl.id !== tc.id) continue;
          const other = this.players.get(otherPid);
          if (!other || other.status === 'playing') continue;
          this.createMatch(other, player, tc, seek.colorPreference, seek.rated, 'matchmaking');
          return;
        }
      }

      const seek: OpenSeek = {
        seekId: `sk_${crypto.randomUUID().slice(0, 8)}`,
        playerId: pid,
        displayName: player.displayName,
        handle: player.handle,
        rating: player.rating,
        timeControl: tc,
        colorPreference,
        rated,
        createdAt: now,
      };
      this.seeks.set(pid, seek);
      player.status = 'queued';
      this.send(ws, { type: 'queue_status', queued: true, seek, timeControl: tc });
      this.broadcastPresence();
      return;
    }

    if (type === 'queue_leave' || type === 'seek_cancel') {
      this.seeks.delete(pid);
      if (player.status === 'queued') player.status = 'idle';
      this.send(ws, { type: 'queue_status', queued: false, seek: null });
      this.broadcastPresence();
      return;
    }

    if (type === 'seek_accept') {
      const seekId = String(msg['seekId'] || '');
      for (const seek of this.seeks.values()) {
        if (seek.seekId !== seekId || seek.playerId === pid) continue;
        const other = this.players.get(seek.playerId);
        if (!other) break;
        this.createMatch(other, player, seek.timeControl, seek.colorPreference, seek.rated, 'seek');
        return;
      }
      this.send(ws, { type: 'error', code: 'SEEK_GONE', message: 'Seek is no longer available' });
      return;
    }

    if (type === 'room_create') {
      const tc = resolveTc(msg['timeControl']);
      const code = makeRoomCode();
      const gameId = `gm_${crypto.randomUUID().slice(0, 12)}`;
      const startFen = new Chess().fen();
      const baseMs = tc.baseSeconds * 1000;
      const g: GameRecord = {
        gameId,
        roomCode: code,
        mode: 'private',
        status: 'waiting',
        rated: false,
        timeControl: tc,
        white: makeParticipant(player, 'w'),
        black: null,
        fen: startFen,
        initialFen: startFen,
        pgn: '',
        turn: 'w',
        inCheck: false,
        moveHistory: [],
        clock: { whiteMs: baseMs, blackMs: baseMs, activeColor: null, running: false, lastUpdatedAt: now, baseMs, incrementMs: tc.incrementSeconds * 1000, untimed: baseMs === 0, firstMoveGraceEndsAt: null },
        drawOffer: null,
        rematchOffer: null,
        result: null,
        spectators: [],
        chat: [],
        botThinking: false,
        createdAt: now,
        startedAt: null,
        endedAt: null,
        version: 1,
      };
      this.games.set(gameId, g);
      this.roomCodes.set(code, gameId);
      player.status = 'playing';
      player.currentGameId = gameId;
      this.send(ws, { type: 'room_created', gameId, roomCode: code, sharePath: `/?room=${code}` });
      this.emitGame(g);
      this.broadcastPresence();
      return;
    }

    if (type === 'room_join') {
      const code = String(msg['roomCode'] || '').trim().toUpperCase();
      const gameId = this.roomCodes.get(code);
      const g = gameId ? this.games.get(gameId) : undefined;
      if (!g) {
        this.send(ws, { type: 'error', code: 'ROOM_NOT_FOUND', message: `Room ${code} not found` });
        return;
      }
      if (g.status === 'waiting' && g.white?.id !== pid && !g.black) {
        g.black = makeParticipant(player, 'b');
        g.status = 'active';
        g.startedAt = now;
        g.clock.lastUpdatedAt = now;
        g.clock.firstMoveGraceEndsAt = g.clock.untimed ? null : now + 30000;
        g.version += 1;
        player.status = 'playing';
        player.currentGameId = g.gameId;
        this.emitGame(g);
        this.broadcastPresence();
        void this.scheduleNextAlarm();
        return;
      }
      if (g.white?.id !== pid && g.black?.id !== pid && !g.spectators.some((s) => s.playerId === pid)) {
        g.spectators.push({ playerId: pid, displayName: player.displayName, handle: player.handle, joinedAt: now });
      }
      this.emitGame(g);
      return;
    }

    if (type === 'game_join') {
      const g = this.games.get(String(msg['gameId'] || ''));
      if (!g) {
        this.send(ws, { type: 'error', code: 'GAME_NOT_FOUND', message: 'Game not found' });
        return;
      }
      if (g.white?.id !== pid && g.black?.id !== pid && !g.spectators.some((s) => s.playerId === pid)) {
        g.spectators.push({ playerId: pid, displayName: player.displayName, handle: player.handle, joinedAt: now });
      }
      this.emitGame(g);
      return;
    }

    if (type === 'game_leave') {
      const gid = player.currentGameId;
      if (gid) {
        const g = this.games.get(gid);
        if (g) g.spectators = g.spectators.filter((s) => s.playerId !== pid);
      }
      player.currentGameId = null;
      if (player.status === 'playing' || player.status === 'spectating') player.status = 'idle';
      this.broadcastPresence();
      return;
    }

    const gameId = String(msg['gameId'] || player.currentGameId || '');
    const g = this.games.get(gameId);
    if (!g) return;
    const role: PlayerColor | null = g.white?.id === pid ? 'w' : g.black?.id === pid ? 'b' : null;
    if (!role) return;

    if (type === 'move_make') {
      if (g.status !== 'active' || g.turn !== role) {
        this.send(ws, { type: 'error', code: 'ILLEGAL_MOVE', message: 'Not your turn' });
        return;
      }
      const from = String(msg['from'] || '');
      const to = String(msg['to'] || '');
      const promoRaw = msg['promotion'];
      const promotion = promoRaw === 'q' || promoRaw === 'r' || promoRaw === 'b' || promoRaw === 'n' ? promoRaw : undefined;
      try {
        const ch = new Chess(g.fen);
        const moved = ch.move({ from, to, promotion });
        if (!moved) {
          this.send(ws, { type: 'error', code: 'ILLEGAL_MOVE', message: `Illegal move ${from}${to}` });
          return;
        }
        const elapsed = g.clock.running && !g.clock.untimed ? Math.max(0, now - g.clock.lastUpdatedAt) : 0;
        let clockAfter = 0;
        if (!g.clock.untimed) {
          if (role === 'w') {
            g.clock.whiteMs = Math.max(0, g.clock.whiteMs - elapsed + g.clock.incrementMs);
            clockAfter = g.clock.whiteMs;
          } else {
            g.clock.blackMs = Math.max(0, g.clock.blackMs - elapsed + g.clock.incrementMs);
            clockAfter = g.clock.blackMs;
          }
          g.clock.running = true;
          g.clock.activeColor = ch.turn();
          g.clock.firstMoveGraceEndsAt = null;
          g.clock.lastUpdatedAt = now;
        }
        g.fen = ch.fen();
        g.pgn = ch.pgn();
        g.turn = ch.turn();
        g.inCheck = ch.isCheck();
        g.drawOffer = null;
        g.version += 1;
        g.moveHistory.push({
          ply: g.moveHistory.length + 1,
          moveNumber: Math.ceil((g.moveHistory.length + 1) / 2),
          color: role,
          san: moved.san,
          uci: `${moved.from}${moved.to}${moved.promotion ?? ''}`,
          from: moved.from,
          to: moved.to,
          promotion: moved.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
          fen: g.fen,
          timestamp: now,
          spentMs: elapsed,
          clockAfterMs: clockAfter,
          isCheck: ch.isCheck(),
          isCapture: Boolean(moved.captured),
        });
        if (ch.isGameOver()) {
          g.status = 'finished';
          g.endedAt = now;
          g.clock.running = false;
          g.clock.activeColor = null;
          const winner: PlayerColor | 'draw' = ch.isCheckmate() ? role : 'draw';
          const reason: GameEndReason = ch.isCheckmate()
            ? 'checkmate'
            : ch.isStalemate()
              ? 'stalemate'
              : ch.isThreefoldRepetition()
                ? 'threefold_repetition'
                : ch.isInsufficientMaterial()
                  ? 'insufficient_material'
                  : 'fifty_move_rule';
          g.result = { winner, reason, message: ch.isCheckmate() ? 'Checkmate!' : 'Game drawn by rule.', endedAt: now };
          this.releasePlayers(g);
        }
        this.emitGame(g);
        void this.scheduleNextAlarm();
      } catch {
        this.send(ws, { type: 'error', code: 'ILLEGAL_MOVE', message: 'Illegal move' });
      }
      return;
    }

    if (type === 'resign' && g.status === 'active') {
      g.status = 'finished';
      g.endedAt = now;
      g.clock.running = false;
      g.clock.activeColor = null;
      g.version += 1;
      g.result = { winner: role === 'w' ? 'b' : 'w', reason: 'resignation', message: `${role === 'w' ? 'White' : 'Black'} resigned.`, endedAt: now };
      this.releasePlayers(g);
      this.emitGame(g);
      this.broadcastPresence();
      return;
    }

    if (type === 'abort' && g.status === 'active' && g.moveHistory.length < 2) {
      g.status = 'aborted';
      g.endedAt = now;
      g.clock.running = false;
      g.clock.activeColor = null;
      g.version += 1;
      g.result = { winner: 'none', reason: 'aborted', message: 'Game aborted.', endedAt: now };
      this.releasePlayers(g);
      this.emitGame(g);
      this.broadcastPresence();
      return;
    }

    if (type === 'draw_offer' && g.status === 'active') {
      g.drawOffer = { offeredBy: role, createdAt: now };
      g.version += 1;
      this.emitGame(g);
      return;
    }

    if (type === 'draw_respond' && g.status === 'active') {
      if (msg['accept'] && g.drawOffer && g.drawOffer.offeredBy !== role) {
        g.status = 'finished';
        g.endedAt = now;
        g.clock.running = false;
        g.clock.activeColor = null;
        g.result = { winner: 'draw', reason: 'agreement', message: 'Draw agreed.', endedAt: now };
        this.releasePlayers(g);
        this.broadcastPresence();
      }
      g.drawOffer = null;
      g.version += 1;
      this.emitGame(g);
      return;
    }

    if (type === 'rematch_offer' && g.status === 'finished') {
      g.rematchOffer = { offeredBy: role, createdAt: now, swapColors: true };
      g.version += 1;
      this.emitGame(g);
      return;
    }

    if (type === 'rematch_respond' && g.status === 'finished') {
      if (msg['accept'] && g.rematchOffer && g.rematchOffer.offeredBy !== role && g.white && g.black) {
        const nextW = this.players.get(g.black.id);
        const nextB = this.players.get(g.white.id);
        if (nextW && nextB) {
          this.createMatch(nextW, nextB, g.timeControl, 'w', g.rated, g.mode);
          return;
        }
      }
      g.rematchOffer = null;
      g.version += 1;
      this.emitGame(g);
      return;
    }

    if (type === 'chat_send') {
      const text = typeof msg['text'] === 'string' ? msg['text'].trim().slice(0, 280) : '';
      if (!text) return;
      g.chat.push({
        id: `c_${now}_${Math.random().toString(36).slice(2, 6)}`,
        gameId: g.gameId,
        senderId: pid,
        senderName: player.displayName,
        senderRole: role === 'w' ? 'white' : 'black',
        text,
        timestamp: now,
      });
      g.version += 1;
      this.emitGame(g);
    }
  }
}


interface AssetsBinding {
  fetch: (req: Request) => Promise<Response>;
}

const _lobbyHandler = {
  async fetch(request: Request, env: Env & { ASSETS?: AssetsBinding }): Promise<Response> {
    const url = new URL(request.url);
    if (
      url.pathname === '/ws' ||
      url.pathname === '/api/health' ||
      url.pathname === '/api/lobby/snapshot' ||
      url.pathname === '/api/time-controls'
    ) {
      const id = env.CHESS_LOBBY.idFromName('global-lobby-v1');
      const stub = env.CHESS_LOBBY.get(id);
      return stub.fetch(request);
    }
    if (url.pathname.startsWith('/api/')) {
      return Response.json(
        { success: false, error: 'Browser Stockfish 19 WASM is active in Cloudflare edge mode.' },
        { status: 404, headers: { 'Access-Control-Allow-Origin': '*' } }
      );
    }
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Grandmaster Club Edge Worker', { status: 200 });
  },
};
export default _lobbyHandler;

