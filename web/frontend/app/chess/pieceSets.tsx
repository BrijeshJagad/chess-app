/**
 * 22 Distinct High-Legibility Inline SVG Chess Piece Sets
 *
 * - 100% self-contained zero-network React SVG renderers
 * - Zero unicode fallbacks, zero global <defs> IDs (safe for simultaneous rendering)
 * - Unmistakable silhouettes & strong contrast on both light and dark squares at 36px–80px
 */

import React from 'react';

export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PieceSetCategory = 'classic' | 'modern' | 'minimal' | 'artistic' | 'themed';

export interface PieceSetDefinition {
  id: string;
  name: string;
  category: PieceSetCategory;
  description: string;
  renderPiece: (color: PieceColor, type: PieceType) => React.ReactNode;
}

export const PIECE_SET_CATEGORIES: ReadonlyArray<{ id: PieceSetCategory; label: string }> = [
  { id: 'classic', label: 'Classic' },
  { id: 'modern', label: 'Modern' },
  { id: 'minimal', label: 'Minimal' },
  { id: 'artistic', label: 'Artistic' },
  { id: 'themed', label: 'Themed' },
];

interface Palette {
  fill: string;
  stroke: string;
  detail: string;
  highlight: string;
  shadow: string;
  accent: string;
}

function wrapSvg(
  children: React.ReactNode,
  opts?: { crisp?: boolean; label?: string }
): React.ReactNode {
  return (
    <svg
      viewBox="0 0 100 100"
      width="100%"
      height="100%"
      aria-label={opts?.label}
      shapeRendering={opts?.crisp ? 'crispEdges' : undefined}
      style={{ display: 'block', overflow: 'visible' }}
    >
      {children}
    </svg>
  );
}

/* ==========================================================================
 * 1. CORE STAUNTON VECTOR RENDERER (supports Classic, Neo, Tournament,
 *    Woodcut, Royal, Glass, Obsidian Gold, Ceramic, Retro, Marble finishes)
 * ========================================================================== */

type StauntonVariant =
  | 'staunton'
  | 'neo'
  | 'tournament'
  | 'woodcut'
  | 'royal'
  | 'glass'
  | 'obsidian'
  | 'ceramic'
  | 'retro'
  | 'marble';

