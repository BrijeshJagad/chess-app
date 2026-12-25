import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import WebSocket, { type RawData } from 'ws';
import { setupApiRoutes } from '../backend/api/routes';
import { stockfishService } from '../backend/services/stockfish';
import {
  attachWebSocketServer,
  GameManager,
  shutdownBotEngine,
} from '../backend/multiplayer/gameManager';
import type { ClientMessage, ServerMessage } from '../types/multiplayer';

class WsTestClient {
  public readonly ws: WebSocket;
  public readonly messages: ServerMessage[] = [];
  private waiters: Array<{
    predicate: (msg: ServerMessage) => boolean;
    resolve: (msg: ServerMessage) => void;
    reject: (err: Error) => void;
    timer: NodeJS.Timeout;
  }> = [];

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.on('message', (data: RawData) => {
      const text = Buffer.isBuffer(data)
        ? data.toString('utf8')
        : Array.isArray(data)
          ? Buffer.concat(data).toString('utf8')
          : Buffer.from(data).toString('utf8');
      const msg = JSON.parse(text) as ServerMessage;
      this.messages.push(msg);

      const remaining: typeof this.waiters = [];
      for (const w of this.waiters) {
        if (w.predicate(msg)) {
          clearTimeout(w.timer);
          w.resolve(msg);
        } else {
          remaining.push(w);
        }
      }
      this.waiters = remaining;
    });
  }

  public async waitOpen(): Promise<void> {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise<void>((resolve, reject) => {
      this.ws.once('open', () => resolve());
      this.ws.once('error', (err) => reject(err));
    });
  }

  public send(msg: ClientMessage): void {
    this.ws.send(JSON.stringify(msg));
  }

  public waitFor<T extends ServerMessage['type']>(
    type: T,
    extraPredicate?: (msg: Extract<ServerMessage, { type: T }>) => boolean,
    timeoutMs = 15_000,
    searchFromIndex = 0
  ): Promise<Extract<ServerMessage, { type: T }>> {
    for (let i = searchFromIndex; i < this.messages.length; i++) {
      const m = this.messages[i];
      if (m && m.type === type) {
        const typed = m as Extract<ServerMessage, { type: T }>;
        if (!extraPredicate || extraPredicate(typed)) {
          return Promise.resolve(typed);
        }
      }
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((w) => w.timer !== timer);
        reject(new Error(`Timed out waiting for WS message "${type}" after ${timeoutMs}ms`));
      }, timeoutMs);

      this.waiters.push({
        predicate: (msg) => {
          if (msg.type !== type) return false;
          const typed = msg as Extract<ServerMessage, { type: T }>;
          return !extraPredicate || extraPredicate(typed);
        },
        resolve: (msg) => resolve(msg as Extract<ServerMessage, { type: T }>),
        reject,
        timer,
      });
    });
  }

  public async close(): Promise<void> {
    if (this.ws.readyState === WebSocket.CLOSED) return;
    await new Promise<void>((resolve) => {
      this.ws.once('close', () => resolve());
      this.ws.close();
    });
  }
}

