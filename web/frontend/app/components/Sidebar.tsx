'use client';

import React, { useEffect, useState } from 'react';
import {
  Box,
  Typography,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Divider,
  Button,
  Stack,
  Drawer,
  useTheme,
  Chip,
  IconButton,
  Tooltip,
} from '@mui/material';
import SportsEsportsOutlinedIcon from '@mui/icons-material/SportsEsportsOutlined';
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined';
import BiotechOutlinedIcon from '@mui/icons-material/BiotechOutlined';
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined';
import SpeedOutlinedIcon from '@mui/icons-material/SpeedOutlined';
import InsightsOutlinedIcon from '@mui/icons-material/InsightsOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import VolumeUpOutlinedIcon from '@mui/icons-material/VolumeUpOutlined';
import VolumeOffOutlinedIcon from '@mui/icons-material/VolumeOffOutlined';
import MemoryOutlinedIcon from '@mui/icons-material/MemoryOutlined';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useColorMode } from '../ThemeRegistry';
import { useBoardPreferences } from '../chess/preferences';
import { playSound } from '../chess/sounds';
import { CLUBHOUSE_TYPOGRAPHY } from '../chess/appTheme';
import { apiUrl, ENGINE_MODE } from '../config';

export const DRAWER_WIDTH = 272;

export interface SidebarProps {
  mobileOpen: boolean;
  onMobileToggle: () => void;
  engineReady?: boolean;
  engineId?: string;
}

interface NavLinkItem {
  href: string;
  label: string;
  sublabel: string;
  icon: React.ReactNode;
}

function ClubCrest(): React.JSX.Element {
  return (
    <svg viewBox="0 0 40 40" width="24" height="24" aria-hidden="true">
      <path
        d="M 10 33 C 10 28 14 26 16 24 C 18 18 20 15 21 11 C 18 12 16 14 14 15 C 11 17 8 15 8 12 C 8 9 11 7 14 6 C 17 4 19 3 22 4 C 28 6 32 13 30 22 C 29 25 29 27 31 29 C 32 30 32 32 32 33 Z"
        fill="currentColor"
      />
      <rect x="9" y="33" width="24" height="3.5" rx="1.75" fill="currentColor" />
    </svg>
  );
}

