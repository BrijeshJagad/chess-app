import fs from 'fs';
import path from 'path';
import { Chess } from 'chess.js';

export interface TablebaseProbeResult {
  uci: string;
  category: 'win' | 'maybe-win' | 'cursed-win' | 'draw' | 'blessed-loss' | 'maybe-loss' | 'loss' | 'unknown';
  dtm: number | null;
  dtz: number | null;
  wdl: number | null;
  source: 'lichess-syzygy-7man';
}

interface LichessTablebaseMove {
  uci: string;
  category?: string;
  dtm?: number | null;
  dtz?: number | null;
  wdl?: number | null;
}

interface LichessTablebaseResponse {
  category?: string;
  moves?: LichessTablebaseMove[];
}

export function countPiecesOnBoard(fen: string): number {
  const boardPart = fen.trim().split(/\s+/)[0] ?? '';
  let count = 0;
  for (const ch of boardPart) {
    if (/[pnbrqkPNBRQK]/.test(ch)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Resolves a local Syzygy tablebase directory if configured via SYZYGY_PATH
 * or present at d:\Stockfish\syzygy with at least one .rtbw file.
 */
export function resolveLocalSyzygyPath(): string | null {
  const configured = process.env['SYZYGY_PATH'];
  if (configured && configured.trim().length > 0) {
    const resolved = path.resolve(configured.trim());
    if (fs.existsSync(resolved)) {
      return resolved;
    }
  }

  const repoRoot = path.resolve(__dirname, '..', '..', '..');
  const candidates = [
    path.resolve(repoRoot, 'syzygy'),
    path.resolve(process.cwd(), '..', 'syzygy'),
    path.resolve(process.cwd(), 'syzygy'),
  ];

  for (const dir of candidates) {
    if (!fs.existsSync(dir)) continue;
    try {
      const files = fs.readdirSync(dir);
      if (files.some((f) => f.endsWith('.rtbw') || f.endsWith('.rtbz'))) {
        return dir;
      }
    } catch {
      // Ignore unreadable directory
    }
  }

  return null;
}

/**
 * Optional exact 7-piece Syzygy online endgame lookup (Lichess free endpoint).
 * Disabled only when ENABLE_ONLINE_TABLEBASE=false. Gracefully returns null
 * when offline, timed out, rate-limited, or when > 7 pieces remain.
 */
export async function probeOnlineSyzygy7Man(
  fen: string,
  timeoutMs = 1500
): Promise<TablebaseProbeResult | null> {
  if (process.env['ENABLE_ONLINE_TABLEBASE'] === 'false') {
    return null;
  }

  const pieceCount = countPiecesOnBoard(fen);
  if (pieceCount < 2 || pieceCount > 7) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const url = `https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(fen.trim())}`;
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;

    const data = (await res.json()) as LichessTablebaseResponse;
    const moves = data.moves;
    if (!Array.isArray(moves) || moves.length === 0) return null;

    const chess = new Chess(fen);
    const legal = new Set(chess.moves({ verbose: true }).map((m) => `${m.from}${m.to}${m.promotion ?? ''}`));

    // Lichess returns moves already sorted best-first for the side to move
    const best = moves.find((m) => typeof m.uci === 'string' && legal.has(m.uci.toLowerCase()));
    if (!best) return null;

    // From mover's perspective, Lichess move.category reflects the opponent's result after playing it
    const cat = best.category;
    const mappedCategory: TablebaseProbeResult['category'] =
      cat === 'loss'
        ? 'win'
        : cat === 'blessed-loss'
          ? 'cursed-win'
          : cat === 'maybe-loss'
            ? 'maybe-win'
            : cat === 'win'
              ? 'loss'
              : cat === 'cursed-win'
                ? 'blessed-loss'
                : cat === 'maybe-win'
                  ? 'maybe-loss'
                  : cat === 'draw'
                    ? 'draw'
                    : 'unknown';

    return {
      uci: best.uci.toLowerCase(),
      category: mappedCategory,
      dtm: typeof best.dtm === 'number' ? Math.abs(best.dtm) : null,
      dtz: typeof best.dtz === 'number' ? Math.abs(best.dtz) : null,
      wdl: typeof best.wdl === 'number' ? -best.wdl : null,
      source: 'lichess-syzygy-7man',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
