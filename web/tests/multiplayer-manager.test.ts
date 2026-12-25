import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { ClientSocket, GameActionError, GameManager } from '../backend/multiplayer/gameManager';
import {
  BOT_CATALOG,
  getBotById,
  STOCKFISH_MAX_SKILL,
  STOCKFISH_MAX_UCI_ELO,
  STOCKFISH_MIN_SKILL,
  STOCKFISH_MIN_UCI_ELO,
} from '../backend/bots/catalog';
import {
  computeEffectiveMovetimeMs,
  selectCalibratedMove,
  CandidateMove,
} from '../backend/bots/botPlayer';
import {
  resolveTimeControl,
  STANDARD_TIME_CONTROLS,
  TimeControlValidationError,
} from '../backend/multiplayer/timeControls';
import { BotMoveRequest, ServerMessage } from '../types/multiplayer';

class MockSocket implements ClientSocket {
  public readyState = 1;
  public messages: ServerMessage[] = [];

  public send(data: string): void {
    this.messages.push(JSON.parse(data) as ServerMessage);
  }

  public lastOfType<T extends ServerMessage['type']>(
    type: T
  ): Extract<ServerMessage, { type: T }> | undefined {
    for (let i = this.messages.length - 1; i >= 0; i--) {
      const m = this.messages[i];
      if (m && m.type === type) {
        return m as Extract<ServerMessage, { type: T }>;
      }
    }
    return undefined;
  }
}

function createHarness() {
  let clockNow = 1_700_000_000_000;
  const manager = new GameManager({
    now: () => clockNow,
    firstMoveGraceMs: 30_000,
    clockSyncIntervalMs: 1_000,
    autoStartSweep: false,
  });
  const advance = (ms: number): void => {
    clockNow += ms;
  };
  return { manager, advance, now: () => clockNow };
}

describe('Time controls', () => {
  it('exposes all canonical Bullet, Blitz, Rapid, and Extended controls', () => {
    const ids = new Set(STANDARD_TIME_CONTROLS.map((tc) => tc.id));
    for (const required of [
      '1+0', '1+1', '2+1',
      '3+0', '3+2', '5+0', '5+3',
      '10+0', '10+1', '15+0', '15+10',
      '1+5', '30+0',
    ]) {
      assert.ok(ids.has(required), `Missing canonical time control ${required}`);
    }
  });

  it('parses label separators and validates custom time controls', () => {
    const tc = resolveTimeControl('3 | 2');
    assert.equal(tc.id, '3+2');
    assert.equal(tc.baseSeconds, 180);
    assert.equal(tc.incrementSeconds, 2);

    const custom = resolveTimeControl({ baseSeconds: 90, incrementSeconds: 3 });
    assert.equal(custom.baseSeconds, 90);
    assert.equal(custom.incrementSeconds, 3);
    assert.equal(custom.category, 'blitz');

    assert.throws(
      () => resolveTimeControl({ baseSeconds: -10, incrementSeconds: 0 }),
      TimeControlValidationError
    );
    assert.throws(
      () => resolveTimeControl({ baseSeconds: 0, incrementSeconds: 0 }),
      TimeControlValidationError
    );
    assert.throws(
      () => resolveTimeControl({ baseSeconds: 5, incrementSeconds: 0 }),
      TimeControlValidationError
    );
  });
});

