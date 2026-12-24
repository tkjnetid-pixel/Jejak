import * as THREE from 'three';
import type { SeasonPalette } from '../game/seasons';
import type { EnemyKind, PowerState } from '../game/types';

export interface PlayerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  scarf1: THREE.Mesh;
  scarf2: THREE.Mesh;
  scarf3: THREE.Mesh;
  capingMat: THREE.MeshStandardMaterial;
  capingRimMat: THREE.MeshStandardMaterial;
  tunicMat: THREE.MeshStandardMaterial;
  sashMat: THREE.MeshStandardMaterial;
  scarfMat: THREE.MeshStandardMaterial;
  pantsMat: THREE.MeshStandardMaterial;
  setPowerLook: (power: PowerState, starActive: boolean, time: number) => void;
}

// Original Hero: Bima si Pendekar Caping Nusantara (14+ composite articulated 3D parts!)
export function createPendekarMesh(capingTex: THREE.Texture): PlayerRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65, metalness: 0.0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.82, metalness: 0.05 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.2, metalness: 0.1 });
  const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const sandalMat = new THREE.MeshStandardMaterial({ color: 0x5c3a00, roughness: 0.85, metalness: 0.0 });
  const wrapMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75, metalness: 0.0 });

  const capingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: capingTex,
    roughness: 0.82,
    metalness: 0.04,
  });
  const capingRimMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    roughness: 0.62,
    metalness: 0.22,
  });
  const finialMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.25,
    metalness: 0.88,
  });
  const tunicMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.72,
    metalness: 0.02,
  });
  const sashMat = new THREE.MeshStandardMaterial({
    color: 0x0d9488,
    roughness: 0.55,
    metalness: 0.12,
  });
  const scarfMat = new THREE.MeshStandardMaterial({
    color: 0x14b8a6,
    roughness: 0.48,
    metalness: 0.08,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.8,
    metalness: 0.05,
  });

  // Legs (articulated hip pivots, bottom-center grounded at y = 0!)
  const makeLeg = (zOffset: number) => {
    const leg = new THREE.Group();
    leg.position.set(0, 0.34, zOffset);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.16), pantsMat);
    thigh.position.y = -0.11;
    thigh.castShadow = true;
    leg.add(thigh);
    const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.07, 0.17), wrapMat);
    wrap.position.y = -0.25;
    leg.add(wrap);
    const sandal = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.17), sandalMat);
    sandal.position.set(0.03, -0.3, 0);
    sandal.castShadow = true;
    leg.add(sandal);
    return leg;
  };
  const leftLeg = makeLeg(-0.11);
  const rightLeg = makeLeg(0.11);
  bodyPivot.add(leftLeg, rightLeg);

  // Torso (Martial Tunic + Waist Sash + Hanging Knot)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.38, 0.36), tunicMat);
  torso.position.y = 0.52;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.1, 0.39), sashMat);
  sash.position.y = 0.37;
  sash.castShadow = true;
  bodyPivot.add(sash);

  const sashKnot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.09), sashMat);
  sashKnot.position.set(0.15, 0.27, 0.16);
  bodyPivot.add(sashKnot);

  // Articulated Arms + Wrist Bracers
  const makeArm = (zOffset: number) => {
    const arm = new THREE.Group();
    arm.position.set(0, 0.66, zOffset);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.22, 0.14), tunicMat);
    sleeve.position.y = -0.1;
    sleeve.castShadow = true;
    arm.add(sleeve);
    const bracer = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.15), scarfMat);
    bracer.position.y = -0.22;
    arm.add(bracer);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), skinMat);
    hand.position.y = -0.29;
    arm.add(hand);
    return arm;
  };
  const leftArm = makeArm(-0.25);
  const rightArm = makeArm(0.25);
  bodyPivot.add(leftArm, rightArm);

  // Head + Hair + Expressive Eyes (NO mustache!)
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.34), skinMat);
  head.position.set(0, 0.86, 0);
  head.castShadow = true;
  bodyPivot.add(head);

  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.35), hairMat);
  hairBack.position.set(-0.14, 0.87, 0);
  bodyPivot.add(hairBack);

  const eyeGeo = new THREE.BoxGeometry(0.05, 0.08, 0.06);
  const shineGeo = new THREE.BoxGeometry(0.03, 0.03, 0.03);
  for (const zSign of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(0.16, 0.87, zSign * 0.08);
    bodyPivot.add(eye);
    const shine = new THREE.Mesh(shineGeo, shineMat);
    shine.position.set(0.18, 0.89, zSign * 0.09);
    bodyPivot.add(shine);
  }

  // Scarf Collar + 3-Segment Flowing Scarf Trailing Behind (-X)
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 8, 18), scarfMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.72;
  collar.castShadow = true;
  bodyPivot.add(collar);

  const scarf1 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.16), scarfMat);
  scarf1.position.set(-0.28, 0.71, 0);
  scarf1.castShadow = true;
  bodyPivot.add(scarf1);

  const scarf2 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.13), scarfMat);
  scarf2.position.set(-0.5, 0.69, 0);
  bodyPivot.add(scarf2);

  const scarf3 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.1), sashMat);
  scarf3.position.set(-0.68, 0.66, 0);
  bodyPivot.add(scarf3);

  // Iconic Wide Conical Bamboo Caping Hat + Trim Ring + Golden Finial
  const capingCone = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.34, 16), capingMat);
  capingCone.position.y = 1.15;
  capingCone.castShadow = true;
  capingCone.receiveShadow = true;
  bodyPivot.add(capingCone);

  const capingRim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.032, 8, 24), capingRimMat);
  capingRim.rotation.x = Math.PI / 2;
  capingRim.position.y = 0.99;
  bodyPivot.add(capingRim);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), finialMat);
  finial.position.y = 1.33;
  bodyPivot.add(finial);

  const starColors = [0xfacc15, 0x38bdf8, 0x4ade80, 0xf472b6, 0xfb923c];

  const setPowerLook = (power: PowerState, starActive: boolean, time: number) => {
    if (starActive) {
      const idx = Math.floor(time * 18) % starColors.length;
      capingMat.color.setHex(starColors[idx]);
      scarfMat.color.setHex(starColors[(idx + 1) % starColors.length]);
      sashMat.color.setHex(starColors[(idx + 2) % starColors.length]);
      tunicMat.color.setHex(0xffffff);
      tunicMat.emissive.setHex(starColors[idx]);
      tunicMat.emissiveIntensity = 0.35;
      return;
    }

    tunicMat.emissive.setHex(0x000000);
    tunicMat.emissiveIntensity = 0;

    if (power === 'fire') {
      capingMat.color.setHex(0xf97316);
      capingRimMat.color.setHex(0x7c2d12);
      tunicMat.color.setHex(0x1e1b2e);
      sashMat.color.setHex(0xfacc15);
      scarfMat.color.setHex(0xf97316);
      pantsMat.color.setHex(0x0f172a);
    } else if (power === 'big') {
      capingMat.color.setHex(0xffffff);
      capingRimMat.color.setHex(0xd97706);
      tunicMat.color.setHex(0xf8fafc);
      sashMat.color.setHex(0xeab308);
      scarfMat.color.setHex(0x0ea5e9);
      pantsMat.color.setHex(0x1e293b);
    } else {
      capingMat.color.setHex(0xffffff);
      capingRimMat.color.setHex(0x78350f);
      tunicMat.color.setHex(0xf8fafc);
      sashMat.color.setHex(0x0d9488);
      scarfMat.color.setHex(0x14b8a6);
      pantsMat.color.setHex(0x1e293b);
    }
  };

  return {
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    scarf1,
    scarf2,
    scarf3,
    capingMat,
    capingRimMat,
    tunicMat,
    sashMat,
    scarfMat,
    pantsMat,
    setPowerLook,
  };
}

