//! Pure-Rust Bitboard Chess Move Generator & Perft Benchmark.
//!
//! Automatically uses hardware BMI2 `PEXT` (`_pext_u64`) sliding attack lookup tables
//! when supported by the CPU (e.g. Intel 12th Gen Alder Lake / AMD Zen 3+), with an
//! exact portable ray-casting fallback otherwise. Zero external dependencies, zero
//! hardcoded magic numbers, and verified against canonical Perft counts.

use std::sync::OnceLock;
use std::time::Instant;

pub const WHITE: usize = 0;
pub const BLACK: usize = 1;

pub const PAWN: usize = 0;
pub const KNIGHT: usize = 1;
pub const BISHOP: usize = 2;
pub const ROOK: usize = 3;
pub const QUEEN: usize = 4;
pub const KING: usize = 5;

const NOT_A_FILE: u64 = 0xfefefefefefefefe;
const NOT_H_FILE: u64 = 0x7f7f7f7f7f7f7f7f;
const NOT_AB_FILE: u64 = 0xfcfcfcfcfcfcfcfc;
const NOT_GH_FILE: u64 = 0x3f3f3f3f3f3f3f3f;

const CASTLE_WK: u8 = 1;
const CASTLE_WQ: u8 = 2;
const CASTLE_BK: u8 = 4;
const CASTLE_BQ: u8 = 8;

struct PextEntry {
    mask: u64,
    offset: usize,
}

struct AttackTables {
    knights: [u64; 64],
    kings: [u64; 64],
    pawns: [[u64; 64]; 2],
    use_pext: bool,
    rook_meta: [PextEntry; 64],
    bishop_meta: [PextEntry; 64],
    rook_table: Vec<u64>,
    bishop_table: Vec<u64>,
}

fn rook_mask(sq: usize) -> u64 {
    let r = (sq / 8) as i32;
    let f = (sq % 8) as i32;
    let mut m = 0u64;
    for rr in (r + 1)..7 {
        m |= 1u64 << (rr * 8 + f);
    }
    for rr in 1..r {
        m |= 1u64 << (rr * 8 + f);
    }
    for ff in (f + 1)..7 {
        m |= 1u64 << (r * 8 + ff);
    }
    for ff in 1..f {
        m |= 1u64 << (r * 8 + ff);
    }
    m
}

fn bishop_mask(sq: usize) -> u64 {
    let r = (sq / 8) as i32;
    let f = (sq % 8) as i32;
    let mut m = 0u64;
    let dirs = [(1, 1), (1, -1), (-1, 1), (-1, -1)];
    for (dr, df) in dirs {
        let mut rr = r + dr;
        let mut ff = f + df;
        while rr >= 1 && rr <= 6 && ff >= 1 && ff <= 6 {
            m |= 1u64 << (rr * 8 + ff);
            rr += dr;
            ff += df;
        }
    }
    m
}

fn ray_attacks(sq: usize, occ: u64, dirs: &[(i32, i32)]) -> u64 {
    let r = (sq / 8) as i32;
    let f = (sq % 8) as i32;
    let mut atk = 0u64;
    for &(dr, df) in dirs {
        let mut rr = r + dr;
        let mut ff = f + df;
        while rr >= 0 && rr < 8 && ff >= 0 && ff < 8 {
            let bit = 1u64 << (rr * 8 + ff);
            atk |= bit;
            if (occ & bit) != 0 {
                break;
            }
            rr += dr;
            ff += df;
        }
    }
    atk
}

#[inline]
fn rook_attacks_slow(sq: usize, occ: u64) -> u64 {
    ray_attacks(sq, occ, &[(1, 0), (-1, 0), (0, 1), (0, -1)])
}

#[inline]
fn bishop_attacks_slow(sq: usize, occ: u64) -> u64 {
    ray_attacks(sq, occ, &[(1, 1), (1, -1), (-1, 1), (-1, -1)])
}

fn enumerate_subset(idx: usize, mask: u64) -> u64 {
    let mut m = mask;
    let mut occ = 0u64;
    let mut bit_i = 0usize;
    while m != 0 {
        let lsb = m.trailing_zeros() as usize;
        if (idx & (1usize << bit_i)) != 0 {
            occ |= 1u64 << lsb;
        }
        m &= m - 1;
        bit_i += 1;
    }
    occ
}

