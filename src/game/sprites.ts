import type { SeasonPalette } from './seasons';
import type { EnemyKind, PowerState, TileKind } from './types';

// Helper to draw crisp pixel-aligned rectangles
function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  vw: number,
  vh: number,
  camX: number,
  time: number,
  season: SeasonPalette,
) {
  // Multi-stop seasonal sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, vh);
  grad.addColorStop(0, season.skyTop);
  grad.addColorStop(0.55, season.skyMid);
  grad.addColorStop(1, season.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, vw, vh);

  // Retro sun / moon glow
  const sunX = vw * 0.78 - ((camX * 0.02) % (vw * 0.25));
  const sunY = vh * 0.22;
  ctx.fillStyle = season.sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();
  px(ctx, sunX - 16, sunY - 16, 32, 32, season.sunColor);
  px(ctx, sunX - 20, sunY - 12, 4, 24, season.sunColor);
  px(ctx, sunX + 16, sunY - 12, 4, 24, season.sunColor);
  px(ctx, sunX - 12, sunY - 20, 24, 4, season.sunColor);
  px(ctx, sunX - 12, sunY + 16, 24, 4, season.sunColor);

  // Stars for dark seasons (Gugur twilight, Dingin night, Badai storm)
  if (season.isDark) {
    ctx.fillStyle = season.id === 'badai' ? '#fca5a5' : '#f8fafc';
    for (let i = 0; i < 24; i += 1) {
      const sx = ((i * 73 + Math.floor(camX * -0.04)) % vw + vw) % vw;
      const sy = (i * 29) % Math.floor(vh * 0.48);
      const twinkle = Math.sin(time * 3 + i) > 0.2 ? 2 : 1;
      ctx.fillRect(Math.floor(sx), Math.floor(sy), twinkle, twinkle);
    }
  }

  // Pixel clouds (parallax 0.14)
  const cloudSpacing = 120;
  const cloudOffset = ((camX * 0.14 + time * 6) % cloudSpacing);
  const cloudCount = Math.ceil(vw / cloudSpacing) + 2;
  for (let i = -1; i < cloudCount; i += 1) {
    const cx = Math.floor(i * cloudSpacing - cloudOffset);
    const cy = 22 + ((i + 10) % 3) * 18;
    px(ctx, cx, cy + 8, 44, 12, season.cloudShade);
    px(ctx, cx + 2, cy + 6, 40, 11, season.cloudColor);
    px(ctx, cx + 8, cy, 24, 9, season.cloudColor);
    px(ctx, cx + 14, cy - 4, 12, 6, season.cloudColor);
  }

  // Far parallax hills / pyramids / mountains (0.2)
  const farSpan = 160;
  const farShift = ((camX * 0.2) % farSpan);
  const farCount = Math.ceil(vw / farSpan) + 2;
  ctx.fillStyle = season.hillFar;
  for (let i = -1; i < farCount; i += 1) {
    const hx = Math.floor(i * farSpan - farShift);
    const baseY = vh - 32;
    if (season.id === 'panas') {
      // Crisp pixel pyramids
      ctx.beginPath();
      ctx.moveTo(hx, baseY);
      ctx.lineTo(hx + 68, baseY - 76);
      ctx.lineTo(hx + 136, baseY);
      ctx.closePath();
      ctx.fill();
    } else if (season.id === 'dingin' || season.id === 'badai') {
      // Jagged alpine/volcanic peaks
      ctx.beginPath();
      ctx.moveTo(hx - 10, baseY);
      ctx.lineTo(hx + 45, baseY - 82);
      ctx.lineTo(hx + 90, baseY - 40);
      ctx.lineTo(hx + 130, baseY - 94);
      ctx.lineTo(hx + 175, baseY);
      ctx.closePath();
      ctx.fill();
      if (season.id === 'dingin') {
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.moveTo(hx + 30, baseY - 56);
        ctx.lineTo(hx + 45, baseY - 82);
        ctx.lineTo(hx + 60, baseY - 56);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = season.hillFar;
      }
    } else {
      // Rolling hills
      ctx.beginPath();
      ctx.arc(hx + 52, baseY + 12, 66, Math.PI, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(hx + 126, baseY + 18, 48, Math.PI, 0);
      ctx.fill();
    }
  }

  // Near parallax bushes / silhouettes (0.38)
  const nearSpan = 96;
  const nearShift = ((camX * 0.38) % nearSpan);
  const nearCount = Math.ceil(vw / nearSpan) + 2;
  ctx.fillStyle = season.hillNear;
  for (let i = -1; i < nearCount; i += 1) {
    const bx = Math.floor(i * nearSpan - nearShift);
    const by = vh - 26;
    if (season.id === 'panas') {
      // Cactus silhouette
      px(ctx, bx + 20, by - 26, 6, 30, season.hillNear);
      px(ctx, bx + 14, by - 18, 6, 4, season.hillNear);
      px(ctx, bx + 14, by - 24, 4, 8, season.hillNear);
      px(ctx, bx + 26, by - 15, 6, 4, season.hillNear);
      px(ctx, bx + 28, by - 22, 4, 9, season.hillNear);
    } else {
      px(ctx, bx, by - 10, 44, 34, season.hillNear);
      px(ctx, bx + 6, by - 18, 32, 12, season.hillNear);
      px(ctx, bx + 12, by - 24, 20, 8, season.hillNear);
    }
  }

  // Subtle seasonal horizon mist
  const mistGrad = ctx.createLinearGradient(0, vh - 40, 0, vh);
  mistGrad.addColorStop(0, 'rgba(0,0,0,0)');
  mistGrad.addColorStop(1, season.isDark ? 'rgba(2,6,23,0.42)' : 'rgba(255,255,255,0.16)');
  ctx.fillStyle = mistGrad;
  ctx.fillRect(0, vh - 40, vw, 40);
}

export function drawTile(
  ctx: CanvasRenderingContext2D,
  kind: TileKind,
  x: number,
  y: number,
  time: number,
  season: SeasonPalette,
  bumpOffset = 0,
) {
  const s = 16;
  const dy = y - bumpOffset;

  switch (kind) {
    case 1: // Ground fill
      px(ctx, x, y, s, s, season.groundFill);
      px(ctx, x + 2, y + 3, 3, 3, season.groundDark);
      px(ctx, x + 10, y + 9, 4, 3, season.groundDark);
      px(ctx, x + 6, y + 12, 3, 2, season.groundSpeck);
      px(ctx, x + 11, y + 2, 2, 2, season.groundSpeck);
      break;

    case 2: // Ground top (grass/sand/leaves/snow/basalt)
      px(ctx, x, y, s, s, season.groundFill);
      px(ctx, x + 3, y + 9, 3, 4, season.groundDark);
      px(ctx, x + 11, y + 10, 3, 3, season.groundDark);
      px(ctx, x, y, s, 6, season.topColor);
      px(ctx, x, y, s, 2, season.topHighlight);
      px(ctx, x, y + 5, s, 2, season.topShade);
      // Tuft overhang pixels
      px(ctx, x + 2, y + 7, 3, 2, season.topColor);
      px(ctx, x + 9, y + 7, 4, 2, season.topColor);
      break;

    case 3: // Breakable brick
      px(ctx, x, dy, s, s, season.brickDark);
      px(ctx, x + 1, dy + 1, 6, 6, season.brickBase);
      px(ctx, x + 9, dy + 1, 6, 6, season.brickBase);
      px(ctx, x + 1, dy + 9, 10, 6, season.brickBase);
      px(ctx, x + 13, dy + 9, 2, 6, season.brickBase);
      px(ctx, x + 1, dy + 1, 6, 1, season.brickLight);
      px(ctx, x + 9, dy + 1, 6, 1, season.brickLight);
      px(ctx, x + 1, dy + 9, 10, 1, season.brickLight);
      break;

    case 4: // Question block (coin)
    case 5: // Question block (power-up)
    case 16: // Question block (starman)
    case 17: { // Question block (multi-coin)
      const pulse = Math.sin(time * 6) > 0;
      const body = pulse ? '#f59e0b' : '#eab308';
      const shine = pulse ? '#fef08a' : '#fde047';
      px(ctx, x, dy, s, s, '#78350f');
      px(ctx, x + 1, dy + 1, s - 2, s - 2, body);
      px(ctx, x + 1, dy + 1, s - 2, 2, shine);
      px(ctx, x + 2, dy + 2, 2, 2, '#92400e');
      px(ctx, x + 12, dy + 2, 2, 2, '#92400e');
      px(ctx, x + 2, dy + 12, 2, 2, '#92400e');
      px(ctx, x + 12, dy + 12, 2, 2, '#92400e');
      // Question mark pixel glyph
      const qColor = kind === 5 ? '#fef2f2' : kind === 16 ? '#e0f2fe' : '#451a03';
      px(ctx, x + 5, dy + 3, 6, 2, qColor);
      px(ctx, x + 9, dy + 5, 2, 3, qColor);
      px(ctx, x + 6, dy + 7, 4, 2, qColor);
      px(ctx, x + 7, dy + 11, 2, 2, qColor);
      break;
    }

    case 6: // Used block
      px(ctx, x, dy, s, s, '#1e293b');
      px(ctx, x + 1, dy + 1, s - 2, s - 2, '#64748b');
      px(ctx, x + 2, dy + 2, 12, 1, '#94a3b8');
      px(ctx, x + 2, dy + 2, 2, 2, '#334155');
      px(ctx, x + 12, dy + 2, 2, 2, '#334155');
      px(ctx, x + 2, dy + 12, 2, 2, '#334155');
      px(ctx, x + 12, dy + 12, 2, 2, '#334155');
      break;

    case 7: // Solid stone/staircase block
      px(ctx, x, y, s, s, season.stoneDark);
      px(ctx, x + 1, y + 1, s - 2, s - 2, season.stoneBase);
      px(ctx, x + 1, y + 1, s - 2, 2, season.stoneLight);
      px(ctx, x + 1, y + 1, 2, s - 2, season.stoneLight);
      px(ctx, x + 4, y + 4, 8, 8, season.stoneDark);
      px(ctx, x + 5, y + 5, 6, 6, season.stoneBase);
      break;

    case 8: // Pipe top-left
      px(ctx, x, y, s, s, season.pipeDark);
      px(ctx, x + 1, y + 1, s - 1, 13, season.pipeMid);
      px(ctx, x + 3, y + 2, 4, 11, season.pipeLight);
      px(ctx, x + 1, y + 1, s - 1, 2, season.pipeLight);
      break;

    case 9: // Pipe top-right
      px(ctx, x, y, s, s, season.pipeDark);
      px(ctx, x, y + 1, s - 1, 13, season.pipeMid);
      px(ctx, x + 11, y + 1, 4, 13, season.pipeDark);
      px(ctx, x, y + 1, s - 2, 2, season.pipeLight);
      break;

    case 10: // Pipe body-left
      px(ctx, x + 1, y, s - 1, s, season.pipeDark);
      px(ctx, x + 2, y, s - 2, s, season.pipeMid);
      px(ctx, x + 4, y, 4, s, season.pipeLight);
      break;

    case 11: // Pipe body-right
      px(ctx, x, y, s - 1, s, season.pipeDark);
      px(ctx, x, y, s - 2, s, season.pipeMid);
      px(ctx, x + 10, y, 4, s, season.pipeDark);
      break;

    case 12: // Slippery ice block
      px(ctx, x, y, s, s, '#0284c7');
      px(ctx, x + 1, y + 1, s - 2, s - 2, '#7dd3fc');
      px(ctx, x + 2, y + 2, 6, 2, '#f0f9ff');
      px(ctx, x + 3, y + 6, 3, 2, '#e0f2fe');
      px(ctx, x + 9, y + 10, 4, 2, '#38bdf8');
      break;

    case 13: { // Hazard lava/water wave surface
      const wave = Math.sin(time * 5 + x * 0.15) * 1.5;
      px(ctx, x, y + 4 + wave, s, s - 4, season.hazardCore);
      px(ctx, x, y + 2 + wave, s, 3, season.hazardTop);
      px(ctx, x + 3, y + 1 + wave, 4, 2, '#fef9c3');
      break;
    }

    case 14: // Hazard deep body
      px(ctx, x, y, s, s, season.hazardCore);
      px(ctx, x + 3, y + 6, 4, 2, season.hazardTop);
      break;

    case 15: // Spring bounce pad
      px(ctx, x + 2, y + 10, 12, 6, '#334155');
      px(ctx, x + 4, y + 6, 8, 5, '#94a3b8');
      px(ctx, x + 1, y + 3, 14, 5, '#dc2626');
      px(ctx, x + 2, y + 3, 12, 2, '#fca5a5');
      break;

    case 18: // One-way wooden/cloud ledge
      px(ctx, x, y, s, 7, '#78350f');
      px(ctx, x, y + 1, s, 4, '#d97706');
      px(ctx, x + 1, y + 1, s - 2, 1, '#fde68a');
      px(ctx, x + 2, y + 6, 2, 3, '#451a03');
      px(ctx, x + 12, y + 6, 2, 3, '#451a03');
      break;

    default:
      break;
  }
}

export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  facing: 1 | -1,
  power: PowerState,
  onGround: boolean,
  vx: number,
  time: number,
  invulnTimer: number,
  starTimer: number,
  squashX = 1,
  squashY = 1,
) {
  if (invulnTimer > 0 && Math.floor(invulnTimer * 18) % 2 === 0) return;

  ctx.save();
  const cx = x + w / 2;
  const bottomY = y + h;
  ctx.translate(Math.round(cx), Math.round(bottomY));
  ctx.scale(facing * squashX, squashY);

  // Original hero: Bima si Pendekar Caping (conical woven bamboo hat + flowing scarf + martial tunic)
  let capingMain = '#f5d061';
  let capingLight = '#fef08a';
  let capingDark = '#a16207';
  let capingTrim = '#78350f';
  let tunic = '#f8fafc';
  let tunicShade = '#cbd5e1';
  let sash = '#0d9488';
  let scarf = '#14b8a6';
  let scarfLight = '#5eead4';
  let pants = '#1e293b';
  let hair = '#0f172a';
  let skin = '#f1c27d';

  if (power === 'fire') {
    capingMain = '#ea580c';
    capingLight = '#fde047';
    capingDark = '#9a3412';
    capingTrim = '#450a0a';
    tunic = '#1e1b2e';
    tunicShade = '#334155';
    sash = '#facc15';
    scarf = '#f97316';
    scarfLight = '#fde047';
    pants = '#0f172a';
  } else if (power === 'big') {
    capingTrim = '#d97706';
    sash = '#eab308';
    scarf = '#0ea5e9';
    scarfLight = '#bae6fd';
  }

  if (starTimer > 0) {
    const colors = ['#facc15', '#38bdf8', '#4ade80', '#f472b6', '#fb923c'];
    const cIdx = Math.floor(time * 20) % colors.length;
    capingMain = colors[cIdx];
    capingLight = '#ffffff';
    scarf = colors[(cIdx + 1) % colors.length];
    scarfLight = '#fef08a';
    sash = colors[(cIdx + 2) % colors.length];
    tunic = '#ffffff';
    skin = '#fef08a';
  }

  const isMoving = Math.abs(vx) > 8;
  const runFrame = isMoving && onGround ? Math.floor(time * 14) % 3 : 0;
  const wave1 = Math.sin(time * (isMoving ? 20 : 8)) * 1.6;
  const wave2 = Math.sin(time * (isMoving ? 20 : 8) - 1.2) * 2.2;

  if (power === 'small') {
    // Crisp 12x16 Pendekar Caping (small)
    const legShift = !onGround ? 1 : runFrame === 1 ? 2 : runFrame === 2 ? -2 : 0;
    // Flowing scarf behind
    px(ctx, -9, -10 + wave1, 5, 2, scarf);
    px(ctx, -12, -9 + wave2, 4, 2, scarfLight);
    // Agile boots/sandals
    px(ctx, -5 + legShift, -2, 4, 2, '#5c3a00');
    px(ctx, 1 - legShift, -2, 4, 2, '#5c3a00');
    // Dark trousers
    px(ctx, -4, -5, 8, 3, pants);
    // Martial tunic + golden/teal sash
    px(ctx, -5, -10, 10, 5, tunic);
    px(ctx, -5, -10, 2, 5, tunicShade);
    px(ctx, -5, -6, 10, 2, sash);
    // Clean face (NO mustache!)
    px(ctx, -3, -13, 8, 4, skin);
    px(ctx, -4, -13, 2, 3, hair); // Hair tuft
    px(ctx, 2, -12, 2, 2, '#0f172a'); // Expressive eye
    px(ctx, 3, -12, 1, 1, '#ffffff'); // Eye shine
    // Scarf collar
    px(ctx, -5, -10, 10, 2, scarf);
    // Iconic wide conical bamboo Caping hat
    px(ctx, -8, -14, 16, 2, capingTrim);
    px(ctx, -7, -15, 14, 2, capingDark);
    px(ctx, -5, -17, 10, 2, capingMain);
    px(ctx, -3, -18, 6, 2, capingLight);
    px(ctx, -1, -19, 2, 1, capingTrim);
  } else {
    // Tall 14x26 Pendekar Caping (big/fire warrior)
    const legShift = !onGround ? 2 : runFrame === 1 ? 3 : runFrame === 2 ? -3 : 0;
    // Longer fluttering scarf-cape trailing behind
    px(ctx, -11, -16 + wave1, 6, 3, scarf);
    px(ctx, -16, -15 + wave2, 6, 2, scarfLight);
    px(ctx, -19, -13 + wave2, 4, 2, scarf);
    // Sandals & ankle wraps
    px(ctx, -6 + legShift, -3, 5, 3, '#5c3a00');
    px(ctx, 1 - legShift, -3, 5, 3, '#5c3a00');
    px(ctx, -5 + legShift, -4, 4, 1, '#e2e8f0');
    px(ctx, 1 - legShift, -4, 4, 1, '#e2e8f0');
    // Dark martial trousers
    px(ctx, -5, -10, 10, 6, pants);
    px(ctx, -1, -7, 2, 3, '#020617');
    // Layered martial tunic + arm bracer
    px(ctx, -6, -17, 12, 8, tunic);
    px(ctx, -6, -17, 2, 8, tunicShade);
    px(ctx, -6, -11, 12, 2, sash);
    px(ctx, 0, -10, 3, 4, sash); // Hanging sash knot
    px(ctx, 5, -15, 3, 3, scarf); // Wrist bracer
    px(ctx, 6, -14, 2, 2, skin); // Hand
    // Clean youthful face (NO mustache!)
    px(ctx, -4, -22, 9, 5, skin);
    px(ctx, -6, -22, 3, 4, hair); // Flowing hair back
    px(ctx, 2, -21, 2, 2, '#0f172a'); // Eye
    px(ctx, 3, -21, 1, 1, '#ffffff'); // Eye shine
    // Scarf collar wrap
    px(ctx, -6, -17, 12, 2, scarf);
    px(ctx, -5, -16, 10, 1, scarfLight);
    // Grand conical woven bamboo Caping hat
    px(ctx, -10, -23, 20, 2, capingTrim);
    px(ctx, -9, -24, 18, 2, capingDark);
    px(ctx, -6, -26, 12, 2, capingMain);
    px(ctx, -4, -28, 8, 2, capingLight);
    px(ctx, -2, -29, 4, 1, capingTrim);
    px(ctx, -1, -30, 2, 1, '#fef08a'); // Golden finial tip
  }

  ctx.restore();
}