function stauntonBody(
  type: PieceType,
  p: Palette,
  strokeW: number,
  variant: StauntonVariant
): React.ReactNode {
  const sw = strokeW;
  const lineJoin = 'round' as const;
  const lineCap = 'round' as const;

  const extraFinish = (cx: number, y1: number, y2: number, w: number): React.ReactNode => {
    if (variant === 'woodcut') {
      return (
        <g stroke={p.detail} strokeWidth={1.6} opacity={0.45} strokeLinecap="round">
          <line x1={cx - w * 0.4} y1={y1} x2={cx - w * 0.5} y2={y2} />
          <line x1={cx} y1={y1 + 2} x2={cx} y2={y2 - 2} />
          <line x1={cx + w * 0.4} y1={y1} x2={cx + w * 0.5} y2={y2} />
        </g>
      );
    }
    if (variant === 'marble') {
      return (
        <g stroke={p.highlight} strokeWidth={1.7} opacity={0.45} fill="none" strokeLinecap="round">
          <path d={`M ${cx - w * 0.45} ${y1 + 4} Q ${cx - w * 0.1} ${(y1 + y2) / 2} ${cx + w * 0.35} ${y2 - 4}`} />
          <path d={`M ${cx + w * 0.15} ${y1 + 10} Q ${cx + w * 0.35} ${y2 - 12} ${cx + w * 0.55} ${y2 - 6}`} opacity={0.6} />
        </g>
      );
    }
    if (variant === 'glass') {
      return (
        <g fill="none" strokeLinecap="round">
          <path
            d={`M ${cx - w * 0.42} ${y1 + 4} Q ${cx - w * 0.3} ${(y1 + y2) / 2} ${cx - w * 0.5} ${y2 - 4}`}
            stroke={p.highlight}
            strokeWidth={3.2}
            opacity={0.7}
          />
          <path
            d={`M ${cx + w * 0.32} ${y1 + 8} L ${cx + w * 0.42} ${y2 - 8}`}
            stroke={p.accent}
            strokeWidth={1.8}
            opacity={0.5}
          />
        </g>
      );
    }
    if (variant === 'ceramic') {
      return (
        <ellipse
          cx={cx - w * 0.25}
          cy={y1 + 10}
          rx={Math.max(2.5, w * 0.16)}
          ry={Math.max(5, (y2 - y1) * 0.25)}
          fill={p.highlight}
          opacity={0.55}
        />
      );
    }
    if (variant === 'retro') {
      return (
        <g fill={p.highlight} opacity={0.38}>
          <rect x={cx - w * 0.55} y={y1 + 5} width={w * 1.1} height={2.8} rx={1.2} />
          <rect x={cx - w * 0.55} y={y1 + 12} width={w * 1.1} height={2.4} rx={1.2} />
        </g>
      );
    }
    return null;
  };

  const baseFillOpacity = variant === 'glass' ? 0.72 : 1;
  const collarFill =
    variant === 'obsidian' || variant === 'royal' ? p.accent : p.fill;

  switch (type) {
    case 'p': {
      const rHead = variant === 'ceramic' ? 14.5 : variant === 'tournament' ? 13 : 12;
      const bodyW = variant === 'tournament' ? 28 : variant === 'ceramic' ? 26 : 22;
      return (
        <g strokeLinejoin={lineJoin} strokeLinecap={lineCap}>
          <path
            d={`M 23 86 C 23 76 30 72 34 69 C 38 60 40 50 40 44 L 60 44 C 60 50 62 60 66 69 C 70 72 77 76 77 86 Z`}
            fill={p.fill}
            fillOpacity={baseFillOpacity}
            stroke={p.stroke}
            strokeWidth={sw}
          />
          <rect
            x={33}
            y={41}
            width={34}
            height={7}
            rx={3.5}
            fill={collarFill}
            stroke={p.stroke}
            strokeWidth={sw * 0.9}
          />
          <circle
            cx={50}
            cy={29}
            r={rHead}
            fill={p.fill}
            fillOpacity={baseFillOpacity}
            stroke={p.stroke}
            strokeWidth={sw}
          />
          {/* Base plinth */}
          <rect
            x={21}
            y={82}
            width={58}
            height={7}
            rx={3.5}
            fill={variant === 'obsidian' ? p.accent : p.fill}
            stroke={p.stroke}
            strokeWidth={sw * 0.9}
          />
          {/* Specular & shading */}
          <path
            d="M 42 25 A 9 9 0 0 1 50 20"
            fill="none"
            stroke={p.highlight}
            strokeWidth={variant === 'neo' ? 3 : 2.6}
            opacity={0.75}
          />
          <path
            d="M 28 79 Q 50 75 72 79"
            fill="none"
            stroke={p.detail}
            strokeWidth={variant === 'tournament' ? 3 : 2.2}
          />
          {extraFinish(50, 48, 80, bodyW)}
          {variant === 'royal' && <circle cx={50} cy={29} r={4} fill={p.accent} />}
          {variant === 'obsidian' && (
            <path d="M 38 73 L 62 73" stroke={p.accent} strokeWidth={2.8} />
          )}
        </g>
      );
    }

    case 'r': {
      return (
        <g strokeLinejoin={lineJoin} strokeLinecap={lineCap}>
          <path
            d="M 22 86 L 22 80 L 31 74 L 34 40 L 25 32 L 25 18 L 36 18 L 36 25 L 44 25 L 44 18 L 56 18 L 56 25 L 64 25 L 64 18 L 75 18 L 75 32 L 66 40 L 69 74 L 78 80 L 78 86 Z"
            fill={p.fill}
            fillOpacity={baseFillOpacity}
            stroke={p.stroke}
            strokeWidth={sw}
          />
          {/* Battlement band */}
          <rect
            x={29}
            y={36}
            width={42}
            height={5.5}
            rx={2}
            fill={collarFill}
            stroke={p.stroke}
            strokeWidth={sw * 0.75}
          />
          {/* Base plinth */}
          <rect
            x={19}
            y={82}
            width={62}
            height={7.5}
            rx={3}
            fill={variant === 'obsidian' ? p.accent : p.fill}
            stroke={p.stroke}
            strokeWidth={sw * 0.9}
          />
          {/* Arrow slit & masonry line */}
          <path d="M 31 74 L 69 74" stroke={p.detail} strokeWidth={2.6} />
          <path d="M 26 29 L 74 29" stroke={p.detail} strokeWidth={2.1} opacity={0.85} />
          <rect x={46} y={49} width={8} height={14} rx={3.5} fill={p.detail} opacity={variant === 'neo' ? 0.35 : 0.7} />
          <line x1={38} y1={46} x2={36} y2={70} stroke={p.highlight} strokeWidth={2.4} opacity={0.5} />
          {extraFinish(50, 44, 72, 26)}
          {variant === 'royal' && <rect x={36} y={70} width={28} height={4} fill={p.accent} rx={1.5} />}
          {variant === 'obsidian' && <line x1={33} y1={72} x2={67} y2={72} stroke={p.accent} strokeWidth={2.6} />}
        </g>
      );
    }

    case 'n': {
      return (
        <g strokeLinejoin={lineJoin} strokeLinecap={lineCap}>
          <path
            d="M 22 86 C 22 77 29 73 33 70 C 37 59 42 52 44 43 C 39 45 34 49 30 52 C 25 56 19 54 18 49 C 17 44 21 39 26 35 C 31 31 33 25 36 22 C 37 18 39 14 43 13 C 45 16 46 19 47 21 C 52 19 59 20 65 25 C 73 32 76 46 72 62 C 70 67 69 70 72 74 C 75 77 78 80 78 86 Z"
            fill={p.fill}
            fillOpacity={baseFillOpacity}
            stroke={p.stroke}
            strokeWidth={sw}
          />
          {/* Base plinth */}
          <rect
            x={20}
            y={82}
            width={60}
            height={7.5}
            rx={3.5}
            fill={variant === 'obsidian' ? p.accent : p.fill}
            stroke={p.stroke}
            strokeWidth={sw * 0.9}
          />
          {/* Mane ridge */}
          <path
            d="M 52 24 C 63 29 69 42 64 62 C 62 67 62 71 65 74"
            fill="none"
            stroke={variant === 'obsidian' || variant === 'royal' ? p.accent : p.detail}
            strokeWidth={3.1}
          />
          {/* Bridle / muzzle crease */}
          <path d="M 33 41 C 38 39 42 40 46 39" fill="none" stroke={p.detail} strokeWidth={2.2} />
          {/* Eye */}
          <circle cx={38} cy={31} r={2.8} fill={p.stroke} />
          {/* Nostril */}
          <circle cx={24} cy={48} r={1.8} fill={p.stroke} />
          {/* Highlight arc */}
          <path d="M 43 17 C 46 21 44 27 38 34" fill="none" stroke={p.highlight} strokeWidth={2.2} opacity={0.55} />
          {extraFinish(52, 46, 76, 26)}
          {variant === 'royal' && (
            <path d="M 34 45 L 48 39 L 54 46" fill="none" stroke={p.accent} strokeWidth={2.8} />
          )}
          <path d="M 27 79 Q 50 75 73 79" fill="none" stroke={p.detail} strokeWidth={2.4} />
        </g>
      );
    }

    case 'b': {
      return (
        <g strokeLinejoin={lineJoin} strokeLinecap={lineCap}>
          {/* Skirt & pedestal */}
          <path
            d="M 22 86 C 24 77 32 73 36 70 L 39 58 L 61 58 L 64 70 C 68 73 76 77 78 86 Z"
            fill={p.fill}
            fillOpacity={baseFillOpacity}
            stroke={p.stroke}
            strokeWidth={sw}
          />
          {/* Mitre bulb */}
          <path
            d="M 37 54 C 29 44 33 28 50 18 C 67 28 71 44 63 54 Z"
            fill={p.fill}
            fillOpacity={baseFillOpacity}
            stroke={p.stroke}
            strokeWidth={sw}
          />
          {/* Finial orb */}
          <circle
            cx={50}
            cy={14.5}
            r={5.5}
            fill={variant === 'royal' || variant === 'obsidian' ? p.accent : p.fill}
            stroke={p.stroke}
            strokeWidth={sw * 0.85}
          />
          {/* Collar ring */}
          <rect
            x={33}
            y={52}
            width={34}
            height={7}
            rx={3.5}
            fill={collarFill}
            stroke={p.stroke}
            strokeWidth={sw * 0.85}
          />
          {/* Base plinth */}
          <rect
            x={20}
            y={82}
            width={60}
            height={7.5}
            rx={3.5}
            fill={variant === 'obsidian' ? p.accent : p.fill}
            stroke={p.stroke}
            strokeWidth={sw * 0.9}
          />
          {/* Mitre diagonal slash */}
          <line x1={57} y1={28} x2={44} y2={42} stroke={p.stroke} strokeWidth={3.1} />
          {/* Inner highlight */}
          <path d="M 39 45 C 36 37 39 29 45 24" fill="none" stroke={p.highlight} strokeWidth={2.5} opacity={0.62} />
          <path d="M 28 79 Q 50 75 72 79" fill="none" stroke={p.detail} strokeWidth={2.3} />
          {extraFinish(50, 60, 78, 22)}
          {variant === 'royal' && (
            <path d="M 45 45 L 55 45 M 50 40 L 50 50" stroke={p.accent} strokeWidth={2.5} />
          )}
        </g>
      );
    }

    case 'q': {
      return (
        <g strokeLinejoin={lineJoin} strokeLinecap={lineCap}>
          {/* Crown spikes body */}
          <path
            d="M 21 86 L 26 70 L 14 33 L 34 49 L 33 23 L 45 45 L 50 18 L 55 45 L 67 23 L 66 49 L 86 33 L 74 70 L 79 86 Z"
            fill={p.fill}
            fillOpacity={baseFillOpacity}
            stroke={p.stroke}
            strokeWidth={sw}
          />
          {/* Five crown pearls */}
          {[
            [13, 29],
            [32, 19],
            [50, 14],
            [68, 19],
            [87, 29],
          ].map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={idx === 2 ? 5.2 : 4.5}
              fill={variant === 'obsidian' || variant === 'royal' ? p.accent : p.fill}
              stroke={p.stroke}
              strokeWidth={sw * 0.8}
            />
          ))}
          {/* Coronet bands */}
          <path
            d="M 28 69 Q 50 62 72 69"
            fill="none"
            stroke={variant === 'obsidian' || variant === 'royal' ? p.accent : p.detail}
            strokeWidth={3.2}
          />
          <path
            d="M 26 76 Q 50 70 74 76"
            fill="none"
            stroke={p.detail}
            strokeWidth={2.3}
          />
          {/* Base plinth */}
          <rect
            x={19}
            y={82}
            width={62}
            height={7.5}
            rx={3.5}
            fill={variant === 'obsidian' ? p.accent : p.fill}
            stroke={p.stroke}
            strokeWidth={sw * 0.9}
          />
          {extraFinish(50, 46, 72, 34)}
          {variant === 'royal' && (
            <>
              <circle cx={50} cy={58} r={3.6} fill={p.accent} />
              <circle cx={38} cy={60} r={2.4} fill={p.accent} />
              <circle cx={62} cy={60} r={2.4} fill={p.accent} />
            </>
          )}
        </g>
      );
    }

    case 'k': {
      return (
        <g strokeLinejoin={lineJoin} strokeLinecap={lineCap}>
          {/* Cross finial */}
          <path
            d="M 46 6 L 54 6 L 54 14 L 62 14 L 62 21 L 54 21 L 54 29 L 46 29 L 46 21 L 38 21 L 38 14 L 46 14 Z"
            fill={variant === 'obsidian' || variant === 'royal' ? p.accent : p.fill}
            stroke={p.stroke}
            strokeWidth={sw * 0.85}
          />
          {/* Center dome */}
          <path
            d="M 40 38 C 40 28 60 28 60 38 L 62 68 L 38 68 Z"
            fill={p.fill}
            fillOpacity={baseFillOpacity}
            stroke={p.stroke}
            strokeWidth={sw}
          />
          {/* Twin heart/crown lobes */}
          <path
            d="M 24 72 C 13 55 15 35 31 35 C 40 35 46 43 50 51 C 54 43 60 35 69 35 C 85 35 87 55 76 72 Z"
            fill={p.fill}
            fillOpacity={baseFillOpacity}
            stroke={p.stroke}
            strokeWidth={sw}
          />
          {/* Lower pedestal */}
          <path
            d="M 21 86 C 21 77 28 72 34 70 L 66 70 C 72 72 79 77 79 86 Z"
            fill={p.fill}
            fillOpacity={baseFillOpacity}
            stroke={p.stroke}
            strokeWidth={sw}
          />
          {/* Regal band */}
          <path
            d="M 26 67 Q 50 60 74 67"
            fill="none"
            stroke={variant === 'obsidian' || variant === 'royal' ? p.accent : p.detail}
            strokeWidth={3.2}
          />
          <path d="M 26 76 Q 50 70 74 76" fill="none" stroke={p.detail} strokeWidth={2.4} />
          {/* Base plinth */}
          <rect
            x={19}
            y={82}
            width={62}
            height={7.5}
            rx={3.5}
            fill={variant === 'obsidian' ? p.accent : p.fill}
            stroke={p.stroke}
            strokeWidth={sw * 0.9}
          />
          {/* Specular lobe sheen */}
          <path d="M 25 53 C 23 44 27 40 33 41" fill="none" stroke={p.highlight} strokeWidth={2.5} opacity={0.62} />
          <line x1={50} y1={39} x2={50} y2={62} stroke={p.detail} strokeWidth={2.2} opacity={0.65} />
          {extraFinish(50, 44, 70, 38)}
        </g>
      );
    }
  }
}

