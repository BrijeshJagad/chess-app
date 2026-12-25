'use client';

import React, { createContext, useContext, useMemo, useState, useEffect } from 'react';
import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import {
  type AppColorMode,
  CLUBHOUSE_RADII,
  CLUBHOUSE_TYPOGRAPHY,
  getClubhouseCssVars,
  getClubhousePalette,
} from './chess/appTheme';

export interface ColorModeContextType {
  toggleColorMode: () => void;
  mode: AppColorMode;
}

export const ColorModeContext = createContext<ColorModeContextType>({
  toggleColorMode: () => {},
  mode: 'dark',
});

export function useColorMode(): ColorModeContextType {
  return useContext(ColorModeContext);
}

export interface ThemeRegistryProps {
  children: React.ReactNode;
}

function applyRootTheme(mode: AppColorMode): void {
  const root = document.documentElement;
  root.setAttribute('data-theme', mode);
  const vars = getClubhouseCssVars(mode);
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}

export default function ThemeRegistry({ children }: ThemeRegistryProps): React.JSX.Element {
  const [mode, setMode] = useState<AppColorMode>('dark');

  useEffect(() => {
    const savedMode = localStorage.getItem('themeMode');
    const resolved: AppColorMode = savedMode === 'light' || savedMode === 'dark' ? savedMode : 'dark';
    setMode(resolved);
    applyRootTheme(resolved);
  }, []);

  const colorMode = useMemo<ColorModeContextType>(
    () => ({
      toggleColorMode: () => {
        setMode((prev) => {
          const next: AppColorMode = prev === 'light' ? 'dark' : 'light';
          localStorage.setItem('themeMode', next);
          applyRootTheme(next);
          return next;
        });
      },
      mode,
    }),
    [mode]
  );

  const theme = useMemo(() => {
    const p = getClubhousePalette(mode);
    const isDark = mode === 'dark';

    return createTheme({
      palette: {
        mode,
        primary: {
          main: p.primary.main,
          light: p.primary.light,
          dark: p.primary.dark,
          contrastText: p.primary.contrastText,
        },
        secondary: {
          main: p.secondary.main,
          light: p.secondary.light,
          dark: p.secondary.dark,
          contrastText: p.secondary.contrastText,
        },
        success: { main: p.semantic.success },
        warning: { main: p.semantic.warning },
        error: { main: p.semantic.danger },
        info: { main: p.semantic.info },
        background: {
          default: p.bg.base,
          paper: p.bg.paper,
        },
        text: {
          primary: p.text.primary,
          secondary: p.text.secondary,
        },
        divider: p.border.subtle,
      },
      typography: {
        fontFamily: CLUBHOUSE_TYPOGRAPHY.sans,
        h1: {
          fontFamily: CLUBHOUSE_TYPOGRAPHY.display,
          fontWeight: 700,
          letterSpacing: '-0.015em',
        },
        h2: {
          fontFamily: CLUBHOUSE_TYPOGRAPHY.display,
          fontWeight: 700,
          letterSpacing: '-0.01em',
        },
        h3: {
          fontFamily: CLUBHOUSE_TYPOGRAPHY.display,
          fontWeight: 600,
          letterSpacing: '-0.01em',
        },
        h4: {
          fontFamily: CLUBHOUSE_TYPOGRAPHY.sans,
          fontWeight: 700,
          letterSpacing: '-0.02em',
        },
        h5: {
          fontFamily: CLUBHOUSE_TYPOGRAPHY.sans,
          fontWeight: 700,
          letterSpacing: '-0.015em',
        },
        h6: {
          fontFamily: CLUBHOUSE_TYPOGRAPHY.sans,
          fontWeight: 700,
          letterSpacing: '-0.01em',
        },
        button: {
          textTransform: 'none',
          fontWeight: 600,
          letterSpacing: '0.01em',
        },
      },
      shape: {
        borderRadius: CLUBHOUSE_RADII.md,
      },
      components: {
        MuiCssBaseline: {
          styleOverrides: {
            body: {
              backgroundColor: p.bg.base,
              color: p.text.primary,
            },
          },
        },
        MuiPaper: {
          styleOverrides: {
            root: {
              backgroundImage: 'none',
              borderColor: p.border.subtle,
            },
          },
        },
        MuiButton: {
          variants: [
            {
              props: { variant: 'contained', color: 'primary' },
              style: {
                background: p.gradient.brass,
                color: p.primary.contrastText,
                '&:hover': {
                  filter: 'brightness(1.06)',
                },
              },
            },
          ],
          styleOverrides: {
            root: {
              borderRadius: 10,
              boxShadow: 'none',
              '&:hover': {
                boxShadow: isDark ? p.shadow.sm : '0 6px 16px -4px rgba(158, 113, 36, 0.22)',
              },
            },
          },
        },
        MuiChip: {
          styleOverrides: {
            root: {
              borderRadius: 8,
              fontWeight: 600,
            },
          },
        },
        MuiDialog: {
          styleOverrides: {
            paper: {
              backgroundColor: p.bg.paper,
              border: `1px solid ${p.border.brass}`,
              boxShadow: p.shadow.lg,
              borderRadius: CLUBHOUSE_RADII.lg,
            },
          },
        },
        MuiDivider: {
          styleOverrides: {
            root: {
              borderColor: p.border.subtle,
            },
          },
        },
      },
    });
  }, [mode]);

  return (
    <AppRouterCacheProvider>
      <ColorModeContext.Provider value={colorMode}>
        <ThemeProvider theme={theme}>
          <CssBaseline />
          {children}
        </ThemeProvider>
      </ColorModeContext.Provider>
    </AppRouterCacheProvider>
  );
}