fn build_tables() -> AttackTables {
    let mut knights = [0u64; 64];
    let mut kings = [0u64; 64];
    let mut pawns = [[0u64; 64]; 2];

    for sq in 0..64usize {
        let b = 1u64 << sq;
        knights[sq] = ((b << 17) & NOT_A_FILE)
            | ((b << 15) & NOT_H_FILE)
            | ((b << 10) & NOT_AB_FILE)
            | ((b << 6) & NOT_GH_FILE)
            | ((b >> 17) & NOT_H_FILE)
            | ((b >> 15) & NOT_A_FILE)
            | ((b >> 10) & NOT_GH_FILE)
            | ((b >> 6) & NOT_AB_FILE);

        let king_h = ((b << 1) & NOT_A_FILE) | ((b >> 1) & NOT_H_FILE);
        let king_s = b | king_h;
        kings[sq] = king_h | (king_s << 8) | (king_s >> 8);

        pawns[WHITE][sq] = ((b << 7) & NOT_H_FILE) | ((b << 9) & NOT_A_FILE);
        pawns[BLACK][sq] = ((b >> 7) & NOT_A_FILE) | ((b >> 9) & NOT_H_FILE);
    }

    #[cfg(target_arch = "x86_64")]
    let use_pext = std::is_x86_feature_detected!("bmi2");
    #[cfg(not(target_arch = "x86_64"))]
    let use_pext = false;

    let mut rook_meta: [PextEntry; 64] = std::array::from_fn(|_| PextEntry { mask: 0, offset: 0 });
    let mut bishop_meta: [PextEntry; 64] = std::array::from_fn(|_| PextEntry { mask: 0, offset: 0 });
    let mut rook_table = Vec::new();
    let mut bishop_table = Vec::new();

    if use_pext {
        // Exact PEXT dense lookup: 102,400 rook entries (~800 KB) + 5,248 bishop entries (~42 KB).
        // Fits comfortably in L3 cache and compiles to a single 3-cycle PEXT + MOV on Alder Lake.
        rook_table.reserve(102_400);
        bishop_table.reserve(5_248);

        for sq in 0..64 {
            let rm = rook_mask(sq);
            let r_size = 1usize << rm.count_ones();
            rook_meta[sq] = PextEntry {
                mask: rm,
                offset: rook_table.len(),
            };
            for i in 0..r_size {
                let occ = enumerate_subset(i, rm);
                rook_table.push(rook_attacks_slow(sq, occ));
            }

            let bm = bishop_mask(sq);
            let b_size = 1usize << bm.count_ones();
            bishop_meta[sq] = PextEntry {
                mask: bm,
                offset: bishop_table.len(),
            };
            for i in 0..b_size {
                let occ = enumerate_subset(i, bm);
                bishop_table.push(bishop_attacks_slow(sq, occ));
            }
        }
    }

    AttackTables {
        knights,
        kings,
        pawns,
        use_pext,
        rook_meta,
        bishop_meta,
        rook_table,
        bishop_table,
    }
}

fn tables() -> &'static AttackTables {
    static TABLES: OnceLock<AttackTables> = OnceLock::new();
    TABLES.get_or_init(build_tables)
}

#[cfg(target_arch = "x86_64")]
#[target_feature(enable = "bmi2")]
#[inline]
unsafe fn pext_u64(val: u64, mask: u64) -> usize {
    std::arch::x86_64::_pext_u64(val, mask) as usize
}

#[inline(always)]
fn rook_attacks(t: &AttackTables, sq: usize, occ: u64) -> u64 {
    if t.use_pext {
        #[cfg(target_arch = "x86_64")]
        unsafe {
            let e = t.rook_meta.get_unchecked(sq);
            let idx = e.offset + pext_u64(occ, e.mask);
            return *t.rook_table.get_unchecked(idx);
        }
    }
    rook_attacks_slow(sq, occ)
}

#[inline(always)]
fn bishop_attacks(t: &AttackTables, sq: usize, occ: u64) -> u64 {
    if t.use_pext {
        #[cfg(target_arch = "x86_64")]
        unsafe {
            let e = t.bishop_meta.get_unchecked(sq);
            let idx = e.offset + pext_u64(occ, e.mask);
            return *t.bishop_table.get_unchecked(idx);
        }
    }
    bishop_attacks_slow(sq, occ)
}