/* ==========================================================================
 * 2. MINIMALIST GEOMETRIC (Bauhaus primitives)
 * ========================================================================== */

function renderGeometric(color: PieceColor, type: PieceType): React.ReactNode {
  const fill = color === 'w' ? '#FAF6EE' : '#1E2429';
  const stroke = color === 'w' ? '#231E18' : '#E9E2D2';
  const accent = color === 'w' ? '#C99A45' : '#45B389';
  const sw = 4;

  switch (type) {
    case 'p':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="32,84 68,84 58,52 42,52" fill={fill} />
          <circle cx={50} cy={35} r={14} fill={fill} />
          <circle cx={50} cy={35} r={4} fill={accent} stroke="none" />
        </g>
      );
    case 'r':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <rect x={28} y={32} width={44} height={52} rx={3} fill={fill} />
          <rect x={24} y={18} width={16} height={18} fill={fill} />
          <rect x={42} y={18} width={16} height={18} fill={accent} />
          <rect x={60} y={18} width={16} height={18} fill={fill} />
          <line x1={30} y1={68} x2={70} y2={68} strokeWidth={3} />
        </g>
      );
    case 'n':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="28,84 72,84 66,30 48,16 22,42 30,54 44,48" fill={fill} />
          <circle cx={42} cy={34} r={4} fill={accent} stroke="none" />
          <rect x={26} y={76} width={48} height={8} fill={accent} />
        </g>
      );
    case 'b':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <rect x={26} y={76} width={48} height={8} fill={fill} />
          <polygon points="50,14 72,48 50,76 28,48" fill={fill} />
          <line x1={50} y1={28} x2={50} y2={62} stroke={accent} strokeWidth={4.5} />
          <circle cx={50} cy={14} r={5} fill={accent} />
        </g>
      );
    case 'q':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="24,84 76,84 82,30 62,52 50,16 38,52 18,30" fill={fill} />
          <rect x={22} y={76} width={56} height={8} fill={accent} />
          <circle cx={50} cy={58} r={5} fill={accent} stroke="none" />
        </g>
      );
    case 'k':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <rect x={28} y={36} width={44} height={48} rx={4} fill={fill} />
          <rect x={22} y={76} width={56} height={8} fill={accent} />
          <line x1={50} y1={10} x2={50} y2={34} stroke={stroke} strokeWidth={6} strokeLinecap="round" />
          <line x1={38} y1={20} x2={62} y2={20} stroke={accent} strokeWidth={6} strokeLinecap="round" />
          <polygon points="50,48 60,60 50,72 40,60" fill={accent} stroke="none" />
        </g>
      );
  }
}

/* ==========================================================================
 * 3. ARCHITECTURAL (Modernist skyline silhouettes)
 * ========================================================================== */

function renderArchitectural(color: PieceColor, type: PieceType): React.ReactNode {
  const fill = color === 'w' ? '#F3EFE6' : '#242C30';
  const side = color === 'w' ? '#D5CCBA' : '#151A1D';
  const stroke = color === 'w' ? '#2B2620' : '#E3DCCD';
  const accent = '#C99A45';
  const sw = 3;

  switch (type) {
    case 'p':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="30,86 70,86 60,44 40,44" fill={fill} />
          <polygon points="50,44 60,44 70,86 50,86" fill={side} stroke="none" />
          <polygon points="30,86 70,86 60,44 40,44" fill="none" />
          <rect x={38} y={24} width={24} height={20} rx={2} fill={fill} />
          <line x1={34} y1={72} x2={66} y2={72} stroke={accent} strokeWidth={2.5} />
        </g>
      );
    case 'r':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <rect x={26} y={20} width={48} height={66} fill={fill} />
          <rect x={50} y={20} width={24} height={66} fill={side} stroke="none" />
          <rect x={26} y={20} width={48} height={66} fill="none" />
          <rect x={32} y={14} width={10} height={10} fill={accent} />
          <rect x={58} y={14} width={10} height={10} fill={accent} />
          <line x1={38} y1={34} x2={38} y2={76} strokeWidth={2.2} />
          <line x1={62} y1={34} x2={62} y2={76} strokeWidth={2.2} />
          <rect x={22} y={80} width={56} height={8} fill={side} />
        </g>
      );
    case 'n':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="24,86 74,86 70,28 52,14 36,24 22,48 44,50 38,86" fill={fill} />
          <polygon points="52,14 70,28 74,86 52,86 52,48" fill={side} stroke="none" />
          <polygon points="24,86 74,86 70,28 52,14 36,24 22,48 44,50 38,86" fill="none" />
          <rect x={40} y={30} width={6} height={6} fill={accent} stroke="none" />
          <line x1={22} y1={80} x2={76} y2={80} strokeWidth={3.5} />
        </g>
      );
    case 'b':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <path d="M 32 86 L 32 44 L 50 10 L 68 44 L 68 86 Z" fill={fill} />
          <path d="M 50 10 L 68 44 L 68 86 L 50 86 Z" fill={side} stroke="none" />
          <path d="M 32 86 L 32 44 L 50 10 L 68 44 L 68 86 Z" fill="none" />
          <path d="M 42 86 L 42 54 A 8 8 0 0 1 58 54 L 58 86" fill={accent} fillOpacity={0.35} />
          <line x1={50} y1={10} x2={50} y2={38} stroke={accent} strokeWidth={3} />
          <rect x={24} y={80} width={52} height={8} fill={side} />
        </g>
      );
    case 'q':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="22,86 78,86 72,30 62,18 50,36 38,18 28,30" fill={fill} />
          <polygon points="50,36 62,18 72,30 78,86 50,86" fill={side} stroke="none" />
          <polygon points="22,86 78,86 72,30 62,18 50,36 38,18 28,30" fill="none" />
          <rect x={46} y={14} width={8} height={24} fill={accent} />
          <line x1={26} y1={62} x2={74} y2={62} stroke={accent} strokeWidth={2.5} />
          <rect x={20} y={80} width={60} height={8} fill={side} />
        </g>
      );
    case 'k':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <path d="M 26 86 L 26 38 L 38 28 L 62 28 L 74 38 L 74 86 Z" fill={fill} />
          <path d="M 50 28 L 62 28 L 74 38 L 74 86 L 50 86 Z" fill={side} stroke="none" />
          <path d="M 26 86 L 26 38 L 38 28 L 62 28 L 74 38 L 74 86 Z" fill="none" />
          <rect x={46} y={8} width={8} height={20} fill={accent} />
          <rect x={39} y={14} width={22} height={7} fill={accent} />
          <line x1={38} y1={42} x2={38} y2={80} strokeWidth={2} />
          <line x1={50} y1={42} x2={50} y2={80} strokeWidth={2} />
          <line x1={62} y1={42} x2={62} y2={80} strokeWidth={2} />
          <rect x={20} y={80} width={60} height={8} fill={side} />
        </g>
      );
  }
}

