'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  Paper,
  Slider,
  Snackbar,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import BiotechOutlinedIcon from '@mui/icons-material/BiotechOutlined';
import FlipCameraAndroidRoundedIcon from '@mui/icons-material/FlipCameraAndroidRounded';
import UndoRoundedIcon from '@mui/icons-material/UndoRounded';
import RestartAltRoundedIcon from '@mui/icons-material/RestartAltRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import AutoGraphRoundedIcon from '@mui/icons-material/AutoGraphRounded';
import ScienceOutlinedIcon from '@mui/icons-material/ScienceOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined';
import Link from 'next/link';
import Sidebar, { DRAWER_WIDTH } from '../components/Sidebar';
import AnimatedChessBoard, {
  type BoardArrow,
  type BoardMoveRef,
} from '../components/AnimatedChessBoard';
import { CLUBHOUSE_TYPOGRAPHY } from '../chess/appTheme';
import { apiUrl, ENGINE_MODE } from '../config';
import { browserStockfish } from '../chess/browserStockfish';
import type {
  AnalysisResult,
  EngineStatus,
  EvalResult,
  PvLine,
} from '../../../types/common';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const PRESET_POSITIONS: ReadonlyArray<{ label: string; fen: string }> = [
  { label: 'Start', fen: START_FEN },
  {
    label: 'Sicilian',
    fen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
  },
  {
    label: 'Ruy Lopez',
    fen: 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
  },
  {
    label: 'Tactical',
    fen: 'r2q1rk1/ppp2ppp/2n1bn2/2b1p3/4P3/2NP1N2/PPP1BPPP/R1BQ1RK1 w - - 4 8',
  },
  {
    label: 'Endgame',
    fen: '8/5pk1/6p1/3R4/5P2/4K3/r5PP/8 w - - 0 38',
  },
];

interface HistoryEntry {
  fen: string;
  san: string | null;
  uci: string | null;
  from: string | null;
  to: string | null;
}

function parseUciMove(uci: string | undefined | null): (BoardMoveRef & { promotion?: PieceSymbol }) | null {
  if (!uci || uci.length < 4) return null;
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const promoChar = uci[4];
  const promotion =
    promoChar === 'q' || promoChar === 'r' || promoChar === 'b' || promoChar === 'n'
      ? promoChar
      : undefined;
  return promotion ? { from, to, promotion } : { from, to };
}

function pvUciToSan(fen: string, pv: string[], maxMoves = 10): string[] {
  const out: string[] = [];
  let sim: Chess;
  try {
    sim = new Chess(fen);
  } catch {
    return pv.slice(0, maxMoves);
  }
  for (let i = 0; i < Math.min(pv.length, maxMoves); i++) {
    const raw = pv[i];
    if (!raw) break;
    const parsed = parseUciMove(raw);
    if (!parsed) {
      out.push(raw);
      break;
    }
    try {
      const m = sim.move({
        from: parsed.from,
        to: parsed.to,
        promotion: parsed.promotion,
      });
      if (!m) {
        out.push(raw);
        break;
      }
      out.push(m.san);
    } catch {
      out.push(raw);
      break;
    }
  }
  return out;
}

function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