/// Compact 32-bit move encoding:
/// bits 0..6: from, 6..12: to, 12..15: piece, 15..18: promo (0=none), 18..21: flags
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub struct Move(u32);

pub struct MoveList {
    buf: [Move; 256],
    len: usize,
}

impl MoveList {
    #[inline(always)]
    const fn new() -> Self {
        Self {
            buf: [Move(0); 256],
            len: 0,
        }
    }
    #[inline(always)]
    fn push(&mut self, m: Move) {
        debug_assert!(self.len < 256);
        unsafe {
            *self.buf.get_unchecked_mut(self.len) = m;
        }
        self.len += 1;
    }
    #[inline(always)]
    fn as_slice(&self) -> &[Move] {
        unsafe { self.buf.get_unchecked(..self.len) }
    }
}

const FLAG_NONE: u32 = 0;
const FLAG_CAPTURE: u32 = 1;
const FLAG_EP: u32 = 2;
const FLAG_DOUBLE_PUSH: u32 = 3;
const FLAG_CASTLE: u32 = 4;

impl Move {
    #[inline(always)]
    const fn new(from: usize, to: usize, piece: usize, promo: usize, flag: u32) -> Self {
        Self(
            (from as u32)
                | ((to as u32) << 6)
                | ((piece as u32) << 12)
                | ((promo as u32) << 15)
                | (flag << 18),
        )
    }
    #[inline(always)]
    const fn from(self) -> usize {
        (self.0 & 0x3f) as usize
    }
    #[inline(always)]
    const fn to(self) -> usize {
        ((self.0 >> 6) & 0x3f) as usize
    }
    #[inline(always)]
    const fn piece(self) -> usize {
        ((self.0 >> 12) & 0x7) as usize
    }
    #[inline(always)]
    const fn promo(self) -> usize {
        ((self.0 >> 15) & 0x7) as usize
    }
    #[inline(always)]
    const fn flag(self) -> u32 {
        (self.0 >> 18) & 0x7
    }
}

#[derive(Clone, Debug)]
pub struct Position {
    pub pieces: [[u64; 6]; 2],
    pub occ: [u64; 2],
    pub all: u64,
    pub side: usize,
    pub castling: u8,
    pub ep_sq: Option<u8>,
}

impl Position {
    #[cfg(test)]
    pub fn startpos() -> Self {
        Self::from_fen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")
            .expect("valid startpos FEN")
    }

    pub fn from_fen(fen: &str) -> Result<Self, String> {
        let parts: Vec<&str> = fen.split_whitespace().collect();
        if parts.len() < 4 {
            return Err("FEN must contain at least 4 fields".into());
        }
        let mut pieces = [[0u64; 6]; 2];
        let mut r = 7i32;
        let mut f = 0i32;
        for ch in parts[0].chars() {
            match ch {
                '/' => {
                    r -= 1;
                    f = 0;
                }
                '1'..='8' => f += (ch as i32) - ('0' as i32),
                _ => {
                    if !(0..8).contains(&r) || !(0..8).contains(&f) {
                        return Err("FEN square out of range".into());
                    }
                    let color = if ch.is_ascii_uppercase() { WHITE } else { BLACK };
                    let pt = match ch.to_ascii_lowercase() {
                        'p' => PAWN,
                        'n' => KNIGHT,
                        'b' => BISHOP,
                        'r' => ROOK,
                        'q' => QUEEN,
                        'k' => KING,
                        _ => return Err(format!("invalid piece char '{}'", ch)),
                    };
                    pieces[color][pt] |= 1u64 << (r * 8 + f);
                    f += 1;
                }
            }
        }
        let side = match parts[1] {
            "w" => WHITE,
            "b" => BLACK,
            _ => return Err("invalid side to move".into()),
        };
        let mut castling = 0u8;
        if parts[2] != "-" {
            for ch in parts[2].chars() {
                match ch {
                    'K' => castling |= CASTLE_WK,
                    'Q' => castling |= CASTLE_WQ,
                    'k' => castling |= CASTLE_BK,
                    'q' => castling |= CASTLE_BQ,
                    _ => return Err(format!("invalid castling char '{}'", ch)),
                }
            }
        }
        let ep_sq = if parts[3] == "-" {
            None
        } else {
            let b = parts[3].as_bytes();
            if b.len() != 2 || !(b'a'..=b'h').contains(&b[0]) || !(b'1'..=b'8').contains(&b[1]) {
                return Err("invalid en passant square".into());
            }
            Some((b[1] - b'1') * 8 + (b[0] - b'a'))
        };
        let occ_w = pieces[WHITE].iter().fold(0u64, |a, &b| a | b);
        let occ_b = pieces[BLACK].iter().fold(0u64, |a, &b| a | b);
        Ok(Self {
            pieces,
            occ: [occ_w, occ_b],
            all: occ_w | occ_b,
            side,
            castling,
            ep_sq,
        })
    }

