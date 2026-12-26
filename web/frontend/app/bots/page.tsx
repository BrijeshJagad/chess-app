'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Grid,
  IconButton,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import MenuOutlinedIcon from '@mui/icons-material/MenuOutlined';
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined';
import FlipCameraAndroidOutlinedIcon from '@mui/icons-material/FlipCameraAndroidOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import ReplayOutlinedIcon from '@mui/icons-material/ReplayOutlined';
import ArrowBackOutlinedIcon from '@mui/icons-material/ArrowBackOutlined';
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { Chess, type PieceSymbol } from 'chess.js';
import type {
  BotProfile,
  BotTier,
  ColorPreference,
  GameParticipant,
  GameSnapshot,
  MoveRecord,
  PlayerColor,
  TimeControl,
} from '@types-shared/multiplayer';
import Sidebar, { DRAWER_WIDTH } from '../components/Sidebar';
import AnimatedChessBoard from '../components/AnimatedChessBoard';
import {
  computeCapturedMaterial,
  computeLiveClocks,
  formatClockMs,
  useGameSocket,
} from '../chess/useGameSocket';
import { useBoardPreferences } from '../chess/preferences';
import { getPieceSet, type PieceType } from '../chess/pieceSets';
import { apiUrl, ENGINE_MODE } from '../config';
import { CLIENT_BOT_CATALOG } from '../chess/clientBots';
import { browserStockfish } from '../chess/browserStockfish';
import { CLUBHOUSE_TYPOGRAPHY } from '../chess/appTheme';
import { playSound } from '../chess/sounds';

const BOT_TIME_CONTROLS = [
  { id: 'untimed', label: 'Untimed' },
  { id: '1+0', label: '1 | 0' },
  { id: '3+0', label: '3 | 0' },
  { id: '3+2', label: '3 | 2' },
  { id: '5+0', label: '5 | 0' },
  { id: '10+0', label: '10 | 0' },
  { id: '10+1', label: '10 | 1' },
  { id: '15+0', label: '15 | 0' },
  { id: '15+10', label: '15 | 10' },
  { id: '1+5', label: '1 | 5' },
] as const;

const TIER_FILTERS: ReadonlyArray<{ id: 'all' | BotTier; label: string }> = [
  { id: 'all', label: 'All Bots' },
  { id: 'beginner', label: 'Beginner' },
  { id: 'casual', label: 'Casual' },
  { id: 'club', label: 'Club' },
  { id: 'advanced', label: 'Advanced' },
  { id: 'master', label: 'Master' },
  { id: 'grandmaster', label: 'GM' },
  { id: 'engine', label: 'Engine' },
  { id: 'max', label: 'Max Uncapped' },
];