/* ==========================================================================
 * 4. BLUEPRINT LINEART (Technical CAD drafting vectors)
 * ========================================================================== */

function renderBlueprint(color: PieceColor, type: PieceType): React.ReactNode {
  const stroke = color === 'w' ? '#FFFFFF' : '#102136';
  const halo = color === 'w' ? 'rgba(14, 34, 58, 0.72)' : 'rgba(220, 240, 255, 0.78)';
  const fill = color === 'w' ? 'rgba(255, 255, 255, 0.16)' : 'rgba(16, 33, 54, 0.24)';

  return wrapSvg(
    <g>
      {/* Subtle blueprint reticle */}
      <line x1={50} y1={6} x2={50} y2={94} stroke={stroke} strokeWidth={1.1} strokeDasharray="3 4" opacity={0.45} />
      <line x1={12} y1={85} x2={88} y2={85} stroke={stroke} strokeWidth={1.1} opacity={0.45} />
      {/* Halo backing */}
      <g opacity={0.85}>
        {stauntonBody(type, { fill: 'none', stroke: halo, detail: 'none', highlight: 'none', shadow: 'none', accent: halo }, 7.5, 'staunton')}
      </g>
      {/* Main CAD linework */}
      {stauntonBody(type, { fill, stroke, detail: stroke, highlight: stroke, shadow: stroke, accent: stroke }, 2.6, 'staunton')}
      {/* Corner dimension ticks */}
      <path d="M 14 20 L 14 14 L 20 14 M 80 14 L 86 14 L 86 20 M 14 82 L 14 88 L 20 88 M 80 88 L 86 88 L 86 82" fill="none" stroke={stroke} strokeWidth={1.6} opacity={0.55} />
    </g>
  );
}

/* ==========================================================================
 * 5. NORDIC RUNE (Viking carved staves & angular shoulders)
 * ========================================================================== */

function renderNordic(color: PieceColor, type: PieceType): React.ReactNode {
  const fill = color === 'w' ? '#EAE1CE' : '#262B2E';
  const trim = color === 'w' ? '#8B6235' : '#C99A45';
  const stroke = color === 'w' ? '#2B2219' : '#E8DEC8';
  const sw = 3.2;

  const runeMark = (d: string): React.ReactNode => (
    <path d={d} fill="none" stroke={trim} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
  );

  switch (type) {
    case 'p':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="26,86 74,86 64,62 58,44 42,44 36,62" fill={fill} />
          <polygon points="50,18 64,34 50,48 36,34" fill={fill} />
          {runeMark('M 50 54 L 50 76 M 43 61 L 50 54 L 57 61')}
          <rect x={22} y={80} width={56} height={7} fill={trim} />
        </g>
      );
    case 'r':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="22,86 78,86 70,40 76,22 62,16 58,28 42,28 38,16 24,22 30,40" fill={fill} />
          {runeMark('M 42 42 L 58 58 M 58 42 L 42 58 M 50 38 L 50 74')}
          <rect x={20} y={80} width={60} height={7} fill={trim} />
        </g>
      );
    case 'n':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="24,86 76,86 70,40 58,14 48,26 30,18 34,34 18,48 34,54 44,44 34,76" fill={fill} />
          <circle cx={42} cy={32} r={3} fill={trim} stroke="none" />
          {runeMark('M 56 36 L 62 72')}
          <rect x={20} y={80} width={60} height={7} fill={trim} />
        </g>
      );
    case 'b':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="24,86 76,86 64,58 70,38 50,12 30,38 36,58" fill={fill} />
          {runeMark('M 50 24 L 50 74 M 40 36 L 50 24 L 60 36 M 42 52 L 58 42')}
          <rect x={22} y={80} width={56} height={7} fill={trim} />
        </g>
      );
    case 'q':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="22,86 78,86 72,56 86,28 66,38 50,12 34,38 14,28 28,56" fill={fill} />
          {runeMark('M 50 32 L 60 52 L 50 72 L 40 52 Z')}
          <rect x={18} y={80} width={64} height={7} fill={trim} />
        </g>
      );
    case 'k':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="20,86 80,86 76,42 84,20 68,26 58,34 50,10 42,34 32,26 16,20 24,42" fill={fill} />
          {runeMark('M 50 26 L 50 74 M 36 44 L 50 34 L 64 44 M 38 60 L 62 60')}
          <rect x={18} y={80} width={64} height={7} fill={trim} />
        </g>
      );
  }
}

/* ==========================================================================
 * 6. ORIGAMI FACETED (Low-poly folded paper facets)
 * ========================================================================== */

