/**
 * Grandmaster Clubhouse Design System Tokens
 *
 * Distinct warm editorial chess-club aesthetic:
 * - Dark mode: deep espresso / obsidian-forest walnut with burnished brass & sage emerald
 * - Light mode: warm antique parchment / linen with antique brass & deep forest emerald
 * - Typography: Editorial Serif display + Geometric Sans UI + Tabular Monospace clocks/eval
 */

export type AppColorMode = 'light' | 'dark';

export interface ClubhousePalette {
  mode: AppColorMode;
  bg: {
    base: string;
    paper: string;
    subtle: string;
    elevated: string;
    hover: string;
    inset: string;
    sidebar: string;
  };
  text: {
    primary: string;
    secondary: string;
    muted: string;
    inverse: string;
    accent: string;
  };
  primary: {
    main: string;
    light: string;
    dark: string;
    contrastText: string;
    glow: string;
    soft: string;
  };
  secondary: {
    main: string;
    light: string;
    dark: string;
    contrastText: string;
    soft: string;
  };
  border: {
    subtle: string;
    default: string;
    strong: string;
    brass: string;
  };
  semantic: {
    success: string;
    successSoft: string;
    warning: string;
    warningSoft: string;
    danger: string;
    dangerSoft: string;
    info: string;
    infoSoft: string;
    brilliant: string;
    great: string;
    best: string;
    inaccuracy: string;
    mistake: string;
    blunder: string;
  };
  eval: {
    whiteBar: string;
    whiteText: string;
    blackBar: string;
    blackText: string;
    neutralLine: string;
  };
  clock: {
    activeBg: string;
    activeText: string;
    activeBorder: string;
    inactiveBg: string;
    inactiveText: string;
    lowTimeBg: string;
    lowTimeText: string;
    lowTimeBorder: string;
  };
  shadow: {
    sm: string;
    md: string;
    lg: string;
    board: string;
    brassGlow: string;
  };
  gradient: {
    hero: string;
    brass: string;
    emerald: string;
    surface: string;
  };
}

export const CLUBHOUSE_TYPOGRAPHY = {
  display: '"Cormorant Garamond", "Playfair Display", "Iowan Old Style", "Palatino Linotype", Georgia, serif',
  sans: '"Plus Jakarta Sans", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  mono: '"JetBrains Mono", "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  weights: {
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
    extrabold: 800,
  },
  sizes: {
    hero: 'clamp(2rem, 4vw, 3rem)',
    pageTitle: 'clamp(1.5rem, 2.5vw, 2rem)',
    cardTitle: '1.125rem',
    body: '0.9375rem',
    small: '0.8125rem',
    caption: '0.72rem',
    clock: 'clamp(1.25rem, 2.2vw, 1.75rem)',
  },
  fontFeatureClock: '"tnum" 1, "lnum" 1',
} as const;

export const CLUBHOUSE_RADII = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 9999,
} as const;

export const CLUBHOUSE_MOTION = {
  fast: '140ms cubic-bezier(0.22, 1, 0.36, 1)',
  standard: '220ms cubic-bezier(0.22, 1, 0.36, 1)',
  smooth: '340ms cubic-bezier(0.22, 1, 0.36, 1)',
  spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
} as const;

export const CLUBHOUSE_GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap';