export default function BotsPage(): React.JSX.Element {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const socket = useGameSocket({ playLifecycleSounds: true });
  const { prefs } = useBoardPreferences();
  const activePieceSet = getPieceSet(prefs.pieceSetId);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [restBots, setRestBots] = useState<BotProfile[]>([]);
  const [loadingBots, setLoadingBots] = useState(true);
  const [botsError, setBotsError] = useState<string | null>(null);
  const [tierFilter, setTierFilter] = useState<'all' | BotTier>('all');
  const [selectedBotId, setSelectedBotId] = useState<string | null>(null);
  const [colorPref, setColorPref] = useState<ColorPreference>('w');
  const [timeControlId, setTimeControlId] = useState<string>('untimed');

  const [flipped, setFlipped] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [liveClocks, setLiveClocks] = useState<{ whiteMs: number; blackMs: number }>({
    whiteMs: 0,
    blackMs: 0,
  });

  const lastGameIdRef = useRef<string | null>(null);
  const lowTimePlayedRef = useRef(false);
  const movesScrollRef = useRef<HTMLDivElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  // Local client-side Browser Stockfish 19 WASM game fallback (works 100% offline / Cloudflare Pages)
  const [localGame, setLocalGame] = useState<GameSnapshot | null>(null);
  const [localYourColor, setLocalYourColor] = useState<PlayerColor | null>(null);
  const localChessRef = useRef<Chess | null>(null);
  const localBotRef = useRef<BotProfile | null>(null);
  const localRunIdRef = useRef(0);

  // Fetch full bot roster from REST API (graceful fallback to WS welcome bots / built-in CLIENT_BOT_CATALOG)
  useEffect(() => {
    let active = true;
    if (ENGINE_MODE === 'wasm') {
      setRestBots(CLIENT_BOT_CATALOG);
      setSelectedBotId(CLIENT_BOT_CATALOG[2]?.id ?? CLIENT_BOT_CATALOG[0]?.id ?? null);
      setLoadingBots(false);
      return;
    }
    setLoadingBots(true);
    fetch(apiUrl('/api/bots'))
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { bots?: BotProfile[] } | BotProfile[];
        const list = Array.isArray(data) ? data : data.bots ?? [];
        if (active) {
          const finalList = list.length > 0 ? list : CLIENT_BOT_CATALOG;
          setRestBots(finalList);
          setBotsError(null);
          if (!selectedBotId) {
            setSelectedBotId(finalList[2]?.id ?? finalList[0]?.id ?? null);
          }
        }
      })
      .catch(() => {
        if (active) {
          setRestBots(CLIENT_BOT_CATALOG);
          setBotsError(null);
          if (!selectedBotId) {
            setSelectedBotId(CLIENT_BOT_CATALOG[2]?.id ?? CLIENT_BOT_CATALOG[0]?.id ?? null);
          }
        }
      })
      .finally(() => {
        if (active) setLoadingBots(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const allBots = restBots.length > 0 ? restBots : socket.bots.length > 0 ? socket.bots : CLIENT_BOT_CATALOG;
  const filteredBots = useMemo(
    () => (tierFilter === 'all' ? allBots : allBots.filter((b) => b.tier === tierFilter)),
    [allBots, tierFilter]
  );

  const selectedBot = useMemo(
    () => allBots.find((b) => b.id === selectedBotId) ?? allBots[0] ?? null,
    [allBots, selectedBotId]
  );

  const isLocalMode = Boolean(localGame);
  const activeGame = localGame ?? (socket.activeGame?.mode === 'bot' ? socket.activeGame : null);
  const yourColor = localGame ? localYourColor : socket.yourColor;

  useEffect(() => {
    if (activeGame?.gameId && activeGame.gameId !== lastGameIdRef.current) {
      lastGameIdRef.current = activeGame.gameId;
      setFlipped(yourColor === 'b');
      lowTimePlayedRef.current = false;
    } else if (!activeGame) {
      lastGameIdRef.current = null;
      lowTimePlayedRef.current = false;
    }
  }, [activeGame?.gameId, activeGame, yourColor]);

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

  useEffect(() => {
    if (movesScrollRef.current) movesScrollRef.current.scrollTop = movesScrollRef.current.scrollHeight;
  }, [activeGame?.moveHistory.length]);

  useEffect(() => {
    if (chatScrollRef.current) chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
  }, [activeGame?.chat.length]);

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

  const buildLocalTimeControl = (tcId: string): TimeControl => {
    if (tcId === 'untimed') {
      return { id: 'untimed', label: 'Untimed', category: 'extended', baseSeconds: 0, incrementSeconds: 0, untimed: true };
    }
    const [bStr, iStr] = tcId.split('+');
    const baseMin = Math.max(1, Number(bStr || 5));
    const incSec = Math.max(0, Number(iStr || 0));
    return {
      id: tcId,
      label: `${baseMin} | ${incSec}`,
      category: baseMin <= 2 ? 'bullet' : baseMin <= 5 ? 'blitz' : 'rapid',
      baseSeconds: baseMin * 60,
      incrementSeconds: incSec,
      untimed: false,
    };
  };

  const triggerLocalBotMove = async (runId: number, currentSnap: GameSnapshot, bot: BotProfile, humanColor: PlayerColor): Promise<void> => {
    const ch = localChessRef.current;
    if (!ch || ch.isGameOver() || runId !== localRunIdRef.current) return;
    setLocalGame((prev) => (prev ? { ...prev, botThinking: true } : prev));
    try {
      const reply = await browserStockfish.playBotMove(ch.fen(), bot);
      if (runId !== localRunIdRef.current) return;
      const moved = ch.move({ from: reply.from, to: reply.to, promotion: reply.promotion });
      if (!moved) {
        setLocalGame((prev) => (prev ? { ...prev, botThinking: false } : prev));
        return;
      }
      const now = Date.now();
      const moverColor: PlayerColor = moved.color === 'w' ? 'w' : 'b';
      const rec: MoveRecord = {
        ply: ch.history().length,
        moveNumber: Math.ceil(ch.history().length / 2),
        color: moverColor,
        san: moved.san,
        uci: reply.uci,
        from: moved.from,
        to: moved.to,
        promotion: moved.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
        fen: ch.fen(),
        clockAfterMs: currentSnap.clock.untimed ? 0 : (moverColor === 'w' ? currentSnap.clock.whiteMs : currentSnap.clock.blackMs),
        spentMs: 0,
        timestamp: now,
        isCheck: ch.isCheck(),
        isCapture: Boolean(moved.captured),
      };
      const isOver = ch.isGameOver();
      const winner: PlayerColor | 'draw' | undefined = !isOver
        ? undefined
        : ch.isCheckmate()
          ? ch.turn() === 'b'
            ? 'w'
            : 'b'
          : 'draw';
      if (isOver) playSound('gameEnd', { endFlavor: winner === humanColor ? 'win' : winner === 'draw' ? 'draw' : 'loss' });
      setLocalGame((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          fen: ch.fen(),
          pgn: ch.pgn(),
          turn: ch.turn(),
          inCheck: ch.isCheck(),
          botThinking: false,
          status: isOver ? 'finished' : 'active',
          moveHistory: [...prev.moveHistory, rec],
          endedAt: isOver ? now : null,
          version: prev.version + 1,
          result: isOver
            ? {
                winner: winner ?? 'draw',
                reason: ch.isCheckmate()
                  ? 'checkmate'
                  : ch.isStalemate()
                    ? 'stalemate'
                    : ch.isThreefoldRepetition()
                      ? 'threefold_repetition'
                      : ch.isInsufficientMaterial()
                        ? 'insufficient_material'
                        : 'fifty_move_rule',
                message: ch.isCheckmate()
                  ? `Checkmate — ${winner === humanColor ? 'You win!' : `${bot.name} wins.`}`
                  : 'Game drawn by rule.',
                endedAt: now,
              }
            : null,
          chat: [
            ...prev.chat,
            ...(prev.moveHistory.length === 0
              ? [{ id: `b_${now}`, gameId: prev.gameId, senderId: bot.id, senderName: bot.name, senderRole: 'bot' as const, text: `Running in browser via ${reply.label}. Good luck!`, timestamp: now }]
              : []),
          ],
          clock: {
            ...prev.clock,
            activeColor: !isOver && !prev.clock.untimed ? ch.turn() : null,
            running: !isOver && !prev.clock.untimed,
            lastUpdatedAt: now,
          },
        };
      });
    } catch {
      if (runId === localRunIdRef.current) {
        setLocalGame((prev) => (prev ? { ...prev, botThinking: false } : prev));
      }
    }
  };

  const startLocalBotMatch = (bot: BotProfile): void => {
    const runId = ++localRunIdRef.current;
    const tc = buildLocalTimeControl(timeControlId);
    const untimed = tc.baseSeconds === 0;
    const baseMs = tc.baseSeconds * 1000;
    const ch = new Chess();
    localChessRef.current = ch;
    localBotRef.current = bot;
    const humanColor: PlayerColor = colorPref === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorPref;
    setLocalYourColor(humanColor);
    const now = Date.now();
    const gameId = `local_${now}`;
    const botColor: PlayerColor = humanColor === 'w' ? 'b' : 'w';
    const humanPart: GameParticipant = {
      id: socket.player?.playerId || 'local_player',
      displayName: socket.player?.displayName || 'Club Guest',
      handle: socket.player?.handle || 'guest',
      rating: socket.player?.rating || 1200,
      isBot: false,
      connected: true,
      color: humanColor,
    };
    const botPart: GameParticipant = {
      id: bot.id,
      displayName: bot.name,
      handle: bot.id,
      rating: bot.elo ?? 3650,
      isBot: true,
      botId: bot.id,
      botTitle: bot.title,
      botEloLabel: bot.eloLabel,
      accentColor: bot.accentColor,
      connected: true,
      color: botColor,
    };
    const snap: GameSnapshot = {
      gameId,
      roomCode: null,
      mode: 'bot',
      status: 'active',
      rated: false,
      timeControl: tc,
      fen: ch.fen(),
      initialFen: ch.fen(),
      pgn: '',
      turn: 'w',
      inCheck: false,
      white: humanColor === 'w' ? humanPart : botPart,
      black: humanColor === 'b' ? humanPart : botPart,
      clock: {
        whiteMs: baseMs,
        blackMs: baseMs,
        activeColor: null,
        running: false,
        lastUpdatedAt: now,
        baseMs,
        incrementMs: tc.incrementSeconds * 1000,
        untimed,
        firstMoveGraceEndsAt: null,
      },
      moveHistory: [],
      drawOffer: null,
      rematchOffer: null,
      spectators: [],
      result: null,
      chat: [
        {
          id: `sys_${now}`,
          gameId,
          senderId: 'system',
          senderName: 'Club',
          senderRole: 'system',
          text: `Browser Stockfish 19 WASM ready — playing ${bot.name} (${bot.eloLabel}).`,
          timestamp: now,
        },
      ],
      botThinking: false,
      createdAt: now,
      startedAt: now,
      endedAt: null,
      version: 1,
    };
    setLocalGame(snap);
    setFlipped(humanColor === 'b');
    playSound('gameStart');
    if (humanColor === 'b') {
      void triggerLocalBotMove(runId, snap, bot, humanColor);
    }
  };

  const leaveActiveGame = (): void => {
    if (isLocalMode) {
      localRunIdRef.current += 1;
      setLocalGame(null);
      setLocalYourColor(null);
      localChessRef.current = null;
      return;
    }
    socket.leaveGame();
  };

  const startBotMatch = (botId: string): void => {
    if (ENGINE_MODE === 'wasm' || !socket.connected || socket.bots.length === 0) {
      const bot = allBots.find((b) => b.id === botId);
      if (bot) startLocalBotMatch(bot);
      return;
    }
    socket.createBotGame(botId, timeControlId, colorPref);
  };

  const handleBoardMove = (from: string, to: string, promotion?: PieceSymbol): void => {
    const promo =
      promotion === 'q' || promotion === 'r' || promotion === 'b' || promotion === 'n'
        ? promotion
        : undefined;
    if (isLocalMode && localGame && localChessRef.current && localBotRef.current && localYourColor) {
      const ch = localChessRef.current;
      if (ch.turn() !== localYourColor || localGame.status !== 'active' || localGame.botThinking) return;
      try {
        const moved = ch.move({ from, to, promotion: promo });
        if (!moved) return;
        const now = Date.now();
        const elapsed = localGame.clock.running && !localGame.clock.untimed ? Math.max(0, now - localGame.clock.lastUpdatedAt) : 0;
        const nextWhite = localYourColor === 'w' && !localGame.clock.untimed
          ? Math.max(0, localGame.clock.whiteMs - elapsed + localGame.clock.incrementMs)
          : localGame.clock.whiteMs;
        const nextBlack = localYourColor === 'b' && !localGame.clock.untimed
          ? Math.max(0, localGame.clock.blackMs - elapsed + localGame.clock.incrementMs)
          : localGame.clock.blackMs;
        const rec: MoveRecord = {
          ply: ch.history().length,
          moveNumber: Math.ceil(ch.history().length / 2),
          color: localYourColor,
          san: moved.san,
          uci: `${moved.from}${moved.to}${moved.promotion ?? ''}`,
          from: moved.from,
          to: moved.to,
          promotion: moved.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
          fen: ch.fen(),
          clockAfterMs: localYourColor === 'w' ? nextWhite : nextBlack,
          spentMs: elapsed,
          timestamp: now,
          isCheck: ch.isCheck(),
          isCapture: Boolean(moved.captured),
        };
        const isOver = ch.isGameOver();
        const winner: PlayerColor | 'draw' | undefined = !isOver
          ? undefined
          : ch.isCheckmate()
            ? localYourColor
            : 'draw';
        const updatedSnap: GameSnapshot = {
          ...localGame,
          fen: ch.fen(),
          pgn: ch.pgn(),
          turn: ch.turn(),
          inCheck: ch.isCheck(),
          status: isOver ? 'finished' : 'active',
          moveHistory: [...localGame.moveHistory, rec],
          endedAt: isOver ? now : null,
          version: localGame.version + 1,
          clock: {
            ...localGame.clock,
            whiteMs: nextWhite,
            blackMs: nextBlack,
            activeColor: !isOver && !localGame.clock.untimed ? ch.turn() : null,
            lastUpdatedAt: now,
            running: !isOver && !localGame.clock.untimed,
          },
          result: isOver
            ? {
                winner: winner ?? 'draw',
                reason: ch.isCheckmate()
                  ? 'checkmate'
                  : ch.isStalemate()
                    ? 'stalemate'
                    : ch.isThreefoldRepetition()
                      ? 'threefold_repetition'
                      : ch.isInsufficientMaterial()
                        ? 'insufficient_material'
                        : 'fifty_move_rule',
                message: ch.isCheckmate() ? 'Checkmate — Victory!' : 'Game drawn by rule.',
                endedAt: now,
              }
            : null,
        };
        setLocalGame(updatedSnap);
        if (isOver) {
          playSound('gameEnd', { endFlavor: winner === localYourColor ? 'win' : 'draw' });
        } else {
          void triggerLocalBotMove(localRunIdRef.current, updatedSnap, localBotRef.current, localYourColor);
        }
      } catch {
        playSound('invalidMove');
      }
      return;
    }
    socket.makeMove(from, to, promo);
  };

  const topColor: PlayerColor = flipped ? 'w' : 'b';
  const bottomColor: PlayerColor = flipped ? 'b' : 'w';

  const renderPlayerStrip = (
    color: PlayerColor,
    participant: GameParticipant | null
  ): React.JSX.Element => {
    const clockMs = color === 'w' ? liveClocks.whiteMs : liveClocks.blackMs;
    const isTurn = activeGame?.status === 'active' && activeGame.turn === color;
    const isBotThinkingHere = Boolean(activeGame?.botThinking && participant?.isBot && isTurn);
    const takenPieces: PieceType[] =
      color === 'w' ? captured?.whiteCaptured ?? [] : captured?.blackCaptured ?? [];
    const lead =
      captured === null
        ? 0
        : color === 'w'
        ? captured.materialAdvantage
        : -captured.materialAdvantage;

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
        }}
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
          <Avatar
            sx={{
              width: 38,
              height: 38,
              fontSize: '0.82rem',
              fontWeight: 800,
              bgcolor: participant?.accentColor ?? (color === 'w' ? '#EAE0CE' : '#243029'),
              color: color === 'w' && !participant?.accentColor ? '#1E1A14' : '#F6F1E6',
              border: '1px solid var(--border-brass)',
            }}
          >
            {participant?.isBot ? 'AI' : participant?.displayName.slice(0, 2).toUpperCase() ?? '?'}
          </Avatar>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
              <Typography sx={{ fontWeight: 700, fontSize: '0.94rem' }} noWrap>
                {participant?.displayName ?? 'Player'}
              </Typography>
              {participant?.botTitle && (
                <Chip
                  size="small"
                  label={participant.botTitle}
                  color="primary"
                  sx={{ height: 18, fontSize: '0.62rem', fontWeight: 800 }}
                />
              )}
              <Typography
                variant="caption"
                className="clock-tabular"
                sx={{ color: 'var(--text-accent)', fontWeight: 700 }}
              >
                {participant?.botEloLabel ?? (participant ? String(participant.rating) : '')}
              </Typography>
              {isBotThinkingHere && (
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', ml: 0.5 }}>
                  <CircularProgress size={12} color="secondary" />
                  <Typography variant="caption" sx={{ color: 'secondary.main', fontWeight: 600 }}>
                    Thinking…
                  </Typography>
                </Stack>
              )}
            </Stack>
            <Stack direction="row" spacing={0.15} sx={{ alignItems: 'center', minHeight: 18, mt: 0.25, flexWrap: 'wrap' }}>
              {takenPieces.map((pt, idx) => (
                <Box key={`${pt}-${idx}`} sx={{ width: 14, height: 14 }}>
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

        <Box
          className="clock-tabular"
          sx={{
            px: 1.75,
            py: 0.7,
            minWidth: 92,
            textAlign: 'center',
            borderRadius: '10px',
            border: '1px solid',
            borderColor: isTurn ? 'primary.main' : 'var(--border-subtle)',
            bgcolor: isTurn ? (isDark ? '#243029' : '#FCF9F2') : 'var(--bg-subtle)',
            fontWeight: 700,
            fontSize: '1.12rem',
          }}
        >
          {activeGame?.clock.untimed ? '∞' : formatClockMs(clockMs)}
        </Box>
      </Paper>
    );
  };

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
            sx={{ fontFamily: CLUBHOUSE_TYPOGRAPHY.display, fontSize: '1.4rem', fontWeight: 700 }}
          >
            Play Bots
          </Typography>
          <Button component={Link} href="/customize" size="small" variant="outlined">
            Themes
          </Button>
        </Stack>

        {socket.lastError && (
          <Alert severity="warning" onClose={socket.clearError} sx={{ mb: 2, borderRadius: '12px' }}>
            {socket.lastError.message}
          </Alert>
        )}

        {activeGame ? (
          /* ACTIVE BOT MATCH VIEW */
          <Grid container spacing={3} sx={{ alignItems: 'flex-start' }}>
            <Grid size={{ xs: 12, lg: 7.5 }}>
              <Stack spacing={1.5}>
                {renderPlayerStrip(topColor, topColor === 'w' ? activeGame.white : activeGame.black)}

                <AnimatedChessBoard
                  fen={activeGame.fen}
                  flipped={flipped}
                  lastMove={lastMoveRef}
                  playableColor={
                    activeGame.status === 'active' &&
                    !activeGame.botThinking &&
                    (yourColor === 'w' || yourColor === 'b')
                      ? yourColor
                      : 'none'
                  }
                  interactive={activeGame.status === 'active' && !activeGame.botThinking}
                  onMove={handleBoardMove}
                  maxWidth={620}
                />

                {renderPlayerStrip(
                  bottomColor,
                  bottomColor === 'w' ? activeGame.white : activeGame.black
                )}
              </Stack>
            </Grid>

            <Grid size={{ xs: 12, lg: 4.5 }}>
              <Stack spacing={2}>
                <Paper className="glass-ultimate" sx={{ p: 2.25 }}>
                  <Stack
                    direction="row"
                    sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}
                  >
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Button
                        size="small"
                        startIcon={<ArrowBackOutlinedIcon fontSize="small" />}
                        onClick={leaveActiveGame}
                      >
                        All Bots
                      </Button>
                      <Chip size="small" label={activeGame.timeControl.label} variant="outlined" />
                    </Stack>
                    <Tooltip title="Flip Board">
                      <IconButton size="small" onClick={() => setFlipped((f) => !f)}>
                        <FlipCameraAndroidOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Stack>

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
                        }}
                      >
                        {activeGame.result.winner === 'draw'
                          ? 'Draw'
                          : activeGame.result.winner === yourColor
                          ? 'Victory!'
                          : 'Bot Wins'}
                      </Typography>
                      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
                        {activeGame.result.message}
                      </Typography>
                      <Stack direction="row" spacing={1} sx={{ justifyContent: 'center', mt: 1.5 }}>
                        <Button
                          size="small"
                          variant="contained"
                          startIcon={<ReplayOutlinedIcon fontSize="small" />}
                          onClick={() => {
                            if (isLocalMode && localBotRef.current) {
                              startLocalBotMatch(localBotRef.current);
                            } else {
                              socket.offerRematch(true);
                            }
                          }}
                        >
                          Rematch
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={leaveActiveGame}
                        >
                          New Bot
                        </Button>
                      </Stack>
                    </Box>
                  )}

                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, letterSpacing: '0.08em', color: 'text.secondary' }}
                  >
                    MOVES ({activeGame.moveHistory.length} PLIES)
                  </Typography>
                  <Box
                    ref={movesScrollRef}
                    sx={{
                      mt: 1,
                      mb: 2,
                      height: 220,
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
                        Make your opening move!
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
                          <Typography sx={{ width: 32, color: 'text.muted', fontSize: '0.8rem' }}>
                            {row.moveNumber}.
                          </Typography>
                          <Typography sx={{ width: 88, fontWeight: 600, fontSize: '0.84rem' }}>
                            {row.white ?? ''}
                          </Typography>
                          <Typography sx={{ width: 88, fontWeight: 600, fontSize: '0.84rem' }}>
                            {row.black ?? ''}
                          </Typography>
                        </Stack>
                      ))
                    )}
                  </Box>

                  {activeGame.status === 'active' && (
                    <Stack direction="row" spacing={1}>
                      {activeGame.moveHistory.length < 2 ? (
                        <Button
                          size="small"
                          variant="outlined"
                          color="warning"
                          startIcon={<CloseOutlinedIcon fontSize="small" />}
                          onClick={() => {
                            if (isLocalMode) {
                              localRunIdRef.current += 1;
                              setLocalGame((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      status: 'aborted',
                                      botThinking: false,
                                      result: {
                                        winner: 'draw',
                                        reason: 'aborted',
                                        message: 'Game aborted.',
                                        endedAt: Date.now(),
                                      },
                                    }
                                  : prev
                              );
                            } else {
                              socket.abortGame();
                            }
                          }}
                        >
                          Abort
                        </Button>
                      ) : (
                        <Button
                          size="small"
                          variant="outlined"
                          color="error"
                          startIcon={<FlagOutlinedIcon fontSize="small" />}
                          onClick={() => {
                            if (isLocalMode && localYourColor) {
                              localRunIdRef.current += 1;
                              const botWinner: PlayerColor = localYourColor === 'w' ? 'b' : 'w';
                              playSound('gameEnd', { endFlavor: 'loss' });
                              setLocalGame((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      status: 'finished',
                                      botThinking: false,
                                      result: {
                                        winner: botWinner,
                                        reason: 'resignation',
                                        message: 'You resigned.',
                                        endedAt: Date.now(),
                                      },
                                    }
                                  : prev
                              );
                            } else {
                              socket.resignGame();
                            }
                          }}
                        >
                          Resign
                        </Button>
                      )}
                      <Button
                        component={Link}
                        href="/customize"
                        size="small"
                        variant="outlined"
                        startIcon={<PaletteOutlinedIcon fontSize="small" />}
                      >
                        Board Style
                      </Button>
                    </Stack>
                  )}
                </Paper>

                <Paper className="glass-ultimate" sx={{ p: 2 }}>
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, letterSpacing: '0.08em', color: 'text.secondary' }}
                  >
                    MATCH LOG &amp; CHAT
                  </Typography>
                  <Box
                    ref={chatScrollRef}
                    sx={{
                      mt: 1,
                      mb: 1.25,
                      height: 140,
                      overflowY: 'auto',
                      borderRadius: '10px',
                      bgcolor: 'var(--bg-inset)',
                      border: '1px solid var(--border-subtle)',
                      p: 1.25,
                    }}
                  >
                    {activeGame.chat.map((msg) => (
                      <Box key={msg.id} sx={{ mb: 0.65 }}>
                        <Typography
                          variant="caption"
                          sx={{
                            fontWeight: 700,
                            color: msg.senderRole === 'bot' ? 'primary.main' : 'text.primary',
                            mr: 0.75,
                          }}
                        >
                          {msg.senderName}:
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          {msg.text}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                  <Stack direction="row" spacing={1}>
                    <TextField
                      size="small"
                      fullWidth
                      placeholder="Send a message…"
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
                      sx={{ border: '1px solid var(--border-brass)', borderRadius: '10px' }}
                    >
                      <SendOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                </Paper>
              </Stack>
            </Grid>
          </Grid>
        ) : (
          /* BOT ROSTER GALLERY */
          <Stack spacing={3}>
            <Paper
              className="glass-ultimate"
              sx={{
                p: { xs: 2.5, sm: 3.5 },
                background: isDark
                  ? 'linear-gradient(135deg, #161D19 0%, #1C2620 55%, #262015 100%)'
                  : 'linear-gradient(135deg, #FCF9F2 0%, #F1E9DC 60%, #E7DCC8 100%)',
                border: '1px solid var(--border-brass)',
              }}
            >
              <Stack
                direction={{ xs: 'column', md: 'row' }}
                spacing={2}
                sx={{ alignItems: { md: 'center' }, justifyContent: 'space-between' }}
              >
                <Box>
                  <Typography
                    sx={{
                      fontFamily: CLUBHOUSE_TYPOGRAPHY.display,
                      fontSize: { xs: '2rem', sm: '2.65rem' },
                      fontWeight: 700,
                      lineHeight: 1.05,
                    }}
                  >
                    Challenge Stockfish Bots
                  </Typography>
                  <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.75, maxWidth: 620 }}>
                    Sixteen calibrated personalities spanning 250 Elo beginner blunderbots up to
                    Stockfish full-strength NNUE. Low-rated tiers use genuine depth caps and
                    controlled blunder sampling; Stockfish&apos;s built-in UCI_Elo governs 1320–3190.
                  </Typography>
                </Box>
                <Button
                  component={Link}
                  href="/customize"
                  variant="outlined"
                  startIcon={<PaletteOutlinedIcon fontSize="small" />}
                  sx={{ flexShrink: 0 }}
                >
                  Customize Board
                </Button>
              </Stack>
            </Paper>

            {/* Setup Controls Bar */}
            <Paper className="glass-ultimate" sx={{ p: 2.25 }}>
              <Stack
                direction={{ xs: 'column', lg: 'row' }}
                spacing={2}
                sx={{ alignItems: { lg: 'center' }, justifyContent: 'space-between' }}
              >
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                  <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary', mr: 0.5 }}>
                    SIDE:
                  </Typography>
                  {(['w', 'random', 'b'] as ColorPreference[]).map((c) => (
                    <Button
                      key={c}
                      size="small"
                      variant={colorPref === c ? 'contained' : 'outlined'}
                      onClick={() => setColorPref(c)}
                    >
                      {c === 'w' ? 'White' : c === 'b' ? 'Black' : 'Random'}
                    </Button>
                  ))}
                  <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
                  <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary', mr: 0.5 }}>
                    CLOCK:
                  </Typography>
                  <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                    {BOT_TIME_CONTROLS.map((tc) => (
                      <Chip
                        key={tc.id}
                        label={tc.label}
                        clickable
                        onClick={() => setTimeControlId(tc.id)}
                        color={timeControlId === tc.id ? 'primary' : 'default'}
                        variant={timeControlId === tc.id ? 'filled' : 'outlined'}
                        className="clock-tabular"
                        sx={{ fontWeight: 700 }}
                      />
                    ))}
                  </Stack>
                </Stack>

                {selectedBot && (
                  <Button
                    size="large"
                    variant="contained"
                    disabled={!socket.connected}
                    startIcon={<SmartToyOutlinedIcon />}
                    onClick={() => startBotMatch(selectedBot.id)}
                    sx={{ flexShrink: 0, px: 3, fontWeight: 700 }}
                  >
                    Play {selectedBot.name} ({selectedBot.eloLabel})
                  </Button>
                )}
              </Stack>
            </Paper>

            {/* Tier Filter Chips */}
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
              {TIER_FILTERS.map((tf) => (
                <Chip
                  key={tf.id}
                  label={tf.label}
                  clickable
                  onClick={() => setTierFilter(tf.id)}
                  color={tierFilter === tf.id ? 'secondary' : 'default'}
                  variant={tierFilter === tf.id ? 'filled' : 'outlined'}
                  sx={{ fontWeight: 600 }}
                />
              ))}
            </Stack>

            {botsError && allBots.length === 0 && (
              <Alert severity="error" sx={{ borderRadius: '12px' }}>
                Could not load bot roster from /api/bots: {botsError}
              </Alert>
            )}

            {loadingBots && allBots.length === 0 ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
                <CircularProgress />
              </Box>
            ) : (
              <Grid container spacing={2}>
                {filteredBots.map((bot) => {
                  const isSelected = selectedBot?.id === bot.id;
                  const isMax = bot.isTheoreticalMax;
                  return (
                    <Grid key={bot.id} size={{ xs: 12, sm: 6, lg: 4, xl: 3 }}>
                      <Paper
                        onClick={() => setSelectedBotId(bot.id)}
                        className="glass-ultimate"
                        sx={{
                          p: 2.25,
                          height: '100%',
                          display: 'flex',
                          flexDirection: 'column',
                          cursor: 'pointer',
                          border: '1px solid',
                          borderColor: isSelected
                            ? 'primary.main'
                            : isMax
                            ? 'rgba(201, 154, 69, 0.55)'
                            : 'var(--border-subtle)',
                          background: isMax
                            ? isDark
                              ? 'linear-gradient(145deg, #171D19 0%, #261F13 100%)'
                              : 'linear-gradient(145deg, #FCF9F2 0%, #EFE2C6 100%)'
                            : 'var(--bg-card)',
                          boxShadow: isSelected ? '0 0 0 1px #C99A45, var(--shadow-md)' : undefined,
                          '&:hover': {
                            transform: 'translateY(-2px)',
                            borderColor: 'var(--border-brass)',
                          },
                        }}
                      >
                        <Stack
                          direction="row"
                          spacing={1.5}
                          sx={{ alignItems: 'center', mb: 1.5 }}
                        >
                          <Avatar
                            sx={{
                              width: 46,
                              height: 46,
                              bgcolor: bot.accentColor,
                              color: '#FFFFFF',
                              fontWeight: 800,
                              fontSize: '0.92rem',
                              border: `2px solid ${bot.secondaryColor}`,
                            }}
                          >
                            {bot.initials}
                          </Avatar>
                          <Box sx={{ minWidth: 0, flex: 1 }}>
                            <Stack direction="row" spacing={0.6} sx={{ alignItems: 'center' }}>
                              <Typography sx={{ fontWeight: 700, fontSize: '1rem' }} noWrap>
                                {bot.name}
                              </Typography>
                              {bot.title && (
                                <Chip
                                  size="small"
                                  label={bot.title}
                                  color={isMax ? 'primary' : 'default'}
                                  sx={{ height: 18, fontSize: '0.6rem', fontWeight: 800 }}
                                />
                              )}
                            </Stack>
                            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', mt: 0.25 }}>
                              <Typography
                                className="clock-tabular"
                                sx={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-accent)' }}
                              >
                                {bot.eloLabel} {bot.elo !== null ? 'Elo' : ''}
                              </Typography>
                              <Chip
                                size="small"
                                label={bot.ratingBadge}
                                variant="outlined"
                                sx={{ height: 18, fontSize: '0.62rem' }}
                              />
                            </Stack>
                          </Box>
                        </Stack>

                        <Typography variant="caption" sx={{ fontWeight: 700, color: 'secondary.main', mb: 0.5 }}>
                          {bot.playstyle}
                        </Typography>
                        <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.82rem', mb: 1.25 }}>
                          {bot.bio}
                        </Typography>

                        {isMax && (
                          <Alert
                            severity="info"
                            icon={<WarningAmberOutlinedIcon fontSize="small" />}
                            sx={{ py: 0.25, px: 1.25, mb: 1.25, fontSize: '0.72rem', borderRadius: '8px' }}
                          >
                            Honest label: uncapped multi-threaded Stockfish NNUE (~3650+ CCRL class), not literal 5000 Elo.
                          </Alert>
                        )}

                        <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', gap: 0.5, mb: 1.75 }}>
                          {bot.openingTendencies.slice(0, 3).map((op) => (
                            <Chip
                              key={op}
                              label={op}
                              size="small"
                              sx={{ height: 20, fontSize: '0.65rem', bgcolor: 'var(--bg-subtle)' }}
                            />
                          ))}
                        </Stack>

                        <Box sx={{ mt: 'auto' }}>
                          <Button
                            fullWidth
                            variant={isSelected || isMax ? 'contained' : 'outlined'}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBotId(bot.id);
                              startBotMatch(bot.id);
                            }}
                          >
                            Play {bot.name}
                          </Button>
                        </Box>
                      </Paper>
                    </Grid>
                  );
                })}
              </Grid>
            )}
          </Stack>
        )}
      </Box>
    </Box>
  );
}