export function drawEnemy(
  ctx: CanvasRenderingContext2D,
  kind: EnemyKind,
  x: number,
  y: number,
  w: number,
  h: number,
  vx: number,
  time: number,
  state: 'walk' | 'shell' | 'slide' | 'squished',
  hp = 1,
  maxHp = 1,
) {
  ctx.save();
  const cx = x + w / 2;
  const facing = vx >= 0 ? 1 : -1;

  if (state === 'squished') {
    px(ctx, x, y + h - 6, w, 6, '#312e81');
    px(ctx, x + 2, y + h - 4, w - 4, 2, '#a5b4fc');
    ctx.restore();
    return;
  }

  const walkTick = Math.floor(time * 8) % 2;

  switch (kind) {
    case 'slime': {
      // Original indigo jelly slime blob with cute bouncy squish
      const squish = walkTick ? 1 : 0;
      px(ctx, x + 2, y + 3 + squish, w - 4, 11 - squish, '#4338ca');
      px(ctx, x + 1, y + 6 + squish, w - 2, 8 - squish, '#6366f1');
      px(ctx, x + 4, y + 4 + squish, 4, 2, '#c7d2fe'); // Jelly gloss
      px(ctx, x + 1, y + 12, w - 2, 4, '#312e81'); // Base shadow
      // Glowing amber eyes
      px(ctx, x + 4, y + 8 + squish, 2, 3, '#fef08a');
      px(ctx, x + 10, y + 8 + squish, 2, 3, '#fef08a');
      px(ctx, x + 5, y + 9 + squish, 1, 2, '#0f172a');
      px(ctx, x + 11, y + 9 + squish, 1, 2, '#0f172a');
      break;
    }

    case 'turtle': {
      // Original armored bronze-violet rolling beetle/armadillo
      ctx.translate(Math.round(cx), Math.round(y + h));
      ctx.scale(facing, 1);
      if (state === 'shell' || state === 'slide') {
        const spin = state === 'slide' ? Math.floor(time * 18) % 2 : 0;
        px(ctx, -7, -12, 14, 12, '#3b0764');
        px(ctx, -6, -11, 12, 9, spin ? '#a855f7' : '#7e22ce');
        px(ctx, -5, -7, 10, 2, '#facc15');
        px(ctx, -4, -10, 8, 2, '#e9d5ff');
      } else {
        // Segmented bronze-violet carapace
        px(ctx, -7, -13, 12, 10, '#6b21a8');
        px(ctx, -6, -12, 10, 6, '#9333ea');
        px(ctx, -6, -8, 10, 2, '#facc15');
        // Snout/head
        px(ctx, 2, -13, 6, 7, '#d97706');
        px(ctx, 5, -12, 2, 2, '#fef08a');
        px(ctx, 6, -12, 1, 2, '#0f172a');
        // Claw feet
        px(ctx, -6 + walkTick * 2, -3, 4, 3, '#451a03');
        px(ctx, 1 - walkTick * 2, -3, 4, 3, '#451a03');
      }
      break;
    }

    case 'flyer': {
      const flap = Math.sin(time * 16) * 4;
      px(ctx, x + 2, y + 4, w - 4, 9, '#7e22ce');
      px(ctx, x + 4, y + 2, w - 8, 3, '#c084fc');
      // Wings
      px(ctx, x - 4, y + 2 + flap, 7, 4, '#f8fafc');
      px(ctx, x + w - 3, y + 2 + flap, 7, 4, '#f8fafc');
      // Eyes
      px(ctx, x + 4, y + 6, 2, 2, '#fef08a');
      px(ctx, x + 10, y + 6, 2, 2, '#fef08a');
      break;
    }

    case 'hopper': {
      px(ctx, x + 1, y + 3, w - 2, h - 5, '#0f766e');
      px(ctx, x + 3, y + 1, w - 6, 4, '#2dd4bf');
      px(ctx, x + 3, y + 5, 3, 3, '#fef08a');
      px(ctx, x + 10, y + 5, 3, 3, '#fef08a');
      px(ctx, x + 4, y + 6, 1, 2, '#0f172a');
      px(ctx, x + 11, y + 6, 1, 2, '#0f172a');
      px(ctx, x, y + h - 4, 5, 4, '#115e59');
      px(ctx, x + w - 5, y + h - 4, 5, 4, '#115e59');
      break;
    }

    case 'lavaorb': {
      const glow = Math.sin(time * 14) > 0;
      px(ctx, x + 2, y + 1, w - 4, h - 2, '#dc2626');
      px(ctx, x + 3, y + 3, w - 6, h - 6, glow ? '#fde047' : '#fb923c');
      px(ctx, x + 5, y + 5, 2, 2, '#0f172a');
      px(ctx, x + 9, y + 5, 2, 2, '#0f172a');
      break;
    }

    case 'spiker': {
      // Spiked armored beetle (danger from top!)
      px(ctx, x + 1, y + 6, w - 2, h - 6, '#991b1b');
      px(ctx, x + 2, y + 8, w - 4, 4, '#ef4444');
      // Sharp white spikes on top
      px(ctx, x + 2, y + 2, 3, 5, '#f8fafc');
      px(ctx, x + 7, y, 3, 7, '#f8fafc');
      px(ctx, x + 12, y + 2, 3, 5, '#f8fafc');
      px(ctx, x + 4, y + 11, 2, 2, '#fef08a');
      px(ctx, x + 10, y + 11, 2, 2, '#fef08a');
      break;
    }

    case 'boss': {
      ctx.translate(Math.round(cx), Math.round(y + h));
      ctx.scale(facing, 1);
      // Heavy armored guardian boss
      px(ctx, -15, -28, 30, 22, '#3f3f46');
      px(ctx, -13, -26, 26, 16, '#991b1b');
      // Golden spikes & crown
      px(ctx, -12, -32, 4, 6, '#facc15');
      px(ctx, -2, -34, 5, 8, '#facc15');
      px(ctx, 8, -32, 4, 6, '#facc15');
      // Fierce eyes
      px(ctx, 2, -22, 6, 4, '#fef08a');
      px(ctx, 5, -21, 3, 3, '#0f172a');
      // Legs
      px(ctx, -12 + walkTick * 3, -6, 8, 6, '#18181b');
      px(ctx, 4 - walkTick * 3, -6, 8, 6, '#18181b');
      ctx.restore();

      // Boss HP bar cleanly above head
      if (maxHp > 1) {
        const bw = 34;
        const bx = x + w / 2 - bw / 2;
        const by = y - 12;
        px(ctx, bx - 1, by - 1, bw + 2, 6, '#0f172a');
        px(ctx, bx, by, bw, 4, '#334155');
        px(ctx, bx, by, Math.max(2, (hp / maxHp) * bw), 4, '#ef4444');
      }
      return;
    }
  }

  ctx.restore();
}

