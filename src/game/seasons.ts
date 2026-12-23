import type { SeasonId } from './types';

export interface SeasonPalette {
  id: SeasonId;
  index: number;
  name: string;
  shortName: string;
  subtitle: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunColor: string;
  sunGlow: string;
  hillFar: string;
  hillNear: string;
  cloudColor: string;
  cloudShade: string;
  groundFill: string;
  groundDark: string;
  groundSpeck: string;
  topColor: string;
  topHighlight: string;
  topShade: string;
  brickBase: string;
  brickLight: string;
  brickDark: string;
  stoneBase: string;
  stoneLight: string;
  stoneDark: string;
  pipeLight: string;
  pipeMid: string;
  pipeDark: string;
  hazardCore: string;
  hazardTop: string;
  weatherType: 'petals' | 'dust' | 'leaves' | 'snow' | 'embers';
  weatherColor: string;
  weatherColor2: string;
  accentHex: string;
  friction: number; // Default ground friction multiplier
  isDark: boolean;
}

export const SEASONS: SeasonPalette[] = [
  {
    id: 'semi',
    index: 0,
    name: 'Musim Semi',
    shortName: 'Semi',
    subtitle: 'Padang Hijau',
    skyTop: '#3b82f6',
    skyMid: '#60a5fa',
    skyBottom: '#bfdbfe',
    sunColor: '#fef08a',
    sunGlow: 'rgba(254, 240, 138, 0.35)',
    hillFar: '#38bdf8',
    hillNear: '#16a34a',
    cloudColor: '#f8fafc',
    cloudShade: '#cbd5e1',
    groundFill: '#b45309',
    groundDark: '#78350f',
    groundSpeck: '#d97706',
    topColor: '#22c55e',
    topHighlight: '#86efac',
    topShade: '#15803d',
    brickBase: '#c2410c',
    brickLight: '#fb923c',
    brickDark: '#7c2d12',
    stoneBase: '#64748b',
    stoneLight: '#cbd5e1',
    stoneDark: '#334155',
    pipeLight: '#4ade80',
    pipeMid: '#16a34a',
    pipeDark: '#14532d',
    hazardCore: '#2563eb',
    hazardTop: '#93c5fd',
    weatherType: 'petals',
    weatherColor: '#fbcfe8',
    weatherColor2: '#f472b6',
    accentHex: '#22c55e',
    friction: 1.0,
    isDark: false,
  },
  {
    id: 'panas',
    index: 1,
    name: 'Musim Panas',
    shortName: 'Panas',
    subtitle: 'Gurun Emas',
    skyTop: '#d97706',
    skyMid: '#f59e0b',
    skyBottom: '#fef3c7',
    sunColor: '#fffbeb',
    sunGlow: 'rgba(254, 243, 199, 0.45)',
    hillFar: '#eab308',
    hillNear: '#d97706',
    cloudColor: '#fffbeb',
    cloudShade: '#fde68a',
    groundFill: '#92400e',
    groundDark: '#451a03',
    groundSpeck: '#d97706',
    topColor: '#facc15',
    topHighlight: '#fef08a',
    topShade: '#ca8a04',
    brickBase: '#b45309',
    brickLight: '#fcd34d',
    brickDark: '#78350f',
    stoneBase: '#a16207',
    stoneLight: '#fde047',
    stoneDark: '#422006',
    pipeLight: '#fcd34d',
    pipeMid: '#d97706',
    pipeDark: '#78350f',
    hazardCore: '#ea580c',
    hazardTop: '#fed7aa',
    weatherType: 'dust',
    weatherColor: '#fef08a',
    weatherColor2: '#f59e0b',
    accentHex: '#f59e0b',
    friction: 1.0,
    isDark: false,
  },
  {
    id: 'gugur',
    index: 2,
    name: 'Musim Gugur',
    shortName: 'Gugur',
    subtitle: 'Lembah Senja',
    skyTop: '#7c2d12',
    skyMid: '#c2410c',
    skyBottom: '#fdba74',
    sunColor: '#ffedd5',
    sunGlow: 'rgba(253, 186, 116, 0.42)',
    hillFar: '#9a3412',
    hillNear: '#7c2d12',
    cloudColor: '#ffedd5',
    cloudShade: '#fb923c',
    groundFill: '#5c2d16',
    groundDark: '#351709',
    groundSpeck: '#9a3412',
    topColor: '#ea580c',
    topHighlight: '#fdba74',
    topShade: '#9a3412',
    brickBase: '#78350f',
    brickLight: '#fb923c',
    brickDark: '#451a03',
    stoneBase: '#57534e',
    stoneLight: '#d6d3d1',
    stoneDark: '#292524',
    pipeLight: '#4d7c0f',
    pipeMid: '#365314',
    pipeDark: '#1a2e05',
    hazardCore: '#b91c1c',
    hazardTop: '#fca5a5',
    weatherType: 'leaves',
    weatherColor: '#f97316',
    weatherColor2: '#dc2626',
    accentHex: '#ea580c',
    friction: 0.96,
    isDark: true,
  },
  {
    id: 'dingin',
    index: 3,
    name: 'Musim Dingin',
    shortName: 'Dingin',
    subtitle: 'Puncak Salju',
    skyTop: '#0f172a',
    skyMid: '#1e3a8a',
    skyBottom: '#7dd3fc',
    sunColor: '#e0f2fe',
    sunGlow: 'rgba(186, 230, 253, 0.4)',
    hillFar: '#38bdf8',
    hillNear: '#0284c7',
    cloudColor: '#f0f9ff',
    cloudShade: '#bae6fd',
    groundFill: '#334155',
    groundDark: '#0f172a',
    groundSpeck: '#64748b',
    topColor: '#e2e8f0',
    topHighlight: '#ffffff',
    topShade: '#94a3b8',
    brickBase: '#0369a1',
    brickLight: '#7dd3fc',
    brickDark: '#0c4a6e',
    stoneBase: '#475569',
    stoneLight: '#cbd5e1',
    stoneDark: '#1e293b',
    pipeLight: '#38bdf8',
    pipeMid: '#0284c7',
    pipeDark: '#0c4a6e',
    hazardCore: '#0284c7',
    hazardTop: '#bae6fd',
    weatherType: 'snow',
    weatherColor: '#f8fafc',
    weatherColor2: '#bae6fd',
    accentHex: '#38bdf8',
    friction: 0.42, // Crisp slippery snow feel
    isDark: true,
  },
  {
    id: 'badai',
    index: 4,
    name: 'Musim Badai',
    shortName: 'Badai',
    subtitle: 'Kastil Vulkanik',
    skyTop: '#0c0a1a',
    skyMid: '#2e1026',
    skyBottom: '#7f1d1d',
    sunColor: '#f87171',
    sunGlow: 'rgba(239, 68, 68, 0.38)',
    hillFar: '#3b071e',
    hillNear: '#1c1917',
    cloudColor: '#44403c',
    cloudShade: '#1c1917',
    groundFill: '#292524',
    groundDark: '#0c0a09',
    groundSpeck: '#57534e',
    topColor: '#57534e',
    topHighlight: '#a8a29e',
    topShade: '#292524',
    brickBase: '#450a0a',
    brickLight: '#ef4444',
    brickDark: '#1c0505',
    stoneBase: '#3f3f46',
    stoneLight: '#a1a1aa',
    stoneDark: '#18181b',
    pipeLight: '#a1a1aa',
    pipeMid: '#52525b',
    pipeDark: '#18181b',
    hazardCore: '#dc2626',
    hazardTop: '#fde047',
    weatherType: 'embers',
    weatherColor: '#fb923c',
    weatherColor2: '#fef08a',
    accentHex: '#ef4444',
    friction: 1.0,
    isDark: true,
  },
];

export const SEASON_MAP: Record<SeasonId, SeasonPalette> = {
  semi: SEASONS[0],
  panas: SEASONS[1],
  gugur: SEASONS[2],
  dingin: SEASONS[3],
  badai: SEASONS[4],
};

export function getSeasonByLevel(levelId: number): SeasonPalette {
  const idx = Math.min(4, Math.max(0, Math.floor((levelId - 1) / 10)));
  return SEASONS[idx];
}