    #[inline(always)]
    fn is_attacked(&self, t: &AttackTables, sq: usize, by: usize) -> bool {
        if (t.pawns[by ^ 1][sq] & self.pieces[by][PAWN]) != 0 {
            return true;
        }
        if (t.knights[sq] & self.pieces[by][KNIGHT]) != 0 {
            return true;
        }
        if (t.kings[sq] & self.pieces[by][KING]) != 0 {
            return true;
        }
        let bq = self.pieces[by][BISHOP] | self.pieces[by][QUEEN];
        if (bishop_attacks(t, sq, self.all) & bq) != 0 {
            return true;
        }
        let rq = self.pieces[by][ROOK] | self.pieces[by][QUEEN];
        if (rook_attacks(t, sq, self.all) & rq) != 0 {
            return true;
        }
        false
    }

    #[inline]
    fn generate_pseudo(&self, t: &AttackTables, moves: &mut MoveList) {
        let us = self.side;
        let them = us ^ 1;
        let own = self.occ[us];
        let enemy = self.occ[them];
        let empty = !self.all;

        // Pawns
        let pawns = self.pieces[us][PAWN];
        if us == WHITE {
            let single = (pawns << 8) & empty;
            let promo_mask = single & 0xff00000000000000;
            let quiet_single = single & !0xff00000000000000;

            let mut bb = quiet_single;
            while bb != 0 {
                let to = bb.trailing_zeros() as usize;
                moves.push(Move::new(to - 8, to, PAWN, 0, FLAG_NONE));
                bb &= bb - 1;
            }
            let mut bb = promo_mask;
            while bb != 0 {
                let to = bb.trailing_zeros() as usize;
                for p in [QUEEN, ROOK, BISHOP, KNIGHT] {
                    moves.push(Move::new(to - 8, to, PAWN, p, FLAG_NONE));
                }
                bb &= bb - 1;
            }
            let mut dbl = ((single & 0x0000000000ff0000) << 8) & empty;
            while dbl != 0 {
                let to = dbl.trailing_zeros() as usize;
                moves.push(Move::new(to - 16, to, PAWN, 0, FLAG_DOUBLE_PUSH));
                dbl &= dbl - 1;
            }
            let mut cap_l = ((pawns << 7) & NOT_H_FILE) & enemy;
            while cap_l != 0 {
                let to = cap_l.trailing_zeros() as usize;
                if to >= 56 {
                    for p in [QUEEN, ROOK, BISHOP, KNIGHT] {
                        moves.push(Move::new(to - 7, to, PAWN, p, FLAG_CAPTURE));
                    }
                } else {
                    moves.push(Move::new(to - 7, to, PAWN, 0, FLAG_CAPTURE));
                }
                cap_l &= cap_l - 1;
            }
            let mut cap_r = ((pawns << 9) & NOT_A_FILE) & enemy;
            while cap_r != 0 {
                let to = cap_r.trailing_zeros() as usize;
                if to >= 56 {
                    for p in [QUEEN, ROOK, BISHOP, KNIGHT] {
                        moves.push(Move::new(to - 9, to, PAWN, p, FLAG_CAPTURE));
                    }
                } else {
                    moves.push(Move::new(to - 9, to, PAWN, 0, FLAG_CAPTURE));
                }
                cap_r &= cap_r - 1;
            }
            if let Some(ep) = self.ep_sq {
                let mut attackers = t.pawns[BLACK][ep as usize] & pawns;
                while attackers != 0 {
                    let from = attackers.trailing_zeros() as usize;
                    moves.push(Move::new(from, ep as usize, PAWN, 0, FLAG_EP));
                    attackers &= attackers - 1;
                }
            }
        } else {
            let single = (pawns >> 8) & empty;
            let promo_mask = single & 0x00000000000000ff;
            let quiet_single = single & !0x00000000000000ff;

            let mut bb = quiet_single;
            while bb != 0 {
                let to = bb.trailing_zeros() as usize;
                moves.push(Move::new(to + 8, to, PAWN, 0, FLAG_NONE));
                bb &= bb - 1;
            }
            let mut bb = promo_mask;
            while bb != 0 {
                let to = bb.trailing_zeros() as usize;
                for p in [QUEEN, ROOK, BISHOP, KNIGHT] {
                    moves.push(Move::new(to + 8, to, PAWN, p, FLAG_NONE));
                }
                bb &= bb - 1;
            }
            let mut dbl = ((single & 0x0000ff0000000000) >> 8) & empty;
            while dbl != 0 {
                let to = dbl.trailing_zeros() as usize;
                moves.push(Move::new(to + 16, to, PAWN, 0, FLAG_DOUBLE_PUSH));
                dbl &= dbl - 1;
            }
            let mut cap_l = ((pawns >> 9) & NOT_H_FILE) & enemy;
            while cap_l != 0 {
                let to = cap_l.trailing_zeros() as usize;
                if to < 8 {
                    for p in [QUEEN, ROOK, BISHOP, KNIGHT] {
                        moves.push(Move::new(to + 9, to, PAWN, p, FLAG_CAPTURE));
                    }
                } else {
                    moves.push(Move::new(to + 9, to, PAWN, 0, FLAG_CAPTURE));
                }
                cap_l &= cap_l - 1;
            }
            let mut cap_r = ((pawns >> 7) & NOT_A_FILE) & enemy;
            while cap_r != 0 {
                let to = cap_r.trailing_zeros() as usize;
                if to < 8 {
                    for p in [QUEEN, ROOK, BISHOP, KNIGHT] {
                        moves.push(Move::new(to + 7, to, PAWN, p, FLAG_CAPTURE));
                    }
                } else {
                    moves.push(Move::new(to + 7, to, PAWN, 0, FLAG_CAPTURE));
                }
                cap_r &= cap_r - 1;
            }
            if let Some(ep) = self.ep_sq {
                let mut attackers = t.pawns[WHITE][ep as usize] & pawns;
                while attackers != 0 {
                    let from = attackers.trailing_zeros() as usize;
                    moves.push(Move::new(from, ep as usize, PAWN, 0, FLAG_EP));
                    attackers &= attackers - 1;
                }
            }
        }

        // Knights
        let mut bb = self.pieces[us][KNIGHT];
        while bb != 0 {
            let from = bb.trailing_zeros() as usize;
            let mut atk = t.knights[from] & !own;
            while atk != 0 {
                let to = atk.trailing_zeros() as usize;
                let flag = if (enemy & (1u64 << to)) != 0 { FLAG_CAPTURE } else { FLAG_NONE };
                moves.push(Move::new(from, to, KNIGHT, 0, flag));
                atk &= atk - 1;
            }
            bb &= bb - 1;
        }

        // Bishops
        let mut bb = self.pieces[us][BISHOP];
        while bb != 0 {
            let from = bb.trailing_zeros() as usize;
            let mut atk = bishop_attacks(t, from, self.all) & !own;
            while atk != 0 {
                let to = atk.trailing_zeros() as usize;
                let flag = if (enemy & (1u64 << to)) != 0 { FLAG_CAPTURE } else { FLAG_NONE };
                moves.push(Move::new(from, to, BISHOP, 0, flag));
                atk &= atk - 1;
            }
            bb &= bb - 1;
        }

        // Rooks
        let mut bb = self.pieces[us][ROOK];
        while bb != 0 {
            let from = bb.trailing_zeros() as usize;
            let mut atk = rook_attacks(t, from, self.all) & !own;
            while atk != 0 {
                let to = atk.trailing_zeros() as usize;
                let flag = if (enemy & (1u64 << to)) != 0 { FLAG_CAPTURE } else { FLAG_NONE };
                moves.push(Move::new(from, to, ROOK, 0, flag));
                atk &= atk - 1;
            }
            bb &= bb - 1;
        }

        // Queens
        let mut bb = self.pieces[us][QUEEN];
        while bb != 0 {
            let from = bb.trailing_zeros() as usize;
            let mut atk = (bishop_attacks(t, from, self.all) | rook_attacks(t, from, self.all)) & !own;
            while atk != 0 {
                let to = atk.trailing_zeros() as usize;
                let flag = if (enemy & (1u64 << to)) != 0 { FLAG_CAPTURE } else { FLAG_NONE };
                moves.push(Move::new(from, to, QUEEN, 0, flag));
                atk &= atk - 1;
            }
            bb &= bb - 1;
        }

        // King
        let kbb = self.pieces[us][KING];
        if kbb != 0 {
            let from = kbb.trailing_zeros() as usize;
            let mut atk = t.kings[from] & !own;
            while atk != 0 {
                let to = atk.trailing_zeros() as usize;
                let flag = if (enemy & (1u64 << to)) != 0 { FLAG_CAPTURE } else { FLAG_NONE };
                moves.push(Move::new(from, to, KING, 0, flag));
                atk &= atk - 1;
            }

            // Castling
            if us == WHITE {
                if (self.castling & CASTLE_WK) != 0
                    && (self.all & 0x60) == 0
                    && !self.is_attacked(t, 4, BLACK)
                    && !self.is_attacked(t, 5, BLACK)
                    && !self.is_attacked(t, 6, BLACK)
                {
                    moves.push(Move::new(4, 6, KING, 0, FLAG_CASTLE));
                }
                if (self.castling & CASTLE_WQ) != 0
                    && (self.all & 0x0e) == 0
                    && !self.is_attacked(t, 4, BLACK)
                    && !self.is_attacked(t, 3, BLACK)
                    && !self.is_attacked(t, 2, BLACK)
                {
                    moves.push(Move::new(4, 2, KING, 0, FLAG_CASTLE));
                }
            } else {
                if (self.castling & CASTLE_BK) != 0
                    && (self.all & (0x60u64 << 56)) == 0
                    && !self.is_attacked(t, 60, WHITE)
                    && !self.is_attacked(t, 61, WHITE)
                    && !self.is_attacked(t, 62, WHITE)
                {
                    moves.push(Move::new(60, 62, KING, 0, FLAG_CASTLE));
                }
                if (self.castling & CASTLE_BQ) != 0
                    && (self.all & (0x0eu64 << 56)) == 0
                    && !self.is_attacked(t, 60, WHITE)
                    && !self.is_attacked(t, 59, WHITE)
                    && !self.is_attacked(t, 58, WHITE)
                {
                    moves.push(Move::new(60, 58, KING, 0, FLAG_CASTLE));
                }
            }
        }
    }