export function drawCoin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  isStarCoin = false,
) {
  const bob = Math.sin(time * 5 + x * 0.1) * 1.5;
  const spin = Math.abs(Math.cos(time * 6 + x * 0.05));
  if (isStarCoin) {
    // Larger radiant gold star coin (Bintang Emas)
    const cw = Math.max(5, Math.round(14 * spin));
    const cx = Math.round(x + 8 - cw / 2);
    const cy = Math.round(y + 1 + bob);
    px(ctx, cx - 1, cy - 1, cw + 2, 16, '#92400e');
    px(ctx, cx, cy, cw, 14, '#facc15');
    if (cw >= 8) {
      px(ctx, cx + 2, cy + 2, cw - 4, 10, '#fef08a');
      px(ctx, cx + Math.floor(cw / 2) - 1, cy + 4, 2, 6, '#f59e0b');
    }
    return;
  }
  const cw = Math.max(3, Math.round(10 * spin));
  const cx = Math.round(x + 8 - cw / 2);
  const cy = Math.round(y + 3 + bob);
  px(ctx, cx - 1, cy - 1, cw + 2, 12, '#78350f');
  px(ctx, cx, cy, cw, 10, '#facc15');
  if (cw >= 6) {
    px(ctx, cx + 2, cy + 2, 2, 6, '#fef9c3');
  }
}

