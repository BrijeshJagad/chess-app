/**
 * 24 Curated Chess Board Color & Texture Themes
 *
 * 100% self-contained CSS gradients & subtle procedural surface patterns
 * (woodgrain, felt, marble veining, linen weave, brushed steel, blueprint grid,
 * paper grain, velvet sheen, bamboo fibers, scanlines). Zero external assets.
 */

export type BoardThemeCategory =
  | 'classic'
  | 'wood'
  | 'stone'
  | 'editorial'
  | 'modern'
  | 'neon';

export type BoardTextureType =
  | 'felt'
  | 'woodgrain'
  | 'marble'
  | 'linen'
  | 'slate'
  | 'metal'
  | 'paper'
  | 'velvet'
  | 'grid'
  | 'bamboo'
  | 'sandstone'
  | 'matte';

export interface BoardTheme {
  id: string;
  name: string;
  category: BoardThemeCategory;
  texture: BoardTextureType;
  description: string;
  lightSquare: string;
  darkSquare: string;
  borderColor: string;
  borderHighlight: string;
  coordLight: string;
  coordDark: string;
  lastMoveLight: string;
  lastMoveDark: string;
  selectedLight: string;
  selectedDark: string;
  validMoveDot: string;
  validCaptureRing: string;
  checkHighlight: string;
  arrowColor: string;
  secondaryArrowColor: string;
  evalWhite: string;
  evalBlack: string;
  lightTextureCss?: string;
  darkTextureCss?: string;
  boardShadow: string;
}

/* Reusable procedural CSS texture overlays (subtle, non-distracting) */
const TEX_WOOD_LIGHT =
  'repeating-linear-gradient(96deg, rgba(120,76,34,0.03) 0px, rgba(120,76,34,0.03) 2px, transparent 2px, transparent 7px), linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(0,0,0,0.05) 100%)';
const TEX_WOOD_DARK =
  'repeating-linear-gradient(94deg, rgba(0,0,0,0.10) 0px, rgba(0,0,0,0.10) 2px, transparent 2px, transparent 8px), linear-gradient(180deg, rgba(255,235,205,0.06) 0%, rgba(0,0,0,0.14) 100%)';
const TEX_WOOD_WARM_DARK =
  'repeating-linear-gradient(88deg, rgba(255,200,140,0.05) 0px, rgba(255,200,140,0.05) 1px, transparent 1px, transparent 6px), repeating-linear-gradient(92deg, rgba(0,0,0,0.12) 0px, transparent 3px, transparent 9px)';

const TEX_FELT_LIGHT =
  'radial-gradient(rgba(0,0,0,0.035) 1px, transparent 0), linear-gradient(135deg, rgba(255,255,255,0.06) 0%, rgba(0,0,0,0.04) 100%)';
const TEX_FELT_DARK =
  'radial-gradient(rgba(255,255,255,0.045) 1px, transparent 0), linear-gradient(135deg, rgba(255,255,255,0.04) 0%, rgba(0,0,0,0.12) 100%)';

const TEX_MARBLE_LIGHT =
  'linear-gradient(127deg, transparent 0%, rgba(120,120,130,0.08) 42%, transparent 45%, rgba(255,255,255,0.22) 70%, transparent 74%), linear-gradient(38deg, rgba(0,0,0,0.03) 0%, transparent 55%)';
const TEX_MARBLE_DARK =
  'linear-gradient(133deg, transparent 0%, rgba(255,255,255,0.09) 34%, transparent 37%, rgba(255,255,255,0.04) 68%, transparent 72%), linear-gradient(22deg, rgba(0,0,0,0.16) 0%, transparent 60%)';

const TEX_LINEN_LIGHT =
  'repeating-linear-gradient(0deg, rgba(80,70,50,0.03) 0px, rgba(80,70,50,0.03) 1px, transparent 1px, transparent 4px), repeating-linear-gradient(90deg, rgba(80,70,50,0.025) 0px, rgba(80,70,50,0.025) 1px, transparent 1px, transparent 4px)';
const TEX_LINEN_DARK =
  'repeating-linear-gradient(0deg, rgba(255,255,255,0.035) 0px, rgba(255,255,255,0.035) 1px, transparent 1px, transparent 4px), repeating-linear-gradient(90deg, rgba(0,0,0,0.06) 0px, rgba(0,0,0,0.06) 1px, transparent 1px, transparent 4px)';

const TEX_METAL_LIGHT =
  'repeating-linear-gradient(0deg, rgba(255,255,255,0.09) 0px, rgba(255,255,255,0.09) 1px, transparent 1px, transparent 3px), linear-gradient(135deg, rgba(255,255,255,0.16) 0%, rgba(0,0,0,0.06) 100%)';
const TEX_METAL_DARK =
  'repeating-linear-gradient(0deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, transparent 1px, transparent 3px), linear-gradient(135deg, rgba(255,255,255,0.07) 0%, rgba(0,0,0,0.16) 100%)';

const TEX_SLATE_LIGHT =
  'linear-gradient(148deg, rgba(255,255,255,0.12) 0%, transparent 45%, rgba(0,0,0,0.06) 100%)';
const TEX_SLATE_DARK =
  'linear-gradient(148deg, rgba(255,255,255,0.07) 0%, transparent 40%, rgba(0,0,0,0.18) 100%)';

const TEX_PAPER_LIGHT =
  'radial-gradient(rgba(70,55,35,0.035) 1px, transparent 0), linear-gradient(160deg, rgba(255,255,255,0.12) 0%, rgba(160,130,90,0.05) 100%)';
