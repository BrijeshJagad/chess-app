'use client';

/**
 * Browser Stockfish 19 Lite WASM Engine (runs inside a Web Worker on the visitor's CPU).
 *
 * Uses multi-threaded `stockfish-19-lite.js` (1.62 MB WASM) automatically when
 * Cross-Origin Isolation (`COOP` + `COEP` headers) enables `SharedArrayBuffer`,
 * and gracefully falls back to `stockfish-19-lite-single.js` (1.76 MB WASM) everywhere else.
 */

import { Chess, type Move } from 'chess.js';
import type { AnalysisResult, EngineScore, PvLine } from '@types-shared/common';
import type { BotProfile } from '@types-shared/multiplayer';
import { lookupClientBook, probeClientSyzygy7Man } from './clientBots';

export interface BrowserEngineInfo {
  ready: boolean;
  threaded: boolean;
  engineId: string;
  threads: number;
  variant: 'wasm-mt' | 'wasm-st';
}

interface ParsedPv extends PvLine {}

function parseScore(
  rawType: string,
  rawVal: number,
  sideToMove: 'w' | 'b',
  wdl?: [number, number, number]
): EngineScore {
  const sign = sideToMove === 'w' ? 1 : -1;
  const val = rawVal * sign;
  if (rawType === 'mate') {
    return {
      type: 'mate',
      value: val,
      normalizedCp: val >= 0 ? 10000 - Math.abs(val) * 10 : -10000 + Math.abs(val) * 10,
      display: val >= 0 ? `#${val}` : `-#${Math.abs(val)}`,
      wdl: wdl
        ? sideToMove === 'w'
          ? { win: wdl[0], draw: wdl[1], loss: wdl[2] }
          : { win: wdl[2], draw: wdl[1], loss: wdl[0] }
        : undefined,
    };
  }
  const pawns = val / 100;
  return {
    type: 'cp',
    value: val,
    normalizedCp: val,
    display: `${pawns >= 0 ? '+' : ''}${pawns.toFixed(2)}`,
    wdl: wdl
      ? sideToMove === 'w'
        ? { win: wdl[0], draw: wdl[1], loss: wdl[2] }
        : { win: wdl[2], draw: wdl[1], loss: wdl[0] }
      : undefined,
  };
}

function parseInfo(line: string, sideToMove: 'w' | 'b'): { pv: ParsedPv; moverCp: number } | null {
  if (!line.startsWith('info ') || !line.includes(' pv ')) return null;
  const toks = line.split(/\s+/);
  let depth = 0;
  let seldepth = 0;
  let multipv = 1;
  let nodes = 0;
  let nps = 0;
  let hashfull = 0;
  let timeMs = 0;
  let scoreType = 'cp';
  let scoreVal = 0;
  let wdl: [number, number, number] | undefined;
  let pv: string[] = [];

  for (let i = 1; i < toks.length; i++) {
    const t = toks[i];
    if (t === 'depth' && toks[i + 1]) depth = Number(toks[++i]);
    else if (t === 'seldepth' && toks[i + 1]) seldepth = Number(toks[++i]);
    else if (t === 'multipv' && toks[i + 1]) multipv = Number(toks[++i]);
    else if (t === 'nodes' && toks[i + 1]) nodes = Number(toks[++i]);
    else if (t === 'nps' && toks[i + 1]) nps = Number(toks[++i]);
    else if (t === 'hashfull' && toks[i + 1]) hashfull = Number(toks[++i]);
    else if (t === 'time' && toks[i + 1]) timeMs = Number(toks[++i]);
    else if (t === 'score' && toks[i + 1] && toks[i + 2]) {
      scoreType = toks[++i] ?? 'cp';
      scoreVal = Number(toks[++i]);
    } else if (t === 'wdl' && toks[i + 1] && toks[i + 2] && toks[i + 3]) {
      wdl = [Number(toks[++i]), Number(toks[++i]), Number(toks[++i])];
    } else if (t === 'pv') {
      pv = toks.slice(i + 1);
      break;
    }
  }

  if (pv.length === 0) return null;
  const moverCp =
    scoreType === 'mate'
      ? scoreVal >= 0
        ? 10000 - Math.abs(scoreVal) * 10
        : -10000 + Math.abs(scoreVal) * 10
      : scoreVal;

  return {
    pv: {
      multipv,
      depth,
      seldepth,
      score: parseScore(scoreType, scoreVal, sideToMove, wdl),
      nodes,
      nps,
      hashfull,
      timeMs,
      pv,
    },
    moverCp,
  };
}