export interface EnemyMeshBundle {
  group: THREE.Group;
  body: THREE.Group;
  wingL?: THREE.Mesh;
  wingR?: THREE.Mesh;
  hpBar?: THREE.Mesh;
}

// Composite 3D enemies — ALL original designs, zero Mario Goomba/Koopa lookalikes!
export function createEnemyMesh(kind: EnemyKind): EnemyMeshBundle {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  let wingL: THREE.Mesh | undefined;
  let wingR: THREE.Mesh | undefined;
  let hpBar: THREE.Mesh | undefined;

  const eyeDark = new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.2 });
  const eyeGlow = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.4, roughness: 0.3 });

  switch (kind) {
    case 'slime': {
      // Bouncy indigo jelly blob with glossy sheen & glowing amber eyes
      const jellyMat = new THREE.MeshPhysicalMaterial({
        color: 0x6366f1,
        roughness: 0.18,
        metalness: 0.05,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
      });
      const baseMat = new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.55 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65), jellyMat);
      dome.scale.set(1.05, 1.0, 1.0);
      dome.position.y = 0.22;
      dome.castShadow = true;
      body.add(dome);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.48, 0.22, 14), baseMat);
      base.position.y = 0.11;
      base.castShadow = true;
      body.add(base);
      for (const z of [-0.14, 0.14]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), eyeGlow);
        eye.position.set(0.35, 0.35, z);
        body.add(eye);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), eyeDark);
        pupil.position.set(0.41, 0.35, z);
        body.add(pupil);
      }
      // Cute antennae
      const antMat = new THREE.MeshStandardMaterial({ color: 0xa5b4fc, roughness: 0.4 });
      for (const z of [-0.12, 0.12]) {
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.22, 6), antMat);
        ant.position.set(-0.02, 0.72, z);
        ant.rotation.x = z > 0 ? 0.35 : -0.35;
        body.add(ant);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeGlow);
        tip.position.set(-0.02, 0.82, z * 1.45);
        body.add(tip);
      }
      break;
    }

    case 'turtle': {
      // Armored violet-bronze rolling beetle/armadillo
      const shellMat = new THREE.MeshStandardMaterial({ color: 0x7e22ce, roughness: 0.38, metalness: 0.45 });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.85 });
      const snoutMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 });
      const footMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 });

      const carapace = new THREE.Mesh(new THREE.SphereGeometry(0.44, 14, 10), shellMat);
      carapace.scale.set(1.05, 0.85, 0.92);
      carapace.position.set(-0.04, 0.38, 0);
      carapace.castShadow = true;
      body.add(carapace);

      const band = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.045, 6, 16), trimMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(-0.04, 0.32, 0);
      body.add(band);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.28), snoutMat);
      head.position.set(0.38, 0.28, 0);
      head.castShadow = true;
      body.add(head);
      for (const z of [-0.09, 0.09]) {
        const e = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.06), eyeGlow);
        e.position.set(0.51, 0.32, z);
        body.add(e);
      }
      for (const [fx, fz] of [
        [-0.22, -0.26],
        [0.16, -0.26],
        [-0.22, 0.26],
        [0.16, 0.26],
      ]) {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.14), footMat);
        foot.position.set(fx, 0.07, fz);
        body.add(foot);
      }
      break;
    }

    case 'flyer': {
      // Purple winged swooper with animated flapping wings
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x7e22ce, roughness: 0.45, metalness: 0.2 });
      const wingMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65, side: THREE.DoubleSide });
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), bodyMat);
      core.scale.set(1.15, 0.88, 0.9);
      core.position.y = 0.4;
      core.castShadow = true;
      body.add(core);

      const wGeo = new THREE.BoxGeometry(0.34, 0.06, 0.48);
      wingL = new THREE.Mesh(wGeo, wingMat);
      wingL.position.set(0, 0.5, -0.36);
      body.add(wingL);

      wingR = new THREE.Mesh(wGeo, wingMat);
      wingR.position.set(0, 0.5, 0.36);
      body.add(wingR);

      for (const z of [-0.1, 0.1]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), eyeGlow);
        e.position.set(0.32, 0.43, z);
        body.add(e);
      }
      break;
    }

    case 'hopper': {
      // Teal leaping jungle frog
      const skinMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.42 });
      const bellyMat = new THREE.MeshStandardMaterial({ color: 0x2dd4bf, roughness: 0.55 });
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.56), skinMat);
      torso.position.y = 0.32;
      torso.castShadow = true;
      body.add(torso);
      const belly = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.58), bellyMat);
      belly.position.y = 0.22;
      body.add(belly);
      for (const z of [-0.16, 0.16]) {
        const mound = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), eyeGlow);
        mound.position.set(0.24, 0.62, z);
        body.add(mound);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), eyeDark);
        pupil.position.set(0.32, 0.63, z);
        body.add(pupil);
      }
      for (const z of [-0.32, 0.32]) {
        const hind = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.16), skinMat);
        hind.position.set(-0.18, 0.12, z);
        body.add(hind);
      }
      break;
    }

    case 'lavaorb': {
      // Erupting fiery magma orb
      const fireMat = new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xdc2626,
        emissiveIntensity: 1.1,
        roughness: 0.25,
      });
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 12), fireMat);
      core.position.y = 0.45;
      body.add(core);
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.48, 0.06, 6, 16),
        new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.9 }),
      );
      halo.position.y = 0.45;
      body.add(halo);
      for (const z of [-0.12, 0.12]) {
        const e = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), eyeDark);
        e.position.set(0.36, 0.5, z);
        body.add(e);
      }
      break;
    }

    case 'spiker': {
      // Armored crimson spiked beetle (cannot stomp!)
      const armorMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.35, metalness: 0.55 });
      const spikeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.3 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), armorMat);
      dome.scale.set(1.05, 0.72, 0.95);
      dome.position.y = 0.28;
      dome.castShadow = true;
      body.add(dome);
      const spikeGeo = new THREE.ConeGeometry(0.09, 0.34, 6);
      for (const [sx, sz] of [
        [0, 0],
        [-0.22, -0.18],
        [0.22, -0.18],
        [-0.22, 0.18],
        [0.22, 0.18],
      ]) {
        const sp = new THREE.Mesh(spikeGeo, spikeMat);
        sp.position.set(sx, 0.65, sz);
        sp.castShadow = true;
        body.add(sp);
      }
      for (const z of [-0.14, 0.14]) {
        const e = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), eyeGlow);
        e.position.set(0.42, 0.32, z);
        body.add(e);
      }
      break;
    }

    case 'boss': {
      // Towering crowned obsidian & crimson guardian boss
      const armorMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.32, metalness: 0.78 });
      const chestMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.35, metalness: 0.45 });
      const crownMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.95 });

      const torso = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.15, 1.2), chestMat);
      torso.position.y = 0.95;
      torso.castShadow = true;
      body.add(torso);

      const belt = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.18, 1.28), armorMat);
      belt.position.y = 0.5;
      body.add(belt);

      // Pauldrons
      for (const z of [-0.74, 0.74]) {
        const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), armorMat);
        shoulder.position.set(0, 1.38, z);
        shoulder.castShadow = true;
        body.add(shoulder);
      }

      // Armored head + golden 3-point crown
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.64, 0.84), armorMat);
      head.position.set(0.08, 1.75, 0);
      head.castShadow = true;
      body.add(head);

      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.64), eyeGlow);
      visor.position.set(0.49, 1.76, 0);
      body.add(visor);

      for (const cz of [-0.26, 0, 0.26]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, cz === 0 ? 0.5 : 0.34, 6), crownMat);
        horn.position.set(0.08, 2.25 + (cz === 0 ? 0.08 : 0), cz);
        horn.castShadow = true;
        body.add(horn);
      }

      // Boots
      for (const z of [-0.36, 0.36]) {
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.38), armorMat);
        boot.position.set(0, 0.21, z);
        boot.castShadow = true;
        body.add(boot);
      }

      // 3D floating HP bar above boss
      const barBg = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 0.16, 0.08),
        new THREE.MeshBasicMaterial({ color: 0x0f172a }),
      );
      barBg.position.set(0, 2.85, 0);
      group.add(barBg);
      hpBar = new THREE.Mesh(
        new THREE.BoxGeometry(1.62, 0.1, 0.1),
        new THREE.MeshBasicMaterial({ color: 0xef4444 }),
      );
      hpBar.position.set(0, 2.85, 0);
      group.add(hpBar);
      break;
    }
  }

  return { group, body, wingL, wingR, hpBar };
}

