import { spawn, ChildProcessWithoutNullStreams } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import readline from 'readline';
import { Chess, Move } from 'chess.js';
import logger from '../services/logger';
import {
  BotMoveRequest,
  BotMoveResult,
  BotMoveScore,
  BotProfile,
  PromotionPiece,
} from '../../types/multiplayer';
import {
  getBotById,
  STOCKFISH_MAX_SKILL,
  STOCKFISH_MAX_UCI_ELO,
  STOCKFISH_MIN_SKILL,
  STOCKFISH_MIN_UCI_ELO,
} from './catalog';
import { lookupOpeningBook } from './openingBook';
import { countPiecesOnBoard, probeOnlineSyzygy7Man, resolveLocalSyzygyPath } from './tablebase';

const DEFAULT_NNUE_NAME = 'nn-c4ea7c94357a.nnue';
const HOST_CPU_COUNT = Math.max(1, os.cpus().length);
const MAX_BOT_THREADS = Math.max(
  1,
  Math.min(HOST_CPU_COUNT, Number(process.env['STOCKFISH_BOT_MAX_THREADS'] || HOST_CPU_COUNT))
);
const MAX_BOT_HASH_MB = Math.max(
  16,
  Math.min(2048, Number(process.env['STOCKFISH_BOT_MAX_HASH_MB'] || 1024))
);

export interface CandidateMove {
  multipv: number;
  uci: string;
  depth: number;
  nodes: number;
  nps: number;
  timeMs: number;
  /** Centipawn score from the side-to-move (bot) perspective. */
  moverCp: number;
  /** Raw UCI score type from side-to-move perspective. */
  scoreType: 'cp' | 'mate';
  /** Raw UCI score value from side-to-move perspective. */
  scoreVal: number;
  ponder?: string;
}

export interface CalibratedPickResult {
  uci: string;
  candidate: CandidateMove | null;
  wasBlunder: boolean;
  wasRandom: boolean;
}

export type BotMoveExecutor = (req: BotMoveRequest) => Promise<BotMoveResult>;

function resolveNnueDir(binaryPath: string): string {
  const configured = process.env['STOCKFISH_NNUE_DIR'];
  if (configured && configured.trim().length > 0) {
    return path.resolve(configured.trim());
  }
  const repoRootFromDirname = path.resolve(__dirname, '..', '..', '..');
  const candidates = [
    path.dirname(binaryPath),
    path.resolve(repoRootFromDirname, 'src'),
    path.resolve(process.cwd(), '..', 'src'),
    path.resolve(process.cwd(), 'src'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, DEFAULT_NNUE_NAME))) {
      return dir;
    }
  }
  return path.dirname(binaryPath);
}

function hasNnueForBinary(binaryPath: string): boolean {
  const dir = resolveNnueDir(binaryPath);
  return fs.existsSync(path.join(dir, DEFAULT_NNUE_NAME));
}

function resolveStockfishBinaryPath(): string {
  const configured = process.env['STOCKFISH_PATH'];
  if (configured && configured.trim().length > 0) {
    return path.resolve(configured.trim());
  }
  const exeName = process.platform === 'win32' ? 'stockfish.exe' : 'stockfish';
  const optimizedNames = process.platform === 'win32'
    ? ['stockfish-avxvnni-rel.exe', 'stockfish-bmi2-pgo.exe']
    : ['stockfish-avxvnni-rel', 'stockfish-bmi2-pgo'];
  const webRootFromDirname = path.resolve(__dirname, '..', '..');
  const repoRootFromDirname = path.resolve(__dirname, '..', '..', '..');

  for (const optName of optimizedNames) {
    const optCandidates = [
      path.resolve(repoRootFromDirname, 'engine-bench', optName),
      path.resolve(process.cwd(), '..', 'engine-bench', optName),
      path.resolve(process.cwd(), 'engine-bench', optName),
    ];
    for (const candidate of optCandidates) {
      if (fs.existsSync(candidate) && hasNnueForBinary(candidate)) {
        return candidate;
      }
    }
  }

  const candidates = [
    path.resolve(repoRootFromDirname, 'src', exeName),
    path.resolve(webRootFromDirname, 'bin', exeName),
    path.resolve(process.cwd(), '..', 'src', exeName),
    path.resolve(process.cwd(), 'src', exeName),
    path.resolve(process.cwd(), 'bin', exeName),
    path.resolve('/usr/local/bin', exeName),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[0] as string;
}

function parseUciParts(uci: string): { from: string; to: string; promotion?: PromotionPiece } | null {
  const trimmed = uci.trim().toLowerCase();
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(trimmed)) {
    return null;
  }
  const from = trimmed.slice(0, 2);
  const to = trimmed.slice(2, 4);
  const promoChar = trimmed[4];
  if (promoChar === 'q' || promoChar === 'r' || promoChar === 'b' || promoChar === 'n') {
    return { from, to, promotion: promoChar };
  }
  return { from, to };
}

