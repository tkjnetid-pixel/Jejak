import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { audio } from '../game/audio';
import { buildLevel, LEVEL_ROWS, TILE_SIZE } from '../game/levels';
import { getSeasonByLevel, type SeasonPalette } from '../game/seasons';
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
} from '../game/types';
import {
  createCheckpointMesh,
  createEnemyMesh,
  createFlagpoleAndCastle,
  createPendekarMesh,
  createPowerUpMesh,
  createScenicCloud,
  createStarCoinMesh,
  type EnemyMeshBundle,
  type PlayerRig,
} from './models';
import { createSeasonTextures, type SeasonTextureSet } from './textures';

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
  rig: EnemyMeshBundle;
}

interface PowerUpItem {
  id: number;
  kind: 'mushroom' | 'flower' | 'star';
  x: number;
  y: number;
  vx: number;
  vy: number;
  alive: boolean;
  mesh: THREE.Group;
}

interface Fireball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alive: boolean;
  life: number;
  mesh: THREE.Mesh;
}

interface Particle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface Popup3D {
  sprite: THREE.Sprite;
  life: number;
  vy: number;
}

export interface Engine3DCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onLevelClear: (summary: LevelClearSummary) => void;
  onGameOver: (finalScore: number, levelId: number) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

const FIXED_DT = 1 / 120;
const GRAVITY = 1040;
const MAX_FALL = 460;
const PLAYER_RUN_SPEED = 148;
const PLAYER_JUMP_VEL = -345;
const PLAYER_DOUBLE_JUMP_VEL = -395;
const MAX_AIR_JUMPS = 1;
const SPRING_VEL = -455;
const WORLD_HEIGHT_PX = LEVEL_ROWS * TILE_SIZE; // 240px

// Pre-allocated math helpers (zero GC in render loop!)
const _mat4 = new THREE.Matrix4();
const _vec3 = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _lookAt = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function pxToWorldX(px: number): number {
  return px / TILE_SIZE;
}

function pxBottomToWorldY(bottomPx: number): number {
  return LEVEL_ROWS - bottomPx / TILE_SIZE;
}

function pxCenterToWorldY(centerPx: number): number {
  return LEVEL_ROWS - centerPx / TILE_SIZE;
}

function createPopupSprite(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.font = 'bold 30px "Press Start 2P", "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#0f172a';
  ctx.strokeText(text, 128, 32);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.8, 0.7, 1);
  sprite.renderOrder = 20;
  return sprite;
}

export class Bima3DEngine {
  private container: HTMLElement;
  private callbacks: Engine3DCallbacks;
  private bestScoreLookup: (levelId: number) => number;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremEnv: THREE.WebGLRenderTarget;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private maxAniso: number;

  private worldGroup = new THREE.Group();
  private seasonTex: SeasonTextureSet | null = null;
  private skyMesh: THREE.Mesh | null = null;

  private playerRig!: PlayerRig;
  private playerShadow!: THREE.Mesh;
  private tileMeshMap = new Map<number, THREE.Mesh>(); // Dynamic bumpable/breakable tiles (brick, ?, used)
  private blockBumps = new Map<number, number>();
  private coinMeshes = new Map<number, THREE.Object3D>();
  private platformMeshes: THREE.Mesh[] = [];
  private crumbleMeshes: THREE.Mesh[] = [];
  private flagMesh: THREE.Mesh | null = null;
  private checkpointBannerMat: THREE.MeshStandardMaterial | null = null;
  private weatherPoints: THREE.Points | null = null;
  private weatherPositions: Float32Array | null = null;
  private cloudGroups: THREE.Group[] = [];

