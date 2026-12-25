'use client';

/**
 * AnimatedChessBoard — Chess.com-grade interactive chess board
 *
 * Features:
 * - GPU-composited slide transitions (`transform: translate3d(...)`) for normal moves,
 *   castling rook + king dual slides, bot replies, and WebSocket opponent moves
 * - Capture fade-pop animation and pulsing king-in-check glow
 * - Pointer drag-and-drop (centered floating ghost, legal hover highlight, shake + sound on illegal drop)
 * - Full click-to-move support & strict chess.js legality checks
 * - Live integration with 24 board themes, 22 SVG piece sets, Web Audio sound pack, & persisted preferences
 */

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Chess, type Square, type PieceSymbol, type Color } from 'chess.js';
import {
  Box,
  Dialog,
  DialogTitle,
  DialogContent,
  Button,
  Stack,
  Typography,
} from '@mui/material';
import { getBoardTheme, getSquareTextureStyle } from '../chess/boardThemes';
import { getPieceSet, type PieceColor, type PieceType } from '../chess/pieceSets';
import {
  ANIMATION_DURATION_MS,
  type AnimationSpeed,
  useBoardPreferences,
} from '../chess/preferences';
import { playMoveSound, playSound, unlockSoundAudio } from '../chess/sounds';
import { CLUBHOUSE_TYPOGRAPHY } from '../chess/appTheme';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export interface BoardMoveRef {
  from: string;
  to: string;
}

export interface BoardArrow {
  from: string;
  to: string;
  color?: string;
}

export interface AnimatedChessBoardProps {
  fen: string;
  flipped?: boolean;
  orientation?: 'white' | 'black' | 'w' | 'b';
  lastMove?: BoardMoveRef | null;
  bestMoveArrow?: BoardMoveRef | null;
  secondaryArrows?: ReadonlyArray<BoardArrow>;
  interactive?: boolean;
  disabled?: boolean;
  playableColor?: 'w' | 'b' | 'both' | 'none';
  showEvalBar?: boolean;
  evalCp?: number;
  evalDisplay?: string;
  boardThemeId?: string;
  pieceSetId?: string;
  showCoords?: boolean;
  showLegalMoves?: boolean;
  animationSpeed?: AnimationSpeed;
  playSounds?: boolean;
  maxWidth?: number | string;
  onMove?: (from: string, to: string, promotion?: PieceSymbol) => void;
  onIllegalMove?: (from: string, to: string) => void;
}

interface TrackedPiece {
  id: string;
  square: Square;
  color: PieceColor;
  type: PieceType;
}

interface FadingCapture {
  key: string;
  square: Square;
  color: PieceColor;
  type: PieceType;
}

interface DragState {
  from: Square;
  color: PieceColor;
  type: PieceType;
  startX: number;
  startY: number;
  curX: number;
  curY: number;
  squareSize: number;
  active: boolean;
  hoverSquare: Square | null;
}

function parseSquareCoords(sq: string): { fileIdx: number; rankIdx: number } | null {
  if (sq.length !== 2) return null;
  const f = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const r = RANKS.indexOf(sq[1] as (typeof RANKS)[number]);
  if (f === -1 || r === -1) return null;
  return { fileIdx: f, rankIdx: r };
}

function readBoardPieces(game: Chess): Array<{ square: Square; color: PieceColor; type: PieceType }> {
  const board = game.board();
  const out: Array<{ square: Square; color: PieceColor; type: PieceType }> = [];
  for (let r = 0; r < 8; r++) {
    const row = board[r];
    if (!row) continue;
    for (let c = 0; c < 8; c++) {
      const cell = row[c];
      if (cell) {
        out.push({ square: cell.square, color: cell.color, type: cell.type });
      }
    }
  }
  return out;
}

function squareToGridPos(
  sq: Square,
  isFlipped: boolean
): { col: number; row: number } {
  const coords = parseSquareCoords(sq);
  if (!coords) return { col: 0, row: 0 };
  return {
    col: isFlipped ? 7 - coords.fileIdx : coords.fileIdx,
    row: isFlipped ? 7 - coords.rankIdx : coords.rankIdx,
  };
}

