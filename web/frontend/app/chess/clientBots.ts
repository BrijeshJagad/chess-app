import { Chess } from 'chess.js';
import type { BotProfile } from '@types-shared/multiplayer';

/**
 * Standalone client-side bot roster used when running as a static Cloudflare Pages
 * app with Browser Stockfish 19 WASM (zero server dependency).
 */
export const CLIENT_BOT_CATALOG: BotProfile[] = [
  {
    id: 'sprout-250',
    name: 'Sprout',
    title: null,
    elo: 250,
    eloLabel: '250',
    ratingBadge: 'Novice',
    tier: 'beginner',
    isTheoreticalMax: false,
    initials: 'SP',
    accentColor: '#84CC16',
    secondaryColor: '#365314',
    playstyle: 'Curious & chaotic',
    openingTendencies: ['Random pawn moves', 'Early queen sorties'],
    bio: 'Just learned how the pieces move. Leaves pieces hanging regularly — perfect for your first wins.',
    engineNotes: 'Depth 1 + calibrated beginner blunder/random sampling.',
    engine: { useUciElo: false, uciElo: null, skillLevel: 0, depthCap: 1, movetimeMs: 120, multiPv: 6, blunderRate: 0.45, randomMoveRate: 0.35, randomTopK: 6, temperatureCp: 320, maxBlunderCpLoss: 900, threads: 1, hashMb: 16 },
  },
  {
    id: 'woody-400',
    name: 'Woody',
    title: null,
    elo: 400,
    eloLabel: '400',
    ratingBadge: 'Beginner',
    tier: 'beginner',
    isTheoreticalMax: false,
    initials: 'WD',
    accentColor: '#A3E635',
    secondaryColor: '#3F6212',
    playstyle: 'Enthusiastic attacker',
    openingTendencies: ['Scholar’s mate tries', 'Single-move threats'],
    bio: 'Loves pushing pawns and making quick threats, though frequently misses replies.',
    engineNotes: 'Depth 1 + MultiPV softmax and blunder sampling.',
    engine: { useUciElo: false, uciElo: null, skillLevel: 0, depthCap: 1, movetimeMs: 140, multiPv: 5, blunderRate: 0.34, randomMoveRate: 0.2, randomTopK: 5, temperatureCp: 240, maxBlunderCpLoss: 680, threads: 1, hashMb: 16 },
  },
  {
    id: 'spark-500',
    name: 'Spark',
    title: null,
    elo: 500,
    eloLabel: '500',
    ratingBadge: 'Beginner',
    tier: 'beginner',
    isTheoreticalMax: false,
    initials: 'SK',
    accentColor: '#22C55E',
    secondaryColor: '#14532D',
    playstyle: 'Active & playful',
    openingTendencies: ['Italian Game', 'Center Pawn thrusts'],
    bio: 'Develops pieces occasionally and grabs hanging material, while still making classic beginner oversights.',
    engineNotes: 'Depth 2 + controlled blunder rate.',
    engine: { useUciElo: false, uciElo: null, skillLevel: 0, depthCap: 2, movetimeMs: 160, multiPv: 5, blunderRate: 0.26, randomMoveRate: 0.12, randomTopK: 5, temperatureCp: 190, maxBlunderCpLoss: 520, threads: 1, hashMb: 16 },
  },
  {
    id: 'cobalt-700',
    name: 'Cobalt',
    title: null,
    elo: 700,
    eloLabel: '700',
    ratingBadge: 'Casual',
    tier: 'casual',
    isTheoreticalMax: false,
    initials: 'CB',
    accentColor: '#06B6D4',
    secondaryColor: '#164E63',
    playstyle: 'Practical & direct',
    openingTendencies: ['Four Knights', 'Scandinavian Defense'],
    bio: 'Protects most pieces and notices simple one-move captures and mates.',
    engineNotes: 'Depth 3 + mild inaccuracy sampling.',
    engine: { useUciElo: false, uciElo: null, skillLevel: 1, depthCap: 3, movetimeMs: 190, multiPv: 4, blunderRate: 0.18, randomMoveRate: 0.06, randomTopK: 4, temperatureCp: 145, maxBlunderCpLoss: 380, threads: 1, hashMb: 16 },
  },
  {
    id: 'tactician-900',
    name: 'Tactician',
    title: null,
    elo: 900,
    eloLabel: '900',
    ratingBadge: 'Casual',
    tier: 'casual',
    isTheoreticalMax: false,
    initials: 'TC',
    accentColor: '#0EA5E9',
    secondaryColor: '#0C4A6E',
    playstyle: 'Trappy & opportunistic',
    openingTendencies: ['Fried Liver Attack', 'London System'],
    bio: 'Looks for forks, pins, and simple back-rank tactics while occasionally misjudging positional trades.',
    engineNotes: 'Depth 4 + top-K softmax sampling.',
    engine: { useUciElo: false, uciElo: null, skillLevel: 2, depthCap: 4, movetimeMs: 220, multiPv: 4, blunderRate: 0.12, randomMoveRate: 0.02, randomTopK: 4, temperatureCp: 110, maxBlunderCpLoss: 290, threads: 1, hashMb: 16 },
  },
  {
    id: 'club-1100',
    name: 'Club',
    title: null,
    elo: 1100,
    eloLabel: '1100',
    ratingBadge: 'Club',
    tier: 'club',
    isTheoreticalMax: false,
    initials: 'CL',
    accentColor: '#3B82F6',
    secondaryColor: '#1E3A8A',
    playstyle: 'Solid fundamentals',
    openingTendencies: ['Queen’s Gambit', 'Caro-Kann'],
    bio: 'Castles early, fights for the center, and converts clear material advantages steadily.',
    engineNotes: 'Depth 5 + light inaccuracy sampling.',
    engine: { useUciElo: false, uciElo: null, skillLevel: 3, depthCap: 5, movetimeMs: 260, multiPv: 3, blunderRate: 0.06, randomMoveRate: 0, randomTopK: 3, temperatureCp: 75, maxBlunderCpLoss: 220, threads: 1, hashMb: 16 },
  },
  {
    id: 'strategist-1300',
    name: 'Strategist',
    title: null,
    elo: 1300,
    eloLabel: '1300',
    ratingBadge: 'Club',
    tier: 'club',
    isTheoreticalMax: false,
    initials: 'ST',
    accentColor: '#6366F1',
    secondaryColor: '#312E81',
    playstyle: 'Measured & principled',
    openingTendencies: ['Ruy Lopez', 'French Defense'],
    bio: 'Follows classical opening structure and punishes reckless pawn grabs consistently.',
    engineNotes: 'Native Stockfish UCI_LimitStrength=true, UCI_Elo=1320.',
    engine: { useUciElo: true, uciElo: 1320, skillLevel: 0, depthCap: 7, movetimeMs: 280, multiPv: 1, blunderRate: 0, randomMoveRate: 0, randomTopK: 1, temperatureCp: 0, maxBlunderCpLoss: 0, threads: 1, hashMb: 16 },
  },
  {
    id: 'vanguard-1500',
    name: 'Vanguard',
    title: null,
    elo: 1500,
    eloLabel: '1500',
    ratingBadge: 'Intermediate',
    tier: 'advanced',
    isTheoreticalMax: false,
    initials: 'VG',
    accentColor: '#7C3AED',
    secondaryColor: '#4C1D95',
    playstyle: 'Energetic & sharp',
    openingTendencies: ['Sicilian Dragon', 'King’s Indian'],
    bio: 'Calculates two- to three-move tactical combinations cleanly and stays alert in endgames.',
    engineNotes: 'Native Stockfish UCI_LimitStrength=true, UCI_Elo=1500.',
    engine: { useUciElo: true, uciElo: 1500, skillLevel: 2, depthCap: 8, movetimeMs: 320, multiPv: 1, blunderRate: 0, randomMoveRate: 0, randomTopK: 1, temperatureCp: 0, maxBlunderCpLoss: 0, threads: 1, hashMb: 16 },
  },
  {
    id: 'candidate-1700',
    name: 'Candidate',
    title: null,
    elo: 1700,
    eloLabel: '1700',
    ratingBadge: 'Advanced',
    tier: 'advanced',
    isTheoreticalMax: false,
    initials: 'CN',
    accentColor: '#8B5CF6',
    secondaryColor: '#4C1D95',
    playstyle: 'Balanced & resilient',
    openingTendencies: ['Sicilian Najdorf', 'Nimzo-Indian'],
    bio: 'Combines solid positional instincts with sharp tactical calculation.',
    engineNotes: 'Native Stockfish UCI_LimitStrength=true, UCI_Elo=1700.',
    engine: { useUciElo: true, uciElo: 1700, skillLevel: 4, depthCap: 10, movetimeMs: 380, multiPv: 1, blunderRate: 0, randomMoveRate: 0, randomTopK: 1, temperatureCp: 0, maxBlunderCpLoss: 0, threads: 1, hashMb: 32 },
  },
  {
    id: 'expert-1900',
    name: 'Expert',
    title: null,
    elo: 1900,
    eloLabel: '1900',
    ratingBadge: 'Expert',
    tier: 'advanced',
    isTheoreticalMax: false,
    initials: 'EX',
    accentColor: '#EC4899',
    secondaryColor: '#831843',
    playstyle: 'Dynamic & precise',
    openingTendencies: ['Catalan', 'Grunfeld Defense'],
    bio: 'Navigates complex middlegames and opposite-colored bishop endgames with precision.',
    engineNotes: 'Native Stockfish UCI_LimitStrength=true, UCI_Elo=1900.',
    engine: { useUciElo: true, uciElo: 1900, skillLevel: 6, depthCap: 11, movetimeMs: 450, multiPv: 1, blunderRate: 0, randomMoveRate: 0, randomTopK: 1, temperatureCp: 0, maxBlunderCpLoss: 0, threads: 1, hashMb: 32 },
  },
  {
    id: 'master-2200',
    name: 'Master',
    title: 'NM',
    elo: 2200,
    eloLabel: '2200',
    ratingBadge: 'National Master',
    tier: 'master',
    isTheoreticalMax: false,
    initials: 'NM',
    accentColor: '#F43F5E',
    secondaryColor: '#881337',
    playstyle: 'Deep & ruthless',
    openingTendencies: ['Berlin Defense', 'Semi-Slav'],
    bio: 'Spotlights subtle positional weaknesses and converts minor endgame edges relentlessly.',
    engineNotes: 'Stockfish UCI_Elo=2200 + instant opening book.',
    engine: { useUciElo: true, uciElo: 2200, skillLevel: 10, depthCap: 12, movetimeMs: 600, multiPv: 1, blunderRate: 0, randomMoveRate: 0, randomTopK: 1, temperatureCp: 0, maxBlunderCpLoss: 0, threads: 1, hashMb: 32 },
  },
  {
    id: 'im-pulse-2500',
    name: 'IM Pulse',
    title: 'IM',
    elo: 2500,
    eloLabel: '2500',
    ratingBadge: 'International Master',
    tier: 'master',
    isTheoreticalMax: false,
    initials: 'IM',
    accentColor: '#F97316',
    secondaryColor: '#7C2D12',
    playstyle: 'Prophylactic & incisive',
    openingTendencies: ['QGD Tartakower', 'Sicilian Sveshnikov'],
    bio: 'Anticipates counterplay moves ahead and rarely drops material without compensation.',
    engineNotes: 'Stockfish UCI_Elo=2500 + instant opening book.',
    engine: { useUciElo: true, uciElo: 2500, skillLevel: 13, depthCap: 14, movetimeMs: 750, multiPv: 1, blunderRate: 0, randomMoveRate: 0, randomTopK: 1, temperatureCp: 0, maxBlunderCpLoss: 0, threads: 2, hashMb: 64 },
  },
  {
    id: 'gm-apex-2800',
    name: 'GM Apex',
    title: 'GM',
    elo: 2800,
    eloLabel: '2800',
    ratingBadge: 'Super GM',
    tier: 'grandmaster',
    isTheoreticalMax: false,
    initials: 'GM',
    accentColor: '#EAB308',
    secondaryColor: '#713F12',
    playstyle: 'World-championship level',
    openingTendencies: ['Najdorf', 'Catalan', 'Berlin'],
    bio: 'Calculates deep forcing lines cleanly and squeezes water from stone in dry endgames.',
    engineNotes: 'Stockfish UCI_Elo=2800 + instant opening book.',
    engine: { useUciElo: true, uciElo: 2800, skillLevel: 16, depthCap: 16, movetimeMs: 950, multiPv: 1, blunderRate: 0, randomMoveRate: 0, randomTopK: 1, temperatureCp: 0, maxBlunderCpLoss: 0, threads: 2, hashMb: 64 },
  },
  {
    id: 'titan-3200',
    name: 'Titan',
    title: 'ENG',
    elo: 3200,
    eloLabel: '3200',
    ratingBadge: 'Engine Class',
    tier: 'engine',
    isTheoreticalMax: false,
    initials: 'TI',
    accentColor: '#14B8A6',
    secondaryColor: '#134E4A',
    playstyle: 'Tactical machine',
    openingTendencies: ['Mainline theory', 'Long-term sacrifices'],
    bio: 'Plays near peak UCI_Elo=3190 strength with minimal tactical blind spots.',
    engineNotes: 'Stockfish UCI_Elo=3190 (WASM lite capped ~3200–3400 class).',
    engine: { useUciElo: true, uciElo: 3190, skillLevel: 19, depthCap: 18, movetimeMs: 1200, multiPv: 1, blunderRate: 0, randomMoveRate: 0, randomTopK: 1, temperatureCp: 0, maxBlunderCpLoss: 0, threads: 2, hashMb: 64 },
  },
  {
    id: 'stockfish-full-3550',
    name: 'Stockfish Full',
    title: 'SF',
    elo: 3550,
    eloLabel: '3550',
    ratingBadge: 'Full Strength',
    tier: 'engine',
    isTheoreticalMax: false,
    initials: 'SF',
    accentColor: '#10B981',
    secondaryColor: '#064E3B',
    playstyle: 'Superhuman NNUE',
    openingTendencies: ['Engine mainline', 'Flawless endgame conversion'],
    bio: 'Runs unthrottled Stockfish NNUE (on native backend ~3550–3750 Elo; on browser WASM lite ~3300–3500 Elo depending on device CPU).',
    engineNotes: 'UCI_LimitStrength=false, Skill Level 20, multi-threaded when COOP/COEP active.',
    engine: { useUciElo: false, uciElo: null, skillLevel: 20, depthCap: null, movetimeMs: 2000, multiPv: 1, blunderRate: 0, randomMoveRate: 0, randomTopK: 1, temperatureCp: 0, maxBlunderCpLoss: 0, threads: 4, hashMb: 64 },
  },
  {
    id: 'overdrive-max',
    name: 'Overdrive / Uncapped',
    title: 'MAX',
    elo: null,
    eloLabel: 'MAX',
    ratingBadge: 'Uncapped',
    tier: 'max',
    isTheoreticalMax: true,
    initials: 'OX',
    accentColor: '#D97706',
    secondaryColor: '#451A03',
    playstyle: 'Maximum device hardware',
    openingTendencies: ['Uncapped NNUE search', 'Book + 7-man Syzygy'],
    bio: 'Uncapped Stockfish using your fastest available hardware (local AVX-VNNI native backend or multi-threaded Browser Stockfish 19 WASM). Honest note: NOT literally 5000 CCRL Elo.',
    engineNotes: 'UCI_LimitStrength=false, Skill Level 20, uncapped depth, opening book + online 7-man Syzygy.',
    engine: { useUciElo: false, uciElo: null, skillLevel: 20, depthCap: null, movetimeMs: 3200, multiPv: 1, blunderRate: 0, randomMoveRate: 0, randomTopK: 1, temperatureCp: 0, maxBlunderCpLoss: 0, threads: 4, hashMb: 128 },
  },
];