describe('Bot catalog calibration', () => {
  it('contains all 16 expected tiers including honest Overdrive / Uncapped max tier', () => {
    const expectedIds = [
      'sprout-250', 'woody-400', 'spark-500', 'cobalt-700',
      'tactician-900', 'club-1100', 'strategist-1300', 'vanguard-1500',
      'candidate-1700', 'expert-1900', 'master-2200', 'im-pulse-2500',
      'gm-apex-2800', 'titan-3200', 'stockfish-full-3550', 'overdrive-max',
    ];
    assert.equal(BOT_CATALOG.length, expectedIds.length);
    for (const id of expectedIds) {
      assert.ok(getBotById(id), `Missing bot ${id}`);
    }

    const maxBot = getBotById('overdrive-max');
    assert.ok(maxBot);
    assert.equal(maxBot.isTheoreticalMax, true);
    assert.equal(maxBot.elo, null);
    assert.equal(maxBot.engine.depthCap, null);
    assert.equal(maxBot.engine.useUciElo, false);
    assert.equal(maxBot.engine.skillLevel, STOCKFISH_MAX_SKILL);
    assert.match(maxBot.bio, /NOT literally 5000/i);
  });

  it('keeps UCI_Elo, Skill Level, and blunder calibration strictly within valid bounds', () => {
    const lowBots = ['sprout-250', 'woody-400', 'spark-500', 'cobalt-700', 'tactician-900', 'club-1100']
      .map((id) => getBotById(id)!);

    for (let i = 0; i < lowBots.length; i++) {
      const bot = lowBots[i]!;
      assert.equal(bot.engine.useUciElo, false);
      assert.equal(bot.engine.skillLevel, 0);
      if (i > 0) {
        const prev = lowBots[i - 1]!;
        assert.ok(
          bot.engine.blunderRate < prev.engine.blunderRate,
          `${bot.id} blunderRate should be lower than ${prev.id}`
        );
        assert.ok(
          bot.engine.temperatureCp < prev.engine.temperatureCp,
          `${bot.id} temperatureCp should be lower than ${prev.id}`
        );
      }
    }

    for (const bot of BOT_CATALOG) {
      assert.ok(
        bot.engine.skillLevel >= STOCKFISH_MIN_SKILL &&
          bot.engine.skillLevel <= STOCKFISH_MAX_SKILL
      );
      if (bot.engine.useUciElo) {
        assert.notEqual(bot.engine.uciElo, null);
        assert.ok(
          bot.engine.uciElo! >= STOCKFISH_MIN_UCI_ELO &&
            bot.engine.uciElo! <= STOCKFISH_MAX_UCI_ELO,
          `${bot.id} UCI_Elo ${bot.engine.uciElo} out of [${STOCKFISH_MIN_UCI_ELO}, ${STOCKFISH_MAX_UCI_ELO}]`
        );
      }
      assert.ok(bot.engine.blunderRate >= 0 && bot.engine.blunderRate <= 1);
      assert.ok(bot.engine.randomMoveRate >= 0 && bot.engine.randomMoveRate <= 1);
      assert.ok(bot.engine.threads >= 1);
      assert.ok(bot.engine.hashMb >= 16);
    }
  });

  it('selects calibrated blunders for beginner bots and deterministic best move for full strength', () => {
    const chess = new Chess();
    const legalMoves = chess.moves({ verbose: true });
    const candidates: CandidateMove[] = [
      { multipv: 1, uci: 'e2e4', depth: 2, nodes: 100, nps: 1000, timeMs: 5, moverCp: 40, scoreType: 'cp', scoreVal: 40 },
      { multipv: 2, uci: 'g2g4', depth: 2, nodes: 100, nps: 1000, timeMs: 5, moverCp: -160, scoreType: 'cp', scoreVal: -160 },
      { multipv: 3, uci: 'f2f3', depth: 2, nodes: 100, nps: 1000, timeMs: 5, moverCp: -210, scoreType: 'cp', scoreVal: -210 },
    ];

    const spark = getBotById('spark-500')!;
    const blunderPick = selectCalibratedMove(candidates, legalMoves, spark, () => 0.1);
    assert.equal(blunderPick.wasBlunder, true);
    assert.notEqual(blunderPick.uci, 'e2e4');

    const overdrive = getBotById('overdrive-max')!;
    const maxPick = selectCalibratedMove(candidates, legalMoves, overdrive, () => 0.5);
    assert.equal(maxPick.uci, 'e2e4');
    assert.equal(maxPick.wasBlunder, false);
    assert.equal(maxPick.wasRandom, false);

    // Clock-aware movetime prevents flagging under bullet scramble
    const bulletTime = computeEffectiveMovetimeMs(overdrive, 2_000, 0);
    assert.ok(bulletTime <= 200);
  });
});

