import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Coins,
  Crown,
  Heart,
  Map,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Star,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { auth } from './firebase/config';
import {
  loadLocalProgress,
  loadRemoteProgress,
  mergeProgress,
  recomputeTotals,
  sanitizeDisplayName,
  saveLocalProgress,
  syncProgressAndLeaderboard,
} from './firebase/leaderboard';
import { audio } from './game/audio';
import { Bima3DEngine } from './game3d/engine3d';
import { SEASON_MAP } from './game/seasons';
import type {
  GameScreen,
  HudSnapshot,
  InputState,
  LevelClearSummary,
  OrientationMode,
  PlayerProgressData,
} from './game/types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LeaderboardModal } from './components/LeaderboardModal';
import { LevelSelectModal } from './components/LevelSelectModal';
import { TouchControls } from './components/TouchControls';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  coins: 0,
  lives: 3,
  timeLeft: 160,
  levelId: 1,
  levelCode: '1-1',
  modelJalur: 'Bukit Pembuka',
  seasonId: 'semi',
  seasonName: 'Musim Semi',
  powerState: 'small',
  starTimer: 0,
  starsCollected: [false, false, false],
  checkpointReached: false,
  bossHp: 0,
  bossMaxHp: 0,
  progressRatio: 0,
  elapsedMs: 0,
};

function detectOrientation(): OrientationMode {
  if (typeof window === 'undefined') return 'landscape';
  if (window.matchMedia && window.matchMedia('(orientation: landscape)').matches) {
    return 'landscape';
  }
  return window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait';
}

