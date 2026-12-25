'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Chess, type PieceSymbol } from 'chess.js';
import {
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  Paper,
  Slider,
  Snackbar,
  Stack,
  Switch,
  Tab,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import FlipCameraAndroidRoundedIcon from '@mui/icons-material/FlipCameraAndroidRounded';
import RestartAltRoundedIcon from '@mui/icons-material/RestartAltRounded';
import UndoRoundedIcon from '@mui/icons-material/UndoRounded';
import VolumeUpRoundedIcon from '@mui/icons-material/VolumeUpRounded';
import SpeedRoundedIcon from '@mui/icons-material/SpeedRounded';
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined';
import GridViewRoundedIcon from '@mui/icons-material/GridViewRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import Sidebar, { DRAWER_WIDTH } from '../components/Sidebar';
import AnimatedChessBoard, { type BoardMoveRef } from '../components/AnimatedChessBoard';
import {
  BOARD_THEMES,
  type BoardTheme,
  type BoardThemeCategory,
  getBoardTheme,
  getSquareTextureStyle,
} from '../chess/boardThemes';
import {
  PIECE_SETS,
  type PieceSetCategory,
  type PieceType,
  getPieceSet,
} from '../chess/pieceSets';
import {
  ANIMATION_DURATION_MS,
  type AnimationSpeed,
  useBoardPreferences,
} from '../chess/preferences';
import { playSound, type SoundName, unlockSoundAudio } from '../chess/sounds';
import { CLUBHOUSE_TYPOGRAPHY } from '../chess/appTheme';
import { apiUrl } from '../config';
import type { EngineStatus } from '../../../types/common';

type BoardCategoryFilter = 'all' | BoardThemeCategory;
type PieceCategoryFilter = 'all' | PieceSetCategory;

const BOARD_FILTER_TABS: ReadonlyArray<{ id: BoardCategoryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'classic', label: 'Classic' },
  { id: 'wood', label: 'Wood' },
  { id: 'stone', label: 'Stone' },
  { id: 'editorial', label: 'Editorial' },
  { id: 'modern', label: 'Modern' },
  { id: 'neon', label: 'Neon' },
];

const PIECE_FILTER_TABS: ReadonlyArray<{ id: PieceCategoryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'classic', label: 'Classic' },
  { id: 'modern', label: 'Modern' },
  { id: 'minimal', label: 'Minimal' },
  { id: 'artistic', label: 'Artistic' },
  { id: 'themed', label: 'Themed' },
];

const PREVIEW_POSITIONS: ReadonlyArray<{ id: string; label: string; fen: string }> = [
  {
    id: 'start',
    label: 'Opening',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  },
  {
    id: 'tactical',
    label: 'Middlegame',
    fen: 'r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP3PPP/RNBQ1RK1 w - - 2 8',
  },
  {
    id: 'check',
    label: 'Check & Capture',
    fen: 'r1bqk2r/pppp1Qpp/2n2n2/2b1p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4',
  },
  {
    id: 'endgame',
    label: 'Promotion',
    fen: '4k3/P7/8/8/8/5K2/7p/8 w - - 0 1',
  },
];

const SPEED_OPTIONS: ReadonlyArray<{ id: AnimationSpeed; label: string; ms: number }> = [
  { id: 'instant', label: 'Instant', ms: ANIMATION_DURATION_MS.instant },
  { id: 'fast', label: 'Fast', ms: ANIMATION_DURATION_MS.fast },
  { id: 'normal', label: 'Normal', ms: ANIMATION_DURATION_MS.normal },
  { id: 'smooth', label: 'Smooth', ms: ANIMATION_DURATION_MS.smooth },
];

const SOUND_TEST_BUTTONS: ReadonlyArray<{
  id: SoundName;
  label: string;
  endFlavor?: 'win' | 'loss' | 'draw';
}> = [
  { id: 'move', label: 'Move' },
  { id: 'capture', label: 'Capture' },
  { id: 'check', label: 'Check' },
  { id: 'castle', label: 'Castle' },
  { id: 'gameEnd', label: 'Game End', endFlavor: 'win' },
];

