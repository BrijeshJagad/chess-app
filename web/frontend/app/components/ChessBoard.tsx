'use client';

import React, { useMemo, useState } from 'react';
import { Chess, Square, PieceSymbol, Color } from 'chess.js';
import {
  Box,
  Dialog,
  DialogTitle,
  DialogContent,
  Button,
  Stack,
  Typography,
} from '@mui/material';

const PIECE_UNICODE: Record<string, string> = {
  wp: '\u2659',
  wn: '\u2658',
  wb: '\u2657',
  wr: '\u2656',
  wq: '\u2655',
  wk: '\u2654',
  bp: '\u265F',
  bn: '\u265E',
  bb: '\u265D',
  br: '\u265C',
  bq: '\u265B',
  bk: '\u265A',
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export interface ChessBoardProps {
  fen: string;
  flipped?: boolean;
  lastMove?: { from: string; to: string } | null;
  bestMoveArrow?: { from: string; to: string } | null;
  interactive?: boolean;
  evalCp?: number;
  evalDisplay?: string;
  onMove?: (from: string, to: string, promotion?: PieceSymbol) => void;
}

export default function ChessBoard({
  fen,
  flipped = false,
  lastMove = null,
  bestMoveArrow = null,
  interactive = true,
  evalCp = 0,
  evalDisplay = '+0.00',
  onMove,
}: ChessBoardProps): React.JSX.Element {
  const [selected, setSelected] = useState<Square | null>(null);
  const [promotionPending, setPromotionPending] = useState<{ from: Square; to: Square } | null>(null);

  const game = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const board = game.board();
  const inCheck = game.isCheck();
  const turn: Color = game.turn();

  const legalTargets = useMemo(() => {
    if (!selected) return new Set<string>();
    const moves = game.moves({ square: selected, verbose: true });
    return new Set(moves.map((m) => m.to));
  }, [game, selected]);

  const kingInCheckSquare = useMemo(() => {
    if (!inCheck) return null;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r]?.[c];
        if (piece && piece.type === 'k' && piece.color === turn) {
          return piece.square;
        }
      }
    }
    return null;
  }, [board, inCheck, turn]);

  const displayRanks = flipped ? [...RANKS].reverse() : [...RANKS];
  const displayFiles = flipped ? [...FILES].reverse() : [...FILES];

  // Sigmoid-like mapping of centipawns to White eval bar height %
  const whitePct = useMemo(() => {
    const clamped = Math.max(-1000, Math.min(1000, evalCp));
    return Math.round(50 + 50 * Math.tanh(clamped / 400));
  }, [evalCp]);

  const handleSquareClick = (sq: Square): void => {
    if (!interactive || !onMove) return;

    if (selected) {
      if (selected === sq) {
        setSelected(null);
        return;
      }

      if (legalTargets.has(sq)) {
        const piece = game.get(selected);
        const isPromotion =
          piece?.type === 'p' &&
          ((piece.color === 'w' && sq.endsWith('8')) || (piece.color === 'b' && sq.endsWith('1')));
        if (isPromotion) {
          setPromotionPending({ from: selected, to: sq });
          return;
        }
        onMove(selected, sq);
        setSelected(null);
        return;
      }
    }

    const piece = game.get(sq);
    if (piece && piece.color === turn) {
      setSelected(sq);
    } else {
      setSelected(null);
    }
  };

  const squareToCoords = (sq: string): { x: number; y: number } | null => {
    const fileIdx = FILES.indexOf(sq[0] as (typeof FILES)[number]);
    const rankIdx = RANKS.indexOf(sq[1] as (typeof RANKS)[number]);
    if (fileIdx === -1 || rankIdx === -1) return null;
    const col = flipped ? 7 - fileIdx : fileIdx;
    const row = flipped ? 7 - rankIdx : rankIdx;
    return { x: (col + 0.5) * 12.5, y: (row + 0.5) * 12.5 };
  };

  const arrowCoords = useMemo(() => {
    if (!bestMoveArrow) return null;
    const from = squareToCoords(bestMoveArrow.from);
    const to = squareToCoords(bestMoveArrow.to);
    if (!from || !to) return null;
    return { from, to };
  }, [bestMoveArrow, flipped]);

  return (
    <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'stretch', width: '100%', maxWidth: 580, mx: 'auto' }}>
      {/* Evaluation Bar */}
      <Box
        sx={{
          width: 28,
          minWidth: 28,
          borderRadius: '10px',
          overflow: 'hidden',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          bgcolor: '#1E293B',
        }}
        title={`Evaluation: ${evalDisplay}`}
      >
        <Box
          sx={{
            flex: `${100 - whitePct} 0 0%`,
            bgcolor: '#1E293B',
            transition: 'flex 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
        <Box
          sx={{
            flex: `${whitePct} 0 0%`,
            bgcolor: '#F8FAFC',
            transition: 'flex 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
        <Typography
          className="font-mono"
          sx={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: whitePct >= 50 ? 6 : undefined,
            top: whitePct < 50 ? 6 : undefined,
            textAlign: 'center',
            fontSize: '0.6rem',
            fontWeight: 700,
            color: whitePct >= 50 ? '#0F172A' : '#F8FAFC',
            writingMode: 'vertical-rl',
            transform: 'rotate(180deg)',
            mx: 'auto',
            userSelect: 'none',
          }}
        >
          {evalDisplay}
        </Typography>
      </Box>

      {/* 8x8 Board */}
      <Box
        sx={{
          flex: 1,
          aspectRatio: '1 / 1',
          borderRadius: '14px',
          overflow: 'hidden',
          position: 'relative',
          border: '1px solid var(--border-strong)',
          boxShadow: 'var(--shadow-lg)',
          userSelect: 'none',
          display: 'grid',
          gridTemplateColumns: 'repeat(8, 1fr)',
          gridTemplateRows: 'repeat(8, 1fr)',
        }}
      >
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const sq = `${file}${rank}` as Square;
            const fileIndex = FILES.indexOf(file);
            const rankIndex = RANKS.indexOf(rank);
            const isLight = (fileIndex + rankIndex) % 2 === 0;
            const piece = board[rankIndex]?.[fileIndex] ?? null;
            const isSelected = selected === sq;
            const isTarget = legalTargets.has(sq);
            const isLastMove = lastMove?.from === sq || lastMove?.to === sq;
            const isCheckSq = kingInCheckSquare === sq;

            let bg = isLight ? '#E8EDF5' : '#6474A1';
            if (isLastMove) bg = isLight ? '#F6F0A6' : '#B7C059';
            if (isSelected) bg = isLight ? '#A5B4FC' : '#6366F1';
            if (isCheckSq) bg = '#EF4444';

            const pieceKey = piece ? `${piece.color}${piece.type}` : null;

            return (
              <Box
                key={sq}
                onClick={() => handleSquareClick(sq)}
                sx={{
                  position: 'relative',
                  bgcolor: bg,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: interactive ? 'pointer' : 'default',
                  transition: 'background-color 0.12s ease',
                  '&:hover': interactive ? { filter: 'brightness(1.06)' } : undefined,
                }}
              >
                {/* Coordinates */}
                {fIdx === 0 && (
                  <Typography
                    sx={{
                      position: 'absolute',
                      top: 2,
                      left: 4,
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      color: isLight ? '#475569' : '#E2E8F0',
                      lineHeight: 1,
                    }}
                  >
                    {rank}
                  </Typography>
                )}
                {rIdx === 7 && (
                  <Typography
                    sx={{
                      position: 'absolute',
                      bottom: 2,
                      right: 4,
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      color: isLight ? '#475569' : '#E2E8F0',
                      lineHeight: 1,
                    }}
                  >
                    {file}
                  </Typography>
                )}

                {/* Legal move indicator */}
                {isTarget && !piece && (
                  <Box
                    sx={{
                      width: '28%',
                      height: '28%',
                      borderRadius: '50%',
                      bgcolor: 'rgba(15, 23, 42, 0.28)',
                    }}
                  />
                )}
                {isTarget && piece && (
                  <Box
                    sx={{
                      position: 'absolute',
                      inset: 3,
                      borderRadius: '50%',
                      border: '4px solid rgba(15, 23, 42, 0.3)',
                    }}
                  />
                )}

                {/* Piece Glyph */}
                {pieceKey && (
                  <Box
                    component="span"
                    sx={{
                      fontSize: 'clamp(1.7rem, 4.6vw, 3.35rem)',
                      lineHeight: 1,
                      color: piece?.color === 'w' ? '#FFFFFF' : '#0F172A',
                      textShadow:
                        piece?.color === 'w'
                          ? '0 1px 2px rgba(0,0,0,0.65), 0 0 2px rgba(0,0,0,0.75)'
                          : '0 1px 1px rgba(255,255,255,0.35)',
                      zIndex: 2,
                    }}
                  >
                    {PIECE_UNICODE[pieceKey]}
                  </Box>
                )}
              </Box>
            );
          })
        )}

        {/* Best Move Arrow Overlay */}
        {arrowCoords && (
          <Box
            component="svg"
            viewBox="0 0 100 100"
            sx={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
              zIndex: 4,
            }}
          >
            <defs>
              <marker id="sf-arrowhead" markerWidth="4" markerHeight="4" refX="2.5" refY="2" orient="auto">
                <polygon points="0 0, 4 2, 0 4" fill="rgba(5, 205, 153, 0.9)" />
              </marker>
            </defs>
            <line
              x1={arrowCoords.from.x}
              y1={arrowCoords.from.y}
              x2={arrowCoords.to.x}
              y2={arrowCoords.to.y}
              stroke="rgba(5, 205, 153, 0.85)"
              strokeWidth="1.8"
              strokeLinecap="round"
              markerEnd="url(#sf-arrowhead)"
            />
          </Box>
        )}
      </Box>

      {/* Promotion Picker Dialog */}
      <Dialog open={Boolean(promotionPending)} onClose={() => setPromotionPending(null)}>
        <DialogTitle>Choose promotion piece</DialogTitle>
        <DialogContent>
          <Stack direction="row" spacing={1.5} sx={{ pt: 1 }}>
            {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((p) => (
              <Button
                key={p}
                variant="outlined"
                onClick={() => {
                  if (promotionPending && onMove) {
                    onMove(promotionPending.from, promotionPending.to, p);
                  }
                  setPromotionPending(null);
                  setSelected(null);
                }}
                sx={{ minWidth: 56, fontSize: '1.8rem', py: 1 }}
              >
                {PIECE_UNICODE[`${turn}${p}`]}
              </Button>
            ))}
          </Stack>
        </DialogContent>
      </Dialog>
    </Box>
  );
}
