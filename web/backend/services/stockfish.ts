import { spawn, ChildProcessWithoutNullStreams } from 'child_process';
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import logger from './logger';
import { engineAnalysesTotal, engineAnalysisDuration, engineLastNps, engineReadyGauge } from './metrics';
import { resolveLocalSyzygyPath } from '../bots/tablebase';
import {
  AnalysisRequest,
  AnalysisResult,
  BenchResult,
  EngineOptionInfo,
  EngineScore,
  EngineStatus,
  EvalResult,
  PerftResult,
  PvLine,
} from '../../types/common';

const DEFAULT_NNUE_NAME = 'nn-c4ea7c94357a.nnue';
const DEFAULT_REFERENCE_BENCH = Number(process.env['STOCKFISH_REFERENCE_BENCH'] || 2812857);
const DEFAULT_THREADS = Math.max(1, Math.min(8, Number(process.env['STOCKFISH_THREADS'] || 2)));
const DEFAULT_HASH_MB = Math.max(16, Math.min(1024, Number(process.env['STOCKFISH_HASH_MB'] || 64)));
const MAX_DEPTH = Math.max(1, Math.min(30, Number(process.env['STOCKFISH_MAX_DEPTH'] || 20)));
const MAX_MOVETIME_MS = Math.max(100, Math.min(15000, Number(process.env['STOCKFISH_MAX_MOVETIME_MS'] || 5000)));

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

function resolveDefaultBinaryPath(): string {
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

function parseOptionLine(line: string): EngineOptionInfo | null {
  const nameMatch = line.match(/^option name (.+?) type (\S+)(.*)$/);
  if (!nameMatch) return null;
  const name = nameMatch[1] ?? '';
  const type = nameMatch[2] ?? '';
  const rest = nameMatch[3] ?? '';

  const info: EngineOptionInfo = { name, type };
  const defMatch = rest.match(/\bdefault\s+(.+?)(?=\s+(?:min|max|var)\b|$)/);
  if (defMatch?.[1] !== undefined) info.default = defMatch[1].trim();
  const minMatch = rest.match(/\bmin\s+(-?\d+)/);
  if (minMatch?.[1] !== undefined) info.min = minMatch[1];
  const maxMatch = rest.match(/\bmax\s+(-?\d+)/);
  if (maxMatch?.[1] !== undefined) info.max = maxMatch[1];
  const vars = Array.from(rest.matchAll(/\bvar\s+(\S+)/g)).map((m) => m[1] ?? '').filter(Boolean);
  if (vars.length > 0) info.vars = vars;
  return info;
}

function parseScore(rawType: string, rawVal: number, sideToMove: 'w' | 'b', wdlParts?: [number, number, number]): EngineScore {
  const sign = sideToMove === 'w' ? 1 : -1;
  const normalizedVal = rawVal * sign;

  let display: string;
  let normalizedCp: number;
  if (rawType === 'mate') {
    display = normalizedVal >= 0 ? `#${normalizedVal}` : `-#${Math.abs(normalizedVal)}`;
    normalizedCp = normalizedVal >= 0 ? 10000 - Math.abs(normalizedVal) * 10 : -10000 + Math.abs(normalizedVal) * 10;
  } else {
    const pawns = normalizedVal / 100;
    display = `${pawns >= 0 ? '+' : ''}${pawns.toFixed(2)}`;
    normalizedCp = normalizedVal;
  }

  const score: EngineScore = {
    type: rawType === 'mate' ? 'mate' : 'cp',
    value: normalizedVal,
    normalizedCp,
    display,
  };

  if (wdlParts) {
    const [a, d, b] = wdlParts;
    score.wdl = sideToMove === 'w'
      ? { win: a, draw: d, loss: b }
      : { win: b, draw: d, loss: a };
  }

  return score;
}

function parseInfoLine(line: string, sideToMove: 'w' | 'b'): PvLine | null {
  if (!line.startsWith('info ') || !line.includes(' pv ')) return null;
  const tokens = line.split(/\s+/);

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

  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === 'depth' && tokens[i + 1]) depth = Number(tokens[++i]);
    else if (tok === 'seldepth' && tokens[i + 1]) seldepth = Number(tokens[++i]);
    else if (tok === 'multipv' && tokens[i + 1]) multipv = Number(tokens[++i]);
    else if (tok === 'nodes' && tokens[i + 1]) nodes = Number(tokens[++i]);
    else if (tok === 'nps' && tokens[i + 1]) nps = Number(tokens[++i]);
    else if (tok === 'hashfull' && tokens[i + 1]) hashfull = Number(tokens[++i]);
    else if (tok === 'time' && tokens[i + 1]) timeMs = Number(tokens[++i]);
    else if (tok === 'score' && tokens[i + 1] && tokens[i + 2]) {
      scoreType = tokens[++i] ?? 'cp';
      scoreVal = Number(tokens[++i]);
    } else if (tok === 'wdl' && tokens[i + 1] && tokens[i + 2] && tokens[i + 3]) {
      wdl = [Number(tokens[++i]), Number(tokens[++i]), Number(tokens[++i])];
    } else if (tok === 'pv') {
      pv = tokens.slice(i + 1);
      break;
    }
  }

  if (pv.length === 0) return null;

  return {
    multipv,
    depth,
    seldepth,
    score: parseScore(scoreType, scoreVal, sideToMove, wdl),
    nodes,
    nps,
    hashfull,
    timeMs,
    pv,
  };
}