function moveToUci(m: Move): string {
  return `${m.from}${m.to}${m.promotion ?? ''}`;
}

function toWhiteNormalizedScore(
  scoreType: 'cp' | 'mate',
  moverValue: number,
  sideToMove: 'w' | 'b'
): BotMoveScore {
  const sign = sideToMove === 'w' ? 1 : -1;
  const normalizedVal = moverValue * sign;

  if (scoreType === 'mate') {
    const display = normalizedVal >= 0 ? `#${normalizedVal}` : `-#${Math.abs(normalizedVal)}`;
    const normalizedCp =
      normalizedVal >= 0
        ? 10000 - Math.abs(normalizedVal) * 10
        : -10000 + Math.abs(normalizedVal) * 10;
    return { type: 'mate', value: normalizedVal, normalizedCp, display };
  }

  const pawns = normalizedVal / 100;
  return {
    type: 'cp',
    value: normalizedVal,
    normalizedCp: normalizedVal,
    display: `${pawns >= 0 ? '+' : ''}${pawns.toFixed(2)}`,
  };
}

function parseCandidateInfoLine(line: string): CandidateMove | null {
  if (!line.startsWith('info ') || !line.includes(' pv ')) return null;
  const tokens = line.split(/\s+/);

  let depth = 0;
  let multipv = 1;
  let nodes = 0;
  let nps = 0;
  let timeMs = 0;
  let scoreType: 'cp' | 'mate' = 'cp';
  let scoreVal = 0;
  let pv: string[] = [];

  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === 'depth' && tokens[i + 1]) depth = Number(tokens[++i]);
    else if (tok === 'multipv' && tokens[i + 1]) multipv = Number(tokens[++i]);
    else if (tok === 'nodes' && tokens[i + 1]) nodes = Number(tokens[++i]);
    else if (tok === 'nps' && tokens[i + 1]) nps = Number(tokens[++i]);
    else if (tok === 'time' && tokens[i + 1]) timeMs = Number(tokens[++i]);
    else if (tok === 'score' && tokens[i + 1] && tokens[i + 2]) {
      const rawType = tokens[++i];
      scoreType = rawType === 'mate' ? 'mate' : 'cp';
      scoreVal = Number(tokens[++i]);
    } else if (tok === 'pv') {
      pv = tokens.slice(i + 1);
      break;
    }
  }

  const uci = pv[0];
  if (!uci || !parseUciParts(uci)) return null;

  const moverCp =
    scoreType === 'mate'
      ? scoreVal >= 0
        ? 10000 - Math.abs(scoreVal) * 10
        : -10000 + Math.abs(scoreVal) * 10
      : scoreVal;

  return {
    multipv,
    uci,
    depth,
    nodes,
    nps,
    timeMs,
    moverCp,
    scoreType,
    scoreVal,
    ponder: pv[1],
  };
}

