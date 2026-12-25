const { spawn } = require('child_process');
const readline = require('readline');
const fs = require('fs');
const path = require('path');
const { Chess } = require('d:/Stockfish/web/node_modules/chess.js/dist/cjs/chess.js');

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? 'true'];
  })
);

const TOTAL_GAMES = Number(args.games || 1000);
const PAIRS = Math.floor(TOTAL_GAMES / 2);
const CONCURRENCY = Number(args.concurrency || 6);
const MOVETIME_MS = Number(args.movetime || 20);
const HASH_MB = Number(args.hash || 16);
const NNUE_DIR = 'd:\\Stockfish\\src';

const ENGINE_NEW = 'd:\\Stockfish\\engine-bench\\stockfish-avxvnni-rel.exe';
const ENGINE_OLD = 'd:\\Stockfish\\src\\stockfish.exe';
const OUT_FILE = args.out || path.join(__dirname, 'match_1000_results.json');

// Generate 500+ unique, balanced opening positions (color-swapped into pairs).
function generateOpenings(count) {
  const openings = [];
  const seen = new Set();

  // First include curated balanced classical 4-ply lines
  const baseLines = [
    ['e4', 'e5', 'Nf3', 'Nc6'],
    ['e4', 'e5', 'Nf3', 'Nf6'],
    ['e4', 'c5', 'Nf3', 'd6'],
    ['e4', 'c5', 'Nf3', 'Nc6'],
    ['e4', 'c5', 'Nf3', 'e6'],
    ['e4', 'e6', 'd4', 'd5'],
    ['e4', 'c6', 'd4', 'd5'],
    ['e4', 'd6', 'd4', 'Nf6'],
    ['e4', 'g6', 'd4', 'Bg7'],
    ['e4', 'd5', 'exd5', 'Qxd5'],
    ['d4', 'd5', 'c4', 'e6'],
    ['d4', 'd5', 'c4', 'c6'],
    ['d4', 'd5', 'c4', 'dxc4'],
    ['d4', 'Nf6', 'c4', 'e6'],
    ['d4', 'Nf6', 'c4', 'g6'],
    ['d4', 'Nf6', 'c4', 'c5'],
    ['d4', 'Nf6', 'Nf3', 'd5'],
    ['d4', 'Nf6', 'Bf4', 'd5'],
    ['d4', 'f5', 'g3', 'Nf6'],
    ['c4', 'e5', 'Nc3', 'Nf6'],
    ['c4', 'c5', 'Nf3', 'Nf6'],
    ['c4', 'Nf6', 'Nc3', 'e6'],
    ['Nf3', 'd5', 'd4', 'Nf6'],
    ['Nf3', 'Nf6', 'c4', 'g6'],
    ['Nf3', 'd5', 'c4', 'd4'],
    ['Nf3', 'c5', 'c4', 'Nc6'],
    ['g3', 'd5', 'Bg2', 'e5'],
    ['b3', 'e5', 'Bb2', 'Nc6'],
  ];

  // Expand all reasonable 4-ply continuations around classical first 2 plies
  const rootPairs = [
    ['e4', 'e5'], ['e4', 'c5'], ['e4', 'e6'], ['e4', 'c6'], ['e4', 'd6'], ['e4', 'g6'], ['e4', 'd5'], ['e4', 'Nf6'],
    ['d4', 'd5'], ['d4', 'Nf6'], ['d4', 'e6'], ['d4', 'f5'], ['d4', 'c5'], ['d4', 'g6'],
    ['c4', 'e5'], ['c4', 'c5'], ['c4', 'Nf6'], ['c4', 'e6'], ['c4', 'd5'], ['c4', 'g6'],
    ['Nf3', 'd5'], ['Nf3', 'Nf6'], ['Nf3', 'c5'], ['Nf3', 'e6'], ['Nf3', 'g6'],
    ['g3', 'd5'], ['g3', 'e5'], ['g3', 'Nf6'],
    ['b3', 'e5'], ['b3', 'd5'],
  ];

  function addFen(sans) {
    const ch = new Chess();
    for (const s of sans) {
      if (!ch.move(s)) return false;
    }
    const fen = ch.fen();
    if (seen.has(fen)) return false;
    seen.add(fen);
    openings.push({ label: sans.join(' '), fen });
    return true;
  }

  for (const line of baseLines) {
    if (openings.length >= count) break;
    addFen(line);
  }

  // Deterministic pseudo-safe expansion across ply 3 and ply 4
  const goodW = new Set(['e4', 'd4', 'c4', 'Nf3', 'Nc3', 'g3', 'Bg2', 'Bb5', 'Bc4', 'Be2', 'Bf4', 'Be3', 'b3', 'a3', 'd3', 'e3', 'c3', 'Nbd2', 'f4', 'h3', 'exd5', 'cxd5', 'dxe5', 'Nxe5', 'Bg5']);
  const goodB = new Set(['e5', 'd5', 'c5', 'Nf6', 'Nc6', 'e6', 'c6', 'd6', 'g6', 'Bg7', 'Be7', 'Bc5', 'Bb4', 'Bf5', 'Bd6', 'a6', 'b6', 'f5', 'exd4', 'cxd4', 'dxc4', 'Nxe4', 'dxe4', 'Qxd5', 'Nxd5', 'Nbd7', 'b5', 'h6']);

  for (const [m1, m2] of rootPairs) {
    if (openings.length >= count) break;
    const ch = new Chess();
    if (!ch.move(m1) || !ch.move(m2)) continue;
    const moves3 = ch.moves().filter((m) => goodW.has(m));
    for (const m3 of moves3) {
      if (openings.length >= count) break;
      const c3 = new Chess(ch.fen());
      if (!c3.move(m3)) continue;
      const moves4 = c3.moves().filter((m) => goodB.has(m));
      for (const m4 of moves4) {
        if (openings.length >= count) break;
        addFen([m1, m2, m3, m4]);
      }
    }
  }

  // Final fallback: 2-ply legal combinations
  if (openings.length < count) {
    const start = new Chess();
    for (const m1 of start.moves()) {
      if (openings.length >= count) break;
      const c1 = new Chess();
      c1.move(m1);
      for (const m2 of c1.moves()) {
        if (openings.length >= count) break;
        addFen([m1, m2]);
      }
    }
  }

  return openings.slice(0, count);
}