function renderOrigami(color: PieceColor, type: PieceType): React.ReactNode {
  const f1 = color === 'w' ? '#FFFFFF' : '#404852';
  const f2 = color === 'w' ? '#E4DDD0' : '#2B313A';
  const f3 = color === 'w' ? '#C7BEAE' : '#1A1E24';
  const stroke = color === 'w' ? '#2A251F' : '#EAE4D8';
  const sw = 2.4;

  switch (type) {
    case 'p':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="50,14 66,32 50,42" fill={f1} />
          <polygon points="50,14 34,32 50,42" fill={f2} />
          <polygon points="50,42 66,32 56,50" fill={f2} />
          <polygon points="50,42 34,32 44,50" fill={f3} />
          <polygon points="44,50 56,50 50,74" fill={f1} />
          <polygon points="44,50 50,74 26,84" fill={f2} />
          <polygon points="56,50 74,84 50,74" fill={f3} />
          <polygon points="26,84 74,84 50,74" fill={f2} />
        </g>
      );
    case 'r':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="24,18 42,18 42,36 24,36" fill={f1} />
          <polygon points="58,18 76,18 76,36 58,36" fill={f2} />
          <polygon points="42,26 58,26 50,46" fill={f3} />
          <polygon points="24,36 50,46 32,76" fill={f1} />
          <polygon points="76,36 50,46 68,76" fill={f3} />
          <polygon points="50,46 32,76 68,76" fill={f2} />
          <polygon points="22,86 32,76 68,76 78,86" fill={f3} />
        </g>
      );
    case 'n':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="44,12 62,24 44,34" fill={f1} />
          <polygon points="44,12 30,28 44,34" fill={f2} />
          <polygon points="30,28 16,46 38,48 44,34" fill={f1} />
          <polygon points="62,24 76,48 44,34" fill={f2} />
          <polygon points="76,48 68,76 44,52 44,34" fill={f3} />
          <polygon points="44,52 68,76 28,84" fill={f2} />
          <polygon points="28,84 68,76 78,84" fill={f3} />
        </g>
      );
    case 'b':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="50,10 66,38 50,48" fill={f1} />
          <polygon points="50,10 34,38 50,48" fill={f2} />
          <polygon points="34,38 50,48 38,60" fill={f3} />
          <polygon points="66,38 50,48 62,60" fill={f2} />
          <polygon points="38,60 62,60 50,76" fill={f1} />
          <polygon points="38,60 50,76 24,84" fill={f2} />
          <polygon points="62,60 76,84 50,76" fill={f3} />
          <polygon points="24,84 76,84 50,76" fill={f2} />
        </g>
      );
    case 'q':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="14,28 36,48 28,74" fill={f2} />
          <polygon points="32,16 44,44 36,48" fill={f1} />
          <polygon points="50,10 60,44 40,44" fill={f1} />
          <polygon points="68,16 64,48 56,44" fill={f3} />
          <polygon points="86,28 72,74 64,48" fill={f3} />
          <polygon points="36,48 50,44 50,74 28,74" fill={f2} />
          <polygon points="64,48 50,44 50,74 72,74" fill={f3} />
          <polygon points="20,86 28,74 72,74 80,86" fill={f1} />
        </g>
      );
    case 'k':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <polygon points="44,8 56,8 56,28 44,28" fill={f1} />
          <polygon points="36,14 64,14 64,22 36,22" fill={f2} />
          <polygon points="50,28 78,42 50,60" fill={f2} />
          <polygon points="50,28 22,42 50,60" fill={f1} />
          <polygon points="22,42 50,60 28,76" fill={f2} />
          <polygon points="78,42 50,60 72,76" fill={f3} />
          <polygon points="28,76 50,60 72,76" fill={f1} />
          <polygon points="20,86 28,76 72,76 80,86" fill={f3} />
        </g>
      );
  }
}

/* ==========================================================================
 * 7. ORIGAMI WIREFRAME (Geometric triangulated mesh with vertices)
 * ========================================================================== */

function renderOrigamiWireframe(color: PieceColor, type: PieceType): React.ReactNode {
  const stroke = color === 'w' ? '#FFFFFF' : '#161A1E';
  const back = color === 'w' ? 'rgba(20, 20, 24, 0.58)' : 'rgba(244, 239, 230, 0.72)';
  const meshPts: Record<PieceType, Array<[number, number]>> = {
    p: [[50,18],[64,34],[36,34],[58,52],[42,52],[72,82],[28,82],[50,70]],
    r: [[26,20],[44,20],[56,20],[74,20],[32,40],[68,40],[26,82],[74,82],[50,58]],
    n: [[44,14],[62,24],[30,30],[18,48],[40,48],[74,48],[68,82],[28,82],[50,64]],
    b: [[50,12],[68,38],[32,38],[58,58],[42,58],[74,82],[26,82],[50,72]],
    q: [[16,28],[34,16],[50,12],[66,16],[84,28],[36,50],[64,50],[22,82],[78,82],[50,66]],
    k: [[50,10],[38,20],[62,20],[50,30],[22,42],[78,42],[24,82],[76,82],[50,60]],
  };
  const edges: Record<PieceType, Array<[number, number]>> = {
    p: [[0,1],[0,2],[1,2],[1,3],[2,4],[3,4],[3,7],[4,7],[3,5],[4,6],[5,6],[5,7],[6,7]],
    r: [[0,1],[2,3],[0,4],[1,4],[2,5],[3,5],[4,5],[4,8],[5,8],[4,6],[5,7],[6,7],[6,8],[7,8],[1,2]],
    n: [[0,1],[0,2],[2,3],[3,4],[2,4],[0,4],[1,4],[1,5],[4,5],[4,8],[5,8],[5,6],[4,7],[6,7],[6,8],[7,8]],
    b: [[0,1],[0,2],[1,2],[1,3],[2,4],[3,4],[3,7],[4,7],[3,5],[4,6],[5,6],[5,7],[6,7]],
    q: [[0,5],[1,5],[2,5],[2,6],[3,6],[4,6],[5,6],[0,7],[4,8],[5,9],[6,9],[5,7],[6,8],[7,8],[7,9],[8,9]],
    k: [[0,3],[1,2],[3,4],[3,5],[4,5],[4,6],[5,7],[4,8],[5,8],[6,7],[6,8],[7,8],[0,4],[0,5]],
  };
  const pts = meshPts[type];
  const es = edges[type];

  return wrapSvg(
    <g>
      {es.map(([a, b], i) => {
        const p1 = pts[a];
        const p2 = pts[b];
        if (!p1 || !p2) return null;
        return (
          <g key={i}>
            <line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke={back} strokeWidth={7} strokeLinecap="round" />
            <line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke={stroke} strokeWidth={2.6} strokeLinecap="round" />
          </g>
        );
      })}
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={3.4} fill={stroke} stroke={back} strokeWidth={1.6} />
      ))}
    </g>
  );
}

/* ==========================================================================
 * 8. ART DECO (1920s stepped ziggurats & sunburst brass geometry)
 * ========================================================================== */

function renderArtDeco(color: PieceColor, type: PieceType): React.ReactNode {
  const fill = color === 'w' ? '#F5ECD8' : '#1D2227';
  const brass = color === 'w' ? '#B0812D' : '#D9B15E';
  const stroke = color === 'w' ? '#241C12' : '#EFE3CA';
  const sw = 2.8;

  switch (type) {
    case 'p':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="miter">
          <rect x={24} y={78} width={52} height={8} fill={brass} />
          <rect x={30} y={68} width={40} height={10} fill={fill} />
          <rect x={36} y={54} width={28} height={14} fill={fill} />
          <rect x={42} y={40} width={16} height={14} fill={brass} />
          <circle cx={50} cy={28} r={12} fill={fill} />
          <line x1={50} y1={54} x2={50} y2={78} stroke={brass} strokeWidth={2.2} />
        </g>
      );
    case 'r':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="miter">
          <rect x={22} y={78} width={56} height={8} fill={brass} />
          <rect x={28} y={32} width={44} height={46} fill={fill} />
          <rect x={22} y={18} width={56} height={14} fill={fill} />
          <rect x={36} y={12} width={28} height={8} fill={brass} />
          <path d="M 38 78 L 38 42 M 50 78 L 50 38 M 62 78 L 62 42" stroke={brass} strokeWidth={2.5} />
        </g>
      );
    case 'n':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="miter">
          <rect x={22} y={78} width={56} height={8} fill={brass} />
          <polygon points="28,78 72,78 72,30 50,12 40,22 20,44 26,56 44,48 36,78" fill={fill} />
          <path d="M 52 24 L 64 36 L 64 78" fill="none" stroke={brass} strokeWidth={3} />
          <rect x={38} y={30} width={6} height={6} fill={brass} stroke="none" />
        </g>
      );
    case 'b':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="miter">
          <rect x={22} y={78} width={56} height={8} fill={brass} />
          <rect x={30} y={66} width={40} height={12} fill={fill} />
          <polygon points="50,10 68,42 58,66 42,66 32,42" fill={fill} />
          <polygon points="50,20 58,42 50,60 42,42" fill={brass} stroke="none" />
          <line x1={50} y1={10} x2={50} y2={66} stroke={stroke} strokeWidth={2} />
        </g>
      );
    case 'q':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="miter">
          <rect x={20} y={78} width={60} height={8} fill={brass} />
          <polygon points="26,78 74,78 84,34 62,48 50,12 38,48 16,34" fill={fill} />
          <polygon points="50,28 60,56 50,74 40,56" fill={brass} />
          <line x1={26} y1={68} x2={74} y2={68} stroke={brass} strokeWidth={2.5} />
        </g>
      );
    case 'k':
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="miter">
          <rect x={20} y={78} width={60} height={8} fill={brass} />
          <rect x={26} y={64} width={48} height={14} fill={fill} />
          <polygon points="30,64 70,64 78,34 50,26 22,34" fill={fill} />
          <rect x={46} y={6} width={8} height={22} fill={brass} />
          <rect x={36} y={13} width={28} height={7} fill={brass} />
          <path d="M 38 64 L 50 38 L 62 64" fill="none" stroke={brass} strokeWidth={3} />
        </g>
      );
  }
}