class BrowserStockfishEngine {
  private worker: Worker | null = null;
  private initPromise: Promise<void> | null = null;
  private ready = false;
  private threaded = false;
  private threads = 1;
  private engineId = 'Stockfish 19 Lite WASM';
  private queue: Promise<unknown> = Promise.resolve();
  private listeners: Array<(line: string) => void> = [];

  private currentMultiPv = 1;
  private currentSkill = 20;
  private currentLimitStrength = false;
  private currentUciElo = 1320;
  private currentHash = 32;

  public getInfo(): BrowserEngineInfo {
    return {
      ready: this.ready,
      threaded: this.threaded,
      engineId: this.engineId,
      threads: this.threads,
      variant: this.threaded ? 'wasm-mt' : 'wasm-st',
    };
  }

  public async init(): Promise<void> {
    if (typeof window === 'undefined') {
      throw new Error('Browser Stockfish WASM can only run in the browser');
    }
    if (this.ready && this.worker) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const canMultiThread =
        Boolean((window as { crossOriginIsolated?: boolean }).crossOriginIsolated) &&
        typeof SharedArrayBuffer !== 'undefined';

      const scriptPath = canMultiThread
        ? '/engine/stockfish-19-lite.js'
        : '/engine/stockfish-19-lite-single.js';

      this.threaded = canMultiThread;
      this.threads = canMultiThread
        ? Math.max(1, Math.min(4, navigator.hardwareConcurrency || 2))
        : 1;

      const worker = new Worker(scriptPath);
      this.worker = worker;

      worker.onmessage = (ev: MessageEvent<string>) => {
        const raw = typeof ev.data === 'string' ? ev.data : String(ev.data ?? '');
        for (const line of raw.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          for (const listener of [...this.listeners]) listener(trimmed);
        }
      };

      worker.onerror = (err) => {
        console.error('[BrowserStockfish] Worker error:', err.message);
      };

      const uciWait = this.waitForLines((l) => l === 'uciok', 30000);
      this.send('uci');
      const uciLines = await uciWait;

      for (const l of uciLines) {
        if (l.startsWith('id name ')) {
          this.engineId = `${l.slice(8).trim()} (${canMultiThread ? `WASM ${this.threads}T` : 'WASM 1T'})`;
        }
      }

      if (this.threaded && this.threads > 1) {
        this.send(`setoption name Threads value ${this.threads}`);
      }
      this.send(`setoption name Hash value ${this.currentHash}`);
      this.send('setoption name UCI_ShowWDL value true');

      const readyWait = this.waitForLines((l) => l === 'readyok', 20000);
      this.send('isready');
      await readyWait;
      this.ready = true;
    })().finally(() => {
      this.initPromise = null;
    });

    return this.initPromise;
  }

  private send(cmd: string): void {
    if (!this.worker) throw new Error('Browser Stockfish worker is not running');
    this.worker.postMessage(cmd);
  }

  private waitForLines(pred: (line: string) => boolean, timeoutMs: number): Promise<string[]> {
    return new Promise((resolve, reject) => {
      const lines: string[] = [];
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        this.listeners = this.listeners.filter((l) => l !== handler);
        reject(new Error(`Browser Stockfish UCI timeout (${timeoutMs}ms)`));
      }, timeoutMs);
      const handler = (line: string): void => {
        if (done) return;
        lines.push(line);
        if (pred(line)) {
          done = true;
          clearTimeout(timer);
          this.listeners = this.listeners.filter((l) => l !== handler);
          resolve(lines);
        }
      };
      this.listeners.push(handler);
    });
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      await this.init();
      return task();
    });
    this.queue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  public async analyze(
    fen: string,
    opts: { depth?: number; movetimeMs?: number; multiPv?: number } = {}
  ): Promise<AnalysisResult> {
    const trimmed = fen.trim();
    const sideToMove: 'w' | 'b' = trimmed.split(/\s+/)[1] === 'b' ? 'b' : 'w';
    const depth = Math.max(1, Math.min(20, Math.floor(opts.depth ?? 13)));
    const multiPv = Math.max(1, Math.min(5, Math.floor(opts.multiPv ?? 3)));
    const startWall = Date.now();

    return this.enqueue(async () => {
      if (this.currentLimitStrength) {
        this.send('setoption name UCI_LimitStrength value false');
        this.currentLimitStrength = false;
      }
      if (this.currentSkill !== 20) {
        this.send('setoption name Skill Level value 20');
        this.currentSkill = 20;
      }
      if (this.currentMultiPv !== multiPv) {
        this.send(`setoption name MultiPV value ${multiPv}`);
        this.currentMultiPv = multiPv;
      }

      const readyWait = this.waitForLines((l) => l === 'readyok', 10000);
      this.send('isready');
      await readyWait;

      this.send(`position fen ${trimmed}`);
      const goCmd =
        opts.movetimeMs !== undefined ? `go movetime ${Math.min(8000, opts.movetimeMs)}` : `go depth ${depth}`;
      const bestWait = this.waitForLines((l) => l.startsWith('bestmove '), 30000);
      this.send(goCmd);
      const lines = await bestWait;

      const byPv = new Map<number, PvLine>();
      let bestMove = '(none)';
      let ponder: string | undefined;

      for (const l of lines) {
        if (l.startsWith('info ')) {
          const parsed = parseInfo(l, sideToMove);
          if (parsed) byPv.set(parsed.pv.multipv, parsed.pv);
        } else if (l.startsWith('bestmove ')) {
          const parts = l.split(/\s+/);
          bestMove = parts[1] ?? '(none)';
          if (parts[2] === 'ponder' && parts[3]) ponder = parts[3];
        }
      }

      const pvLines = Array.from(byPv.values()).sort((a, b) => a.multipv - b.multipv);
      const primary = pvLines[0];

      return {
        fen: trimmed,
        bestMove,
        ponder,
        depth: primary?.depth ?? 0,
        seldepth: primary?.seldepth ?? 0,
        nodes: primary?.nodes ?? 0,
        nps: primary?.nps ?? 0,
        hashfull: primary?.hashfull ?? 0,
        timeMs: primary?.timeMs ?? Date.now() - startWall,
        lines: pvLines,
        engineId: this.engineId,
      };
    });
  }

  public async playBotMove(
    fen: string,
    bot: BotProfile
  ): Promise<{ uci: string; san: string; from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n'; label: string }> {
    const chess = new Chess(fen.trim());
    const legalMoves = chess.moves({ verbose: true });
    if (legalMoves.length === 0) throw new Error('No legal moves available');
    if (legalMoves.length === 1) {
      const m = legalMoves[0] as Move;
      return { uci: `${m.from}${m.to}${m.promotion ?? ''}`, san: m.san, from: m.from, to: m.to, promotion: m.promotion as 'q' | 'r' | 'b' | 'n' | undefined, label: 'forced' };
    }

    const isHigh = !bot.engine.useUciElo && (bot.isTheoreticalMax || (bot.elo !== null && bot.elo >= 2200));
    if (isHigh) {
      const bookUci = lookupClientBook(fen);
      if (bookUci) {
        const mv = legalMoves.find((m) => `${m.from}${m.to}${m.promotion ?? ''}` === bookUci);
        if (mv) {
          return { uci: bookUci, san: mv.san, from: mv.from, to: mv.to, promotion: mv.promotion as 'q' | 'r' | 'b' | 'n' | undefined, label: 'Book' };
        }
      }
      const tb = await probeClientSyzygy7Man(fen);
      if (tb) {
        const mv = legalMoves.find((m) => `${m.from}${m.to}${m.promotion ?? ''}` === tb.uci);
        if (mv) {
          return { uci: tb.uci, san: mv.san, from: mv.from, to: mv.to, promotion: mv.promotion as 'q' | 'r' | 'b' | 'n' | undefined, label: `Syzygy-7man (${tb.category})` };
        }
      }
    }

    const sideToMove: 'w' | 'b' = chess.turn();
    const multiPv = Math.min(legalMoves.length, Math.max(1, bot.engine.multiPv, bot.engine.randomTopK));
    const movetimeMs = Math.max(100, Math.min(3500, bot.engine.movetimeMs));

    return this.enqueue(async () => {
      if (this.currentMultiPv !== multiPv) {
        this.send(`setoption name MultiPV value ${multiPv}`);
        this.currentMultiPv = multiPv;
      }

      if (bot.engine.useUciElo && bot.engine.uciElo !== null) {
        const elo = Math.max(1320, Math.min(3190, Math.round(bot.engine.uciElo)));
        if (!this.currentLimitStrength) {
          this.send('setoption name UCI_LimitStrength value true');
          this.currentLimitStrength = true;
        }
        if (this.currentUciElo !== elo) {
          this.send(`setoption name UCI_Elo value ${elo}`);
          this.currentUciElo = elo;
        }
      } else {
        if (this.currentLimitStrength) {
          this.send('setoption name UCI_LimitStrength value false');
          this.currentLimitStrength = false;
        }
        const skill = Math.max(0, Math.min(20, Math.floor(bot.engine.skillLevel)));
        if (this.currentSkill !== skill) {
          this.send(`setoption name Skill Level value ${skill}`);
          this.currentSkill = skill;
        }
      }

      const readyWait = this.waitForLines((l) => l === 'readyok', 10000);
      this.send('isready');
      await readyWait;

      this.send(`position fen ${fen.trim()}`);
      const goCmd =
        bot.engine.depthCap !== null
          ? `go depth ${bot.engine.depthCap} movetime ${movetimeMs}`
          : `go movetime ${movetimeMs}`;
      const bestWait = this.waitForLines((l) => l.startsWith('bestmove '), 25000);
      this.send(goCmd);
      const lines = await bestWait;

      const byPv = new Map<number, { uci: string; moverCp: number }>();
      let bestUci: string | null = null;
      for (const l of lines) {
        if (l.startsWith('info ')) {
          const parsed = parseInfo(l, sideToMove);
          if (parsed && parsed.pv.pv[0]) {
            byPv.set(parsed.pv.multipv, { uci: parsed.pv.pv[0], moverCp: parsed.moverCp });
          }
        } else if (l.startsWith('bestmove ')) {
          bestUci = l.split(/\s+/)[1] ?? null;
        }
      }

      const legalMap = new Map<string, Move>();
      for (const m of legalMoves) legalMap.set(`${m.from}${m.to}${m.promotion ?? ''}`, m);
      const candidates = Array.from(byPv.values())
        .filter((c) => legalMap.has(c.uci))
        .sort((a, b) => b.moverCp - a.moverCp);

      let chosenUci = bestUci && legalMap.has(bestUci) ? bestUci : candidates[0]?.uci ?? `${legalMoves[0]!.from}${legalMoves[0]!.to}${legalMoves[0]!.promotion ?? ''}`;

      const { blunderRate, randomMoveRate, randomTopK, temperatureCp, maxBlunderCpLoss } = bot.engine;
      if (randomMoveRate > 0 && legalMoves.length > 1 && Math.random() < randomMoveRate) {
        const pool = legalMoves.filter((m) => `${m.from}${m.to}${m.promotion ?? ''}` !== chosenUci);
        const pick = pool[Math.floor(Math.random() * pool.length)] ?? legalMoves[0]!;
        chosenUci = `${pick.from}${pick.to}${pick.promotion ?? ''}`;
      } else if (blunderRate > 0 && candidates.length > 1 && Math.random() < blunderRate) {
        const topCp = candidates[0]!.moverCp;
        const pool = candidates.slice(1).filter((c) => topCp - c.moverCp <= maxBlunderCpLoss);
        const pick = pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)]! : candidates[candidates.length - 1]!;
        chosenUci = pick.uci;
      } else if (randomTopK > 1 && temperatureCp > 0 && candidates.length > 1) {
        const pool = candidates.slice(0, Math.min(randomTopK, candidates.length));
        const topCp = pool[0]!.moverCp;
        const weights = pool.map((c) => Math.exp(Math.max(-30, (c.moverCp - topCp) / temperatureCp)));
        const sum = weights.reduce((a, b) => a + b, 0);
        let roll = Math.random() * sum;
        for (let i = 0; i < pool.length; i++) {
          roll -= weights[i] ?? 0;
          if (roll <= 0) {
            chosenUci = pool[i]!.uci;
            break;
          }
        }
      }

      const finalMove = legalMap.get(chosenUci) ?? (legalMoves[0] as Move);
      return {
        uci: `${finalMove.from}${finalMove.to}${finalMove.promotion ?? ''}`,
        san: finalMove.san,
        from: finalMove.from,
        to: finalMove.to,
        promotion: finalMove.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
        label: this.engineId,
      };
    });
  }
}

export const browserStockfish = new BrowserStockfishEngine();