class UciEngine {
  constructor(binaryPath, name) {
    this.binaryPath = binaryPath;
    this.name = name;
    this.proc = spawn(binaryPath, [], { cwd: NNUE_DIR, stdio: ['pipe', 'pipe', 'pipe'] });
    this.rl = readline.createInterface({ input: this.proc.stdout });
    this.listeners = [];
    this.nodes = 0;
    this.timeMs = 0;
    this.moves = 0;
    this.rl.on('line', (line) => {
      const t = line.trim();
      if (!t) return;
      for (const fn of [...this.listeners]) fn(t);
    });
    this.proc.on('error', (err) => {
      console.error(`[${name}] spawn error:`, err.message);
    });
  }

  send(cmd) {
    if (this.proc.stdin.writable) this.proc.stdin.write(`${cmd}\n`);
  }

  waitFor(pred, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const lines = [];
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        this.listeners = this.listeners.filter((f) => f !== handler);
        reject(new Error(`${this.name} timeout`));
      }, timeoutMs);
      const handler = (line) => {
        if (done) return;
        lines.push(line);
        if (pred(line)) {
          done = true;
          clearTimeout(timer);
          this.listeners = this.listeners.filter((f) => f !== handler);
          resolve(lines);
        }
      };
      this.listeners.push(handler);
    });
  }

  async init() {
    const uciP = this.waitFor((l) => l === 'uciok');
    this.send('uci');
    await uciP;
    this.send('setoption name Threads value 1');
    this.send(`setoption name Hash value ${HASH_MB}`);
    this.send('setoption name Move Overhead value 10');
    const rP = this.waitFor((l) => l === 'readyok');
    this.send('isready');
    await rP;
  }

  async newGame() {
    this.send('ucinewgame');
    const rP = this.waitFor((l) => l === 'readyok');
    this.send('isready');
    await rP;
  }

  async go(fen, movesUci) {
    const posCmd = movesUci.length > 0
      ? `position fen ${fen} moves ${movesUci.join(' ')}`
      : `position fen ${fen}`;
    this.send(posCmd);
    const wait = this.waitFor((l) => l.startsWith('bestmove '), 20000);
    this.send(`go movetime ${MOVETIME_MS}`);
    const lines = await wait;

    let bestMove = null;
    let scoreCp = 0;
    let isMate = false;
    let mateIn = 0;
    let lastNodes = 0;
    let lastTime = MOVETIME_MS;
    let lastDepth = 0;

    for (const l of lines) {
      if (l.startsWith('info ')) {
        const toks = l.split(/\s+/);
        for (let i = 1; i < toks.length; i++) {
          if (toks[i] === 'depth' && toks[i + 1]) lastDepth = Number(toks[++i]);
          else if (toks[i] === 'nodes' && toks[i + 1]) lastNodes = Number(toks[++i]);
          else if (toks[i] === 'time' && toks[i + 1]) lastTime = Math.max(1, Number(toks[++i]));
          else if (toks[i] === 'score' && toks[i + 1] && toks[i + 2]) {
            const type = toks[++i];
            const val = Number(toks[++i]);
            if (type === 'mate') {
              isMate = true;
              mateIn = val;
              scoreCp = val >= 0 ? 10000 - Math.abs(val) * 10 : -10000 + Math.abs(val) * 10;
            } else {
              isMate = false;
              scoreCp = val;
            }
          }
        }
      } else if (l.startsWith('bestmove ')) {
        bestMove = l.split(/\s+/)[1] || null;
      }
    }

    this.nodes += lastNodes;
    this.timeMs += lastTime;
    this.moves += 1;

    return { bestMove, scoreCp, isMate, mateIn, depth: lastDepth, nodes: lastNodes };
  }

  quit() {
    try { this.send('quit'); } catch {}
    try { this.proc.kill(); } catch {}
    try { this.rl.close(); } catch {}
  }
}