describe('GameManager real-time multiplayer lifecycle', () => {
  it('auto-pairs matchmaking queue players with matching time control and compatible colors', () => {
    const { manager } = createHarness();
    const s1 = new MockSocket();
    const s2 = new MockSocket();
    const p1 = manager.registerPlayer(s1, { displayName: 'Alice' });
    const p2 = manager.registerPlayer(s2, { displayName: 'Bob' });

    const r1 = manager.joinQueue(p1.playerId, '3+2', 'w', true);
    assert.equal(r1.matched, false);
    assert.equal(manager.getOpenSeeks().length, 1);

    const r2 = manager.joinQueue(p2.playerId, '3+2', 'b', true);
    assert.equal(r2.matched, true);
    assert.equal(manager.getOpenSeeks().length, 0);
    assert.equal(r2.game.white?.id, p1.playerId);
    assert.equal(r2.game.black?.id, p2.playerId);
    assert.equal(s1.lastOfType('game_started')?.yourColor, 'w');
    assert.equal(s2.lastOfType('game_started')?.yourColor, 'b');
    manager.destroy();
  });

  it('supports posting and directly accepting an open seek from the lobby', () => {
    const { manager } = createHarness();
    const s1 = new MockSocket();
    const s2 = new MockSocket();
    const p1 = manager.registerPlayer(s1, { displayName: 'Caro' });
    const p2 = manager.registerPlayer(s2, { displayName: 'Kann' });

    const seekRes = manager.joinQueue(p1.playerId, '5+0', 'random', false, true);
    assert.equal(seekRes.matched, false);
    const openSeeks = manager.getOpenSeeks();
    assert.equal(openSeeks.length, 1);
    assert.equal(openSeeks[0]?.seekId, seekRes.seek.seekId);

    const game = manager.acceptSeek(p2.playerId, seekRes.seek.seekId);
    assert.equal(game.status, 'active');
    assert.equal(game.mode, 'seek');
    assert.equal(manager.getOpenSeeks().length, 0);
    manager.destroy();
  });

  it('creates a shareable 6-char private room and joins by code', () => {
    const { manager } = createHarness();
    const s1 = new MockSocket();
    const s2 = new MockSocket();
    const host = manager.registerPlayer(s1, { displayName: 'Host' });
    const guest = manager.registerPlayer(s2, { displayName: 'Guest' });

    const room = manager.createPrivateRoom(host.playerId, '10+0', 'w', false);
    assert.match(room.roomCode, /^[A-Z2-9]{6}$/);
    assert.equal(room.game.status, 'waiting');
    assert.equal(room.sharePath, `/play?room=${room.roomCode}`);

    const joined = manager.joinRoomByCode(guest.playerId, room.roomCode.toLowerCase());
    assert.equal(joined.status, 'active');
    assert.equal(joined.white?.id, host.playerId);
    assert.equal(joined.black?.id, guest.playerId);
    manager.destroy();
  });

  it('validates legal moves, strictly rejects illegal/wrong-turn/bad-promotion moves, and adds increment after move', () => {
    const { manager, advance } = createHarness();
    const s1 = new MockSocket();
    const s2 = new MockSocket();
    const w = manager.registerPlayer(s1, { displayName: 'White' });
    const b = manager.registerPlayer(s2, { displayName: 'Black' });

    const room = manager.createPrivateRoom(w.playerId, '3+2', 'w', false);
    manager.joinRoomByCode(b.playerId, room.roomCode);
    const gid = room.game.gameId;

    // Wrong turn
    assert.throws(
      () => manager.makeMove(gid, b.playerId, { from: 'e7', to: 'e5' }),
      (err: unknown) => err instanceof GameActionError && err.code === 'NOT_YOUR_TURN'
    );

    // Illegal move
    assert.throws(
      () => manager.makeMove(gid, w.playerId, { from: 'e2', to: 'e5' }),
      (err: unknown) => err instanceof GameActionError && err.code === 'ILLEGAL_MOVE'
    );

    // Bad promotion piece
    assert.throws(
      () =>
        manager.makeMove(gid, w.playerId, {
          from: 'e2',
          to: 'e4',
          promotion: 'k' as 'q',
        }),
      (err: unknown) => err instanceof GameActionError && err.code === 'INVALID_PROMOTION'
    );

    // Ply 1 & 2 (during first-move grace, increment added after valid move)
    const m1 = manager.makeMove(gid, w.playerId, { from: 'e2', to: 'e4' });
    assert.equal(m1.san, 'e4');
    assert.equal(m1.clockAfterMs, 182_000);

    const m2 = manager.makeMove(gid, b.playerId, { from: 'e7', to: 'e5' });
    assert.equal(m2.san, 'e5');
    assert.equal(m2.clockAfterMs, 182_000);

    // Ply 3 after 1.5s elapsed -> spentMs deducted, then 2s increment added
    advance(1_500);
    const m3 = manager.makeMove(gid, w.playerId, { from: 'g1', to: 'f3' });
    assert.equal(m3.spentMs, 1_500);
    assert.equal(m3.clockAfterMs, 182_000 - 1_500 + 2_000);

    manager.destroy();
  });

  it('handles resignation and draw offer/accept cleanly', () => {
    const { manager } = createHarness();
    const s1 = new MockSocket();
    const s2 = new MockSocket();
    const p1 = manager.registerPlayer(s1, { displayName: 'One' });
    const p2 = manager.registerPlayer(s2, { displayName: 'Two' });

    const g1 = manager.createPrivateRoom(p1.playerId, '5+0', 'w', true);
    manager.joinRoomByCode(p2.playerId, g1.roomCode);
    const res1 = manager.resignGame(g1.game.gameId, p1.playerId);
    assert.equal(res1.winner, 'b');
    assert.equal(res1.reason, 'resignation');
    assert.ok(res1.ratingChanges);

    // Draw offer & accept
    const g2 = manager.createPrivateRoom(p1.playerId, '5+0', 'w', false);
    manager.joinRoomByCode(p2.playerId, g2.roomCode);
    manager.offerDraw(g2.game.gameId, p1.playerId);
    const res2 = manager.respondDraw(g2.game.gameId, p2.playerId, true);
    assert.ok(res2);
    assert.equal(res2.winner, 'draw');
    assert.equal(res2.reason, 'agreement');

    // Moving after game over is rejected
    assert.throws(
      () => manager.makeMove(g2.game.gameId, p1.playerId, { from: 'e2', to: 'e4' }),
      (err: unknown) => err instanceof GameActionError && err.code === 'GAME_NOT_ACTIVE'
    );
    manager.destroy();
  });

  it('detects first-move grace abort and active-clock timeout/flag loss', () => {
    const { manager, advance, now } = createHarness();
    const s1 = new MockSocket();
    const s2 = new MockSocket();
    const p1 = manager.registerPlayer(s1, { displayName: 'Alpha' });
    const p2 = manager.registerPlayer(s2, { displayName: 'Beta' });

    // Grace abort when White never makes move 1
    const gGrace = manager.createPrivateRoom(p1.playerId, '1+0', 'w', false);
    manager.joinRoomByCode(p2.playerId, gGrace.roomCode);
    advance(30_500);
    manager.tick(now());
    const afterAbort = manager.getGameSnapshot(gGrace.game.gameId);
    assert.equal(afterAbort?.status, 'aborted');
    assert.equal(afterAbort?.result?.reason, 'aborted');

    // Flag/timeout after both players moved
    const gFlag = manager.createPrivateRoom(p1.playerId, '1+0', 'w', false);
    manager.joinRoomByCode(p2.playerId, gFlag.roomCode);
    manager.makeMove(gFlag.game.gameId, p1.playerId, { from: 'e2', to: 'e4' });
    manager.makeMove(gFlag.game.gameId, p2.playerId, { from: 'e7', to: 'e5' });
    advance(61_000);
    manager.tick(now());
    const afterFlag = manager.getGameSnapshot(gFlag.game.gameId);
    assert.equal(afterFlag?.status, 'finished');
    assert.equal(afterFlag?.result?.winner, 'b');
    assert.equal(afterFlag?.result?.reason, 'timeout');
    manager.destroy();
  });

  it('runs bot games through the unified server-authoritative move validator', async () => {
    const stubBot = async (req: BotMoveRequest) => ({
      botId: req.botId,
      uci: 'e7e5',
      san: 'e5',
      from: 'e7',
      to: 'e5',
      depth: 2,
      nodes: 50,
      nps: 1000,
      timeMs: 10,
      wasBlunder: false,
      wasRandom: false,
      engineId: 'stub-engine',
    });

    const manager = new GameManager({ botMoveExecutor: stubBot });
    const s = new MockSocket();
    const human = manager.registerPlayer(s, { displayName: 'Tester' });

    const game = manager.createBotGame(human.playerId, 'spark-500', 'untimed', 'w');
    assert.equal(game.mode, 'bot');
    assert.equal(game.black?.isBot, true);

    manager.makeMove(game.gameId, human.playerId, { from: 'e2', to: 'e4' });
    await new Promise<void>((resolve) => setTimeout(resolve, 25));

    const updated = manager.getGameSnapshot(game.gameId);
    assert.equal(updated?.moveHistory.length, 2);
    assert.equal(updated?.moveHistory[1]?.san, 'e5');
    assert.equal(updated?.botThinking, false);
    manager.destroy();
  });
});