  private particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  private particleMatPool = new Map<number, THREE.MeshStandardMaterial>();
  private fireballGeo = new THREE.SphereGeometry(0.22, 10, 8);
  private fireballMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xdc2626,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });

  private frameId = 0;
  private running = false;
  private lastTimestamp = 0;
  private accumulator = 0;
  private worldTime = 0;
  private hudEmitTimer = 0;
  private hitstopTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;

  private orientation: OrientationMode = 'landscape';
  private cssW = 800;
  private cssH = 450;

  private level!: LevelDef;
  private season!: SeasonPalette;
  private tiles!: Uint8Array;
  private multiCoinCounts = new Map<number, number>();
  private coins: CoinDef[] = [];
  private enemies: ActiveEnemy[] = [];
  private platforms: MovingPlatformDef[] = [];
  private crumbles: CrumbleBlockDef[] = [];
  private powerUps: PowerUpItem[] = [];
  private fireballs: Fireball[] = [];
  private particles: Particle3D[] = [];
  private popups: Popup3D[] = [];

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
    airJumpsLeft: MAX_AIR_JUMPS,
    isDoubleJumping: false,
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
    runCycle: 0,
    visualFacingAngle: 0,
  };

  private camXWorld = 6;
  private camYWorld = 7.5;
  private camZWorld = 15.5;
  private score = 0;
  private sessionCoins = 0;
  private lives = 3;
  private timeLeft = 180;
  private elapsedMs = 0;
  private comboCount = 0;
  private checkpointReached = false;
  private starsCollected: [boolean, boolean, boolean] = [false, false, false];
  private paused = false;
  private demoMode = false;
  private nextEntityId = 1;
  private disposed = false;

  private input: InputState = {
    left: false,
    right: false,
    jump: false,
    jumpJustPressed: false,
    fire: false,
    fireJustPressed: false,
  };

  private handleContextLostBound = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost?.();
  };

  private handleContextRestoredBound = () => {
    this.callbacks.onContextRestored?.();
  };

  constructor(
    container: HTMLElement,
    callbacks: Engine3DCallbacks,
    bestScoreLookup: (levelId: number) => number = () => 0,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.bestScoreLookup = bestScoreLookup;

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const dom = this.renderer.domElement;
    dom.style.display = 'block';
    dom.style.width = '100%';
    dom.style.height = '100%';
    dom.addEventListener('webglcontextlost', this.handleContextLostBound, false);
    dom.addEventListener('webglcontextrestored', this.handleContextRestoredBound, false);
    this.container.appendChild(dom);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.2, 220);

    // Zero-dependency procedural studio environment map (RoomEnvironment)
    const pmremGen = new THREE.PMREMGenerator(this.renderer);
    this.pmremEnv = pmremGen.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.pmremEnv.texture;
    pmremGen.dispose();

    // 3-Point outdoor sunlight rig
    this.hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x78350f, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff7ed, 1.9);
    this.keyLight.position.set(14, 24, 16);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    const d = 18;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 70;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.03;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    this.rimLight.position.set(-10, 12, -16);
    this.scene.add(this.rimLight);

    this.scene.add(this.worldGroup);

    this.loadLevel(1, true, true);
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public setOrientation(mode: OrientationMode): void {
    this.orientation = mode;
    this.resize(this.cssW, this.cssH);
  }

  public resize(width: number, height: number): void {
    if (this.disposed) return;
    this.cssW = Math.max(160, Math.floor(width));
    this.cssH = Math.max(160, Math.floor(height));
    const aspect = this.cssW / this.cssH;
    this.camera.aspect = aspect;
    // Dynamic FOV & depth so both Landscape & Portrait show generous horizontal track ahead!
    if (this.orientation === 'portrait' || aspect < 1.05) {
      this.camera.fov = 52;
      this.camZWorld = THREE.MathUtils.clamp(16.5 / Math.max(0.58, aspect), 18, 27);
    } else if (aspect < 1.5) {
      this.camera.fov = 44;
      this.camZWorld = THREE.MathUtils.clamp(24 / aspect, 16, 19.5);
    } else {
      this.camera.fov = 42;
      this.camZWorld = THREE.MathUtils.clamp(15.2 + (aspect > 2.0 ? 0.6 : 0), 15.2, 16.5);
    }
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.cssW, this.cssH, false);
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
    if (paused) this.clearInputs();
    else this.lastTimestamp = performance.now();
  }

  private clearWorld(): void {
    this.tileMeshMap.clear();
    this.coinMeshes.clear();
    this.platformMeshes = [];
    this.crumbleMeshes = [];
    this.powerUps = [];
    this.fireballs = [];
    this.particles = [];
    this.popups = [];
    this.cloudGroups = [];
    this.weatherPoints = null;
    this.weatherPositions = null;
    this.flagMesh = null;
    this.checkpointBannerMat = null;

    this.worldGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        if (obj.geometry !== this.particleGeo && obj.geometry !== this.fireballGeo) {
          obj.geometry?.dispose?.();
        }
        const mat = obj.material;
        const isPooledParticle =
          obj instanceof THREE.Mesh && obj.geometry === this.particleGeo;
        if (mat !== this.fireballMat && !isPooledParticle) {
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose?.();
        }
      } else if (obj instanceof THREE.Sprite) {
        obj.material.map?.dispose();
        obj.material.dispose();
      }
    });
    this.worldGroup.clear();

    if (this.skyMesh) {
      this.scene.remove(this.skyMesh);
      this.skyMesh.geometry.dispose();
      (this.skyMesh.material as THREE.Material).dispose();
      this.skyMesh = null;
    }
    if (this.seasonTex) {
      this.seasonTex.dispose();
      this.seasonTex = null;
    }
  }

  public loadLevel(levelId: number, resetScoreAndLives = false, isDemo = false): void {
    if (this.disposed) return;
    this.clearWorld();

    this.demoMode = isDemo;
    this.level = buildLevel(levelId);
    this.season = getSeasonByLevel(this.level.id);
    this.tiles = new Uint8Array(this.level.tiles);
    this.multiCoinCounts.clear();
    this.blockBumps.clear();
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

    // Seasonal PBR textures, fog & sky backdrop
    this.seasonTex = createSeasonTextures(this.season, this.maxAniso);
    const fogColor = new THREE.Color(this.season.skyBottom);
    this.scene.background = fogColor;
    this.scene.fog = new THREE.FogExp2(this.season.skyBottom, 0.0115);

    this.hemiLight.color.set(this.season.skyMid);
    this.hemiLight.groundColor.set(this.season.groundDark);
    this.hemiLight.intensity = this.season.isDark ? 0.9 : 0.95;
    this.keyLight.color.set(this.season.isDark ? 0xffedd5 : 0xfffbeb);
    this.keyLight.intensity = this.season.isDark ? 1.65 : 2.0;

    // Sky dome backdrop plane behind the scenic parallax hills
    const skyGeo = new THREE.PlaneGeometry(340, 120);
    const skyMat = new THREE.MeshBasicMaterial({ map: this.seasonTex.skyGrad, fog: false, depthWrite: false });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    this.skyMesh.position.set(this.level.cols * 0.5, 18, -42);
    this.scene.add(this.skyMesh);

    this.build3DTerrainAndDecor();
    this.buildDynamicEntities();
    this.buildWeatherPoints();

    // Player 3D Pendekar Caping Hero + contact shadow grounding decal
    this.playerRig = createPendekarMesh(this.seasonTex.capingWeave);
    this.worldGroup.add(this.playerRig.root);

    const shadowGeo = new THREE.PlaneGeometry(1.3, 1.3);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.seasonTex.shadowBlob,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    });
    this.playerShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.worldGroup.add(this.playerShadow);

    this.resetPlayerAtSpawn(false);
    this.emitHud();

    if (!isDemo) audio.startMusic(this.season.id);
    else audio.stopMusic();
  }

  private build3DTerrainAndDecor(): void {
    const tex = this.seasonTex!;
    const cols = this.level.cols;

    // Group static solid tiles into InstancedMeshes for super-fast mobile WebGL draw calls!
    const groundFillMatrices: THREE.Matrix4[] = [];
    const groundTopMatrices: THREE.Matrix4[] = [];
    const stoneMatrices: THREE.Matrix4[] = [];
    const iceMatrices: THREE.Matrix4[] = [];
    const lavaMatrices: THREE.Matrix4[] = [];
    const woodMatrices: THREE.Matrix4[] = [];
    const pipeMatrices: THREE.Matrix4[] = [];
    const springPositions: { col: number; row: number }[] = [];

    const unitGeo = new THREE.BoxGeometry(1, 1, 2.2);
    const blockGeo = new THREE.BoxGeometry(1, 1, 1.45);
    const woodGeo = new THREE.BoxGeometry(1, 0.42, 1.55);

    const brickMat = new THREE.MeshStandardMaterial({ map: tex.brick, roughness: 0.78, metalness: 0.05 });
    const questionMat = new THREE.MeshStandardMaterial({
      map: tex.question,
      emissive: 0xb45309,
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.32,
    });

    for (let r = 0; r < LEVEL_ROWS; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const kind = this.tiles[r * cols + c] as TileKind;
        if (kind === 0) continue;
        const wx = c + 0.5;
        const wy = LEVEL_ROWS - r - 0.5;

        switch (kind) {
          case 1:
            groundFillMatrices.push(new THREE.Matrix4().makeTranslation(wx, wy, 0));
            break;
          case 2:
            groundTopMatrices.push(new THREE.Matrix4().makeTranslation(wx, wy, 0));
            break;
          case 7:
            stoneMatrices.push(new THREE.Matrix4().makeTranslation(wx, wy, 0));
            break;
          case 12:
            iceMatrices.push(new THREE.Matrix4().makeTranslation(wx, wy, 0));
            break;
          case 13:
          case 14:
            lavaMatrices.push(new THREE.Matrix4().makeTranslation(wx, wy - (kind === 13 ? 0.14 : 0), 0));
            break;
          case 18:
            woodMatrices.push(new THREE.Matrix4().makeTranslation(wx, wy + 0.28, 0));
            break;
          case 8:
          case 9:
          case 10:
          case 11:
            pipeMatrices.push(new THREE.Matrix4().makeTranslation(wx, wy, 0));
            break;
          case 15:
            springPositions.push({ col: c, row: r });
            break;
          case 3:
          case 4:
          case 5:
          case 16:
          case 17: {
            const mat = (kind === 3 ? brickMat : questionMat).clone();
            const mesh = new THREE.Mesh(blockGeo.clone(), mat);
            mesh.position.set(wx, wy, 0);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            this.worldGroup.add(mesh);
            this.tileMeshMap.set(r * cols + c, mesh);
            break;
          }
          default:
            break;
        }
      }
    }

    brickMat.dispose();
    questionMat.dispose();

    const addInstanced = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      matrices: THREE.Matrix4[],
      castShadow = false,
      receiveShadow = true,
    ) => {
      if (matrices.length === 0) {
        geo.dispose();
        mat.dispose();
        return;
      }
      const im = new THREE.InstancedMesh(geo, mat, matrices.length);
      im.castShadow = castShadow;
      im.receiveShadow = receiveShadow;
      for (let i = 0; i < matrices.length; i += 1) {
        im.setMatrixAt(i, matrices[i]);
      }
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      this.worldGroup.add(im);
    };

    addInstanced(unitGeo.clone(), new THREE.MeshStandardMaterial({ map: tex.groundFill, roughness: 0.92 }), groundFillMatrices);
    addInstanced(unitGeo.clone(), new THREE.MeshStandardMaterial({ map: tex.groundTop, roughness: 0.85 }), groundTopMatrices, false, true);
    addInstanced(blockGeo.clone(), new THREE.MeshStandardMaterial({ map: tex.stone, roughness: 0.72, metalness: 0.14 }), stoneMatrices, true, true);
    addInstanced(
      unitGeo.clone(),
      new THREE.MeshPhysicalMaterial({ map: tex.ice, roughness: 0.12, metalness: 0.08, clearcoat: 0.95 }),
      iceMatrices,
      false,
      true,
    );
    addInstanced(
      new THREE.BoxGeometry(1, 0.95, 2.3),
      new THREE.MeshStandardMaterial({
        map: tex.lava,
        emissive: this.season.id === 'semi' ? 0x1d4ed8 : 0xdc2626,
        emissiveIntensity: this.season.id === 'semi' ? 0.25 : 0.85,
        roughness: 0.28,
      }),
      lavaMatrices,
      false,
      false,
    );
    addInstanced(woodGeo, new THREE.MeshStandardMaterial({ map: tex.wood, roughness: 0.78 }), woodMatrices, true, true);
    addInstanced(
      new THREE.BoxGeometry(1.02, 1.0, 1.55),
      new THREE.MeshStandardMaterial({ color: this.season.pipeMid, roughness: 0.35, metalness: 0.38 }),
      pipeMatrices,
      true,
      true,
    );

    unitGeo.dispose();
    blockGeo.dispose();

    // Spring bounce pads (composite 3-part!)
    const springBaseMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.6 });
    const springCapMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.32, metalness: 0.25 });
    const coilMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.9 });
    for (const sp of springPositions) {
      const sg = new THREE.Group();
      sg.position.set(sp.col + 0.5, LEVEL_ROWS - sp.row - 1, 0);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.2, 1.0), springBaseMat);
      base.position.y = 0.1;
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.45, 10), coilMat);
      coil.position.y = 0.4;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.26, 1.06), springCapMat);
      cap.position.y = 0.72;
      cap.castShadow = true;
      sg.add(base, coil, cap);
      this.worldGroup.add(sg);
    }

    // Lush 3D scenic horizon silhouettes (mountains / pyramids / hills / clouds)
    const farMat = new THREE.MeshStandardMaterial({ color: this.season.hillFar, roughness: 0.9 });
    const nearMat = new THREE.MeshStandardMaterial({ color: this.season.hillNear, roughness: 0.85 });
    for (let x = -8; x < cols + 18; x += 14) {
      if (this.season.id === 'panas') {
        const pyr = new THREE.Mesh(new THREE.ConeGeometry(8, 12 + (x % 5), 4), farMat);
        pyr.rotation.y = Math.PI / 4;
        pyr.position.set(x, 4, -18 - (x % 6));
        this.worldGroup.add(pyr);
      } else if (this.season.id === 'dingin' || this.season.id === 'badai') {
        const peak = new THREE.Mesh(new THREE.ConeGeometry(7.5, 15 + (x % 7), 6), farMat);
        peak.position.set(x, 5, -18 - (x % 6));
        this.worldGroup.add(peak);
        if (this.season.id === 'dingin') {
          const cap = new THREE.Mesh(
            new THREE.ConeGeometry(3.2, 5.2, 6),
            new THREE.MeshStandardMaterial({ color: 0xf0f9ff, roughness: 0.65 }),
          );
          cap.position.set(x, 10.6 + (x % 7) * 0.45, -18 - (x % 6));
          this.worldGroup.add(cap);
        }
      } else {
        const hill = new THREE.Mesh(new THREE.SphereGeometry(7 + (x % 4), 14, 10), farMat);
        hill.scale.set(1.5, 0.9, 0.9);
        hill.position.set(x, 0.5, -16 - (x % 5));
        this.worldGroup.add(hill);
      }

      // Midground foliage/pillars
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(1.8 + (x % 3) * 0.35, 0), nearMat);
      bush.position.set(x + 6, 2.2, -5.5);
      this.worldGroup.add(bush);
    }

    // Floating 3D Clouds
    for (let x = 2; x < cols + 14; x += 16) {
      const c = createScenicCloud(this.season.cloudColor);
      c.position.set(x, 12.2 + ((x * 7) % 4) * 0.85, -8 - ((x * 3) % 6));
      c.scale.setScalar(0.85 + ((x % 3) * 0.15));
      this.worldGroup.add(c);
      this.cloudGroups.push(c);
    }

    // Checkpoint Flag
    const cp = createCheckpointMesh();
    cp.group.position.set(this.level.checkpointCol + 0.5, LEVEL_ROWS - this.level.checkpointRow, 0);
    this.checkpointBannerMat = cp.bannerMat;
    this.worldGroup.add(cp.group);

    // Finish Flagpole & 3D Castle
    const fin = createFlagpoleAndCastle(this.season);
    fin.group.position.set(this.level.flagCol + 0.5, LEVEL_ROWS - this.level.flagGroundRow, 0);
    this.flagMesh = fin.flag;
    this.worldGroup.add(fin.group);
  }

  private buildDynamicEntities(): void {
    // Coins & 3 Bintang Emas
    const coinGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.1, 14);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xb45309,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.94,
    });

    this.coins = this.level.coins.map((c, idx) => {
      const def: CoinDef = {
        id: idx + 1,
        x: c.col * TILE_SIZE,
        y: c.row * TILE_SIZE,
        collected: false,
        isStarCoin: c.isStarCoin,
        starIndex: c.starIndex,
      };
      const mesh: THREE.Object3D = def.isStarCoin
        ? createStarCoinMesh()
        : new THREE.Mesh(coinGeo, coinMat);
      mesh.position.set(c.col + 0.5, LEVEL_ROWS - c.row - 0.5, 0);
      this.worldGroup.add(mesh);
      this.coinMeshes.set(def.id, mesh);
      return def;
    });

    // Moving Platforms
    const platMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.42,
      metalness: 0.35,
    });
    this.platforms = this.level.movingPlatforms.map((mp, idx) => {
      const px = mp.col * TILE_SIZE;
      const py = mp.row * TILE_SIZE;
      const dist = mp.distanceTiles * TILE_SIZE;
      const def: MovingPlatformDef = {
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
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(mp.widthTiles, 0.5, 1.5), platMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.worldGroup.add(mesh);
      this.platformMeshes.push(mesh);
      return def;
    });

    // Crumbling Bridges
    const crumbleMat = new THREE.MeshStandardMaterial({ color: this.season.stoneBase, roughness: 0.85 });
    this.crumbles = this.level.crumbleBlocks.map((cb, idx) => {
      const def: CrumbleBlockDef = { id: idx + 1, col: cb.col, row: cb.row, state: 'idle', timer: 0 };
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.52, 1.45), crumbleMat.clone());
      mesh.position.set(cb.col + 0.5, LEVEL_ROWS - cb.row - 0.28, 0);
      mesh.castShadow = true;
      this.worldGroup.add(mesh);
      this.crumbleMeshes.push(mesh);
      return def;
    });

    // Dynamic Enemies (all composite 3D rigs!)
    this.enemies = this.level.enemies.map((e, idx) => {
      const isBoss = e.kind === 'boss';
      const w = isBoss ? 30 : 16;
      const h = isBoss ? 32 : 16;
      const x = e.col * TILE_SIZE;
      const y = e.row * TILE_SIZE + (TILE_SIZE - h);
      const speed =
        e.speed ?? (e.kind === 'turtle' ? 38 : e.kind === 'flyer' ? 36 : e.kind === 'spiker' ? 42 : 34);
      const rig = createEnemyMesh(e.kind);
      this.worldGroup.add(rig.group);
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
        rig,
      };
    });
  }

  private buildWeatherPoints(): void {
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = Math.random() * 44;
      positions[i * 3 + 1] = Math.random() * 18;
      positions[i * 3 + 2] = (Math.random() - 0.4) * 14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: this.season.weatherColor,
      size: this.season.weatherType === 'snow' ? 0.22 : 0.28,
      transparent: true,
      opacity: 0.85,
    });
    this.weatherPositions = positions;
    this.weatherPoints = new THREE.Points(geo, mat);
    this.weatherPoints.frustumCulled = false;
    this.worldGroup.add(this.weatherPoints);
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
    this.player.airJumpsLeft = MAX_AIR_JUMPS;
    this.player.isDoubleJumping = false;
    this.player.dead = false;
    this.player.deadTimer = 0;
    this.player.winning = false;
    this.player.winTimer = 0;
    this.player.flagProgress = 0;
    this.player.invulnTimer = useCheckpoint ? 1.5 : 0.4;
    this.player.starTimer = 0;
    this.player.squashX = 1;
    this.player.squashY = 1;
    this.player.visualFacingAngle = 0;
    this.camXWorld = pxToWorldX(this.player.x) + 3.5;
  }

  public start(): void {
    if (this.running || this.disposed) return;
    this.running = true;
    this.lastTimestamp = performance.now();
    this.scheduleNextTick();
  }

  private scheduleNextTick(): void {
    if (!this.running || this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = window.requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (!this.running || this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (!this.running || this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const clampedDt = Math.min(0.05, Math.max(0, rawDt));

    if (!this.paused) {
      this.accumulator += clampedDt;
      while (this.accumulator >= FIXED_DT) {
        this.stepPhysics(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }
    }

    this.syncVisuals(clampedDt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  public stop(): void {
    this.running = false;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    audio.stopMusic();
    if (!this.disposed) {
      this.disposed = true;
      this.clearWorld();
      this.particleGeo.dispose();
      this.particleMatPool.forEach((m) => m.dispose());
      this.particleMatPool.clear();
      this.fireballGeo.dispose();
      this.fireballMat.dispose();
      this.pmremEnv.dispose();
      const dom = this.renderer.domElement;
      dom.removeEventListener('webglcontextlost', this.handleContextLostBound);
      dom.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);
      dom.remove();
      this.renderer.dispose();
    }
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
    if (col < 0 || col >= this.level.cols) return 7;
    if (row < 0 || row >= LEVEL_ROWS) return 0;
    return this.tiles[row * this.level.cols + col] as TileKind;
  }

  private setTileAt(col: number, row: number, kind: TileKind): void {
    if (col < 0 || col >= this.level.cols || row < 0 || row >= LEVEL_ROWS) return;
    const key = row * this.level.cols + col;
    this.tiles[key] = kind;
    const mesh = this.tileMeshMap.get(key);
    if (!mesh) return;
    if (kind === 0) {
      this.worldGroup.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      this.tileMeshMap.delete(key);
    } else if (kind === 6 && this.seasonTex) {
      const m = mesh.material as THREE.MeshStandardMaterial;
      m.map = this.seasonTex.used;
      m.emissive.setHex(0x000000);
      m.emissiveIntensity = 0;
      m.needsUpdate = true;
    }
  }

  private isSolid(kind: TileKind): boolean {
    return (
      kind === 1 || kind === 2 || kind === 3 || kind === 4 || kind === 5 ||
      kind === 6 || kind === 7 || kind === 8 || kind === 9 || kind === 10 ||
      kind === 11 || kind === 12 || kind === 15 || kind === 16 || kind === 17
    );
  }

  private spawnParticles(px: number, py: number, colorHex: number, count: number, speed = 5.5): void {
    const wx = pxToWorldX(px);
    const wy = pxCenterToWorldY(py);
    let mat = this.particleMatPool.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45 });
      this.particleMatPool.set(colorHex, mat);
    }
    for (let i = 0; i < count; i += 1) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.set(wx, wy, (Math.random() - 0.5) * 0.6);
      this.worldGroup.add(m);
      this.particles.push({
        mesh: m,
        vx: (Math.random() - 0.5) * speed * 1.4,
        vy: 1.5 + Math.random() * speed,
        vz: (Math.random() - 0.5) * speed,
        life: 0.55 + Math.random() * 0.25,
        maxLife: 0.8,
        gravity: 16,
      });
    }
  }

  private addPopup(px: number, py: number, text: string, color = '#fef08a'): void {
    const sp = createPopupSprite(text, color);
    sp.position.set(pxToWorldX(px), pxCenterToWorldY(py) + 0.5, 0.9);
    this.worldGroup.add(sp);
    this.popups.push({ sprite: sp, life: 0.9, vy: 2.1 });
  }

  private addShake(intensity: number, duration = 0.14): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private stepPhysics(dt: number): void {
    this.worldTime += dt;

    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    for (const [k, v] of this.blockBumps) {
      const next = v - dt * 1.9;
      if (next <= 0) this.blockBumps.delete(k);
      else this.blockBumps.set(k, next);
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    if (this.demoMode) {
      this.camXWorld = 5 + ((this.worldTime * 1.8) % Math.max(10, this.level.cols * 0.45));
      return;
    }

    // Update timers
    if (this.player.invulnTimer > 0) this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    if (this.player.starTimer > 0) this.player.starTimer = Math.max(0, this.player.starTimer - dt);
    if (this.player.fireCooldown > 0) this.player.fireCooldown = Math.max(0, this.player.fireCooldown - dt);

    this.player.squashX += (1 - this.player.squashX) * Math.min(1, dt * 15);
    this.player.squashY += (1 - this.player.squashY) * Math.min(1, dt * 15);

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
        const starsEarned = Math.max(1, this.starsCollected.filter(Boolean).length);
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

    this.elapsedMs += dt * 1000;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.killPlayer();
      return;
    }

    this.updateMovingPlatforms(dt);
    this.updateCrumbleBlocks(dt);
    this.updatePlayer(dt);
    this.updateCoins();
    this.updatePowerUps(dt);
    this.updateFireballs(dt);
    this.updateEnemies(dt);
    this.checkCheckpointAndGoal();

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
          this.spawnParticles(cb.col * TILE_SIZE + 8, cb.row * TILE_SIZE + 8, 0x94a3b8, 5, 4);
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

    if (p.onGround) {
      p.coyoteTimer = 0.11;
      p.airJumpsLeft = MAX_AIR_JUMPS;
      p.isDoubleJumping = false;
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
      p.isDoubleJumping = false;
      p.squashX = 0.78;
      p.squashY = 1.24;
      audio.playJump(p.power !== 'small');
      this.spawnParticles(p.x + p.w / 2, p.y + p.h, 0xe2e8f0, 4, 3);
    } else if (p.jumpBuffer > 0 && p.coyoteTimer <= 0 && p.airJumpsLeft > 0) {
      p.vy = PLAYER_DOUBLE_JUMP_VEL;
      p.airJumpsLeft -= 1;
      p.jumpBuffer = 0;
      p.isDoubleJumping = true;
      p.squashX = 0.72;
      p.squashY = 1.32;
      audio.playJump(true);
      this.spawnParticles(p.x + p.w / 2, p.y + p.h, 0x7dd3fc, 6, 4.5);
      this.spawnParticles(p.x + p.w / 2, p.y + p.h, 0xfef08a, 4, 3.8);
    }

    // Gentle release cut on first jump only so quick double-taps always reach full high arc!
    if (!this.input.jump && !p.isDoubleJumping && p.vy < -140) {
      p.vy *= 0.94;
    } else if (!this.input.jump && p.isDoubleJumping && p.vy < -280) {
      p.vy *= 0.985;
    }

    if (this.input.fireJustPressed && p.power === 'fire' && p.fireCooldown <= 0 && this.fireballs.length < 3) {
      const fbMesh = new THREE.Mesh(this.fireballGeo, this.fireballMat);
      this.worldGroup.add(fbMesh);
      this.fireballs.push({
        x: p.x + (p.facing === 1 ? p.w : -4),
        y: p.y + 8,
        vx: p.facing * 245,
        vy: 30,
        alive: true,
        life: 2.2,
        mesh: fbMesh,
      });
      p.fireCooldown = 0.24;
      audio.playFireball();
    }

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

    const wasOnGround = p.onGround;
    const prevBottom = p.y + p.h;
    p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
    p.y += p.vy * dt;
    p.onGround = false;
    p.onIce = false;

    this.resolveVerticalTiles(prevBottom, wasOnGround);
    this.resolvePlatformCollisions(prevBottom);

    const centerCol = Math.floor((p.x + p.w / 2) / TILE_SIZE);
    const feetRow = Math.floor((p.y + p.h - 2) / TILE_SIZE);
    const feetTile = this.getTileAt(centerCol, feetRow);
    if (feetTile === 13 || feetTile === 14) {
      this.killPlayer();
      return;
    }

    if (p.y > WORLD_HEIGHT_PX + 44) {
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
          p.y = bottomRow * TILE_SIZE - p.h;
          p.vy = SPRING_VEL;
          p.onGround = false;
          p.airJumpsLeft = MAX_AIR_JUMPS;
          p.isDoubleJumping = false;
          p.squashX = 0.72;
          p.squashY = 1.32;
          audio.playSpring();
          this.spawnParticles(c * TILE_SIZE + 8, bottomRow * TILE_SIZE, 0xfef08a, 6, 5);
          return;
        }
        if (this.isSolid(tile)) {
          p.y = bottomRow * TILE_SIZE - p.h;
          if (!wasOnGround && p.vy > 180) {
            p.squashX = 1.2;
            p.squashY = 0.8;
            this.spawnParticles(p.x + p.w / 2, p.y + p.h, 0xe2e8f0, 4, 3);
          }
          p.vy = 0;
          p.onGround = true;
          if (tile === 12) p.onIce = true;
          return;
        }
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

    for (const mp of this.platforms) {
      const overlapX = p.x + p.w > mp.x + 1 && p.x < mp.x + mp.w - 1;
      if (overlapX && prevBottom <= mp.y + 6 && p.y + p.h >= mp.y) {
        p.y = mp.y - p.h;
        p.vy = 0;
        p.onGround = true;
        return;
      }
    }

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
    this.blockBumps.set(key, 0.34);
    const bx = col * TILE_SIZE;
    const by = row * TILE_SIZE;

    if (kind === 3) {
      if (this.player.power !== 'small') {
        this.setTileAt(col, row, 0);
        this.score += 50;
        this.hitstopTimer = 0.032;
        this.addShake(0.25, 0.12);
        this.spawnParticles(bx + 8, by + 8, 0xd97706, 8, 6.5);
        audio.playBrickBreak();
      } else {
        audio.playBump();
      }
    } else if (kind === 4) {
      this.setTileAt(col, row, 6);
      this.score += 100;
      this.sessionCoins += 1;
      this.spawnParticles(bx + 8, by, 0xfacc15, 6, 5);
      this.addPopup(bx + 8, by - 4, '+100');
      audio.playCoin();
    } else if (kind === 17) {
      const count = (this.multiCoinCounts.get(key) ?? 4) - 1;
      this.score += 100;
      this.sessionCoins += 1;
      this.spawnParticles(bx + 8, by, 0xfacc15, 5, 5);
      this.addPopup(bx + 8, by - 4, '+100');
      audio.playCoin();
      if (count <= 0) this.setTileAt(col, row, 6);
      else this.multiCoinCounts.set(key, count);
    } else if (kind === 5) {
      this.setTileAt(col, row, 6);
      const itemKind = this.player.power === 'small' ? 'mushroom' : 'flower';
      const mesh = createPowerUpMesh(itemKind);
      this.worldGroup.add(mesh);
      this.powerUps.push({
        id: this.nextEntityId++,
        kind: itemKind,
        x: bx,
        y: by - 14,
        vx: 42,
        vy: -55,
        alive: true,
        mesh,
      });
      audio.playPowerUp();
    } else if (kind === 16) {
      this.setTileAt(col, row, 6);
      const mesh = createPowerUpMesh('star');
      this.worldGroup.add(mesh);
      this.powerUps.push({
        id: this.nextEntityId++,
        kind: 'star',
        x: bx,
        y: by - 14,
        vx: 58,
        vy: -140,
        alive: true,
        mesh,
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
      if (p.x < c.x + 14 && p.x + p.w > c.x + 2 && p.y < c.y + 15 && p.y + p.h > c.y + 1) {
        c.collected = true;
        const m = this.coinMeshes.get(c.id);
        if (m) m.visible = false;
        if (c.isStarCoin) {
          this.score += 500;
          this.sessionCoins += 5;
          if (typeof c.starIndex === 'number' && c.starIndex >= 0 && c.starIndex < 3) {
            this.starsCollected[c.starIndex] = true;
          }
          this.spawnParticles(c.x + 8, c.y + 8, 0xfde047, 10, 6);
          this.addPopup(c.x + 8, c.y, '+500 ★', '#fde047');
          audio.playStarCoin();
        } else {
          this.score += 50;
          this.sessionCoins += 1;
          this.spawnParticles(c.x + 8, c.y + 8, 0xfacc15, 4, 4);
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
      if (item.vy >= 0 && (this.isSolid(this.getTileAt(cLeft, rBot)) || this.isSolid(this.getTileAt(cRight, rBot)))) {
        item.y = rBot * TILE_SIZE - 16;
        item.vy = item.kind === 'star' ? -195 : 0;
      }

      if (item.y > WORLD_HEIGHT_PX + 30) {
        item.alive = false;
        this.worldGroup.remove(item.mesh);
        continue;
      }

      if (p.x < item.x + 15 && p.x + p.w > item.x + 1 && p.y < item.y + 15 && p.y + p.h > item.y + 1) {
        item.alive = false;
        this.worldGroup.remove(item.mesh);
        audio.playPowerUp();
        if (item.kind === 'mushroom') {
          if (p.power === 'small') {
            p.power = 'big';
            p.y -= 10;
            p.w = 14;
            p.h = 26;
          }
          this.score += 300;
          this.addPopup(item.x + 8, item.y, 'KUAT!', '#5eead4');
        } else if (item.kind === 'flower') {
          p.power = 'fire';
          if (p.h < 26) {
            p.y -= 10;
            p.w = 14;
            p.h = 26;
          }
          this.score += 500;
          this.addPopup(item.x + 8, item.y, 'BARA!', '#fb923c');
        } else {
          p.starTimer = 9;
          this.score += 500;
          this.addPopup(item.x + 8, item.y, 'KEBAL!', '#38bdf8');
        }
        this.spawnParticles(item.x + 8, item.y + 8, 0xfef08a, 8, 5.5);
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
        this.worldGroup.remove(fb.mesh);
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
        this.worldGroup.remove(fb.mesh);
        this.spawnParticles(fb.x, fb.y, 0xfb923c, 5, 4.5);
        continue;
      }
      for (const e of this.enemies) {
        if (!e.alive || e.state === 'squished') continue;
        if (fb.x + 6 > e.x && fb.x < e.x + e.w && fb.y + 6 > e.y && fb.y < e.y + e.h) {
          fb.alive = false;
          this.worldGroup.remove(fb.mesh);
          this.damageEnemy(e, true);
          break;
        }
      }
    }
    this.fireballs = this.fireballs.filter((fb) => fb.alive);
  }

  private damageEnemy(e: ActiveEnemy, fromFireOrShell: boolean): void {
    this.spawnParticles(e.x + e.w / 2, e.y + e.h / 2, 0xfb923c, 7, 5.5);
    if (e.kind === 'boss') {
      e.hp -= 1;
      audio.playStomp(3);
      this.hitstopTimer = 0.045;
      this.addShake(0.35, 0.16);
      if (e.hp <= 0) {
        e.alive = false;
        this.worldGroup.remove(e.rig.group);
        this.score += 2000;
        this.addPopup(e.x + 15, e.y, 'BOSS +2000', '#fef08a');
        this.spawnParticles(e.x + 15, e.y + 15, 0xfacc15, 16, 8);
      } else {
        this.addPopup(e.x + 15, e.y, '-1 HP', '#fca5a5');
      }
      return;
    }

    e.alive = false;
    this.worldGroup.remove(e.rig.group);
    this.comboCount += 1;
    const pts = fromFireOrShell ? 150 : 100 * Math.pow(2, Math.min(3, this.comboCount - 1));
    this.score += pts;
    this.addPopup(e.x + 8, e.y, `+${pts}`);
    audio.playKick();
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.state === 'squished') {
        e.timer -= dt;
        if (e.timer <= 0) {
          e.alive = false;
          this.worldGroup.remove(e.rig.group);
        }
        continue;
      }

      if (Math.abs(e.x - p.x) > 360) continue;

      if (e.kind === 'flyer') {
        e.x += e.vx * dt;
        e.y = e.homeY + Math.sin(this.worldTime * 3.2 + e.phase) * e.rangePx * 0.65;
        if (e.x < e.homeX - e.rangePx * 1.4 || e.x > e.homeX + e.rangePx * 1.4) e.vx = -e.vx;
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

        const sideCol = Math.floor((e.x + (e.vx > 0 ? e.w : 0)) / TILE_SIZE);
        const midRow = Math.floor((e.y + e.h / 2) / TILE_SIZE);
        if (this.isSolid(this.getTileAt(sideCol, midRow))) e.vx = -e.vx;

        if (e.kind === 'boss') {
          if (e.x < e.homeX - e.rangePx) e.vx = Math.abs(e.vx);
          if (e.x > e.homeX + e.rangePx * 0.45) e.vx = -Math.abs(e.vx);
        }

        const leftC = Math.floor((e.x + 2) / TILE_SIZE);
        const rightC = Math.floor((e.x + e.w - 2) / TILE_SIZE);
        const botR = Math.floor((e.y + e.h) / TILE_SIZE);
        if (e.vy >= 0 && (this.isSolid(this.getTileAt(leftC, botR)) || this.isSolid(this.getTileAt(rightC, botR)))) {
          e.y = botR * TILE_SIZE - e.h;
          e.vy = 0;
        }

        if (e.state === 'slide') {
          for (const other of this.enemies) {
            if (other.id === e.id || !other.alive || other.state === 'squished') continue;
            if (e.x < other.x + other.w && e.x + e.w > other.x && e.y < other.y + other.h && e.y + e.h > other.y) {
              this.damageEnemy(other, true);
            }
          }
        }
      }

      if (e.y > WORLD_HEIGHT_PX + 50) {
        e.alive = false;
        this.worldGroup.remove(e.rig.group);
        continue;
      }

      if (p.x + p.w > e.x + 2 && p.x < e.x + e.w - 2 && p.y + p.h > e.y + 2 && p.y < e.y + e.h - 2) {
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
          p.airJumpsLeft = MAX_AIR_JUMPS;
          p.isDoubleJumping = false;
          p.squashX = 1.22;
          p.squashY = 0.78;
          this.hitstopTimer = 0.036;
          this.addShake(0.22, 0.1);
          if (e.kind === 'boss') {
            this.damageEnemy(e, false);
          } else if (e.kind === 'turtle' && e.state === 'walk') {
            e.state = 'shell';
            e.vx = 0;
            this.score += 100;
            this.addPopup(e.x + 8, e.y, '+100');
            audio.playStomp(1);
          } else {
            e.state = 'squished';
            e.vx = 0;
            e.timer = 0.35;
            this.comboCount += 1;
            const pts = 100 * Math.pow(2, Math.min(3, this.comboCount - 1));
            this.score += pts;
            this.addPopup(e.x + 8, e.y, `+${pts}`);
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
      this.addShake(0.32, 0.18);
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
    this.addShake(0.4, 0.25);
    audio.playHurt();
    this.emitHud();
  }

  private checkCheckpointAndGoal(): void {
    const p = this.player;
    if (!this.checkpointReached && p.x >= this.level.checkpointCol * TILE_SIZE) {
      this.checkpointReached = true;
      this.score += 200;
      if (this.checkpointBannerMat) {
        this.checkpointBannerMat.color.setHex(0x22c55e);
        this.checkpointBannerMat.emissive.setHex(0x15803d);
      }
      this.addPopup(p.x, p.y - 12, 'CHECKPOINT!', '#4ade80');
      this.spawnParticles(this.level.checkpointCol * TILE_SIZE + 8, this.level.checkpointRow * TILE_SIZE - 20, 0x4ade80, 9, 5);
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
      this.spawnParticles(flagX + 8, p.y, 0xfacc15, 16, 7.5);
    }
  }

  private syncVisuals(dt: number): void {
    const p = this.player;
    const t = this.worldTime;

    // 1. Update Pendekar Caping 3D hero rig & animation!
    this.playerRig.root.visible = !this.demoMode;
    this.playerShadow.visible = !this.demoMode && !p.dead;
    if (!this.demoMode) {
      const worldX = pxToWorldX(p.x + p.w / 2);
      const worldY = pxBottomToWorldY(p.y + p.h);
      this.playerRig.root.position.set(worldX, worldY, 0);

      // Blink smoothly when invulnerable after taking hit
      if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0) {
        this.playerRig.root.visible = false;
      }

      const targetYaw = p.facing === 1 ? 0 : Math.PI;
      p.visualFacingAngle = THREE.MathUtils.damp(p.visualFacingAngle, targetYaw, 18, dt);
      this.playerRig.bodyPivot.rotation.y = p.visualFacingAngle;

      const sizeScale = p.power === 'small' ? 0.92 : 1.32;
      this.playerRig.bodyPivot.scale.set(sizeScale * p.squashX, sizeScale * p.squashY, sizeScale);

      // Articulated run stride + arm swing + dynamic flowing scarf wave!
      const speedNorm = Math.min(1, Math.abs(p.vx) / PLAYER_RUN_SPEED);
      if (p.onGround && speedNorm > 0.08) {
        p.runCycle += dt * (10 + speedNorm * 8);
        const swing = Math.sin(p.runCycle) * 0.72 * speedNorm;
        this.playerRig.leftLeg.rotation.z = swing;
        this.playerRig.rightLeg.rotation.z = -swing;
        this.playerRig.leftArm.rotation.z = -swing * 0.85;
        this.playerRig.rightArm.rotation.z = swing * 0.85;
        this.playerRig.bodyPivot.rotation.z = -0.1 * speedNorm;
      } else if (!p.onGround) {
        this.playerRig.leftLeg.rotation.z = 0.45;
        this.playerRig.rightLeg.rotation.z = -0.35;
        this.playerRig.leftArm.rotation.z = 0.7;
        this.playerRig.rightArm.rotation.z = -0.5;
        this.playerRig.bodyPivot.rotation.z = -0.06;
      } else {
        this.playerRig.leftLeg.rotation.z = THREE.MathUtils.damp(this.playerRig.leftLeg.rotation.z, 0, 14, dt);
        this.playerRig.rightLeg.rotation.z = THREE.MathUtils.damp(this.playerRig.rightLeg.rotation.z, 0, 14, dt);
        this.playerRig.leftArm.rotation.z = THREE.MathUtils.damp(this.playerRig.leftArm.rotation.z, 0, 14, dt);
        this.playerRig.rightArm.rotation.z = THREE.MathUtils.damp(this.playerRig.rightArm.rotation.z, 0, 14, dt);
        this.playerRig.bodyPivot.rotation.z = THREE.MathUtils.damp(this.playerRig.bodyPivot.rotation.z, 0, 14, dt);
      }

      // Flowing scarf wave
      const waveFreq = speedNorm > 0.1 ? 16 : 6;
      this.playerRig.scarf1.rotation.z = Math.sin(t * waveFreq) * 0.16;
      this.playerRig.scarf2.rotation.z = Math.sin(t * waveFreq - 1.1) * 0.24;
      this.playerRig.scarf3.rotation.z = Math.sin(t * waveFreq - 2.2) * 0.34;
      this.playerRig.setPowerLook(p.power, p.starTimer > 0, t);

      // Ray-drop style fast ground contact shadow directly below player!
      const footCol = Math.floor((p.x + p.w / 2) / TILE_SIZE);
      const startRow = Math.max(0, Math.floor((p.y + p.h) / TILE_SIZE));
      let shadowY = -999;
      for (let r = startRow; r < LEVEL_ROWS; r += 1) {
        const tk = this.getTileAt(footCol, r);
        if (this.isSolid(tk) || tk === 18) {
          shadowY = LEVEL_ROWS - r + 0.02;
          break;
        }
      }
      if (shadowY > -100) {
        this.playerShadow.visible = true;
        this.playerShadow.position.set(worldX, shadowY, 0);
        const dist = Math.max(0, worldY - shadowY);
        const s = Math.max(0.35, 1.0 - dist * 0.11);
        this.playerShadow.scale.setScalar(s * (p.power === 'small' ? 0.85 : 1.15));
      } else {
        this.playerShadow.visible = false;
      }
    }

    // 2. Dynamic bumped brick / ? block bounce
    for (const [key, mesh] of this.tileMeshMap) {
      const r = Math.floor(key / this.level.cols);
      const bump = this.blockBumps.get(key) ?? 0;
      mesh.position.y = LEVEL_ROWS - r - 0.5 + bump;
    }

    // 3. Spin coins & Bintang Emas
    for (const c of this.coins) {
      if (c.collected) continue;
      const m = this.coinMeshes.get(c.id);
      if (!m) continue;
      m.rotation.y = t * (c.isStarCoin ? 2.6 : 3.4) + c.id * 0.35;
      m.position.y = LEVEL_ROWS - c.y / TILE_SIZE - 0.5 + Math.sin(t * 4 + c.id) * 0.1;
    }

    // 4. Moving platforms
    for (let i = 0; i < this.platforms.length; i += 1) {
      const mp = this.platforms[i];
      const m = this.platformMeshes[i];
      if (!m) continue;
      m.position.set(pxToWorldX(mp.x + mp.w / 2), pxCenterToWorldY(mp.y + mp.h / 2), 0);
    }

    // 5. Crumbling blocks
    for (let i = 0; i < this.crumbles.length; i += 1) {
      const cb = this.crumbles[i];
      const m = this.crumbleMeshes[i];
      if (!m) continue;
      m.visible = cb.state !== 'fallen';
      if (cb.state === 'shaking') {
        m.position.x = cb.col + 0.5 + (Math.random() - 0.5) * 0.12;
        (m.material as THREE.MeshStandardMaterial).color.setHex(0xef4444);
      } else {
        m.position.x = cb.col + 0.5;
        (m.material as THREE.MeshStandardMaterial).color.set(this.season.stoneBase);
      }
    }

    // 6. Power-ups & Fireballs
    for (const it of this.powerUps) {
      it.mesh.position.set(pxToWorldX(it.x + 8), pxBottomToWorldY(it.y + 16), 0);
      it.mesh.rotation.y = t * 2.5;
    }
    for (const fb of this.fireballs) {
      fb.mesh.position.set(pxToWorldX(fb.x + 3), pxCenterToWorldY(fb.y + 3), 0);
    }

    // 7. Enemies
    for (const e of this.enemies) {
      const wx = pxToWorldX(e.x + e.w / 2);
      const wy = pxBottomToWorldY(e.y + e.h);
      e.rig.group.position.set(wx, wy, 0);
      e.rig.body.rotation.y = e.vx >= 0 ? 0 : Math.PI;

      if (e.state === 'squished') {
        e.rig.body.scale.set(1.25, 0.35, 1.2);
      } else if (e.kind === 'turtle' && (e.state === 'shell' || e.state === 'slide')) {
        e.rig.body.scale.set(0.95, 0.65, 0.95);
        if (e.state === 'slide') e.rig.body.rotation.y = t * 18;
      } else {
        e.rig.body.scale.set(1, 1 + Math.sin(t * 7 + e.phase) * 0.05, 1);
      }

      if (e.rig.wingL && e.rig.wingR) {
        const flap = Math.sin(t * 16 + e.phase) * 0.55;
        e.rig.wingL.rotation.x = flap;
        e.rig.wingR.rotation.x = -flap;
      }
      if (e.rig.hpBar) {
        const ratio = Math.max(0.05, e.hp / e.maxHp);
        e.rig.hpBar.scale.x = ratio;
      }
    }

    // 8. Finish Flag slide
    if (this.flagMesh) {
      this.flagMesh.position.y = 6.8 - p.flagProgress * 5.2;
    }

    // 9. Drift clouds gently
    for (let i = 0; i < this.cloudGroups.length; i += 1) {
      const c = this.cloudGroups[i];
      c.position.x -= dt * (0.25 + (i % 3) * 0.12);
      if (c.position.x < -12) c.position.x = this.level.cols + 12;
    }

    // 10. Particles & popups
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.vy -= pt.gravity * dt;
      pt.mesh.rotation.x += dt * 7;
      pt.mesh.rotation.y += dt * 5;
      const sc = Math.max(0.01, pt.life / pt.maxLife);
      pt.mesh.scale.setScalar(sc);
      if (pt.life <= 0) this.worldGroup.remove(pt.mesh);
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);

    for (const pop of this.popups) {
      pop.life -= dt;
      pop.sprite.position.y += pop.vy * dt;
      pop.sprite.material.opacity = Math.max(0, Math.min(1, pop.life / 0.9));
      if (pop.life <= 0) {
        this.worldGroup.remove(pop.sprite);
        pop.sprite.material.map?.dispose();
        pop.sprite.material.dispose();
      }
    }
    this.popups = this.popups.filter((pop) => pop.life > 0);

    // 11. Weather particles follow camera corridor
    if (this.weatherPoints && this.weatherPositions) {
      const arr = this.weatherPositions;
      const isEmbers = this.season.weatherType === 'embers';
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += Math.sin(t * 1.5 + i) * dt * 0.7;
        arr[i + 1] += (isEmbers ? 2.2 : -2.6) * dt;
        if (arr[i + 1] < 0) arr[i + 1] = 17;
        if (arr[i + 1] > 18) arr[i + 1] = 1;
        if (arr[i] < this.camXWorld - 22) arr[i] = this.camXWorld + 22;
        if (arr[i] > this.camXWorld + 22) arr[i] = this.camXWorld - 22;
      }
      this.weatherPoints.geometry.attributes.position.needsUpdate = true;
    }

    // 12. Smooth damped 3D Camera + Key Light shadow frustum follow!
    if (!this.demoMode) {
      const lookAhead = p.facing * (this.orientation === 'landscape' ? 3.2 : 1.8);
      const targetX = THREE.MathUtils.clamp(
        pxToWorldX(p.x) + lookAhead,
        5.5,
        Math.max(6, this.level.cols - 5.5),
      );
      this.camXWorld = THREE.MathUtils.damp(this.camXWorld, targetX, 6.2, dt);
      const targetY = THREE.MathUtils.clamp(pxBottomToWorldY(p.y) + 2.8, 6.6, 11.5);
      this.camYWorld = THREE.MathUtils.damp(this.camYWorld, targetY, 4.5, dt);
    } else {
      this.camYWorld = 7.6;
    }

    const sx = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;
    const sy = this.shakeTimer > 0 ? (Math.random() - 0.5) * this.shakeIntensity : 0;

    _camTarget.set(this.camXWorld + sx, this.camYWorld + 1.4 + sy, this.camZWorld);
    _lookAt.set(this.camXWorld + sx * 0.4, this.camYWorld - 0.8 + sy * 0.4, 0);
    this.camera.position.copy(_camTarget);
    this.camera.lookAt(_lookAt);

    // Keep shadow frustum tightly centered on active gameplay!
    this.keyLight.position.set(this.camXWorld + 12, 24, 15);
    this.keyLight.target.position.set(this.camXWorld, 4, 0);
    this.keyLight.target.updateMatrixWorld();

    // Suppress unused helper warnings cleanly
    void _mat4;
    void _vec3;
    void _quat;
    void _scale;
  }
}