const TEX_PAPER_DARK =
  'radial-gradient(rgba(255,245,225,0.035) 1px, transparent 0), linear-gradient(160deg, rgba(255,255,255,0.04) 0%, rgba(0,0,0,0.12) 100%)';

const TEX_VELVET_DARK =
  'radial-gradient(ellipse at 30% 25%, rgba(255,255,255,0.09) 0%, rgba(0,0,0,0.16) 75%)';
const TEX_BAMBOO_LIGHT =
  'repeating-linear-gradient(90deg, rgba(130,110,50,0.06) 0px, rgba(130,110,50,0.06) 1px, transparent 1px, transparent 5px), linear-gradient(0deg, rgba(0,0,0,0.04) 0%, transparent 18%, transparent 82%, rgba(255,255,255,0.08) 100%)';
const TEX_BAMBOO_DARK =
  'repeating-linear-gradient(90deg, rgba(0,0,0,0.10) 0px, rgba(0,0,0,0.10) 1px, transparent 1px, transparent 5px), linear-gradient(0deg, rgba(0,0,0,0.14) 0%, transparent 20%, transparent 80%, rgba(255,240,180,0.06) 100%)';

const TEX_GRID_BLUEPRINT_LIGHT =
  'linear-gradient(rgba(255,255,255,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.12) 1px, transparent 1px)';
const TEX_GRID_BLUEPRINT_DARK =
  'linear-gradient(rgba(120,210,255,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(120,210,255,0.12) 1px, transparent 1px)';

const TEX_SCANLINE_CYBER =
  'repeating-linear-gradient(0deg, rgba(0,240,255,0.04) 0px, rgba(0,240,255,0.04) 1px, transparent 1px, transparent 4px)';

export const BOARD_THEME_CATEGORIES: ReadonlyArray<{ id: BoardThemeCategory; label: string }> = [
  { id: 'classic', label: 'Classic' },
  { id: 'wood', label: 'Wood' },
  { id: 'stone', label: 'Stone & Metal' },
  { id: 'editorial', label: 'Editorial' },
  { id: 'modern', label: 'Modern' },
  { id: 'neon', label: 'Atmospheric' },
];