export function computeEffectiveMovetimeMs(
  bot: BotProfile,
  remainingTimeMs?: number,
  incrementMs?: number,
  maxMovetimeMs?: number
): number {
  let target = bot.engine.movetimeMs;

  if (typeof remainingTimeMs === 'number' && Number.isFinite(remainingTimeMs)) {
    const safeIncrement =
      typeof incrementMs === 'number' && Number.isFinite(incrementMs) ? Math.max(0, incrementMs) : 0;
    const clockBudget = remainingTimeMs * 0.06 + safeIncrement * 0.7;
    const panicCap = Math.max(60, remainingTimeMs - 300);
    target = Math.min(target, clockBudget, panicCap);
  }

  if (typeof maxMovetimeMs === 'number' && Number.isFinite(maxMovetimeMs)) {
    target = Math.min(target, maxMovetimeMs);
  }

  return Math.max(60, Math.round(target));
}

/**
 * Pure calibrated move selection used for low-Elo human-like strength stepping
 * (250–1300 Elo) and deterministic top-move selection at full strength.
 */
export function selectCalibratedMove(
  candidates: readonly CandidateMove[],
  legalMoves: readonly Move[],
  bot: BotProfile,
  rng: () => number = Math.random
): CalibratedPickResult {
  if (legalMoves.length === 0) {
    throw new Error('Cannot select a bot move from a position with no legal moves');
  }

  const sorted = [...candidates].sort((a, b) => b.moverCp - a.moverCp);
  const topCandidate = sorted[0] ?? null;

  if (!topCandidate) {
    const idx = Math.min(legalMoves.length - 1, Math.floor(rng() * legalMoves.length));
    const fallback = legalMoves[idx] as Move;
    return {
      uci: moveToUci(fallback),
      candidate: null,
      wasBlunder: false,
      wasRandom: true,
    };
  }

  const { blunderRate, randomMoveRate, randomTopK, temperatureCp, maxBlunderCpLoss } = bot.engine;

  // Deterministic best move for mid/high/max native Stockfish tiers
  if (blunderRate <= 0 && randomMoveRate <= 0 && (randomTopK <= 1 || temperatureCp <= 0)) {
    return {
      uci: topCandidate.uci,
      candidate: topCandidate,
      wasBlunder: false,
      wasRandom: false,
    };
  }

  // Occasional pure random legal move for absolute beginner tiers (250–700)
  if (randomMoveRate > 0 && legalMoves.length > 1 && rng() < randomMoveRate) {
    const alternatives = legalMoves.filter((m) => moveToUci(m) !== topCandidate.uci);
    const pool = alternatives.length > 0 ? alternatives : legalMoves;
    const picked = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))] as Move;
    const pickedUci = moveToUci(picked);
    const matched = sorted.find((c) => c.uci === pickedUci) ?? null;
    return {
      uci: pickedUci,
      candidate: matched,
      wasBlunder: matched ? topCandidate.moverCp - matched.moverCp >= 180 : false,
      wasRandom: true,
    };
  }

  // Controlled blunder injection weighted by centipawn loss ceiling
  if (blunderRate > 0 && sorted.length > 1 && rng() < blunderRate) {
    const bestCp = topCandidate.moverCp;
    const inBand = sorted.slice(1).filter((c) => {
      const loss = bestCp - c.moverCp;
      return loss >= 90 && loss <= maxBlunderCpLoss;
    });
    const withinCap = sorted.slice(1).filter((c) => bestCp - c.moverCp <= maxBlunderCpLoss);
    const blunderPool =
      inBand.length > 0 ? inBand : withinCap.length > 0 ? withinCap : sorted.slice(1);
    const chosen = blunderPool[
      Math.min(blunderPool.length - 1, Math.floor(rng() * blunderPool.length))
    ] as CandidateMove;
    return {
      uci: chosen.uci,
      candidate: chosen,
      wasBlunder: true,
      wasRandom: false,
    };
  }

  // Softmax sampling across top-K candidates
  if (randomTopK > 1 && temperatureCp > 0 && sorted.length > 1) {
    const pool = sorted.slice(0, Math.min(randomTopK, sorted.length));
    const bestCp = topCandidate.moverCp;
    const weights = pool.map((c) => {
      const scaled = (c.moverCp - bestCp) / temperatureCp;
      return Math.exp(Math.max(-30, scaled));
    });
    const total = weights.reduce((acc, w) => acc + w, 0);
    if (total > 0) {
      let roll = rng() * total;
      for (let i = 0; i < pool.length; i++) {
        roll -= weights[i] ?? 0;
        if (roll <= 0) {
          const chosen = pool[i] as CandidateMove;
          return {
            uci: chosen.uci,
            candidate: chosen,
            wasBlunder: bestCp - chosen.moverCp >= 180,
            wasRandom: false,
          };
        }
      }
    }
  }

  return {
    uci: topCandidate.uci,
    candidate: topCandidate,
    wasBlunder: false,
    wasRandom: false,
  };
}

