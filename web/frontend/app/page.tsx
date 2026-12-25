'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  Grid,
  IconButton,
  Paper,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import MenuOutlinedIcon from '@mui/icons-material/MenuOutlined';
import SportsEsportsOutlinedIcon from '@mui/icons-material/SportsEsportsOutlined';
import BoltOutlinedIcon from '@mui/icons-material/BoltOutlined';
import FlashOnOutlinedIcon from '@mui/icons-material/FlashOnOutlined';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import HourglassTopOutlinedIcon from '@mui/icons-material/HourglassTopOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import CheckOutlinedIcon from '@mui/icons-material/CheckOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import FlipCameraAndroidOutlinedIcon from '@mui/icons-material/FlipCameraAndroidOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import HandshakeOutlinedIcon from '@mui/icons-material/HandshakeOutlined';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import ReplayOutlinedIcon from '@mui/icons-material/ReplayOutlined';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import MeetingRoomOutlinedIcon from '@mui/icons-material/MeetingRoomOutlined';
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import type { PieceSymbol } from 'chess.js';
import type {
  ColorPreference,
  GameParticipant,
  PlayerColor,
  TimeControl,
  TimeControlInput,
} from '@types-shared/multiplayer';
import Sidebar, { DRAWER_WIDTH } from './components/Sidebar';
import SuspenseBoundary from './components/SuspenseBoundary';
import AnimatedChessBoard from './components/AnimatedChessBoard';
import {
  computeCapturedMaterial,
  computeLiveClocks,
  formatClockMs,
  useGameSocket,
} from './chess/useGameSocket';
import { useBoardPreferences } from './chess/preferences';
import { getBoardTheme, getSquareTextureStyle } from './chess/boardThemes';
import { getPieceSet, type PieceType } from './chess/pieceSets';
import { playSound } from './chess/sounds';
import { CLUBHOUSE_TYPOGRAPHY } from './chess/appTheme';

const FALLBACK_TIME_CONTROLS: TimeControl[] = [
  { id: '1+0', label: '1 | 0', category: 'bullet', baseSeconds: 60, incrementSeconds: 0 },
  { id: '1+1', label: '1 | 1', category: 'bullet', baseSeconds: 60, incrementSeconds: 1 },
  { id: '2+1', label: '2 | 1', category: 'bullet', baseSeconds: 120, incrementSeconds: 1 },
  { id: '3+0', label: '3 | 0', category: 'blitz', baseSeconds: 180, incrementSeconds: 0 },
  { id: '3+2', label: '3 | 2', category: 'blitz', baseSeconds: 180, incrementSeconds: 2 },
  { id: '5+0', label: '5 | 0', category: 'blitz', baseSeconds: 300, incrementSeconds: 0 },
  { id: '5+3', label: '5 | 3', category: 'blitz', baseSeconds: 300, incrementSeconds: 3 },
  { id: '10+0', label: '10 | 0', category: 'rapid', baseSeconds: 600, incrementSeconds: 0 },
  { id: '10+1', label: '10 | 1', category: 'rapid', baseSeconds: 600, incrementSeconds: 1 },
  { id: '15+0', label: '15 | 0', category: 'rapid', baseSeconds: 900, incrementSeconds: 0 },
  { id: '15+10', label: '15 | 10', category: 'rapid', baseSeconds: 900, incrementSeconds: 10 },
  { id: '1+5', label: '1 | 5', category: 'extended', baseSeconds: 60, incrementSeconds: 5 },
  { id: '30+0', label: '30 | 0', category: 'extended', baseSeconds: 1800, incrementSeconds: 0 },
];

const CATEGORY_META = [
  { id: 'bullet', label: 'Bullet', icon: <BoltOutlinedIcon sx={{ fontSize: 16 }} /> },
  { id: 'blitz', label: 'Blitz', icon: <FlashOnOutlinedIcon sx={{ fontSize: 16 }} /> },
  { id: 'rapid', label: 'Rapid', icon: <TimerOutlinedIcon sx={{ fontSize: 16 }} /> },
  { id: 'extended', label: 'Extended', icon: <HourglassTopOutlinedIcon sx={{ fontSize: 16 }} /> },
] as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return (parts[0] ?? '?').slice(0, 2).toUpperCase();
  return `${(parts[0]?.[0] ?? '')}${(parts[1]?.[0] ?? '')}`.toUpperCase();
}

