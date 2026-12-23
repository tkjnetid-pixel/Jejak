import { getSeasonByLevel } from './seasons';
import type { EnemyKind, LevelDef, TileKind } from './types';

export const TILE_SIZE = 16;
export const LEVEL_ROWS = 15; // 15 * 16 = 240px virtual vertical world height

// 50 unique track model names & architectural archetypes across 5 seasons
interface TrackBlueprint {
  name: string;
  trackType: string;
  pattern:
    | 'hills'
    | 'twin_bridges'
    | 'pipe_valley'
    | 'floating_islands'
    | 'stair_pyramids'
    | 'spring_vaults'
    | 'split_skyway'
    | 'crumble_sprint'
    | 'lift_crossing'
    | 'boss_bridge';
  lengthCols: number;
  gapScale: number;
  enemyDensity: number;
  platformBias: number; // higher = more elevated cloud/brick platforms
  useIce?: boolean;
  useLava?: boolean;
}

const SEASON_TRACKS: TrackBlueprint[][] = [
  // Musim Semi (Levels 1-10)
  [
    { name: 'Bukit Pembuka', trackType: 'Jalur Bukit Klasik', pattern: 'hills', lengthCols: 132, gapScale: 0.45, enemyDensity: 0.5, platformBias: 0.3 },
    { name: 'Taman Pipa Kembar', trackType: 'Lembah Pipa Hijau', pattern: 'pipe_valley', lengthCols: 138, gapScale: 0.55, enemyDensity: 0.6, platformBias: 0.4 },
    { name: 'Jembatan Sakura', trackType: 'Jembatan Gantung Ganda', pattern: 'twin_bridges', lengthCols: 144, gapScale: 0.65, enemyDensity: 0.65, platformBias: 0.6 },
    { name: 'Pulau Melayang', trackType: 'Rantai Pulau Awan', pattern: 'floating_islands', lengthCols: 146, gapScale: 0.7, enemyDensity: 0.6, platformBias: 0.8 },
    { name: 'Tangga Batu Semi', trackType: 'Piramida Tangga Klasik', pattern: 'stair_pyramids', lengthCols: 148, gapScale: 0.6, enemyDensity: 0.7, platformBias: 0.5 },
    { name: 'Pegas Padang Rumput', trackType: 'Lompatan Pegas Tinggi', pattern: 'spring_vaults', lengthCols: 150, gapScale: 0.7, enemyDensity: 0.65, platformBias: 0.7 },
    { name: 'Jalur Langit Kembar', trackType: 'Rute Atas & Bawah', pattern: 'split_skyway', lengthCols: 156, gapScale: 0.7, enemyDensity: 0.75, platformBias: 0.85 },
    { name: 'Tebing Runtuh', trackType: 'Lari Batu Rapuh', pattern: 'crumble_sprint', lengthCols: 156, gapScale: 0.75, enemyDensity: 0.75, platformBias: 0.55 },
    { name: 'Gondola Rimba', trackType: 'Lintasan Platform Gerak', pattern: 'lift_crossing', lengthCols: 160, gapScale: 0.8, enemyDensity: 0.8, platformBias: 0.65 },
    { name: 'Benteng Kura Hijau', trackType: 'Arena Boss Musim Semi', pattern: 'boss_bridge', lengthCols: 152, gapScale: 0.65, enemyDensity: 0.85, platformBias: 0.45 },
  ],
  // Musim Panas (Levels 11-20)
  [
    { name: 'Gumuk Fajar', trackType: 'Ombak Pasir Bergulung', pattern: 'hills', lengthCols: 146, gapScale: 0.65, enemyDensity: 0.75, platformBias: 0.35 },
    { name: 'Ngarai Oasis', trackType: 'Jembatan Air Oasis', pattern: 'twin_bridges', lengthCols: 152, gapScale: 0.75, enemyDensity: 0.8, platformBias: 0.55 },
    { name: 'Menara Pasir Kembar', trackType: 'Piramida Gurun', pattern: 'stair_pyramids', lengthCols: 154, gapScale: 0.7, enemyDensity: 0.85, platformBias: 0.5 },
    { name: 'Pipa Terkubur', trackType: 'Terowongan Pipa Gurun', pattern: 'pipe_valley', lengthCols: 156, gapScale: 0.75, enemyDensity: 0.85, platformBias: 0.45 },
    { name: 'Awan Fatamorgana', trackType: 'Pulau Langit Gurun', pattern: 'floating_islands', lengthCols: 158, gapScale: 0.8, enemyDensity: 0.8, platformBias: 0.85 },
    { name: 'Kawah Pasir Rapuh', trackType: 'Jalur Cepat Runtuh', pattern: 'crumble_sprint', lengthCols: 162, gapScale: 0.8, enemyDensity: 0.9, platformBias: 0.55, useLava: true },
    { name: 'Lompatan Kaktus', trackType: 'Pegas Terik Matahari', pattern: 'spring_vaults', lengthCols: 162, gapScale: 0.8, enemyDensity: 0.85, platformBias: 0.75 },
    { name: 'Kereta Gurun', trackType: 'Lift Terbang Pasir', pattern: 'lift_crossing', lengthCols: 166, gapScale: 0.85, enemyDensity: 0.9, platformBias: 0.7 },
    { name: 'Jalur Emas Atas', trackType: 'Cabang Langit Koin', pattern: 'split_skyway', lengthCols: 168, gapScale: 0.82, enemyDensity: 0.95, platformBias: 0.9 },
    { name: 'Kastil Surya Bara', trackType: 'Arena Boss Musim Panas', pattern: 'boss_bridge', lengthCols: 160, gapScale: 0.75, enemyDensity: 1.0, platformBias: 0.5, useLava: true },
  ],
  // Musim Gugur (Levels 21-30)
  [
    { name: 'Hutan Maple Senja', trackType: 'Perbukitan Daun Gugur', pattern: 'hills', lengthCols: 154, gapScale: 0.72, enemyDensity: 0.9, platformBias: 0.45 },
    { name: 'Jembatan Kabut', trackType: 'Lintasan Kayu Ganda', pattern: 'twin_bridges', lengthCols: 158, gapScale: 0.8, enemyDensity: 0.95, platformBias: 0.65 },
    { name: 'Reruntuhan Lumut', trackType: 'Pipa Tua Lembah', pattern: 'pipe_valley', lengthCols: 160, gapScale: 0.8, enemyDensity: 0.95, platformBias: 0.55 },
    { name: 'Tebing Angin Kuning', trackType: 'Pegas Angin Tinggi', pattern: 'spring_vaults', lengthCols: 162, gapScale: 0.85, enemyDensity: 0.95, platformBias: 0.8 },
    { name: 'Balkon Pohon Tinggi', trackType: 'Cabang Tajuk Atas', pattern: 'split_skyway', lengthCols: 166, gapScale: 0.85, enemyDensity: 1.0, platformBias: 0.92 },
    { name: 'Tangga Candi Senja', trackType: 'Piramida Batu Tua', pattern: 'stair_pyramids', lengthCols: 166, gapScale: 0.8, enemyDensity: 1.0, platformBias: 0.6 },
    { name: 'Gondola Lembah', trackType: 'Ayunan Platform Gerak', pattern: 'lift_crossing', lengthCols: 170, gapScale: 0.88, enemyDensity: 1.0, platformBias: 0.7 },
    { name: 'Jembatan Lapuk', trackType: 'Sprint Kayu Rapuh', pattern: 'crumble_sprint', lengthCols: 170, gapScale: 0.88, enemyDensity: 1.05, platformBias: 0.6 },
    { name: 'Pulau Senja Ungu', trackType: 'Rantai Batu Melayang', pattern: 'floating_islands', lengthCols: 172, gapScale: 0.9, enemyDensity: 1.05, platformBias: 0.88 },
    { name: 'Benteng Ksatria Daun', trackType: 'Arena Boss Musim Gugur', pattern: 'boss_bridge', lengthCols: 166, gapScale: 0.8, enemyDensity: 1.1, platformBias: 0.55 },
  ],
  // Musim Dingin (Levels 31-40)
  [
    { name: 'Lereng Salju Pertama', trackType: 'Jalur Es Licin', pattern: 'hills', lengthCols: 158, gapScale: 0.75, enemyDensity: 0.95, platformBias: 0.45, useIce: true },
    { name: 'Danau Beku Ganda', trackType: 'Jembatan Kristal Es', pattern: 'twin_bridges', lengthCols: 162, gapScale: 0.82, enemyDensity: 1.0, platformBias: 0.65, useIce: true },
    { name: 'Terowongan Glasier', trackType: 'Lembah Pipa Beku', pattern: 'pipe_valley', lengthCols: 164, gapScale: 0.82, enemyDensity: 1.0, platformBias: 0.55, useIce: true },
    { name: 'Awan Badai Salju', trackType: 'Pulau Es Melayang', pattern: 'floating_islands', lengthCols: 168, gapScale: 0.88, enemyDensity: 1.05, platformBias: 0.88, useIce: true },
    { name: 'Tangga Kutub Utara', trackType: 'Piramida Balok Es', pattern: 'stair_pyramids', lengthCols: 168, gapScale: 0.85, enemyDensity: 1.05, platformBias: 0.6, useIce: true },
    { name: 'Pegas Puncak Dingin', trackType: 'Lompatan Salju Tinggi', pattern: 'spring_vaults', lengthCols: 170, gapScale: 0.88, enemyDensity: 1.05, platformBias: 0.8, useIce: true },
    { name: 'Lintasan Retak Beku', trackType: 'Sprint Es Runtuh', pattern: 'crumble_sprint', lengthCols: 174, gapScale: 0.92, enemyDensity: 1.1, platformBias: 0.6, useIce: true },
    { name: 'Lift Kereta Salju', trackType: 'Gondola Jurang Es', pattern: 'lift_crossing', lengthCols: 174, gapScale: 0.92, enemyDensity: 1.1, platformBias: 0.72, useIce: true },
    { name: 'Puncak Kembar Aurora', trackType: 'Rute Langit Beku', pattern: 'split_skyway', lengthCols: 176, gapScale: 0.92, enemyDensity: 1.15, platformBias: 0.92, useIce: true },
    { name: 'Istana Ratu Es', trackType: 'Arena Boss Musim Dingin', pattern: 'boss_bridge', lengthCols: 170, gapScale: 0.82, enemyDensity: 1.15, platformBias: 0.55, useIce: true },
  ],
  // Musim Badai / Kastil Vulkanik (Levels 41-50)
  [
    { name: 'Gerbang Basalt', trackType: 'Bukit Abu Vulkanik', pattern: 'hills', lengthCols: 164, gapScale: 0.85, enemyDensity: 1.1, platformBias: 0.5, useLava: true },
    { name: 'Jembatan Magma', trackType: 'Dua Jembatan Lava', pattern: 'twin_bridges', lengthCols: 168, gapScale: 0.9, enemyDensity: 1.15, platformBias: 0.65, useLava: true },
    { name: 'Cerobong Pipa Api', trackType: 'Lembah Pipa Besi', pattern: 'pipe_valley', lengthCols: 170, gapScale: 0.9, enemyDensity: 1.15, platformBias: 0.58, useLava: true },
    { name: 'Pulau Obsidian', trackType: 'Pulau Atas Lava', pattern: 'floating_islands', lengthCols: 172, gapScale: 0.95, enemyDensity: 1.2, platformBias: 0.9, useLava: true },
    { name: 'Tangga Menara Bara', trackType: 'Piramida Obsidian', pattern: 'stair_pyramids', lengthCols: 174, gapScale: 0.92, enemyDensity: 1.2, platformBias: 0.65, useLava: true },
    { name: 'Pegas Kawah Hitam', trackType: 'Lompatan Kawah Api', pattern: 'spring_vaults', lengthCols: 176, gapScale: 0.95, enemyDensity: 1.2, platformBias: 0.82, useLava: true },
    { name: 'Lorong Batu Membara', trackType: 'Sprint Runtuh Lava', pattern: 'crumble_sprint', lengthCols: 178, gapScale: 0.96, enemyDensity: 1.25, platformBias: 0.65, useLava: true },
    { name: 'Gondola Kaldera', trackType: 'Lift Atas Kawah', pattern: 'lift_crossing', lengthCols: 180, gapScale: 0.98, enemyDensity: 1.25, platformBias: 0.78, useLava: true },
    { name: 'Koridor Badai Petir', trackType: 'Rute Kembar Akhir', pattern: 'split_skyway', lengthCols: 182, gapScale: 1.0, enemyDensity: 1.3, platformBias: 0.95, useLava: true },
    { name: 'Benteng Raja Bara', trackType: 'Pertarungan Akhir Lv 50', pattern: 'boss_bridge', lengthCols: 184, gapScale: 0.9, enemyDensity: 1.35, platformBias: 0.6, useLava: true },
  ],
];