class BotEngineWorker {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private rl: readline.Interface | null = null;
  private ready = false;
  private initializing: Promise<void> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private lineListeners: Array<(line: string) => void> = [];

  private readonly binaryPath: string;
  private readonly nnueDir: string;
  private engineId = 'Stockfish';

  private currentThreads = 1;
  private currentHashMb = 16;
  private currentMultiPv = 1;
  private currentSkill = 20;
  private currentLimitStrength = false;
  private currentUciElo = STOCKFISH_MIN_UCI_ELO;

  constructor() {
    this.binaryPath = resolveStockfishBinaryPath();
    this.nnueDir = resolveNnueDir(this.binaryPath);
  }

  private onLine(line: string): void {
    const trimmed = line.trim();
    if (!trimmed) return;
    const listeners = [...this.lineListeners];
    for (const listener of listeners) {
      listener(trimmed);
    }
  }

  private waitForLines(
    predicate: (line: string) => boolean,
    timeoutMs: number
  ): Promise<string[]> {
    return new Promise((resolve, reject) => {
      const collected: string[] = [];
      let settled = false;

      const cleanup = (timer: NodeJS.Timeout): void => {
        clearTimeout(timer);
        const idx = this.lineListeners.indexOf(handler);
        if (idx !== -1) this.lineListeners.splice(idx, 1);
      };

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup(timer);
        reject(new Error(`Bot engine UCI timeout after ${timeoutMs}ms`));
      }, timeoutMs);

      const handler = (line: string): void => {
        if (settled) return;
        collected.push(line);
        if (predicate(line)) {
          settled = true;
          cleanup(timer);
          resolve(collected);
        }
      };

      this.lineListeners.push(handler);
    });
  }

  private send(cmd: string): void {
    if (!this.proc || !this.proc.stdin.writable) {
      throw new Error('Bot Stockfish process is not running');
    }
    this.proc.stdin.write(`${cmd}\n`);
  }

  private async init(): Promise<void> {
    if (this.ready && this.proc) return;
    if (this.initializing) return this.initializing;

    this.initializing = (async () => {
      if (!fs.existsSync(this.binaryPath)) {
        throw new Error(`Stockfish binary not found at ${this.binaryPath}`);
      }

      const nnuePresent = fs.existsSync(path.join(this.nnueDir, DEFAULT_NNUE_NAME));
      logger.info('bot_engine.starting', `Launching dedicated bot Stockfish worker`, {
        binaryPath: this.binaryPath,
        nnuePresent,
      });

      const proc = spawn(this.binaryPath, [], {
        cwd: this.nnueDir,
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      this.proc = proc;
      this.rl = readline.createInterface({ input: proc.stdout });
      this.rl.on('line', (line) => this.onLine(line));

      proc.stderr.on('data', (chunk: Buffer) => {
        const text = chunk.toString().trim();
        if (text) {
          logger.debug('bot_engine.stderr', text);
        }
      });

      proc.on('exit', (code, signal) => {
        logger.warn('bot_engine.exited', `Bot Stockfish exited (code=${code}, signal=${signal})`);
        this.ready = false;
        this.proc = null;
        this.rl?.close();
        this.rl = null;
      });

      proc.on('error', (err) => {
        logger.error('bot_engine.spawn_error', `Bot Stockfish spawn error: ${err.message}`, err);
        this.ready = false;
      });

      const uciWait = this.waitForLines((l) => l === 'uciok', 10000);
      this.send('uci');
      const uciLines = await uciWait;

      for (const l of uciLines) {
        if (l.startsWith('id name ')) {
          this.engineId = l.slice(8).trim();
        }
      }

      this.send('setoption name Threads value 1');
      this.send('setoption name Hash value 16');
      this.send('setoption name UCI_ShowWDL value false');
      this.send('setoption name UCI_LimitStrength value false');
      this.send('setoption name Skill Level value 20');
      this.send('setoption name MultiPV value 1');

      const localSyzygy = resolveLocalSyzygyPath();
      if (localSyzygy) {
        this.send(`setoption name SyzygyPath value ${localSyzygy}`);
        logger.info('bot_engine.syzygy_loaded', `Local Syzygy tablebases enabled from ${localSyzygy}`);
      }

      const readyWait = this.waitForLines((l) => l === 'readyok', 15000);
      this.send('isready');
      await readyWait;

      this.currentThreads = 1;
      this.currentHashMb = 16;
      this.currentMultiPv = 1;
      this.currentSkill = 20;
      this.currentLimitStrength = false;
      this.currentUciElo = STOCKFISH_MIN_UCI_ELO;
      this.ready = true;
      logger.info('bot_engine.ready', `Bot worker ready (${this.engineId})`);
    })().finally(() => {
      this.initializing = null;
    });

    return this.initializing;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      await this.init();
      if (!this.ready) {
        throw new Error('Bot Stockfish worker is unavailable');
      }
      return task();
    });

    this.queue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  private async configureForBot(bot: BotProfile, multiPvOverride: number): Promise<void> {
    const cfg = bot.engine;
    const threads = Math.max(1, Math.min(MAX_BOT_THREADS, Math.floor(cfg.threads)));
    const hashMb = Math.max(16, Math.min(MAX_BOT_HASH_MB, Math.floor(cfg.hashMb)));
    const multiPv = Math.max(1, Math.min(20, Math.floor(multiPvOverride)));
    const skill = Math.max(STOCKFISH_MIN_SKILL, Math.min(STOCKFISH_MAX_SKILL, Math.floor(cfg.skillLevel)));

    let dirty = false;

    if (threads !== this.currentThreads) {
      this.send(`setoption name Threads value ${threads}`);
      this.currentThreads = threads;
      dirty = true;
    }

    if (hashMb !== this.currentHashMb) {
      this.send(`setoption name Hash value ${hashMb}`);
      this.currentHashMb = hashMb;
      dirty = true;
    }

    if (multiPv !== this.currentMultiPv) {
      this.send(`setoption name MultiPV value ${multiPv}`);
      this.currentMultiPv = multiPv;
      dirty = true;
    }

    if (cfg.useUciElo && cfg.uciElo !== null) {
      const clampedElo = Math.max(
        STOCKFISH_MIN_UCI_ELO,
        Math.min(STOCKFISH_MAX_UCI_ELO, Math.round(cfg.uciElo))
      );
      if (!this.currentLimitStrength) {
        this.send('setoption name UCI_LimitStrength value true');
        this.currentLimitStrength = true;
        dirty = true;
      }
      if (clampedElo !== this.currentUciElo) {
        this.send(`setoption name UCI_Elo value ${clampedElo}`);
        this.currentUciElo = clampedElo;
        dirty = true;
      }
    } else {
      if (this.currentLimitStrength) {
        this.send('setoption name UCI_LimitStrength value false');
        this.currentLimitStrength = false;
        dirty = true;
      }
      if (skill !== this.currentSkill) {
        this.send(`setoption name Skill Level value ${skill}`);
        this.currentSkill = skill;
        dirty = true;
      }
    }

    if (dirty) {
      const readyWait = this.waitForLines((l) => l === 'readyok', 15000);
      this.send('isready');
      await readyWait;
    }
  }

  public async playMove(req: BotMoveRequest, bot: BotProfile): Promise<BotMoveResult> {
    const chess = new Chess(req.fen.trim());
    const legalMoves = chess.moves({ verbose: true });
    if (legalMoves.length === 0) {
      throw new Error('Position has no legal moves');
    }

    const sideToMove: 'w' | 'b' = chess.turn();
    const effectiveMovetimeMs = computeEffectiveMovetimeMs(
      bot,
      req.remainingTimeMs,
      req.incrementMs,
      req.maxMovetimeMs
    );
    const effectiveMultiPv = Math.min(
      legalMoves.length,
      Math.max(1, bot.engine.multiPv, bot.engine.randomTopK)
    );

    // If only one legal move exists, play it immediately without wasting engine time.
    if (legalMoves.length === 1) {
      const onlyMove = legalMoves[0] as Move;
      return {
        botId: bot.id,
        uci: moveToUci(onlyMove),
        san: onlyMove.san,
        from: onlyMove.from,
        to: onlyMove.to,
        promotion: onlyMove.promotion as PromotionPiece | undefined,
        depth: 0,
        nodes: 0,
        nps: 0,
        timeMs: 0,
        wasBlunder: false,
        wasRandom: false,
        engineId: this.engineId,
      };
    }

    const useTheoryAndTablebase = !bot.engine.useUciElo && (bot.isTheoreticalMax || (bot.elo !== null && bot.elo >= 2200));

    // 1. Instant Grandmaster Opening Book (0ms theory moves for strong/max tiers)
    if (useTheoryAndTablebase) {
      const bookHit = lookupOpeningBook(req.fen);
      if (bookHit) {
        const matched = legalMoves.find((m) => moveToUci(m) === bookHit.uci);
        if (matched) {
          return {
            botId: bot.id,
            uci: moveToUci(matched),
            san: matched.san,
            from: matched.from,
            to: matched.to,
            promotion: matched.promotion as PromotionPiece | undefined,
            depth: 0,
            nodes: 0,
            nps: 0,
            timeMs: 0,
            wasBlunder: false,
            wasRandom: false,
            engineId: `${this.engineId} [Book: ${bookHit.openingName}]`,
          };
        }
      }
    }

    // 2. Exact 7-Piece Syzygy Endgame Tablebase (optional online fallback when <= 7 pieces)
    if (useTheoryAndTablebase && countPiecesOnBoard(req.fen) <= 7) {
      const tbHit = await probeOnlineSyzygy7Man(req.fen);
      if (tbHit) {
        const matched = legalMoves.find((m) => moveToUci(m) === tbHit.uci);
        if (matched) {
          const isWin = tbHit.category === 'win' || tbHit.category === 'maybe-win' || tbHit.category === 'cursed-win';
          const isLoss = tbHit.category === 'loss' || tbHit.category === 'maybe-loss' || tbHit.category === 'blessed-loss';
          const tbScore: BotMoveScore | undefined =
            tbHit.dtm !== null && (isWin || isLoss)
              ? toWhiteNormalizedScore('mate', isWin ? Math.ceil(tbHit.dtm / 2) : -Math.ceil(tbHit.dtm / 2), sideToMove)
              : isWin
                ? toWhiteNormalizedScore('cp', 900, sideToMove)
                : isLoss
                  ? toWhiteNormalizedScore('cp', -900, sideToMove)
                  : tbHit.category === 'draw'
                    ? toWhiteNormalizedScore('cp', 0, sideToMove)
                    : undefined;
          return {
            botId: bot.id,
            uci: moveToUci(matched),
            san: matched.san,
            from: matched.from,
            to: matched.to,
            promotion: matched.promotion as PromotionPiece | undefined,
            score: tbScore,
            depth: 0,
            nodes: 0,
            nps: 0,
            timeMs: 0,
            wasBlunder: false,
            wasRandom: false,
            engineId: `${this.engineId} [Syzygy-7man: ${tbHit.category}]`,
          };
        }
      }
    }

    const startWall = Date.now();
    return this.enqueue(async () => {
      await this.configureForBot(bot, effectiveMultiPv);

      const readyWait = this.waitForLines((l) => l === 'readyok', 5000);
      this.send('isready');
      await readyWait;

      this.send(`position fen ${req.fen.trim()}`);

      const goCmd =
        bot.engine.depthCap !== null
          ? `go depth ${bot.engine.depthCap} movetime ${effectiveMovetimeMs}`
          : `go movetime ${effectiveMovetimeMs}`;
      const waitTimeout = Math.max(15000, effectiveMovetimeMs + 10000);
      const bestWait = this.waitForLines((l) => l.startsWith('bestmove '), waitTimeout);
      this.send(goCmd);
      const lines = await bestWait;

      const byMultiPv = new Map<number, CandidateMove>();
      let bestMoveUci: string | null = null;
      let ponderUci: string | undefined;

      for (const l of lines) {
        if (l.startsWith('info ')) {
          const parsed = parseCandidateInfoLine(l);
          if (parsed) {
            byMultiPv.set(parsed.multipv, parsed);
          }
        } else if (l.startsWith('bestmove ')) {
          const parts = l.split(/\s+/);
          if (parts[1] && parseUciParts(parts[1])) {
            bestMoveUci = parts[1];
          }
          if (parts[2] === 'ponder' && parts[3] && parseUciParts(parts[3])) {
            ponderUci = parts[3];
          }
        }
      }

      const legalByUci = new Map<string, Move>();
      for (const m of legalMoves) {
        legalByUci.set(moveToUci(m), m);
      }

      const candidates = Array.from(byMultiPv.values()).filter((c) => legalByUci.has(c.uci));

      // When Stockfish UCI_LimitStrength is active without blunder sampling, honor Stockfish's own bestmove.
      let picked: CalibratedPickResult;
      if (
        bot.engine.useUciElo &&
        bot.engine.blunderRate <= 0 &&
        bot.engine.randomMoveRate <= 0 &&
        bot.engine.randomTopK <= 1 &&
        bestMoveUci &&
        legalByUci.has(bestMoveUci)
      ) {
        const matched = candidates.find((c) => c.uci === bestMoveUci) ?? null;
        picked = {
          uci: bestMoveUci,
          candidate: matched,
          wasBlunder: false,
          wasRandom: false,
        };
      } else if (candidates.length === 0 && bestMoveUci && legalByUci.has(bestMoveUci)) {
        picked = {
          uci: bestMoveUci,
          candidate: null,
          wasBlunder: false,
          wasRandom: false,
        };
      } else {
        picked = selectCalibratedMove(candidates, legalMoves, bot);
      }

      const legalMove = legalByUci.get(picked.uci) ?? (legalMoves[0] as Move);
      const uci = moveToUci(legalMove);
      const primary = picked.candidate ?? candidates[0] ?? null;

      return {
        botId: bot.id,
        uci,
        san: legalMove.san,
        from: legalMove.from,
        to: legalMove.to,
        promotion: legalMove.promotion as PromotionPiece | undefined,
        ponder: picked.wasBlunder || picked.wasRandom ? undefined : (primary?.ponder ?? ponderUci),
        score: primary
          ? toWhiteNormalizedScore(primary.scoreType, primary.scoreVal, sideToMove)
          : undefined,
        depth: primary?.depth ?? 0,
        nodes: primary?.nodes ?? 0,
        nps: primary?.nps ?? 0,
        timeMs: primary?.timeMs ?? Date.now() - startWall,
        wasBlunder: picked.wasBlunder,
        wasRandom: picked.wasRandom,
        engineId: this.engineId,
      };
    });
  }

  public shutdown(): void {
    if (this.proc) {
      try {
        this.proc.stdin.write('quit\n');
      } catch {
        // Ignore pipe errors on shutdown
      }
      this.proc.kill();
      this.proc = null;
    }
    this.rl?.close();
    this.rl = null;
    this.ready = false;
  }
}

const botWorker = new BotEngineWorker();

export async function generateBotMove(req: BotMoveRequest): Promise<BotMoveResult> {
  const bot = getBotById(req.botId);
  if (!bot) {
    throw new Error(`Unknown bot ID "${req.botId}"`);
  }
  return botWorker.playMove(req, bot);
}

export function shutdownBotEngine(): void {
  botWorker.shutdown();
}
