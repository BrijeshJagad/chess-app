import { Chess } from 'chess.js';

/**
 * Curated zero-latency Grandmaster opening repertoire keyed by normalized FEN
 * (piece placement, active color, castling rights, en-passant square).
 *
 * Used by high-strength / max bots to avoid burning clock time on well-known
 * opening theory and reach deeper middlegame searches with more remaining time.
 */
interface BookEntry {
  moves: string[]; // UCI moves ordered roughly by frequency/strength
  name: string;
}

const RAW_BOOK_LINES: Array<{ name: string; sans: string[] }> = [
  // Open Games (1. e4 e5)
  { name: 'Ruy Lopez — Berlin Defense', sans: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6', 'Bxc6', 'dxc6', 'dxe5', 'Nf5', 'Qxd8+', 'Kxd8'] },
  { name: 'Ruy Lopez — Marshall / Closed', sans: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'O-O', 'c3', 'd6', 'h3'] },
  { name: 'Ruy Lopez — Breyer', sans: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Nb8'] },
  { name: 'Italian Game — Giuoco Pianissimo', sans: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'a5', 'Re1', 'O-O'] },
  { name: 'Italian Game — Two Knights', sans: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Be7', 'O-O', 'O-O', 'Re1', 'd6'] },
  { name: 'Petrov Defense — Main Line', sans: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5', 'Bd3', 'Be7', 'O-O', 'Nc6'] },
  { name: 'Scotch Game — Main Line', sans: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nxc6', 'bxc6', 'e5', 'Qe7', 'Qe2', 'Nd5'] },

  // Sicilian Defenses (1. e4 c5)
  { name: 'Sicilian Najdorf — 6.Bg5', sans: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Bg5', 'e6', 'f4'] },
  { name: 'Sicilian Najdorf — English Attack', sans: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5', 'Nb3', 'Be6', 'f3'] },
  { name: 'Sicilian Sveshnikov', sans: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5', 'Ndb5', 'd6', 'Bg5', 'a6', 'Na3', 'b5'] },
  { name: 'Sicilian Rossolimo', sans: ['e4', 'c5', 'Nf3', 'Nc6', 'Bb5', 'g6', 'O-O', 'Bg7', 'Re1', 'Nf6', 'c3', 'O-O'] },
  { name: 'Sicilian Classical', sans: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'Nc6', 'Bg5', 'e6', 'Qd2', 'a6'] },
  { name: 'Sicilian Kan / Taimanov', sans: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'Nc6', 'Nc3', 'Qc7', 'Be2', 'a6'] },

  // French & Caro-Kann
  { name: 'French Winawer', sans: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3', 'Bxc3+', 'bxc3', 'Ne7'] },
  { name: 'French Classical', sans: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'e5', 'Nfd7', 'f4', 'c5', 'Nf3', 'Nc6'] },
  { name: 'Caro-Kann — Classical', sans: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6', 'h4', 'h6', 'Nf3', 'Nd7'] },
  { name: 'Caro-Kann — Advance', sans: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5', 'Nf3', 'e6', 'Be2', 'c5', 'Be3', 'Qb6'] },

  // Queen's Pawn Games (1. d4)
  { name: "Queen's Gambit Declined — Tartakower", sans: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3', 'h6', 'Bh4', 'b6'] },
  { name: "Queen's Gambit Declined — Ragozin", sans: ['d4', 'd5', 'c4', 'e6', 'Nf3', 'Nf6', 'Nc3', 'Bb4', 'cxd5', 'exd5', 'Bg5', 'h6'] },
  { name: 'Slav Defense — Main Line', sans: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5', 'e3', 'e6', 'Bxc4'] },
  { name: 'Semi-Slav — Meran', sans: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6', 'e3', 'Nbd7', 'Bd3', 'dxc4', 'Bxc4', 'b5'] },
  { name: 'Nimzo-Indian — Classical', sans: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'Qc2', 'O-O', 'a3', 'Bxc3+', 'Qxc3', 'b6'] },
  { name: 'Nimzo-Indian — Rubinstein', sans: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5', 'Nf3', 'c5'] },
  { name: 'Queen’s Indian Defense', sans: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'g3', 'Ba6', 'b3', 'Bb4+', 'Bd2', 'Be7'] },
  { name: 'Grunfeld Defense — Exchange', sans: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'Bg7', 'Bc4', 'c5'] },
  { name: "King's Indian — Mar del Plata", sans: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6'] },
  { name: 'Catalan Opening — Closed', sans: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'Be7', 'Nf3', 'O-O', 'O-O', 'dxc4', 'Qc2', 'a6'] },
  { name: 'London System', sans: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3', 'Nc6', 'Nd2', 'e6', 'Ngf3', 'Bd6'] },

  // Flank Openings (1. c4 / 1. Nf3)
  { name: 'English Opening — Reversed Sicilian', sans: ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6', 'g3', 'd5', 'cxd5', 'Nxd5', 'Bg2'] },
  { name: 'English Opening — Symmetrical', sans: ['c4', 'c5', 'Nf3', 'Nf6', 'Nc3', 'e6', 'g3', 'b6', 'Bg2', 'Bb7', 'O-O', 'Be7'] },
  { name: 'Reti Opening — King’s Indian Attack', sans: ['Nf3', 'd5', 'c4', 'd4', 'e3', 'Nc6', 'exd4', 'Nxd4', 'Nxd4', 'Qxd4', 'Nc3'] },
];

function fenKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}

let cachedBook: Map<string, BookEntry> | null = null;

function buildBook(): Map<string, BookEntry> {
  if (cachedBook) return cachedBook;
  const map = new Map<string, BookEntry>();

  for (const line of RAW_BOOK_LINES) {
    const chess = new Chess();
    for (const san of line.sans) {
      const key = fenKey(chess.fen());
      const move = chess.move(san);
      if (!move) break;
      const uci = `${move.from}${move.to}${move.promotion ?? ''}`;
      const existing = map.get(key);
      if (existing) {
        if (!existing.moves.includes(uci)) {
          existing.moves.push(uci);
        }
      } else {
        map.set(key, { moves: [uci], name: line.name });
      }
    }
  }

  cachedBook = map;
  return map;
}

export interface BookLookupResult {
  uci: string;
  openingName: string;
  candidatesCount: number;
}

/**
 * Returns a verified-legal grandmaster book move in 0ms for known theory positions,
 * or null if the position is out of book.
 */
export function lookupOpeningBook(
  fen: string,
  rng: () => number = Math.random
): BookLookupResult | null {
  const book = buildBook();
  const entry = book.get(fenKey(fen));
  if (!entry || entry.moves.length === 0) return null;

  // Validate against chess.js just in case of custom/corrupt FEN edge cases
  const chess = new Chess(fen);
  const legal = new Set(chess.moves({ verbose: true }).map((m) => `${m.from}${m.to}${m.promotion ?? ''}`));
  const validMoves = entry.moves.filter((m) => legal.has(m));
  if (validMoves.length === 0) return null;

  // Bias lightly toward earlier/mainline choices while retaining variety
  const idx = Math.floor(Math.pow(rng(), 1.35) * validMoves.length);
  const picked = validMoves[Math.min(validMoves.length - 1, idx)] as string;

  return {
    uci: picked,
    openingName: entry.name,
    candidatesCount: validMoves.length,
  };
}

export function getOpeningBookStats(): { positions: number; lines: number } {
  return {
    positions: buildBook().size,
    lines: RAW_BOOK_LINES.length,
  };
}