export const CLUBHOUSE_DARK: ClubhousePalette = {
  mode: 'dark',
  bg: {
    base: '#101512',
    paper: '#161D19',
    subtle: '#1D2621',
    elevated: '#222D27',
    hover: '#28352E',
    inset: '#0B0F0D',
    sidebar: '#121815',
  },
  text: {
    primary: '#F2ECE1',
    secondary: '#B2AB9E',
    muted: '#7B756A',
    inverse: '#101512',
    accent: '#DFB668',
  },
  primary: {
    main: '#C99A45',
    light: '#DFB668',
    dark: '#9E7124',
    contrastText: '#14110A',
    glow: 'rgba(201, 154, 69, 0.22)',
    soft: 'rgba(201, 154, 69, 0.14)',
  },
  secondary: {
    main: '#2F8F6B',
    light: '#45B389',
    dark: '#20684D',
    contrastText: '#F4FAF7',
    soft: 'rgba(47, 143, 107, 0.16)',
  },
  border: {
    subtle: 'rgba(242, 236, 225, 0.08)',
    default: 'rgba(242, 236, 225, 0.13)',
    strong: 'rgba(242, 236, 225, 0.22)',
    brass: 'rgba(201, 154, 69, 0.42)',
  },
  semantic: {
    success: '#43B581',
    successSoft: 'rgba(67, 181, 129, 0.15)',
    warning: '#D9A03F',
    warningSoft: 'rgba(217, 160, 63, 0.16)',
    danger: '#D45D5D',
    dangerSoft: 'rgba(212, 93, 93, 0.16)',
    info: '#6CA6B8',
    infoSoft: 'rgba(108, 166, 184, 0.16)',
    brilliant: '#2EC4B6',
    great: '#5C9CE6',
    best: '#43B581',
    inaccuracy: '#E5B84B',
    mistake: '#E07A38',
    blunder: '#D45D5D',
  },
  eval: {
    whiteBar: '#EFE8DB',
    whiteText: '#1A1610',
    blackBar: '#1D2420',
    blackText: '#EFE8DB',
    neutralLine: 'rgba(201, 154, 69, 0.65)',
  },
  clock: {
    activeBg: '#232E27',
    activeText: '#F7F1E6',
    activeBorder: '#C99A45',
    inactiveBg: '#121815',
    inactiveText: '#8E887C',
    lowTimeBg: 'rgba(184, 66, 66, 0.24)',
    lowTimeText: '#FFB8B8',
    lowTimeBorder: '#D45D5D',
  },
  shadow: {
    sm: '0 2px 6px rgba(0, 0, 0, 0.35)',
    md: '0 8px 24px -4px rgba(0, 0, 0, 0.46), 0 2px 8px -2px rgba(0, 0, 0, 0.32)',
    lg: '0 20px 48px -8px rgba(0, 0, 0, 0.58), 0 6px 16px -4px rgba(0, 0, 0, 0.38)',
    board: '0 24px 60px -10px rgba(0, 0, 0, 0.68), 0 0 0 1px rgba(201, 154, 69, 0.2)',
    brassGlow: '0 0 0 1px rgba(201, 154, 69, 0.35), 0 10px 28px -8px rgba(201, 154, 69, 0.25)',
  },
  gradient: {
    hero: 'linear-gradient(135deg, #161D19 0%, #1C2620 55%, #231F18 100%)',
    brass: 'linear-gradient(135deg, #DFB668 0%, #C99A45 55%, #9E7124 100%)',
    emerald: 'linear-gradient(135deg, #45B389 0%, #2F8F6B 100%)',
    surface: 'linear-gradient(180deg, rgba(255,255,255,0.03) 0%, rgba(255,255,255,0) 100%)',
  },
};

