import * as THREE from 'three';
import type { SeasonPalette } from '../game/seasons';

function configureTex(canvas: HTMLCanvasElement, maxAniso: number, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (repeatX > 1 || repeatY > 1) tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export interface SeasonTextureSet {
  groundFill: THREE.CanvasTexture;
  groundTop: THREE.CanvasTexture;
  brick: THREE.CanvasTexture;
  question: THREE.CanvasTexture;
  used: THREE.CanvasTexture;
  stone: THREE.CanvasTexture;
  ice: THREE.CanvasTexture;
  lava: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  capingWeave: THREE.CanvasTexture;
  shadowBlob: THREE.CanvasTexture;
  skyGrad: THREE.CanvasTexture;
  dispose: () => void;
}

export function createSeasonTextures(season: SeasonPalette, maxAniso: number): SeasonTextureSet {
  const list: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    list.push(t);
    return t;
  };

  // 1. Ground Fill (rich soil / sandstone / basalt with subtle pebbles)
  const gfCanvas = document.createElement('canvas');
  gfCanvas.width = 64;
  gfCanvas.height = 64;
  const gfc = gfCanvas.getContext('2d')!;
  gfc.fillStyle = season.groundFill;
  gfc.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 28; i += 1) {
    const x = (i * 19 + 5) % 58;
    const y = (i * 29 + 7) % 58;
    gfc.fillStyle = i % 2 === 0 ? season.groundDark : season.groundSpeck;
    gfc.fillRect(x, y, 6 + (i % 5), 4 + (i % 4));
  }
  gfc.strokeStyle = 'rgba(0,0,0,0.16)';
  gfc.lineWidth = 2;
  gfc.strokeRect(1, 1, 62, 62);
  const groundFill = track(configureTex(gfCanvas, maxAniso));

  // 2. Ground Top Cap (grass / sand / autumn leaves / snow / basalt crust)
  const gtCanvas = document.createElement('canvas');
  gtCanvas.width = 64;
  gtCanvas.height = 64;
  const gtc = gtCanvas.getContext('2d')!;
  gtc.fillStyle = season.groundFill;
  gtc.fillRect(0, 0, 64, 64);
  gtc.fillStyle = season.topColor;
  gtc.fillRect(0, 0, 64, 24);
  gtc.fillStyle = season.topHighlight;
  gtc.fillRect(0, 0, 64, 7);
  gtc.fillStyle = season.topShade;
  gtc.fillRect(0, 22, 64, 5);
  for (let x = 2; x < 64; x += 12) {
    gtc.fillStyle = season.topColor;
    gtc.fillRect(x, 24, 6, 6 + (x % 6));
  }
  for (let i = 0; i < 12; i += 1) {
    gtc.fillStyle = i % 2 === 0 ? season.groundDark : season.groundSpeck;
    gtc.fillRect((i * 17) % 56, 36 + ((i * 11) % 22), 6, 5);
  }
  const groundTop = track(configureTex(gtCanvas, maxAniso));

  // 3. Brick Block
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 64;
  bCanvas.height = 64;
  const bc = bCanvas.getContext('2d')!;
  bc.fillStyle = season.brickDark;
  bc.fillRect(0, 0, 64, 64);
  const drawBrickRect = (x: number, y: number, w: number, h: number) => {
    bc.fillStyle = season.brickBase;
    bc.fillRect(x, y, w, h);
    bc.fillStyle = season.brickLight;
    bc.fillRect(x, y, w, 4);
    bc.fillRect(x, y, 3, h);
  };
  drawBrickRect(2, 2, 28, 17);
  drawBrickRect(34, 2, 28, 17);
  drawBrickRect(2, 23, 14, 17);
  drawBrickRect(20, 23, 28, 17);
  drawBrickRect(52, 23, 10, 17);
  drawBrickRect(2, 44, 28, 18);
  drawBrickRect(34, 44, 28, 18);
  const brick = track(configureTex(bCanvas, maxAniso));

  // 4. Question Block (beveled golden tile with bold emblem)
  const qCanvas = document.createElement('canvas');
  qCanvas.width = 64;
  qCanvas.height = 64;
  const qc = qCanvas.getContext('2d')!;
  qc.fillStyle = '#78350f';
  qc.fillRect(0, 0, 64, 64);
  qc.fillStyle = '#f59e0b';
  qc.fillRect(4, 4, 56, 56);
  qc.fillStyle = '#fde047';
  qc.fillRect(4, 4, 56, 6);
  qc.fillRect(4, 4, 6, 56);
  qc.fillStyle = '#b45309';
  qc.fillRect(4, 54, 56, 6);
  qc.fillRect(54, 4, 6, 56);
  // Corner rivets
  qc.fillStyle = '#78350f';
  qc.fillRect(10, 10, 5, 5);
  qc.fillRect(49, 10, 5, 5);
  qc.fillRect(10, 49, 5, 5);
  qc.fillRect(49, 49, 5, 5);
  // Bold question mark
  qc.fillStyle = '#fef9c3';
  qc.font = 'bold 40px "Plus Jakarta Sans", sans-serif';
  qc.textAlign = 'center';
  qc.textBaseline = 'middle';
  qc.fillText('?', 34, 36);
  qc.fillStyle = '#451a03';
  qc.fillText('?', 32, 34);
  const question = track(configureTex(qCanvas, maxAniso));

  // 5. Used Block
  const uCanvas = document.createElement('canvas');
  uCanvas.width = 64;
  uCanvas.height = 64;
  const uc = uCanvas.getContext('2d')!;
  uc.fillStyle = '#1e293b';
  uc.fillRect(0, 0, 64, 64);
  uc.fillStyle = '#64748b';
  uc.fillRect(4, 4, 56, 56);
  uc.fillStyle = '#94a3b8';
  uc.fillRect(4, 4, 56, 5);
  uc.fillStyle = '#334155';
  uc.fillRect(10, 10, 5, 5);
  uc.fillRect(49, 10, 5, 5);
  uc.fillRect(10, 49, 5, 5);
  uc.fillRect(49, 49, 5, 5);
  const used = track(configureTex(uCanvas, maxAniso));

  // 6. Beveled Stone Block
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 64;
  sCanvas.height = 64;
  const sc = sCanvas.getContext('2d')!;
  sc.fillStyle = season.stoneDark;
  sc.fillRect(0, 0, 64, 64);
  sc.fillStyle = season.stoneBase;
  sc.fillRect(4, 4, 56, 56);
  sc.fillStyle = season.stoneLight;
  sc.fillRect(4, 4, 56, 6);
  sc.fillRect(4, 4, 6, 56);
  sc.fillStyle = season.stoneDark;
  sc.fillRect(16, 16, 32, 32);
  sc.fillStyle = season.stoneBase;
  sc.fillRect(20, 20, 24, 24);
  const stone = track(configureTex(sCanvas, maxAniso));

  // 7. Ice Crystal Block
  const iCanvas = document.createElement('canvas');
  iCanvas.width = 64;
  iCanvas.height = 64;
  const ic = iCanvas.getContext('2d')!;
  ic.fillStyle = '#0284c7';
  ic.fillRect(0, 0, 64, 64);
  ic.fillStyle = '#7dd3fc';
  ic.fillRect(3, 3, 58, 58);
  ic.fillStyle = '#e0f2fe';
  ic.beginPath();
  ic.moveTo(6, 6);
  ic.lineTo(36, 6);
  ic.lineTo(6, 36);
  ic.closePath();
  ic.fill();
  ic.fillStyle = '#f8fafc';
  ic.fillRect(38, 12, 16, 4);
  ic.fillRect(14, 44, 26, 4);
  const ice = track(configureTex(iCanvas, maxAniso));

  // 8. Lava / Hazard Surface
  const lCanvas = document.createElement('canvas');
  lCanvas.width = 64;
  lCanvas.height = 64;
  const lc = lCanvas.getContext('2d')!;
  lc.fillStyle = season.hazardCore;
  lc.fillRect(0, 0, 64, 64);
  lc.fillStyle = season.hazardTop;
  for (let i = 0; i < 6; i += 1) {
    lc.fillRect((i * 17) % 50, (i * 23) % 52, 16 + (i % 8), 8);
  }
  lc.fillStyle = '#fef9c3';
  lc.fillRect(8, 14, 10, 4);
  lc.fillRect(38, 42, 14, 4);
  const lava = track(configureTex(lCanvas, maxAniso, 2, 1));

  // 9. Wooden Plank Ledge
  const wCanvas = document.createElement('canvas');
  wCanvas.width = 64;
  wCanvas.height = 32;
  const wc = wCanvas.getContext('2d')!;
  wc.fillStyle = '#92400e';
  wc.fillRect(0, 0, 64, 32);
  wc.fillStyle = '#d97706';
  wc.fillRect(2, 2, 60, 12);
  wc.fillStyle = '#b45309';
  wc.fillRect(2, 17, 60, 13);
  wc.fillStyle = '#fde68a';
  wc.fillRect(2, 2, 60, 3);
  wc.fillStyle = '#451a03';
  wc.fillRect(8, 8, 3, 3);
  wc.fillRect(53, 8, 3, 3);
  const wood = track(configureTex(wCanvas, maxAniso));

  // 10. Woven Bamboo Caping Texture
  const capCanvas = document.createElement('canvas');
  capCanvas.width = 64;
  capCanvas.height = 64;
  const cc = capCanvas.getContext('2d')!;
  cc.fillStyle = '#eab308';
  cc.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    cc.fillStyle = y % 16 === 0 ? '#facc15' : '#ca8a04';
    cc.fillRect(0, y, 64, 4);
  }
  for (let x = 0; x < 64; x += 8) {
    cc.fillStyle = 'rgba(120,53,15,0.22)';
    cc.fillRect(x, 0, 2, 64);
  }
  const capingWeave = track(configureTex(capCanvas, maxAniso));

  // 11. Soft radial contact shadow decal
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 64;
  shCanvas.height = 64;
  const shc = shCanvas.getContext('2d')!;
  const rg = shc.createRadialGradient(32, 32, 4, 32, 32, 30);
  rg.addColorStop(0, 'rgba(2, 6, 23, 0.65)');
  rg.addColorStop(0.55, 'rgba(2, 6, 23, 0.28)');
  rg.addColorStop(1, 'rgba(2, 6, 23, 0)');
  shc.fillStyle = rg;
  shc.fillRect(0, 0, 64, 64);
  const shadowBlob = track(configureTex(shCanvas, maxAniso));

  // 12. Sky Gradient Texture
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 16;
  skyCanvas.height = 256;
  const skc = skyCanvas.getContext('2d')!;
  const grad = skc.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, season.skyTop);
  grad.addColorStop(0.52, season.skyMid);
  grad.addColorStop(1, season.skyBottom);
  skc.fillStyle = grad;
  skc.fillRect(0, 0, 16, 256);
  const skyGrad = track(configureTex(skyCanvas, 1));

  return {
    groundFill,
    groundTop,
    brick,
    question,
    used,
    stone,
    ice,
    lava,
    wood,
    capingWeave,
    shadowBlob,
    skyGrad,
    dispose: () => {
      for (const tex of list) {
        tex.dispose();
      }
    },
  };
}