    #[inline]
    fn make_move(&self, t: &AttackTables, m: Move) -> Option<Position> {
        let mut next = self.clone();
        let us = self.side;
        let them = us ^ 1;
        let from = m.from();
        let to = m.to();
        let from_bb = 1u64 << from;
        let to_bb = 1u64 << to;
        let pt = m.piece();
        let promo = m.promo();
        let flag = m.flag();

        next.pieces[us][pt] ^= from_bb;
        next.ep_sq = None;

        if flag == FLAG_CAPTURE {
            for cap_pt in 0..6 {
                if (next.pieces[them][cap_pt] & to_bb) != 0 {
                    next.pieces[them][cap_pt] ^= to_bb;
                    break;
                }
            }
        } else if flag == FLAG_EP {
            let cap_sq = if us == WHITE { to - 8 } else { to + 8 };
            next.pieces[them][PAWN] ^= 1u64 << cap_sq;
        } else if flag == FLAG_DOUBLE_PUSH {
            next.ep_sq = Some(if us == WHITE { (from + 8) as u8 } else { (from - 8) as u8 });
        } else if flag == FLAG_CASTLE {
            match to {
                6 => next.pieces[WHITE][ROOK] ^= (1u64 << 7) | (1u64 << 5),
                2 => next.pieces[WHITE][ROOK] ^= (1u64 << 0) | (1u64 << 3),
                62 => next.pieces[BLACK][ROOK] ^= (1u64 << 63) | (1u64 << 61),
                58 => next.pieces[BLACK][ROOK] ^= (1u64 << 56) | (1u64 << 59),
                _ => {}
            }
        }

        let placed = if promo != 0 { promo } else { pt };
        next.pieces[us][placed] |= to_bb;

        // Update castling rights
        next.castling &= CASTLING_MASK[from] & CASTLING_MASK[to];

        next.occ[WHITE] = next.pieces[WHITE][0]
            | next.pieces[WHITE][1]
            | next.pieces[WHITE][2]
            | next.pieces[WHITE][3]
            | next.pieces[WHITE][4]
            | next.pieces[WHITE][5];
        next.occ[BLACK] = next.pieces[BLACK][0]
            | next.pieces[BLACK][1]
            | next.pieces[BLACK][2]
            | next.pieces[BLACK][3]
            | next.pieces[BLACK][4]
            | next.pieces[BLACK][5];
        next.all = next.occ[WHITE] | next.occ[BLACK];
        next.side = them;

        let kbb = next.pieces[us][KING];
        if kbb == 0 {
            return None;
        }
        let ksq = kbb.trailing_zeros() as usize;
        if next.is_attacked(t, ksq, them) {
            return None;
        }
        Some(next)
    }
}