export function createPowerUpMesh(kind: 'mushroom' | 'flower' | 'star'): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'mushroom') {
    // Original glowing emerald energy elixir flask!
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x5eead4,
      roughness: 0.1,
      metalness: 0.1,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.88,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x14b8a6,
      emissive: 0x0d9488,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });
    const flask = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), glassMat);
    flask.position.y = 0.38;
    flask.castShadow = true;
    g.add(flask);
    const liquid = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), coreMat);
    liquid.position.y = 0.34;
    g.add(liquid);
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, 0.24, 12),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.2 }),
    );
    neck.position.y = 0.74;
    g.add(neck);
    const cork = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.1, 0.14, 10),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85 }),
    );
    cork.position.y = 0.9;
    g.add(cork);
  } else if (kind === 'flower') {
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 0.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.7 }),
    );
    stem.position.y = 0.25;
    g.add(stem);
    const center = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.7 }),
    );
    center.position.y = 0.62;
    g.add(center);
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.5,
      roughness: 0.35,
    });
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), petalMat);
      p.position.set(Math.cos(a) * 0.28, 0.62 + Math.sin(a) * 0.28, 0);
      g.add(p);
    }
  } else {
    // Beveled extruded 5-point Star
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? 0.45 : 0.2;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;
      if (i === 0) shape.moveTo(sx, sy);
      else shape.lineTo(sx, sy);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 });
    geo.center();
    const star = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xeab308,
        emissiveIntensity: 0.65,
        roughness: 0.2,
        metalness: 0.9,
      }),
    );
    star.position.y = 0.5;
    star.castShadow = true;
    g.add(star);
  }
  return g;
}

