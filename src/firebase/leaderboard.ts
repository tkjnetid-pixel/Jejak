import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  db,
  handleFirestoreError,
  OperationType,
} from './config';
import { getSeasonByLevel } from '../game/seasons';
import type {
  LeaderboardEntry,
  LevelRecord,
  PlayerProgressData,
  SeasonId,
} from '../game/types';

const LOCAL_PROGRESS_KEY = 'bima_bros_progress_v1';
const LOCAL_NAME_KEY = 'bima_bros_nickname_v1';

// Blueprint verbatim constraints
const DISPLAY_NAME_MAX = 24;
const DISPLAY_NAME_REGEX = /^[a-zA-Z0-9 _\-\.]+$/;
const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
const VALID_SEASONS: SeasonId[] = ['semi', 'panas', 'gugur', 'dingin', 'badai'];

export function sanitizeDisplayName(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9 _\-\.]/g, '')
    .trim()
    .slice(0, DISPLAY_NAME_MAX);
  if (cleaned.length > 0 && DISPLAY_NAME_REGEX.test(cleaned)) {
    return cleaned;
  }
  return 'Pemain Bima';
}

export function getSavedNickname(): string {
  try {
    const val = localStorage.getItem(LOCAL_NAME_KEY);
    if (val) return sanitizeDisplayName(val);
  } catch {
    // ignore storage errors
  }
  return '';
}

export function saveNicknameLocally(name: string): void {
  try {
    localStorage.setItem(LOCAL_NAME_KEY, sanitizeDisplayName(name));
  } catch {
    // ignore storage errors
  }
}

export function createEmptyProgress(uid = 'local', displayName = 'Pemain Bima'): PlayerProgressData {
  return {
    uid,
    displayName: sanitizeDisplayName(displayName),
    unlockedLevel: 1,
    totalCoins: 0,
    totalScore: 0,
    levelRecords: {},
  };
}

export function loadLocalProgress(): PlayerProgressData {
  try {
    const raw = localStorage.getItem(LOCAL_PROGRESS_KEY);
    if (!raw) return createEmptyProgress('local', getSavedNickname() || 'Pemain Bima');
    const parsed = JSON.parse(raw) as Partial<PlayerProgressData>;
    const records: Record<string, LevelRecord> = {};
    if (parsed.levelRecords && typeof parsed.levelRecords === 'object') {
      for (const [key, val] of Object.entries(parsed.levelRecords)) {
        const num = Number(key);
        if (Number.isInteger(num) && num >= 1 && num <= 50 && val && typeof val === 'object') {
          records[String(num)] = {
            score: clampInt(val.score, 0, 9999999),
            coins: clampInt(val.coins, 0, 99999),
            stars: clampInt(val.stars, 0, 3),
            bestTimeMs: clampInt(val.bestTimeMs, 0, 9999999),
          };
        }
      }
    }
    const merged: PlayerProgressData = {
      uid: 'local',
      displayName: sanitizeDisplayName(parsed.displayName || getSavedNickname() || 'Pemain Bima'),
      unlockedLevel: clampInt(parsed.unlockedLevel ?? 1, 1, 50),
      totalCoins: 0,
      totalScore: 0,
      levelRecords: records,
    };
    return recomputeTotals(merged);
  } catch {
    return createEmptyProgress('local', getSavedNickname() || 'Pemain Bima');
  }
}

export function saveLocalProgress(progress: PlayerProgressData): void {
  try {
    localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage errors
  }
}

function clampInt(value: unknown, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : min;
  return Math.max(min, Math.min(max, n));
}

export function recomputeTotals(progress: PlayerProgressData): PlayerProgressData {
  let totalScore = 0;
  let totalCoins = 0;
  let maxCleared = 0;
  for (const [key, rec] of Object.entries(progress.levelRecords)) {
    const id = Number(key);
    if (id >= 1 && id <= 50 && rec) {
      totalScore += clampInt(rec.score, 0, 9999999);
      totalCoins += clampInt(rec.coins, 0, 99999);
      if (id > maxCleared) maxCleared = id;
    }
  }
  return {
    ...progress,
    totalScore: clampInt(totalScore, 0, 99999999),
    totalCoins: clampInt(totalCoins, 0, 999999),
    unlockedLevel: clampInt(Math.max(progress.unlockedLevel, maxCleared + 1, 1), 1, 50),
  };
}