/* ==========================================================================
 * 9. PIXEL 8-BIT (Crisp 16x16 bitmap sprite grid)
 * ========================================================================== */

const PIXEL_SPRITES: Record<PieceType, readonly string[]> = {
  p: [
    '................',
    '................',
    '......OOOO......',
    '.....OWWWWO.....',
    '.....OWHHWO.....',
    '.....OWWWWO.....',
    '......OOOO......',
    '.....OAAAAO.....',
    '......OWWO......',
    '.....OWWWWO.....',
    '....OWWWWWWO....',
    '....OWWWSSWO....',
    '...OOWWWWWWO....',
    '...OAAAAAAAOO...',
    '..OOOOOOOOOOOO..',
    '................',
  ],
  r: [
    '................',
    '..OOO..OO..OOO..',
    '..OWO..OO..OWO..',
    '..OWOOOOOOOOWO..',
    '..OWWWWWWWWWWO..',
    '...OAAAAAAAAO...',
    '....OWWWWWWO....',
    '....OWHWWWSO....',
    '....OWWOOOWO....',
    '....OWWOOOWO....',
    '....OWWWWWWO....',
    '...OWWWWWWWWO...',
    '..OWWWWWWWSSWO..',
    '..OAAAAAAAAAAO..',
    '..OOOOOOOOOOOO..',
    '................',
  ],
  n: [
    '................',
    '......OO........',
    '.....OWOO.......',
    '....OWWWOOOO....',
    '...OWHWWWWWWO...',
    '..OWWOOWWWWWO...',
    '.OWWWWWWOOWWO...',
    '.OWOOWWWWWWWO...',
    '..OOO.OWWWWWO...',
    '.....OWWWWSWO...',
    '....OWWWWWWSO...',
    '...OWWWWWWWWO...',
    '..OWWWWWWWSSWO..',
    '..OAAAAAAAAAAO..',
    '..OOOOOOOOOOOO..',
    '................',
  ],
  b: [
    '................',
    '.......OO.......',
    '......OAAO......',
    '.......OO.......',
    '.....OOWWOO.....',
    '....OWHWWOWO....',
    '....OWWWOWWO....',
    '....OWOWWWWO....',
    '.....OOWWOO.....',
    '....OAAAAAAO....',
    '.....OWWWWO.....',
    '....OWWWWWWO....',
    '...OWWWWWSSWO...',
    '..OAAAAAAAAAAO..',
    '..OOOOOOOOOOOO..',
    '................',
  ],
  q: [
    '................',
    '.OO...OOOO...OO.',
    '.OA..OWWWWO..AO.',
    '.OO..O.OO.O..OO.',
    '..OW.OWWWWO.WO..',
    '..OWWOWWWWOWWO..',
    '..OWWHWWWWWWWO..',
    '...OWWWWWWWWO...',
    '...OAAAAAAAAO...',
    '...OWWWWWWWWO...',
    '...OWWWWWSSWO...',
    '..OWWWWWWWWWWO..',
    '..OWWWWWWWWSSO..',
    '..OAAAAAAAAAAO..',
    '..OOOOOOOOOOOO..',
    '................',
  ],
  k: [
    '................',
    '.......OO.......',
    '......OAAO......',
    '.....OAAAAO.....',
    '......OAAO......',
    '..OOOO.OO.OOOO..',
    '.OWHWWO..OWWWWO.',
    '.OWWWWOOWWWWSWO.',
    '.OWWWWWWWWWWWWO.',
    '..OWWWWWWWWWWO..',
    '...OAAAAAAAAO...',
    '...OWWWWWWWWO...',
    '..OWWWWWWWSSWO..',
    '..OAAAAAAAAAAO..',
    '..OOOOOOOOOOOO..',
    '................',
  ],
};

function renderPixel(color: PieceColor, type: PieceType): React.ReactNode {
  const paletteMap: Record<string, string> =
    color === 'w'
      ? { O: '#1D1814', W: '#F5EFE2', H: '#FFFFFF', S: '#C8BDAA', A: '#D4A54A' }
      : { O: '#EAE2D0', W: '#2B3038', H: '#545E6B', S: '#171A1F', A: '#C99A45' };

  const grid = PIXEL_SPRITES[type];
  const cell = 100 / 16;

  return wrapSvg(
    <g>
      {grid.map((row, y) =>
        row.split('').map((ch, x) => {
          const fill = paletteMap[ch];
          if (!fill) return null;
          return (
            <rect
              key={`${x}-${y}`}
              x={x * cell}
              y={y * cell}
              width={cell + 0.2}
              height={cell + 0.2}
              fill={fill}
            />
          );
        })
      )}
    </g>,
    { crisp: true }
  );
}

/* ==========================================================================
 * 10. NEON GLOW (High-contrast dark core + luminous electric rim)
 * ========================================================================== */

function renderNeon(color: PieceColor, type: PieceType): React.ReactNode {
  const outer = color === 'w' ? '#5FF5FF' : '#FF5CA8';
  const core = color === 'w' ? '#10242B' : '#261020';
  const inner = color === 'w' ? '#E2FEFF' : '#FFD4EA';

  return wrapSvg(
    <g>
      {/* Soft bloom ring */}
      <g opacity={0.32}>
        {stauntonBody(type, { fill: outer, stroke: outer, detail: outer, highlight: outer, shadow: outer, accent: outer }, 11, 'neo')}
      </g>
      {/* Core & crisp bright tube */}
      {stauntonBody(type, { fill: core, stroke: outer, detail: outer, highlight: inner, shadow: core, accent: inner }, 3.4, 'neo')}
    </g>
  );
}

/* ==========================================================================
 * 11. HERALDIC SHIELD (Medieval crest frame + central piece emblem)
 * ========================================================================== */

function renderHeraldic(color: PieceColor, type: PieceType): React.ReactNode {
  const bg = color === 'w' ? '#F3ECDE' : '#21262D';
  const border = color === 'w' ? '#2A2218' : '#E7DEC8';
  const band = color === 'w' ? '#9E7124' : '#C99A45';
  const iconFill = color === 'w' ? '#2A2218' : '#F3ECDE';

  return wrapSvg(
    <g>
      <path
        d="M 16 14 L 84 14 L 84 48 C 84 71 64 84 50 92 C 36 84 16 71 16 48 Z"
        fill={bg}
        stroke={border}
        strokeWidth={4.5}
        strokeLinejoin="round"
      />
      <path
        d="M 22 20 L 78 20 L 78 47 C 78 66 61 77 50 84 C 39 77 22 66 22 47 Z"
        fill="none"
        stroke={band}
        strokeWidth={2.5}
      />
      {/* Centered scaled piece emblem */}
      <g transform="translate(24, 21) scale(0.52)">
        {stauntonBody(
          type,
          { fill: iconFill, stroke: iconFill, detail: bg, highlight: band, shadow: iconFill, accent: band },
          2.8,
          'neo'
        )}
      </g>
    </g>
  );
}

/* ==========================================================================
 * 12. MONOGRAM CRISP (Lathe-turned tournament discs with crisp letterforms)
 * ========================================================================== */