describe('Multiplayer WebSocket & REST E2E', () => {
  const manager = new GameManager({ tickIntervalMs: 100 });
  const app = express();
  app.use(express.json());
  setupApiRoutes(app);
  const httpServer = http.createServer(app);
  const wss = attachWebSocketServer(httpServer, { path: '/ws', manager });
  const openClients: WsTestClient[] = [];
  let wsUrl = '';
  let baseUrl = '';

  async function ensureStarted(): Promise<void> {
    if (wsUrl) return;
    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        assert.ok(addr && typeof addr === 'object');
        baseUrl = `http://127.0.0.1:${addr.port}`;
        wsUrl = `ws://127.0.0.1:${addr.port}/ws`;
        resolve();
      });
    });
  }

  async function connectClient(displayName: string): Promise<WsTestClient> {
    await ensureStarted();
    const client = new WsTestClient(wsUrl);
    openClients.push(client);
    await client.waitOpen();
    await client.waitFor('welcome');
    const helloMark = client.messages.length;
    client.send({ type: 'hello', displayName });
    await client.waitFor('welcome', (m) => m.player.displayName === displayName, 5000, helloMark);
    return client;
  }

  after(async () => {
    for (const c of openClients) {
      await c.close();
    }
    manager.destroy();
    shutdownBotEngine();
    stockfishService.shutdown();
    await new Promise<void>((resolve) => wss.close(() => resolve()));
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  it('serves REST endpoints for time controls, bots, lobby snapshot, and bot moves', async () => {
    await ensureStarted();

    const tcRes = await fetch(`${baseUrl}/api/time-controls`);
    assert.equal(tcRes.status, 200);
    const tcBody = (await tcRes.json()) as { success: boolean; timeControls: Array<{ id: string }> };
    assert.equal(tcBody.success, true);
    assert.ok(tcBody.timeControls.some((tc) => tc.id === '10+1'));

    const botsRes = await fetch(`${baseUrl}/api/bots`);
    assert.equal(botsRes.status, 200);
    const botsBody = (await botsRes.json()) as { success: boolean; bots: Array<{ id: string }> };
    assert.equal(botsBody.success, true);
    assert.equal(botsBody.bots.length, 16);

    const lobbyRes = await fetch(`${baseUrl}/api/lobby/snapshot`);
    assert.equal(lobbyRes.status, 200);
    const lobbyBody = (await lobbyRes.json()) as { success: boolean; presence: { onlineCount: number } };
    assert.equal(lobbyBody.success, true);
    assert.equal(typeof lobbyBody.presence.onlineCount, 'number');

    const badBotRes = await fetch(`${baseUrl}/api/bots/unknown-bot/move`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' }),
    });
    assert.equal(badBotRes.status, 404);

    const botMoveRes = await fetch(`${baseUrl}/api/bots/spark-500/move`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        maxMovetimeMs: 300,
      }),
    });
    assert.equal(botMoveRes.status, 200);
    const botMoveBody = (await botMoveRes.json()) as {
      success: boolean;
      move: { uci: string; san: string; botId: string };
    };
    assert.equal(botMoveBody.success, true);
    assert.equal(botMoveBody.move.botId, 'spark-500');
    assert.match(botMoveBody.move.uci, /^[a-h][1-8][a-h][1-8][qrbn]?$/);
  });

  it('pairs Alice and Bob for 10|1, validates moves, adds increment, chats, handles draw & resign', async () => {
    const alice = await connectClient('Alice');
    const bob = await connectClient('Bob');

    alice.send({ type: 'queue_join', timeControl: '10|1', colorPreference: 'w', rated: true });
    await alice.waitFor('queue_joined');

    bob.send({ type: 'queue_join', timeControl: '10|1', colorPreference: 'b', rated: true });
    const aliceStart = await alice.waitFor('game_started');
    const bobStart = await bob.waitFor('game_started');

    assert.equal(aliceStart.yourColor, 'w');
    assert.equal(bobStart.yourColor, 'b');
    const gameId = aliceStart.game.gameId;
    assert.equal(bobStart.game.gameId, gameId);
    assert.equal(aliceStart.game.timeControl.id, '10+1');

    // Illegal move rejected for White
    const aliceErrMark = alice.messages.length;
    alice.send({ type: 'move_make', gameId, from: 'e2', to: 'e5' });
    const illegalErr = await alice.waitFor('error', undefined, 5000, aliceErrMark);
    assert.equal(illegalErr.error.code, 'ILLEGAL_MOVE');

    // Wrong turn rejected for Black
    const bobErrMark = bob.messages.length;
    bob.send({ type: 'move_make', gameId, from: 'e7', to: 'e5' });
    const turnErr = await bob.waitFor('error', undefined, 5000, bobErrMark);
    assert.equal(turnErr.error.code, 'NOT_YOUR_TURN');

    // Valid opening moves: 1. e4 e5
    alice.send({ type: 'move_make', gameId, from: 'e2', to: 'e4' });
    const aliceM1 = await alice.waitFor('move_made', (m) => m.move.ply === 1);
    await bob.waitFor('move_made', (m) => m.move.ply === 1);
    assert.equal(aliceM1.move.san, 'e4');
    assert.equal(aliceM1.move.clockAfterMs, 601_000);

    bob.send({ type: 'move_make', gameId, from: 'e7', to: 'e5' });
    const bobM2 = await bob.waitFor('move_made', (m) => m.move.ply === 2);
    await alice.waitFor('move_made', (m) => m.move.ply === 2);
    assert.equal(bobM2.move.san, 'e5');
    assert.equal(bobM2.move.clockAfterMs, 601_000);

    // Wait briefly so active clock deducts real elapsed ms (even across 100ms tick sweep), then add 1000ms increment after 2. Nf3
    await new Promise<void>((resolve) => setTimeout(resolve, 140));
    alice.send({ type: 'move_make', gameId, from: 'g1', to: 'f3' });
    const aliceM3 = await alice.waitFor('move_made', (m) => m.move.ply === 3);
    assert.equal(aliceM3.move.san, 'Nf3');
    assert.ok(aliceM3.move.spentMs >= 100, `Expected spentMs >= 100, got ${aliceM3.move.spentMs}`);
    assert.equal(aliceM3.move.clockAfterMs, 601_000 - aliceM3.move.spentMs + 1_000);

    // Chat delivery to both players
    alice.send({ type: 'chat_send', gameId, text: 'Good luck, Bob!' });
    const aliceChat = await alice.waitFor('chat_message', (m) => m.message.text === 'Good luck, Bob!');
    const bobChat = await bob.waitFor('chat_message', (m) => m.message.text === 'Good luck, Bob!');
    assert.equal(aliceChat.message.senderName, 'Alice');
    assert.equal(bobChat.message.senderRole, 'white');

    // Draw offer & decline
    bob.send({ type: 'draw_offer', gameId });
    const offerMsg = await alice.waitFor('draw_offered');
    assert.equal(offerMsg.drawOffer.offeredBy, 'b');

    alice.send({ type: 'draw_respond', gameId, accept: false });
    const declineMsg = await bob.waitFor('draw_declined');
    assert.equal(declineMsg.by, 'w');

    // Resign
    alice.send({ type: 'game_resign', gameId });
    const aliceOver = await alice.waitFor('game_over');
    const bobOver = await bob.waitFor('game_over');
    assert.equal(aliceOver.result.winner, 'b');
    assert.equal(aliceOver.result.reason, 'resignation');
    assert.equal(bobOver.result.winner, 'b');
    assert.ok(aliceOver.result.ratingChanges);
  });

  it('lets Carol play against live spark-500 Stockfish bot over WebSocket', async () => {
    const carol = await connectClient('Carol');
    carol.send({
      type: 'bot_game_create',
      botId: 'spark-500',
      timeControl: '5+0',
      colorPreference: 'w',
    });

    const start = await carol.waitFor('game_started');
    assert.equal(start.yourColor, 'w');
    assert.equal(start.game.mode, 'bot');
    assert.equal(start.game.black?.botId, 'spark-500');
    const gameId = start.game.gameId;

    carol.send({ type: 'move_make', gameId, from: 'e2', to: 'e4' });
    await carol.waitFor('move_made', (m) => m.move.ply === 1);
    const botReply = await carol.waitFor('move_made', (m) => m.move.ply === 2, 15_000);
    assert.equal(botReply.move.color, 'b');
    assert.equal(botReply.turn, 'w');
    assert.match(botReply.move.uci, /^[a-h][1-8][a-h][1-8][qrbn]?$/);
  });
});