function detectCastlingRookMove(
  fromSq: Square,
  toSq: Square
): { from: Square; to: Square } | null {
  if (fromSq === 'e1' && toSq === 'g1') return { from: 'h1', to: 'f1' };
  if (fromSq === 'e1' && toSq === 'c1') return { from: 'a1', to: 'd1' };
  if (fromSq === 'e8' && toSq === 'g8') return { from: 'h8', to: 'f8' };
  if (fromSq === 'e8' && toSq === 'c8') return { from: 'a8', to: 'd8' };
  return null;
}

export default function AnimatedChessBoard({
  fen,
  flipped,
  orientation,
  lastMove = null,
  bestMoveArrow = null,
  secondaryArrows = [],
  interactive = true,
  disabled = false,
  playableColor = 'both',
  showEvalBar = false,
  evalCp = 0,
  evalDisplay = '+0.00',
  boardThemeId,
  pieceSetId,
  showCoords,
  showLegalMoves,
  animationSpeed,
  playSounds = true,
  maxWidth = 580,
  onMove,
  onIllegalMove,
}: AnimatedChessBoardProps): React.JSX.Element {
  const { prefs } = useBoardPreferences();
  const arrowIdPrefix = useId().replace(/:/g, '');

  const isFlipped =
    flipped !== undefined
      ? flipped
      : orientation === 'black' || orientation === 'b';

  const boardTheme = getBoardTheme(boardThemeId ?? prefs.boardThemeId);
  const pieceSet = getPieceSet(pieceSetId ?? prefs.pieceSetId);
  const shouldShowCoords = showCoords ?? prefs.showCoords;
  const shouldShowLegal = showLegalMoves ?? prefs.showLegalMoves;
  const effectiveSpeed = animationSpeed ?? prefs.animationSpeed;
  const durationMs = ANIMATION_DURATION_MS[effectiveSpeed];

  const game = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const turn: Color = game.turn();
  const inCheck = game.isCheck();
  const canInteract =
    interactive &&
    !disabled &&
    Boolean(onMove) &&
    (playableColor === 'both' || playableColor === turn);

  const [selected, setSelected] = useState<Square | null>(null);
  const [promotionPending, setPromotionPending] = useState<{ from: Square; to: Square } | null>(
    null
  );
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [shaking, setShaking] = useState(false);
  const [fadingCaptures, setFadingCaptures] = useState<FadingCapture[]>([]);
  const [skipTransitionForFlip, setSkipTransitionForFlip] = useState(false);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const nextIdRef = useRef(1);
  const prevFenRef = useRef<string>(fen);
  const prevFlipRef = useRef<boolean>(isFlipped);
  const suppressAnimSquareRef = useRef<Square | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const captureTimersRef = useRef<number[]>([]);

  const [trackedPieces, setTrackedPieces] = useState<TrackedPiece[]>(() =>
    readBoardPieces(game).map((p) => ({
      id: `init-${p.square}`,
      square: p.square,
      color: p.color,
      type: p.type,
    }))
  );

  // Temporarily disable transform transitions when flipping board orientation
  useEffect(() => {
    if (prevFlipRef.current !== isFlipped) {
      prevFlipRef.current = isFlipped;
      setSkipTransitionForFlip(true);
      const raf = window.requestAnimationFrame(() => {
        setSkipTransitionForFlip(false);
      });
      return () => window.cancelAnimationFrame(raf);
    }
    return undefined;
  }, [isFlipped]);

  // Diff previous vs current board to preserve piece IDs for smooth GPU slides & capture pops
  useEffect(() => {
    if (prevFenRef.current === fen) return;
    const prevFen = prevFenRef.current;
    prevFenRef.current = fen;

    const currentCells = readBoardPieces(game);
    const currBySq = new Map<Square, { color: PieceColor; type: PieceType }>();
    for (const c of currentCells) currBySq.set(c.square, { color: c.color, type: c.type });

    setTrackedPieces((prevList) => {
      const prevBySq = new Map<Square, TrackedPiece>();
      for (const p of prevList) prevBySq.set(p.square, p);

      const removed: TrackedPiece[] = [];
      const added: Array<{ square: Square; color: PieceColor; type: PieceType }> = [];

      for (const p of prevList) {
        const after = currBySq.get(p.square);
        if (!after || after.color !== p.color || after.type !== p.type) {
          removed.push(p);
        }
      }
      for (const c of currentCells) {
        const before = prevBySq.get(c.square);
        if (!before || before.color !== c.color || before.type !== c.type) {
          added.push(c);
        }
      }

      const idMap = new Map<Square, string>();
      const usedRemovedIds = new Set<string>();
      const captures: FadingCapture[] = [];
      let isCastleMove = false;
      let isPromotionMove = false;
      let didDetectSingleMove = false;

      // Clean single-move diffing (supports normal move, capture, en passant, castling, promotion)
      if (added.length >= 1 && added.length <= 2 && removed.length >= 1 && removed.length <= 3) {
        let primaryFrom: TrackedPiece | undefined;
        let primaryTo: { square: Square; color: PieceColor; type: PieceType } | undefined;

        if (lastMove) {
          const fromPiece = prevBySq.get(lastMove.from as Square);
          const toPiece = currBySq.get(lastMove.to as Square);
          if (fromPiece && toPiece && fromPiece.color === toPiece.color) {
            primaryFrom = fromPiece;
            primaryTo = { square: lastMove.to as Square, color: toPiece.color, type: toPiece.type };
          }
        }

        if (!primaryFrom || !primaryTo) {
          // Fallback matching when caller didn't pass lastMove
          for (const a of added) {
            const exact = removed.find(
              (r) => !usedRemovedIds.has(r.id) && r.color === a.color && r.type === a.type
            );
            if (exact) {
              primaryFrom = exact;
              primaryTo = a;
              break;
            }
          }
          if (!primaryFrom && added.length === 1 && added[0]) {
            const promoTarget = added[0];
            const pawnSrc = removed.find(
              (r) => r.color === promoTarget.color && r.type === 'p'
            );
            if (pawnSrc) {
              primaryFrom = pawnSrc;
              primaryTo = promoTarget;
            }
          }
        }

        if (primaryFrom && primaryTo) {
          didDetectSingleMove = true;
          const suppressTarget = suppressAnimSquareRef.current;
          suppressAnimSquareRef.current = null;

          // If this piece was just dropped by drag-and-drop, assign fresh ID so it doesn't slide back
          if (suppressTarget === primaryTo.square) {
            idMap.set(primaryTo.square, `drag-${nextIdRef.current++}`);
          } else {
            idMap.set(primaryTo.square, primaryFrom.id);
          }
          usedRemovedIds.add(primaryFrom.id);

          if (primaryFrom.type === 'p' && primaryTo.type !== 'p') {
            isPromotionMove = true;
          }

          // Detect castling rook dual-slide
          if (primaryFrom.type === 'k') {
            const castleRook = detectCastlingRookMove(primaryFrom.square, primaryTo.square);
            if (castleRook) {
              const rookBefore = prevBySq.get(castleRook.from);
              const rookAfter = currBySq.get(castleRook.to);
              if (rookBefore && rookAfter && rookBefore.type === 'r' && rookAfter.type === 'r') {
                isCastleMove = true;
                idMap.set(castleRook.to, rookBefore.id);
                usedRemovedIds.add(rookBefore.id);
              }
            }
          }

          // Any unmatched removed piece of opposite color was captured
          for (const rem of removed) {
            if (!usedRemovedIds.has(rem.id) && rem.color !== primaryTo.color) {
              captures.push({
                key: `cap-${nextIdRef.current++}`,
                square: rem.square,
                color: rem.color,
                type: rem.type,
              });
            }
          }
        }
      }

      if (captures.length > 0 && durationMs > 0) {
        setFadingCaptures((prevCaps) => [...prevCaps, ...captures]);
        const capKeys = new Set(captures.map((c) => c.key));
        const timer = window.setTimeout(() => {
          setFadingCaptures((prevCaps) => prevCaps.filter((c) => !capKeys.has(c.key)));
        }, durationMs + 50);
        captureTimersRef.current.push(timer);
      }

      // Play synthesized move sound once per valid move transition
      if (playSounds && didDetectSingleMove && prevFen !== fen) {
        playMoveSound({
          isCapture: captures.length > 0,
          isCheck: game.isCheck(),
          isCastle: isCastleMove,
          isPromotion: isPromotionMove,
        });
      }

      // Construct updated tracked pieces list
      return currentCells.map((cell) => {
        const mappedId = idMap.get(cell.square);
        if (mappedId) {
          return { id: mappedId, square: cell.square, color: cell.color, type: cell.type };
        }
        const same = prevBySq.get(cell.square);
        if (same && !usedRemovedIds.has(same.id) && same.color === cell.color && same.type === cell.type) {
          return same;
        }
        return {
          id: `p-${nextIdRef.current++}`,
          square: cell.square,
          color: cell.color,
          type: cell.type,
        };
      });
    });

    setSelected(null);
  }, [fen, game, lastMove, durationMs, playSounds]);

  // Cleanup timers on unmount
  useEffect(() => {
    const capTimers = captureTimersRef.current;
    return () => {
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
      for (const t of capTimers) window.clearTimeout(t);
    };
  }, []);

  const legalTargetsFor = useCallback(
    (sq: Square | null): Map<Square, { isCapture: boolean; isPromotion: boolean }> => {
      const map = new Map<Square, { isCapture: boolean; isPromotion: boolean }>();
      if (!sq) return map;
      const moves = game.moves({ square: sq, verbose: true });
      for (const m of moves) {
        const isCapture = m.captured !== undefined || m.flags.includes('e');
        const isPromotion = m.flags.includes('p');
        map.set(m.to as Square, { isCapture, isPromotion });
      }
      return map;
    },
    [game]
  );

  const activeSourceSquare = dragState?.active ? dragState.from : selected;
  const activeLegalTargets = useMemo(
    () => (canInteract ? legalTargetsFor(activeSourceSquare) : new Map()),
    [canInteract, legalTargetsFor, activeSourceSquare]
  );

  const kingInCheckSquare = useMemo(() => {
    if (!inCheck) return null;
    const found = trackedPieces.find((p) => p.type === 'k' && p.color === turn);
    return found?.square ?? null;
  }, [inCheck, trackedPieces, turn]);

  const triggerIllegalFeedback = useCallback(
    (from: Square, to: Square): void => {
      setShaking(false);
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
      // Force restart animation cleanly
      window.requestAnimationFrame(() => {
        setShaking(true);
        shakeTimerRef.current = window.setTimeout(() => setShaking(false), 280);
      });
      if (playSounds) playSound('invalidMove');
      onIllegalMove?.(from, to);
    },
    [onIllegalMove, playSounds]
  );

  const executeLegalMove = useCallback(
    (from: Square, to: Square, fromDrag: boolean): void => {
      if (!onMove) return;
      const piece = game.get(from);
      if (!piece) return;
      const isPromotion =
        piece.type === 'p' &&
        ((piece.color === 'w' && to.endsWith('8')) || (piece.color === 'b' && to.endsWith('1')));

      if (isPromotion && !prefs.autoQueen) {
        setPromotionPending({ from, to });
        return;
      }

      if (fromDrag) {
        suppressAnimSquareRef.current = to;
      }
      onMove(from, to, isPromotion ? 'q' : undefined);
      setSelected(null);
    },
    [game, onMove, prefs.autoQueen]
  );

  const getSquareFromClientPoint = useCallback(
    (clientX: number, clientY: number): Square | null => {
      const el = boardRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return null;
      }
      const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
      const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
      if (col < 0 || col > 7 || row < 0 || row > 7) return null;
      const fileIdx = isFlipped ? 7 - col : col;
      const rankIdx = isFlipped ? 7 - row : row;
      const file = FILES[fileIdx];
      const rank = RANKS[rankIdx];
      if (!file || !rank) return null;
      return `${file}${rank}` as Square;
    },
    [isFlipped]
  );

  const handleBoardPointerDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    unlockSoundAudio();
    if (!canInteract || e.button !== 0) return;

    const sq = getSquareFromClientPoint(e.clientX, e.clientY);
    if (!sq) return;

    const piece = game.get(sq);
    const rect = e.currentTarget.getBoundingClientRect();
    const squareSize = rect.width / 8;

    // Clicking on a legal destination when a piece is already selected executes immediately
    if (selected && selected !== sq && activeLegalTargets.has(sq)) {
      executeLegalMove(selected, sq, false);
      return;
    }

    if (piece && piece.color === turn) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragState({
        from: sq,
        color: piece.color,
        type: piece.type,
        startX: e.clientX,
        startY: e.clientY,
        curX: e.clientX,
        curY: e.clientY,
        squareSize,
        active: false,
        hoverSquare: sq,
      });
    } else {
      if (selected && piece) {
        // Attempting to move selected piece to an illegal occupied square
        triggerIllegalFeedback(selected, sq);
      }
      setSelected(null);
    }
  };

  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!dragState) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    const becameActive = dragState.active || dx * dx + dy * dy > 16;
    const hoverSquare = getSquareFromClientPoint(e.clientX, e.clientY);
    setDragState((prev) =>
      prev
        ? {
            ...prev,
            curX: e.clientX,
            curY: e.clientY,
            active: becameActive,
            hoverSquare,
          }
        : null
    );
  };

  const handleBoardPointerUp = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (!dragState) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const dropSq = getSquareFromClientPoint(e.clientX, e.clientY);
    const wasDrag = dragState.active;
    const fromSq = dragState.from;
    setDragState(null);

    if (!wasDrag) {
      // Tap / click behavior
      if (selected === fromSq) {
        setSelected(null);
      } else {
        setSelected(fromSq);
      }
      return;
    }

    if (!dropSq || dropSq === fromSq) {
      setSelected(fromSq);
      return;
    }

    const legal = legalTargetsFor(fromSq);
    if (legal.has(dropSq)) {
      executeLegalMove(fromSq, dropSq, true);
    } else {
      setSelected(null);
      triggerIllegalFeedback(fromSq, dropSq);
    }
  };

  const handleBoardPointerCancel = (): void => {
    setDragState(null);
  };

  const displayRanks = isFlipped ? [...RANKS].reverse() : [...RANKS];
  const displayFiles = isFlipped ? [...FILES].reverse() : [...FILES];

  const whitePct = useMemo(() => {
    const clamped = Math.max(-1000, Math.min(1000, evalCp));
    return Math.round(50 + 50 * Math.tanh(clamped / 400));
  }, [evalCp]);

  const squareCenterPct = useCallback(
    (sq: string): { x: number; y: number } | null => {
      const coords = parseSquareCoords(sq);
      if (!coords) return null;
      const col = isFlipped ? 7 - coords.fileIdx : coords.fileIdx;
      const row = isFlipped ? 7 - coords.rankIdx : coords.rankIdx;
      return { x: (col + 0.5) * 12.5, y: (row + 0.5) * 12.5 };
    },
    [isFlipped]
  );

  const allArrows = useMemo(() => {
    const items: Array<{ from: { x: number; y: number }; to: { x: number; y: number }; color: string; primary: boolean }> = [];
    if (bestMoveArrow) {
      const f = squareCenterPct(bestMoveArrow.from);
      const t = squareCenterPct(bestMoveArrow.to);
      if (f && t) items.push({ from: f, to: t, color: boardTheme.arrowColor, primary: true });
    }
    for (const a of secondaryArrows) {
      const f = squareCenterPct(a.from);
      const t = squareCenterPct(a.to);
      if (f && t) {
        items.push({
          from: f,
          to: t,
          color: a.color ?? boardTheme.secondaryArrowColor,
          primary: false,
        });
      }
    }
    return items;
  }, [bestMoveArrow, secondaryArrows, squareCenterPct, boardTheme.arrowColor, boardTheme.secondaryArrowColor]);

  const transitionCss =
    skipTransitionForFlip || durationMs === 0
      ? 'none'
      : `transform ${durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;

  return (
    <Box
      sx={{
        display: 'flex',
        gap: { xs: 1, sm: 1.5 },
        alignItems: 'stretch',
        width: '100%',
        maxWidth,
        mx: 'auto',
      }}
    >
      {/* Optional Evaluation Bar */}
      {showEvalBar && (
        <Box
          title={`Evaluation: ${evalDisplay}`}
          sx={{
            width: { xs: 22, sm: 28 },
            minWidth: { xs: 22, sm: 28 },
            borderRadius: '10px',
            overflow: 'hidden',
            border: '1px solid',
            borderColor: boardTheme.borderHighlight,
            display: 'flex',
            flexDirection: 'column',
            position: 'relative',
            bgcolor: boardTheme.evalBlack,
            boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.4)',
          }}
        >
          <Box
            sx={{
              flex: `${100 - whitePct} 0 0%`,
              bgcolor: boardTheme.evalBlack,
              transition: 'flex 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
          <Box
            sx={{
              flex: `${whitePct} 0 0%`,
              bgcolor: boardTheme.evalWhite,
              transition: 'flex 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
          <Typography
            className="clock-tabular"
            sx={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: whitePct >= 50 ? 6 : undefined,
              top: whitePct < 50 ? 6 : undefined,
              textAlign: 'center',
              fontSize: '0.58rem',
              fontWeight: 700,
              color: whitePct >= 50 ? '#181410' : '#F6F1E8',
              writingMode: 'vertical-rl',
              transform: 'rotate(180deg)',
              mx: 'auto',
              userSelect: 'none',
            }}
          >
            {evalDisplay}
          </Typography>
        </Box>
      )}

      {/* Board Outer Frame */}
      <Box
        className={shaking ? 'sf-board-shake' : undefined}
        sx={{
          flex: 1,
          aspectRatio: '1 / 1',
          p: { xs: '5px', sm: '7px' },
          borderRadius: '16px',
          bgcolor: boardTheme.borderColor,
          boxShadow: boardTheme.boardShadow,
          border: `1px solid ${boardTheme.borderHighlight}55`,
          position: 'relative',
          userSelect: 'none',
          WebkitUserSelect: 'none',
        }}
      >
        {/* Inner 8x8 Interactive Surface */}
        <Box
          ref={boardRef}
          onPointerDown={handleBoardPointerDown}
          onPointerMove={handleBoardPointerMove}
          onPointerUp={handleBoardPointerUp}
          onPointerCancel={handleBoardPointerCancel}
          sx={{
            position: 'relative',
            width: '100%',
            height: '100%',
            borderRadius: '10px',
            overflow: 'hidden',
            touchAction: 'none',
            cursor: dragState?.active ? 'grabbing' : canInteract ? 'pointer' : 'default',
          }}
        >
          {/* Layer 1: Square Grid & Procedural Textures */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(8, 1fr)',
              gridTemplateRows: 'repeat(8, 1fr)',
              width: '100%',
              height: '100%',
            }}
          >
            {displayRanks.map((rank, rIdx) =>
              displayFiles.map((file, fIdx) => {
                const sq = `${file}${rank}` as Square;
                const fileIndex = FILES.indexOf(file);
                const rankIndex = RANKS.indexOf(rank);
                const isLight = (fileIndex + rankIndex) % 2 === 0;
                const textureStyle = getSquareTextureStyle(boardTheme, isLight);
                const isSelected = selected === sq;
                const isLastMove = lastMove?.from === sq || lastMove?.to === sq;
                const isCheckSq = kingInCheckSquare === sq;
                const targetInfo = shouldShowLegal ? activeLegalTargets.get(sq) : undefined;
                const isDragHover =
                  Boolean(dragState?.active) && dragState?.hoverSquare === sq && activeLegalTargets.has(sq);

                return (
                  <Box
                    key={sq}
                    sx={{
                      position: 'relative',
                      backgroundColor: textureStyle.backgroundColor,
                      backgroundImage: textureStyle.backgroundImage,
                      backgroundSize: textureStyle.backgroundSize,
                    }}
                  >
                    {/* Last Move Highlight */}
                    {isLastMove && (
                      <Box
                        sx={{
                          position: 'absolute',
                          inset: 0,
                          bgcolor: isLight ? boardTheme.lastMoveLight : boardTheme.lastMoveDark,
                          pointerEvents: 'none',
                        }}
                      />
                    )}

                    {/* Selected Square Highlight */}
                    {isSelected && (
                      <Box
                        sx={{
                          position: 'absolute',
                          inset: 0,
                          bgcolor: isLight ? boardTheme.selectedLight : boardTheme.selectedDark,
                          pointerEvents: 'none',
                        }}
                      />
                    )}

                    {/* Drag Hover Legal Target Ring */}
                    {isDragHover && (
                      <Box
                        sx={{
                          position: 'absolute',
                          inset: 0,
                          boxShadow: `inset 0 0 0 4px ${boardTheme.borderHighlight}`,
                          pointerEvents: 'none',
                        }}
                      />
                    )}

                    {/* King in Check Pulse */}
                    {isCheckSq && (
                      <Box
                        className="sf-check-pulse"
                        sx={{
                          position: 'absolute',
                          inset: '-4%',
                          background: boardTheme.checkHighlight,
                          pointerEvents: 'none',
                        }}
                      />
                    )}

                    {/* Coordinates */}
                    {shouldShowCoords && fIdx === 0 && (
                      <Typography
                        sx={{
                          position: 'absolute',
                          top: 2,
                          left: 4,
                          fontSize: 'clamp(0.5rem, 1.05vw, 0.68rem)',
                          fontWeight: 700,
                          fontFamily: CLUBHOUSE_TYPOGRAPHY.sans,
                          color: isLight ? boardTheme.coordLight : boardTheme.coordDark,
                          opacity: 0.88,
                          lineHeight: 1,
                          pointerEvents: 'none',
                        }}
                      >
                        {rank}
                      </Typography>
                    )}
                    {shouldShowCoords && rIdx === 7 && (
                      <Typography
                        sx={{
                          position: 'absolute',
                          bottom: 2,
                          right: 4,
                          fontSize: 'clamp(0.5rem, 1.05vw, 0.68rem)',
                          fontWeight: 700,
                          fontFamily: CLUBHOUSE_TYPOGRAPHY.sans,
                          color: isLight ? boardTheme.coordLight : boardTheme.coordDark,
                          opacity: 0.88,
                          lineHeight: 1,
                          pointerEvents: 'none',
                        }}
                      >
                        {file}
                      </Typography>
                    )}

                    {/* Valid Move Dot / Capture Ring */}
                    {targetInfo && !targetInfo.isCapture && (
                      <Box
                        sx={{
                          position: 'absolute',
                          left: '50%',
                          top: '50%',
                          width: '28%',
                          height: '28%',
                          borderRadius: '50%',
                          transform: 'translate(-50%, -50%)',
                          bgcolor: boardTheme.validMoveDot,
                          pointerEvents: 'none',
                          zIndex: 3,
                        }}
                      />
                    )}
                    {targetInfo && targetInfo.isCapture && (
                      <Box
                        sx={{
                          position: 'absolute',
                          inset: '5%',
                          borderRadius: '50%',
                          border: `clamp(3px, 0.55vw, 5px) solid ${boardTheme.validCaptureRing}`,
                          pointerEvents: 'none',
                          zIndex: 3,
                        }}
                      />
                    )}
                  </Box>
                );
              })
            )}
          </Box>

          {/* Layer 2: Fading Captured Pieces */}
          {fadingCaptures.map((cap) => {
            const pos = squareToGridPos(cap.square, isFlipped);
            return (
              <Box
                key={cap.key}
                sx={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: '12.5%',
                  height: '12.5%',
                  transform: `translate3d(${pos.col * 100}%, ${pos.row * 100}%, 0)`,
                  pointerEvents: 'none',
                  zIndex: 2,
                }}
              >
                <Box
                  className="sf-capture-fade"
                  sx={{
                    width: '100%',
                    height: '100%',
                    p: '4%',
                    '--sf-capture-ms': `${durationMs}ms`,
                  }}
                >
                  {pieceSet.renderPiece(cap.color, cap.type)}
                </Box>
              </Box>
            );
          })}

          {/* Layer 3: GPU-Animated Live Pieces */}
          {trackedPieces.map((piece) => {
            const pos = squareToGridPos(piece.square, isFlipped);
            const isBeingDragged = Boolean(dragState?.active && dragState.from === piece.square);
            return (
              <Box
                key={piece.id}
                sx={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: '12.5%',
                  height: '12.5%',
                  transform: `translate3d(${pos.col * 100}%, ${pos.row * 100}%, 0)`,
                  transition: transitionCss,
                  willChange: 'transform',
                  pointerEvents: 'none',
                  p: '3.5%',
                  zIndex: 4,
                  opacity: isBeingDragged ? 0.28 : 1,
                }}
              >
                {pieceSet.renderPiece(piece.color, piece.type)}
              </Box>
            );
          })}

          {/* Layer 4: Best-Move & Secondary Arrow Overlay */}
          {allArrows.length > 0 && (
            <Box
              component="svg"
              viewBox="0 0 100 100"
              sx={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                pointerEvents: 'none',
                zIndex: 5,
              }}
            >
              {allArrows.map((arrow, idx) => {
                const dx = arrow.to.x - arrow.from.x;
                const dy = arrow.to.y - arrow.from.y;
                const len = Math.hypot(dx, dy);
                if (len < 0.1) return null;
                const ux = dx / len;
                const uy = dy / len;
                const endX = arrow.to.x - ux * 2.4;
                const endY = arrow.to.y - uy * 2.4;
                const markerId = `${arrowIdPrefix}-arr-${idx}`;
                return (
                  <g key={idx}>
                    <defs>
                      <marker
                        id={markerId}
                        markerWidth="3.8"
                        markerHeight="3.8"
                        refX="2.2"
                        refY="1.9"
                        orient="auto"
                      >
                        <polygon points="0 0, 3.8 1.9, 0 3.8" fill={arrow.color} />
                      </marker>
                    </defs>
                    <line
                      x1={arrow.from.x + ux * 1.4}
                      y1={arrow.from.y + uy * 1.4}
                      x2={endX}
                      y2={endY}
                      stroke={arrow.color}
                      strokeWidth={arrow.primary ? 2.1 : 1.5}
                      strokeLinecap="round"
                      markerEnd={`url(#${markerId})`}
                      opacity={arrow.primary ? 0.92 : 0.72}
                    />
                  </g>
                );
              })}
            </Box>
          )}
        </Box>
      </Box>

      {/* Pointer Drag Ghost Centered Under Cursor */}
      {dragState?.active && (
        <Box
          sx={{
            position: 'fixed',
            left: dragState.curX - dragState.squareSize * 0.56,
            top: dragState.curY - dragState.squareSize * 0.56,
            width: dragState.squareSize * 1.12,
            height: dragState.squareSize * 1.12,
            pointerEvents: 'none',
            zIndex: 9999,
            filter: 'drop-shadow(0 12px 18px rgba(0, 0, 0, 0.45))',
            p: '2px',
          }}
        >
          {pieceSet.renderPiece(dragState.color, dragState.type)}
        </Box>
      )}

      {/* Promotion Picker Dialog (rendered with active SVG piece set) */}
      <Dialog
        open={Boolean(promotionPending)}
        onClose={() => {
          setPromotionPending(null);
          setSelected(null);
        }}
      >
        <DialogTitle
          sx={{
            fontFamily: CLUBHOUSE_TYPOGRAPHY.display,
            fontSize: '1.5rem',
            fontWeight: 700,
            pb: 1,
          }}
        >
          Promote Pawn
        </DialogTitle>
        <DialogContent>
          <Stack direction="row" spacing={1.5} sx={{ pt: 1, pb: 0.5 }}>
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
                sx={{
                  width: 68,
                  height: 68,
                  minWidth: 68,
                  p: 1,
                  borderRadius: '12px',
                  borderColor: 'var(--border-brass)',
                  bgcolor: turn === 'w' ? 'rgba(242, 236, 225, 0.14)' : 'rgba(20, 24, 21, 0.35)',
                  '&:hover': {
                    bgcolor: 'rgba(201, 154, 69, 0.22)',
                    borderColor: 'primary.main',
                    transform: 'translateY(-2px)',
                  },
                }}
              >
                {pieceSet.renderPiece(turn, p)}
              </Button>
            ))}
          </Stack>
        </DialogContent>
      </Dialog>
    </Box>
  );
}
