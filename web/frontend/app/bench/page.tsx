'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Stack,
  Paper,
  Button,
  IconButton,
  TextField,
  Alert,
  Chip,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import SpeedRoundedIcon from '@mui/icons-material/SpeedRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ErrorRoundedIcon from '@mui/icons-material/ErrorRounded';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import Sidebar, { DRAWER_WIDTH } from '../components/Sidebar';
import { CLUBHOUSE_TYPOGRAPHY } from '../chess/appTheme';
import { apiUrl } from '../config';
import type { BenchResult, EngineStatus, PerftResult } from '../../../types/common';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const KIWIPETE_FEN = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';

export default function BenchPage(): React.JSX.Element {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [status, setStatus] = useState<EngineStatus | null>(null);

  const [benchDepth, setBenchDepth] = useState(13);
  const [benchLoading, setBenchLoading] = useState(false);
  const [benchResult, setBenchResult] = useState<BenchResult | null>(null);

  const [perftFen, setPerftFen] = useState(START_FEN);
  const [perftDepth, setPerftDepth] = useState(4);
  const [perftLoading, setPerftLoading] = useState(false);
  const [perftResult, setPerftResult] = useState<PerftResult | null>(null);

  const [error, setError] = useState('');

  useEffect(() => {
    void fetch(apiUrl('/api/engine/status'))
      .then((r) => r.json())
      .then((d: { success?: boolean; engine?: EngineStatus }) => {
        if (d.success && d.engine) setStatus(d.engine);
      })
      .catch(() => {});
  }, []);

  const handleRunBench = async (): Promise<void> => {
    setBenchLoading(true);
    setError('');
    try {
      const res = await fetch(apiUrl('/api/engine/bench'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hashMb: 16, threads: 1, depth: benchDepth }),
      });
      const data = (await res.json()) as { success?: boolean; result?: BenchResult; error?: string };
      if (!res.ok || !data.success || !data.result) throw new Error(data.error || 'Bench failed');
      setBenchResult(data.result);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Bench failed');
    } finally {
      setBenchLoading(false);
    }
  };

  const handleRunPerft = async (): Promise<void> => {
    setPerftLoading(true);
    setError('');
    try {
      const res = await fetch(apiUrl('/api/engine/perft'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fen: perftFen, depth: perftDepth }),
      });
      const data = (await res.json()) as { success?: boolean; result?: PerftResult; error?: string };
      if (!res.ok || !data.success || !data.result) throw new Error(data.error || 'Perft failed');
      setPerftResult(data.result);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Perft failed');
    } finally {
      setPerftLoading(false);
    }
  };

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
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 3 }}>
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
                mb: 0.25,
              }}
            >
              Engine Lab • Diagnostics & Verification
            </Typography>
            <Typography
              variant="h2"
              sx={{
                fontFamily: CLUBHOUSE_TYPOGRAPHY.display,
                fontSize: { xs: '1.75rem', md: '2.2rem' },
                lineHeight: 1.08,
              }}
            >
              Bench & Perft Verification
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.35 }}>
              Verify Stockfish node signature against reference commit{' '}
              <Box component="span" className="clock-tabular" sx={{ color: 'var(--text-accent)', fontWeight: 700 }}>
                {status?.referenceBench ?? 2812857}
              </Box>{' '}
              and inspect move-generator perft divide counts.
            </Typography>
          </Box>
        </Stack>

        {error && (
          <Alert severity="error" sx={{ mb: 2.5 }} onClose={() => setError('')}>
            {error}
          </Alert>
        )}

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 3 }}>
          {/* Benchmark Runner */}
          <Paper className="glass-ultimate" sx={{ p: { xs: 2.25, sm: 3 } }}>
            <Stack
              direction="row"
              sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2.25 }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <SpeedRoundedIcon sx={{ color: 'primary.main' }} />
                <Typography variant="h6">Standard Bench Signature</Typography>
              </Stack>
              <Chip
                size="small"
                variant="outlined"
                className="clock-tabular"
                label="16MB • 1T"
                sx={{ borderColor: 'var(--border-brass)', color: 'var(--text-accent)' }}
              />
            </Stack>

            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2.5, flexWrap: 'wrap', gap: 1.5 }}>
              <TextField
                size="small"
                type="number"
                label="Depth"
                value={benchDepth}
                onChange={(e) => setBenchDepth(Number(e.target.value))}
                sx={{ width: 112 }}
                slotProps={{
                  htmlInput: { min: 1, max: 16 },
                  input: { className: 'clock-tabular' },
                }}
              />
              <Button
                variant="contained"
                color="primary"
                onClick={() => void handleRunBench()}
                disabled={benchLoading}
                startIcon={benchLoading ? <CircularProgress size={16} color="inherit" /> : <SpeedRoundedIcon />}
              >
                {benchLoading ? 'Running bench...' : 'Run Bench (16MB, 1T)'}
              </Button>
            </Stack>

            {benchResult ? (
              <Stack spacing={1.75}>
                <Alert
                  severity={benchResult.signatureMatch ? 'success' : 'info'}
                  icon={benchResult.signatureMatch ? <CheckCircleRoundedIcon /> : <ErrorRoundedIcon />}
                >
                  {benchResult.signatureMatch ? (
                    <>
                      Signature MATCHED reference (
                      <Box component="span" className="clock-tabular" sx={{ fontWeight: 700 }}>
                        {benchResult.referenceSignature.toLocaleString()}
                      </Box>
                      )
                    </>
                  ) : (
                    <>
                      Nodes:{' '}
                      <Box component="span" className="clock-tabular" sx={{ fontWeight: 700 }}>
                        {benchResult.nodesSearched.toLocaleString()}
                      </Box>{' '}
                      (reference depth-13:{' '}
                      <Box component="span" className="clock-tabular" sx={{ fontWeight: 700 }}>
                        {benchResult.referenceSignature.toLocaleString()}
                      </Box>
                      )
                    </>
                  )}
                </Alert>

                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.25 }}>
                  <Box
                    sx={{
                      p: 1.5,
                      borderRadius: '12px',
                      bgcolor: 'var(--bg-subtle)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.06em' }}>
                      NODES
                    </Typography>
                    <Typography className="clock-tabular" sx={{ fontWeight: 700, fontSize: '1.05rem', mt: 0.25 }}>
                      {benchResult.nodesSearched.toLocaleString()}
                    </Typography>
                  </Box>
                  <Box
                    sx={{
                      p: 1.5,
                      borderRadius: '12px',
                      bgcolor: 'var(--bg-subtle)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.06em' }}>
                      TIME
                    </Typography>
                    <Typography className="clock-tabular" sx={{ fontWeight: 700, fontSize: '1.05rem', mt: 0.25 }}>
                      {benchResult.timeMs.toLocaleString()} ms
                    </Typography>
                  </Box>
                  <Box
                    sx={{
                      p: 1.5,
                      borderRadius: '12px',
                      bgcolor: 'var(--bg-subtle)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.06em' }}>
                      NODES/SEC
                    </Typography>
                    <Typography className="clock-tabular" sx={{ fontWeight: 700, fontSize: '1.05rem', mt: 0.25 }}>
                      {benchResult.nodesPerSecond.toLocaleString()}
                    </Typography>
                  </Box>
                </Box>

                <Box
                  component="pre"
                  className="clock-tabular"
                  sx={{
                    p: 1.5,
                    borderRadius: '12px',
                    bgcolor: 'var(--bg-inset)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '0.74rem',
                    overflowX: 'auto',
                  }}
                >
                  {benchResult.rawSummary}
                </Box>
              </Stack>
            ) : (
              <Box
                sx={{
                  p: 2.5,
                  borderRadius: '12px',
                  bgcolor: 'var(--bg-subtle)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  Run Stockfish&apos;s deterministic benchmark suite across its reference positions to verify exact build parity and measure single-threaded NPS.
                </Typography>
              </Box>
            )}
          </Paper>

          {/* Perft Explorer */}
          <Paper className="glass-ultimate" sx={{ p: { xs: 2.25, sm: 3 } }}>
            <Stack
              direction="row"
              sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2.25 }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <AccountTreeRoundedIcon sx={{ color: 'secondary.main' }} />
                <Typography variant="h6">Perft Move Generator</Typography>
              </Stack>
              <Stack direction="row" spacing={0.75}>
                <Chip
                  size="small"
                  clickable
                  label="Start"
                  variant={perftFen === START_FEN ? 'filled' : 'outlined'}
                  color={perftFen === START_FEN ? 'secondary' : 'default'}
                  onClick={() => setPerftFen(START_FEN)}
                />
                <Chip
                  size="small"
                  clickable
                  label="Kiwipete"
                  variant={perftFen === KIWIPETE_FEN ? 'filled' : 'outlined'}
                  color={perftFen === KIWIPETE_FEN ? 'secondary' : 'default'}
                  onClick={() => setPerftFen(KIWIPETE_FEN)}
                />
              </Stack>
            </Stack>

            <Stack spacing={1.5} sx={{ mb: 2.5 }}>
              <TextField
                fullWidth
                size="small"
                label="FEN"
                value={perftFen}
                onChange={(e) => setPerftFen(e.target.value)}
                slotProps={{
                  input: { className: 'clock-tabular', sx: { fontSize: '0.78rem' } },
                }}
              />
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
                <TextField
                  size="small"
                  type="number"
                  label="Depth (1-5)"
                  value={perftDepth}
                  onChange={(e) => setPerftDepth(Number(e.target.value))}
                  sx={{ width: 120 }}
                  slotProps={{
                    htmlInput: { min: 1, max: 5 },
                    input: { className: 'clock-tabular' },
                  }}
                />
                <Button
                  variant="contained"
                  color="secondary"
                  onClick={() => void handleRunPerft()}
                  disabled={perftLoading}
                  startIcon={perftLoading ? <CircularProgress size={16} color="inherit" /> : <AccountTreeRoundedIcon />}
                >
                  {perftLoading ? 'Counting...' : 'Run Perft'}
                </Button>
              </Stack>
            </Stack>

            {perftResult ? (
              <Stack spacing={1.5}>
                <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
                  <Chip
                    label={`Nodes: ${perftResult.totalNodes.toLocaleString()}`}
                    color="secondary"
                    className="clock-tabular"
                  />
                  <Chip
                    label={`${perftResult.timeMs.toLocaleString()} ms`}
                    variant="outlined"
                    className="clock-tabular"
                  />
                  <Chip
                    label={`${perftResult.nodesPerSecond.toLocaleString()} nps`}
                    variant="outlined"
                    className="clock-tabular"
                  />
                </Stack>
                <TableContainer
                  sx={{
                    maxHeight: 280,
                    borderRadius: '12px',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ bgcolor: 'var(--bg-subtle)', fontWeight: 700 }}>Move</TableCell>
                        <TableCell align="right" sx={{ bgcolor: 'var(--bg-subtle)', fontWeight: 700 }}>
                          Nodes
                        </TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {perftResult.divide.map((d) => (
                        <TableRow key={d.move} hover>
                          <TableCell className="clock-tabular" sx={{ fontWeight: 600 }}>
                            {d.move}
                          </TableCell>
                          <TableCell align="right" className="clock-tabular">
                            {d.nodes.toLocaleString()}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Stack>
            ) : (
              <Box
                sx={{
                  p: 2.5,
                  borderRadius: '12px',
                  bgcolor: 'var(--bg-subtle)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  Execute a legal move-generation perft count and per-move divide breakdown for any FEN position up to depth 5.
                </Typography>
              </Box>
            )}
          </Paper>
        </Box>
      </Box>
    </Box>
  );
}
