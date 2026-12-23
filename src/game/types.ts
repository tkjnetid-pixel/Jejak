export type SeasonId = 'semi' | 'panas' | 'gugur' | 'dingin' | 'badai';

export type GameScreen =
  | 'TITLE'
  | 'PLAYING'
  | 'PAUSED'
  | 'LEVEL_CLEAR'
  | 'GAME_OVER';

export type OrientationMode = 'landscape' | 'portrait';

export type PowerState = 'small' | 'big' | 'fire';

export type TileKind =
  | 0 // Empty
  | 1 // Solid ground fill
  | 2 // Ground top surface (grass/sand/leaf/snow/basalt)
  | 3 // Breakable brick
  | 4 // Question block (coin)
  | 5 // Question block (power-up: mushroom/flower)
  | 6 // Used/empty block
  | 7 // Solid steel/stone block (staircase)
  | 8 // Pipe top-left
  | 9 // Pipe top-right
  | 10 // Pipe body-left
  | 11 // Pipe body-right
  | 12 // Ice block (slippery)
  | 13 // Hazard lava/spikes top
  | 14 // Hazard lava body
  | 15 // Spring bounce pad
  | 16 // Question block (starman)
  | 17 // Question block (multi-coin)
  | 18; // One-way wooden/cloud ledge

export type EnemyKind =
  | 'slime' // Classic ground walker
  | 'turtle' // Shell turtle (stomp -> kickable shell)
  | 'flyer' // Sine-wave flying swooper
  | 'hopper' // Leaping frog/jumper
  | 'lavaorb' // Vertical erupting fire orb
  | 'spiker' // Armored spiked beetle (fire/star/shell only)
  | 'boss'; // Multi-HP guardian boss (every 10th level)

export interface MovingPlatformDef {
  id: number;
  x: number; // pixels
  y: number;
  w: number; // tiles * 16
  h: number;
  vx: number;
  vy: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface CrumbleBlockDef {
  id: number;
  col: number;
  row: number;
  state: 'idle' | 'shaking' | 'fallen';
  timer: number;
}

export interface CoinDef {
  id: number;
  x: number;
  y: number;
  collected: boolean;
  isStarCoin?: boolean; // 3 special Bintang Emas per level
  starIndex?: number;
}

export interface EnemySpawn {
  kind: EnemyKind;
  col: number;
  row: number;
  range?: number; // patrol or bounce range in tiles
  speed?: number;
}

export interface LevelDef {
  id: number; // 1..50
  seasonIndex: number; // 0..4
  seasonId: SeasonId;
  stageInSeason: number; // 1..10
  code: string; // e.g. "1-1" .. "5-10"
  modelJalur: string; // Unique track model name
  trackType: string; // Archetype description
  cols: number;
  rows: number;
  timeLimit: number; // seconds
  isBossLevel: boolean;
  tiles: Uint8Array;
  coins: Array<{ col: number; row: number; isStarCoin?: boolean; starIndex?: number }>;
  enemies: EnemySpawn[];
  movingPlatforms: Array<{
    col: number;
    row: number;
    widthTiles: number;
    axis: 'x' | 'y';
    distanceTiles: number;
    speed: number;
  }>;
  crumbleBlocks: Array<{ col: number; row: number }>;
  spawnCol: number;
  spawnRow: number;
  checkpointCol: number;
  checkpointRow: number;
  flagCol: number;
  flagGroundRow: number;
  previewHeights: number[]; // Normalized 0..1 surface height samples for mini preview
}

export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  jumpJustPressed: boolean;
  fire: boolean;
  fireJustPressed: boolean;
}

export interface HudSnapshot {
  score: number;
  coins: number;
  lives: number;
  timeLeft: number;
  levelId: number;
  levelCode: string;
  modelJalur: string;
  seasonId: SeasonId;
  seasonName: string;
  powerState: PowerState;
  starTimer: number;
  starsCollected: [boolean, boolean, boolean];
  checkpointReached: boolean;
  bossHp: number;
  bossMaxHp: number;
  progressRatio: number;
  elapsedMs: number;
}

export interface LevelClearSummary {
  levelId: number;
  levelCode: string;
  modelJalur: string;
  seasonId: SeasonId;
  score: number;
  coins: number;
  timeBonus: number;
  totalLevelScore: number;
  clearTimeMs: number;
  starsEarned: number; // 1..3
  isNewBestScore: boolean;
  isFinalLevel: boolean;
}

export interface LevelRecord {
  score: number;
  coins: number;
  stars: number; // 0..3
  bestTimeMs: number;
}

export interface PlayerProgressData {
  uid: string;
  displayName: string;
  unlockedLevel: number;
  totalCoins: number;
  totalScore: number;
  levelRecords: Record<string, LevelRecord>;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  totalScore: number;
  totalCoins: number;
  totalStars: number;
  levelsCleared: number;
  highestLevel: number;
  bestTimeMs: number;
  seasonTheme: SeasonId;
}