const CASTLING_MASK: [u8; 64] = {
    let mut m = [0x0fu8; 64];
    m[0] &= !CASTLE_WQ;
    m[4] &= !(CASTLE_WK | CASTLE_WQ);
    m[7] &= !CASTLE_WK;
    m[56] &= !CASTLE_BQ;
    m[60] &= !(CASTLE_BK | CASTLE_BQ);
    m[63] &= !CASTLE_BK;
    m
};

fn perft_rec(t: &AttackTables, pos: &Position, depth: u32) -> u64 {
    if depth == 0 {
        return 1;
    }
    let mut moves = MoveList::new();
    pos.generate_pseudo(t, &mut moves);
    if depth == 1 {
        let mut count = 0u64;
        for &m in moves.as_slice() {
            if pos.make_move(t, m).is_some() {
                count += 1;
            }
        }
        return count;
    }
    let mut nodes = 0u64;
    for &m in moves.as_slice() {
        if let Some(child) = pos.make_move(t, m) {
            nodes += perft_rec(t, &child, depth - 1);
        }
    }
    nodes
}

pub struct PerftReport {
    pub fen: String,
    pub depth: u32,
    pub nodes: u64,
    pub elapsed_ms: f64,
    pub mnps: f64,
    pub using_pext: bool,
}

