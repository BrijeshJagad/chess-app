'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Typography,
  Stack,
  Paper,
  Button,
  IconButton,
  Chip,
  Divider,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import MemoryOutlinedIcon from '@mui/icons-material/MemoryOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import SportsEsportsOutlinedIcon from '@mui/icons-material/SportsEsportsOutlined';
import Link from 'next/link';
import Sidebar, { DRAWER_WIDTH } from '../components/Sidebar';
import { CLUBHOUSE_TYPOGRAPHY } from '../chess/appTheme';
import { apiUrl } from '../config';
import type { TelemetrySnapshot } from '../../../types/common';
import type { PresenceSnapshot } from '../../../types/multiplayer';

export default function InsightsPage(): React.JSX.Element {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [data, setData] = useState<TelemetrySnapshot | null>(null);
  const [lobby, setLobby] = useState<PresenceSnapshot | null>(null);

  const loadAll = useCallback(async () => {
    const telemetryReq = fetch(apiUrl('/api/insights/telemetry?limit=80'))
      .then((res) => res.json())
      .then((json: { success?: boolean; telemetry?: TelemetrySnapshot }) => {
        if (json.success && json.telemetry) {
          setData(json.telemetry);
        }
      })
      .catch(() => {
        // Ignore transient poll errors
      });

    const lobbyReq = fetch(apiUrl('/api/lobby/snapshot'))
      .then((res) => res.json())
      .then((json: { success?: boolean; presence?: PresenceSnapshot }) => {
        if (json.success && json.presence) {
          setLobby(json.presence);
        }
      })
      .catch(() => {
        // Ignore transient poll errors
      });

    await Promise.all([telemetryReq, lobbyReq]);
  }, []);

  useEffect(() => {
    void loadAll();
    const id = setInterval(() => void loadAll(), 5000);
    return () => clearInterval(id);
  }, [loadAll]);

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'var(--bg-color)' }}>
      <Sidebar
        mobileOpen={mobileOpen}
        onMobileToggle={() => setMobileOpen((v) => !v)}
        engineReady={data?.engine.ready}
        engineId={data?.engine.engineId}
      />

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: { xs: 2, md: 3.5 },
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
        }}
      >
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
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
                Clubhouse Telemetry • Auto-Refresh 5s
              </Typography>
              <Typography
                variant="h2"
                sx={{
                  fontFamily: CLUBHOUSE_TYPOGRAPHY.display,
                  fontSize: { xs: '1.75rem', md: '2.2rem' },
                  lineHeight: 1.08,
                }}
              >
                System Insights & Telemetry
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.35 }}>
                Live Node.js runtime metrics, multiplayer lobby pulse, Stockfish UCI health, and structured event logs.
              </Typography>
            </Box>
          </Stack>
          <Button
            variant="outlined"
            startIcon={<RefreshRoundedIcon />}
            onClick={() => void loadAll()}
            sx={{ borderColor: 'var(--border-brass)', color: 'text.primary' }}
          >
            Refresh
          </Button>
        </Stack>

        {/* Runtime Metric Cards */}
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(4, 1fr)' },
            gap: 2,
            mb: 3,
          }}
        >
          {[
            { label: 'RSS MEMORY', value: data ? `${data.memory.rssMb} MB` : '—' },
            { label: 'HEAP USED', value: data ? `${data.memory.heapUsedMb} MB` : '—' },
            { label: 'TOTAL ANALYSES', value: data ? data.engine.totalAnalyses.toLocaleString() : '—' },
            { label: 'UPTIME', value: data ? `${data.uptimeSeconds.toLocaleString()}s` : '—' },
          ].map((m) => (
            <Paper key={m.label} className="glass-ultimate" sx={{ p: 2.5 }}>
              <Typography
                variant="caption"
                sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.08em' }}
              >
                {m.label}
              </Typography>
              <Typography variant="h5" className="clock-tabular" sx={{ mt: 0.5, fontWeight: 700 }}>
                {m.value}
              </Typography>
            </Paper>
          ))}
        </Box>

        {/* Live Multiplayer Lobby Card */}
        <Paper className="glass-ultimate" sx={{ p: { xs: 2.25, sm: 2.75 }, mb: 3 }}>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1}
            sx={{
              alignItems: { xs: 'flex-start', sm: 'center' },
              justifyContent: 'space-between',
              mb: 2,
            }}
          >
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <GroupsOutlinedIcon sx={{ color: 'secondary.main' }} />
              <Typography variant="h6">Live Multiplayer Lobby</Typography>
              <Chip
                size="small"
                color="secondary"
                label={lobby ? 'Live WS Hub' : 'Connecting...'}
                sx={{ height: 22, fontSize: '0.68rem' }}
              />
            </Stack>
            <Button
              component={Link}
              href="/"
              size="small"
              variant="outlined"
              startIcon={<SportsEsportsOutlinedIcon fontSize="small" />}
            >
              Open Arena
            </Button>
          </Stack>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' },
              gap: 1.5,
              mb: 2,
            }}
          >
            {[
              {
                label: 'ONLINE PLAYERS',
                value: lobby ? lobby.onlineCount.toLocaleString() : '—',
                sub: lobby ? `${lobby.idleCount} idle • ${lobby.queuedCount} queued` : 'Awaiting snapshot',
              },
              {
                label: 'IN MATCH',
                value: lobby ? lobby.playingCount.toLocaleString() : '—',
                sub: lobby ? `${lobby.onlineCount > 0 ? Math.round((lobby.playingCount / lobby.onlineCount) * 100) : 0}% active` : '—',
              },
              {
                label: 'ACTIVE GAMES',
                value: lobby ? lobby.activeGames.length.toLocaleString() : '—',
                sub: 'Live boards & bot tables',
              },
              {
                label: 'OPEN SEEKS',
                value: lobby ? lobby.openSeeks.length.toLocaleString() : '—',
                sub: 'Matchmaking lobby queue',
              },
            ].map((stat) => (
              <Box
                key={stat.label}
                sx={{
                  p: 1.75,
                  borderRadius: '12px',
                  bgcolor: 'var(--bg-subtle)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Typography
                  variant="caption"
                  sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.06em', fontSize: '0.66rem' }}
                >
                  {stat.label}
                </Typography>
                <Typography variant="h5" className="clock-tabular" sx={{ mt: 0.35, fontWeight: 700 }}>
                  {stat.value}
                </Typography>
                <Typography variant="caption" className="clock-tabular" sx={{ color: 'text.secondary' }}>
                  {stat.sub}
                </Typography>
              </Box>
            ))}
          </Box>

          {lobby && (lobby.activeGames.length > 0 || lobby.openSeeks.length > 0) ? (
            <>
              <Divider sx={{ my: 1.75 }} />
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
                  gap: 2,
                }}
              >
                <Box>
                  <Typography
                    variant="caption"
                    sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.08em', display: 'block', mb: 1 }}
                  >
                    ACTIVE GAMES
                  </Typography>
                  {lobby.activeGames.length === 0 ? (
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                      No active games right now.
                    </Typography>
                  ) : (
                    <Stack spacing={0.75}>
                      {lobby.activeGames.slice(0, 6).map((g) => (
                        <Box
                          key={g.gameId}
                          sx={{
                            px: 1.5,
                            py: 1,
                            borderRadius: '10px',
                            bgcolor: 'var(--bg-subtle)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          <Stack
                            direction="row"
                            sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}
                          >
                            <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                              {g.whiteName} vs {g.blackName ?? 'Waiting...'}
                            </Typography>
                            <Stack direction="row" spacing={0.75} sx={{ flexShrink: 0 }}>
                              <Chip
                                size="small"
                                className="clock-tabular"
                                label={g.timeControl.label}
                                sx={{ height: 20, fontSize: '0.68rem' }}
                              />
                              <Chip
                                size="small"
                                variant="outlined"
                                className="clock-tabular"
                                label={`${g.moveCount} plies`}
                                sx={{ height: 20, fontSize: '0.68rem' }}
                              />
                            </Stack>
                          </Stack>
                        </Box>
                      ))}
                    </Stack>
                  )}
                </Box>

                <Box>
                  <Typography
                    variant="caption"
                    sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '0.08em', display: 'block', mb: 1 }}
                  >
                    OPEN SEEKS
                  </Typography>
                  {lobby.openSeeks.length === 0 ? (
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                      No open matchmaking seeks right now.
                    </Typography>
                  ) : (
                    <Stack spacing={0.75}>
                      {lobby.openSeeks.slice(0, 6).map((s) => (
                        <Box
                          key={s.seekId}
                          sx={{
                            px: 1.5,
                            py: 1,
                            borderRadius: '10px',
                            bgcolor: 'var(--bg-subtle)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          <Stack
                            direction="row"
                            sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}
                          >
                            <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                              {s.displayName}{' '}
                              <Box component="span" className="clock-tabular" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                                ({s.rating})
                              </Box>
                            </Typography>
                            <Chip
                              size="small"
                              color="primary"
                              variant="outlined"
                              className="clock-tabular"
                              label={s.timeControl.label}
                              sx={{ height: 20, fontSize: '0.68rem' }}
                            />
                          </Stack>
                        </Box>
                      ))}
                    </Stack>
                  )}
                </Box>
              </Box>
            </>
          ) : (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              No live games or open seeks at the moment — join the arena or challenge a bot to see real-time lobby traffic here.
            </Typography>
          )}
        </Paper>

        {/* Engine Metadata */}
        {data && (
          <Paper className="glass-ultimate" sx={{ p: 2.5, mb: 3 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
              <MemoryOutlinedIcon sx={{ color: 'primary.main' }} />
              <Typography variant="h6">Engine Details</Typography>
            </Stack>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
              <Chip label={`ID: ${data.engine.engineId}`} className="clock-tabular" />
              <Chip
                label={`NNUE: ${data.engine.nnueFile} (${data.engine.nnueLoaded ? 'OK' : 'MISSING'})`}
                color={data.engine.nnueLoaded ? 'secondary' : 'error'}
                className="clock-tabular"
              />
              <Chip label={`Threads: ${data.engine.threads}`} variant="outlined" className="clock-tabular" />
              <Chip label={`Hash: ${data.engine.hashMb} MB`} variant="outlined" className="clock-tabular" />
              <Chip
                label={`Last NPS: ${data.engine.lastNps.toLocaleString()}`}
                variant="outlined"
                className="clock-tabular"
              />
              <Chip
                label={`Queue: ${data.engine.queueDepth}`}
                variant="outlined"
                className="clock-tabular"
              />
              <Chip
                label={`Node: ${data.nodeVersion} (${data.platform})`}
                variant="outlined"
                className="clock-tabular"
              />
            </Stack>
          </Paper>
        )}

        {/* Logs Table */}
        <Paper className="glass-ultimate" sx={{ p: 2.5 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
            <ReceiptLongOutlinedIcon sx={{ color: 'primary.main' }} />
            <Typography variant="h6">Recent Structured Events</Typography>
          </Stack>
          <TableContainer
            sx={{
              maxHeight: 420,
              borderRadius: '12px',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ bgcolor: 'var(--bg-subtle)', fontWeight: 700 }}>Time</TableCell>
                  <TableCell sx={{ bgcolor: 'var(--bg-subtle)', fontWeight: 700 }}>Level</TableCell>
                  <TableCell sx={{ bgcolor: 'var(--bg-subtle)', fontWeight: 700 }}>Action</TableCell>
                  <TableCell sx={{ bgcolor: 'var(--bg-subtle)', fontWeight: 700 }}>Message</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(data?.logs ?? []).map((log, i) => (
                  <TableRow key={`${log.timestamp}-${i}`} hover>
                    <TableCell className="clock-tabular" sx={{ whiteSpace: 'nowrap', fontSize: '0.75rem' }}>
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={log.severity}
                        color={log.severity === 'ERROR' ? 'error' : log.severity === 'WARN' ? 'warning' : 'default'}
                        sx={{ height: 20, fontSize: '0.68rem' }}
                      />
                    </TableCell>
                    <TableCell className="clock-tabular" sx={{ fontSize: '0.76rem' }}>
                      {log.action}
                    </TableCell>
                    <TableCell sx={{ fontSize: '0.82rem' }}>{log.message}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      </Box>
    </Box>
  );
}