// Compact browser opening book for instant 0ms theory moves on strong/MAX bots
const BROWSER_BOOK_LINES: string[][] = [
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6'],
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
  ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5'],
  ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3', 'Bxc3+'],
  ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5', 'Ng3', 'Bg6'],
  ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O'],
  ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5'],
  ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'Qc2', 'O-O', 'a3', 'Bxc3+'],
  ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O'],
  ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'Be7', 'Nf3', 'O-O'],
  ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6', 'g3', 'd5', 'cxd5', 'Nxd5'],
];

let bookCache: Map<string, string[]> | null = null;

function fenKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}

export function lookupClientBook(fen: string): string | null {
  if (!bookCache) {
    bookCache = new Map<string, string[]>();
    for (const line of BROWSER_BOOK_LINES) {
      const ch = new Chess();
      for (const san of line) {
        const key = fenKey(ch.fen());
        const mv = ch.move(san);
        if (!mv) break;
        const uci = `${mv.from}${mv.to}${mv.promotion ?? ''}`;
        const list = bookCache.get(key) ?? [];
        if (!list.includes(uci)) list.push(uci);
        bookCache.set(key, list);
      }
    }
  }
  const candidates = bookCache.get(fenKey(fen));
  if (!candidates || candidates.length === 0) return null;
  const pick = candidates[Math.floor(Math.random() * candidates.length)] as string;
  return pick;
}

export async function probeClientSyzygy7Man(fen: string): Promise<{ uci: string; category: string } | null> {
  const board = fen.trim().split(/\s+/)[0] ?? '';
  let pieces = 0;
  for (const c of board) {
    if (/[pnbrqkPNBRQK]/.test(c)) pieces += 1;
  }
  if (pieces < 2 || pieces > 7) return null;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1400);
  try {
    const res = await fetch(`https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(fen.trim())}`, {
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { moves?: Array<{ uci?: string; category?: string }> };
    const first = data.moves?.[0];
    if (!first?.uci) return null;
    return { uci: first.uci.toLowerCase(), category: first.category || 'unknown' };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