export function computeStatsFromProgress(progress: PlayerProgressData): {
  totalScore: number;
  totalCoins: number;
  totalStars: number;
  levelsCleared: number;
  highestLevel: number;
  bestTimeMs: number;
  seasonTheme: SeasonId;
} {
  let totalScore = 0;
  let totalCoins = 0;
  let totalStars = 0;
  let levelsCleared = 0;
  let highestLevel = 1;
  let bestTimeMs = 0;

  for (const [key, rec] of Object.entries(progress.levelRecords)) {
    const id = Number(key);
    if (id >= 1 && id <= 50 && rec && rec.score > 0) {
      levelsCleared += 1;
      totalScore += clampInt(rec.score, 0, 9999999);
      totalCoins += clampInt(rec.coins, 0, 99999);
      totalStars += clampInt(rec.stars, 0, 3);
      if (id > highestLevel) highestLevel = id;
      if (rec.bestTimeMs > 0 && (bestTimeMs === 0 || rec.bestTimeMs < bestTimeMs)) {
        bestTimeMs = clampInt(rec.bestTimeMs, 0, 9999999);
      }
    }
  }

  const season = getSeasonByLevel(Math.max(highestLevel, progress.unlockedLevel)).id;
  const seasonTheme: SeasonId = VALID_SEASONS.includes(season) ? season : 'semi';

  return {
    totalScore: clampInt(totalScore, 0, 99999999),
    totalCoins: clampInt(totalCoins, 0, 999999),
    totalStars: clampInt(totalStars, 0, 150),
    levelsCleared: clampInt(levelsCleared, 0, 50),
    highestLevel: clampInt(highestLevel, 1, 50),
    bestTimeMs: clampInt(bestTimeMs, 0, 9999999),
    seasonTheme,
  };
}

export function mergeProgress(
  local: PlayerProgressData,
  remote: PlayerProgressData,
  uid: string,
): PlayerProgressData {
  const mergedRecords: Record<string, LevelRecord> = {};
  for (let i = 1; i <= 50; i += 1) {
    const k = String(i);
    const l = local.levelRecords[k];
    const r = remote.levelRecords[k];
    if (l && r) {
      mergedRecords[k] = {
        score: Math.max(l.score, r.score),
        coins: Math.max(l.coins, r.coins),
        stars: Math.max(l.stars, r.stars),
        bestTimeMs:
          l.bestTimeMs > 0 && r.bestTimeMs > 0
            ? Math.min(l.bestTimeMs, r.bestTimeMs)
            : Math.max(l.bestTimeMs, r.bestTimeMs),
      };
    } else if (l) {
      mergedRecords[k] = { ...l };
    } else if (r) {
      mergedRecords[k] = { ...r };
    }
  }
  return recomputeTotals({
    uid,
    displayName: sanitizeDisplayName(remote.displayName || local.displayName),
    unlockedLevel: clampInt(Math.max(local.unlockedLevel, remote.unlockedLevel), 1, 50),
    totalCoins: 0,
    totalScore: 0,
    levelRecords: mergedRecords,
  });
}