function renderMonogram(color: PieceColor, type: PieceType): React.ReactNode {
  const bg = color === 'w' ? '#FAF5EA' : '#1E242B';
  const fg = color === 'w' ? '#1E1A14' : '#F7F1E6';
  const ring = color === 'w' ? '#9E7124' : '#C99A45';
  const label = type.toUpperCase();
  const pips: Record<PieceType, number> = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };
  const pipCount = pips[type];

  return wrapSvg(
    <g>
      {/* Drop shadow disc */}
      <circle cx={50} cy={53} r={39} fill="rgba(0,0,0,0.28)" />
      {/* Main token */}
      <circle cx={50} cy={49} r={39} fill={bg} stroke={fg} strokeWidth={4.5} />
      <circle cx={50} cy={49} r={32} fill="none" stroke={ring} strokeWidth={2.2} />
      <text
        x={50}
        y={52}
        textAnchor="middle"
        dominantBaseline="central"
        fill={fg}
        fontSize="40"
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        {label}
      </text>
      {/* Value indicator pips */}
      <g>
        {Array.from({ length: Math.min(pipCount, 5) }).map((_, i) => {
          const total = Math.min(pipCount, 5);
          const x = 50 + (i - (total - 1) / 2) * 8;
          return <circle key={i} cx={x} cy={22} r={2.3} fill={ring} />;
        })}
      </g>
    </g>
  );
}

/* ==========================================================================
 * 13. SAMURAI CREST (Feudal Japanese kamon / armor silhouettes)
 * ========================================================================== */

function renderSamurai(color: PieceColor, type: PieceType): React.ReactNode {
  const fill = color === 'w' ? '#F3ECE0' : '#1E1D22';
  const crimson = color === 'w' ? '#A43A32' : '#D45D50';
  const gold = color === 'w' ? '#9E7124' : '#D9B15E';
  const stroke = color === 'w' ? '#231C18' : '#EDE4D2';
  const sw = 3.2;

  switch (type) {
    case 'p':
      // Ashigaru conical jingasa hat soldier
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <path d="M 32 86 C 32 62 38 50 50 48 C 62 50 68 62 68 86 Z" fill={fill} />
          <polygon points="16,46 50,24 84,46" fill={crimson} />
          <circle cx={50} cy={22} r={4.5} fill={gold} />
          <rect x={26} y={80} width={48} height={6} fill={gold} />
        </g>
      );
    case 'r':
      // Torii shrine gate
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <rect x={26} y={32} width={11} height={54} fill={fill} />
          <rect x={63} y={32} width={11} height={54} fill={fill} />
          <path d="M 12 20 Q 50 30 88 20 L 84 30 Q 50 38 16 30 Z" fill={crimson} />
          <rect x={20} y={42} width={60} height={9} fill={fill} />
          <rect x={45} y={29} width={10} height={16} fill={gold} />
          <rect x={20} y={80} width={60} height={7} fill={gold} />
        </g>
      );
    case 'n':
      // Armored cavalry warhorse
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <path d="M 24 86 L 34 52 L 18 46 L 28 32 L 42 14 L 54 22 C 68 28 76 44 74 86 Z" fill={fill} />
          <path d="M 34 38 L 56 32 L 62 46" fill="none" stroke={crimson} strokeWidth={4} />
          <polygon points="48,14 60,8 56,22" fill={gold} />
          <circle cx={38} cy={30} r={3} fill={crimson} stroke="none" />
          <rect x={20} y={80} width={58} height={7} fill={gold} />
        </g>
      );
    case 'b':
      // Yari spearhead crest
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <rect x={32} y={76} width={36} height={10} fill={gold} />
          <polygon points="50,8 66,44 50,76 34,44" fill={fill} />
          <polygon points="50,24 58,44 50,62 42,44" fill={crimson} />
          <line x1={22} y1={52} x2={78} y2={52} stroke={gold} strokeWidth={4} />
        </g>
      );
    case 'q':
      // Royal folding sensu fan crown
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <path d="M 14 44 A 38 38 0 0 1 86 44 L 58 76 L 42 76 Z" fill={fill} />
          <path d="M 24 44 A 28 28 0 0 1 76 44" fill="none" stroke={crimson} strokeWidth={4} />
          <line x1={50} y1={76} x2={50} y2={16} stroke={gold} strokeWidth={2.8} />
          <line x1={50} y1={76} x2={26} y2={28} stroke={gold} strokeWidth={2.4} />
          <line x1={50} y1={76} x2={74} y2={28} stroke={gold} strokeWidth={2.4} />
          <rect x={28} y={76} width={44} height={10} fill={gold} />
        </g>
      );
    case 'k':
      // Shogun kabuto crescent helmet
      return wrapSvg(
        <g stroke={stroke} strokeWidth={sw} strokeLinejoin="round">
          <path d="M 20 82 L 28 56 C 28 34 72 34 72 56 L 80 82 Z" fill={fill} />
          <path d="M 16 26 Q 50 56 84 26 Q 50 42 16 26 Z" fill={gold} />
          <circle cx={50} cy={30} r={7} fill={crimson} />
          <path d="M 26 64 L 74 64 M 23 73 L 77 73" stroke={crimson} strokeWidth={3} />
          <rect x={18} y={80} width={64} height={7} fill={gold} />
        </g>
      );
  }
}

/* ==========================================================================
 * 14. BUILDER FOR STAUNTON-DERIVED FINISHED SETS
 * ========================================================================== */

function makeStauntonSet(
  id: string,
  name: string,
  category: PieceSetCategory,
  description: string,
  variant: StauntonVariant,
  strokeW: number,
  whitePalette: Palette,
  blackPalette: Palette
): PieceSetDefinition {
  return {
    id,
    name,
    category,
    description,
    renderPiece: (color, type) =>
      wrapSvg(stauntonBody(type, color === 'w' ? whitePalette : blackPalette, strokeW, variant), {
        label: `${color === 'w' ? 'White' : 'Black'} ${type}`,
      }),
  };
}

/* ==========================================================================
 * MASTER PIECE SET CATALOG (22 Genuinely Distinct Sets)
 * ========================================================================== */

