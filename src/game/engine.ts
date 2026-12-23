import { audio } from './audio';
import { buildLevel, LEVEL_ROWS, TILE_SIZE } from './levels';
import { getSeasonByLevel, type SeasonPalette } from './seasons';
import {
  drawBackground,
  drawCheckpointFlag,
  drawCoin,
  drawEnemy,
  drawFlagpoleAndCastle,
  drawPlayer,
  drawPowerUp,
  drawTile,
} from './sprites';
import type {
  CoinDef,
  CrumbleBlockDef,
  EnemyKind,
  HudSnapshot,
  InputState,
  LevelClearSummary,
  LevelDef,
  MovingPlatformDef,
  OrientationMode,
  PowerState,
  TileKind,
} from './types';

interface ActiveEnemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  homeX: number;
  homeY: number;
  rangePx: number;
  state: 'walk' | 'shell' | 'slide' | 'squished';
  timer: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  hopCooldown: number;
  phase: number;
}

interface PowerUpItem {
  id: number;
  kind: 'mushroom' | 'flower' | 'star';
  x: number;
  y: number;
  vx: number;
  vy: number;
  alive: boolean;
  emergeTimer: number;
}

interface Fireball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alive: boolean;
  life: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface WeatherFlake {
  x: number;
  y: number;
  speedX: number;
  speedY: number;
  size: number;
  alt: boolean;
  phase: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onLevelClear: (summary: LevelClearSummary) => void;
  onGameOver: (finalScore: number, levelId: number) => void;
}

const FIXED_DT = 1 / 120;
const GRAVITY = 1040;
const MAX_FALL = 460;
const PLAYER_RUN_SPEED = 148;
const PLAYER_JUMP_VEL = -345;
const SPRING_VEL = -455;
const WORLD_HEIGHT = LEVEL_ROWS * TILE_SIZE; // 240px