export function drawPowerUp(
  ctx: CanvasRenderingContext2D,
  kind: 'mushroom' | 'flower' | 'star',
  x: number,
  y: number,
  time: number,
) {
  if (kind === 'mushroom') {
    // Original glowing emerald energy elixir flask
    px(ctx, x + 5, y, 6, 3, '#d97706'); // Cork stopper
    px(ctx, x + 4, y + 3, 8, 2, '#f8fafc'); // Bottle rim
    px(ctx, x + 5, y + 5, 6, 2, '#94a3b8'); // Bottle neck
    px(ctx, x + 2, y + 7, 12, 8, '#0f766e'); // Dark flask outline
    px(ctx, x + 3, y + 8, 10, 6, '#14b8a6'); // Glowing elixir
    px(ctx, x + 4, y + 9, 8, 2, '#99f6e4'); // Shimmer top
    px(ctx, x + 4, y + 11, 2, 2, '#f0fdfa'); // Glass shine
    px(ctx, x + 3, y + 14, 10, 2, '#115e59');
  } else if (kind === 'flower') {
    px(ctx, x + 7, y + 9, 2, 7, '#16a34a');
    px(ctx, x + 4, y + 12, 3, 3, '#4ade80');
    px(ctx, x + 9, y + 12, 3, 3, '#4ade80');
    const c = Math.floor(time * 12) % 2 === 0 ? '#f97316' : '#facc15';
    px(ctx, x + 2, y + 2, 12, 8, c);
    px(ctx, x + 4, y + 4, 8, 4, '#fef08a');
    px(ctx, x + 6, y + 5, 1, 2, '#0f172a');
    px(ctx, x + 9, y + 5, 1, 2, '#0f172a');
  } else {
    const c = ['#facc15', '#38bdf8', '#f472b6', '#4ade80'][Math.floor(time * 14) % 4];
    px(ctx, x + 6, y, 4, 4, c);
    px(ctx, x + 1, y + 4, 14, 5, c);
    px(ctx, x + 3, y + 9, 10, 4, c);
    px(ctx, x + 2, y + 13, 4, 3, c);
    px(ctx, x + 10, y + 13, 4, 3, c);
    px(ctx, x + 5, y + 5, 2, 3, '#0f172a');
    px(ctx, x + 9, y + 5, 2, 3, '#0f172a');
  }
}

