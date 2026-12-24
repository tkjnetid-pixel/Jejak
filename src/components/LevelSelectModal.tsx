import React, { useMemo, useState } from 'react';
import { Crown, Lock, Star, X, Play, Coins, CheckCircle2 } from 'lucide-react';
import { ALL_TRACK_META, buildLevel } from '../game/levels';
import { SEASONS } from '../game/seasons';
import type { PlayerProgressData } from '../game/types';

interface LevelSelectModalProps {
  currentLevelId: number;
  progress: PlayerProgressData;
  onSelectLevel: (levelId: number) => void;
  onClose: () => void;
}

export const LevelSelectModal: React.FC<LevelSelectModalProps> = ({
  currentLevelId,
  progress,
  onSelectLevel,
  onClose,
}) => {
  const unlockedLevel = Math.max(1, Math.min(50, progress.unlockedLevel || 1));
  const initialSeason = Math.min(4, Math.max(0, Math.floor((currentLevelId - 1) / 10)));
  const [selectedSeasonIdx, setSelectedSeasonIdx] = useState(initialSeason);
  const season = SEASONS[selectedSeasonIdx];

  const seasonLevels = useMemo(() => {
    return ALL_TRACK_META.filter((m) => m.seasonIndex === selectedSeasonIdx).map((meta) => {
      const def = buildLevel(meta.id);
      const record = progress.levelRecords[String(meta.id)];
      return { meta, previewHeights: def.previewHeights, record };
    });
  }, [selectedSeasonIdx, progress.levelRecords]);

  const seasonStars = useMemo(() => {
    let earned = 0;
    for (const item of seasonLevels) {
      earned += item.record?.stars ?? 0;
    }
    return earned;
  }, [seasonLevels]);

  const totalCleared = useMemo(() => {
    return Object.values(progress.levelRecords).filter((r) => r && r.score > 0).length;
  }, [progress.levelRecords]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/88 flex items-center justify-center p-2 sm:p-4 safe-x safe-top safe-bottom">
      <div className="retro-panel w-full max-w-5xl max-h-[94dvh] flex flex-col overflow-hidden rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-3 border-b-2 border-slate-700 bg-slate-900 shrink-0">
          <div className="min-w-0">
            <h2 className="font-pixel text-[11px] sm:text-sm text-amber-400 truncate">
              Pilih 50 Model Jalur
            </h2>
            <p className="text-[10px] sm:text-xs text-slate-300 mt-0.5 font-mono-num">
              Terbuka {unlockedLevel}/50 · {totalCleared}/50 selesai · {seasonStars}/30 bintang
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Pemilihan Level"
            className="retro-btn bg-slate-800 hover:bg-slate-700 text-slate-100 p-1.5 sm:p-2 rounded-lg shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* 5 Season Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto px-2.5 py-1.5 sm:px-3 sm:py-2 bg-slate-900/70 border-b border-slate-800 retro-scroll shrink-0">
          {SEASONS.map((s) => {
            const active = s.index === selectedSeasonIdx;
            const seasonStart = s.index * 10 + 1;
            const seasonLocked = unlockedLevel < seasonStart;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedSeasonIdx(s.index)}
                className={`px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer border inline-flex items-center gap-1 ${
                  active
                    ? 'text-slate-950 border-white/80'
                    : seasonLocked
                    ? 'bg-slate-900/70 text-slate-500 border-slate-800 hover:bg-slate-800/80'
                    : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-700'
                }`}
                style={active ? { backgroundColor: s.accentHex } : undefined}
              >
                {seasonLocked && <Lock className="w-3 h-3 shrink-0" />}
                <span>{s.index + 1}. {s.shortName}</span>
              </button>
            );
          })}
        </div>

        {/* Season Subtitle */}
        <div
          className="px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs text-slate-100 flex items-center justify-between gap-2 border-b border-slate-800 shrink-0"
          style={{
            background: `linear-gradient(90deg, ${season.skyTop}cc, ${season.skyMid}66, transparent)`,
          }}
        >
          <span className="font-semibold truncate">
            {season.name} · {season.subtitle}
          </span>
          <span className="text-[10px] sm:text-[11px] text-slate-200 font-mono-num shrink-0">
            Lv {selectedSeasonIdx * 10 + 1}–{selectedSeasonIdx * 10 + 10}
          </span>
        </div>

        {/* 10 Track Model Cards */}
        <div className="flex-1 overflow-y-auto retro-scroll p-2.5 sm:p-3.5 grid grid-cols-2 sm:grid-cols-5 gap-2 bg-slate-950/90">
          {seasonLevels.map(({ meta, previewHeights, record }) => {
            const isCurrent = meta.id === currentLevelId;
            const isUnlocked = meta.id <= unlockedLevel;
            const isCleared = Boolean(record && record.score > 0);
            const stars = record?.stars ?? 0;

            return (
              <button
                key={meta.id}
                type="button"
                disabled={!isUnlocked}
                onClick={() => {
                  if (isUnlocked) onSelectLevel(meta.id);
                }}
                aria-label={
                  isUnlocked
                    ? `Main Level ${meta.id} ${meta.modelJalur}`
                    : `Level ${meta.id} terkunci. Selesaikan Level ${meta.id - 1} terlebih dahulu`
                }
                className={`group text-left rounded-lg border-2 p-2 flex flex-col gap-1.5 transition-transform ${
                  !isUnlocked
                    ? 'bg-slate-900/45 border-slate-800 opacity-60 cursor-not-allowed'
                    : isCurrent
                    ? 'bg-slate-800 border-amber-400 active:scale-[0.98] cursor-pointer'
                    : 'bg-slate-900 border-slate-700 hover:border-slate-500 hover:bg-slate-800/90 active:scale-[0.98] cursor-pointer'
                }`}
              >
                {/* Top code & lock/boss icon */}
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`font-pixel text-[9px] sm:text-[10px] ${
                      isUnlocked ? 'text-amber-400' : 'text-slate-500'
                    }`}
                  >
                    {meta.code}
                  </span>
                  {!isUnlocked ? (
                    <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  ) : meta.isBossLevel ? (
                    <span className="inline-flex items-center gap-0.5 text-[9px] sm:text-[10px] font-semibold text-red-400">
                      <Crown className="w-3 h-3" />
                      Boss
                    </span>
                  ) : isCleared ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <span className="text-[9px] font-mono-num text-slate-400">
                      #{meta.id}
                    </span>
                  )}
                </div>

                {/* Live Track Silhouette Preview SVG */}
                <div
                  className={`w-full h-9 sm:h-10 rounded border border-slate-700 overflow-hidden relative ${
                    !isUnlocked ? 'grayscale' : ''
                  }`}
                  style={{
                    background: `linear-gradient(180deg, ${season.skyTop}, ${season.skyBottom})`,
                  }}
                >
                  <svg viewBox="0 0 120 40" className="w-full h-full" preserveAspectRatio="none">
                    <path
                      d={
                        `M 0 40 ` +
                        previewHeights
                          .map((h, i) => {
                            const x = (i / (previewHeights.length - 1)) * 120;
                            const y = 40 - h * 28;
                            return `L ${x.toFixed(1)} ${y.toFixed(1)}`;
                          })
                          .join(' ') +
                        ` L 120 40 Z`
                      }
                      fill={season.groundFill}
                    />
                    <path
                      d={previewHeights
                        .map((h, i) => {
                          const x = (i / (previewHeights.length - 1)) * 120;
                          const y = 40 - h * 28;
                          return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                        })
                        .join(' ')}
                      fill="none"
                      stroke={season.topColor}
                      strokeWidth="3"
                    />
                    <line x1="112" y1="6" x2="112" y2="28" stroke="#f8fafc" strokeWidth="1.8" />
                    <rect x="106" y="7" width="6" height="4" fill={season.accentHex} />
                  </svg>
                  {!isUnlocked && (
                    <div className="absolute inset-0 bg-slate-950/45 flex items-center justify-center">
                      <Lock className="w-4 h-4 text-slate-300" />
                    </div>
                  )}
                </div>

                {/* Unique Track Model Name */}
                <div className="min-w-0">
                  <div
                    className={`text-[11px] font-semibold truncate ${
                      isUnlocked ? 'text-slate-100' : 'text-slate-400'
                    }`}
                  >
                    {meta.modelJalur}
                  </div>
                  <div className="text-[9px] sm:text-[10px] text-slate-400 truncate mt-0.5">
                    {isUnlocked ? meta.trackType : `Selesaikan Lv ${meta.id - 1}`}
                  </div>
                </div>

                {/* Stars & Score Row */}
                <div className="mt-auto pt-1 border-t border-slate-800 flex items-center justify-between gap-1">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3].map((n) => (
                      <Star
                        key={n}
                        className={`w-3 h-3 ${
                          isUnlocked && n <= stars
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                  {!isUnlocked ? (
                    <span className="text-[9px] text-slate-500">Kunci</span>
                  ) : isCleared && record ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-mono-num text-amber-300">
                      <Coins className="w-3 h-3" />
                      {record.coins}
                    </span>
                  ) : (
                    <Play className="w-3 h-3 text-slate-300 group-hover:text-amber-400" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