export async function fetchGlobalLeaderboard(
  sortBy: 'totalScore' | 'totalStars' | 'totalCoins' = 'totalScore',
  maxEntries = 25,
): Promise<LeaderboardEntry[]> {
  const boundedLimit = clampInt(maxEntries, 1, 50);
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, path),
      orderBy(sortBy, 'desc'),
      limit(boundedLimit),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const rawSeason = String(data.seasonTheme ?? 'semi') as SeasonId;
      return {
        uid: String(data.uid ?? d.id),
        displayName: sanitizeDisplayName(String(data.displayName ?? 'Pemain Bima')),
        totalScore: clampInt(data.totalScore, 0, 99999999),
        totalCoins: clampInt(data.totalCoins, 0, 999999),
        totalStars: clampInt(data.totalStars, 0, 150),
        levelsCleared: clampInt(data.levelsCleared, 0, 50),
        highestLevel: clampInt(data.highestLevel, 1, 50),
        bestTimeMs: clampInt(data.bestTimeMs, 0, 9999999),
        seasonTheme: VALID_SEASONS.includes(rawSeason) ? rawSeason : 'semi',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadRemoteProgress(user: User): Promise<PlayerProgressData | null> {
  if (!ID_REGEX.test(user.uid)) return null;
  const path = `users/${user.uid}/private/progress`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid, 'private', 'progress'));
    if (!snap.exists()) return null;
    const data = snap.data();
    const rawRecords = (data.levelRecords ?? {}) as Record<string, LevelRecord>;
    const cleanRecords: Record<string, LevelRecord> = {};
    for (const [k, v] of Object.entries(rawRecords)) {
      const n = Number(k);
      if (Number.isInteger(n) && n >= 1 && n <= 50 && v && typeof v === 'object') {
        cleanRecords[String(n)] = {
          score: clampInt(v.score, 0, 9999999),
          coins: clampInt(v.coins, 0, 99999),
          stars: clampInt(v.stars, 0, 3),
          bestTimeMs: clampInt(v.bestTimeMs, 0, 9999999),
        };
      }
    }
    return recomputeTotals({
      uid: user.uid,
      displayName: sanitizeDisplayName(String(data.displayName ?? user.displayName ?? 'Pemain Bima')),
      unlockedLevel: clampInt(data.unlockedLevel, 1, 50),
      totalCoins: 0,
      totalScore: 0,
      levelRecords: cleanRecords,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncProgressAndLeaderboard(
  user: User,
  progress: PlayerProgressData,
): Promise<void> {
  if (!user.emailVerified || !ID_REGEX.test(user.uid)) return;

  const cleanName = sanitizeDisplayName(progress.displayName || user.displayName || 'Pemain Bima');
  const cleanRecords: Record<string, LevelRecord> = {};
  for (const [k, v] of Object.entries(progress.levelRecords)) {
    const n = Number(k);
    if (Number.isInteger(n) && n >= 1 && n <= 50 && v) {
      cleanRecords[String(n)] = {
        score: clampInt(v.score, 0, 9999999),
        coins: clampInt(v.coins, 0, 99999),
        stars: clampInt(v.stars, 0, 3),
        bestTimeMs: clampInt(v.bestTimeMs, 0, 9999999),
      };
    }
  }

  const normalized = recomputeTotals({
    ...progress,
    uid: user.uid,
    displayName: cleanName,
    levelRecords: cleanRecords,
  });

  // 1. Save private progress doc
  const progressRef = doc(db, 'users', user.uid, 'private', 'progress');
  const progressPath = `users/${user.uid}/private/progress`;
  try {
    const existingProg = await getDoc(progressRef);
    if (!existingProg.exists()) {
      await setDoc(progressRef, {
        uid: user.uid,
        displayName: cleanName,
        unlockedLevel: normalized.unlockedLevel,
        totalCoins: normalized.totalCoins,
        totalScore: normalized.totalScore,
        levelRecords: cleanRecords,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(progressRef, {
        displayName: cleanName,
        unlockedLevel: normalized.unlockedLevel,
        totalCoins: normalized.totalCoins,
        totalScore: normalized.totalScore,
        levelRecords: cleanRecords,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, progressPath);
  }

  // 2. Sync public global leaderboard doc (monotonic best-record guarantees)
  const stats = computeStatsFromProgress(normalized);
  const lbRef = doc(db, 'leaderboard', user.uid);
  const lbPath = `leaderboard/${user.uid}`;
  try {
    const existingLb = await getDoc(lbRef);
    if (!existingLb.exists()) {
      await setDoc(lbRef, {
        uid: user.uid,
        displayName: cleanName,
        totalScore: stats.totalScore,
        totalCoins: stats.totalCoins,
        totalStars: stats.totalStars,
        levelsCleared: stats.levelsCleared,
        highestLevel: stats.highestLevel,
        bestTimeMs: stats.bestTimeMs,
        seasonTheme: stats.seasonTheme,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const prev = existingLb.data();
      const nextScore = Math.max(clampInt(prev.totalScore, 0, 99999999), stats.totalScore);
      const nextCoins = Math.max(clampInt(prev.totalCoins, 0, 999999), stats.totalCoins);
      const nextStars = Math.max(clampInt(prev.totalStars, 0, 150), stats.totalStars);
      const nextCleared = Math.max(clampInt(prev.levelsCleared, 0, 50), stats.levelsCleared);
      const nextHighest = Math.max(clampInt(prev.highestLevel, 1, 50), stats.highestLevel);
      const prevTime = clampInt(prev.bestTimeMs, 0, 9999999);
      const nextTime =
        prevTime > 0 && stats.bestTimeMs > 0
          ? Math.min(prevTime, stats.bestTimeMs)
          : Math.max(prevTime, stats.bestTimeMs);

      await updateDoc(lbRef, {
        displayName: cleanName,
        totalScore: nextScore,
        totalCoins: nextCoins,
        totalStars: nextStars,
        levelsCleared: nextCleared,
        highestLevel: nextHighest,
        bestTimeMs: nextTime,
        seasonTheme: stats.seasonTheme,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, lbPath);
  }
}