const PREVIEW_PIECE_TYPES: ReadonlyArray<PieceType> = ['k', 'q', 'n', 'p'];

function BoardSwatchPreview({
  theme,
  showCoords,
}: {
  theme: BoardTheme;
  showCoords: boolean;
}): React.JSX.Element {
  const lightStyle = getSquareTextureStyle(theme, true);
  const darkStyle = getSquareTextureStyle(theme, false);

  return (
    <Box
      sx={{
        p: '4px',
        borderRadius: '10px',
        bgcolor: theme.borderColor,
        border: `1px solid ${theme.borderHighlight}80`,
        boxShadow: '0 6px 14px -6px rgba(0,0,0,0.45)',
      }}
    >
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gridTemplateRows: '1fr 1fr',
          width: '100%',
          aspectRatio: '1 / 1',
          borderRadius: '6px',
          overflow: 'hidden',
        }}
      >
        {/* Top-left: Light */}
        <Box
          sx={{
            position: 'relative',
            backgroundColor: lightStyle.backgroundColor,
            backgroundImage: lightStyle.backgroundImage,
            backgroundSize: lightStyle.backgroundSize,
          }}
        >
          {showCoords && (
            <Typography
              sx={{
                position: 'absolute',
                top: 2,
                left: 3,
                fontSize: '0.52rem',
                fontWeight: 700,
                lineHeight: 1,
                color: theme.coordLight,
              }}
            >
              8
            </Typography>
          )}
        </Box>
        {/* Top-right: Dark with subtle last-move tint */}
        <Box
          sx={{
            position: 'relative',
            backgroundColor: darkStyle.backgroundColor,
            backgroundImage: darkStyle.backgroundImage,
            backgroundSize: darkStyle.backgroundSize,
          }}
        >
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              bgcolor: theme.lastMoveDark,
            }}
          />
        </Box>
        {/* Bottom-left: Dark */}
        <Box
          sx={{
            position: 'relative',
            backgroundColor: darkStyle.backgroundColor,
            backgroundImage: darkStyle.backgroundImage,
            backgroundSize: darkStyle.backgroundSize,
          }}
        >
          <Box
            sx={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              width: 8,
              height: 8,
              borderRadius: '50%',
              transform: 'translate(-50%, -50%)',
              bgcolor: theme.validMoveDot,
            }}
          />
        </Box>
        {/* Bottom-right: Light */}
        <Box
          sx={{
            position: 'relative',
            backgroundColor: lightStyle.backgroundColor,
            backgroundImage: lightStyle.backgroundImage,
            backgroundSize: lightStyle.backgroundSize,
          }}
        >
          {showCoords && (
            <Typography
              sx={{
                position: 'absolute',
                bottom: 2,
                right: 3,
                fontSize: '0.52rem',
                fontWeight: 700,
                lineHeight: 1,
                color: theme.coordLight,
              }}
            >
              h
            </Typography>
          )}
        </Box>
      </Box>
    </Box>
  );
}