class StockfishService {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private rl: readline.Interface | null = null;
  private ready = false;
  private initializing: Promise<void> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private queueDepth = 0;

  private readonly binaryPath: string;
  private readonly nnueDir: string;
  private readonly nnueFile: string;
  private readonly startedAt = Date.now();

  private engineId = 'Stockfish';
  private authors = 'the Stockfish developers';
  private options: EngineOptionInfo[] = [];
  private threads = DEFAULT_THREADS;
  private hashMb = DEFAULT_HASH_MB;
  private currentMultiPv = 1;
  private currentSkill = 20;
  private totalAnalyses = 0;
  private lastNps = 0;

  private lineListeners: Array<(line: string) => void> = [];

  constructor() {
    this.binaryPath = resolveDefaultBinaryPath();
    this.nnueDir = resolveNnueDir(this.binaryPath);
    this.nnueFile = DEFAULT_NNUE_NAME;
  }

  private get nnueLoaded(): boolean {
    return fs.existsSync(path.join(this.nnueDir, this.nnueFile));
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
      let done = false;

      const cleanup = (timer: NodeJS.Timeout): void => {
        clearTimeout(timer);
        const idx = this.lineListeners.indexOf(handler);
        if (idx !== -1) this.lineListeners.splice(idx, 1);
      };

      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        cleanup(timer);
        reject(new Error(`Stockfish UCI response timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      const handler = (line: string): void => {
        if (done) return;
        collected.push(line);
        if (predicate(line)) {
          done = true;
          cleanup(timer);
          resolve(collected);
        }
      };

      this.lineListeners.push(handler);
    });
  }

  private send(cmd: string): void {
    if (!this.proc || !this.proc.stdin.writable) {
      throw new Error('Stockfish engine process is not running');
    }
    this.proc.stdin.write(`${cmd}\n`);
  }

  public async init(): Promise<void> {
    if (this.ready && this.proc) return;
    if (this.initializing) return this.initializing;

    this.initializing = (async () => {
      if (!fs.existsSync(this.binaryPath)) {
        engineReadyGauge.set(0);
        logger.warn('engine.binary_missing', `Stockfish binary not found at ${this.binaryPath}`);
        return;
      }

      logger.info('engine.starting', `Launching Stockfish engine from ${this.binaryPath}`, {
        nnueDir: this.nnueDir,
        nnuePresent: this.nnueLoaded,
        threads: this.threads,
        hashMb: this.hashMb,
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
          logger.debug('engine.stderr', text);
        }
      });

      proc.on('exit', (code, signal) => {
        logger.warn('engine.exited', `Stockfish process exited (code=${code}, signal=${signal})`);
        this.ready = false;
        this.proc = null;
        this.rl?.close();
        this.rl = null;
        engineReadyGauge.set(0);
      });

      proc.on('error', (err) => {
        logger.error('engine.spawn_error', `Failed to spawn Stockfish: ${err.message}`, err);
        this.ready = false;
        engineReadyGauge.set(0);
      });

      const uciPromise = this.waitForLines((l) => l === 'uciok', 10000);
      this.send('uci');
      const uciLines = await uciPromise;

      const parsedOptions: EngineOptionInfo[] = [];
      for (const l of uciLines) {
        if (l.startsWith('id name ')) this.engineId = l.slice(8).trim();
        else if (l.startsWith('id author ')) this.authors = l.slice(10).trim();
        else if (l.startsWith('option ')) {
          const opt = parseOptionLine(l);
          if (opt) parsedOptions.push(opt);
        }
      }
      this.options = parsedOptions;

      this.send(`setoption name Threads value ${this.threads}`);
      this.send(`setoption name Hash value ${this.hashMb}`);
      this.send('setoption name UCI_ShowWDL value true');

      const localSyzygy = resolveLocalSyzygyPath();
      if (localSyzygy) {
        this.send(`setoption name SyzygyPath value ${localSyzygy}`);
        logger.info('engine.syzygy_loaded', `Local Syzygy tablebases enabled from ${localSyzygy}`);
      }

      const readyPromise = this.waitForLines((l) => l === 'readyok', 15000);
      this.send('isready');
      await readyPromise;

      this.ready = true;
      engineReadyGauge.set(1);
      logger.info('engine.ready', `${this.engineId} ready (Threads=${this.threads}, Hash=${this.hashMb}MB)`);
    })().finally(() => {
      this.initializing = null;
    });

    return this.initializing;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    this.queueDepth += 1;
    const run = this.queue.then(async () => {
      await this.init();
      if (!this.ready) {
        throw new Error(`Stockfish engine unavailable (binary missing at ${this.binaryPath})`);
      }
      return task();
    });

    this.queue = run.then(
      () => undefined,
      () => undefined
    ).finally(() => {
      this.queueDepth = Math.max(0, this.queueDepth - 1);
    });

    return run;
  }

  public getStatus(): EngineStatus {
    return {
      ready: this.ready,
      engineId: this.engineId,
      authors: this.authors,
      binaryPath: this.binaryPath,
      nnueFile: this.nnueFile,
      nnueLoaded: this.nnueLoaded,
      threads: this.threads,
      hashMb: this.hashMb,
      queueDepth: this.queueDepth,
      totalAnalyses: this.totalAnalyses,
      lastNps: this.lastNps,
      referenceBench: DEFAULT_REFERENCE_BENCH,
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      options: this.options,
    };
  }

  public async analyze(req: AnalysisRequest): Promise<AnalysisResult> {
    const startWall = Date.now();
    const fenParts = req.fen.trim().split(/\s+/);
    const sideToMove: 'w' | 'b' = fenParts[1] === 'b' ? 'b' : 'w';

    const depth = Math.max(1, Math.min(MAX_DEPTH, Math.floor(req.depth ?? 14)));
    const movetimeMs = req.movetimeMs !== undefined
      ? Math.max(100, Math.min(MAX_MOVETIME_MS, Math.floor(req.movetimeMs)))
      : undefined;
    const multiPv = Math.max(1, Math.min(5, Math.floor(req.multiPv ?? 3)));
    const skillLevel = Math.max(0, Math.min(20, Math.floor(req.skillLevel ?? 20)));

    return this.enqueue(async () => {
      if (multiPv !== this.currentMultiPv) {
        this.send(`setoption name MultiPV value ${multiPv}`);
        this.currentMultiPv = multiPv;
      }
      if (skillLevel !== this.currentSkill) {
        this.send(`setoption name Skill Level value ${skillLevel}`);
        this.currentSkill = skillLevel;
      }

      const readyWait = this.waitForLines((l) => l === 'readyok', 5000);
      this.send('isready');
      await readyWait;

      this.send(`position fen ${req.fen.trim()}`);
      const goCmd = movetimeMs !== undefined ? `go movetime ${movetimeMs}` : `go depth ${depth}`;
      const waitTimeout = Math.max(20000, (movetimeMs ?? 15000) + 10000);
      const bestWait = this.waitForLines((l) => l.startsWith('bestmove '), waitTimeout);
      this.send(goCmd);
      const lines = await bestWait;

      const pvByIdx = new Map<number, PvLine>();
      let bestMove = '(none)';
      let ponder: string | undefined;

      for (const l of lines) {
        if (l.startsWith('info ')) {
          const parsed = parseInfoLine(l, sideToMove);
          if (parsed) {
            pvByIdx.set(parsed.multipv, parsed);
          }
        } else if (l.startsWith('bestmove ')) {
          const parts = l.split(/\s+/);
          bestMove = parts[1] ?? '(none)';
          if (parts[2] === 'ponder' && parts[3]) {
            ponder = parts[3];
          }
        }
      }

      const pvLines = Array.from(pvByIdx.values()).sort((a, b) => a.multipv - b.multipv);
      const primary = pvLines[0];
      const elapsedSeconds = (Date.now() - startWall) / 1000;

      this.totalAnalyses += 1;
      if (primary?.nps) {
        this.lastNps = primary.nps;
        engineLastNps.set(primary.nps);
      }
      engineAnalysesTotal.inc({ operation: 'analyze' });
      engineAnalysisDuration.observe({ operation: 'analyze' }, elapsedSeconds);

      return {
        fen: req.fen.trim(),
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

  public async staticEval(fen: string): Promise<EvalResult> {
    const startWall = Date.now();
    return this.enqueue(async () => {
      this.send(`position fen ${fen.trim()}`);
      const evalWait = this.waitForLines((l) => l.startsWith('Final evaluation') || l.startsWith('NNUE evaluation'), 10000);
      this.send('eval');
      const lines = await evalWait;

      // Flush with isready so any trailing eval lines complete cleanly
      const readyWait = this.waitForLines((l) => l === 'readyok', 5000);
      this.send('isready');
      const trailing = await readyWait;

      const fullLines = [...lines, ...trailing.filter((l) => l !== 'readyok')];
      const rawOutput = fullLines.join('\n');

      const nnueMatch = rawOutput.match(/NNUE evaluation\s+([+-]?\d+\.\d+)/);
      const classicalMatch = rawOutput.match(/Classical evaluation\s+([+-]?\d+\.\d+)/);
      const finalMatch = rawOutput.match(/Final evaluation\s+([+-]?\d+\.\d+)/);

      engineAnalysesTotal.inc({ operation: 'eval' });
      engineAnalysisDuration.observe({ operation: 'eval' }, (Date.now() - startWall) / 1000);

      return {
        fen: fen.trim(),
        nnueEval: nnueMatch?.[1] !== undefined ? Number(nnueMatch[1]) : undefined,
        classicalEval: classicalMatch?.[1] !== undefined ? Number(classicalMatch[1]) : undefined,
        finalEval: finalMatch?.[1] !== undefined ? Number(finalMatch[1]) : undefined,
        rawOutput,
      };
    });
  }

  public async perft(fen: string, depth: number): Promise<PerftResult> {
    const safeDepth = Math.max(1, Math.min(5, Math.floor(depth)));
    const startWall = Date.now();

    return this.enqueue(async () => {
      this.send(`position fen ${fen.trim()}`);
      const perftWait = this.waitForLines((l) => l.startsWith('Nodes searched:'), 30000);
      this.send(`go perft ${safeDepth}`);
      const lines = await perftWait;

      const divide: Array<{ move: string; nodes: number }> = [];
      let totalNodes = 0;

      for (const l of lines) {
        const divMatch = l.match(/^([a-h][1-8][a-h][1-8][qrbn]?):\s*(\d+)$/);
        if (divMatch?.[1] && divMatch[2]) {
          divide.push({ move: divMatch[1], nodes: Number(divMatch[2]) });
        }
        const totalMatch = l.match(/^Nodes searched:\s*(\d+)$/);
        if (totalMatch?.[1]) {
          totalNodes = Number(totalMatch[1]);
        }
      }

      const timeMs = Math.max(1, Date.now() - startWall);
      engineAnalysesTotal.inc({ operation: 'perft' });
      engineAnalysisDuration.observe({ operation: 'perft' }, timeMs / 1000);

      return {
        fen: fen.trim(),
        depth: safeDepth,
        totalNodes,
        timeMs,
        nodesPerSecond: Math.round((totalNodes / timeMs) * 1000),
        divide,
      };
    });
  }

  public async runBench(hashMb = 16, threads = 1, depth = 13): Promise<BenchResult> {
    if (!fs.existsSync(this.binaryPath)) {
      throw new Error(`Stockfish binary not found at ${this.binaryPath}`);
    }

    const safeHash = Math.max(16, Math.min(256, Math.floor(hashMb)));
    const safeThreads = Math.max(1, Math.min(4, Math.floor(threads)));
    const safeDepth = Math.max(1, Math.min(16, Math.floor(depth)));
    const startWall = Date.now();

    return new Promise((resolve, reject) => {
      const child = spawn(
        this.binaryPath,
        ['bench', String(safeHash), String(safeThreads), String(safeDepth)],
        { cwd: this.nnueDir, stdio: ['ignore', 'ignore', 'pipe'] }
      );

      let stderr = '';
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
      });

      const timer = setTimeout(() => {
        child.kill();
        reject(new Error('Benchmark timed out after 90 seconds'));
      }, 90000);

      child.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        if (code !== 0) {
          reject(new Error(`Benchmark exited with code ${code}: ${stderr.slice(-500)}`));
          return;
        }

        const timeMatch = stderr.match(/Total time \(ms\)\s*:\s*(\d+)/);
        const nodesMatch = stderr.match(/Nodes searched\s*:\s*(\d+)/);
        const npsMatch = stderr.match(/Nodes\/second\s*:\s*(\d+)/);

        const timeMs = timeMatch?.[1] ? Number(timeMatch[1]) : Date.now() - startWall;
        const nodesSearched = nodesMatch?.[1] ? Number(nodesMatch[1]) : 0;
        const nodesPerSecond = npsMatch?.[1]
          ? Number(npsMatch[1])
          : Math.round((nodesSearched / Math.max(1, timeMs)) * 1000);

        const summaryLines = stderr
          .split(/\r?\n/)
          .filter((l) => l.includes('Total time') || l.includes('Nodes searched') || l.includes('Nodes/second') || l.includes('====='))
          .join('\n');

        engineLastNps.set(nodesPerSecond);
        this.lastNps = nodesPerSecond;
        engineAnalysesTotal.inc({ operation: 'bench' });
        engineAnalysisDuration.observe({ operation: 'bench' }, (Date.now() - startWall) / 1000);

        logger.info('engine.bench_complete', `Bench completed: ${nodesSearched} nodes @ ${nodesPerSecond} nps`, {
          nodesSearched,
          nodesPerSecond,
          timeMs,
          signatureMatch: safeHash === 16 && safeThreads === 1 && safeDepth === 13
            ? nodesSearched === DEFAULT_REFERENCE_BENCH
            : undefined,
        });

        resolve({
          nodesSearched,
          timeMs,
          nodesPerSecond,
          referenceSignature: DEFAULT_REFERENCE_BENCH,
          signatureMatch: nodesSearched === DEFAULT_REFERENCE_BENCH,
          depth: safeDepth,
          hashMb: safeHash,
          threads: safeThreads,
          rawSummary: summaryLines || stderr.slice(-400),
        });
      });
    });
  }

  public shutdown(): void {
    if (this.proc) {
      try {
        this.proc.stdin.write('quit\n');
      } catch {
        // Ignore write errors on shutdown
      }
      this.proc.kill();
      this.proc = null;
    }
    this.rl?.close();
    this.rl = null;
    this.ready = false;
    engineReadyGauge.set(0);
  }
}

export const stockfishService = new StockfishService();
