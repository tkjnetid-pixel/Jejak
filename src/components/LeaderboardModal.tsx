import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Trophy,
  X,
  Star,
  Coins,
  LogIn,
  LogOut,
  RefreshCw,
  Check,
} from 'lucide-react';
import { signInWithGoogle, signOutUser } from '../firebase/config';
import {
  computeStatsFromProgress,
  fetchGlobalLeaderboard,
  sanitizeDisplayName,
  saveNicknameLocally,
  syncProgressAndLeaderboard,
} from '../firebase/leaderboard';
import { SEASON_MAP } from '../game/seasons';
import type { LeaderboardEntry, PlayerProgressData } from '../game/types';

interface LeaderboardModalProps {
  user: User | null;
  progress: PlayerProgressData;
  onUpdateNickname: (name: string) => void;
  onClose: () => void;
}

type SortKey = 'totalScore' | 'totalStars' | 'totalCoins';

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  user,
  progress,
  onUpdateNickname,
  onClose,
}) => {
  const [sortBy, setSortBy] = useState<SortKey>('totalScore');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nickname, setNickname] = useState(progress.displayName || 'Pemain Bima');
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const localStats = computeStatsFromProgress(progress);

  const loadBoard = async (key: SortKey) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchGlobalLeaderboard(key, 25);
      setEntries(data);
    } catch (err) {
      console.error(err);
      setErrorMsg('Gagal memuat papan peringkat global. Periksa koneksi internet Anda.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBoard(sortBy);
  }, [sortBy]);

  useEffect(() => {
    setNickname(progress.displayName || 'Pemain Bima');
  }, [progress.displayName]);

  const handleLogin = async () => {
    setAuthBusy(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch {
      setErrorMsg('Masuk Google dibatalkan atau terblokir browser.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveAndSync = async () => {
    const clean = sanitizeDisplayName(nickname);
    setNickname(clean);
    saveNicknameLocally(clean);
    onUpdateNickname(clean);

    if (!user) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await syncProgressAndLeaderboard(user, {
        ...progress,
        uid: user.uid,
        displayName: clean,
      });
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 2000);
      await loadBoard(sortBy);
    } catch (err) {
      console.error(err);
      setErrorMsg('Gagal menyinkronkan skor ke papan peringkat global.');
    } finally {
      setSaving(false);
    }
  };

  const formatBestTime = (ms: number) => {
    if (!ms || ms <= 0) return '-';
    return `${(ms / 1000).toFixed(1)}d`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/88 flex items-center justify-center p-2 sm:p-4 safe-x safe-top safe-bottom">
      <div className="retro-panel w-full max-w-2xl max-h-[94dvh] flex flex-col overflow-hidden rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b-2 border-slate-700 bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-pixel text-xs sm:text-sm text-amber-400 truncate">
                Papan Peringkat Global
              </h2>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Rekor terbaik pemain dari 50 jalur petualangan
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadBoard(sortBy)}
              aria-label="Muat Ulang Peringkat"
              className="retro-btn bg-slate-800 hover:bg-slate-700 text-slate-100 p-2 rounded-lg cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Papan Peringkat"
              className="retro-btn bg-slate-800 hover:bg-slate-700 text-slate-100 p-2 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Player Account & Sync Bar */}
        <div className="p-3.5 bg-slate-900/80 border-b border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3 font-mono-num text-slate-200">
              <span>Skor: <strong className="text-amber-400">{localStats.totalScore.toLocaleString('id-ID')}</strong></span>
              <span className="text-slate-600">·</span>
              <span>{localStats.totalStars}/150 ★</span>
              <span className="text-slate-600">·</span>
              <span>{localStats.levelsCleared}/50 Level</span>
            </div>

            {user ? (
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleLogin()}
                disabled={authBusy}
                className="retro-btn bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-xs px-3.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-3.5 h-3.5" />
                {authBusy ? 'Menghubungkan...' : 'Masuk Google'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={nickname}
              maxLength={24}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Nama panggilan (maks 24 huruf)"
              className="flex-1 min-w-0 bg-slate-950 border-2 border-slate-700 focus:border-amber-400 rounded-lg px-3 py-1.5 text-xs text-white outline-none"
            />
            <button
              type="button"
              onClick={() => void handleSaveAndSync()}
              disabled={saving}
              className="retro-btn bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs px-3.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
            >
              {savedToast ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Tersimpan
                </>
              ) : user ? (
                saving ? 'Menyimpan...' : 'Kirim Skor'
              ) : (
                'Simpan Nama'
              )}
            </button>
          </div>
          {!user && (
            <p className="text-[11px] text-slate-400">
              Masuk dengan Google agar skor dan bintang Anda otomatis tercatat di papan peringkat global.
            </p>
          )}
        </div>

        {/* Sort Segmented Tabs */}
        <div className="px-3.5 py-2 flex items-center gap-1.5 bg-slate-950 border-b border-slate-800">
          {(
            [
              { key: 'totalScore', label: 'Skor Total' },
              { key: 'totalStars', label: 'Bintang' },
              { key: 'totalCoins', label: 'Koin' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSortBy(tab.key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                sortBy === tab.key
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Leaderboard Table Body */}
        <div className="flex-1 overflow-y-auto retro-scroll bg-slate-950">
          {errorMsg && (
            <div className="m-3 p-3 rounded-lg bg-red-950/60 border border-red-700 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {loading ? (
            <div className="py-14 text-center text-xs text-slate-400 font-pixel">
              Memuat Peringkat...
            </div>
          ) : entries.length === 0 ? (
            <div className="py-14 px-6 text-center space-y-2">
              <Trophy className="w-8 h-8 text-amber-400/70 mx-auto" />
              <p className="text-sm font-semibold text-slate-200">
                Belum ada rekor global tercatat
              </p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Selesaikan minimal satu jalur dan masuk dengan Google untuk menjadi pemain peringkat #1 di dunia.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {entries.map((entry, idx) => {
                const rank = idx + 1;
                const isMe = user?.uid === entry.uid;
                const seasonInfo = SEASON_MAP[entry.seasonTheme] ?? SEASON_MAP.semi;
                return (
                  <div
                    key={entry.uid}
                    className={`px-4 py-2.5 flex items-center gap-3 text-xs ${
                      isMe ? 'bg-amber-400/10' : 'hover:bg-slate-900/70'
                    }`}
                  >
                    <div
                      className={`font-pixel text-[10px] w-7 shrink-0 text-center ${
                        rank === 1
                          ? 'text-amber-300'
                          : rank === 2
                          ? 'text-slate-200'
                          : rank === 3
                          ? 'text-orange-400'
                          : 'text-slate-500'
                      }`}
                    >
                      {rank}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-slate-100 truncate">
                        {entry.displayName} {isMe ? '(Anda)' : ''}
                      </div>
                      <div className="text-[11px] text-slate-400 flex items-center gap-2">
                        <span style={{ color: seasonInfo.accentHex }}>{seasonInfo.shortName}</span>
                        <span>·</span>
                        <span className="font-mono-num">Lv {entry.highestLevel}</span>
                        <span>·</span>
                        <span className="font-mono-num">{formatBestTime(entry.bestTimeMs)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 font-mono-num shrink-0">
                      <span className="hidden sm:inline-flex items-center gap-1 text-slate-300">
                        <Coins className="w-3.5 h-3.5 text-amber-400" />
                        {entry.totalCoins}
                      </span>
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        {entry.totalStars}
                      </span>
                      <span className="font-bold text-white min-w-[64px] text-right">
                        {entry.totalScore.toLocaleString('id-ID')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