async function playGame(engNew, engOld, openingFen, newIsWhite) {
  const chess = new Chess(openingFen);
  const movesUci = [];
  await engNew.newGame();
  await engOld.newGame();

  let newHighCount = 0;
  let oldHighCount = 0;
  let drawCount = 0;
  let plies = 0;
  let sumDepthNew = 0;
  let movesNew = 0;
  let sumDepthOld = 0;
  let movesOld = 0;

  while (plies < 240) {
    if (chess.isGameOver()) {
      if (chess.isCheckmate()) {
        // Side to move is checkmated
        const whiteWon = chess.turn() === 'b';
        return {
          outcome: (whiteWon === newIsWhite) ? 1 : 0,
          reason: 'checkmate',
          plies,
          avgDepthNew: movesNew ? sumDepthNew / movesNew : 0,
          avgDepthOld: movesOld ? sumDepthOld / movesOld : 0,
        };
      }
      return {
        outcome: 0.5,
        reason: chess.isStalemate() ? 'stalemate' : chess.isThreefoldRepetition() ? 'repetition' : chess.isInsufficientMaterial() ? 'insufficient' : '50move',
        plies,
        avgDepthNew: movesNew ? sumDepthNew / movesNew : 0,
        avgDepthOld: movesOld ? sumDepthOld / movesOld : 0,
      };
    }

    const whiteToMove = chess.turn() === 'w';
    const isNewTurn = whiteToMove === newIsWhite;
    const eng = isNewTurn ? engNew : engOld;
    const res = await eng.go(openingFen, movesUci);

    if (isNewTurn) { sumDepthNew += res.depth; movesNew += 1; }
    else { sumDepthOld += res.depth; movesOld += 1; }

    if (!res.bestMove || res.bestMove === '(none)') {
      return { outcome: isNewTurn ? 0 : 1, reason: 'nomove', plies, avgDepthNew: movesNew ? sumDepthNew / movesNew : 0, avgDepthOld: movesOld ? sumDepthOld / movesOld : 0 };
    }

    const from = res.bestMove.slice(0, 2);
    const to = res.bestMove.slice(2, 4);
    const promotion = res.bestMove.length === 5 ? res.bestMove[4] : undefined;
    const move = chess.move({ from, to, promotion });
    if (!move) {
      return { outcome: isNewTurn ? 0 : 1, reason: 'illegal', plies, avgDepthNew: movesNew ? sumDepthNew / movesNew : 0, avgDepthOld: movesOld ? sumDepthOld / movesOld : 0 };
    }
    movesUci.push(res.bestMove);
    plies += 1;

    // Resign adjudication (Fishtest-like): >= 800cp or mate for 4 consecutive own moves
    if (res.scoreCp >= 800 || (res.isMate && res.mateIn > 0 && res.mateIn <= 20)) {
      if (isNewTurn) newHighCount += 1; else oldHighCount += 1;
      drawCount = 0;
    } else if (res.scoreCp <= -800 || (res.isMate && res.mateIn < 0 && res.mateIn >= -20)) {
      if (isNewTurn) oldHighCount += 1; else newHighCount += 1;
      drawCount = 0;
    } else {
      if (isNewTurn) newHighCount = 0; else oldHighCount = 0;
      if (plies >= 80 && Math.abs(res.scoreCp) <= 10) {
        drawCount += 1;
      } else {
        drawCount = 0;
      }
    }

    if (newHighCount >= 4) {
      return { outcome: 1, reason: 'adj_win', plies, avgDepthNew: movesNew ? sumDepthNew / movesNew : 0, avgDepthOld: movesOld ? sumDepthOld / movesOld : 0 };
    }
    if (oldHighCount >= 4) {
      return { outcome: 0, reason: 'adj_loss', plies, avgDepthNew: movesNew ? sumDepthNew / movesNew : 0, avgDepthOld: movesOld ? sumDepthOld / movesOld : 0 };
    }
    if (drawCount >= 12) {
      return { outcome: 0.5, reason: 'adj_draw', plies, avgDepthNew: movesNew ? sumDepthNew / movesNew : 0, avgDepthOld: movesOld ? sumDepthOld / movesOld : 0 };
    }
  }

  return {
    outcome: 0.5,
    reason: 'maxplies',
    plies,
    avgDepthNew: movesNew ? sumDepthNew / movesNew : 0,
    avgDepthOld: movesOld ? sumDepthOld / movesOld : 0,
  };
}