export function createStarCoinMesh(): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? 0.52 : 0.25;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 });
  geo.center();
  const star = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.5,
      roughness: 0.18,
      metalness: 0.95,
    }),
  );
  star.castShadow = true;
  g.add(star);
  return g;
}

export function createFlagpoleAndCastle(season: SeasonPalette): {
  group: THREE.Group;
  flag: THREE.Mesh;
} {
  const group = new THREE.Group();
  const accentMat = new THREE.MeshStandardMaterial({ color: season.accentHex, roughness: 0.45 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.85 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.92 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: season.stoneBase, roughness: 0.82 });
  const stoneLightMat = new THREE.MeshStandardMaterial({ color: season.stoneLight, roughness: 0.72 });

  // Flagpole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 7.6, 10), poleMat);
  pole.position.set(0, 3.8, 0);
  pole.castShadow = true;
  group.add(pole);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.9), stoneLightMat);
  plinth.position.set(0, 0.25, 0);
  group.add(plinth);

  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), goldMat);
  orb.position.set(0, 7.75, 0);
  group.add(orb);

  const flag = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 0.08), accentMat);
  flag.position.set(-0.8, 6.8, 0);
  flag.castShadow = true;
  group.add(flag);

  // Retro 3D Castle behind/beyond flagpole
  const castle = new THREE.Group();
  castle.position.set(4.5, 0, -0.5);

  const mainWall = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 2.8), stoneMat);
  mainWall.position.y = 1.6;
  mainWall.castShadow = true;
  mainWall.receiveShadow = true;
  castle.add(mainWall);

  const keep = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.0, 2.2), stoneMat);
  keep.position.y = 4.2;
  keep.castShadow = true;
  castle.add(keep);

  // Battlements
  for (let i = -1.5; i <= 1.5; i += 1) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 2.9), stoneLightMat);
    m.position.set(i, 3.45, 0);
    castle.add(m);
  }
  for (let i = -0.8; i <= 0.8; i += 0.8) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 2.3), stoneLightMat);
    m.position.set(i, 5.42, 0);
    castle.add(m);
  }

  // Gate arch & warm glowing windows
  const gate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.8, 0.25), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 }));
  gate.position.set(0, 0.9, 1.38);
  castle.add(gate);

  const winMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.8 });
  for (const wx of [-0.65, 0.65]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.6, 0.14), winMat);
    win.position.set(wx, 4.1, 1.12);
    castle.add(win);
  }

  const spireFlag = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.06), whiteMat);
  spireFlag.position.set(0.45, 6.2, 0);
  castle.add(spireFlag);
  const spirePole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), poleMat);
  spirePole.position.set(0, 6.0, 0);
  castle.add(spirePole);

  group.add(castle);
  return { group, flag };
}

export function createCheckpointMesh(): { group: THREE.Group; bannerMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.1, 2.4, 8),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.7 }),
  );
  pole.position.y = 1.2;
  group.add(pole);
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.25, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 }),
  );
  base.position.y = 0.12;
  group.add(base);
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0x991b1b,
    emissiveIntensity: 0.25,
    roughness: 0.45,
  });
  const banner = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.08), bannerMat);
  banner.position.set(0.48, 2.05, 0);
  group.add(banner);
  return { group, bannerMat };
}

export function createScenicCloud(color: string): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0.0 });
  const parts: [number, number, number, number][] = [
    [0, 0, 0, 1.1],
    [-1.0, -0.2, 0.1, 0.8],
    [1.05, -0.15, -0.1, 0.85],
    [0.35, 0.45, 0, 0.7],
  ];
  for (const [x, y, z, r] of parts) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
    m.scale.set(1.25, 0.8, 0.9);
    m.position.set(x, y, z);
    g.add(m);
  }
  return g;
}