export default function Sidebar({
  mobileOpen,
  onMobileToggle,
  engineReady,
  engineId,
}: SidebarProps): React.JSX.Element {
  const theme = useTheme();
  const colorMode = useColorMode();
  const pathname = usePathname();
  const { prefs, setPref } = useBoardPreferences();
  const isDark = theme.palette.mode === 'dark';
  const [polledEngine, setPolledEngine] = useState<{ ready: boolean; id: string } | null>(null);

  useEffect(() => {
    if (engineReady !== undefined) return;
    let cancelled = false;
    if (ENGINE_MODE === 'wasm') {
      const mt = Boolean((window as { crossOriginIsolated?: boolean }).crossOriginIsolated);
      setPolledEngine({ ready: true, id: mt ? 'Stockfish 19 WASM (MT)' : 'Stockfish 19 WASM (1T)' });
      return;
    }
    void fetch(apiUrl('/api/engine/status'))
      .then((res) => {
        if (!res.ok) throw new Error('offline');
        return res.json();
      })
      .then((data: { success?: boolean; engine?: { ready?: boolean; engineId?: string } }) => {
        if (!cancelled && data.success && data.engine) {
          setPolledEngine({
            ready: Boolean(data.engine.ready),
            id: data.engine.engineId || 'Stockfish',
          });
        } else if (!cancelled && typeof Worker !== 'undefined') {
          const mt = Boolean((window as { crossOriginIsolated?: boolean }).crossOriginIsolated);
          setPolledEngine({ ready: true, id: mt ? 'Stockfish 19 WASM (MT)' : 'Stockfish 19 WASM (1T)' });
        }
      })
      .catch(() => {
        if (!cancelled) {
          if (typeof Worker !== 'undefined') {
            const mt = Boolean((window as { crossOriginIsolated?: boolean }).crossOriginIsolated);
            setPolledEngine({ ready: true, id: mt ? 'Stockfish 19 WASM (MT)' : 'Stockfish 19 WASM (1T)' });
          } else {
            setPolledEngine({ ready: false, id: 'Offline' });
          }
        }
      });
    return () => {
      cancelled = true;
    };
  }, [engineReady]);

  const effectiveReady = engineReady ?? polledEngine?.ready;
  const effectiveEngineId = engineId || polledEngine?.id;

  const navLinks: NavLinkItem[] = [
    { href: '/', label: 'Play Live', sublabel: 'Lobby & clocks', icon: <SportsEsportsOutlinedIcon fontSize="small" /> },
    { href: '/bots', label: 'Play Bots', sublabel: '250 Elo – Max', icon: <SmartToyOutlinedIcon fontSize="small" /> },
    { href: '/analysis', label: 'Analysis Studio', sublabel: 'Multi-PV NNUE', icon: <BiotechOutlinedIcon fontSize="small" /> },
    { href: '/customize', label: 'Pieces & Boards', sublabel: '22 sets • 24 themes', icon: <PaletteOutlinedIcon fontSize="small" /> },
    { href: '/bench', label: 'Engine Lab', sublabel: 'Bench & perft', icon: <SpeedOutlinedIcon fontSize="small" /> },
    { href: '/insights', label: 'Insights', sublabel: 'Telemetry', icon: <InsightsOutlinedIcon fontSize="small" /> },
  ];

  const navItemStyles = (isActive: boolean) => ({
    borderRadius: '11px',
    py: 1,
    px: 1.5,
    mb: 0.6,
    border: '1px solid',
    borderColor: isActive
      ? isDark
        ? 'rgba(201, 154, 69, 0.36)'
        : 'rgba(158, 113, 36, 0.32)'
      : 'transparent',
    transition: 'all 0.16s cubic-bezier(0.22, 1, 0.36, 1)',
    bgcolor: isActive
      ? isDark
        ? 'rgba(201, 154, 69, 0.14)'
        : 'rgba(158, 113, 36, 0.10)'
      : 'transparent',
    color: isActive ? 'primary.light' : 'text.primary',
    '&:hover': {
      bgcolor: isActive
        ? isDark
          ? 'rgba(201, 154, 69, 0.20)'
          : 'rgba(158, 113, 36, 0.15)'
        : isDark
          ? 'rgba(242, 236, 225, 0.04)'
          : 'rgba(30, 26, 20, 0.04)',
    },
  });

  const handleToggleSound = (): void => {
    const nextEnabled = !prefs.soundEnabled;
    setPref('soundEnabled', nextEnabled);
    if (nextEnabled) {
      // Give brief audible confirmation once unmuted
      window.setTimeout(() => playSound('move', { volumeScale: 0.6 }), 20);
    }
  };

  const drawerContent = (
    <Box
      sx={{
        p: 2.25,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: 'var(--bg-sidebar)',
      }}
    >
      {/* Brand Header */}
      <Box
        component={Link}
        href="/"
        sx={{
          mb: 2.75,
          px: 0.5,
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          textDecoration: 'none',
          color: 'inherit',
        }}
      >
        <Box
          sx={{
            width: 42,
            height: 42,
            borderRadius: '12px',
            background: isDark
              ? 'linear-gradient(135deg, #DFB668 0%, #C99A45 55%, #9E7124 100%)'
              : 'linear-gradient(135deg, #B88732 0%, #9E7124 60%, #7A5416 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: isDark ? '#14110A' : '#FCF9F2',
            boxShadow: isDark
              ? '0 6px 18px rgba(201, 154, 69, 0.28)'
              : '0 6px 16px rgba(158, 113, 36, 0.24)',
          }}
        >
          <ClubCrest />
        </Box>
        <Box>
          <Typography
            sx={{
              fontFamily: CLUBHOUSE_TYPOGRAPHY.display,
              fontWeight: 700,
              fontSize: '1.35rem',
              lineHeight: 1.08,
              color: 'text.primary',
              letterSpacing: '-0.01em',
            }}
          >
            Grandmaster Club
          </Typography>
          <Typography
            variant="caption"
            sx={{
              color: 'var(--text-accent)',
              fontSize: '0.68rem',
              fontWeight: 600,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
            }}
          >
            Stockfish NNUE Arena
          </Typography>
        </Box>
      </Box>

      {/* Engine Status Card */}
      <Box
        sx={{
          mb: 2.5,
          p: 1.5,
          borderRadius: '12px',
          bgcolor: isDark ? 'rgba(242, 236, 225, 0.03)' : 'rgba(30, 26, 20, 0.035)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <MemoryOutlinedIcon
              sx={{ fontSize: 16, color: effectiveReady ? 'secondary.main' : 'warning.main' }}
            />
            <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary', letterSpacing: '0.05em' }}>
              ENGINE CORE
            </Typography>
          </Stack>
          <Chip
            size="small"
            label={effectiveReady ? 'Online' : effectiveReady === false ? 'Offline' : 'Checking'}
            color={effectiveReady ? 'secondary' : effectiveReady === false ? 'warning' : 'default'}
            sx={{ height: 20, fontSize: '0.66rem', fontWeight: 700 }}
          />
        </Stack>
        <Typography
          variant="caption"
          className="font-mono"
          sx={{ display: 'block', mt: 0.75, color: 'text.primary', fontSize: '0.7rem' }}
          noWrap
        >
          {effectiveEngineId || 'Stockfish AVX2 • Ready'}
        </Typography>
      </Box>

      {/* Navigation */}
      <Box sx={{ flex: 1, overflowY: 'auto' }}>
        <Typography
          variant="caption"
          sx={{
            px: 1.5,
            mb: 1,
            display: 'block',
            color: 'text.secondary',
            fontWeight: 700,
            letterSpacing: '0.1em',
            fontSize: '0.65rem',
          }}
        >
          CLUBHOUSE
        </Typography>
        <List disablePadding>
          {navLinks.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <ListItem key={item.href} disablePadding>
                <ListItemButton
                  component={Link}
                  href={item.href}
                  onClick={() => {
                    if (mobileOpen) onMobileToggle();
                  }}
                  sx={navItemStyles(active)}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: 34,
                      color: active ? 'primary.main' : 'text.secondary',
                    }}
                  >
                    {item.icon}
                  </ListItemIcon>
                  <ListItemText
                    primary={item.label}
                    secondary={item.sublabel}
                    slotProps={{
                      primary: {
                        sx: {
                          fontSize: '0.89rem',
                          fontWeight: active ? 700 : 600,
                          color: active ? 'text.primary' : 'text.primary',
                          lineHeight: 1.2,
                        },
                      },
                      secondary: {
                        sx: {
                          fontSize: '0.68rem',
                          color: active ? 'var(--text-accent)' : 'text.secondary',
                          mt: 0.2,
                        },
                      },
                    }}
                  />
                </ListItemButton>
              </ListItem>
            );
          })}
        </List>
      </Box>

      <Divider sx={{ my: 2 }} />

      {/* Theme & Sound Controls */}
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Button
          fullWidth
          variant="outlined"
          startIcon={isDark ? <LightModeOutlinedIcon fontSize="small" /> : <DarkModeOutlinedIcon fontSize="small" />}
          onClick={colorMode.toggleColorMode}
          sx={{
            justifyContent: 'flex-start',
            px: 1.75,
            py: 0.9,
            borderColor: 'var(--border-default)',
            color: 'text.primary',
            bgcolor: isDark ? 'rgba(242,236,225,0.02)' : 'rgba(30,26,20,0.02)',
            '&:hover': {
              borderColor: 'var(--border-brass)',
              bgcolor: isDark ? 'rgba(201,154,69,0.09)' : 'rgba(158,113,36,0.07)',
            },
          }}
        >
          {isDark ? 'Parchment' : 'Walnut Dark'}
        </Button>
        <Tooltip title={prefs.soundEnabled ? 'Mute sound effects' : 'Unmute sound effects'}>
          <IconButton
            onClick={handleToggleSound}
            aria-label={prefs.soundEnabled ? 'Mute sound' : 'Unmute sound'}
            sx={{
              width: 40,
              height: 40,
              borderRadius: '10px',
              border: '1px solid',
              borderColor: prefs.soundEnabled ? 'var(--border-brass)' : 'var(--border-default)',
              color: prefs.soundEnabled ? 'primary.main' : 'text.secondary',
              bgcolor: prefs.soundEnabled
                ? isDark
                  ? 'rgba(201,154,69,0.12)'
                  : 'rgba(158,113,36,0.09)'
                : 'transparent',
              '&:hover': {
                borderColor: 'var(--border-brass)',
                bgcolor: isDark ? 'rgba(201,154,69,0.18)' : 'rgba(158,113,36,0.14)',
              },
            }}
          >
            {prefs.soundEnabled ? (
              <VolumeUpOutlinedIcon fontSize="small" />
            ) : (
              <VolumeOffOutlinedIcon fontSize="small" />
            )}
          </IconButton>
        </Tooltip>
      </Stack>
    </Box>
  );

  return (
    <Box component="nav" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={onMobileToggle}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: 'block', md: 'none' },
          '& .MuiDrawer-paper': {
            width: DRAWER_WIDTH,
            bgcolor: 'var(--bg-sidebar)',
            borderRight: '1px solid var(--border-subtle)',
          },
        }}
      >
        {drawerContent}
      </Drawer>
      <Drawer
        variant="permanent"
        open
        sx={{
          display: { xs: 'none', md: 'block' },
          '& .MuiDrawer-paper': {
            width: DRAWER_WIDTH,
            bgcolor: 'var(--bg-sidebar)',
            borderRight: '1px solid var(--border-subtle)',
          },
        }}
      >
        {drawerContent}
      </Drawer>
    </Box>
  );
}