export const CLUBHOUSE_LIGHT: ClubhousePalette = {
  mode: 'light',
  bg: {
    base: '#F4EFE6',
    paper: '#FCF9F2',
    subtle: '#ECE4D6',
    elevated: '#FFFDF8',
    hover: '#E6DDD0',
    inset: '#E4DACB',
    sidebar: '#EFE9DD',
  },
  text: {
    primary: '#1E1A14',
    secondary: '#5D5548',
    muted: '#877E6E',
    inverse: '#FCF9F2',
    accent: '#8B621D',
  },
  primary: {
    main: '#9E7124',
    light: '#C99A45',
    dark: '#7A5416',
    contrastText: '#FCF9F2',
    glow: 'rgba(158, 113, 36, 0.18)',
    soft: 'rgba(158, 113, 36, 0.11)',
  },
  secondary: {
    main: '#2F8F6B',
    light: '#43AC84',
    dark: '#216A4F',
    contrastText: '#FCF9F2',
    soft: 'rgba(47, 143, 107, 0.12)',
  },
  border: {
    subtle: 'rgba(30, 26, 20, 0.09)',
    default: 'rgba(30, 26, 20, 0.15)',
    strong: 'rgba(30, 26, 20, 0.25)',
    brass: 'rgba(158, 113, 36, 0.38)',
  },
  semantic: {
    success: '#247A59',
    successSoft: 'rgba(36, 122, 89, 0.12)',
    warning: '#B57A19',
    warningSoft: 'rgba(181, 122, 25, 0.13)',
    danger: '#B33F3F',
    dangerSoft: 'rgba(179, 63, 63, 0.12)',
    info: '#3E7385',
    infoSoft: 'rgba(62, 115, 133, 0.12)',
    brilliant: '#1E9186',
    great: '#366FA8',
    best: '#247A59',
    inaccuracy: '#B5861D',
    mistake: '#BF5D21',
    blunder: '#B33F3F',
  },
  eval: {
    whiteBar: '#FCF9F2',
    whiteText: '#1E1A14',
    blackBar: '#2E2A23',
    blackText: '#FCF9F2',
    neutralLine: 'rgba(158, 113, 36, 0.72)',
  },
  clock: {
    activeBg: '#FCF9F2',
    activeText: '#1E1A14',
    activeBorder: '#9E7124',
    inactiveBg: '#E6DDD0',
    inactiveText: '#6F6657',
    lowTimeBg: '#F9E1E1',
    lowTimeText: '#8C2525',
    lowTimeBorder: '#B33F3F',
  },
  shadow: {
    sm: '0 1px 3px rgba(30, 26, 20, 0.08)',
    md: '0 6px 20px -4px rgba(30, 26, 20, 0.10), 0 2px 6px -1px rgba(30, 26, 20, 0.06)',
    lg: '0 18px 40px -10px rgba(30, 26, 20, 0.16), 0 4px 12px -2px rgba(30, 26, 20, 0.08)',
    board: '0 20px 48px -12px rgba(30, 26, 20, 0.28), 0 0 0 1px rgba(158, 113, 36, 0.25)',
    brassGlow: '0 0 0 1px rgba(158, 113, 36, 0.30), 0 8px 24px -8px rgba(158, 113, 36, 0.22)',
  },
  gradient: {
    hero: 'linear-gradient(135deg, #FCF9F2 0%, #F1EAE0 60%, #E9DFCD 100%)',
    brass: 'linear-gradient(135deg, #B88732 0%, #9E7124 60%, #7A5416 100%)',
    emerald: 'linear-gradient(135deg, #3A9E78 0%, #247A59 100%)',
    surface: 'linear-gradient(180deg, rgba(255,253,248,0.8) 0%, rgba(252,249,242,0) 100%)',
  },
};

export const CLUBHOUSE_THEMES: Record<AppColorMode, ClubhousePalette> = {
  dark: CLUBHOUSE_DARK,
  light: CLUBHOUSE_LIGHT,
};

export function getClubhousePalette(mode: AppColorMode): ClubhousePalette {
  return CLUBHOUSE_THEMES[mode];
}

/**
 * Generates CSS custom properties aligned to the Grandmaster Clubhouse tokens
 * so global CSS and component styles stay synchronized.
 */
export function getClubhouseCssVars(mode: AppColorMode): Record<string, string> {
  const p = getClubhousePalette(mode);
  return {
    '--bg-color': p.bg.base,
    '--bg-card': p.bg.paper,
    '--bg-subtle': p.bg.subtle,
    '--bg-elevated': p.bg.elevated,
    '--bg-inset': p.bg.inset,
    '--bg-sidebar': p.bg.sidebar,
    '--text-primary': p.text.primary,
    '--text-secondary': p.text.secondary,
    '--text-muted': p.text.muted,
    '--text-accent': p.text.accent,
    '--border-subtle': p.border.subtle,
    '--border-default': p.border.default,
    '--border-strong': p.border.strong,
    '--border-brass': p.border.brass,
    '--primary-accent': p.primary.main,
    '--primary-light': p.primary.light,
    '--primary-dark': p.primary.dark,
    '--secondary-accent': p.secondary.main,
    '--accent-glow': p.primary.glow,
    '--shadow-sm': p.shadow.sm,
    '--shadow-md': p.shadow.md,
    '--shadow-lg': p.shadow.lg,
    '--shadow-board': p.shadow.board,
    '--font-display': CLUBHOUSE_TYPOGRAPHY.display,
    '--font-sans': CLUBHOUSE_TYPOGRAPHY.sans,
    '--font-mono': CLUBHOUSE_TYPOGRAPHY.mono,
  };
}

/** Helper style object for chess clocks & centipawn readouts. */
export const TABULAR_NUMS_STYLE = {
  fontFamily: CLUBHOUSE_TYPOGRAPHY.mono,
  fontVariantNumeric: 'tabular-nums lining-nums',
  fontFeatureSettings: CLUBHOUSE_TYPOGRAPHY.fontFeatureClock,
} as const;