function GameShell() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Bima3DEngine | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const [screen, setScreen] = useState<GameScreen>('TITLE');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [clearSummary, setClearSummary] = useState<LevelClearSummary | null>(null);
  const [gameOverInfo, setGameOverInfo] = useState<{ score: number; levelId: number } | null>(null);

  const [orientation, setOrientation] = useState<OrientationMode>(() => detectOrientation());
  const [orientationLock, setOrientationLock] = useState<'auto' | OrientationMode>('auto');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => audio.isMuted());

  const [showLevelSelect, setShowLevelSelect] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [progress, setProgress] = useState<PlayerProgressData>(() => loadLocalProgress());
  const progressRef = useRef<PlayerProgressData>(progress);
  const userRef = useRef<User | null>(null);
  const screenRef = useRef<GameScreen>('TITLE');

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  const effectiveOrientation: OrientationMode =
    orientationLock === 'auto' ? orientation : orientationLock;

  // Automatic real-time orientation detection (smooth landscape <-> portrait switch!)
  useEffect(() => {
    const updateOrientation = () => {
      setOrientation(detectOrientation());
    };
    const mq = window.matchMedia?.('(orientation: landscape)');
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    mq?.addEventListener?.('change', updateOrientation);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
      mq?.removeEventListener?.('change', updateOrientation);
    };
  }, []);

  // Auth listener & automatic cloud save merge
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) return;
      try {
        const remote = await loadRemoteProgress(nextUser);
        const local = loadLocalProgress();
        const baseName = sanitizeDisplayName(
          remote?.displayName || local.displayName || nextUser.displayName || 'Pemain Bima',
        );
        const merged = remote
          ? mergeProgress({ ...local, displayName: baseName }, remote, nextUser.uid)
          : recomputeTotals({ ...local, uid: nextUser.uid, displayName: baseName });
        setProgress(merged);
        saveLocalProgress(merged);
        await syncProgressAndLeaderboard(nextUser, merged);
      } catch (err) {
        console.error('Auth sync skipped:', err);
      }
    });
    return unsub;
  }, []);

  // Persist level clear & push to global leaderboard
  const handleLevelClear = useCallback((summary: LevelClearSummary) => {
    setClearSummary(summary);
    setScreen('LEVEL_CLEAR');
    engineRef.current?.setPaused(true);

    setProgress((prev) => {
      const k = String(summary.levelId);
      const oldRec = prev.levelRecords[k];
      const nextRec = {
        score: Math.max(oldRec?.score ?? 0, summary.totalLevelScore),
        coins: Math.max(oldRec?.coins ?? 0, summary.coins),
        stars: Math.max(oldRec?.stars ?? 0, summary.starsEarned),
        bestTimeMs:
          oldRec?.bestTimeMs && oldRec.bestTimeMs > 0
            ? Math.min(oldRec.bestTimeMs, summary.clearTimeMs)
            : summary.clearTimeMs,
      };
      const updated = recomputeTotals({
        ...prev,
        unlockedLevel: Math.max(prev.unlockedLevel, Math.min(50, summary.levelId + 1)),
        levelRecords: {
          ...prev.levelRecords,
          [k]: nextRec,
        },
      });
      progressRef.current = updated;
      saveLocalProgress(updated);
      if (userRef.current) {
        void syncProgressAndLeaderboard(userRef.current, updated).catch(() => {});
      }
      return updated;
    });
  }, []);

  const handleGameOver = useCallback((finalScore: number, levelId: number) => {
    setGameOverInfo({ score: finalScore, levelId });
    setScreen('GAME_OVER');
    engineRef.current?.setPaused(true);
    audio.playGameOver();
  }, []);

  // Boot Three.js 3D game engine once inside isolated mount container
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;
    const engine = new Bima3DEngine(
      host,
      {
        onHudUpdate: (nextHud) => setHud(nextHud),
        onLevelClear: handleLevelClear,
        onGameOver: handleGameOver,
        onContextLost: () => setContextLost(true),
        onContextRestored: () => setContextLost(false),
      },
      (lvlId) => progressRef.current.levelRecords[String(lvlId)]?.score ?? 0,
    );
    engineRef.current = engine;
    engine.setOrientation(effectiveOrientation);
    engine.start();

    return () => {
      engine.stop();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleLevelClear, handleGameOver]);

  // Smoothly resize canvas whenever viewport or orientation changes
  useEffect(() => {
    const host = canvasHostRef.current;
    const engine = engineRef.current;
    if (!host || !engine) return;

    engine.setOrientation(effectiveOrientation);
    const applySize = () => {
      const rect = host.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        engine.resize(rect.width, rect.height);
      }
    };
    applySize();
    const ro = new ResizeObserver(applySize);
    ro.observe(host);
    return () => ro.disconnect();
  }, [effectiveOrientation, screen]);

  // Pause simulation automatically when modal overlays are open
  useEffect(() => {
    const shouldPause =
      showLevelSelect ||
      showLeaderboard ||
      screen === 'PAUSED' ||
      screen === 'LEVEL_CLEAR' ||
      screen === 'GAME_OVER';
    engineRef.current?.setPaused(shouldPause);
  }, [showLevelSelect, showLeaderboard, screen]);

  // Keyboard support for desktop play
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', ' '].includes(e.key)) {
        e.preventDefault();
      }
      const engine = engineRef.current;
      if (!engine) return;

      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (showLevelSelect) {
          setShowLevelSelect(false);
          return;
        }
        if (showLeaderboard) {
          setShowLeaderboard(false);
          return;
        }
        if (screenRef.current === 'PLAYING') setScreen('PAUSED');
        else if (screenRef.current === 'PAUSED') setScreen('PLAYING');
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        if (screenRef.current === 'PLAYING' || screenRef.current === 'PAUSED') {
          engine.loadLevel(hud.levelId, true, false);
          engine.setPaused(false);
          setScreen('PLAYING');
        }
        return;
      }

      if (screenRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') engine.setInput({ left: true });
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') engine.setInput({ right: true });
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
        engine.setInput({ jump: true });
      }
      if (e.key === 'Shift' || e.key === 'x' || e.key === 'X' || e.key === 'f' || e.key === 'F') {
        engine.setInput({ fire: true });
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') engine.setInput({ left: false });
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') engine.setInput({ right: false });
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
        engine.setInput({ jump: false });
      }
      if (e.key === 'Shift' || e.key === 'x' || e.key === 'X' || e.key === 'f' || e.key === 'F') {
        engine.setInput({ fire: false });
      }
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [hud.levelId, showLeaderboard, showLevelSelect]);

  const handleTouchInput = useCallback((next: Partial<InputState>) => {
    engineRef.current?.setInput(next);
  }, []);

  const requestFullscreenAndLandscape = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
    };
    const rootEl = (document.documentElement ?? containerRef.current) as (HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    }) | null;

    if (rootEl && !doc.fullscreenElement && !doc.webkitFullscreenElement) {
      try {
        if (typeof rootEl.requestFullscreen === 'function') {
          await rootEl.requestFullscreen({ navigationUI: 'hide' });
        } else if (typeof rootEl.webkitRequestFullscreen === 'function') {
          await rootEl.webkitRequestFullscreen();
        }
      } catch {
        // Browsers may block fullscreen outside a user gesture or inside restricted iframes
      }
    }

    try {
      const orientationApi = window.screen.orientation as unknown as {
        lock?: (mode: string) => Promise<void>;
      };
      if (orientationApi && typeof orientationApi.lock === 'function') {
        await orientationApi.lock('landscape');
      }
    } catch {
      // Safe fallback when browser/platform disallows orientation lock
    }
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    audio.playClick();
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      try {
        if (typeof doc.exitFullscreen === 'function') {
          await doc.exitFullscreen();
        } else if (typeof doc.webkitExitFullscreen === 'function') {
          await doc.webkitExitFullscreen();
        }
      } catch {
        // ignore exit error
      }
    } else {
      setOrientationLock('landscape');
      await requestFullscreenAndLandscape();
    }
  }, [requestFullscreenAndLandscape]);

  // Keep fullscreen indicator synced & attempt auto-landscape fullscreen on launch
  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    syncFs();
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    void requestFullscreenAndLandscape();
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
    };
  }, [requestFullscreenAndLandscape]);

  const startLevel = useCallback(
    (levelId: number, resetLives = true) => {
      const maxAllowed = Math.max(1, Math.min(50, progressRef.current.unlockedLevel || 1));
      const safeLevelId = Math.max(1, Math.min(50, levelId));
      if (safeLevelId > maxAllowed) {
        return;
      }
      audio.playClick();
      audio.unlock();
      setOrientationLock('landscape');
      void requestFullscreenAndLandscape();
      setShowLevelSelect(false);
      setShowLeaderboard(false);
      setClearSummary(null);
      setGameOverInfo(null);
      setScreen('PLAYING');
      engineRef.current?.loadLevel(safeLevelId, resetLives, false);
      engineRef.current?.setPaused(false);
    },
    [requestFullscreenAndLandscape],
  );

  const handleToggleRotate = useCallback(async () => {
    audio.playClick();
    const next: OrientationMode = effectiveOrientation === 'landscape' ? 'portrait' : 'landscape';
    setOrientationLock((prev) => (prev === 'auto' ? next : prev === next ? 'auto' : next));
    try {
      const orientationApi = window.screen.orientation as unknown as {
        lock?: (mode: string) => Promise<void>;
      };
      if (orientationApi && typeof orientationApi.lock === 'function') {
        await orientationApi.lock(next);
      }
    } catch {
      // Safe fallback: CSS layout smoothly adapts even if browser disallows orientation lock
    }
  }, [effectiveOrientation]);

  const handleToggleMute = () => {
    setMuted(audio.toggleMute());
  };

  const handleUpdateNickname = (name: string) => {
    const clean = sanitizeDisplayName(name);
    setProgress((prev) => {
      const next = { ...prev, displayName: clean };
      saveLocalProgress(next);
      return next;
    });
  };

  const activeSeason = SEASON_MAP[hud.seasonId] ?? SEASON_MAP.semi;
  const isPortrait = effectiveOrientation === 'portrait';

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[100dvh] overflow-hidden bg-slate-950 flex flex-col select-none"
    >
      {/* Minimal Top HUD (strictly compact so mobile landscape height < 15%) */}
      {screen !== 'TITLE' && (
        <header className="relative z-30 w-full safe-top safe-x bg-slate-950/92 border-b-2 border-slate-800 px-3 py-1 flex items-center justify-between gap-2 shrink-0">
          {/* Left: Score, Coins, Lives */}
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0 font-mono-num">
            <div className="flex flex-col leading-none">
              <span className="text-[9px] text-slate-400">SKOR</span>
              <span className="text-xs sm:text-sm font-bold text-white">
                {hud.score.toLocaleString('id-ID')}
              </span>
            </div>

            <div className="flex items-center gap-1 text-amber-400">
              <Coins className="w-3.5 h-3.5 shrink-0" />
              <span className="text-xs sm:text-sm font-bold">{hud.coins}</span>
            </div>

            <div className="flex items-center gap-0.5 text-rose-400">
              <Heart className="w-3.5 h-3.5 fill-rose-500 shrink-0" />
              <span className="text-xs sm:text-sm font-bold">{hud.lives}</span>
            </div>
          </div>

          {/* Center: Level Code & Stars */}
          <div className="flex flex-col items-center leading-none min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className="font-pixel text-[9px] sm:text-[10px]"
                style={{ color: activeSeason.accentHex }}
              >
                {hud.levelCode}
              </span>
              <span className="hidden sm:inline text-[11px] text-slate-300 truncate max-w-[160px]">
                {hud.modelJalur}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <div className="flex items-center gap-0.5">
                {hud.starsCollected.map((got, idx) => (
                  <Star
                    key={idx}
                    className={`w-3 h-3 ${
                      got ? 'text-amber-400 fill-amber-400' : 'text-slate-600'
                    }`}
                  />
                ))}
              </div>
              <span
                className={`font-mono-num text-[11px] font-bold ${
                  hud.timeLeft <= 30 ? 'text-red-400' : 'text-slate-200'
                }`}
              >
                {hud.timeLeft}d
              </span>
            </div>
          </div>

          {/* Right: Compact utility buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleToggleFullscreen()}
              title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh Lanskap'}
              aria-label={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh Lanskap'}
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center text-emerald-300 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleToggleRotate}
              title={`Mode: ${isPortrait ? 'Potret' : 'Lanskap'} (Ketuk untuk putar)`}
              aria-label="Putar Mode Layar"
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center text-sky-300 cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Nyalakan Suara' : 'Matikan Suara'}
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 flex items-center justify-center text-slate-200 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setScreen((s) => (s === 'PAUSED' ? 'PLAYING' : 'PAUSED'))}
              aria-label="Jeda Permainan"
              className="w-8 h-8 rounded-lg bg-amber-400 hover:bg-amber-300 border border-amber-200 flex items-center justify-center text-slate-950 cursor-pointer"
            >
              {screen === 'PAUSED' ? <Play className="w-4 h-4 fill-slate-950" /> : <Pause className="w-4 h-4 fill-slate-950" />}
            </button>
          </div>
        </header>
      )}

      {/* Slim track progress bar along bottom edge of HUD */}
      {screen === 'PLAYING' && (
        <div className="w-full h-1 bg-slate-900 shrink-0 relative z-20">
          <div
            className="h-full transition-[width] duration-150"
            style={{
              width: `${Math.round(hud.progressRatio * 100)}%`,
              backgroundColor: activeSeason.accentHex,
            }}
          />
        </div>
      )}

      {/* Game Playfield + Auto-Rotation Deck */}
      <div
        className={`relative flex-1 min-h-0 flex ${
          isPortrait && screen === 'PLAYING' ? 'flex-col' : 'flex-col'
        }`}
      >
        {/* Isolated WebGL 3D Viewport Host */}
        <div
          className={`relative w-full overflow-hidden bg-sky-900 ${
            isPortrait && screen === 'PLAYING' ? 'h-[66%]' : 'flex-1 h-full'
          }`}
        >
          <div ref={canvasHostRef} className="w-full h-full" />

          {contextLost && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/90 p-4 text-center">
              <div className="retro-panel p-4 rounded-xl max-w-xs space-y-2">
                <p className="font-pixel text-xs text-amber-400">Memulihkan Grafis 3D</p>
                <p className="text-xs text-slate-300">Koneksi WebGL terputus sementara, mohon tunggu sebentar.</p>
              </div>
            </div>
          )}

          {/* Boss HP banner when fighting a season boss */}
          {screen === 'PLAYING' && hud.bossMaxHp > 0 && (
            <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 bg-slate-950/80 border border-red-500/70 rounded-lg px-3 py-1 flex items-center gap-2">
              <Crown className="w-3.5 h-3.5 text-amber-400" />
              <span className="font-pixel text-[8px] text-red-300">BOSS</span>
              <div className="w-24 h-2 bg-slate-800 rounded overflow-hidden">
                <div
                  className="h-full bg-red-500 transition-all duration-150"
                  style={{ width: `${Math.round((hud.bossHp / hud.bossMaxHp) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* Landscape Touch Controls float cleanly in bottom corners */}
          {screen === 'PLAYING' && !isPortrait && (
            <TouchControls
              orientation="landscape"
              powerState={hud.powerState}
              onInput={handleTouchInput}
            />
          )}
        </div>

        {/* Portrait Dedicated Ergonomic Controller Deck */}
        {screen === 'PLAYING' && isPortrait && (
          <div className="w-full h-[34%] min-h-[156px] max-h-[240px] shrink-0">
            <TouchControls
              orientation="portrait"
              powerState={hud.powerState}
              onInput={handleTouchInput}
            />
          </div>
        )}
      </div>

      {/* TITLE OVERLAY (floating cleanly over live animated seasonal world) */}
      {screen === 'TITLE' && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center p-3 sm:p-4 overflow-y-auto safe-x safe-top safe-bottom bg-gradient-to-b from-slate-950/35 via-slate-950/20 to-slate-950/65">
          {/* Quick Top Controls on Title */}
          <div className="fixed top-2 right-2 sm:top-3 sm:right-3 safe-top safe-x flex items-center gap-2 z-50">
            <button
              type="button"
              onClick={() => void handleToggleFullscreen()}
              className="retro-btn bg-slate-900/90 hover:bg-slate-800 text-emerald-300 text-[11px] font-semibold px-2.5 py-1.5 sm:py-2 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span>{isFullscreen ? 'Normal' : 'Full Screen'}</span>
            </button>
            <button
              type="button"
              onClick={handleToggleRotate}
              className="retro-btn bg-slate-900/90 hover:bg-slate-800 text-sky-300 text-[11px] font-semibold px-2.5 py-1.5 sm:py-2 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>{isPortrait ? 'Potret' : 'Lanskap'}</span>
            </button>
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Nyalakan Suara' : 'Matikan Suara'}
              className="retro-btn bg-slate-900/90 hover:bg-slate-800 text-slate-100 p-1.5 sm:p-2 rounded-lg cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex flex-col items-center text-center max-w-lg w-full py-2">
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
              <img
                src="/icons/icon-192.png"
                alt="Ikon Pendekar Caping 3D"
                referrerPolicy="no-referrer"
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-amber-300 shadow-[0_6px_0_#78350f,0_10px_22px_rgba(0,0,0,0.55)] shrink-0 animate-float-slow"
              />
              <h1
                className="font-pixel text-xl sm:text-3xl text-amber-400 leading-snug text-center sm:text-left"
                style={{
                  textShadow: '0 5px 0 #78350f, 0 8px 18px rgba(0,0,0,0.65)',
                }}
              >
                PENDEKAR
                <br />
                CAPING 3D
              </h1>
            </div>
            <p className="mt-2 sm:mt-3 text-xs sm:text-base font-semibold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
              Petualangan 3D · 50 Model Jalur · 5 Musim
            </p>

            {/* Primary CTA */}
            <div className="mt-4 sm:mt-7 flex flex-col gap-2.5 w-full max-w-xs">
              <button
                type="button"
                onClick={() => startLevel(progress.unlockedLevel || 1, true)}
                className="retro-btn w-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-pixel text-xs sm:text-sm py-3 sm:py-4 px-5 rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-slate-950" />
                {(progress.unlockedLevel || 1) > 1
                  ? `LANJUT LV ${progress.unlockedLevel}`
                  : 'MULAI MAIN'}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setShowLevelSelect(true);
                  }}
                  className="retro-btn bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs py-2.5 sm:py-3 px-3 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Map className="w-4 h-4" />
                  50 Jalur ({progress.unlockedLevel || 1}/50)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setShowLeaderboard(true);
                  }}
                  className="retro-btn bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-xs py-2.5 sm:py-3 px-3 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trophy className="w-4 h-4" />
                  Peringkat
                </button>
              </div>
            </div>

            <p className="mt-3 sm:mt-5 text-[10px] sm:text-xs text-slate-100/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
              Mendukung layar lanskap & potret · Selesaikan jalur satu per satu untuk membuka semua 50 level
            </p>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {screen === 'PAUSED' && !showLevelSelect && !showLeaderboard && (
        <div className="fixed inset-0 z-40 bg-slate-950/80 flex items-center justify-center p-3 safe-x safe-top safe-bottom">
          <div className="retro-panel w-full max-w-xs max-h-[94dvh] overflow-y-auto retro-scroll p-4 rounded-xl text-center space-y-3">
            <h2 className="font-pixel text-xs sm:text-sm text-amber-400">Permainan Dijeda</h2>
            <p className="text-xs text-slate-300">
              {hud.seasonName} · {hud.levelCode} {hud.modelJalur}
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setScreen('PLAYING')}
                className="retro-btn w-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs py-2.5 rounded-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-slate-950" />
                Lanjutkan
              </button>
              <button
                type="button"
                onClick={() => startLevel(hud.levelId, true)}
                className="retro-btn w-full bg-slate-700 hover:bg-slate-600 text-white font-semibold text-xs py-2.5 rounded-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Ulangi Level
              </button>
              <button
                type="button"
                onClick={() => setShowLevelSelect(true)}
                className="retro-btn w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs py-2.5 rounded-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <Map className="w-4 h-4" />
                Pilih 50 Jalur
              </button>
              <button
                type="button"
                onClick={() => setShowLeaderboard(true)}
                className="retro-btn w-full bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-xs py-2.5 rounded-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trophy className="w-4 h-4" />
                Papan Peringkat
              </button>
              <button
                type="button"
                onClick={() => {
                  setScreen('TITLE');
                  engineRef.current?.loadLevel(hud.levelId, false, true);
                  engineRef.current?.setPaused(false);
                }}
                className="text-xs text-slate-400 hover:text-white pt-1 cursor-pointer"
              >
                Kembali ke Beranda
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LEVEL CLEAR MODAL */}
      {screen === 'LEVEL_CLEAR' && clearSummary && (
        <div className="fixed inset-0 z-40 bg-slate-950/85 flex items-center justify-center p-3 safe-x safe-top safe-bottom">
          <div className="retro-panel w-full max-w-sm max-h-[94dvh] overflow-y-auto retro-scroll p-4 rounded-xl text-center space-y-2.5">
            <h2 className="font-pixel text-xs sm:text-sm text-emerald-400">
              {clearSummary.isFinalLevel ? 'TAMAT! SEMUA 50 JALUR TERBUKA!' : 'JALUR SELESAI!'}
            </h2>
            <p className="text-xs text-slate-200">
              {clearSummary.levelCode} · {clearSummary.modelJalur}
            </p>

            {/* Stars earned */}
            <div className="flex items-center justify-center gap-2 py-1">
              {[1, 2, 3].map((n) => (
                <Star
                  key={n}
                  className={`w-8 h-8 ${
                    n <= clearSummary.starsEarned
                      ? 'text-amber-400 fill-amber-400 drop-shadow-[0_2px_6px_rgba(250,204,21,0.5)]'
                      : 'text-slate-700'
                  }`}
                />
              ))}
            </div>

            <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-3 space-y-1.5 text-xs font-mono-num">
              <div className="flex justify-between">
                <span className="text-slate-400">Skor Aksi</span>
                <span className="text-white">{clearSummary.score.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Bonus Waktu</span>
                <span className="text-emerald-300">+{clearSummary.timeBonus.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Koin Diperoleh</span>
                <span className="text-amber-300">{clearSummary.coins}</span>
              </div>
              <div className="border-t border-slate-800 pt-1.5 flex justify-between font-bold text-sm">
                <span className="text-amber-400">Total Skor</span>
                <span className="text-amber-300">
                  {clearSummary.totalLevelScore.toLocaleString('id-ID')}
                </span>
              </div>
            </div>

            {!clearSummary.isFinalLevel && (
              <p className="text-[11px] font-semibold text-emerald-300">
                Jalur Level {clearSummary.levelId + 1} kini terbuka!
              </p>
            )}
            {clearSummary.isNewBestScore && (
              <p className="text-[11px] font-semibold text-amber-300">
                Rekor pribadi baru tercapai!
              </p>
            )}

            <div className="flex flex-col gap-2">
              {!clearSummary.isFinalLevel && (
                <button
                  type="button"
                  onClick={() => startLevel(clearSummary.levelId + 1, false)}
                  className="retro-btn w-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs py-3 rounded-lg cursor-pointer"
                >
                  Lanjut ke Level {clearSummary.levelId + 1}
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => startLevel(clearSummary.levelId, true)}
                  className="retro-btn bg-slate-700 hover:bg-slate-600 text-white font-semibold text-xs py-2.5 rounded-lg cursor-pointer"
                >
                  Main Ulang
                </button>
                <button
                  type="button"
                  onClick={() => setShowLeaderboard(true)}
                  className="retro-btn bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-xs py-2.5 rounded-lg cursor-pointer"
                >
                  Peringkat
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {screen === 'GAME_OVER' && gameOverInfo && (
        <div className="fixed inset-0 z-40 bg-slate-950/85 flex items-center justify-center p-3 safe-x safe-top safe-bottom">
          <div className="retro-panel w-full max-w-xs max-h-[94dvh] overflow-y-auto retro-scroll p-4 rounded-xl text-center space-y-3">
            <h2 className="font-pixel text-xs sm:text-sm text-rose-400">Permainan Berakhir</h2>
            <p className="text-xs text-slate-300 font-mono-num">
              Skor Akhir: <strong className="text-amber-300">{gameOverInfo.score.toLocaleString('id-ID')}</strong>
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => startLevel(gameOverInfo.levelId, true)}
                className="retro-btn w-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs py-3 rounded-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Coba Lagi
              </button>
              <button
                type="button"
                onClick={() => setShowLevelSelect(true)}
                className="retro-btn w-full bg-slate-700 hover:bg-slate-600 text-white font-semibold text-xs py-2.5 rounded-lg cursor-pointer"
              >
                Pilih Jalur Lain
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {showLevelSelect && (
        <LevelSelectModal
          currentLevelId={hud.levelId}
          progress={progress}
          onSelectLevel={(lvlId) => startLevel(lvlId, true)}
          onClose={() => setShowLevelSelect(false)}
        />
      )}

      {showLeaderboard && (
        <LeaderboardModal
          user={user}
          progress={progress}
          onUpdateNickname={handleUpdateNickname}
          onClose={() => setShowLeaderboard(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GameShell />
    </ErrorBoundary>
  );
}