export const BOARD_THEMES: readonly BoardTheme[] = [
  {
    id: 'parchment-espresso',
    name: 'Parchment & Espresso',
    category: 'classic',
    texture: 'paper',
    description: 'Signature Clubhouse board: warm antique parchment paired with roasted espresso.',
    lightSquare: '#EAE0CE',
    darkSquare: '#5C4433',
    borderColor: '#2B2118',
    borderHighlight: '#C99A45',
    coordLight: '#5C4433',
    coordDark: '#E6DAC4',
    lastMoveLight: 'rgba(201, 154, 69, 0.48)',
    lastMoveDark: 'rgba(214, 168, 76, 0.44)',
    selectedLight: 'rgba(47, 143, 107, 0.56)',
    selectedDark: 'rgba(69, 179, 137, 0.54)',
    validMoveDot: 'rgba(30, 22, 14, 0.30)',
    validCaptureRing: 'rgba(201, 154, 69, 0.72)',
    checkHighlight: 'radial-gradient(circle, rgba(220,62,62,0.92) 0%, rgba(168,32,32,0.58) 58%, transparent 78%)',
    arrowColor: 'rgba(47, 143, 107, 0.88)',
    secondaryArrowColor: 'rgba(201, 154, 69, 0.84)',
    evalWhite: '#F2ECE1',
    evalBlack: '#211A14',
    lightTextureCss: TEX_PAPER_LIGHT,
    darkTextureCss: TEX_PAPER_DARK,
    boardShadow: '0 24px 56px -12px rgba(0,0,0,0.56), 0 0 0 1px rgba(201,154,69,0.28)',
  },
  {
    id: 'tournament-emerald',
    name: 'Tournament Emerald',
    category: 'classic',
    texture: 'felt',
    description: 'Crisp USCF/FIDE tournament club felt in deep emerald and warm buff.',
    lightSquare: '#EEEED2',
    darkSquare: '#4D7D57',
    borderColor: '#253D2A',
    borderHighlight: '#6DA478',
    coordLight: '#4D7D57',
    coordDark: '#EEEED2',
    lastMoveLight: 'rgba(246, 232, 92, 0.56)',
    lastMoveDark: 'rgba(218, 224, 64, 0.44)',
    selectedLight: 'rgba(201, 154, 69, 0.54)',
    selectedDark: 'rgba(201, 154, 69, 0.58)',
    validMoveDot: 'rgba(18, 32, 22, 0.28)',
    validCaptureRing: 'rgba(18, 32, 22, 0.34)',
    checkHighlight: 'radial-gradient(circle, rgba(235,64,52,0.92) 0%, rgba(185,28,28,0.55) 60%, transparent 78%)',
    arrowColor: 'rgba(245, 178, 52, 0.90)',
    secondaryArrowColor: 'rgba(56, 189, 248, 0.82)',
    evalWhite: '#F4F4E6',
    evalBlack: '#1E2A21',
    lightTextureCss: TEX_FELT_LIGHT,
    darkTextureCss: TEX_FELT_DARK,
    boardShadow: '0 22px 50px -12px rgba(0,0,0,0.52)',
  },
  {
    id: 'walnut-classic',
    name: 'Walnut Classic',
    category: 'wood',
    texture: 'woodgrain',
    description: 'Hand-oiled American walnut and satin hard maple tournament timber.',
    lightSquare: '#E7CFAF',
    darkSquare: '#8B5A34',
    borderColor: '#4A2E19',
    borderHighlight: '#B68553',
    coordLight: '#734826',
    coordDark: '#F0DEC5',
    lastMoveLight: 'rgba(232, 198, 72, 0.52)',
    lastMoveDark: 'rgba(232, 198, 72, 0.40)',
    selectedLight: 'rgba(72, 156, 118, 0.54)',
    selectedDark: 'rgba(72, 156, 118, 0.56)',
    validMoveDot: 'rgba(42, 24, 10, 0.30)',
    validCaptureRing: 'rgba(42, 24, 10, 0.36)',
    checkHighlight: 'radial-gradient(circle, rgba(226,56,46,0.94) 0%, rgba(153,27,27,0.58) 60%, transparent 78%)',
    arrowColor: 'rgba(47, 143, 107, 0.90)',
    secondaryArrowColor: 'rgba(232, 182, 58, 0.86)',
    evalWhite: '#F2E5D2',
    evalBlack: '#2E1E12',
    lightTextureCss: TEX_WOOD_LIGHT,
    darkTextureCss: TEX_WOOD_DARK,
    boardShadow: '0 24px 54px -10px rgba(0,0,0,0.58)',
  },
  {
    id: 'royal-mahogany',
    name: 'Royal Mahogany',
    category: 'wood',
    texture: 'woodgrain',
    description: 'Deep lacquered Honduran mahogany contrasted with warm ivory veneer.',
    lightSquare: '#F0DEC8',
    darkSquare: '#6E2F23',
    borderColor: '#3A1711',
    borderHighlight: '#C99A45',
    coordLight: '#6E2F23',
    coordDark: '#F4E5D2',
    lastMoveLight: 'rgba(224, 179, 64, 0.52)',
    lastMoveDark: 'rgba(235, 192, 82, 0.46)',
    selectedLight: 'rgba(54, 142, 126, 0.56)',
    selectedDark: 'rgba(70, 178, 158, 0.56)',
    validMoveDot: 'rgba(38, 14, 10, 0.28)',
    validCaptureRing: 'rgba(201, 154, 69, 0.72)',
    checkHighlight: 'radial-gradient(circle, rgba(255,82,82,0.95) 0%, rgba(176,18,18,0.55) 60%, transparent 78%)',
    arrowColor: 'rgba(224, 179, 64, 0.90)',
    secondaryArrowColor: 'rgba(69, 179, 137, 0.85)',
    evalWhite: '#F6EBDD',
    evalBlack: '#2B1410',
    lightTextureCss: TEX_WOOD_LIGHT,
    darkTextureCss: TEX_WOOD_WARM_DARK,
    boardShadow: '0 24px 54px -10px rgba(0,0,0,0.60)',
  },
  {
    id: 'nordic-birch',
    name: 'Nordic Birch',
    category: 'wood',
    texture: 'woodgrain',
    description: 'Minimalist Scandinavian bleached birch paired with cool smoked ash.',
    lightSquare: '#F0ECE3',
    darkSquare: '#A69580',
    borderColor: '#695C4C',
    borderHighlight: '#CFC4B4',
    coordLight: '#6C5F4F',
    coordDark: '#F7F4EE',
    lastMoveLight: 'rgba(207, 168, 72, 0.44)',
    lastMoveDark: 'rgba(220, 184, 84, 0.42)',
    selectedLight: 'rgba(68, 122, 132, 0.48)',
    selectedDark: 'rgba(78, 140, 152, 0.52)',
    validMoveDot: 'rgba(46, 40, 32, 0.26)',
    validCaptureRing: 'rgba(46, 40, 32, 0.34)',
    checkHighlight: 'radial-gradient(circle, rgba(220,68,62,0.90) 0%, rgba(170,40,36,0.52) 60%, transparent 78%)',
    arrowColor: 'rgba(47, 130, 118, 0.88)',
    secondaryArrowColor: 'rgba(186, 136, 42, 0.86)',
    evalWhite: '#F6F3EC',
    evalBlack: '#3A342B',
    lightTextureCss: TEX_WOOD_LIGHT,
    darkTextureCss: TEX_WOOD_DARK,
    boardShadow: '0 20px 46px -12px rgba(32,26,20,0.34)',
  },
  {
    id: 'bamboo-grove',
    name: 'Bamboo Grove',
    category: 'wood',
    texture: 'bamboo',
    description: 'Calm East Asian woven bamboo grain with matcha-shaded timber.',
    lightSquare: '#E7E4C8',
    darkSquare: '#7C8E5B',
    borderColor: '#3F4B2C',
    borderHighlight: '#A7B586',
    coordLight: '#5A6940',
    coordDark: '#F0EED9',
    lastMoveLight: 'rgba(228, 186, 56, 0.50)',
    lastMoveDark: 'rgba(234, 198, 76, 0.42)',
    selectedLight: 'rgba(56, 128, 114, 0.50)',
    selectedDark: 'rgba(56, 128, 114, 0.54)',
    validMoveDot: 'rgba(34, 42, 22, 0.26)',
    validCaptureRing: 'rgba(34, 42, 22, 0.34)',
    checkHighlight: 'radial-gradient(circle, rgba(225,64,54,0.92) 0%, rgba(168,32,28,0.56) 60%, transparent 78%)',
    arrowColor: 'rgba(218, 152, 42, 0.90)',
    secondaryArrowColor: 'rgba(64, 150, 134, 0.84)',
    evalWhite: '#F2F0DF',
    evalBlack: '#29321E',
    lightTextureCss: TEX_BAMBOO_LIGHT,
    darkTextureCss: TEX_BAMBOO_DARK,
    boardShadow: '0 22px 48px -12px rgba(0,0,0,0.46)',
  },
  {
    id: 'midnight-obsidian',
    name: 'Midnight Obsidian',
    category: 'stone',
    texture: 'slate',
    description: 'Sleek volcanic obsidian squares softened by brushed graphite ash.',
    lightSquare: '#586069',
    darkSquare: '#232830',
    borderColor: '#0F1216',
    borderHighlight: '#6E7884',
    coordLight: '#D0D7DE',
    coordDark: '#8D98A5',
    lastMoveLight: 'rgba(201, 154, 69, 0.46)',
    lastMoveDark: 'rgba(201, 154, 69, 0.38)',
    selectedLight: 'rgba(72, 168, 140, 0.48)',
    selectedDark: 'rgba(72, 168, 140, 0.48)',
    validMoveDot: 'rgba(242, 236, 225, 0.32)',
    validCaptureRing: 'rgba(201, 154, 69, 0.65)',
    checkHighlight: 'radial-gradient(circle, rgba(242,78,78,0.92) 0%, rgba(178,34,34,0.55) 60%, transparent 78%)',
    arrowColor: 'rgba(223, 182, 104, 0.90)',
    secondaryArrowColor: 'rgba(69, 179, 137, 0.86)',
    evalWhite: '#DDE3E9',
    evalBlack: '#121519',
    lightTextureCss: TEX_SLATE_LIGHT,
    darkTextureCss: TEX_SLATE_DARK,
    boardShadow: '0 26px 60px -12px rgba(0,0,0,0.72)',
  },
  {
    id: 'arctic-slate',
    name: 'Arctic Slate',
    category: 'stone',
    texture: 'slate',
    description: 'Glacial quartz light squares balanced against blue-grey alpine slate.',
    lightSquare: '#DCE4EC',
    darkSquare: '#607B93',
    borderColor: '#2D4153',
    borderHighlight: '#8DA9C2',
    coordLight: '#425B72',
    coordDark: '#EBF1F6',
    lastMoveLight: 'rgba(130, 198, 224, 0.56)',
    lastMoveDark: 'rgba(148, 212, 236, 0.44)',
    selectedLight: 'rgba(214, 168, 68, 0.50)',
    selectedDark: 'rgba(214, 168, 68, 0.52)',
    validMoveDot: 'rgba(22, 36, 52, 0.28)',
    validCaptureRing: 'rgba(22, 36, 52, 0.34)',
    checkHighlight: 'radial-gradient(circle, rgba(235,66,78,0.92) 0%, rgba(175,30,42,0.55) 60%, transparent 78%)',
    arrowColor: 'rgba(42, 157, 143, 0.88)',
    secondaryArrowColor: 'rgba(224, 164, 56, 0.85)',
    evalWhite: '#F0F4F8',
    evalBlack: '#22303D',
    lightTextureCss: TEX_SLATE_LIGHT,
    darkTextureCss: TEX_SLATE_DARK,
    boardShadow: '0 22px 50px -12px rgba(15,28,42,0.42)',
  },
  {
    id: 'marble-imperial',
    name: 'Marble Imperial',
    category: 'stone',
    texture: 'marble',
    description: 'Honed Carrara white marble veined beside dark Nero Marquina stone.',
    lightSquare: '#EAE8E4',
    darkSquare: '#3F4447',
    borderColor: '#1E2123',
    borderHighlight: '#C9B27D',
    coordLight: '#4B5054',
    coordDark: '#E2E0DC',
    lastMoveLight: 'rgba(201, 164, 88, 0.46)',
    lastMoveDark: 'rgba(201, 164, 88, 0.40)',
    selectedLight: 'rgba(54, 138, 122, 0.46)',
    selectedDark: 'rgba(68, 168, 148, 0.48)',
    validMoveDot: 'rgba(30, 32, 34, 0.30)',
    validCaptureRing: 'rgba(201, 164, 88, 0.72)',
    checkHighlight: 'radial-gradient(circle, rgba(226,64,64,0.92) 0%, rgba(164,28,28,0.58) 60%, transparent 78%)',
    arrowColor: 'rgba(201, 154, 69, 0.90)',
    secondaryArrowColor: 'rgba(58, 166, 138, 0.85)',
    evalWhite: '#F4F3F0',
    evalBlack: '#1C1F21',
    lightTextureCss: TEX_MARBLE_LIGHT,
    darkTextureCss: TEX_MARBLE_DARK,
    boardShadow: '0 24px 56px -12px rgba(0,0,0,0.58)',
  },
  {
    id: 'graphite-steel',
    name: 'Graphite Steel',
    category: 'stone',
    texture: 'metal',
    description: 'Precision CNC-brushed titanium and dark anodized gunmetal squares.',
    lightSquare: '#AEB5BE',
    darkSquare: '#474F59',
    borderColor: '#22262C',
    borderHighlight: '#7E8894',
    coordLight: '#2E343C',
    coordDark: '#DCE1E7',
    lastMoveLight: 'rgba(232, 180, 60, 0.48)',
    lastMoveDark: 'rgba(232, 180, 60, 0.42)',
    selectedLight: 'rgba(54, 164, 148, 0.50)',
    selectedDark: 'rgba(54, 164, 148, 0.54)',
    validMoveDot: 'rgba(18, 22, 28, 0.32)',
    validCaptureRing: 'rgba(232, 180, 60, 0.65)',
    checkHighlight: 'radial-gradient(circle, rgba(240,68,68,0.92) 0%, rgba(176,28,28,0.58) 60%, transparent 78%)',
    arrowColor: 'rgba(235, 178, 52, 0.90)',
    secondaryArrowColor: 'rgba(72, 198, 168, 0.86)',
    evalWhite: '#E2E6EB',
    evalBlack: '#1F242A',
    lightTextureCss: TEX_METAL_LIGHT,
    darkTextureCss: TEX_METAL_DARK,
    boardShadow: '0 24px 52px -12px rgba(0,0,0,0.62)',
  },
  {
    id: 'copper-patina',
    name: 'Copper Patina',
    category: 'stone',
    texture: 'metal',
    description: 'Oxidized verdigris bronze contrasted with warm brushed pale copper.',
    lightSquare: '#E0C7B0',
    darkSquare: '#3F6F6B',
    borderColor: '#1E3A38',
    borderHighlight: '#B8845C',
    coordLight: '#2F5552',
    coordDark: '#F0DFCF',
    lastMoveLight: 'rgba(218, 162, 72, 0.52)',
    lastMoveDark: 'rgba(228, 176, 86, 0.44)',
    selectedLight: 'rgba(196, 118, 72, 0.50)',
    selectedDark: 'rgba(214, 134, 86, 0.52)',
    validMoveDot: 'rgba(20, 38, 36, 0.28)',
    validCaptureRing: 'rgba(184, 132, 92, 0.72)',
    checkHighlight: 'radial-gradient(circle, rgba(235,72,62,0.92) 0%, rgba(170,32,26,0.56) 60%, transparent 78%)',
    arrowColor: 'rgba(218, 146, 62, 0.90)',
    secondaryArrowColor: 'rgba(92, 204, 186, 0.84)',
    evalWhite: '#F0E1D2',
    evalBlack: '#1D3331',
    lightTextureCss: TEX_METAL_LIGHT,
    darkTextureCss: TEX_METAL_DARK,
    boardShadow: '0 24px 54px -12px rgba(0,0,0,0.54)',
  },
  {
    id: 'terracotta-clay',
    name: 'Terracotta Clay',
    category: 'editorial',
    texture: 'sandstone',
    description: 'Sun-baked Mediterranean kiln terracotta and pale travertine cream.',
    lightSquare: '#F2E2CF',
    darkSquare: '#B46042',
    borderColor: '#5D2E1E',
    borderHighlight: '#D88D6E',
    coordLight: '#8E462C',
    coordDark: '#F8ECE0',
    lastMoveLight: 'rgba(232, 186, 66, 0.52)',
    lastMoveDark: 'rgba(242, 204, 92, 0.44)',
    selectedLight: 'rgba(54, 128, 114, 0.50)',
    selectedDark: 'rgba(66, 148, 132, 0.54)',
    validMoveDot: 'rgba(58, 28, 18, 0.28)',
    validCaptureRing: 'rgba(58, 28, 18, 0.36)',
    checkHighlight: 'radial-gradient(circle, rgba(220,38,38,0.94) 0%, rgba(145,20,20,0.58) 60%, transparent 78%)',
    arrowColor: 'rgba(42, 138, 118, 0.90)',
    secondaryArrowColor: 'rgba(235, 194, 68, 0.88)',
    evalWhite: '#F8EEE2',
    evalBlack: '#3F2016',
    lightTextureCss: TEX_PAPER_LIGHT,
    darkTextureCss: TEX_PAPER_DARK,
    boardShadow: '0 22px 50px -12px rgba(48,20,10,0.44)',
  },
  {
    id: 'desert-sandstone',
    name: 'Desert Sandstone',
    category: 'editorial',
    texture: 'sandstone',
    description: 'Warm Sahara dune ochre and carved cream sandstone slabs.',
    lightSquare: '#F0E3C7',
    darkSquare: '#B98C56',
    borderColor: '#664825',
    borderHighlight: '#D7B282',
    coordLight: '#7D5B30',
    coordDark: '#F7EEDB',
    lastMoveLight: 'rgba(235, 198, 56, 0.48)',
    lastMoveDark: 'rgba(244, 212, 78, 0.42)',
    selectedLight: 'rgba(52, 132, 126, 0.48)',
    selectedDark: 'rgba(62, 152, 144, 0.52)',
    validMoveDot: 'rgba(62, 42, 18, 0.28)',
    validCaptureRing: 'rgba(62, 42, 18, 0.36)',
    checkHighlight: 'radial-gradient(circle, rgba(225,58,52,0.92) 0%, rgba(164,26,24,0.56) 60%, transparent 78%)',
    arrowColor: 'rgba(42, 136, 128, 0.90)',
    secondaryArrowColor: 'rgba(186, 98, 42, 0.86)',
    evalWhite: '#F7EFDF',
    evalBlack: '#422F18',
    lightTextureCss: TEX_PAPER_LIGHT,
    darkTextureCss: TEX_PAPER_DARK,
    boardShadow: '0 22px 48px -12px rgba(56,36,14,0.42)',
  },
  {
    id: 'olive-linen',
    name: 'Olive Linen',
    category: 'editorial',
    texture: 'linen',
    description: 'Woven archival linen bookcloth in muted olive moss and flax ivory.',
    lightSquare: '#EBE7D8',
    darkSquare: '#768262',
    borderColor: '#3E4632',
    borderHighlight: '#A3AE8E',
    coordLight: '#555F45',
    coordDark: '#F2EFE3',
    lastMoveLight: 'rgba(220, 180, 62, 0.48)',
    lastMoveDark: 'rgba(228, 192, 82, 0.42)',
    selectedLight: 'rgba(164, 108, 62, 0.48)',
    selectedDark: 'rgba(182, 124, 72, 0.52)',
    validMoveDot: 'rgba(34, 40, 26, 0.28)',
    validCaptureRing: 'rgba(34, 40, 26, 0.35)',
    checkHighlight: 'radial-gradient(circle, rgba(220,62,56,0.92) 0%, rgba(162,28,24,0.55) 60%, transparent 78%)',
    arrowColor: 'rgba(201, 142, 46, 0.90)',
    secondaryArrowColor: 'rgba(66, 134, 128, 0.86)',
    evalWhite: '#F3F0E4',
    evalBlack: '#2E3424',
    lightTextureCss: TEX_LINEN_LIGHT,
    darkTextureCss: TEX_LINEN_DARK,
    boardShadow: '0 22px 48px -12px rgba(24,28,18,0.42)',
  },
  {
    id: 'monochrome-ink',
    name: 'Monochrome Ink',
    category: 'editorial',
    texture: 'paper',
    description: 'High-contrast letterpress cotton paper paired with Japanese sumi ink.',
    lightSquare: '#EFECE6',
    darkSquare: '#3A3A38',
    borderColor: '#191918',
    borderHighlight: '#8E8C86',
    coordLight: '#3A3A38',
    coordDark: '#EAE7E0',
    lastMoveLight: 'rgba(180, 152, 92, 0.46)',
    lastMoveDark: 'rgba(198, 168, 104, 0.40)',
    selectedLight: 'rgba(84, 118, 112, 0.48)',
    selectedDark: 'rgba(104, 142, 136, 0.48)',
    validMoveDot: 'rgba(24, 24, 22, 0.30)',
    validCaptureRing: 'rgba(180, 152, 92, 0.72)',
    checkHighlight: 'radial-gradient(circle, rgba(220,56,56,0.92) 0%, rgba(152,24,24,0.56) 60%, transparent 78%)',
    arrowColor: 'rgba(196, 146, 52, 0.90)',
    secondaryArrowColor: 'rgba(72, 146, 132, 0.85)',
    evalWhite: '#F5F3EE',
    evalBlack: '#1C1C1B',
    lightTextureCss: TEX_PAPER_LIGHT,
    darkTextureCss: TEX_PAPER_DARK,
    boardShadow: '0 22px 50px -12px rgba(0,0,0,0.48)',
  },
  {
    id: 'burgundy-velvet',
    name: 'Burgundy Velvet',
    category: 'editorial',
    texture: 'velvet',
    description: 'Old-world parlor wine velvet framed beside warm champagne cream.',
    lightSquare: '#EFE3D6',
    darkSquare: '#6B2838',
    borderColor: '#36121B',
    borderHighlight: '#C99A45',
    coordLight: '#6B2838',
    coordDark: '#F2E5D8',
    lastMoveLight: 'rgba(220, 174, 72, 0.50)',
    lastMoveDark: 'rgba(232, 188, 86, 0.44)',
    selectedLight: 'rgba(54, 142, 118, 0.50)',
    selectedDark: 'rgba(72, 168, 140, 0.54)',
    validMoveDot: 'rgba(42, 14, 22, 0.28)',
    validCaptureRing: 'rgba(201, 154, 69, 0.72)',
    checkHighlight: 'radial-gradient(circle, rgba(255,78,78,0.94) 0%, rgba(180,22,22,0.58) 60%, transparent 78%)',
    arrowColor: 'rgba(223, 182, 104, 0.92)',
    secondaryArrowColor: 'rgba(72, 182, 146, 0.86)',
    evalWhite: '#F5EBE0',
    evalBlack: '#2B1017',
    lightTextureCss: TEX_FELT_LIGHT,
    darkTextureCss: TEX_VELVET_DARK,
    boardShadow: '0 24px 56px -12px rgba(0,0,0,0.58)',
  },
  {
    id: 'cherry-blossom',
    name: 'Cherry Blossom',
    category: 'modern',
    texture: 'matte',
    description: 'Soft sakura blush squares set against muted dusk rosewood.',
    lightSquare: '#F8E9EC',
    darkSquare: '#B06E7D',
    borderColor: '#5C343E',
    borderHighlight: '#DDA5B2',
    coordLight: '#8E505E',
    coordDark: '#FCF1F3',
    lastMoveLight: 'rgba(244, 198, 112, 0.52)',
    lastMoveDark: 'rgba(248, 210, 128, 0.44)',
    selectedLight: 'rgba(112, 148, 168, 0.50)',
    selectedDark: 'rgba(126, 166, 188, 0.54)',
    validMoveDot: 'rgba(66, 30, 40, 0.26)',
    validCaptureRing: 'rgba(66, 30, 40, 0.34)',
    checkHighlight: 'radial-gradient(circle, rgba(220,44,68,0.92) 0%, rgba(154,22,42,0.56) 60%, transparent 78%)',
    arrowColor: 'rgba(72, 138, 152, 0.88)',
    secondaryArrowColor: 'rgba(222, 156, 62, 0.86)',
    evalWhite: '#FCF2F4',
    evalBlack: '#44262D',
    boardShadow: '0 22px 48px -12px rgba(68,26,38,0.34)',
  },
  {
    id: 'coral-reef',
    name: 'Coral Reef',
    category: 'modern',
    texture: 'matte',
    description: 'Sunlit seafoam ivory contrasted with warm coastal reef coral.',
    lightSquare: '#ECF4F1',
    darkSquare: '#3F8E94',
    borderColor: '#1E4E52',
    borderHighlight: '#F09076',
    coordLight: '#2A6A70',
    coordDark: '#F0F9F7',
    lastMoveLight: 'rgba(244, 152, 112, 0.48)',
    lastMoveDark: 'rgba(244, 162, 122, 0.46)',
    selectedLight: 'rgba(240, 198, 78, 0.54)',
    selectedDark: 'rgba(240, 198, 78, 0.52)',
    validMoveDot: 'rgba(20, 48, 52, 0.28)',
    validCaptureRing: 'rgba(240, 132, 98, 0.72)',
    checkHighlight: 'radial-gradient(circle, rgba(235,62,62,0.92) 0%, rgba(170,28,28,0.56) 60%, transparent 78%)',
    arrowColor: 'rgba(242, 132, 96, 0.90)',
    secondaryArrowColor: 'rgba(238, 192, 68, 0.88)',
    evalWhite: '#F1F8F6',
    evalBlack: '#183C40',
    boardShadow: '0 22px 48px -12px rgba(18,52,56,0.40)',
  },
  {
    id: 'amethyst-dusk',
    name: 'Amethyst Dusk',
    category: 'modern',
    texture: 'felt',
    description: 'Twilight plum stone balanced with cool pearl-lavender squares.',
    lightSquare: '#E7E1EE',
    darkSquare: '#6E5485',
    borderColor: '#362745',
    borderHighlight: '#A78CC2',
    coordLight: '#563F6B',
    coordDark: '#F1ECF6',
    lastMoveLight: 'rgba(232, 188, 86, 0.50)',
    lastMoveDark: 'rgba(238, 198, 102, 0.42)',
    selectedLight: 'rgba(72, 168, 152, 0.48)',
    selectedDark: 'rgba(84, 186, 168, 0.52)',
    validMoveDot: 'rgba(34, 22, 46, 0.28)',
    validCaptureRing: 'rgba(220, 178, 84, 0.68)',
    checkHighlight: 'radial-gradient(circle, rgba(238,68,84,0.92) 0%, rgba(176,28,44,0.56) 60%, transparent 78%)',
    arrowColor: 'rgba(232, 182, 74, 0.90)',
    secondaryArrowColor: 'rgba(74, 190, 166, 0.86)',
    evalWhite: '#F2EEF6',
    evalBlack: '#291D34',
    lightTextureCss: TEX_FELT_LIGHT,
    darkTextureCss: TEX_FELT_DARK,
    boardShadow: '0 22px 50px -12px rgba(24,14,34,0.48)',
  },
  {
    id: 'solar-amber',
    name: 'Solar Amber',
    category: 'modern',
    texture: 'woodgrain',
    description: 'Radiant honey amber and smoked bronze inspired by brass club trophies.',
    lightSquare: '#F4E4B8',
    darkSquare: '#A66F24',
    borderColor: '#52340C',
    borderHighlight: '#E0B454',
    coordLight: '#7A4F14',
    coordDark: '#FAF1D6',
    lastMoveLight: 'rgba(64, 162, 128, 0.44)',
    lastMoveDark: 'rgba(76, 182, 144, 0.44)',
    selectedLight: 'rgba(228, 118, 48, 0.48)',
    selectedDark: 'rgba(242, 134, 62, 0.50)',
    validMoveDot: 'rgba(54, 34, 8, 0.28)',
    validCaptureRing: 'rgba(54, 34, 8, 0.36)',
    checkHighlight: 'radial-gradient(circle, rgba(226,48,48,0.94) 0%, rgba(162,22,22,0.58) 60%, transparent 78%)',
    arrowColor: 'rgba(42, 146, 112, 0.90)',
    secondaryArrowColor: 'rgba(186, 62, 48, 0.84)',
    evalWhite: '#FAF1D6',
    evalBlack: '#38230A',
    lightTextureCss: TEX_WOOD_LIGHT,
    darkTextureCss: TEX_WOOD_DARK,
    boardShadow: '0 22px 52px -12px rgba(48,28,6,0.50)',
  },
  {
    id: 'blueprint-grid',
    name: 'Blueprint Grid',
    category: 'neon',
    texture: 'grid',
    description: 'Technical architectural cyanotype drafting board with crisp hairlines.',
    lightSquare: '#3F76A8',
    darkSquare: '#1B3F66',
    borderColor: '#0E243D',
    borderHighlight: '#7EC8F0',
    coordLight: '#EAF6FF',
    coordDark: '#9CD2F2',
    lastMoveLight: 'rgba(255, 208, 92, 0.46)',
    lastMoveDark: 'rgba(255, 208, 92, 0.38)',
    selectedLight: 'rgba(82, 232, 198, 0.44)',
    selectedDark: 'rgba(82, 232, 198, 0.42)',
    validMoveDot: 'rgba(220, 244, 255, 0.42)',
    validCaptureRing: 'rgba(255, 214, 102, 0.72)',
    checkHighlight: 'radial-gradient(circle, rgba(255,88,88,0.94) 0%, rgba(196,32,32,0.56) 60%, transparent 78%)',
    arrowColor: 'rgba(255, 208, 92, 0.92)',
    secondaryArrowColor: 'rgba(86, 232, 198, 0.86)',
    evalWhite: '#E6F4FF',
    evalBlack: '#0D2238',
    lightTextureCss: TEX_GRID_BLUEPRINT_LIGHT,
    darkTextureCss: TEX_GRID_BLUEPRINT_DARK,
    boardShadow: '0 24px 56px -12px rgba(6,18,32,0.68), 0 0 0 1px rgba(126,200,240,0.32)',
  },
  {
    id: 'cyberpunk-pulse',
    name: 'Cyberpunk Pulse',
    category: 'neon',
    texture: 'grid',
    description: 'Obsidian nightgrid infused with subtle cyan scanlines and electric highlights.',
    lightSquare: '#2A3348',
    darkSquare: '#131826',
    borderColor: '#0A0D16',
    borderHighlight: '#00D8F0',
    coordLight: '#8CF0FF',
    coordDark: '#FF70C6',
    lastMoveLight: 'rgba(0, 224, 255, 0.36)',
    lastMoveDark: 'rgba(0, 224, 255, 0.28)',
    selectedLight: 'rgba(255, 86, 184, 0.44)',
    selectedDark: 'rgba(255, 86, 184, 0.38)',
    validMoveDot: 'rgba(0, 232, 255, 0.48)',
    validCaptureRing: 'rgba(255, 92, 190, 0.78)',
    checkHighlight: 'radial-gradient(circle, rgba(255,52,110,0.96) 0%, rgba(190,14,68,0.56) 60%, transparent 78%)',
    arrowColor: 'rgba(0, 232, 255, 0.92)',
    secondaryArrowColor: 'rgba(255, 92, 190, 0.88)',
    evalWhite: '#D8F8FF',
    evalBlack: '#0B0E18',
    lightTextureCss: TEX_SCANLINE_CYBER,
    darkTextureCss: TEX_SCANLINE_CYBER,
    boardShadow: '0 24px 64px -10px rgba(0,0,0,0.78), 0 0 0 1px rgba(0,216,240,0.34)',
  },
  {
    id: 'ocean-abyss',
    name: 'Ocean Abyss',
    category: 'neon',
    texture: 'slate',
    description: 'Deep pelagic teal trenches illuminated by pale sea-mist glass.',
    lightSquare: '#8DB8BE',
    darkSquare: '#1F4B57',
    borderColor: '#0E2830',
    borderHighlight: '#5FA6AE',
    coordLight: '#173A44',
    coordDark: '#D8EEF0',
    lastMoveLight: 'rgba(244, 198, 92, 0.48)',
    lastMoveDark: 'rgba(244, 198, 92, 0.38)',
    selectedLight: 'rgba(72, 212, 188, 0.48)',
    selectedDark: 'rgba(72, 212, 188, 0.44)',
    validMoveDot: 'rgba(12, 34, 42, 0.34)',
    validCaptureRing: 'rgba(244, 198, 92, 0.72)',
    checkHighlight: 'radial-gradient(circle, rgba(242,76,76,0.92) 0%, rgba(178,28,28,0.56) 60%, transparent 78%)',
    arrowColor: 'rgba(244, 198, 92, 0.90)',
    secondaryArrowColor: 'rgba(92, 224, 200, 0.86)',
    evalWhite: '#E2F2F4',
    evalBlack: '#102A32',
    lightTextureCss: TEX_SLATE_LIGHT,
    darkTextureCss: TEX_SLATE_DARK,
    boardShadow: '0 24px 58px -12px rgba(4,18,24,0.68)',
  },
  {
    id: 'aurora-jade',
    name: 'Aurora Jade',
    category: 'neon',
    texture: 'felt',
    description: 'Luminous boreal moss jade balanced against deep frosted spruce.',
    lightSquare: '#CFE3D8',
    darkSquare: '#2D6052',
    borderColor: '#16332B',
    borderHighlight: '#58B498',
    coordLight: '#214A3F',
    coordDark: '#E3F3EA',
    lastMoveLight: 'rgba(218, 198, 84, 0.48)',
    lastMoveDark: 'rgba(218, 198, 84, 0.40)',
    selectedLight: 'rgba(96, 208, 168, 0.50)',
    selectedDark: 'rgba(96, 208, 168, 0.48)',
    validMoveDot: 'rgba(16, 40, 32, 0.28)',
    validCaptureRing: 'rgba(218, 198, 84, 0.68)',
    checkHighlight: 'radial-gradient(circle, rgba(235,72,72,0.92) 0%, rgba(172,28,28,0.56) 60%, transparent 78%)',
    arrowColor: 'rgba(223, 182, 104, 0.90)',
    secondaryArrowColor: 'rgba(104, 224, 182, 0.86)',
    evalWhite: '#E6F4EC',
    evalBlack: '#163029',
    lightTextureCss: TEX_FELT_LIGHT,
    darkTextureCss: TEX_FELT_DARK,
    boardShadow: '0 24px 54px -12px rgba(6,22,18,0.62)',
  },
];