// Deterministic PRNG (Mulberry32) so every one of the 50 levels is identical every play
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function setTile(tiles: Uint8Array, cols: number, col: number, row: number, kind: TileKind): void {
  if (col < 0 || col >= cols || row < 0 || row >= LEVEL_ROWS) return;
  tiles[row * cols + col] = kind;
}

function getTile(tiles: Uint8Array, cols: number, col: number, row: number): TileKind {
  if (col < 0 || col >= cols || row < 0 || row >= LEVEL_ROWS) return 0;
  return tiles[row * cols + col] as TileKind;
}

function fillGroundColumn(
  tiles: Uint8Array,
  cols: number,
  col: number,
  topRow: number,
  ice = false,
): void {
  if (col < 0 || col >= cols) return;
  setTile(tiles, cols, col, topRow, ice ? 12 : 2);
  for (let r = topRow + 1; r < LEVEL_ROWS; r += 1) {
    setTile(tiles, cols, col, r, ice && r === topRow + 1 ? 12 : 1);
  }
}

function fillHazardPool(tiles: Uint8Array, cols: number, startCol: number, endCol: number, surfaceRow = 13): void {
  for (let c = startCol; c <= endCol; c += 1) {
    setTile(tiles, cols, c, surfaceRow, 13);
    for (let r = surfaceRow + 1; r < LEVEL_ROWS; r += 1) {
      setTile(tiles, cols, c, r, 14);
    }
  }
}