function PlayLiveContent(): React.JSX.Element {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const searchParams = useSearchParams();
  const socket = useGameSocket({ playLifecycleSounds: true });
  const { prefs } = useBoardPreferences();
  const activeBoardTheme = getBoardTheme(prefs.boardThemeId);
  const activePieceSet = getPieceSet(prefs.pieceSetId);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [selectedTcId, setSelectedTcId] = useState<string>('10+0');
  const [useCustomTc, setUseCustomTc] = useState(false);
  const [customMinutes, setCustomMinutes] = useState<number>(10);
  const [customIncrement, setCustomIncrement] = useState<number>(5);
  const [colorPref, setColorPref] = useState<ColorPreference>('random');
  const [rated, setRated] = useState(true);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [lobbyTab, setLobbyTab] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');

  const [flipped, setFlipped] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [liveClocks, setLiveClocks] = useState<{ whiteMs: number; blackMs: number }>({
    whiteMs: 0,
    blackMs: 0,
  });

  const deepLinkJoinedRef = useRef<string | null>(null);
  const lowTimePlayedRef = useRef<boolean>(false);
  const lastGameIdRef = useRef<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const movesScrollRef = useRef<HTMLDivElement | null>(null);

  const timeControlsList = useMemo(
    () =>
      (socket.timeControls.length > 0 ? socket.timeControls : FALLBACK_TIME_CONTROLS).filter(
        (tc) => !tc.untimed
      ),
    [socket.timeControls]
  );

  const selectedTimeControlPayload: TimeControlInput = useMemo(() => {
    if (useCustomTc) {
      return {
        baseSeconds: Math.max(0, Math.min(10800, Math.round(customMinutes * 60))),
        incrementSeconds: Math.max(0, Math.min(180, Math.round(customIncrement))),
      };
    }
    return selectedTcId;
  }, [useCustomTc, customMinutes, customIncrement, selectedTcId]);

  const activeGame = socket.activeGame;
  const yourColor = socket.yourColor;

  const { joinRoomByCode, connected: wsConnected, player: wsPlayer } = socket;

  // Deep-link ?room=XXXXXX auto-join
  useEffect(() => {
    const code = searchParams.get('room')?.trim().toUpperCase();
    if (!code) return;
    setRoomCodeInput(code);
    if (wsConnected && wsPlayer && deepLinkJoinedRef.current !== code && !activeGame) {
      deepLinkJoinedRef.current = code;
      joinRoomByCode(code);
    }
  }, [searchParams, wsConnected, wsPlayer, joinRoomByCode, activeGame]);

  // Reset board flip & low-time warning whenever a new game starts
  useEffect(() => {
    if (activeGame?.gameId && activeGame.gameId !== lastGameIdRef.current) {
      lastGameIdRef.current = activeGame.gameId;
      setFlipped(yourColor === 'b');
      setConfirmResign(false);
      lowTimePlayedRef.current = false;
    } else if (!activeGame) {
      lastGameIdRef.current = null;
      lowTimePlayedRef.current = false;
    }
  }, [activeGame?.gameId, activeGame, yourColor]);

  // 100ms client clock interpolation synced to server time offset
  useEffect(() => {
    if (!activeGame) return;
    const tick = (): void => {
      const next = computeLiveClocks(activeGame, socket.serverTimeOffsetMs);
      setLiveClocks(next);

      if (
        !activeGame.clock.untimed &&
        activeGame.status === 'active' &&
        activeGame.clock.running &&
        (yourColor === 'w' || yourColor === 'b') &&
        !lowTimePlayedRef.current
      ) {
        const myMs = yourColor === 'w' ? next.whiteMs : next.blackMs;
        if (myMs > 0 && myMs <= 20000) {
          lowTimePlayedRef.current = true;
          playSound('lowTime');
        }
      }
    };
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [activeGame, socket.serverTimeOffsetMs, yourColor]);

  // Auto-scroll moves & chat
  useEffect(() => {
    if (movesScrollRef.current) {
      movesScrollRef.current.scrollTop = movesScrollRef.current.scrollHeight;
    }
  }, [activeGame?.moveHistory.length]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [activeGame?.chat.length]);

  const copyText = (text: string, key: string): void => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text).then(() => {
        setCopiedKey(key);
        window.setTimeout(() => setCopiedKey(null), 1800);
      });
    }
  };

  const handleOpenProfile = (): void => {
    setNameDraft(socket.player?.displayName ?? '');
    setProfileDialogOpen(true);
  };

  const handleSaveProfile = (): void => {
    const trimmed = nameDraft.trim();
    if (trimmed) {
      socket.updateProfile(trimmed);
    }
    setProfileDialogOpen(false);
  };

  const handleBoardMove = (from: string, to: string, promotion?: PieceSymbol): void => {
    const promo =
      promotion === 'q' || promotion === 'r' || promotion === 'b' || promotion === 'n'
        ? promotion
        : undefined;
    socket.makeMove(from, to, promo);
  };

  const captured = useMemo(
    () => (activeGame ? computeCapturedMaterial(activeGame.fen) : null),
    [activeGame?.fen, activeGame]
  );

  const lastMoveRef = useMemo(() => {
    const last = activeGame?.moveHistory[activeGame.moveHistory.length - 1];
    return last ? { from: last.from, to: last.to } : null;
  }, [activeGame?.moveHistory]);

  const movePairs = useMemo(() => {
    const pairs: Array<{ moveNumber: number; white?: string; black?: string }> = [];
    if (!activeGame) return pairs;
    for (const m of activeGame.moveHistory) {
      let row = pairs.find((p) => p.moveNumber === m.moveNumber);
      if (!row) {
        row = { moveNumber: m.moveNumber };
        pairs.push(row);
      }
      if (m.color === 'w') row.white = m.san;
      else row.black = m.san;
    }
    return pairs;
  }, [activeGame]);

  const topColor: PlayerColor = flipped ? 'w' : 'b';
  const bottomColor: PlayerColor = flipped ? 'b' : 'w';

  const renderPlayerStrip = (
    color: PlayerColor,
    participant: GameParticipant | null
  ): React.JSX.Element => {
    const clockMs = color === 'w' ? liveClocks.whiteMs : liveClocks.blackMs;
    const isTurn = activeGame?.status === 'active' && activeGame.turn === color;
    const isLow = Boolean(
      activeGame && !activeGame.clock.untimed && clockMs <= 20000 && activeGame.status === 'active'
    );
    const takenPieces: PieceType[] =
      color === 'w' ? captured?.whiteCaptured ?? [] : captured?.blackCaptured ?? [];
    const lead =
      captured === null
        ? 0
        : color === 'w'
        ? captured.materialAdvantage
        : -captured.materialAdvantage;
    const ratingDelta = activeGame?.result?.ratingChanges
      ? color === 'w'
        ? activeGame.result.ratingChanges.white
        : activeGame.result.ratingChanges.black
      : null;

    return (
      <Paper
        elevation={0}
        sx={{
          px: 2,
          py: 1.25,
          borderRadius: '12px',
          bgcolor: 'var(--bg-card)',
          border: '1px solid',
          borderColor: isTurn ? 'var(--border-brass)' : 'var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
          transition: 'border-color 0.2s ease',
        }}
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
          <Avatar
            sx={{
              width: 36,
              height: 36,
              fontSize: '0.8rem',
              fontWeight: 700,
              bgcolor: participant?.accentColor ?? (color === 'w' ? '#EAE0CE' : '#2A332E'),
              color: color === 'w' && !participant?.accentColor ? '#1E1A14' : '#F6F1E6',
              border: '1px solid var(--border-brass)',
            }}
          >
            {participant ? getInitials(participant.displayName) : '?'}
          </Avatar>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
              <Typography sx={{ fontWeight: 700, fontSize: '0.92rem' }} noWrap>
                {participant?.displayName ?? 'Waiting for opponent…'}
              </Typography>
              {participant && (
                <Typography
                  variant="caption"
                  className="clock-tabular"
                  sx={{ color: 'text.secondary', fontWeight: 600 }}
                >
                  ({participant.rating})
                </Typography>
              )}
              {ratingDelta !== null && ratingDelta !== 0 && (
                <Chip
                  size="small"
                  label={ratingDelta > 0 ? `+${ratingDelta}` : String(ratingDelta)}
                  color={ratingDelta > 0 ? 'success' : 'error'}
                  sx={{ height: 18, fontSize: '0.65rem' }}
                />
              )}
              {isTurn && (
                <Box
                  sx={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    bgcolor: 'secondary.main',
                    boxShadow: '0 0 8px rgba(47, 143, 107, 0.8)',
                  }}
                />
              )}
            </Stack>
            {/* Captured pieces strip */}
            <Stack direction="row" spacing={0.15} sx={{ alignItems: 'center', minHeight: 18, mt: 0.25, flexWrap: 'wrap' }}>
              {takenPieces.map((pt, idx) => (
                <Box key={`${pt}-${idx}`} sx={{ width: 14, height: 14, opacity: 0.92 }}>
                  {activePieceSet.renderPiece(color === 'w' ? 'b' : 'w', pt)}
                </Box>
              ))}
              {lead > 0 && (
                <Typography
                  variant="caption"
                  className="clock-tabular"
                  sx={{ ml: 0.5, fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-accent)' }}
                >
                  +{lead}
                </Typography>
              )}
            </Stack>
          </Box>
        </Stack>

        {/* Clock Display */}
        <Box
          className="clock-tabular"
          sx={{
            px: 1.75,
            py: 0.7,
            minWidth: 94,
            textAlign: 'center',
            borderRadius: '10px',
            border: '1px solid',
            borderColor: isLow
              ? 'error.main'
              : isTurn
              ? 'primary.main'
              : 'var(--border-subtle)',
            bgcolor: isLow
              ? 'rgba(184, 66, 66, 0.22)'
              : isTurn
              ? isDark
                ? '#243029'
                : '#FCF9F2'
              : 'var(--bg-subtle)',
            color: isLow
              ? isDark
                ? '#FFC2C2'
                : '#8C2525'
              : isTurn
              ? 'text.primary'
              : 'text.secondary',
            fontWeight: 700,
            fontSize: '1.18rem',
            letterSpacing: '0.02em',
            animation: isLow && isTurn ? 'sf-check-pulse 1s ease-in-out infinite' : undefined,
          }}
        >
          {activeGame?.clock.untimed ? '∞' : formatClockMs(clockMs)}
        </Box>
      </Paper>
    );
  };

  const canAbort = Boolean(
    activeGame &&
      (yourColor === 'w' || yourColor === 'b') &&
      activeGame.status === 'active' &&
      activeGame.moveHistory.length < 2
  );

  const shareInviteUrl =
    activeGame?.roomCode && typeof window !== 'undefined'
      ? `${window.location.origin}/?room=${activeGame.roomCode}`
      : '';

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'var(--bg-color)' }}>
      <Sidebar mobileOpen={mobileOpen} onMobileToggle={() => setMobileOpen(!mobileOpen)} />

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          p: { xs: 2, sm: 3, lg: 4 },
          maxWidth: 1480,
          mx: 'auto',
        }}
      >
        {/* Mobile Header */}
        <Stack
          direction="row"
          sx={{
            display: { xs: 'flex', md: 'none' },
            alignItems: 'center',
            justifyContent: 'space-between',
            mb: 2,
          }}
        >
          <IconButton onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <MenuOutlinedIcon />
          </IconButton>
          <Typography
            sx={{
              fontFamily: CLUBHOUSE_TYPOGRAPHY.display,
              fontSize: '1.4rem',
              fontWeight: 700,
            }}
          >
            Grandmaster Club
          </Typography>
          <Chip
            size="small"
            label={socket.connected ? 'Live' : 'Sync'}
            color={socket.connected ? 'secondary' : 'warning'}
          />
        </Stack>

        {/* Server Protocol Error Alert */}
        {socket.lastError && (
          <Alert
            severity="warning"
            onClose={socket.clearError}
            sx={{ mb: 2, borderRadius: '12px' }}
          >
            {socket.lastError.message}
          </Alert>
        )}

        {/* Incoming Challenges Banner */}
        {socket.pendingChallenges.length > 0 && !activeGame && (
          <Stack spacing={1} sx={{ mb: 2.5 }}>
            {socket.pendingChallenges.map((ch) => {
              const isIncoming = ch.toPlayerId === socket.player?.playerId;
              return (
                <Paper
                  key={ch.challengeId}
                  className="glass-ultimate"
                  sx={{
                    p: 1.75,
                    border: '1px solid var(--border-brass)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 1.5,
                  }}
                >
                  <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                    <SportsEsportsOutlinedIcon color="primary" />
                    <Box>
                      <Typography sx={{ fontWeight: 700, fontSize: '0.92rem' }}>
                        {isIncoming
                          ? `${ch.fromDisplayName} (${ch.fromRating}) challenged you`
                          : `Challenge sent — ${ch.timeControl.label}`}
                      </Typography>
                      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        {ch.timeControl.label} &bull; {ch.rated ? 'Rated' : 'Casual'}
                      </Typography>
                    </Box>
                  </Stack>
                  <Stack direction="row" spacing={1}>
                    {isIncoming ? (
                      <>
                        <Button
                          size="small"
                          variant="contained"
                          onClick={() => socket.acceptChallenge(ch.challengeId)}
                        >
                          Accept
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={() => socket.declineChallenge(ch.challengeId)}
                        >
                          Decline
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => socket.cancelChallenge(ch.challengeId)}
                      >
                        Cancel
                      </Button>
                    )}
                  </Stack>
                </Paper>
              );
            })}
          </Stack>
        )}

        {/* =================================================================
         * VIEW A: ACTIVE GAME / WAITING ROOM / SPECTATOR
         * ================================================================= */}
        {activeGame ? (
          <Grid container spacing={3} sx={{ alignItems: 'flex-start' }}>
            <Grid size={{ xs: 12, lg: 7.5 }}>
              <Stack spacing={1.5}>
                {/* Waiting Room Share Bar */}
                {activeGame.status === 'waiting' && activeGame.roomCode && (
                  <Paper
                    className="glass-ultimate"
                    sx={{
                      p: 2,
                      border: '1px solid var(--border-brass)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 1.5,
                    }}
                  >
                    <Box>
                      <Typography sx={{ fontWeight: 700, fontSize: '0.95rem' }}>
                        Private Room Ready — Waiting for opponent
                      </Typography>
                      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        Share this code or invite URL with a friend to start immediately.
                      </Typography>
                    </Box>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Chip
                        className="clock-tabular"
                        label={activeGame.roomCode}
                        color="primary"
                        sx={{ fontWeight: 800, fontSize: '0.95rem', letterSpacing: '0.12em', px: 1 }}
                      />
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={
                          copiedKey === 'invite' ? (
                            <CheckOutlinedIcon fontSize="small" />
                          ) : (
                            <ContentCopyOutlinedIcon fontSize="small" />
                          )
                        }
                        onClick={() => copyText(shareInviteUrl, 'invite')}
                      >
                        {copiedKey === 'invite' ? 'Copied' : 'Copy Link'}
                      </Button>
                    </Stack>
                  </Paper>
                )}

                {renderPlayerStrip(topColor, topColor === 'w' ? activeGame.white : activeGame.black)}

                <AnimatedChessBoard
                  fen={activeGame.fen}
                  flipped={flipped}
                  lastMove={lastMoveRef}
                  playableColor={
                    activeGame.status === 'active' && (yourColor === 'w' || yourColor === 'b')
                      ? yourColor
                      : 'none'
                  }
                  interactive={activeGame.status === 'active' && yourColor !== 'spectator'}
                  onMove={handleBoardMove}
                  maxWidth={620}
                />

                {renderPlayerStrip(
                  bottomColor,
                  bottomColor === 'w' ? activeGame.white : activeGame.black
                )}
              </Stack>
            </Grid>

            {/* Right Game Control Panel */}
            <Grid size={{ xs: 12, lg: 4.5 }}>
              <Stack spacing={2}>
                <Paper className="glass-ultimate" sx={{ p: 2.25 }}>
                  <Stack
                    direction="row"
                    sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}
                  >
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Chip
                        size="small"
                        label={activeGame.timeControl.label}
                        color="primary"
                        variant="outlined"
                        className="clock-tabular"
                      />
                      <Chip
                        size="small"
                        label={activeGame.rated ? 'Rated' : 'Casual'}
                        variant="outlined"
                      />
                      {yourColor === 'spectator' && (
                        <Chip
                          size="small"
                          icon={<VisibilityOutlinedIcon sx={{ fontSize: 14 }} />}
                          label="Spectating"
                        />
                      )}
                    </Stack>
                    <Tooltip title="Flip Board">
                      <IconButton size="small" onClick={() => setFlipped((f) => !f)}>
                        <FlipCameraAndroidOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Stack>

                  {/* Game Result Banner */}
                  {activeGame.result && (
                    <Box
                      sx={{
                        p: 2,
                        mb: 2,
                        borderRadius: '12px',
                        border: '1px solid var(--border-brass)',
                        bgcolor: isDark
                          ? 'rgba(201, 154, 69, 0.14)'
                          : 'rgba(158, 113, 36, 0.11)',
                        textAlign: 'center',
                      }}
                    >
                      <Typography
                        sx={{
                          fontFamily: CLUBHOUSE_TYPOGRAPHY.display,
                          fontSize: '1.65rem',
                          fontWeight: 700,
                          lineHeight: 1.15,
                        }}
                      >
                        {activeGame.result.winner === 'draw'
                          ? 'Game Drawn'
                          : activeGame.result.winner === 'none'
                          ? 'Game Aborted'
                          : activeGame.result.winner === 'w'
                          ? 'White Wins'
                          : 'Black Wins'}
                      </Typography>
                      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
                        {activeGame.result.message}
                      </Typography>
                      <Stack direction="row" spacing={1} sx={{ justifyContent: 'center', mt: 1.5 }}>
                        {(yourColor === 'w' || yourColor === 'b') &&
                          activeGame.result.reason !== 'aborted' && (
                            <Button
                              size="small"
                              variant="contained"
                              startIcon={<ReplayOutlinedIcon fontSize="small" />}
                              onClick={() => socket.offerRematch(true)}
                            >
                              Rematch
                            </Button>
                          )}
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={() => socket.leaveGame()}
                        >
                          New Match
                        </Button>
                      </Stack>
                    </Box>
                  )}

                  {/* Draw Offer Banner */}
                  {activeGame.drawOffer &&
                    activeGame.status === 'active' &&
                    (yourColor === 'w' || yourColor === 'b') && (
                      <Alert
                        severity="info"
                        sx={{ mb: 1.5, borderRadius: '10px' }}
                        action={
                          activeGame.drawOffer.offeredBy !== yourColor ? (
                            <Stack direction="row" spacing={0.5}>
                              <Button
                                color="inherit"
                                size="small"
                                onClick={() => socket.respondDraw(true)}
                              >
                                Accept
                              </Button>
                              <Button
                                color="inherit"
                                size="small"
                                onClick={() => socket.respondDraw(false)}
                              >
                                Decline
                              </Button>
                            </Stack>
                          ) : undefined
                        }
                      >
                        {activeGame.drawOffer.offeredBy === yourColor
                          ? 'Draw offer sent…'
                          : 'Your opponent offers a draw.'}
                      </Alert>
                    )}

                  {/* Rematch Offer Banner */}
                  {activeGame.rematchOffer &&
                    activeGame.status !== 'active' &&
                    (yourColor === 'w' || yourColor === 'b') && (
                      <Alert
                        severity="success"
                        sx={{ mb: 1.5, borderRadius: '10px' }}
                        action={
                          activeGame.rematchOffer.offeredBy !== yourColor ? (
                            <Stack direction="row" spacing={0.5}>
                              <Button
                                color="inherit"
                                size="small"
                                onClick={() => socket.respondRematch(true)}
                              >
                                Play
                              </Button>
                              <Button
                                color="inherit"
                                size="small"
                                onClick={() => socket.respondRematch(false)}
                              >
                                No
                              </Button>
                            </Stack>
                          ) : undefined
                        }
                      >
                        {activeGame.rematchOffer.offeredBy === yourColor
                          ? 'Rematch offered…'
                          : 'Opponent requests a rematch!'}
                      </Alert>
                    )}

                  {/* Move History Table */}
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, letterSpacing: '0.08em', color: 'text.secondary' }}
                  >
                    MOVE LIST ({activeGame.moveHistory.length} PLIES)
                  </Typography>
                  <Box
                    ref={movesScrollRef}
                    sx={{
                      mt: 1,
                      mb: 2,
                      height: 200,
                      overflowY: 'auto',
                      borderRadius: '10px',
                      bgcolor: 'var(--bg-inset)',
                      border: '1px solid var(--border-subtle)',
                      p: 1,
                    }}
                  >
                    {movePairs.length === 0 ? (
                      <Typography
                        variant="caption"
                        sx={{ color: 'text.muted', display: 'block', p: 1, textAlign: 'center' }}
                      >
                        Moves will appear here in real time.
                      </Typography>
                    ) : (
                      movePairs.map((row) => (
                        <Stack
                          key={row.moveNumber}
                          direction="row"
                          className="clock-tabular"
                          sx={{
                            py: 0.4,
                            px: 1,
                            borderRadius: '6px',
                            '&:nth-of-type(even)': {
                              bgcolor: isDark
                                ? 'rgba(255,255,255,0.025)'
                                : 'rgba(30,26,20,0.03)',
                            },
                            fontSize: '0.84rem',
                          }}
                        >
                          <Typography
                            className="clock-tabular"
                            sx={{ width: 32, color: 'text.muted', fontSize: '0.8rem' }}
                          >
                            {row.moveNumber}.
                          </Typography>
                          <Typography
                            className="clock-tabular"
                            sx={{ width: 88, fontWeight: 600, fontSize: '0.84rem' }}
                          >
                            {row.white ?? ''}
                          </Typography>
                          <Typography
                            className="clock-tabular"
                            sx={{ width: 88, fontWeight: 600, fontSize: '0.84rem' }}
                          >
                            {row.black ?? ''}
                          </Typography>
                        </Stack>
                      ))
                    )}
                  </Box>

                  {/* Action Controls */}
                  {activeGame.status === 'active' && (yourColor === 'w' || yourColor === 'b') && (
                    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
                      {canAbort ? (
                        <Button
                          size="small"
                          variant="outlined"
                          color="warning"
                          startIcon={<CloseOutlinedIcon fontSize="small" />}
                          onClick={socket.abortGame}
                        >
                          Abort
                        </Button>
                      ) : confirmResign ? (
                        <>
                          <Button
                            size="small"
                            variant="contained"
                            color="error"
                            onClick={() => {
                              socket.resignGame();
                              setConfirmResign(false);
                            }}
                          >
                            Confirm Resign
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            onClick={() => setConfirmResign(false)}
                          >
                            Cancel
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="small"
                          variant="outlined"
                          color="error"
                          startIcon={<FlagOutlinedIcon fontSize="small" />}
                          onClick={() => setConfirmResign(true)}
                        >
                          Resign
                        </Button>
                      )}
                      {!activeGame.drawOffer && (
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<HandshakeOutlinedIcon fontSize="small" />}
                          onClick={socket.offerDraw}
                        >
                          Offer Draw
                        </Button>
                      )}
                    </Stack>
                  )}

                  {(activeGame.status === 'waiting' || yourColor === 'spectator') && (
                    <Button
                      fullWidth
                      size="small"
                      variant="outlined"
                      onClick={() => socket.leaveGame()}
                    >
                      Leave to Lobby
                    </Button>
                  )}
                </Paper>

                {/* Live Chat Panel */}
                <Paper className="glass-ultimate" sx={{ p: 2 }}>
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, letterSpacing: '0.08em', color: 'text.secondary' }}
                  >
                    TABLE CHAT ({activeGame.spectators.length} WATCHING)
                  </Typography>
                  <Box
                    ref={chatScrollRef}
                    sx={{
                      mt: 1,
                      mb: 1.25,
                      height: 150,
                      overflowY: 'auto',
                      borderRadius: '10px',
                      bgcolor: 'var(--bg-inset)',
                      border: '1px solid var(--border-subtle)',
                      p: 1.25,
                    }}
                  >
                    {activeGame.chat.length === 0 ? (
                      <Typography variant="caption" sx={{ color: 'text.muted' }}>
                        Say good game or share notes with your opponent.
                      </Typography>
                    ) : (
                      activeGame.chat.map((msg) => (
                        <Box key={msg.id} sx={{ mb: 0.75 }}>
                          <Typography
                            variant="caption"
                            sx={{
                              fontWeight: 700,
                              color:
                                msg.senderRole === 'system'
                                  ? 'var(--text-accent)'
                                  : msg.senderRole === 'white'
                                  ? 'text.primary'
                                  : 'secondary.main',
                              mr: 0.75,
                            }}
                          >
                            {msg.senderName}:
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            {msg.text}
                          </Typography>
                        </Box>
                      ))
                    )}
                  </Box>
                  <Stack direction="row" spacing={1}>
                    <TextField
                      size="small"
                      fullWidth
                      placeholder="Write a message…"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && chatInput.trim()) {
                          socket.sendChat(chatInput);
                          setChatInput('');
                        }
                      }}
                    />
                    <IconButton
                      color="primary"
                      onClick={() => {
                        if (chatInput.trim()) {
                          socket.sendChat(chatInput);
                          setChatInput('');
                        }
                      }}
                      sx={{
                        border: '1px solid var(--border-brass)',
                        borderRadius: '10px',
                      }}
                    >
                      <SendOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                </Paper>
              </Stack>
            </Grid>
          </Grid>
        ) : (
          /* =================================================================
           * VIEW B: LIVE MULTIPLAYER LOBBY
           * ================================================================= */
          <Stack spacing={3}>
            {/* Editorial Hero Strip */}
            <Paper
              className="glass-ultimate"
              sx={{
                p: { xs: 2.5, sm: 3.5 },
                background: isDark
                  ? 'linear-gradient(135deg, #161D19 0%, #1C2620 58%, #262015 100%)'
                  : 'linear-gradient(135deg, #FCF9F2 0%, #F1E9DC 60%, #E7DCC8 100%)',
                border: '1px solid var(--border-brass)',
              }}
            >
              <Stack
                direction={{ xs: 'column', md: 'row' }}
                spacing={2.5}
                sx={{ alignItems: { md: 'center' }, justifyContent: 'space-between' }}
              >
                <Box>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
                    <Chip
                      size="small"
                      label={socket.connected ? 'WebSocket Connected' : 'Connecting…'}
                      color={socket.connected ? 'secondary' : 'warning'}
                    />
                    <Chip
                      size="small"
                      variant="outlined"
                      icon={<GroupsOutlinedIcon sx={{ fontSize: 15 }} />}
                      label={`${socket.presence.onlineCount} online • ${socket.presence.activeGames.length} games`}
                      className="clock-tabular"
                    />
                  </Stack>
                  <Typography
                    sx={{
                      fontFamily: CLUBHOUSE_TYPOGRAPHY.display,
                      fontSize: { xs: '2rem', sm: '2.7rem' },
                      fontWeight: 700,
                      lineHeight: 1.05,
                    }}
                  >
                    Play Live Chess
                  </Typography>
                  <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.75, maxWidth: 540 }}>
                    Server-authoritative clocks, instant matchmaking, open seeks, and shareable
                    private rooms across Bullet, Blitz, Rapid, and custom controls.
                  </Typography>
                </Box>

                {/* Editable Player Badge */}
                <Paper
                  elevation={0}
                  sx={{
                    p: 2,
                    borderRadius: '14px',
                    bgcolor: 'var(--bg-card)',
                    border: '1px solid var(--border-default)',
                    minWidth: 230,
                  }}
                >
                  <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                    <Avatar
                      sx={{
                        width: 44,
                        height: 44,
                        bgcolor: 'primary.main',
                        color: 'primary.contrastText',
                        fontWeight: 800,
                      }}
                    >
                      {getInitials(socket.player?.displayName ?? 'PL')}
                    </Avatar>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 700, fontSize: '0.96rem' }} noWrap>
                        {socket.player?.displayName ?? 'Connecting…'}
                      </Typography>
                      <Typography
                        variant="caption"
                        className="clock-tabular"
                        sx={{ color: 'var(--text-accent)', fontWeight: 700 }}
                      >
                        Rating {socket.player?.rating ?? 1200}
                      </Typography>
                    </Box>
                    <Tooltip title="Edit Display Name">
                      <IconButton size="small" onClick={handleOpenProfile}>
                        <EditOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                </Paper>
              </Stack>
            </Paper>

            <Grid container spacing={3} sx={{ alignItems: 'flex-start' }}>
              {/* Left Column: Time Controls & Match Actions */}
              <Grid size={{ xs: 12, lg: 7 }}>
                <Paper className="glass-ultimate" sx={{ p: { xs: 2.25, sm: 3 } }}>
                  <Stack
                    direction="row"
                    sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}
                  >
                    <Typography
                      sx={{
                        fontFamily: CLUBHOUSE_TYPOGRAPHY.display,
                        fontSize: '1.55rem',
                        fontWeight: 700,
                      }}
                    >
                      Choose Time Control
                    </Typography>
                    <Button
                      size="small"
                      variant={useCustomTc ? 'contained' : 'outlined'}
                      startIcon={<TuneOutlinedIcon fontSize="small" />}
                      onClick={() => setUseCustomTc((v) => !v)}
                    >
                      Custom
                    </Button>
                  </Stack>

                  {useCustomTc ? (
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={2}
                      sx={{
                        p: 2,
                        mb: 2.5,
                        borderRadius: '12px',
                        bgcolor: 'var(--bg-subtle)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <TextField
                        label="Base Minutes"
                        type="number"
                        size="small"
                        fullWidth
                        value={customMinutes}
                        slotProps={{ htmlInput: { min: 1, max: 180 } }}
                        onChange={(e) => setCustomMinutes(Math.max(1, Number(e.target.value) || 1))}
                      />
                      <TextField
                        label="Increment (sec)"
                        type="number"
                        size="small"
                        fullWidth
                        value={customIncrement}
                        slotProps={{ htmlInput: { min: 0, max: 180 } }}
                        onChange={(e) =>
                          setCustomIncrement(Math.max(0, Number(e.target.value) || 0))
                        }
                      />
                    </Stack>
                  ) : (
                    <Stack spacing={2} sx={{ mb: 2.5 }}>
                      {CATEGORY_META.map((cat) => {
                        const group = timeControlsList.filter((tc) => tc.category === cat.id);
                        if (group.length === 0) return null;
                        return (
                          <Box key={cat.id}>
                            <Stack
                              direction="row"
                              spacing={0.75}
                              sx={{ alignItems: 'center', mb: 0.9, color: 'text.secondary' }}
                            >
                              {cat.icon}
                              <Typography
                                variant="caption"
                                sx={{ fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}
                              >
                                {cat.label}
                              </Typography>
                            </Stack>
                            <Grid container spacing={1}>
                              {group.map((tc) => {
                                const selected = selectedTcId === tc.id;
                                return (
                                  <Grid key={tc.id} size={{ xs: 6, sm: 3 }}>
                                    <Button
                                      fullWidth
                                      variant={selected ? 'contained' : 'outlined'}
                                      onClick={() => setSelectedTcId(tc.id)}
                                      className="clock-tabular"
                                      sx={{
                                        py: 1.15,
                                        fontSize: '0.96rem',
                                        fontWeight: 700,
                                        borderColor: selected
                                          ? 'primary.main'
                                          : 'var(--border-default)',
                                        color: selected ? 'primary.contrastText' : 'text.primary',
                                      }}
                                    >
                                      {tc.label}
                                    </Button>
                                  </Grid>
                                );
                              })}
                            </Grid>
                          </Box>
                        );
                      })}
                    </Stack>
                  )}

                  <Divider sx={{ my: 2 }} />

                  {/* Color Preference & Rated Switch */}
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={2}
                    sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between', mb: 2.5 }}
                  >
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary', mr: 0.5 }}>
                        SIDE:
                      </Typography>
                      {(['w', 'random', 'b'] as ColorPreference[]).map((c) => (
                        <Button
                          key={c}
                          size="small"
                          variant={colorPref === c ? 'contained' : 'outlined'}
                          onClick={() => setColorPref(c)}
                          sx={{ minWidth: 72 }}
                        >
                          {c === 'w' ? 'White' : c === 'b' ? 'Black' : 'Random'}
                        </Button>
                      ))}
                    </Stack>
                    <FormControlLabel
                      control={
                        <Switch
                          checked={rated}
                          onChange={(e) => setRated(e.target.checked)}
                          color="secondary"
                        />
                      }
                      label={
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          Rated Match
                        </Typography>
                      }
                    />
                  </Stack>

                  {/* Primary Action Buttons */}
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ mb: 2 }}>
                    {socket.activeSeek ? (
                      <Button
                        fullWidth
                        size="large"
                        variant="outlined"
                        color="warning"
                        startIcon={<SearchOutlinedIcon />}
                        onClick={socket.leaveQueue}
                        sx={{ py: 1.4, fontWeight: 700 }}
                      >
                        Searching {socket.activeSeek.timeControl.label}… Cancel
                      </Button>
                    ) : (
                      <Button
                        fullWidth
                        size="large"
                        variant="contained"
                        disabled={!socket.connected}
                        startIcon={<SportsEsportsOutlinedIcon />}
                        onClick={() =>
                          socket.joinQueue(selectedTimeControlPayload, colorPref, rated)
                        }
                        sx={{ py: 1.4, fontSize: '1rem', fontWeight: 700 }}
                      >
                        Find Match
                      </Button>
                    )}
                    <Button
                      fullWidth
                      size="large"
                      variant="outlined"
                      disabled={!socket.connected}
                      onClick={() =>
                        socket.createSeek(selectedTimeControlPayload, colorPref, rated)
                      }
                      sx={{ py: 1.4, fontWeight: 700 }}
                    >
                      Post Open Seek
                    </Button>
                  </Stack>

                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
                    <Button
                      variant="outlined"
                      disabled={!socket.connected}
                      startIcon={<MeetingRoomOutlinedIcon fontSize="small" />}
                      onClick={() =>
                        socket.createPrivateRoom(selectedTimeControlPayload, colorPref, false)
                      }
                      sx={{ flexShrink: 0 }}
                    >
                      Create Private Room
                    </Button>
                    <Stack direction="row" spacing={1} sx={{ flex: 1 }}>
                      <TextField
                        size="small"
                        fullWidth
                        placeholder="Room code (e.g. AB12CD)"
                        value={roomCodeInput}
                        onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                        slotProps={{ htmlInput: { maxLength: 8 } }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && roomCodeInput.trim()) {
                            socket.joinRoomByCode(roomCodeInput);
                          }
                        }}
                      />
                      <Button
                        variant="outlined"
                        disabled={!socket.connected || !roomCodeInput.trim()}
                        onClick={() => socket.joinRoomByCode(roomCodeInput)}
                      >
                        Join
                      </Button>
                    </Stack>
                  </Stack>
                </Paper>

                {/* Quick Appearance + Bots Strip */}
                <Grid container spacing={2} sx={{ mt: 0.5 }}>
                  <Grid size={{ xs: 12, sm: 7 }}>
                    <Paper
                      className="glass-ultimate"
                      sx={{
                        p: 2,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 2,
                      }}
                    >
                      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                        <Box
                          sx={{
                            width: 48,
                            height: 48,
                            borderRadius: '10px',
                            overflow: 'hidden',
                            border: `1px solid ${activeBoardTheme.borderHighlight}`,
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gridTemplateRows: '1fr 1fr',
                            flexShrink: 0,
                          }}
                        >
                          {[true, false, false, true].map((isL, i) => {
                            const tex = getSquareTextureStyle(activeBoardTheme, isL);
                            return (
                              <Box
                                key={i}
                                sx={{
                                  backgroundColor: tex.backgroundColor,
                                  backgroundImage: tex.backgroundImage,
                                  backgroundSize: tex.backgroundSize,
                                  p: '2px',
                                }}
                              >
                                {i === 0 ? activePieceSet.renderPiece('w', 'n') : null}
                                {i === 3 ? activePieceSet.renderPiece('b', 'k') : null}
                              </Box>
                            );
                          })}
                        </Box>
                        <Box>
                          <Typography sx={{ fontWeight: 700, fontSize: '0.9rem' }}>
                            {activeBoardTheme.name}
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            {activePieceSet.name} &bull; 24 boards / 22 sets
                          </Typography>
                        </Box>
                      </Stack>
                      <Button
                        component={Link}
                        href="/customize"
                        size="small"
                        variant="outlined"
                        startIcon={<PaletteOutlinedIcon fontSize="small" />}
                      >
                        Customize
                      </Button>
                    </Paper>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 5 }}>
                    <Paper
                      className="glass-ultimate"
                      sx={{
                        p: 2,
                        height: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1.5,
                      }}
                    >
                      <Box>
                        <Typography sx={{ fontWeight: 700, fontSize: '0.9rem' }}>
                          Play Bots
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          250 Elo to Max NNUE
                        </Typography>
                      </Box>
                      <Button
                        component={Link}
                        href="/bots"
                        size="small"
                        variant="contained"
                        color="secondary"
                        startIcon={<SmartToyOutlinedIcon fontSize="small" />}
                      >
                        Bots
                      </Button>
                    </Paper>
                  </Grid>
                </Grid>
              </Grid>

              {/* Right Column: Live Lobby Feeds */}
              <Grid size={{ xs: 12, lg: 5 }}>
                <Paper className="glass-ultimate" sx={{ p: 2, minHeight: 480 }}>
                  <Tabs
                    value={lobbyTab}
                    onChange={(_e, v: number) => setLobbyTab(v)}
                    variant="fullWidth"
                    sx={{ mb: 2, borderBottom: '1px solid var(--border-subtle)' }}
                  >
                    <Tab label={`Seeks (${socket.openSeeks.length})`} />
                    <Tab label={`Players (${socket.players.length})`} />
                    <Tab label={`Live (${socket.activeGames.length})`} />
                  </Tabs>

                  {/* Tab 0: Open Seeks */}
                  {lobbyTab === 0 && (
                    <Stack spacing={1}>
                      {socket.openSeeks.length === 0 ? (
                        <Typography
                          variant="body2"
                          sx={{ color: 'text.secondary', textAlign: 'center', py: 5 }}
                        >
                          No open seeks yet. Click &ldquo;Post Open Seek&rdquo; or &ldquo;Find Match&rdquo; to start one!
                        </Typography>
                      ) : (
                        socket.openSeeks.map((s) => {
                          const isMine = s.playerId === socket.player?.playerId;
                          return (
                            <Paper
                              key={s.seekId}
                              elevation={0}
                              sx={{
                                p: 1.5,
                                borderRadius: '10px',
                                bgcolor: 'var(--bg-subtle)',
                                border: '1px solid var(--border-subtle)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 1,
                              }}
                            >
                              <Box>
                                <Typography sx={{ fontWeight: 700, fontSize: '0.88rem' }}>
                                  {s.displayName}{' '}
                                  <Typography
                                    component="span"
                                    variant="caption"
                                    className="clock-tabular"
                                    sx={{ color: 'text.secondary' }}
                                  >
                                    ({s.rating})
                                  </Typography>
                                </Typography>
                                <Typography variant="caption" sx={{ color: 'var(--text-accent)' }}>
                                  {s.timeControl.label} &bull; {s.rated ? 'Rated' : 'Casual'}
                                </Typography>
                              </Box>
                              {isMine ? (
                                <Button
                                  size="small"
                                  variant="outlined"
                                  color="warning"
                                  onClick={() => socket.cancelSeek(s.seekId)}
                                >
                                  Cancel
                                </Button>
                              ) : (
                                <Button
                                  size="small"
                                  variant="contained"
                                  onClick={() => socket.acceptSeek(s.seekId)}
                                >
                                  Accept
                                </Button>
                              )}
                            </Paper>
                          );
                        })
                      )}
                    </Stack>
                  )}

                  {/* Tab 1: Online Players */}
                  {lobbyTab === 1 && (
                    <Stack spacing={1}>
                      {socket.players.length === 0 ? (
                        <Typography
                          variant="body2"
                          sx={{ color: 'text.secondary', textAlign: 'center', py: 5 }}
                        >
                          Waiting for players to join the clubhouse…
                        </Typography>
                      ) : (
                        socket.players.map((pl) => {
                          const isMe = pl.playerId === socket.player?.playerId;
                          return (
                            <Paper
                              key={pl.playerId}
                              elevation={0}
                              sx={{
                                p: 1.5,
                                borderRadius: '10px',
                                bgcolor: 'var(--bg-subtle)',
                                border: '1px solid var(--border-subtle)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 1,
                              }}
                            >
                              <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                                <Avatar
                                  sx={{
                                    width: 32,
                                    height: 32,
                                    fontSize: '0.72rem',
                                    bgcolor: isMe ? 'primary.main' : 'var(--bg-elevated)',
                                    color: isMe ? 'primary.contrastText' : 'text.primary',
                                  }}
                                >
                                  {getInitials(pl.displayName)}
                                </Avatar>
                                <Box>
                                  <Typography sx={{ fontWeight: 700, fontSize: '0.88rem' }}>
                                    {pl.displayName} {isMe ? '(You)' : ''}
                                  </Typography>
                                  <Typography
                                    variant="caption"
                                    className="clock-tabular"
                                    sx={{ color: 'text.secondary' }}
                                  >
                                    {pl.rating} &bull; {pl.status}
                                  </Typography>
                                </Box>
                              </Stack>
                              {!isMe && pl.status === 'idle' && (
                                <Button
                                  size="small"
                                  variant="outlined"
                                  onClick={() =>
                                    socket.createChallenge(
                                      pl.playerId,
                                      selectedTimeControlPayload,
                                      colorPref,
                                      rated
                                    )
                                  }
                                >
                                  Challenge
                                </Button>
                              )}
                            </Paper>
                          );
                        })
                      )}
                    </Stack>
                  )}

                  {/* Tab 2: Live Games */}
                  {lobbyTab === 2 && (
                    <Stack spacing={1}>
                      {socket.activeGames.length === 0 ? (
                        <Typography
                          variant="body2"
                          sx={{ color: 'text.secondary', textAlign: 'center', py: 5 }}
                        >
                          No live games in progress right now.
                        </Typography>
                      ) : (
                        socket.activeGames.map((g) => (
                          <Paper
                            key={g.gameId}
                            elevation={0}
                            sx={{
                              p: 1.5,
                              borderRadius: '10px',
                              bgcolor: 'var(--bg-subtle)',
                              border: '1px solid var(--border-subtle)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 1,
                            }}
                          >
                            <Box sx={{ minWidth: 0 }}>
                              <Typography sx={{ fontWeight: 700, fontSize: '0.86rem' }} noWrap>
                                {g.whiteName} vs {g.blackName ?? 'Waiting…'}
                              </Typography>
                              <Typography
                                variant="caption"
                                className="clock-tabular"
                                sx={{ color: 'text.secondary' }}
                              >
                                {g.timeControl.label} &bull; {g.moveCount} plies &bull;{' '}
                                {g.spectatorCount} watching
                              </Typography>
                            </Box>
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                              onClick={() => socket.joinGame(g.gameId, true)}
                            >
                              Watch
                            </Button>
                          </Paper>
                        ))
                      )}
                    </Stack>
                  )}
                </Paper>
              </Grid>
            </Grid>
          </Stack>
        )}

        {/* Edit Profile Dialog */}
        <Dialog open={profileDialogOpen} onClose={() => setProfileDialogOpen(false)} fullWidth maxWidth="xs">
          <DialogTitle sx={{ fontFamily: CLUBHOUSE_TYPOGRAPHY.display, fontSize: '1.5rem' }}>
            Player Profile
          </DialogTitle>
          <DialogContent>
            <TextField
              autoFocus
              fullWidth
              label="Display Name"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              slotProps={{ htmlInput: { maxLength: 28 } }}
              sx={{ mt: 1 }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveProfile();
              }}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setProfileDialogOpen(false)}>Cancel</Button>
            <Button variant="contained" onClick={handleSaveProfile}>
              Save
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </Box>
  );
}

export default function PlayLivePage(): React.JSX.Element {
  return (
    <SuspenseBoundary>
      <PlayLiveContent />
    </SuspenseBoundary>
  );
}