pub fn run_perft(fen: &str, depth: u32) -> Result<PerftReport, String> {
    let t = tables();
    let pos = Position::from_fen(fen)?;
    let start = Instant::now();
    let nodes = perft_rec(t, &pos, depth);
    let secs = start.elapsed().as_secs_f64();
    let mnps = if secs > 0.0 {
        (nodes as f64) / secs / 1_000_000.0
    } else {
        0.0
    };
    Ok(PerftReport {
        fen: fen.to_string(),
        depth,
        nodes,
        elapsed_ms: secs * 1000.0,
        mnps,
        using_pext: t.use_pext,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn startpos_perft_exact() {
        let t = tables();
        let pos = Position::startpos();
        assert_eq!(perft_rec(t, &pos, 1), 20);
        assert_eq!(perft_rec(t, &pos, 2), 400);
        assert_eq!(perft_rec(t, &pos, 3), 8_902);
        assert_eq!(perft_rec(t, &pos, 4), 197_281);
    }

    #[test]
    fn kiwipete_perft_exact() {
        let t = tables();
        let pos = Position::from_fen(
            "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
        )
        .unwrap();
        assert_eq!(perft_rec(t, &pos, 1), 48);
        assert_eq!(perft_rec(t, &pos, 2), 2_039);
        assert_eq!(perft_rec(t, &pos, 3), 97_862);
    }

    #[test]
    fn en_passant_and_promo_perft_exact() {
        let t = tables();
        let p3 = Position::from_fen("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1").unwrap();
        assert_eq!(perft_rec(t, &p3, 3), 2_812);
        assert_eq!(perft_rec(t, &p3, 4), 43_238);
    }
}