export class BimaEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private worldTime = 0;
  private hudEmitTimer = 0;
  private hitstopTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;

  private viewW = 426;
  private viewH = 240;
  private cssW = 800;
  private cssH = 450;
  private orientation: OrientationMode = 'landscape';

  private level!: LevelDef;
  private season!: SeasonPalette;
  private tiles!: Uint8Array;
  private multiCoinCounts = new Map<number, number>();
  private blockBumps = new Map<number, number>();
  private coins: CoinDef[] = [];
  private enemies: ActiveEnemy[] = [];
  private platforms: MovingPlatformDef[] = [];
  private crumbles: CrumbleBlockDef[] = [];
  private powerUps: PowerUpItem[] = [];
  private fireballs: Fireball[] = [];
  private particles: Particle[] = [];
  private popups: FloatingText[] = [];
  private weather: WeatherFlake[] = [];

  private player = {
    x: 32,
    y: 160,
    w: 12,
    h: 16,
    vx: 0,
    vy: 0,
    facing: 1 as 1 | -1,
    onGround: false,
    onIce: false,
    coyoteTimer: 0,
    jumpBuffer: 0,
    power: 'small' as PowerState,
    invulnTimer: 0,
    starTimer: 0,
    fireCooldown: 0,
    squashX: 1,
    squashY: 1,
    dead: false,
    deadTimer: 0,
    winning: false,
    winTimer: 0,
    flagProgress: 0,
  };

  private camX = 0;
  private score = 0;
  private sessionCoins = 0;
  private lives = 3;
  private timeLeft = 180;
  private elapsedMs = 0;
  private comboCount = 0;
  private checkpointReached = false;
  private starsCollected: [boolean, boolean, boolean] = [false, false, false];
  private paused = false;
  private demoMode = false; // Animated background run for Title screen
  private nextEntityId = 1;

  private input: InputState = {
    left: false,
    right: false,
    jump: false,
    jumpJustPressed: false,
    fire: false,
    fireJustPressed: false,
  };

  private bestScoreLookup: (levelId: number) => number;

  constructor(
    canvas: HTMLCanvasElement,
    callbacks: EngineCallbacks,
    bestScoreLookup: (levelId: number) => number = () => 0,
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.callbacks = callbacks;
    this.bestScoreLookup = bestScoreLookup;

    this.initWeather();
    this.loadLevel(1, true, true);
  }

  private initWeather(): void {
    this.weather = [];
    for (let i = 0; i < 42; i += 1) {
      this.weather.push({
        x: Math.random() * 520,
        y: Math.random() * 280,
        speedX: -12 - Math.random() * 24,
        speedY: 18 + Math.random() * 34,
        size: Math.random() > 0.55 ? 3 : 2,
        alt: i % 2 === 0,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public setOrientation(mode: OrientationMode): void {
    this.orientation = mode;
    this.resize(this.cssW, this.cssH);
  }

  public resize(width: number, height: number): void {
    this.cssW = Math.max(160, Math.floor(width));
    this.cssH = Math.max(160, Math.floor(height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.floor(this.cssW * dpr);
    this.canvas.height = Math.floor(this.cssH * dpr);
    this.canvas.style.width = `${this.cssW}px`;
    this.canvas.style.height = `${this.cssH}px`;

    const aspect = this.cssW / this.cssH;
    // Smart auto-rotation framing:
    // Landscape shows wide sightline ahead; Portrait adapts smoothly with extra sky headroom
    if (this.orientation === 'landscape' || aspect >= 1.15) {
      this.viewH = WORLD_HEIGHT;
      this.viewW = Math.max(256, Math.min(480, Math.round(WORLD_HEIGHT * aspect)));
    } else {
      const targetW = 216; // Show ~13.5 tiles across on portrait phone
      this.viewW = targetW;
      this.viewH = Math.max(WORLD_HEIGHT, Math.min(340, Math.round(targetW / aspect)));
    }

    this.ctx.imageSmoothingEnabled = false;
  }

  public setInput(next: Partial<InputState>): void {
    if (next.jump === true && !this.input.jump) {
      this.input.jumpJustPressed = true;
      this.player.jumpBuffer = 0.12;
    }
    if (next.fire === true && !this.input.fire) {
      this.input.fireJustPressed = true;
    }
    Object.assign(this.input, next);
  }

  public clearInputs(): void {
    this.input = {
      left: false,
      right: false,
      jump: false,
      jumpJustPressed: false,
      fire: false,
      fireJustPressed: false,
    };
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.clearInputs();
    } else {
      this.lastTimestamp = performance.now();
    }
  }

  public loadLevel(levelId: number, resetScoreAndLives = false, isDemo = false): void {
    this.demoMode = isDemo;
    this.level = buildLevel(levelId);
    this.season = getSeasonByLevel(this.level.id);
    this.tiles = new Uint8Array(this.level.tiles);
    this.multiCoinCounts.clear();
    this.blockBumps.clear();
    this.powerUps = [];
    this.fireballs = [];
    this.particles = [];
    this.popups = [];
    this.comboCount = 0;

    if (resetScoreAndLives) {
      this.score = 0;
      this.sessionCoins = 0;
      this.lives = 3;
      this.player.power = 'small';
    }

    this.checkpointReached = false;
    this.starsCollected = [false, false, false];
    this.timeLeft = this.level.timeLimit;
    this.elapsedMs = 0;
    this.sessionCoins = 0;

    this.coins = this.level.coins.map((c, idx) => ({
      id: idx + 1,
      x: c.col * TILE_SIZE,
      y: c.row * TILE_SIZE,
      collected: false,
      isStarCoin: c.isStarCoin,
      starIndex: c.starIndex,
    }));

    this.enemies = this.level.enemies.map((e, idx) => {
      const isBoss = e.kind === 'boss';
      const w = isBoss ? 30 : 16;
      const h = isBoss ? 32 : 16;
      const x = e.col * TILE_SIZE;
      const y = e.row * TILE_SIZE + (TILE_SIZE - h);
      const speed = e.speed ?? (e.kind === 'turtle' ? 38 : e.kind === 'flyer' ? 36 : e.kind === 'spiker' ? 42 : 34);
      return {
        id: idx + 1,
        kind: e.kind,
        x,
        y,
        w,
        h,
        vx: -speed,
        vy: 0,
        homeX: x,
        homeY: y,
        rangePx: (e.range ?? 4) * TILE_SIZE,
        state: 'walk',
        timer: 0,
        hp: isBoss ? 3 + Math.floor((this.level.seasonIndex + 1) / 2) : 1,
        maxHp: isBoss ? 3 + Math.floor((this.level.seasonIndex + 1) / 2) : 1,
        alive: true,
        hopCooldown: 1.4 + (idx % 3) * 0.45,
        phase: idx * 1.1,
      };
    });

    this.platforms = this.level.movingPlatforms.map((mp, idx) => {
      const px = mp.col * TILE_SIZE;
      const py = mp.row * TILE_SIZE;
      const dist = mp.distanceTiles * TILE_SIZE;
      return {
        id: idx + 1,
        x: px,
        y: py,
        w: mp.widthTiles * TILE_SIZE,
        h: 8,
        vx: mp.axis === 'x' ? mp.speed : 0,
        vy: mp.axis === 'y' ? mp.speed : 0,
        minX: mp.axis === 'x' ? px - dist * 0.35 : px,
        maxX: mp.axis === 'x' ? px + dist : px,
        minY: mp.axis === 'y' ? py - dist : py,
        maxY: mp.axis === 'y' ? py + dist * 0.5 : py,
      };
    });

    this.crumbles = this.level.crumbleBlocks.map((cb, idx) => ({
      id: idx + 1,
      col: cb.col,
      row: cb.row,
      state: 'idle',
      timer: 0,
    }));

    this.resetPlayerAtSpawn(false);
    this.emitHud();

    if (!isDemo) {
      audio.startMusic(this.season.id);
    } else {
      audio.stopMusic();
    }
  }

  private resetPlayerAtSpawn(useCheckpoint: boolean): void {
    const col = useCheckpoint && this.checkpointReached ? this.level.checkpointCol : this.level.spawnCol;
    const row = useCheckpoint && this.checkpointReached ? this.level.checkpointRow - 1 : this.level.spawnRow;
    const h = this.player.power === 'small' ? 16 : 26;
    this.player.x = col * TILE_SIZE;
    this.player.y = row * TILE_SIZE + (TILE_SIZE - h);
    this.player.w = this.player.power === 'small' ? 12 : 14;
    this.player.h = h;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.facing = 1;
    this.player.onGround = false;
    this.player.onIce = false;
    this.player.coyoteTimer = 0;
    this.player.jumpBuffer = 0;
    this.player.dead = false;
    this.player.deadTimer = 0;
    this.player.winning = false;
    this.player.winTimer = 0;
    this.player.flagProgress = 0;
    this.player.invulnTimer = useCheckpoint ? 1.5 : 0.4;
    this.player.starTimer = 0;
    this.player.squashX = 1;
    this.player.squashY = 1;
    this.camX = Math.max(0, this.player.x - this.viewW * 0.25);
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const loop = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const clampedDt = Math.min(0.05, Math.max(0, rawDt));

      if (!this.paused) {
        this.accumulator += clampedDt;
        while (this.accumulator >= FIXED_DT) {
          this.step(FIXED_DT);
          this.accumulator -= FIXED_DT;
        }
      }

      this.render();
      this.rafId = window.requestAnimationFrame(loop);
    };
    this.rafId = window.requestAnimationFrame(loop);
  }

  public stop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    audio.stopMusic();
  }

  public getCurrentHud(): HudSnapshot {
    const boss = this.enemies.find((e) => e.kind === 'boss' && e.alive);
    const maxTrackX = Math.max(1, this.level.flagCol * TILE_SIZE);
    return {
      score: this.score,
      coins: this.sessionCoins,
      lives: this.lives,
      timeLeft: Math.ceil(this.timeLeft),
      levelId: this.level.id,
      levelCode: this.level.code,
      modelJalur: this.level.modelJalur,
      seasonId: this.season.id,
      seasonName: this.season.name,
      powerState: this.player.power,
      starTimer: this.player.starTimer,
      starsCollected: [...this.starsCollected] as [boolean, boolean, boolean],
      checkpointReached: this.checkpointReached,
      bossHp: boss ? boss.hp : 0,
      bossMaxHp: boss ? boss.maxHp : 0,
      progressRatio: Math.max(0, Math.min(1, this.player.x / maxTrackX)),
      elapsedMs: Math.round(this.elapsedMs),
    };
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate(this.getCurrentHud());
  }

  private getTileAt(col: number, row: number): TileKind {
    if (col < 0 || col >= this.level.cols) return 7; // Solid world side walls
    if (row < 0) return 0;
    if (row >= LEVEL_ROWS) return 0;
    return this.tiles[row * this.level.cols + col] as TileKind;
  }

  private setTileAt(col: number, row: number, kind: TileKind): void {
    if (col < 0 || col >= this.level.cols || row < 0 || row >= LEVEL_ROWS) return;
    this.tiles[row * this.level.cols + col] = kind;
  }

  private isSolid(kind: TileKind): boolean {
    return (
      kind === 1 ||
      kind === 2 ||
      kind === 3 ||
      kind === 4 ||
      kind === 5 ||
      kind === 6 ||
      kind === 7 ||
      kind === 8 ||
      kind === 9 ||
      kind === 10 ||
      kind === 11 ||
      kind === 12 ||
      kind === 15 ||
      kind === 16 ||
      kind === 17
    );
  }

  private spawnParticles(x: number, y: number, color: string, count: number, speed = 90, gravity = 320): void {
    for (let i = 0; i < count; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        size: Math.random() > 0.5 ? 3 : 2,
        color,
        life: 0.4 + Math.random() * 0.3,
        maxLife: 0.7,
        gravity,
      });
    }
  }

  private addPopup(x: number, y: number, text: string, color = '#fef08a'): void {
    this.popups.push({ x, y, text, color, life: 0.85 });
  }

  private addShake(intensity: number, duration = 0.14): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private step(dt: number): void {
    this.worldTime += dt;

    // Gentle animated weather particles
    for (const f of this.weather) {
      f.x += (f.speedX + Math.sin(this.worldTime * 1.8 + f.phase) * 14) * dt;
      f.y += (this.season.weatherType === 'embers' ? -f.speedY * 0.65 : f.speedY) * dt;
      if (f.y > this.viewH + 10) {
        f.y = -8;
        f.x = Math.random() * (this.viewW + 60);
      } else if (f.y < -12) {
        f.y = this.viewH + 8;
        f.x = Math.random() * (this.viewW + 60);
      }
      if (f.x < -12) f.x = this.viewW + 12;
      if (f.x > this.viewW + 16) f.x = -8;
    }

    // Decay screen shake & block bump animations
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    for (const [k, v] of this.blockBumps) {
      const next = v - dt * 28;
      if (next <= 0) this.blockBumps.delete(k);
      else this.blockBumps.set(k, next);
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    // Title screen scenic auto-pan
    if (this.demoMode) {
      const maxCam = Math.max(0, this.level.cols * TILE_SIZE - this.viewW);
      this.camX = (this.camX + 24 * dt) % Math.max(1, maxCam * 0.7);
      return;
    }

    // Update particles & floating popups
    this.particles = this.particles.filter((p) => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      return p.life > 0;
    });

    this.popups = this.popups.filter((p) => {
      p.life -= dt;
      p.y -= 28 * dt;
      return p.life > 0;
    });

    // Update timers
    if (this.player.invulnTimer > 0) this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    if (this.player.starTimer > 0) this.player.starTimer = Math.max(0, this.player.starTimer - dt);
    if (this.player.fireCooldown > 0) this.player.fireCooldown = Math.max(0, this.player.fireCooldown - dt);

    // Squash/stretch settle
    this.player.squashX += (1 - this.player.squashX) * Math.min(1, dt * 16);
    this.player.squashY += (1 - this.player.squashY) * Math.min(1, dt * 16);

    // Handle win celebration sequence
    if (this.player.winning) {
      this.player.winTimer += dt;
      const groundY = this.level.flagGroundRow * TILE_SIZE;
      this.player.flagProgress = Math.min(1, this.player.flagProgress + dt * 1.1);
      if (this.player.y + this.player.h < groundY) {
        this.player.y = Math.min(groundY - this.player.h, this.player.y + 84 * dt);
      } else {
        this.player.x += 58 * dt;
      }
      if (this.player.winTimer >= 1.75) {
        this.player.winning = false;
        const timeBonus = Math.floor(Math.max(0, this.timeLeft) * 15);
        const totalLevelScore = this.score + timeBonus;
        const prevBest = this.bestScoreLookup(this.level.id);
        const starCount = this.starsCollected.filter(Boolean).length;
        // Minimum 1 star for clearing the level; 3 stars if all Bintang Emas collected
        const starsEarned = Math.max(1, starCount);
        this.callbacks.onLevelClear({
          levelId: this.level.id,
          levelCode: this.level.code,
          modelJalur: this.level.modelJalur,
          seasonId: this.season.id,
          score: this.score,
          coins: this.sessionCoins,
          timeBonus,
          totalLevelScore,
          clearTimeMs: Math.round(this.elapsedMs),
          starsEarned,
          isNewBestScore: totalLevelScore > prevBest,
          isFinalLevel: this.level.id >= 50,
        });
      }
      return;
    }

    // Handle death sequence
    if (this.player.dead) {
      this.player.deadTimer += dt;
      this.player.y += this.player.vy * dt;
      this.player.vy += GRAVITY * 0.72 * dt;
      if (this.player.deadTimer >= 1.45) {
        if (this.lives > 0) {
          this.resetPlayerAtSpawn(true);
          this.emitHud();
        } else {
          this.callbacks.onGameOver(this.score, this.level.id);
        }
      }
      return;
    }

    // Gameplay countdown timer
    this.elapsedMs += dt * 1000;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.killPlayer();
      return;
    }

    // Update moving platforms
    this.updateMovingPlatforms(dt);
    // Update crumbling blocks
    this.updateCrumbleBlocks(dt);
    // Update player physics & collisions
    this.updatePlayer(dt);
    // Update collectibles, power-ups, fireballs, enemies
    this.updateCoins();
    this.updatePowerUps(dt);
    this.updateFireballs(dt);
    this.updateEnemies(dt);
    this.checkCheckpointAndGoal();

    // Smooth forward-biased camera tracking
    const lookAhead = this.player.facing * (this.orientation === 'landscape' ? 38 : 24);
    const targetCamX = this.player.x + lookAhead - this.viewW * 0.36;
    const maxCamX = Math.max(0, this.level.cols * TILE_SIZE - this.viewW);
    this.camX += (Math.max(0, Math.min(maxCamX, targetCamX)) - this.camX) * Math.min(1, dt * 8.5);

    // Throttled HUD updates (~12Hz) so React stays silky fast
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.085) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    this.input.jumpJustPressed = false;
    this.input.fireJustPressed = false;
  }

  private updateMovingPlatforms(dt: number): void {
    for (const p of this.platforms) {
      const prevX = p.x;
      const prevY = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < p.minX) {
        p.x = p.minX;
        p.vx = Math.abs(p.vx);
      } else if (p.x > p.maxX) {
        p.x = p.maxX;
        p.vx = -Math.abs(p.vx);
      }
      if (p.y < p.minY) {
        p.y = p.minY;
        p.vy = Math.abs(p.vy);
      } else if (p.y > p.maxY) {
        p.y = p.maxY;
        p.vy = -Math.abs(p.vy);
      }

      // Carry player smoothly if standing on platform
      const onTop =
        this.player.onGround &&
        this.player.x + this.player.w > prevX + 1 &&
        this.player.x < prevX + p.w - 1 &&
        Math.abs(this.player.y + this.player.h - prevY) <= 3;
      if (onTop) {
        this.player.x += p.x - prevX;
        this.player.y += p.y - prevY;
      }
    }
  }

  private updateCrumbleBlocks(dt: number): void {
    for (const cb of this.crumbles) {
      if (cb.state === 'shaking') {
        cb.timer -= dt;
        if (cb.timer <= 0) {
          cb.state = 'fallen';
          cb.timer = 3.2;
          this.spawnParticles(cb.col * TILE_SIZE + 8, cb.row * TILE_SIZE + 8, this.season.stoneBase, 6, 65);
        }
      } else if (cb.state === 'fallen') {
        cb.timer -= dt;
        if (cb.timer <= 0) {
          cb.state = 'idle';
          cb.timer = 0;
        }
      }
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const frictionMult = p.onIce ? 0.34 : this.season.friction;
    const accel = (p.onGround ? 980 : 620) * (p.onIce ? 0.55 : 1);
    const decel = (p.onGround ? 880 : 220) * frictionMult;

    if (this.input.left && !this.input.right) {
      p.vx = Math.max(-PLAYER_RUN_SPEED, p.vx - accel * dt);
      p.facing = -1;
    } else if (this.input.right && !this.input.left) {
      p.vx = Math.min(PLAYER_RUN_SPEED, p.vx + accel * dt);
      p.facing = 1;
    } else {
      if (p.vx > 0) p.vx = Math.max(0, p.vx - decel * dt);
      else if (p.vx < 0) p.vx = Math.min(0, p.vx + decel * dt);
    }

    // Coyote time & jump buffer
    if (p.onGround) {
      p.coyoteTimer = 0.11;
      this.comboCount = 0;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }
    if (p.jumpBuffer > 0) p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);

    if (p.jumpBuffer > 0 && p.coyoteTimer > 0) {
      p.vy = PLAYER_JUMP_VEL;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBuffer = 0;
      p.squashX = 0.78;
      p.squashY = 1.24;
      audio.playJump(p.power !== 'small');
      this.spawnParticles(p.x + p.w / 2, p.y + p.h, '#f8fafc', 4, 42, 120);
    }

    // Variable jump height cut when releasing jump early
    if (!this.input.jump && p.vy < -140) {
      p.vy *= 0.94;
    }

    // Fireball action (when Fire Bima)
    if (this.input.fireJustPressed && p.power === 'fire' && p.fireCooldown <= 0 && this.fireballs.length < 3) {
      this.fireballs.push({
        x: p.x + (p.facing === 1 ? p.w : -4),
        y: p.y + 8,
        vx: p.facing * 245,
        vy: 30,
        alive: true,
        life: 2.2,
      });
      p.fireCooldown = 0.24;
      audio.playFireball();
    }

    // Horizontal motion & swept tile collision
    p.x += p.vx * dt;
    if (p.x < 0) {
      p.x = 0;
      p.vx = 0;
    }
    const maxWorldX = this.level.cols * TILE_SIZE - p.w;
    if (p.x > maxWorldX) {
      p.x = maxWorldX;
      p.vx = 0;
    }
    this.resolveHorizontalTiles();

    // Vertical motion & swept tile collision
    const wasOnGround = p.onGround;
    const prevBottom = p.y + p.h;
    p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
    p.y += p.vy * dt;
    p.onGround = false;
    p.onIce = false;

    this.resolveVerticalTiles(prevBottom, wasOnGround);
    this.resolvePlatformCollisions(prevBottom);

    // Hazard lava check
    const centerCol = Math.floor((p.x + p.w / 2) / TILE_SIZE);
    const feetRow = Math.floor((p.y + p.h - 2) / TILE_SIZE);
    const feetTile = this.getTileAt(centerCol, feetRow);
    if (feetTile === 13 || feetTile === 14) {
      this.killPlayer();
      return;
    }

    // Pit fall check
    if (p.y > WORLD_HEIGHT + 44) {
      this.killPlayer();
    }
  }

  private resolveHorizontalTiles(): void {
    const p = this.player;
    const topRow = Math.floor((p.y + 2) / TILE_SIZE);
    const bottomRow = Math.floor((p.y + p.h - 2) / TILE_SIZE);

    if (p.vx > 0) {
      const rightCol = Math.floor((p.x + p.w) / TILE_SIZE);
      for (let r = topRow; r <= bottomRow; r += 1) {
        if (this.isSolid(this.getTileAt(rightCol, r))) {
          p.x = rightCol * TILE_SIZE - p.w;
          p.vx = 0;
          break;
        }
      }
    } else if (p.vx < 0) {
      const leftCol = Math.floor(p.x / TILE_SIZE);
      for (let r = topRow; r <= bottomRow; r += 1) {
        if (this.isSolid(this.getTileAt(leftCol, r))) {
          p.x = (leftCol + 1) * TILE_SIZE;
          p.vx = 0;
          break;
        }
      }
    }
  }

  private resolveVerticalTiles(prevBottom: number, wasOnGround: boolean): void {
    const p = this.player;
    const leftCol = Math.floor((p.x + 1) / TILE_SIZE);
    const rightCol = Math.floor((p.x + p.w - 1) / TILE_SIZE);

    if (p.vy >= 0) {
      const bottomRow = Math.floor((p.y + p.h) / TILE_SIZE);
      for (let c = leftCol; c <= rightCol; c += 1) {
        const tile = this.getTileAt(c, bottomRow);
        if (tile === 15 && p.vy >= 0) {
          // Spring bounce pad!
          p.y = bottomRow * TILE_SIZE - p.h;
          p.vy = SPRING_VEL;
          p.onGround = false;
          p.squashX = 0.72;
          p.squashY = 1.32;
          audio.playSpring();
          this.spawnParticles(c * TILE_SIZE + 8, bottomRow * TILE_SIZE, '#fef08a', 6, 80, 180);
          return;
        }
        if (this.isSolid(tile)) {
          p.y = bottomRow * TILE_SIZE - p.h;
          if (!wasOnGround && p.vy > 180) {
            p.squashX = 1.22;
            p.squashY = 0.8;
            this.spawnParticles(p.x + p.w / 2, p.y + p.h, '#e2e8f0', 4, 36, 90);
          }
          p.vy = 0;
          p.onGround = true;
          if (tile === 12) p.onIce = true;
          return;
        }
        // One-way wooden/cloud ledge
        if (tile === 18 && prevBottom <= bottomRow * TILE_SIZE + 5) {
          p.y = bottomRow * TILE_SIZE - p.h;
          p.vy = 0;
          p.onGround = true;
          return;
        }
      }
    } else if (p.vy < 0) {
      const topRow = Math.floor(p.y / TILE_SIZE);
      for (let c = leftCol; c <= rightCol; c += 1) {
        const tile = this.getTileAt(c, topRow);
        if (this.isSolid(tile)) {
          p.y = (topRow + 1) * TILE_SIZE;
          p.vy = 20;
          this.bumpBlock(c, topRow, tile);
          return;
        }
      }
    }
  }

  private resolvePlatformCollisions(prevBottom: number): void {
    const p = this.player;
    if (p.vy < 0) return;

    // Moving platforms
    for (const mp of this.platforms) {
      const overlapX = p.x + p.w > mp.x + 1 && p.x < mp.x + mp.w - 1;
      if (overlapX && prevBottom <= mp.y + 6 && p.y + p.h >= mp.y) {
        p.y = mp.y - p.h;
        p.vy = 0;
        p.onGround = true;
        return;
      }
    }

    // Crumbling blocks
    for (const cb of this.crumbles) {
      if (cb.state === 'fallen') continue;
      const bx = cb.col * TILE_SIZE;
      const by = cb.row * TILE_SIZE;
      const overlapX = p.x + p.w > bx + 1 && p.x < bx + TILE_SIZE - 1;
      if (overlapX && prevBottom <= by + 6 && p.y + p.h >= by) {
        p.y = by - p.h;
        p.vy = 0;
        p.onGround = true;
        if (cb.state === 'idle') {
          cb.state = 'shaking';
          cb.timer = 0.55;
        }
        return;
      }
    }
  }

  private bumpBlock(col: number, row: number, kind: TileKind): void {
    const key = row * this.level.cols + col;
    this.blockBumps.set(key, 5);
    const bx = col * TILE_SIZE;
    const by = row * TILE_SIZE;

    if (kind === 3) {
      if (this.player.power !== 'small') {
        this.setTileAt(col, row, 0);
        this.score += 50;
        this.hitstopTimer = 0.032;
        this.addShake(2.2, 0.12);
        this.spawnParticles(bx + 8, by + 8, this.season.brickBase, 10, 120, 380);
        audio.playBrickBreak();
      } else {
        audio.playBump();
      }
    } else if (kind === 4) {
      this.setTileAt(col, row, 6);
      this.score += 100;
      this.sessionCoins += 1;
      this.spawnParticles(bx + 8, by, '#facc15', 6, 85, 220);
      this.addPopup(bx + 2, by - 8, '+100');
      audio.playCoin();
    } else if (kind === 17) {
      const count = (this.multiCoinCounts.get(key) ?? 4) - 1;
      this.score += 100;
      this.sessionCoins += 1;
      this.spawnParticles(bx + 8, by, '#facc15', 5, 80, 210);
      this.addPopup(bx + 2, by - 8, '+100');
      audio.playCoin();
      if (count <= 0) {
        this.setTileAt(col, row, 6);
      } else {
        this.multiCoinCounts.set(key, count);
      }
    } else if (kind === 5) {
      this.setTileAt(col, row, 6);
      const itemKind = this.player.power === 'small' ? 'mushroom' : 'flower';
      this.powerUps.push({
        id: this.nextEntityId++,
        kind: itemKind,
        x: bx,
        y: by - 14,
        vx: 42,
        vy: -55,
        alive: true,
        emergeTimer: 0.25,
      });
      audio.playPowerUp();
    } else if (kind === 16) {
      this.setTileAt(col, row, 6);
      this.powerUps.push({
        id: this.nextEntityId++,
        kind: 'star',
        x: bx,
        y: by - 14,
        vx: 58,
        vy: -140,
        alive: true,
        emergeTimer: 0.2,
      });
      audio.playPowerUp();
    } else {
      audio.playBump();
    }
  }

  private updateCoins(): void {
    const p = this.player;
    for (const c of this.coins) {
      if (c.collected) continue;
      if (
        p.x < c.x + 14 &&
        p.x + p.w > c.x + 2 &&
        p.y < c.y + 15 &&
        p.y + p.h > c.y + 1
      ) {
        c.collected = true;
        if (c.isStarCoin) {
          this.score += 500;
          this.sessionCoins += 5;
          if (typeof c.starIndex === 'number' && c.starIndex >= 0 && c.starIndex < 3) {
            this.starsCollected[c.starIndex] = true;
          }
          this.spawnParticles(c.x + 8, c.y + 8, '#fde047', 12, 110, 140);
          this.addPopup(c.x, c.y - 6, '+500 ★', '#fde047');
          audio.playStarCoin();
        } else {
          this.score += 50;
          this.sessionCoins += 1;
          this.spawnParticles(c.x + 8, c.y + 8, '#facc15', 5, 65, 160);
          audio.playCoin();
        }
      }
    }
  }

  private updatePowerUps(dt: number): void {
    const p = this.player;
    for (const item of this.powerUps) {
      if (!item.alive) continue;
      item.vy = Math.min(260, item.vy + GRAVITY * 0.65 * dt);
      item.x += item.vx * dt;
      item.y += item.vy * dt;

      const cLeft = Math.floor(item.x / TILE_SIZE);
      const cRight = Math.floor((item.x + 15) / TILE_SIZE);
      const rMid = Math.floor((item.y + 8) / TILE_SIZE);
      if (item.vx > 0 && this.isSolid(this.getTileAt(cRight, rMid))) item.vx = -Math.abs(item.vx);
      if (item.vx < 0 && this.isSolid(this.getTileAt(cLeft, rMid))) item.vx = Math.abs(item.vx);

      const rBot = Math.floor((item.y + 16) / TILE_SIZE);
      if (
        item.vy >= 0 &&
        (this.isSolid(this.getTileAt(cLeft, rBot)) || this.isSolid(this.getTileAt(cRight, rBot)))
      ) {
        item.y = rBot * TILE_SIZE - 16;
        item.vy = item.kind === 'star' ? -195 : 0;
      }

      if (item.y > WORLD_HEIGHT + 30) {
        item.alive = false;
        continue;
      }

      if (
        p.x < item.x + 15 &&
        p.x + p.w > item.x + 1 &&
        p.y < item.y + 15 &&
        p.y + p.h > item.y + 1
      ) {
        item.alive = false;
        audio.playPowerUp();
        if (item.kind === 'mushroom') {
          if (p.power === 'small') {
            p.power = 'big';
            p.y -= 10;
            p.w = 14;
            p.h = 26;
          }
          this.score += 300;
          this.addPopup(item.x, item.y - 6, 'KUAT!', '#5eead4');
        } else if (item.kind === 'flower') {
          p.power = 'fire';
          if (p.h < 26) {
            p.y -= 10;
            p.w = 14;
            p.h = 26;
          }
          this.score += 500;
          this.addPopup(item.x, item.y - 6, 'BARA!', '#fb923c');
        } else {
          p.starTimer = 9;
          this.score += 500;
          this.addPopup(item.x, item.y - 6, 'KEBAL!', '#38bdf8');
        }
        this.spawnParticles(item.x + 8, item.y + 8, '#fef08a', 10, 100, 130);
      }
    }
    this.powerUps = this.powerUps.filter((it) => it.alive);
  }

  private updateFireballs(dt: number): void {
    for (const fb of this.fireballs) {
      if (!fb.alive) continue;
      fb.life -= dt;
      if (fb.life <= 0) {
        fb.alive = false;
        continue;
      }
      fb.vy = Math.min(280, fb.vy + GRAVITY * 0.72 * dt);
      fb.x += fb.vx * dt;
      fb.y += fb.vy * dt;

      const c = Math.floor((fb.x + 3) / TILE_SIZE);
      const r = Math.floor((fb.y + 6) / TILE_SIZE);
      if (this.isSolid(this.getTileAt(c, r))) {
        fb.y = r * TILE_SIZE - 6;
        fb.vy = -195;
      }
      const wallCol = Math.floor((fb.x + (fb.vx > 0 ? 6 : 0)) / TILE_SIZE);
      const midRow = Math.floor((fb.y + 3) / TILE_SIZE);
      if (this.isSolid(this.getTileAt(wallCol, midRow))) {
        fb.alive = false;
        this.spawnParticles(fb.x, fb.y, '#fb923c', 5, 75, 160);
        continue;
      }

      for (const e of this.enemies) {
        if (!e.alive || e.state === 'squished') continue;
        if (fb.x + 6 > e.x && fb.x < e.x + e.w && fb.y + 6 > e.y && fb.y < e.y + e.h) {
          fb.alive = false;
          this.damageEnemy(e, true);
          break;
        }
      }
    }
    this.fireballs = this.fireballs.filter((fb) => fb.alive);
  }

  private damageEnemy(e: ActiveEnemy, fromFireOrShell: boolean): void {
    this.spawnParticles(e.x + e.w / 2, e.y + e.h / 2, '#fb923c', 8, 95, 220);
    if (e.kind === 'boss') {
      e.hp -= 1;
      audio.playStomp(3);
      this.hitstopTimer = 0.045;
      this.addShake(3.2, 0.16);
      if (e.hp <= 0) {
        e.alive = false;
        this.score += 2000;
        this.addPopup(e.x, e.y - 10, 'BOSS KALAH +2000', '#fef08a');
        this.spawnParticles(e.x + 15, e.y + 15, '#facc15', 22, 140, 180);
      } else {
        this.addPopup(e.x, e.y - 8, '-1 HP', '#fca5a5');
      }
      return;
    }

    e.alive = false;
    this.comboCount += 1;
    const pts = fromFireOrShell ? 150 : 100 * Math.pow(2, Math.min(3, this.comboCount - 1));
    this.score += pts;
    this.addPopup(e.x, e.y - 6, `+${pts}`);
    audio.playKick();
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    for (const e of this.enemies) {
      if (!e.alive) continue;

      if (e.state === 'squished') {
        e.timer -= dt;
        if (e.timer <= 0) e.alive = false;
        continue;
      }

      // Skip far-away inactive enemies for performance & fair spawning
      if (Math.abs(e.x - this.camX - this.viewW / 2) > this.viewW * 0.95) continue;

      if (e.kind === 'flyer') {
        e.x += e.vx * dt;
        e.y = e.homeY + Math.sin(this.worldTime * 3.2 + e.phase) * e.rangePx * 0.65;
        if (e.x < e.homeX - e.rangePx * 1.4 || e.x > e.homeX + e.rangePx * 1.4) {
          e.vx = -e.vx;
        }
      } else if (e.kind === 'lavaorb') {
        const cycle = (this.worldTime * 0.85 + e.phase) % 2.2;
        const heightOffset = cycle < 1.2 ? Math.sin((cycle / 1.2) * Math.PI) * e.rangePx : 0;
        e.y = e.homeY - heightOffset;
      } else {
        if (e.kind === 'hopper' && e.vy === 0) {
          e.hopCooldown -= dt;
          if (e.hopCooldown <= 0) {
            e.vy = -215;
            e.hopCooldown = 1.65;
          }
        }
        e.vy = Math.min(320, e.vy + GRAVITY * 0.85 * dt);
        e.x += e.vx * dt;
        e.y += e.vy * dt;

        // Horizontal wall bounce
        const sideCol = Math.floor((e.x + (e.vx > 0 ? e.w : 0)) / TILE_SIZE);
        const midRow = Math.floor((e.y + e.h / 2) / TILE_SIZE);
        if (this.isSolid(this.getTileAt(sideCol, midRow))) {
          e.vx = -e.vx;
        }

        // Boss patrol bounds
        if (e.kind === 'boss') {
          if (e.x < e.homeX - e.rangePx) e.vx = Math.abs(e.vx);
          if (e.x > e.homeX + e.rangePx * 0.45) e.vx = -Math.abs(e.vx);
        }

        // Ground collision
        const leftC = Math.floor((e.x + 2) / TILE_SIZE);
        const rightC = Math.floor((e.x + e.w - 2) / TILE_SIZE);
        const botR = Math.floor((e.y + e.h) / TILE_SIZE);
        if (
          e.vy >= 0 &&
          (this.isSolid(this.getTileAt(leftC, botR)) || this.isSolid(this.getTileAt(rightC, botR)))
        ) {
          e.y = botR * TILE_SIZE - e.h;
          e.vy = 0;
        }

        // Sliding shell wipes out other enemies
        if (e.state === 'slide') {
          for (const other of this.enemies) {
            if (other.id === e.id || !other.alive || other.state === 'squished') continue;
            if (e.x < other.x + other.w && e.x + e.w > other.x && e.y < other.y + other.h && e.y + e.h > other.y) {
              this.damageEnemy(other, true);
            }
          }
        }
      }

      if (e.y > WORLD_HEIGHT + 50) {
        e.alive = false;
        continue;
      }

      // Player vs enemy collision
      if (
        p.x + p.w > e.x + 2 &&
        p.x < e.x + e.w - 2 &&
        p.y + p.h > e.y + 2 &&
        p.y < e.y + e.h - 2
      ) {
        if (p.starTimer > 0) {
          this.damageEnemy(e, true);
          continue;
        }

        const isStomp = p.vy > 0 && p.y + p.h - p.vy * dt <= e.y + Math.max(9, e.h * 0.52);

        if (e.kind === 'turtle' && e.state === 'shell') {
          e.state = 'slide';
          e.vx = p.x + p.w / 2 < e.x + e.w / 2 ? 195 : -195;
          p.x += p.x + p.w / 2 < e.x + e.w / 2 ? -4 : 4;
          audio.playKick();
          continue;
        }

        if (isStomp && e.kind !== 'spiker' && e.kind !== 'lavaorb') {
          p.vy = -255;
          p.squashX = 1.2;
          p.squashY = 0.8;
          this.hitstopTimer = 0.036;
          this.addShake(2, 0.1);
          if (e.kind === 'boss') {
            this.damageEnemy(e, false);
          } else if (e.kind === 'turtle' && e.state === 'walk') {
            e.state = 'shell';
            e.vx = 0;
            this.score += 100;
            this.addPopup(e.x, e.y - 6, '+100');
            audio.playStomp(1);
          } else {
            e.state = 'squished';
            e.vx = 0;
            e.timer = 0.35;
            this.comboCount += 1;
            const pts = 100 * Math.pow(2, Math.min(3, this.comboCount - 1));
            this.score += pts;
            this.addPopup(e.x, e.y - 6, `+${pts}`);
            audio.playStomp(this.comboCount);
          }
        } else {
          this.hurtPlayer();
        }
      }
    }
    this.enemies = this.enemies.filter((e) => e.alive);
  }

  private hurtPlayer(): void {
    const p = this.player;
    if (p.invulnTimer > 0 || p.starTimer > 0 || p.dead) return;
    if (p.power !== 'small') {
      p.power = 'small';
      p.h = 16;
      p.w = 12;
      p.y += 10;
      p.invulnTimer = 2.0;
      this.addShake(3.2, 0.18);
      audio.playHurt();
      return;
    }
    this.killPlayer();
  }

  private killPlayer(): void {
    if (this.player.dead) return;
    this.player.dead = true;
    this.player.deadTimer = 0;
    this.player.vy = -275;
    this.player.vx = 0;
    this.lives = Math.max(0, this.lives - 1);
    this.addShake(4, 0.25);
    audio.playHurt();
    this.emitHud();
  }

  private checkCheckpointAndGoal(): void {
    const p = this.player;
    if (!this.checkpointReached && p.x >= this.level.checkpointCol * TILE_SIZE) {
      this.checkpointReached = true;
      this.score += 200;
      this.addPopup(p.x, p.y - 12, 'CHECKPOINT!', '#4ade80');
      this.spawnParticles(this.level.checkpointCol * TILE_SIZE + 10, this.level.checkpointRow * TILE_SIZE - 20, '#4ade80', 10, 90, 140);
      audio.playCheckpoint();
    }

    const flagX = this.level.flagCol * TILE_SIZE;
    if (p.x + p.w >= flagX + 4) {
      p.winning = true;
      p.winTimer = 0;
      p.vx = 0;
      p.vy = 0;
      p.x = flagX - 4;
      audio.playStageClear();
      this.spawnParticles(flagX + 8, p.y, '#facc15', 16, 130, 160);
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const scaleX = this.canvas.width / this.viewW;
    const scaleY = this.canvas.height / this.viewH;
    const scale = Math.min(scaleX, scaleY);
    const offsetX = Math.floor((this.canvas.width - this.viewW * scale) / 2);
    const offsetY = Math.floor((this.canvas.height - this.viewH * scale) / 2);

    ctx.fillStyle = this.season.skyTop;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // Subtle micro screen shake
    const sx = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
    const sy = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;

    // 1. Parallax seasonal sky & hills
    drawBackground(ctx, this.viewW, this.viewH, this.camX, this.worldTime, this.season);

    // Shift vertical world cleanly so ground sits flush near bottom in Portrait mode
    const verticalPad = this.viewH - WORLD_HEIGHT;
    ctx.save();
    ctx.translate(Math.round(-this.camX + sx), Math.round(verticalPad + sy));

    // 2. Visible tiles
    const startCol = Math.max(0, Math.floor(this.camX / TILE_SIZE) - 1);
    const endCol = Math.min(this.level.cols - 1, Math.ceil((this.camX + this.viewW) / TILE_SIZE) + 1);
    for (let r = 0; r < LEVEL_ROWS; r += 1) {
      for (let c = startCol; c <= endCol; c += 1) {
        const kind = this.tiles[r * this.level.cols + c] as TileKind;
        if (kind === 0) continue;
        const bump = this.blockBumps.get(r * this.level.cols + c) ?? 0;
        drawTile(ctx, kind, c * TILE_SIZE, r * TILE_SIZE, this.worldTime, this.season, bump);
      }
    }

    // 3. Crumbling stone bridges
    for (const cb of this.crumbles) {
      if (cb.state === 'fallen') continue;
      const jx = cb.state === 'shaking' ? (Math.random() - 0.5) * 2.5 : 0;
      const bx = cb.col * TILE_SIZE + jx;
      const by = cb.row * TILE_SIZE;
      ctx.fillStyle = cb.state === 'shaking' ? '#ef4444' : this.season.stoneDark;
      ctx.fillRect(Math.round(bx), Math.round(by), TILE_SIZE, 9);
      ctx.fillStyle = cb.state === 'shaking' ? '#fca5a5' : this.season.stoneLight;
      ctx.fillRect(Math.round(bx + 1), Math.round(by + 1), TILE_SIZE - 2, 5);
    }

    // 4. Moving platforms
    for (const mp of this.platforms) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(Math.round(mp.x), Math.round(mp.y), mp.w, mp.h);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(Math.round(mp.x + 1), Math.round(mp.y + 1), mp.w - 2, mp.h - 2);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(Math.round(mp.x + 2), Math.round(mp.y + 1), mp.w - 4, 2);
    }

    // 5. Checkpoint flag & Finish Flagpole + Castle
    drawCheckpointFlag(
      ctx,
      this.level.checkpointCol * TILE_SIZE,
      this.level.checkpointRow * TILE_SIZE,
      this.checkpointReached,
      this.worldTime,
    );
    drawFlagpoleAndCastle(
      ctx,
      this.level.flagCol * TILE_SIZE,
      this.level.flagGroundRow * TILE_SIZE,
      this.player.flagProgress,
      this.season,
    );

    // 6. Coins & Bintang Emas
    for (const c of this.coins) {
      if (c.collected) continue;
      if (c.x < this.camX - 24 || c.x > this.camX + this.viewW + 24) continue;
      drawCoin(ctx, c.x, c.y, this.worldTime, c.isStarCoin);
    }

    // 7. Power-Ups
    for (const item of this.powerUps) {
      drawPowerUp(ctx, item.kind, item.x, item.y, this.worldTime);
    }

    // 8. Dynamic Enemies
    for (const e of this.enemies) {
      if (e.x < this.camX - 48 || e.x > this.camX + this.viewW + 48) continue;
      drawEnemy(ctx, e.kind, e.x, e.y, e.w, e.h, e.vx, this.worldTime, e.state, e.hp, e.maxHp);
    }

    // 9. Player Fireballs
    for (const fb of this.fireballs) {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(Math.round(fb.x), Math.round(fb.y), 6, 6);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(Math.round(fb.x + 1), Math.round(fb.y + 1), 4, 4);
    }

    // 10. Player Bima
    if (!this.demoMode) {
      drawPlayer(
        ctx,
        this.player.x,
        this.player.y,
        this.player.w,
        this.player.h,
        this.player.facing,
        this.player.power,
        this.player.onGround,
        this.player.vx,
        this.worldTime,
        this.player.invulnTimer,
        this.player.starTimer,
        this.player.squashX,
        this.player.squashY,
      );
    }

    // 11. Particles
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // 12. Floating score popups
    ctx.font = 'bold 7px "Press Start 2P", monospace';
    for (const pop of this.popups) {
      ctx.globalAlpha = Math.max(0, Math.min(1, pop.life / 0.85));
      ctx.fillStyle = '#0f172a';
      ctx.fillText(pop.text, Math.round(pop.x + 1), Math.round(pop.y + 1));
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, Math.round(pop.x), Math.round(pop.y));
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // 13. Foreground seasonal weather particles (petals, dust, leaves, snow, embers)
    for (const f of this.weather) {
      ctx.fillStyle = f.alt ? this.season.weatherColor : this.season.weatherColor2;
      ctx.fillRect(Math.round(f.x), Math.round(f.y), f.size, f.size);
    }

    ctx.restore();
  }
}