function placePipe(tiles: Uint8Array, cols: number, col: number, groundRow: number, height: number): void {
  const topRow = Math.max(4, groundRow - height);
  setTile(tiles, cols, col, topRow, 8);
  setTile(tiles, cols, col + 1, topRow, 9);
  for (let r = topRow + 1; r < groundRow; r += 1) {
    setTile(tiles, cols, col, r, 10);
    setTile(tiles, cols, col + 1, r, 11);
  }
}

function pickEnemy(seasonIndex: number, rng: () => number, allowFlyer = true, allowSpiker = false): EnemyKind {
  const r = rng();
  if (allowSpiker && seasonIndex >= 2 && r > 0.82) return 'spiker';
  if (allowFlyer && r > 0.66) return 'flyer';
  if (seasonIndex >= 1 && r > 0.48) return 'hopper';
  if (r > 0.25) return 'turtle';
  return 'slime';
}

export interface TrackSummaryMeta {
  id: number;
  code: string;
  seasonIndex: number;
  seasonId: LevelDef['seasonId'];
  stageInSeason: number;
  modelJalur: string;
  trackType: string;
  isBossLevel: boolean;
}

export const ALL_TRACK_META: TrackSummaryMeta[] = [];
for (let s = 0; s < 5; s += 1) {
  for (let i = 0; i < 10; i += 1) {
    const id = s * 10 + i + 1;
    const bp = SEASON_TRACKS[s][i];
    const season = getSeasonByLevel(id);
    ALL_TRACK_META.push({
      id,
      code: `${s + 1}-${i + 1}`,
      seasonIndex: s,
      seasonId: season.id,
      stageInSeason: i + 1,
      modelJalur: bp.name,
      trackType: bp.trackType,
      isBossLevel: i === 9,
    });
  }
}