export function drawFlagpoleAndCastle(
  ctx: CanvasRenderingContext2D,
  flagX: number,
  groundY: number,
  flagProgress: number, // 0 top .. 1 bottom
  season: SeasonPalette,
) {
  const poleTop = groundY - 128;
  // Pole shaft
  px(ctx, flagX + 6, poleTop, 4, 128, '#e2e8f0');
  px(ctx, flagX + 8, poleTop, 2, 128, '#94a3b8');
  // Golden finial orb
  px(ctx, flagX + 4, poleTop - 8, 8, 8, '#facc15');
  px(ctx, flagX + 5, poleTop - 7, 3, 3, '#fef9c3');
  // Flag banner
  const fy = poleTop + 4 + flagProgress * 92;
  px(ctx, flagX - 18, fy, 24, 14, season.accentHex);
  px(ctx, flagX - 16, fy + 2, 20, 10, '#f8fafc');
  px(ctx, flagX - 12, fy + 4, 12, 6, season.accentHex);

  // Retro Castle beyond flagpole
  const cx = flagX + 42;
  const cy = groundY - 64;
  px(ctx, cx, cy + 16, 64, 48, season.stoneBase);
  px(ctx, cx + 14, cy, 36, 20, season.stoneBase);
  // Battlements
  for (let i = 0; i < 4; i += 1) {
    px(ctx, cx + i * 18, cy + 10, 10, 8, season.stoneLight);
  }
  for (let i = 0; i < 3; i += 1) {
    px(ctx, cx + 14 + i * 14, cy - 6, 8, 8, season.stoneLight);
  }
  // Arched castle gate
  px(ctx, cx + 22, groundY - 26, 20, 26, '#0f172a');
  px(ctx, cx + 24, groundY - 30, 16, 6, '#0f172a');
  // Windows
  px(ctx, cx + 18, cy + 26, 6, 8, '#fef08a');
  px(ctx, cx + 40, cy + 26, 6, 8, '#fef08a');
}

export function drawCheckpointFlag(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  reached: boolean,
  time: number,
) {
  px(ctx, x + 6, groundY - 36, 3, 36, '#e2e8f0');
  const wave = Math.sin(time * 8) * 1.5;
  const flagColor = reached ? '#22c55e' : '#ef4444';
  px(ctx, x + 9, groundY - 34 + wave, 14, 10, flagColor);
  px(ctx, x + 11, groundY - 32 + wave, 10, 2, '#f8fafc');
}