function erf(x) {
  const s = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}

function stats(wins, losses, draws, ptnml) {
  const n = wins + losses + draws;
  const score = (wins + 0.5 * draws) / n;
  const clamped = Math.max(1e-6, Math.min(1 - 1e-6, score));
  const elo = -400 * Math.log10(1 / clamped - 1);

  const mu = score;
  const wPct = wins / n;
  const dPct = draws / n;
  const lPct = losses / n;
  const variance = wPct * Math.pow(1 - mu, 2) + dPct * Math.pow(0.5 - mu, 2) + lPct * Math.pow(0 - mu, 2);
  const se = Math.sqrt(variance / n);

  const loScore = Math.max(1e-6, mu - 1.96 * se);
  const hiScore = Math.min(1 - 1e-6, mu + 1.96 * se);
  const eloLo = -400 * Math.log10(1 / loScore - 1);
  const eloHi = -400 * Math.log10(1 / hiScore - 1);

  const z = (mu - 0.5) / Math.max(1e-9, se);
  const los = 0.5 * (1 + erf(z / Math.SQRT2));

  return { n, wins, losses, draws, scorePct: score * 100, elo, eloLo, eloHi, eloErr: (eloHi - eloLo) / 2, losPct: los * 100, ptnml };
}

async function main() {
  const t0 = Date.now();
  const openings = generateOpenings(PAIRS);
  console.log(`Starting ${PAIRS * 2} games (${PAIRS} color-swapped pairs) | concurrency=${CONCURRENCY} | movetime=${MOVETIME_MS}ms | Hash=${HASH_MB}MB | Threads=1`);
  console.log(`NEW: ${ENGINE_NEW}`);
  console.log(`OLD: ${ENGINE_OLD}`);

  // Build pair queue
  let nextPair = 0;
  let completedGames = 0;
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let totalPlies = 0;
  let sumDepthNew = 0;
  let sumDepthOld = 0;
  const reasons = {};
  const ptnml = [0, 0, 0, 0, 0]; // 0.0, 0.5, 1.0, 1.5, 2.0 points in a pair

  let totalNodesNew = 0, totalMsNew = 0;
  let totalNodesOld = 0, totalMsOld = 0;

  async function worker() {
    const engNew = new UciEngine(ENGINE_NEW, 'NEW-AVXVNNI');
    const engOld = new UciEngine(ENGINE_OLD, 'OLD-DEBUG');
    await Promise.all([engNew.init(), engOld.init()]);

    try {
      while (true) {
        const idx = nextPair++;
        if (idx >= PAIRS) break;
        const op = openings[idx];

        // Game 1: NEW = White, OLD = Black
        const g1 = await playGame(engNew, engOld, op.fen, true);
        // Game 2: NEW = Black, OLD = White
        const g2 = await playGame(engNew, engOld, op.fen, false);

        for (const g of [g1, g2]) {
          completedGames += 1;
          totalPlies += g.plies;
          sumDepthNew += g.avgDepthNew;
          sumDepthOld += g.avgDepthOld;
          reasons[g.reason] = (reasons[g.reason] || 0) + 1;
          if (g.outcome === 1) wins += 1;
          else if (g.outcome === 0) losses += 1;
          else draws += 1;
        }

        const pairPts = g1.outcome + g2.outcome;
        const bucket = Math.round(pairPts * 2); // 0..4
        ptnml[bucket] += 1;

        if (completedGames % 100 === 0 || completedGames === PAIRS * 2) {
          const s = stats(wins, losses, draws, ptnml);
          const elapsedS = ((Date.now() - t0) / 1000).toFixed(1);
          console.log(`[${completedGames}/${PAIRS * 2}] ${elapsedS}s | W:${wins} L:${losses} D:${draws} | Score:${s.scorePct.toFixed(2)}% | Elo:${s.elo >= 0 ? '+' : ''}${s.elo.toFixed(1)} ±${s.eloErr.toFixed(1)} | LOS:${s.losPct.toFixed(2)}% | Ptnml:[${ptnml.join(',')}]`);
        }
      }
    } finally {
      totalNodesNew += engNew.nodes;
      totalMsNew += engNew.timeMs;
      totalNodesOld += engOld.nodes;
      totalMsOld += engOld.timeMs;
      engNew.quit();
      engOld.quit();
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, PAIRS) }, () => worker()));

  const wallS = (Date.now() - t0) / 1000;
  const s = stats(wins, losses, draws, ptnml);
  const npsNew = totalMsNew > 0 ? Math.round((totalNodesNew / totalMsNew) * 1000) : 0;
  const npsOld = totalMsOld > 0 ? Math.round((totalNodesOld / totalMsOld) * 1000) : 0;
  const avgDepthNew = completedGames ? Number((sumDepthNew / completedGames).toFixed(2)) : 0;
  const avgDepthOld = completedGames ? Number((sumDepthOld / completedGames).toFixed(2)) : 0;

  const summary = {
    engineNew: ENGINE_NEW,
    engineOld: ENGINE_OLD,
    config: { totalGames: PAIRS * 2, pairs: PAIRS, concurrency: CONCURRENCY, movetimeMs: MOVETIME_MS, hashMb: HASH_MB, threads: 1 },
    wallSeconds: Number(wallS.toFixed(2)),
    results: s,
    avgPlies: Number((totalPlies / completedGames).toFixed(1)),
    avgDepthNew,
    avgDepthOld,
    npsNew,
    npsOld,
    speedupRatio: npsOld > 0 ? Number((npsNew / npsOld).toFixed(3)) : 0,
    reasons,
  };

  fs.writeFileSync(OUT_FILE, JSON.stringify(summary, null, 2));
  console.log('\n=== FINAL SUMMARY ===');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