export const PIECE_SETS: readonly PieceSetDefinition[] = [
  makeStauntonSet(
    'classic-staunton',
    'Classic Staunton',
    'classic',
    'Timeless weighted FIDE tournament Staunton silhouettes in ivory and espresso.',
    'staunton',
    3.2,
    { fill: '#FBF7EE', stroke: '#231D17', detail: '#6F6254', highlight: '#FFFFFF', shadow: '#D8CEBC', accent: '#C99A45' },
    { fill: '#2B2825', stroke: '#12100E', detail: '#A99E90', highlight: '#6D655C', shadow: '#161412', accent: '#C99A45' }
  ),
  makeStauntonSet(
    'neo-flat',
    'Neo Flat',
    'modern',
    'Clean bold vector forms with crisp rounded collars for razor-sharp bullet vision.',
    'neo',
    2.6,
    { fill: '#FFFFFF', stroke: '#262C33', detail: '#B2BBC5', highlight: '#FFFFFF', shadow: '#DCE2E8', accent: '#2F8F6B' },
    { fill: '#2E343B', stroke: '#0F1317', detail: '#7C8794', highlight: '#626C78', shadow: '#1C2026', accent: '#45B389' }
  ),
  makeStauntonSet(
    'tournament-bold',
    'Tournament Bold',
    'classic',
    'Heavy weighted outlines and broad collars engineered for instant board scanning.',
    'tournament',
    4.6,
    { fill: '#F8F2E4', stroke: '#181410', detail: '#594D40', highlight: '#FFFFFF', shadow: '#D2C6B0', accent: '#9E7124' },
    { fill: '#23201C', stroke: '#EFE7D8', detail: '#B8AC99', highlight: '#5A5248', shadow: '#100E0C', accent: '#C99A45' }
  ),
  {
    id: 'minimalist-geometric',
    name: 'Minimalist Geometric',
    category: 'minimal',
    description: 'Pure Bauhaus circles, triangles, diamonds, and plinths with gold/emerald pips.',
    renderPiece: renderGeometric,
  },
  {
    id: 'architectural',
    name: 'Architectural',
    category: 'modern',
    description: 'Modernist skyline volumes with two-tone sunlit facade shading.',
    renderPiece: renderArchitectural,
  },
  makeStauntonSet(
    'glass-translucent',
    'Glass / Translucent',
    'artistic',
    'Frosted crystal glass bodies catching angled icy highlights and sapphire shadows.',
    'glass',
    2.8,
    { fill: '#E8F7FC', stroke: '#356070', detail: '#7BA7B8', highlight: '#FFFFFF', shadow: '#A8D4E2', accent: '#62C2D8' },
    { fill: '#223A4A', stroke: '#B6E2F0', detail: '#72ACC2', highlight: '#D8F6FF', shadow: '#0E1C26', accent: '#5CD0E8' }
  ),
  makeStauntonSet(
    'woodcut-carved',
    'Woodcut Carved',
    'classic',
    'Hand-carved boxwood and dark rosewood pieces accented with vertical grain hatching.',
    'woodcut',
    3.4,
    { fill: '#E8D2A9', stroke: '#3A2612', detail: '#8F6A3B', highlight: '#F8ECD2', shadow: '#BD9B66', accent: '#7D5121' },
    { fill: '#573322', stroke: '#1E0F08', detail: '#C99E76', highlight: '#9B6549', shadow: '#2D170E', accent: '#C99A45' }
  ),
  makeStauntonSet(
    'royal-crown',
    'Royal Crown',
    'classic',
    'Regal jeweled coronets, velvet collars, and gilded finials worthy of a championship.',
    'royal',
    3.2,
    { fill: '#FCF7EC', stroke: '#2A1D12', detail: '#7A5416', highlight: '#FFFFFF', shadow: '#DDD1B8', accent: '#C99A45' },
    { fill: '#2B1B22', stroke: '#F0E4CA', detail: '#C99A45', highlight: '#6A4754', shadow: '#170E12', accent: '#DFB668' }
  ),
  {
    id: 'blueprint-lineart',
    name: 'Blueprint Lineart',
    category: 'minimal',
    description: 'Precision CAD drafting linework framed by crosshairs and corner ticks.',
    renderPiece: renderBlueprint,
  },
  makeStauntonSet(
    'obsidian-gold',
    'Obsidian Gold',
    'artistic',
    'Signature Clubhouse luxury set: alabaster and obsidian trimmed in burnished brass.',
    'obsidian',
    3.0,
    { fill: '#F4EEE2', stroke: '#241C10', detail: '#8B621D', highlight: '#FFFFFF', shadow: '#D8CEB8', accent: '#C99A45' },
    { fill: '#171C19', stroke: '#DFB668', detail: '#C99A45', highlight: '#46524B', shadow: '#0B0E0C', accent: '#C99A45' }
  ),
  {
    id: 'nordic-rune',
    name: 'Nordic Rune',
    category: 'themed',
    description: 'Angular Norse staves etched with runic bronze inlays and forged iron bases.',
    renderPiece: renderNordic,
  },
  {
    id: 'origami-faceted',
    name: 'Origami Faceted',
    category: 'artistic',
    description: 'Low-poly folded paper polygons shaded by crisp directional light planes.',
    renderPiece: renderOrigami,
  },
  {
    id: 'art-deco',
    name: 'Art Deco',
    category: 'artistic',
    description: '1920s stepped ziggurats, sunburst brass crowns, and symmetrical chevrons.',
    renderPiece: renderArtDeco,
  },
  {
    id: 'pixel-8bit',
    name: 'Pixel 8-bit',
    category: 'themed',
    description: 'Hand-plotted crisp 16×16 retro arcade pixel sprites with sharp edges.',
    renderPiece: renderPixel,
  },
  {
    id: 'neon-glow',
    name: 'Neon Glow',
    category: 'modern',
    description: 'Dark anodized silhouettes outlined in luminous cyan and electric magenta.',
    renderPiece: renderNeon,
  },
  {
    id: 'heraldic-shield',
    name: 'Heraldic Shield',
    category: 'themed',
    description: 'Medieval heater shields framing crisp embossed central piece emblems.',
    renderPiece: renderHeraldic,
  },
  {
    id: 'monogram-crisp',
    name: 'Monogram Crisp',
    category: 'minimal',
    description: 'Weighted circular tournament discs with bold P/N/B/R/Q/K typography & value pips.',
    renderPiece: renderMonogram,
  },
  makeStauntonSet(
    'ceramic-round',
    'Ceramic Round',
    'modern',
    'Smooth glazed-porcelain contours with glossy kiln-fired elliptical highlights.',
    'ceramic',
    2.8,
    { fill: '#F7F2E8', stroke: '#3E362E', detail: '#A99C8E', highlight: '#FFFFFF', shadow: '#DAD0BF', accent: '#6B9E8A' },
    { fill: '#2B363B', stroke: '#EAE3D4', detail: '#8FA2AA', highlight: '#6E8590', shadow: '#161D20', accent: '#C99A45' }
  ),
  {
    id: 'origami-wireframe',
    name: 'Origami Wireframe',
    category: 'minimal',
    description: 'Triangulated geometric wireframe meshes with glowing vertex joints.',
    renderPiece: renderOrigamiWireframe,
  },
  makeStauntonSet(
    'retro-arcade',
    'Retro Arcade',
    'themed',
    'Bold sticker-outlined cabinet pieces with vintage horizontal scanline sheen.',
    'retro',
    4.2,
    { fill: '#FFE799', stroke: '#1F1B2E', detail: '#C98A24', highlight: '#FFF9D6', shadow: '#E0B24C', accent: '#FF6B4A' },
    { fill: '#4E448A', stroke: '#F8F4FF', detail: '#9A8FE0', highlight: '#C2BAFA', shadow: '#2A2352', accent: '#00D8F0' }
  ),
  {
    id: 'samurai-crest',
    name: 'Samurai Crest',
    category: 'themed',
    description: 'Feudal kamon motifs: kabuto king, sensu fan queen, torii rook, and yari bishop.',
    renderPiece: renderSamurai,
  },
  makeStauntonSet(
    'marble-bust',
    'Marble Bust',
    'artistic',
    'Classical sculpted Carrara alabaster and Nero Marquina stone veined with satin sheen.',
    'marble',
    3.0,
    { fill: '#EFEDE8', stroke: '#303234', detail: '#8E9296', highlight: '#FFFFFF', shadow: '#CBC8C0', accent: '#B89B5E' },
    { fill: '#35383B', stroke: '#EAE7DF', detail: '#8D9296', highlight: '#B6BBC0', shadow: '#191B1D', accent: '#C9B27D' }
  ),
];

export const DEFAULT_PIECE_SET_ID = 'obsidian-gold';

export const PIECE_SET_MAP: ReadonlyMap<string, PieceSetDefinition> = new Map(
  PIECE_SETS.map((set) => [set.id, set])
);

export function getPieceSet(id?: string | null): PieceSetDefinition {
  if (id) {
    const found = PIECE_SET_MAP.get(id);
    if (found) return found;
  }
  return PIECE_SET_MAP.get(DEFAULT_PIECE_SET_ID) ?? (PIECE_SETS[0] as PieceSetDefinition);
}

/** Convenience helper to render a single piece by set ID directly. */
export function renderChessPiece(
  setId: string | null | undefined,
  color: PieceColor,
  type: PieceType
): React.ReactNode {
  return getPieceSet(setId).renderPiece(color, type);
}