export default function CustomizePage(): React.JSX.Element {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [engineStatus, setEngineStatus] = useState<EngineStatus | null>(null);

  const { prefs, hydrated, setPref, resetPrefs } = useBoardPreferences();

  const [boardCategory, setBoardCategory] = useState<BoardCategoryFilter>('all');
  const [pieceCategory, setPieceCategory] = useState<PieceCategoryFilter>('all');

  const [activePresetId, setActivePresetId] = useState<string>('tactical');
  const [fenHistory, setFenHistory] = useState<string[]>([
    'r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP3PPP/RNBQ1RK1 w - - 2 8',
  ]);
  const [lastMove, setLastMove] = useState<BoardMoveRef | null>({ from: 'f1', to: 'e1' });
  const [flipped, setFlipped] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    void fetch(apiUrl('/api/engine/status'))
      .then((r) => r.json())
      .then((d: { success?: boolean; engine?: EngineStatus }) => {
        if (d.success && d.engine) setEngineStatus(d.engine);
      })
      .catch(() => {});
  }, []);

  const currentFen =
    fenHistory[fenHistory.length - 1] ??
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  const previewGame = useMemo(() => {
    try {
      return new Chess(currentFen);
    } catch {
      return new Chess();
    }
  }, [currentFen]);

  const activeBoardTheme = getBoardTheme(prefs.boardThemeId);
  const activePieceSet = getPieceSet(prefs.pieceSetId);

  const filteredBoards = useMemo(
    () =>
      boardCategory === 'all'
        ? BOARD_THEMES
        : BOARD_THEMES.filter((t) => t.category === boardCategory),
    [boardCategory]
  );

  const filteredPieces = useMemo(
    () =>
      pieceCategory === 'all'
        ? PIECE_SETS
        : PIECE_SETS.filter((s) => s.category === pieceCategory),
    [pieceCategory]
  );

  const handleSelectPreset = (presetId: string, fen: string): void => {
    setActivePresetId(presetId);
    setFenHistory([fen]);
    setLastMove(null);
  };

  const handlePreviewMove = (from: string, to: string, promotion?: PieceSymbol): void => {
    try {
      const next = new Chess(currentFen);
      const move = next.move({ from, to, promotion });
      if (!move) return;
      setFenHistory((prev) => [...prev, next.fen()]);
      setLastMove({ from: move.from, to: move.to });
    } catch {
      /* ignore invalid move */
    }
  };

  const handleUndo = (): void => {
    setFenHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
    setLastMove(null);
  };

  const handleResetBoard = (): void => {
    const preset = PREVIEW_POSITIONS.find((p) => p.id === activePresetId) ?? PREVIEW_POSITIONS[0];
    if (preset) {
      setFenHistory([preset.fen]);
      setLastMove(null);
    }
  };

  const handleTestSound = (sound: SoundName, endFlavor?: 'win' | 'loss' | 'draw'): void => {
    unlockSoundAudio();
    if (!prefs.soundEnabled) {
      setToast('Sound effects are currently muted — toggle Sound Effects on to audition audio.');
      return;
    }
    playSound(sound, endFlavor ? { endFlavor } : undefined);
  };

  const handleResetDefaults = (): void => {
    resetPrefs();
    setToast('Restored default Clubhouse board, pieces, motion, and audio settings.');
  };

  const previewLightStyle = getSquareTextureStyle(activeBoardTheme, true);
  const previewDarkStyle = getSquareTextureStyle(activeBoardTheme, false);

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'var(--bg-color)' }}>
      <Sidebar
        mobileOpen={mobileOpen}
        onMobileToggle={() => setMobileOpen((v) => !v)}
        engineReady={engineStatus?.ready}
        engineId={engineStatus?.engineId}
      />

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: { xs: 2, md: 3.5 },
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
        }}
      >
        {/* Page Header */}
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={2}
          sx={{
            alignItems: { xs: 'flex-start', sm: 'center' },
            justifyContent: 'space-between',
            mb: 3,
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
                  mb: 0.25,
                }}
              >
                Atelier • {BOARD_THEMES.length} Boards × {PIECE_SETS.length} Piece Sets
              </Typography>
              <Typography
                variant="h2"
                sx={{
                  fontFamily: CLUBHOUSE_TYPOGRAPHY.display,
                  fontSize: { xs: '1.75rem', md: '2.25rem' },
                  lineHeight: 1.08,
                }}
              >
                Pieces & Boards Studio
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.35 }}>
                Test any texture, SVG piece silhouette, motion curve, and synthesized sound live — preferences sync across every table.
              </Typography>
            </Box>
          </Stack>

          <Button
            variant="outlined"
            startIcon={<RestartAltRoundedIcon />}
            onClick={handleResetDefaults}
            sx={{
              borderColor: 'var(--border-brass)',
              color: 'text.primary',
              whiteSpace: 'nowrap',
            }}
          >
            Reset Defaults
          </Button>
        </Stack>

        {/* Top Studio Split: Sticky Live Preview + Motion & Audio Controls */}
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', xl: 'minmax(340px, 500px) 1fr' },
            gap: 3,
            alignItems: 'start',
            mb: 3,
          }}
        >
          {/* Left: Live Interactive Board Preview */}
          <Paper
            className="glass-ultimate"
            sx={{
              p: { xs: 2, sm: 2.5 },
              position: { xl: 'sticky' },
              top: { xl: 24 },
            }}
          >
            <Stack
              direction="row"
              spacing={1}
              sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.75 }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <AutoAwesomeOutlinedIcon sx={{ color: 'primary.main', fontSize: 20 }} />
                <Typography variant="h6">Live Preview Table</Typography>
              </Stack>
              <Chip
                size="small"
                color={previewGame.turn() === 'w' ? 'default' : 'secondary'}
                label={previewGame.turn() === 'w' ? 'White to move' : 'Black to move'}
                sx={{ fontSize: '0.7rem' }}
              />
            </Stack>

            <AnimatedChessBoard
              fen={currentFen}
              flipped={flipped}
              lastMove={lastMove}
              playableColor="both"
              boardThemeId={prefs.boardThemeId}
              pieceSetId={prefs.pieceSetId}
              showCoords={prefs.showCoords}
              showLegalMoves={prefs.showLegalMoves}
              animationSpeed={prefs.animationSpeed}
              playSounds={prefs.soundEnabled}
              maxWidth={460}
              onMove={handlePreviewMove}
            />

            {/* Position Presets & Board Actions */}
            <Stack
              direction="row"
              sx={{
                flexWrap: 'wrap',
                gap: 0.75,
                mt: 2,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {PREVIEW_POSITIONS.map((preset) => (
                <Chip
                  key={preset.id}
                  size="small"
                  clickable
                  label={preset.label}
                  color={activePresetId === preset.id ? 'primary' : 'default'}
                  variant={activePresetId === preset.id ? 'filled' : 'outlined'}
                  onClick={() => handleSelectPreset(preset.id, preset.fen)}
                />
              ))}
            </Stack>

            <Stack
              direction="row"
              spacing={1}
              sx={{ mt: 1.5, justifyContent: 'center', flexWrap: 'wrap', gap: 1 }}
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
                disabled={fenHistory.length <= 1}
                onClick={handleUndo}
              >
                Undo
              </Button>
              <Button
                size="small"
                variant="outlined"
                startIcon={<RestartAltRoundedIcon />}
                onClick={handleResetBoard}
              >
                Reset Position
              </Button>
            </Stack>

            <Divider sx={{ my: 2 }} />

            {/* Active Pairing Summary */}
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 1.25,
              }}
            >
              <Box
                sx={{
                  p: 1.25,
                  borderRadius: '10px',
                  bgcolor: 'var(--bg-subtle)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Typography
                  variant="caption"
                  sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.06em' }}
                >
                  ACTIVE BOARD
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 700, mt: 0.2 }} noWrap>
                  {activeBoardTheme.name}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{ color: 'var(--text-accent)', textTransform: 'capitalize' }}
                >
                  {activeBoardTheme.texture} • {activeBoardTheme.category}
                </Typography>
              </Box>
              <Box
                sx={{
                  p: 1.25,
                  borderRadius: '10px',
                  bgcolor: 'var(--bg-subtle)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Typography
                  variant="caption"
                  sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.06em' }}
                >
                  ACTIVE PIECES
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 700, mt: 0.2 }} noWrap>
                  {activePieceSet.name}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{ color: 'var(--text-accent)', textTransform: 'capitalize' }}
                >
                  SVG • {activePieceSet.category}
                </Typography>
              </Box>
            </Box>
          </Paper>

          {/* Right: Controls + Board Themes + Piece Sets */}
          <Stack spacing={3}>
            {/* Motion & Audio Controls */}
            <Paper className="glass-ultimate" sx={{ p: { xs: 2, sm: 2.75 } }}>
              <Stack
                direction="row"
                spacing={1}
                sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}
              >
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <SpeedRoundedIcon sx={{ color: 'primary.main' }} />
                  <Typography variant="h6">Motion, Hints & Audio</Typography>
                </Stack>
                <Chip
                  size="small"
                  label={hydrated ? 'Saved locally' : 'Loading...'}
                  color="secondary"
                  variant="outlined"
                  sx={{ fontSize: '0.7rem' }}
                />
              </Stack>

              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                  gap: 2.5,
                }}
              >
                {/* Animation Speed + Gameplay Switches */}
                <Stack spacing={2}>
                  <Box>
                    <Typography
                      variant="caption"
                      sx={{
                        color: 'text.secondary',
                        fontWeight: 700,
                        letterSpacing: '0.08em',
                        display: 'block',
                        mb: 1,
                      }}
                    >
                      ANIMATION SPEED
                    </Typography>
                    <Box
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(4, 1fr)',
                        gap: 0.85,
                      }}
                    >
                      {SPEED_OPTIONS.map((opt) => {
                        const selected = prefs.animationSpeed === opt.id;
                        return (
                          <Button
                            key={opt.id}
                            size="small"
                            variant={selected ? 'contained' : 'outlined'}
                            color={selected ? 'primary' : 'inherit'}
                            onClick={() => setPref('animationSpeed', opt.id)}
                            sx={{
                              flexDirection: 'column',
                              py: 0.85,
                              px: 0.5,
                              minWidth: 0,
                              borderColor: selected ? 'transparent' : 'var(--border-default)',
                            }}
                          >
                            <Typography variant="caption" sx={{ fontWeight: 700, lineHeight: 1.1 }}>
                              {opt.label}
                            </Typography>
                            <Typography
                              variant="caption"
                              className="clock-tabular"
                              sx={{ fontSize: '0.64rem', opacity: 0.82 }}
                            >
                              {opt.ms}ms
                            </Typography>
                          </Button>
                        );
                      })}
                    </Box>
                  </Box>

                  <Stack
                    spacing={0.5}
                    sx={{
                      p: 1.5,
                      borderRadius: '12px',
                      bgcolor: 'var(--bg-subtle)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <Stack
                      direction="row"
                      sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                    >
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          Show Coordinates
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          Rank & file labels along board edges
                        </Typography>
                      </Box>
                      <Switch
                        checked={prefs.showCoords}
                        onChange={(e) => setPref('showCoords', e.target.checked)}
                        color="primary"
                      />
                    </Stack>
                    <Divider />
                    <Stack
                      direction="row"
                      sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                    >
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          Show Valid Moves
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          Dots on empty targets, rings on captures
                        </Typography>
                      </Box>
                      <Switch
                        checked={prefs.showLegalMoves}
                        onChange={(e) => setPref('showLegalMoves', e.target.checked)}
                        color="primary"
                      />
                    </Stack>
                    <Divider />
                    <Stack
                      direction="row"
                      sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                    >
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          Auto-Queen Promotions
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          Skip promotion picker and queen instantly
                        </Typography>
                      </Box>
                      <Switch
                        checked={prefs.autoQueen}
                        onChange={(e) => setPref('autoQueen', e.target.checked)}
                        color="primary"
                      />
                    </Stack>
                  </Stack>
                </Stack>

                {/* Web Audio Synthesized Sound Controls */}
                <Stack spacing={2}>
                  <Box
                    sx={{
                      p: 1.75,
                      borderRadius: '12px',
                      bgcolor: 'var(--bg-subtle)',
                      border: '1px solid var(--border-subtle)',
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 1.75,
                    }}
                  >
                    <Stack
                      direction="row"
                      sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                    >
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <VolumeUpRoundedIcon
                          sx={{
                            color: prefs.soundEnabled ? 'primary.main' : 'text.secondary',
                            fontSize: 20,
                          }}
                        />
                        <Box>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            Sound Effects
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            Synthesized Web Audio (zero downloads)
                          </Typography>
                        </Box>
                      </Stack>
                      <Switch
                        checked={prefs.soundEnabled}
                        onChange={(e) => setPref('soundEnabled', e.target.checked)}
                        color="secondary"
                      />
                    </Stack>

                    <Box>
                      <Stack
                        direction="row"
                        sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 0.25 }}
                      >
                        <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700 }}>
                          MASTER VOLUME
                        </Typography>
                        <Typography
                          variant="caption"
                          className="clock-tabular"
                          sx={{ color: 'var(--text-accent)', fontWeight: 700 }}
                        >
                          {Math.round(prefs.soundVolume * 100)}%
                        </Typography>
                      </Stack>
                      <Slider
                        value={Math.round(prefs.soundVolume * 100)}
                        min={0}
                        max={100}
                        disabled={!prefs.soundEnabled}
                        onChange={(_, val) => {
                          if (typeof val === 'number') setPref('soundVolume', val / 100);
                        }}
                        color="primary"
                        size="small"
                      />
                    </Box>

                    <Box>
                      <Typography
                        variant="caption"
                        sx={{
                          color: 'text.secondary',
                          fontWeight: 700,
                          letterSpacing: '0.08em',
                          display: 'block',
                          mb: 1,
                        }}
                      >
                        AUDITION SOUNDS
                      </Typography>
                      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.85 }}>
                        {SOUND_TEST_BUTTONS.map((btn) => (
                          <Button
                            key={btn.id}
                            size="small"
                            variant="outlined"
                            startIcon={<PlayArrowRoundedIcon fontSize="small" />}
                            onClick={() => handleTestSound(btn.id, btn.endFlavor)}
                            sx={{
                              borderColor: 'var(--border-default)',
                              color: 'text.primary',
                              '&:hover': {
                                borderColor: 'var(--border-brass)',
                                bgcolor: 'rgba(201,154,69,0.10)',
                              },
                            }}
                          >
                            {btn.label}
                          </Button>
                        ))}
                      </Stack>
                    </Box>
                  </Box>
                </Stack>
              </Box>
            </Paper>

            {/* 24 Board Themes Gallery */}
            <Paper className="glass-ultimate" sx={{ p: { xs: 2, sm: 2.75 } }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                sx={{
                  alignItems: { xs: 'flex-start', sm: 'center' },
                  justifyContent: 'space-between',
                  mb: 1.5,
                }}
              >
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <PaletteOutlinedIcon sx={{ color: 'primary.main' }} />
                  <Typography variant="h6">Board Themes</Typography>
                  <Chip
                    size="small"
                    className="clock-tabular"
                    label={`${filteredBoards.length} / ${BOARD_THEMES.length}`}
                    sx={{ height: 22, fontSize: '0.7rem' }}
                  />
                </Stack>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  Procedural woodgrain, felt, marble, slate, linen, brass & drafting textures
                </Typography>
              </Stack>

              <Tabs
                value={boardCategory}
                onChange={(_, next: BoardCategoryFilter) => setBoardCategory(next)}
                variant="scrollable"
                scrollButtons="auto"
                sx={{
                  mb: 2,
                  minHeight: 38,
                  borderBottom: '1px solid var(--border-subtle)',
                  '& .MuiTab-root': {
                    minHeight: 38,
                    py: 0.75,
                    px: 1.75,
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    textTransform: 'none',
                  },
                }}
              >
                {BOARD_FILTER_TABS.map((tab) => (
                  <Tab key={tab.id} value={tab.id} label={tab.label} />
                ))}
              </Tabs>

              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: 'repeat(2, 1fr)',
                    sm: 'repeat(3, 1fr)',
                    lg: 'repeat(4, 1fr)',
                  },
                  gap: 1.5,
                }}
              >
                {filteredBoards.map((board) => {
                  const active = prefs.boardThemeId === board.id;
                  return (
                    <Tooltip key={board.id} title={board.description} placement="top">
                      <Box
                        component="button"
                        type="button"
                        onClick={() => setPref('boardThemeId', board.id)}
                        sx={{
                          textAlign: 'left',
                          width: '100%',
                          p: 1.15,
                          borderRadius: '13px',
                          border: '1.5px solid',
                          borderColor: active ? 'primary.main' : 'var(--border-subtle)',
                          bgcolor: active ? 'rgba(201, 154, 69, 0.12)' : 'var(--bg-subtle)',
                          cursor: 'pointer',
                          position: 'relative',
                          transition: 'all 0.16s cubic-bezier(0.22, 1, 0.36, 1)',
                          color: 'inherit',
                          fontFamily: 'inherit',
                          '&:hover': {
                            borderColor: active ? 'primary.main' : 'var(--border-brass)',
                            transform: 'translateY(-2px)',
                          },
                        }}
                      >
                        {active && (
                          <CheckCircleRoundedIcon
                            sx={{
                              position: 'absolute',
                              top: 6,
                              right: 6,
                              fontSize: 18,
                              color: 'primary.main',
                              bgcolor: 'var(--bg-card)',
                              borderRadius: '50%',
                              zIndex: 2,
                            }}
                          />
                        )}
                        <BoardSwatchPreview theme={board} showCoords={prefs.showCoords} />
                        <Typography
                          variant="body2"
                          sx={{
                            fontWeight: 700,
                            fontSize: '0.8rem',
                            mt: 1,
                            lineHeight: 1.2,
                          }}
                          noWrap
                        >
                          {board.name}
                        </Typography>
                        <Typography
                          variant="caption"
                          sx={{
                            color: active ? 'var(--text-accent)' : 'text.secondary',
                            textTransform: 'capitalize',
                            fontSize: '0.68rem',
                          }}
                          noWrap
                        >
                          {board.texture} • {board.category}
                        </Typography>
                      </Box>
                    </Tooltip>
                  );
                })}
              </Box>
            </Paper>

            {/* 22 Piece Sets Gallery */}
            <Paper className="glass-ultimate" sx={{ p: { xs: 2, sm: 2.75 } }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                sx={{
                  alignItems: { xs: 'flex-start', sm: 'center' },
                  justifyContent: 'space-between',
                  mb: 1.5,
                }}
              >
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <GridViewRoundedIcon sx={{ color: 'secondary.main' }} />
                  <Typography variant="h6">Piece Sets</Typography>
                  <Chip
                    size="small"
                    className="clock-tabular"
                    label={`${filteredPieces.length} / ${PIECE_SETS.length}`}
                    color="secondary"
                    sx={{ height: 22, fontSize: '0.7rem' }}
                  />
                </Stack>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  Previewed directly on your selected {activeBoardTheme.name} squares
                </Typography>
              </Stack>

              <Tabs
                value={pieceCategory}
                onChange={(_, next: PieceCategoryFilter) => setPieceCategory(next)}
                variant="scrollable"
                scrollButtons="auto"
                sx={{
                  mb: 2,
                  minHeight: 38,
                  borderBottom: '1px solid var(--border-subtle)',
                  '& .MuiTab-root': {
                    minHeight: 38,
                    py: 0.75,
                    px: 1.75,
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    textTransform: 'none',
                  },
                }}
              >
                {PIECE_FILTER_TABS.map((tab) => (
                  <Tab key={tab.id} value={tab.id} label={tab.label} />
                ))}
              </Tabs>

              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: '1fr',
                    sm: 'repeat(2, 1fr)',
                    lg: 'repeat(3, 1fr)',
                  },
                  gap: 1.5,
                }}
              >
                {filteredPieces.map((set) => {
                  const active = prefs.pieceSetId === set.id;
                  return (
                    <Tooltip key={set.id} title={set.description} placement="top">
                      <Box
                        component="button"
                        type="button"
                        onClick={() => setPref('pieceSetId', set.id)}
                        sx={{
                          textAlign: 'left',
                          width: '100%',
                          p: 1.25,
                          borderRadius: '13px',
                          border: '1.5px solid',
                          borderColor: active ? 'primary.main' : 'var(--border-subtle)',
                          bgcolor: active ? 'rgba(201, 154, 69, 0.12)' : 'var(--bg-subtle)',
                          cursor: 'pointer',
                          position: 'relative',
                          transition: 'all 0.16s cubic-bezier(0.22, 1, 0.36, 1)',
                          color: 'inherit',
                          fontFamily: 'inherit',
                          '&:hover': {
                            borderColor: active ? 'primary.main' : 'var(--border-brass)',
                            transform: 'translateY(-2px)',
                          },
                        }}
                      >
                        {active && (
                          <CheckCircleRoundedIcon
                            sx={{
                              position: 'absolute',
                              top: 6,
                              right: 6,
                              fontSize: 18,
                              color: 'primary.main',
                              bgcolor: 'var(--bg-card)',
                              borderRadius: '50%',
                              zIndex: 2,
                            }}
                          />
                        )}

                        {/* 4×2 Alternating Mini Board Strip: White K/Q/N/P over Black K/Q/N/P */}
                        <Box
                          sx={{
                            borderRadius: '9px',
                            overflow: 'hidden',
                            border: `1px solid ${activeBoardTheme.borderHighlight}55`,
                            bgcolor: activeBoardTheme.borderColor,
                            p: '3px',
                          }}
                        >
                          <Box
                            sx={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(4, 1fr)',
                              gridTemplateRows: 'repeat(2, 1fr)',
                              borderRadius: '6px',
                              overflow: 'hidden',
                            }}
                          >
                            {(['w', 'b'] as const).map((color, rowIdx) =>
                              PREVIEW_PIECE_TYPES.map((type, colIdx) => {
                                const isLight = (rowIdx + colIdx) % 2 === 0;
                                const tex = isLight ? previewLightStyle : previewDarkStyle;
                                return (
                                  <Box
                                    key={`${color}-${type}`}
                                    sx={{
                                      aspectRatio: '1 / 1',
                                      p: '8%',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      backgroundColor: tex.backgroundColor,
                                      backgroundImage: tex.backgroundImage,
                                      backgroundSize: tex.backgroundSize,
                                    }}
                                  >
                                    {set.renderPiece(color, type)}
                                  </Box>
                                );
                              })
                            )}
                          </Box>
                        </Box>

                        <Stack
                          direction="row"
                          sx={{ alignItems: 'center', justifyContent: 'space-between', mt: 1 }}
                        >
                          <Typography variant="body2" sx={{ fontWeight: 700, fontSize: '0.84rem' }} noWrap>
                            {set.name}
                          </Typography>
                          <Chip
                            size="small"
                            label={set.category}
                            sx={{
                              height: 18,
                              fontSize: '0.62rem',
                              textTransform: 'capitalize',
                              bgcolor: active ? 'rgba(201,154,69,0.22)' : 'rgba(128,128,128,0.14)',
                            }}
                          />
                        </Stack>
                        <Typography
                          variant="caption"
                          sx={{
                            color: 'text.secondary',
                            display: '-webkit-box',
                            WebkitLineClamp: 1,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                            mt: 0.25,
                            fontSize: '0.7rem',
                          }}
                        >
                          {set.description}
                        </Typography>
                      </Box>
                    </Tooltip>
                  );
                })}
              </Box>
            </Paper>
          </Stack>
        </Box>
      </Box>

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={2600}
        onClose={() => setToast(null)}
        message={toast ?? ''}
      />
    </Box>
  );
}