function formatEvalDelta(val: number | undefined): string {
  if (val === undefined || !Number.isFinite(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2)}`;
}

export default function AnalysisPage(): React.JSX.Element {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [status, setStatus] = useState<EngineStatus | null>(null);

  const [history, setHistory] = useState<HistoryEntry[]>([
    { fen: START_FEN, san: null, uci: null, from: null, to: null },
  ]);
  const [currentPly, setCurrentPly] = useState(0);
  const [fenInput, setFenInput] = useState(START_FEN);
  const [flipped, setFlipped] = useState(false);

  const [depth, setDepth] = useState(14);
  const [multiPv, setMultiPv] = useState(3);
  const [autoAnalyze, setAutoAnalyze] = useState(true);

  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [useWasm, setUseWasm] = useState<boolean>(ENGINE_MODE === 'wasm');
  const [evalResult, setEvalResult] = useState<EvalResult | null>(null);
  const [evalLoading, setEvalLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const requestSeqRef = useRef(0);

  const activeEntry = history[currentPly] ?? history[0]!;
  const currentFen = activeEntry.fen;
  const lastMove: BoardMoveRef | null =
    activeEntry.from && activeEntry.to
      ? { from: activeEntry.from, to: activeEntry.to }
      : null;

  const game = useMemo(() => {
    try {
      return new Chess(currentFen);
    } catch {
      return new Chess();
    }
  }, [currentFen]);

  useEffect(() => {
    setFenInput(currentFen);
  }, [currentFen]);

  useEffect(() => {
    if (ENGINE_MODE === 'wasm') {
      setUseWasm(true);
      const info = browserStockfish.getInfo();
      setStatus({
        ready: true,
        engineId: info.engineId,
        authors: 'Stockfish developers (WASM)',
        binaryPath: '/engine/stockfish-19-lite',
        nnueFile: 'lite-embedded',
        nnueLoaded: true,
        threads: info.threads,
        hashMb: 32,
        queueDepth: 0,
        totalAnalyses: 0,
        lastNps: 0,
        referenceBench: 2812857,
        uptimeSeconds: 0,
        options: [],
      });
      return;
    }
    void fetch(apiUrl('/api/engine/status'))
      .then((r) => {
        if (!r.ok) throw new Error('offline');
        return r.json();
      })
      .then((d: { success?: boolean; engine?: EngineStatus }) => {
        if (d.success && d.engine?.ready) {
          setStatus(d.engine);
        } else if (ENGINE_MODE === 'auto') {
          setUseWasm(true);
        }
      })
      .catch(() => {
        if (ENGINE_MODE === 'auto') {
          setUseWasm(true);
        }
      });
  }, []);

  const runAnalysis = useCallback(
    async (targetFen: string, targetDepth: number, targetMultiPv: number): Promise<void> => {
      const seq = ++requestSeqRef.current;
      setAnalyzing(true);
      setError('');
      try {
        if (useWasm || ENGINE_MODE === 'wasm') {
          const result = await browserStockfish.analyze(targetFen, {
            depth: targetDepth,
            multiPv: targetMultiPv,
          });
          if (seq !== requestSeqRef.current) return;
          setAnalysis(result);
          const info = browserStockfish.getInfo();
          setStatus((prev) =>
            prev?.engineId === info.engineId
              ? prev
              : {
                  ready: true,
                  engineId: info.engineId,
                  authors: 'Stockfish developers (WASM)',
                  binaryPath: '/engine/stockfish-19-lite',
                  nnueFile: 'lite-embedded',
                  nnueLoaded: true,
                  threads: info.threads,
                  hashMb: 32,
                  queueDepth: 0,
                  totalAnalyses: 0,
                  lastNps: result.nps,
                  referenceBench: 2812857,
                  uptimeSeconds: 0,
                  options: [],
                }
          );
          return;
        }
        const res = await fetch(apiUrl('/api/engine/analyze'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fen: targetFen,
            depth: targetDepth,
            multiPv: targetMultiPv,
          }),
        });
        const data = (await res.json()) as {
          success?: boolean;
          result?: AnalysisResult;
          error?: string;
        };
        if (seq !== requestSeqRef.current) return;
        if (!res.ok || !data.success || !data.result) {
          throw new Error(data.error || 'Engine analysis failed');
        }
        setAnalysis(data.result);
      } catch (err: unknown) {
        if (seq !== requestSeqRef.current) return;
        if (ENGINE_MODE === 'auto' && !useWasm) {
          setUseWasm(true);
          try {
            const result = await browserStockfish.analyze(targetFen, {
              depth: targetDepth,
              multiPv: targetMultiPv,
            });
            if (seq === requestSeqRef.current) setAnalysis(result);
            return;
          } catch (wasmErr: unknown) {
            setError(wasmErr instanceof Error ? wasmErr.message : 'Browser WASM analysis failed');
            return;
          }
        }
        setError(err instanceof Error ? err.message : 'Engine analysis failed');
      } finally {
        if (seq === requestSeqRef.current) setAnalyzing(false);
      }
    },
    [useWasm]
  );

  // Debounced auto-analyze on FEN / depth / MultiPV changes
  useEffect(() => {
    if (!autoAnalyze) return;
    if (game.isGameOver()) {
      setAnalysis(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void runAnalysis(currentFen, depth, multiPv);
    }, 240);
    return () => window.clearTimeout(timer);
  }, [autoAnalyze, currentFen, depth, multiPv, game, runAnalysis]);

  const handleBoardMove = (from: string, to: string, promotion?: PieceSymbol): void => {
    try {
      const next = new Chess(currentFen);
      const moved = next.move({ from, to, promotion });
      if (!moved) return;
      const uci = `${moved.from}${moved.to}${moved.promotion ?? ''}`;
      const newEntry: HistoryEntry = {
        fen: next.fen(),
        san: moved.san,
        uci,
        from: moved.from,
        to: moved.to,
      };
      setHistory((prev) => [...prev.slice(0, currentPly + 1), newEntry]);
      setCurrentPly((prev) => prev + 1);
      setEvalResult(null);
    } catch {
      /* ignore illegal move */
    }
  };

  const handleLoadFen = (explicitFen?: string): void => {
    const candidate = (explicitFen ?? fenInput).trim();
    try {
      const parsed = new Chess(candidate);
      const normalized = parsed.fen();
      setHistory([{ fen: normalized, san: null, uci: null, from: null, to: null }]);
      setCurrentPly(0);
      setAnalysis(null);
      setEvalResult(null);
      setError('');
      setToast('Position loaded.');
    } catch {
      setError('Invalid FEN string. Verify piece placement, side to move, and castling fields.');
    }
  };

  const handleCopyText = async (text: string, label: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setToast(`Copied ${label} to clipboard.`);
    } catch {
      setToast(`Failed to copy ${label}.`);
    }
  };

  const handleUndo = (): void => {
    if (currentPly <= 0) return;
    setCurrentPly((prev) => prev - 1);
    setEvalResult(null);
  };

  const handleReset = (): void => {
    setHistory([{ fen: START_FEN, san: null, uci: null, from: null, to: null }]);
    setCurrentPly(0);
    setAnalysis(null);
    setEvalResult(null);
    setError('');
  };

  const handlePlayBest = (): void => {
    const uci = analysis?.fen === currentFen ? analysis.bestMove : null;
    const parsed = parseUciMove(uci);
    if (!parsed) return;
    handleBoardMove(parsed.from, parsed.to, parsed.promotion);
  };

  const handlePlayPvFirstMove = (line: PvLine): void => {
    const parsed = parseUciMove(line.pv[0]);
    if (!parsed || analysis?.fen !== currentFen) return;
    handleBoardMove(parsed.from, parsed.to, parsed.promotion);
  };

  const handleStaticEval = async (): Promise<void> => {
    setEvalLoading(true);
    setError('');
    try {
      const res = await fetch(apiUrl('/api/engine/eval'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fen: currentFen }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        result?: EvalResult;
        error?: string;
      };
      if (!res.ok || !data.success || !data.result) {
        throw new Error(data.error || 'Static eval failed');
      }
      setEvalResult(data.result);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Static eval failed');
    } finally {
      setEvalLoading(false);
    }
  };

  const currentAnalysis = analysis?.fen === currentFen ? analysis : null;
  const topLine = currentAnalysis?.lines[0] ?? null;

  const bestMoveArrow = useMemo(() => {
    const parsed = parseUciMove(currentAnalysis?.bestMove ?? topLine?.pv[0]);
    return parsed ? { from: parsed.from, to: parsed.to } : null;
  }, [currentAnalysis, topLine]);

  const secondaryArrows = useMemo<BoardArrow[]>(() => {
    if (!currentAnalysis) return [];
    return currentAnalysis.lines.slice(1, 3).reduce<BoardArrow[]>((acc, line, idx) => {
      const parsed = parseUciMove(line.pv[0]);
      if (parsed && (parsed.from !== bestMoveArrow?.from || parsed.to !== bestMoveArrow?.to)) {
        acc.push({
          from: parsed.from,
          to: parsed.to,
          color: idx === 0 ? 'rgba(201, 154, 69, 0.72)' : 'rgba(108, 166, 184, 0.64)',
        });
      }
      return acc;
    }, []);
  }, [currentAnalysis, bestMoveArrow]);

  // Pair SAN moves into standard move rows (1. e4 e5)
  const moveRows = useMemo(() => {
    const rows: Array<{
      num: number;
      white: { entry: HistoryEntry; ply: number } | null;
      black: { entry: HistoryEntry; ply: number } | null;
    }> = [];
    for (let ply = 1; ply < history.length; ply += 2) {
      const w = history[ply];
      const b = history[ply + 1];
      rows.push({
        num: Math.floor((ply + 1) / 2),
        white: w ? { entry: w, ply } : null,
        black: b ? { entry: b, ply: ply + 1 } : null,
      });
    }
    return rows;
  }, [history]);

  const pgnPreview = useMemo(() => {
    const sim = new Chess();
    for (let i = 1; i <= currentPly; i++) {
      const entry = history[i];
      if (!entry?.san) continue;
      try {
        sim.move(entry.san);
      } catch {
        break;
      }
    }
    return sim.pgn();
  }, [history, currentPly]);

  const evalCp = topLine?.score.normalizedCp ?? 0;
  const evalDisplay = topLine?.score.display ?? (game.isCheckmate() ? (game.turn() === 'w' ? '-M0' : '+M0') : '+0.00');

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'var(--bg-color)' }}>
      <Sidebar
        mobileOpen={mobileOpen}
        onMobileToggle={() => setMobileOpen((v) => !v)}
        engineReady={status?.ready}
        engineId={status?.engineId}
      />

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: { xs: 2, md: 3.5 },
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
        }}
      >
        {/* Header */}
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          sx={{
            alignItems: { xs: 'flex-start', sm: 'center' },
            justifyContent: 'space-between',
            mb: 2.5,
          }}
        >
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <IconButton onClick={() => setMobileOpen(true)} sx={{ display: { md: 'none' } }}>
              <MenuIcon />
            </IconButton>
            <Box>
              <Typography
                variant="caption"
                sx={{
                  color: 'var(--text-accent)',
                  fontWeight: 700,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  display: 'block',
                  mb: 0.2,
                }}
              >
                Stockfish NNUE • Multi-PV Laboratory
              </Typography>
              <Typography
                variant="h2"
                sx={{
                  fontFamily: CLUBHOUSE_TYPOGRAPHY.display,
                  fontSize: { xs: '1.75rem', md: '2.2rem' },
                  lineHeight: 1.08,
                }}
              >
                Analysis Studio
              </Typography>
            </Box>
          </Stack>

          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
            <Chip
              size="small"
              color={analyzing ? 'primary' : game.isGameOver() ? 'warning' : 'secondary'}
              icon={
                analyzing ? (
                  <CircularProgress size={12} color="inherit" />
                ) : (
                  <BiotechOutlinedIcon fontSize="small" />
                )
              }
              label={
                analyzing
                  ? `Analyzing depth ${depth}...`
                  : game.isCheckmate()
                  ? 'Checkmate'
                  : game.isDraw()
                  ? 'Draw'
                  : game.inCheck()
                  ? 'Check'
                  : `${game.turn() === 'w' ? 'White' : 'Black'} to move`
              }
            />
            <Button
              component={Link}
              href="/customize"
              size="small"
              variant="outlined"
              startIcon={<PaletteOutlinedIcon fontSize="small" />}
            >
              Appearance
            </Button>
          </Stack>
        </Stack>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
            {error}
          </Alert>
        )}

        {/* Main Studio Grid */}
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', xl: 'minmax(380px, 580px) 1fr' },
            gap: 3,
            alignItems: 'start',
          }}
        >
          {/* Left Column: Board + Controls + FEN */}
          <Stack spacing={2}>
            <Paper className="glass-ultimate" sx={{ p: { xs: 1.75, sm: 2.5 } }}>
              <AnimatedChessBoard
                fen={currentFen}
                flipped={flipped}
                lastMove={lastMove}
                bestMoveArrow={bestMoveArrow}
                secondaryArrows={secondaryArrows}
                playableColor="both"
                showEvalBar
                evalCp={evalCp}
                evalDisplay={evalDisplay}
                maxWidth={540}
                onMove={handleBoardMove}
              />

              {/* Primary Board Actions */}
              <Stack
                direction="row"
                sx={{
                  mt: 2,
                  flexWrap: 'wrap',
                  gap: 1,
                  justifyContent: 'center',
                }}
              >
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<FlipCameraAndroidRoundedIcon />}
                  onClick={() => setFlipped((v) => !v)}
                >
                  Flip
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<UndoRoundedIcon />}
                  disabled={currentPly <= 0}
                  onClick={handleUndo}
                >
                  Undo
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<RestartAltRoundedIcon />}
                  onClick={handleReset}
                >
                  Reset
                </Button>
                <Button
                  size="small"
                  variant="contained"
                  color="primary"
                  startIcon={<PlayArrowRoundedIcon />}
                  disabled={!currentAnalysis?.bestMove || game.isGameOver()}
                  onClick={handlePlayBest}
                >
                  Play Best
                </Button>
              </Stack>

              <Divider sx={{ my: 2 }} />

              {/* FEN Loader / Copy */}
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField
                  fullWidth
                  size="small"
                  label="FEN Position"
                  value={fenInput}
                  onChange={(e) => setFenInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleLoadFen();
                  }}
                  slotProps={{
                    input: {
                      className: 'clock-tabular',
                      sx: { fontSize: '0.76rem' },
                    },
                  }}
                />
                <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
                  <Button variant="outlined" onClick={() => handleLoadFen()}>
                    Load
                  </Button>
                  <Tooltip title="Copy current FEN">
                    <Button
                      variant="outlined"
                      onClick={() => void handleCopyText(currentFen, 'FEN')}
                      sx={{ minWidth: 44, px: 1.25 }}
                    >
                      <ContentCopyRoundedIcon fontSize="small" />
                    </Button>
                  </Tooltip>
                </Stack>
              </Stack>

              {/* Quick Opening Presets */}
              <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75, mt: 1.5 }}>
                {PRESET_POSITIONS.map((p) => (
                  <Chip
                    key={p.label}
                    size="small"
                    clickable
                    label={p.label}
                    variant={currentFen === p.fen ? 'filled' : 'outlined'}
                    color={currentFen === p.fen ? 'primary' : 'default'}
                    onClick={() => handleLoadFen(p.fen)}
                  />
                ))}
              </Stack>
            </Paper>
          </Stack>

          {/* Right Column: Telemetry KPIs, Engine Controls, MultiPV Lines, Static Eval, Move History */}
          <Stack spacing={2.5}>
            {/* Live KPI Strip */}
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' },
                gap: 1.5,
              }}
            >
              {[
                {
                  label: 'DEPTH',
                  value: currentAnalysis
                    ? `${currentAnalysis.depth}/${currentAnalysis.seldepth}`
                    : '—',
                },
                {
                  label: 'NODES',
                  value: currentAnalysis ? formatCompactCount(currentAnalysis.nodes) : '—',
                },
                {
                  label: 'NPS',
                  value: currentAnalysis ? `${formatCompactCount(currentAnalysis.nps)}/s` : '—',
                },
                {
                  label: 'TIME',
                  value: currentAnalysis ? `${currentAnalysis.timeMs.toLocaleString()} ms` : '—',
                },
              ].map((kpi) => (
                <Paper key={kpi.label} className="glass-ultimate" sx={{ p: 2 }}>
                  <Typography
                    variant="caption"
                    sx={{
                      color: 'text.secondary',
                      fontWeight: 700,
                      letterSpacing: '0.08em',
                      fontSize: '0.68rem',
                    }}
                  >
                    {kpi.label}
                  </Typography>
                  <Typography
                    variant="h6"
                    className="clock-tabular"
                    sx={{ mt: 0.4, fontWeight: 700, color: 'text.primary' }}
                  >
                    {kpi.value}
                  </Typography>
                </Paper>
              ))}
            </Box>

            {/* Search Parameters */}
            <Paper className="glass-ultimate" sx={{ p: 2.5 }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={2}
                sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between', mb: 2 }}
              >
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <AutoGraphRoundedIcon sx={{ color: 'primary.main' }} />
                  <Typography variant="h6">Engine Search Settings</Typography>
                </Stack>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                      Auto-Analyze
                    </Typography>
                    <Switch
                      size="small"
                      checked={autoAnalyze}
                      onChange={(e) => setAutoAnalyze(e.target.checked)}
                      color="secondary"
                    />
                  </Stack>
                  <Button
                    size="small"
                    variant="contained"
                    color="secondary"
                    disabled={analyzing || game.isGameOver()}
                    onClick={() => void runAnalysis(currentFen, depth, multiPv)}
                    startIcon={
                      analyzing ? (
                        <CircularProgress size={14} color="inherit" />
                      ) : (
                        <BiotechOutlinedIcon fontSize="small" />
                      )
                    }
                  >
                    Analyze
                  </Button>
                </Stack>
              </Stack>

              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                  gap: 3,
                }}
              >
                <Box>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.25 }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700 }}>
                      TARGET DEPTH
                    </Typography>
                    <Typography
                      variant="caption"
                      className="clock-tabular"
                      sx={{ color: 'var(--text-accent)', fontWeight: 700 }}
                    >
                      {depth} plies
                    </Typography>
                  </Stack>
                  <Slider
                    value={depth}
                    min={6}
                    max={20}
                    step={1}
                    marks={[
                      { value: 6, label: '6' },
                      { value: 12, label: '12' },
                      { value: 16, label: '16' },
                      { value: 20, label: '20' },
                    ]}
                    onChange={(_, val) => {
                      if (typeof val === 'number') setDepth(val);
                    }}
                    color="primary"
                    size="small"
                  />
                </Box>

                <Box>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.25 }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700 }}>
                      MULTIPV LINES
                    </Typography>
                    <Typography
                      variant="caption"
                      className="clock-tabular"
                      sx={{ color: 'var(--text-accent)', fontWeight: 700 }}
                    >
                      Top {multiPv}
                    </Typography>
                  </Stack>
                  <Slider
                    value={multiPv}
                    min={1}
                    max={5}
                    step={1}
                    marks={[
                      { value: 1, label: '1' },
                      { value: 2, label: '2' },
                      { value: 3, label: '3' },
                      { value: 4, label: '4' },
                      { value: 5, label: '5' },
                    ]}
                    onChange={(_, val) => {
                      if (typeof val === 'number') setMultiPv(val);
                    }}
                    color="secondary"
                    size="small"
                  />
                </Box>
              </Box>
            </Paper>

            {/* MultiPV Principal Variations + WDL Bars */}
            <Paper className="glass-ultimate" sx={{ p: 2.5 }}>
              <Stack
                direction="row"
                sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}
              >
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <LayersOutlinedIcon sx={{ color: 'primary.main' }} />
                  <Typography variant="h6">Principal Variations</Typography>
                </Stack>
                {currentAnalysis?.bestMove && (
                  <Chip
                    size="small"
                    className="clock-tabular"
                    label={`Best: ${currentAnalysis.bestMove}`}
                    color="primary"
                    variant="outlined"
                  />
                )}
              </Stack>

              {!currentAnalysis && !analyzing && (
                <Typography variant="body2" sx={{ color: 'text.secondary', py: 2 }}>
                  {game.isGameOver()
                    ? 'Game over — load a position or undo to continue analysis.'
                    : 'No analysis yet for this position. Click Analyze or enable Auto-Analyze.'}
                </Typography>
              )}

              {analyzing && !currentAnalysis && (
                <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', py: 2 }}>
                  <CircularProgress size={18} />
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    Searching {multiPv} lines to depth {depth}...
                  </Typography>
                </Stack>
              )}

              <Stack spacing={1.25}>
                {(currentAnalysis?.lines ?? []).map((line) => {
                  const sanMoves = pvUciToSan(currentAnalysis?.fen ?? currentFen, line.pv, 10);
                  const wdl = line.score.wdl;
                  const totalWdl = wdl ? wdl.win + wdl.draw + wdl.loss : 0;
                  const winPct = wdl && totalWdl > 0 ? (wdl.win / totalWdl) * 100 : 0;
                  const drawPct = wdl && totalWdl > 0 ? (wdl.draw / totalWdl) * 100 : 0;
                  const lossPct = wdl && totalWdl > 0 ? (wdl.loss / totalWdl) * 100 : 0;
                  const isPositive = line.score.normalizedCp >= 0;

                  return (
                    <Box
                      key={line.multipv}
                      sx={{
                        p: 1.5,
                        borderRadius: '12px',
                        bgcolor: 'var(--bg-subtle)',
                        border: '1px solid',
                        borderColor: line.multipv === 1 ? 'var(--border-brass)' : 'var(--border-subtle)',
                        transition: 'border-color 0.15s ease',
                        '&:hover': { borderColor: 'var(--border-brass)' },
                      }}
                    >
                      <Stack
                        direction={{ xs: 'column', sm: 'row' }}
                        spacing={1}
                        sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between' }}
                      >
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
                          <Chip
                            size="small"
                            className="clock-tabular"
                            label={`#${line.multipv}`}
                            sx={{ height: 22, fontSize: '0.7rem', minWidth: 32 }}
                          />
                          <Chip
                            size="small"
                            className="clock-tabular"
                            label={line.score.display}
                            color={line.score.type === 'mate' ? 'warning' : isPositive ? 'secondary' : 'error'}
                            sx={{ height: 22, fontSize: '0.74rem', minWidth: 58, fontWeight: 700 }}
                          />
                          <Typography
                            className="clock-tabular"
                            sx={{
                              fontSize: '0.8rem',
                              color: 'text.primary',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              cursor: 'pointer',
                              '&:hover': { color: 'var(--text-accent)' },
                            }}
                            onClick={() => handlePlayPvFirstMove(line)}
                            title="Click to play first move of this line"
                          >
                            {sanMoves.join(' ')}
                          </Typography>
                        </Stack>

                        <Button
                          size="small"
                          variant="text"
                          onClick={() => handlePlayPvFirstMove(line)}
                          sx={{ py: 0.25, px: 1, fontSize: '0.72rem', flexShrink: 0 }}
                        >
                          Play {sanMoves[0] ?? ''}
                        </Button>
                      </Stack>

                      {wdl && totalWdl > 0 && (
                        <Box sx={{ mt: 1 }}>
                          <Box
                            sx={{
                              display: 'flex',
                              height: 7,
                              borderRadius: '9999px',
                              overflow: 'hidden',
                              bgcolor: 'var(--bg-inset)',
                            }}
                          >
                            <Box
                              sx={{
                                width: `${winPct}%`,
                                bgcolor: '#2F8F6B',
                                transition: 'width 0.3s ease',
                              }}
                            />
                            <Box
                              sx={{
                                width: `${drawPct}%`,
                                bgcolor: '#8F8A7E',
                                transition: 'width 0.3s ease',
                              }}
                            />
                            <Box
                              sx={{
                                width: `${lossPct}%`,
                                bgcolor: '#B84A4A',
                                transition: 'width 0.3s ease',
                              }}
                            />
                          </Box>
                          <Stack
                            direction="row"
                            className="clock-tabular"
                            sx={{
                              justifyContent: 'space-between',
                              mt: 0.35,
                              fontSize: '0.67rem',
                              color: 'text.secondary',
                            }}
                          >
                            <span>W {winPct.toFixed(1)}%</span>
                            <span>D {drawPct.toFixed(1)}%</span>
                            <span>L {lossPct.toFixed(1)}%</span>
                          </Stack>
                        </Box>
                      )}
                    </Box>
                  );
                })}
              </Stack>
            </Paper>

            {/* Bottom Split: Static NNUE Eval Trace + SAN Move History */}
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
                gap: 2.5,
              }}
            >
              {/* Static Eval Trace */}
              <Paper className="glass-ultimate" sx={{ p: 2.5 }}>
                <Stack
                  direction="row"
                  sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}
                >
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <ScienceOutlinedIcon sx={{ color: 'secondary.main' }} />
                    <Typography variant="h6">Static Eval Trace</Typography>
                  </Stack>
                  <Button
                    size="small"
                    variant="outlined"
                    color="secondary"
                    disabled={evalLoading}
                    onClick={() => void handleStaticEval()}
                    startIcon={
                      evalLoading ? (
                        <CircularProgress size={14} color="inherit" />
                      ) : (
                        <ScienceOutlinedIcon fontSize="small" />
                      )
                    }
                  >
                    Run eval
                  </Button>
                </Stack>

                {!evalResult ? (
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    Invoke Stockfish&apos;s raw `eval` command to inspect the NNUE layer evaluation and piece-square contribution trace.
                  </Typography>
                ) : (
                  <Stack spacing={1.25}>
                    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
                      <Chip
                        size="small"
                        className="clock-tabular"
                        color="primary"
                        label={`Final: ${formatEvalDelta(evalResult.finalEval)}`}
                      />
                      <Chip
                        size="small"
                        className="clock-tabular"
                        variant="outlined"
                        label={`NNUE: ${formatEvalDelta(evalResult.nnueEval)}`}
                      />
                      {evalResult.classicalEval !== undefined && (
                        <Chip
                          size="small"
                          className="clock-tabular"
                          variant="outlined"
                          label={`Classical: ${formatEvalDelta(evalResult.classicalEval)}`}
                        />
                      )}
                    </Stack>
                    <Box
                      component="pre"
                      className="clock-tabular"
                      sx={{
                        p: 1.5,
                        borderRadius: '10px',
                        bgcolor: 'var(--bg-inset)',
                        border: '1px solid var(--border-subtle)',
                        fontSize: '0.68rem',
                        lineHeight: 1.45,
                        maxHeight: 210,
                        overflow: 'auto',
                        whiteSpace: 'pre',
                        color: 'text.primary',
                      }}
                    >
                      {evalResult.rawOutput}
                    </Box>
                  </Stack>
                )}
              </Paper>

              {/* SAN Move History */}
              <Paper className="glass-ultimate" sx={{ p: 2.5 }}>
                <Stack
                  direction="row"
                  sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}
                >
                  <Typography variant="h6">Move History</Typography>
                  <Button
                    size="small"
                    variant="text"
                    disabled={!pgnPreview}
                    startIcon={<ContentCopyRoundedIcon fontSize="small" />}
                    onClick={() => void handleCopyText(pgnPreview, 'PGN')}
                  >
                    Copy PGN
                  </Button>
                </Stack>

                {moveRows.length === 0 ? (
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    Make moves on the board or click a Principal Variation line to record SAN history.
                  </Typography>
                ) : (
                  <Box sx={{ maxHeight: 260, overflowY: 'auto', pr: 0.5 }}>
                    <Stack spacing={0.5}>
                      {moveRows.map((row) => (
                        <Box
                          key={row.num}
                          sx={{
                            display: 'grid',
                            gridTemplateColumns: '38px 1fr 1fr',
                            gap: 0.75,
                            alignItems: 'center',
                          }}
                        >
                          <Typography
                            variant="caption"
                            className="clock-tabular"
                            sx={{ color: 'text.secondary', fontWeight: 600 }}
                          >
                            {row.num}.
                          </Typography>
                          {row.white ? (
                            <Button
                              size="small"
                              variant={currentPly === row.white.ply ? 'contained' : 'text'}
                              color={currentPly === row.white.ply ? 'primary' : 'inherit'}
                              onClick={() => setCurrentPly(row.white!.ply)}
                              className="clock-tabular"
                              sx={{
                                justifyContent: 'flex-start',
                                py: 0.25,
                                px: 1,
                                minHeight: 28,
                                fontSize: '0.82rem',
                              }}
                            >
                              {row.white.entry.san}
                            </Button>
                          ) : (
                            <Box />
                          )}
                          {row.black ? (
                            <Button
                              size="small"
                              variant={currentPly === row.black.ply ? 'contained' : 'text'}
                              color={currentPly === row.black.ply ? 'primary' : 'inherit'}
                              onClick={() => setCurrentPly(row.black!.ply)}
                              className="clock-tabular"
                              sx={{
                                justifyContent: 'flex-start',
                                py: 0.25,
                                px: 1,
                                minHeight: 28,
                                fontSize: '0.82rem',
                              }}
                            >
                              {row.black.entry.san}
                            </Button>
                          ) : (
                            <Box />
                          )}
                        </Box>
                      ))}
                    </Stack>
                  </Box>
                )}
              </Paper>
            </Box>
          </Stack>
        </Box>
      </Box>

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={2200}
        onClose={() => setToast(null)}
        message={toast ?? ''}
      />
    </Box>
  );
}