export const DEFAULT_BOARD_THEME_ID = 'parchment-espresso';

export const BOARD_THEME_MAP: ReadonlyMap<string, BoardTheme> = new Map(
  BOARD_THEMES.map((theme) => [theme.id, theme])
);

export function getBoardTheme(id?: string | null): BoardTheme {
  if (id) {
    const found = BOARD_THEME_MAP.get(id);
    if (found) return found;
  }
  // BOARD_THEMES[0] is guaranteed defined ('parchment-espresso')
  return BOARD_THEMES[0] as BoardTheme;
}

/** Returns combined CSS style properties for a square on the given theme. */
export function getSquareTextureStyle(
  theme: BoardTheme,
  isLight: boolean
): { backgroundColor: string; backgroundImage?: string; backgroundSize?: string } {
  const backgroundColor = isLight ? theme.lightSquare : theme.darkSquare;
  const texture = isLight ? theme.lightTextureCss : theme.darkTextureCss;
  if (!texture) {
    return { backgroundColor };
  }
  const backgroundSize =
    theme.texture === 'felt' || theme.texture === 'paper' || theme.texture === 'sandstone'
      ? '8px 8px, 100% 100%'
      : theme.texture === 'grid'
      ? '16px 16px, 16px 16px'
      : undefined;
  return backgroundSize
    ? { backgroundColor, backgroundImage: texture, backgroundSize }
    : { backgroundColor, backgroundImage: texture };
}