const levelCache = new Map<number, LevelDef>();

export function buildLevel(levelId: number): LevelDef {
  const clampedId = Math.max(1, Math.min(50, Math.floor(levelId)));
  const cached = levelCache.get(clampedId);
  if (cached) return cached;

  const seasonIndex = Math.floor((clampedId - 1) / 10);
  const stageIdx = (clampedId - 1) % 10;
  const season = getSeasonByLevel(clampedId);
  const bp = SEASON_TRACKS[seasonIndex][stageIdx];
  const cols = bp.lengthCols;
  const tiles = new Uint8Array(cols * LEVEL_ROWS);
  const coins: LevelDef['coins'] = [];
  const enemies: LevelDef['enemies'] = [];
  const movingPlatforms: LevelDef['movingPlatforms'] = [];
  const crumbleBlocks: LevelDef['crumbleBlocks'] = [];

  const rng = createRng(clampedId * 7919 + seasonIndex * 3571 + 1337);
  const useIce = Boolean(bp.useIce);
  const useLava = Boolean(bp.useLava);
  const baseGroundRow = 12;

  // Safe spawn zone (cols 0..10)
  for (let c = 0; c <= 10; c += 1) {
    fillGroundColumn(tiles, cols, c, baseGroundRow, useIce && c >= 6);
  }

  // Helpful starter question block & coin line near spawn
  setTile(tiles, cols, 6, 8, 4);
  setTile(tiles, cols, 7, 8, 3);
  setTile(tiles, cols, 8, 8, 5); // Guaranteed power-up near start!
  setTile(tiles, cols, 9, 8, 3);
  coins.push({ col: 4, row: 10 }, { col: 5, row: 10 });

  // Build unique central track section (cols 11 .. cols - 20)
  const playStart = 11;
  const playEnd = cols - 20;
  const checkpointCol = Math.floor(playStart + (playEnd - playStart) * 0.48);
  let checkpointRow = baseGroundRow;

  let cursor = playStart;
  let lastGroundRow = baseGroundRow;
  let starPlaced = 0;

  const placeStarCoin = (col: number, row: number) => {
    if (starPlaced < 3) {
      coins.push({ col, row: Math.max(2, Math.min(10, row)), isStarCoin: true, starIndex: starPlaced });
      starPlaced += 1;
    }
  };

  const starTargets = [
    Math.floor(playStart + (playEnd - playStart) * 0.24),
    Math.floor(playStart + (playEnd - playStart) * 0.58),
    Math.floor(playStart + (playEnd - playStart) * 0.84),
  ];

  // Track pattern generation guaranteed reachable
  let segmentIndex = 0;
  while (cursor < playEnd) {
    // Checkpoint safe island
    if (Math.abs(cursor - checkpointCol) <= 3 && segmentIndex > 0) {
      const cpEnd = Math.min(playEnd, cursor + 6);
      for (let c = cursor; c <= cpEnd; c += 1) {
        fillGroundColumn(tiles, cols, c, baseGroundRow, false);
      }
      checkpointRow = baseGroundRow;
      // Bonus power-up block just past checkpoint
      setTile(tiles, cols, Math.min(cpEnd - 1, checkpointCol + 2), baseGroundRow - 4, 5);
      cursor = cpEnd + 1;
      lastGroundRow = baseGroundRow;
      segmentIndex += 1;
      continue;
    }

    const segWidth = Math.min(playEnd - cursor, 7 + Math.floor(rng() * 6));
    const midCol = cursor + Math.floor(segWidth / 2);
    const shouldPlaceStar =
      starPlaced < 3 && cursor <= starTargets[starPlaced] && cursor + segWidth >= starTargets[starPlaced];

    switch (bp.pattern) {
      case 'hills': {
        const delta = rng() > 0.5 ? -1 : 1;
        const row = Math.max(9, Math.min(12, lastGroundRow + (rng() > 0.45 ? delta : 0)));
        const hasGap = segmentIndex > 0 && rng() < 0.35 + bp.gapScale * 0.25;
        if (hasGap) {
          const gapW = Math.min(3, 2 + (rng() > 0.65 ? 1 : 0));
          if (useLava) fillHazardPool(tiles, cols, cursor, cursor + gapW - 1, 13);
          for (let g = 0; g < gapW; g += 1) {
            coins.push({ col: cursor + g, row: Math.max(6, row - 3 - (g === 1 ? 1 : 0)) });
          }
          if (useLava && rng() > 0.45) {
            enemies.push({ kind: 'lavaorb', col: cursor + Math.floor(gapW / 2), row: 13, range: 5 });
          }
          cursor += gapW;
        }
        const solidEnd = Math.min(playEnd, cursor + segWidth);
        for (let c = cursor; c < solidEnd; c += 1) {
          fillGroundColumn(tiles, cols, c, row, useIce && (c + segmentIndex) % 2 === 0);
        }
        // Decorative brick/question arch
        if (solidEnd - cursor >= 5 && rng() > 0.25) {
          const bx = cursor + 1;
          const by = row - 4;
          setTile(tiles, cols, bx, by, 3);
          setTile(tiles, cols, bx + 1, by, rng() > 0.8 ? 16 : 4);
          setTile(tiles, cols, bx + 2, by, rng() > 0.6 ? 17 : 3);
          if (rng() > 0.4) {
            coins.push({ col: bx, row: by - 1 }, { col: bx + 1, row: by - 1 }, { col: bx + 2, row: by - 1 });
          }
        }
        if (shouldPlaceStar) placeStarCoin(midCol, row - 5);
        if (rng() < bp.enemyDensity * 0.85 && solidEnd - cursor >= 4) {
          enemies.push({ kind: pickEnemy(seasonIndex, rng, true, true), col: midCol, row: row - 1 });
        }
        cursor = solidEnd;
        lastGroundRow = row;
        break;
      }

      case 'pipe_valley': {
        const solidEnd = Math.min(playEnd, cursor + segWidth);
        const row = baseGroundRow - (segmentIndex % 2 === 0 ? 0 : 1);
        for (let c = cursor; c < solidEnd; c += 1) {
          fillGroundColumn(tiles, cols, c, row, useIce);
        }
        if (solidEnd - cursor >= 5) {
          const pHeight = 2 + (segmentIndex % 2);
          placePipe(tiles, cols, cursor + 1, row, pHeight);
          if (solidEnd - cursor >= 8) {
            placePipe(tiles, cols, cursor + 5, row, Math.min(4, pHeight + 1));
            coins.push({ col: cursor + 3, row: row - 3 }, { col: cursor + 4, row: row - 3 });
          } else {
            coins.push({ col: cursor + 1, row: row - pHeight - 2 }, { col: cursor + 2, row: row - pHeight - 2 });
          }
          if (shouldPlaceStar) placeStarCoin(cursor + 2, row - pHeight - 3);
          if (rng() < bp.enemyDensity * 0.9) {
            enemies.push({ kind: pickEnemy(seasonIndex, rng, true, false), col: Math.min(solidEnd - 1, cursor + 4), row: row - 1 });
          }
        }
        cursor = solidEnd;
        if (rng() < 0.45 && cursor < playEnd - 4) {
          const gapW = 2;
          if (useLava) fillHazardPool(tiles, cols, cursor, cursor + gapW - 1, 13);
          cursor += gapW;
        }
        lastGroundRow = row;
        break;
      }

      case 'twin_bridges': {
        // Low ground bridge + elevated upper wooden bridge
        const startC = cursor;
        const endC = Math.min(playEnd, cursor + segWidth + 2);
        const gapW = segmentIndex === 0 ? 0 : 2;
        if (gapW > 0) {
          if (useLava) fillHazardPool(tiles, cols, startC, startC + gapW - 1, 13);
          else fillHazardPool(tiles, cols, startC, startC + gapW - 1, 14);
        }
        const bStart = startC + gapW;
        const highRow = 7 + (segmentIndex % 2);
        for (let c = bStart; c < endC; c += 1) {
          if (c < bStart + 2 || c >= endC - 2 || rng() > 0.32) {
            fillGroundColumn(tiles, cols, c, baseGroundRow, useIce);
          } else {
            if (useLava) fillHazardPool(tiles, cols, c, c, 13);
            setTile(tiles, cols, c, baseGroundRow - 1, 18); // Wooden rescue ledge
          }
          setTile(tiles, cols, c, highRow, 18);
          if (c % 2 === 0) coins.push({ col: c, row: highRow - 1 });
        }
        if (shouldPlaceStar) placeStarCoin(Math.floor((bStart + endC) / 2), highRow - 2);
        if (rng() < bp.enemyDensity * 0.85 && endC - bStart >= 4) {
          enemies.push({ kind: pickEnemy(seasonIndex, rng, true, true), col: Math.floor((bStart + endC) / 2), row: baseGroundRow - 1 });
          if (rng() > 0.55) {
            enemies.push({ kind: 'flyer', col: Math.floor((bStart + endC) / 2), row: highRow - 2, range: 2 });
          }
        }
        cursor = endC;
        lastGroundRow = baseGroundRow;
        break;
      }

      case 'floating_islands': {
        const islandW = Math.min(5, 3 + Math.floor(rng() * 3));
        const gapW = Math.min(3, 2 + (rng() > 0.5 ? 1 : 0));
        if (useLava) fillHazardPool(tiles, cols, cursor, Math.min(playEnd, cursor + gapW + islandW), 13);
        const row = Math.max(6, Math.min(11, lastGroundRow + (rng() > 0.5 ? -2 : rng() > 0.5 ? 2 : 0)));
        cursor += gapW;
        const endC = Math.min(playEnd, cursor + islandW);
        for (let c = cursor; c < endC; c += 1) {
          setTile(tiles, cols, c, row, useIce ? 12 : 2);
          if (row + 1 < 13) setTile(tiles, cols, c, row + 1, 1);
          if (c === cursor + 1) coins.push({ col: c, row: row - 1 });
        }
        if (endC - cursor >= 3 && rng() > 0.4) {
          setTile(tiles, cols, cursor + 1, row - 3, rng() > 0.7 ? 5 : 4);
        }
        if (shouldPlaceStar) placeStarCoin(cursor + 1, row - 4);
        if (rng() < bp.enemyDensity * 0.7 && endC - cursor >= 3) {
          enemies.push({ kind: rng() > 0.5 ? 'flyer' : 'slime', col: cursor + 2, row: row - 1 });
        }
        cursor = endC;
        lastGroundRow = row;
        break;
      }

      case 'stair_pyramids': {
        const baseEnd = Math.min(playEnd, cursor + 10);
        for (let c = cursor; c < baseEnd; c += 1) {
          fillGroundColumn(tiles, cols, c, baseGroundRow, useIce);
        }
        const steps = Math.min(4, Math.floor((baseEnd - cursor) / 2));
        for (let s = 0; s < steps; s += 1) {
          for (let r = baseGroundRow - 1; r >= baseGroundRow - 1 - s; r -= 1) {
            setTile(tiles, cols, cursor + s, r, 7);
            const rightCol = baseEnd - 1 - s;
            if (rightCol > cursor + steps) {
              setTile(tiles, cols, rightCol, r, 7);
            }
          }
        }
        // Floating coins over the pyramid valley
        const apexCol = cursor + steps;
        coins.push(
          { col: apexCol, row: baseGroundRow - steps - 2 },
          { col: apexCol + 1, row: baseGroundRow - steps - 2 },
        );
        if (shouldPlaceStar) placeStarCoin(apexCol, baseGroundRow - steps - 3);
        if (rng() < bp.enemyDensity * 0.85) {
          enemies.push({ kind: pickEnemy(seasonIndex, rng, false, true), col: Math.min(baseEnd - 2, cursor + steps + 1), row: baseGroundRow - 1 });
        }
        cursor = baseEnd;
        if (rng() < 0.45 && cursor < playEnd - 3) {
          if (useLava) fillHazardPool(tiles, cols, cursor, cursor + 1, 13);
          cursor += 2;
        }
        lastGroundRow = baseGroundRow;
        break;
      }

      case 'spring_vaults': {
        const endC = Math.min(playEnd, cursor + 4);
        for (let c = cursor; c < endC; c += 1) {
          fillGroundColumn(tiles, cols, c, baseGroundRow, useIce);
        }
        // Place spring bounce pad launching over a gap to high shelf
        const springCol = endC - 1;
        setTile(tiles, cols, springCol, baseGroundRow - 1, 15);
        const gapW = 3;
        if (useLava) fillHazardPool(tiles, cols, endC, endC + gapW - 1, 13);
        const landStart = endC + gapW;
        const landEnd = Math.min(playEnd, landStart + 5);
        const shelfRow = Math.max(6, 8 + (segmentIndex % 2));
        for (let c = landStart; c < landEnd; c += 1) {
          setTile(tiles, cols, c, shelfRow, 18);
          fillGroundColumn(tiles, cols, c, baseGroundRow, useIce);
          coins.push({ col: c, row: shelfRow - 1 });
        }
        // Arc of coins above the spring
        coins.push(
          { col: springCol + 1, row: baseGroundRow - 4 },
          { col: springCol + 2, row: baseGroundRow - 6 },
        );
        if (shouldPlaceStar) placeStarCoin(springCol + 2, baseGroundRow - 7);
        if (rng() < bp.enemyDensity * 0.85 && landEnd - landStart >= 3) {
          enemies.push({ kind: pickEnemy(seasonIndex, rng, true, false), col: landStart + 2, row: baseGroundRow - 1 });
        }
        cursor = landEnd;
        lastGroundRow = baseGroundRow;
        break;
      }

      case 'split_skyway': {
        const endC = Math.min(playEnd, cursor + segWidth + 2);
        const lowRow = 12;
        const highRow = 6;
        for (let c = cursor; c < endC; c += 1) {
          fillGroundColumn(tiles, cols, c, lowRow, useIce);
          if (c >= cursor + 2 && c < endC - 1) {
            setTile(tiles, cols, c, highRow, c % 3 === 0 ? 4 : 3);
            coins.push({ col: c, row: highRow - 1 });
          }
        }
        // Spring or stairs up to upper skyway
        setTile(tiles, cols, cursor, lowRow - 1, 15);
        setTile(tiles, cols, cursor + 3, lowRow - 3, 18);
        if (shouldPlaceStar) placeStarCoin(Math.floor((cursor + endC) / 2), highRow - 2);
        if (rng() < bp.enemyDensity * 0.9) {
          enemies.push({ kind: pickEnemy(seasonIndex, rng, false, true), col: cursor + 4, row: lowRow - 1 });
          enemies.push({ kind: 'flyer', col: cursor + 5, row: highRow + 2, range: 2 });
        }
        cursor = endC;
        if (rng() < 0.4 && cursor < playEnd - 3) {
          if (useLava) fillHazardPool(tiles, cols, cursor, cursor + 1, 13);
          cursor += 2;
        }
        lastGroundRow = lowRow;
        break;
      }

      case 'crumble_sprint': {
        const landStart = cursor;
        const landEnd = Math.min(playEnd, cursor + 4);
        for (let c = landStart; c < landEnd; c += 1) {
          fillGroundColumn(tiles, cols, c, baseGroundRow, useIce);
        }
        const bridgeStart = landEnd;
        const bridgeLen = 5 + (segmentIndex % 2);
        if (useLava) fillHazardPool(tiles, cols, bridgeStart, Math.min(playEnd, bridgeStart + bridgeLen - 1), 13);
        for (let b = 0; b < bridgeLen; b += 1) {
          const bc = bridgeStart + b;
          if (bc >= playEnd) break;
          crumbleBlocks.push({ col: bc, row: baseGroundRow - (b % 2 === 0 ? 1 : 2) });
          coins.push({ col: bc, row: baseGroundRow - 3 });
        }
        if (shouldPlaceStar) placeStarCoin(bridgeStart + Math.floor(bridgeLen / 2), baseGroundRow - 5);
        if (useLava && rng() > 0.35) {
          enemies.push({ kind: 'lavaorb', col: bridgeStart + 2, row: 13, range: 5 });
        }
        cursor = bridgeStart + bridgeLen;
        lastGroundRow = baseGroundRow;
        break;
      }

      case 'lift_crossing': {
        const landEnd = Math.min(playEnd, cursor + 4);
        for (let c = cursor; c < landEnd; c += 1) {
          fillGroundColumn(tiles, cols, c, baseGroundRow, useIce);
        }
        const gapLen = 7;
        if (useLava) fillHazardPool(tiles, cols, landEnd, Math.min(playEnd, landEnd + gapLen - 1), 13);
        const axis: 'x' | 'y' = segmentIndex % 2 === 0 ? 'x' : 'y';
        movingPlatforms.push({
          col: landEnd + 1,
          row: axis === 'y' ? 9 : 10,
          widthTiles: 3,
          axis,
          distanceTiles: axis === 'y' ? 3 : 3,
          speed: 34 + seasonIndex * 6,
        });
        coins.push(
          { col: landEnd + 2, row: 7 },
          { col: landEnd + 3, row: 6 },
          { col: landEnd + 4, row: 7 },
        );
        if (shouldPlaceStar) placeStarCoin(landEnd + 3, 5);
        if (rng() < bp.enemyDensity * 0.8) {
          enemies.push({ kind: 'flyer', col: landEnd + 3, row: 8, range: 2 });
        }
        cursor = landEnd + gapLen;
        lastGroundRow = baseGroundRow;
        break;
      }

      case 'boss_bridge': {
        const segEnd = Math.min(playEnd, cursor + segWidth);
        if (cursor < playEnd - 18) {
          for (let c = cursor; c < segEnd; c += 1) {
            fillGroundColumn(tiles, cols, c, baseGroundRow, useIce);
          }
          setTile(tiles, cols, cursor + 2, baseGroundRow - 4, rng() > 0.5 ? 5 : 4);
          setTile(tiles, cols, cursor + 3, baseGroundRow - 4, 3);
          setTile(tiles, cols, cursor + 4, baseGroundRow - 4, 4);
          if (shouldPlaceStar) placeStarCoin(cursor + 3, baseGroundRow - 6);
          if (rng() < bp.enemyDensity * 0.8) {
            enemies.push({ kind: pickEnemy(seasonIndex, rng, true, true), col: midCol, row: baseGroundRow - 1 });
          }
          cursor = segEnd;
          if (rng() < 0.5 && cursor < playEnd - 22) {
            if (useLava) fillHazardPool(tiles, cols, cursor, cursor + 2, 13);
            setTile(tiles, cols, cursor + 1, baseGroundRow - 2, 18);
            cursor += 3;
          }
        } else {
          // Flat Boss Arena just before flagpole!
          for (let c = cursor; c < playEnd; c += 1) {
            fillGroundColumn(tiles, cols, c, baseGroundRow, false);
          }
          // Overhead safe bounce blocks
          setTile(tiles, cols, cursor + 4, 8, 5);
          setTile(tiles, cols, cursor + 8, 8, 4);
          setTile(tiles, cols, cursor + 12, 8, 17);
          enemies.push({
            kind: 'boss',
            col: Math.min(playEnd - 4, cursor + 11),
            row: baseGroundRow - 2,
            range: 6,
            speed: 44 + seasonIndex * 7,
          });
          if (starPlaced < 3) placeStarCoin(cursor + 8, 5);
          cursor = playEnd;
        }
        lastGroundRow = baseGroundRow;
        break;
      }
    }

    segmentIndex += 1;
  }

  // Ensure exactly 3 Bintang Emas exist in every level
  while (starPlaced < 3) {
    const col = Math.min(playEnd - 4, playStart + 18 + starPlaced * 26);
    placeStarCoin(col, 6);
  }

  // Finish arena with flagpole & retro castle (cols playEnd .. cols - 1)
  for (let c = playEnd; c < cols; c += 1) {
    fillGroundColumn(tiles, cols, c, baseGroundRow, false);
  }
  // Classic victory staircase
  for (let s = 0; s < 4; s += 1) {
    for (let r = baseGroundRow - 1; r >= baseGroundRow - 1 - s; r -= 1) {
      setTile(tiles, cols, playEnd + 1 + s, r, 7);
    }
  }
  const flagCol = playEnd + 10;

  // Build normalized preview silhouette heights for Level Select cards
  const sampleCount = 24;
  const previewHeights: number[] = [];
  for (let i = 0; i < sampleCount; i += 1) {
    const c = Math.floor((i / (sampleCount - 1)) * (cols - 1));
    let surfaceRow = LEVEL_ROWS;
    for (let r = 0; r < LEVEL_ROWS; r += 1) {
      const t = getTile(tiles, cols, c, r);
      if (t !== 0 && t !== 13 && t !== 14) {
        surfaceRow = r;
        break;
      }
    }
    const normalized = Math.max(0.08, Math.min(1, 1 - surfaceRow / LEVEL_ROWS));
    previewHeights.push(normalized);
  }

  const level: LevelDef = {
    id: clampedId,
    seasonIndex,
    seasonId: season.id,
    stageInSeason: stageIdx + 1,
    code: `${seasonIndex + 1}-${stageIdx + 1}`,
    modelJalur: bp.name,
    trackType: bp.trackType,
    cols,
    rows: LEVEL_ROWS,
    timeLimit: Math.max(120, Math.round(cols * 1.15)),
    isBossLevel: stageIdx === 9,
    tiles,
    coins,
    enemies,
    movingPlatforms,
    crumbleBlocks,
    spawnCol: 2,
    spawnRow: baseGroundRow - 1,
    checkpointCol,
    checkpointRow,
    flagCol,
    flagGroundRow: baseGroundRow,
    previewHeights,
  };

  levelCache.set(clampedId, level);
  return level;
}
