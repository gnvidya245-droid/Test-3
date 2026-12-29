import * as THREE from 'three';
import { getCharacter, getCharacterSkin, getWeaponSkin, WEAPONS } from './catalog';
import type { WeaponId, WeaponSkinId } from './types';

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weaponMount: THREE.Group;
  parachuteGroup: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  armorVest: THREE.Mesh;
  backpack: THREE.Group;
  setWeapon: (id: WeaponId | null, skinId: WeaponSkinId) => void;
  setArmorLevel: (level: number) => void;
  animate: (opts: {
    dt: number;
    time: number;
    speed: number;
    isSprinting: boolean;
    isCrouching: boolean;
    isAirborne: boolean;
    isParachuting: boolean;
    isAiming: boolean;
    isSeated: boolean;
    isEliminated: boolean;
    muzzleFlashTimer: number;
  }) => void;
}

export function buildWeaponMesh(weaponId: WeaponId, skinId: WeaponSkinId = 'standard'): THREE.Group {
  const def = WEAPONS[weaponId];
  const skin = getWeaponSkin(skinId);
  const g = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: skin.tint,
    metalness: skin.metalness,
    roughness: skin.roughness,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: skin.accent,
    metalness: Math.min(0.95, skin.metalness + 0.1),
    roughness: Math.max(0.16, skin.roughness - 0.1),
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: '#1e2124',
    metalness: 0.1,
    roughness: 0.85,
  });

  // Main receiver
  const recW = weaponId === 'viper9' ? 0.065 : weaponId === 'phantom_lmg' ? 0.12 : 0.085;
  const recH = weaponId === 'viper9' ? 0.095 : 0.12;
  const recL = weaponId === 'viper9' ? 0.24 : weaponId === 'falcon_dmr' ? 0.56 : 0.44;
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(recW, recH, recL), bodyMat);
  receiver.position.set(0, 0, -recL * 0.2);
  receiver.castShadow = true;
  g.add(receiver);

  // Barrel
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.02, def.barrelLength, 8),
    accentMat,
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.018, -recL * 0.45 - def.barrelLength * 0.38);
  g.add(barrel);

  // Grip
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.075), gripMat);
  grip.position.set(0, -0.09, 0.04);
  grip.rotation.x = 0.22;
  g.add(grip);

  // Stock & Magazine for non-pistols
  if (weaponId !== 'viper9') {
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.24), gripMat);
    stock.position.set(0, -0.01, 0.18);
    g.add(stock);

    if (weaponId === 'titan12') {
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.06, 0.22), accentMat);
      pump.position.set(0, -0.03, -0.34);
      g.add(pump);
    } else {
      const magH = weaponId === 'phantom_lmg' ? 0.16 : 0.18;
      const magW = weaponId === 'phantom_lmg' ? 0.11 : 0.05;
      const mag = new THREE.Mesh(new THREE.BoxGeometry(magW, magH, 0.07), gripMat);
      mag.position.set(0, -0.11, -0.14);
      mag.rotation.x = weaponId === 'raptor_ar' ? -0.18 : -0.06;
      g.add(mag);
    }

    // Optic / scope
    if (weaponId === 'falcon_dmr') {
      const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.03, 0.24, 10), gripMat);
      scope.rotation.x = Math.PI / 2;
      scope.position.set(0, 0.095, -0.12);
      g.add(scope);
      const lens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.02, 10),
        new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.45, roughness: 0.1, metalness: 0.8 }),
      );
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 0.095, -0.24);
      g.add(lens);
    } else {
      const sight = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.042, 0.1), gripMat);
      sight.position.set(0, 0.075, -0.08);
      g.add(sight);
      const dot = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.02, 0.02),
        new THREE.MeshBasicMaterial({ color: def.color }),
      );
      dot.position.set(0, 0.08, -0.07);
      g.add(dot);
    }
  }

  return g;
}

export function buildCharacterRig(
  charId: string,
  skinId?: string,
  isAlly = false,
  isPlayer = false,
  contactShadowTex?: THREE.Texture,
): CharacterRig {
  const ch = getCharacter(charId);
  const skin = getCharacterSkin(charId, skinId);

  const root = new THREE.Group();
  const scale = ch.bodyScale;
  root.scale.setScalar(scale);

  // Soft grounded contact shadow
  if (contactShadowTex) {
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.04;
    root.add(sh);
  }

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const primaryMat = new THREE.MeshStandardMaterial({ color: skin.primary, roughness: 0.72, metalness: 0.08 });
  const secondaryMat = new THREE.MeshStandardMaterial({ color: skin.secondary, roughness: 0.82, metalness: 0.05 });
  const armorMat = new THREE.MeshStandardMaterial({ color: skin.armor, roughness: 0.42, metalness: 0.48 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isAlly && !isPlayer ? '#38bdf8' : skin.accent,
    roughness: 0.32,
    metalness: 0.45,
    emissive: isAlly && !isPlayer ? '#0ea5e9' : '#000000',
    emissiveIntensity: isAlly && !isPlayer ? 0.35 : 0,
  });
  const helmetMat = new THREE.MeshStandardMaterial({ color: skin.helmet, roughness: 0.38, metalness: 0.35 });
  const visorMat = new THREE.MeshStandardMaterial({ color: skin.visor, roughness: 0.14, metalness: 0.88 });
  const skinMat = new THREE.MeshStandardMaterial({ color: ch.skinTone, roughness: 0.68, metalness: 0.02 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.85, metalness: 0.1 });

  // Legs (pivot at hip y = 0.86)
  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.86, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.22), secondaryMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    leg.add(thigh);
    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.12, 0.24), armorMat);
    knee.position.set(0, -0.44, -0.02);
    leg.add(knee);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.34, 0.2), secondaryMat);
    shin.position.y = -0.62;
    shin.castShadow = true;
    leg.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.32), bootMat);
    boot.position.set(0, -0.79, -0.05);
    boot.castShadow = true;
    leg.add(boot);
    return leg;
  };
  const leftLeg = makeLeg(-0.15);
  const rightLeg = makeLeg(0.15);
  bodyGroup.add(leftLeg, rightLeg);

  // Pelvis & belt
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, 0.32), bootMat);
  belt.position.y = 0.9;
  bodyGroup.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.34), accentMat);
  buckle.position.set(0, 0.9, -0.01);
  bodyGroup.add(buckle);

  // Torso jacket
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.58, 0.31), primaryMat);
  torso.position.y = 1.24;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Tactical armor vest
  const armorVest = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.46, 0.36), armorMat);
  armorVest.position.y = 1.26;
  armorVest.castShadow = true;
  bodyGroup.add(armorVest);
  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.38), accentMat);
  chestStripe.position.set(0, 1.38, -0.01);
  bodyGroup.add(chestStripe);

  // Backpack
  const backpack = new THREE.Group();
  const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.2), secondaryMat);
  packBody.position.set(0, 1.26, 0.24);
  packBody.castShadow = true;
  const packPocket = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.08), accentMat);
  packPocket.position.set(0, 1.15, 0.35);
  backpack.add(packBody, packPocket);
  bodyGroup.add(backpack);

  // Arms (pivot at shoulder y = 1.44)
  const makeArm = (x: number) => {
    const arm = new THREE.Group();
    arm.position.set(x, 1.44, 0);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.24), armorMat);
    pad.position.set(0, 0.02, 0);
    arm.add(pad);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.34, 0.17), primaryMat);
    upper.position.y = -0.18;
    upper.castShadow = true;
    arm.add(upper);
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.3, 0.15), armorMat);
    forearm.position.set(0, -0.45, -0.03);
    forearm.castShadow = true;
    arm.add(forearm);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.12, 0.13), bootMat);
    hand.position.set(0, -0.62, -0.04);
    arm.add(hand);
    return arm;
  };
  const leftArm = makeArm(-0.38);
  const rightArm = makeArm(0.38);
  bodyGroup.add(leftArm, rightArm);

  // Weapon mount attached to right arm
  const weaponMount = new THREE.Group();
  weaponMount.position.set(-0.04, -0.58, -0.12);
  rightArm.add(weaponMount);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.02, -0.82);
  weaponMount.add(muzzlePoint);

  const muzzleFlash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.14, 0),
    new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.92 }),
  );
  muzzleFlash.position.copy(muzzlePoint.position);
  muzzleFlash.visible = false;
  weaponMount.add(muzzleFlash);

  // Head & Neck
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.56, 0);
  bodyGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.12, 8), skinMat);
  neck.position.y = 0.04;
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), skinMat);
  head.position.y = 0.24;
  head.castShadow = true;
  headGroup.add(head);

  // Distinct headgear per character
  if (ch.headgear === 'helmet') {
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.38), helmetMat);
    helm.position.y = 0.34;
    helm.castShadow = true;
    headGroup.add(helm);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.08), visorMat);
    visor.position.set(0, 0.26, -0.17);
    headGroup.add(visor);
  } else if (ch.headgear === 'cap') {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.36), helmetMat);
    cap.position.y = 0.36;
    headGroup.add(cap);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.18), accentMat);
    brim.position.set(0, 0.32, -0.22);
    headGroup.add(brim);
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.05), visorMat);
    shades.position.set(0, 0.25, -0.17);
    headGroup.add(shades);
  } else if (ch.headgear === 'hood') {
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), helmetMat);
    hood.position.set(0, 0.26, 0.04);
    headGroup.add(hood);
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.1), visorMat);
    mask.position.set(0, 0.16, -0.15);
    headGroup.add(mask);
  } else if (ch.headgear === 'beret') {
    const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.1, 10), helmetMat);
    beret.position.set(0.03, 0.41, 0.01);
    beret.rotation.z = -0.18;
    headGroup.add(beret);
    const glasses = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.06), visorMat);
    glasses.position.set(0, 0.25, -0.16);
    headGroup.add(glasses);
  } else if (ch.headgear === 'goggles') {
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.36), secondaryMat);
    hair.position.y = 0.36;
    headGroup.add(hair);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.08, 0.37), bootMat);
    strap.position.y = 0.28;
    headGroup.add(strap);
    const gogL = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 10), visorMat);
    gogL.rotation.x = Math.PI / 2;
    gogL.position.set(-0.08, 0.28, -0.18);
    const gogR = gogL.clone();
    gogR.position.x = 0.08;
    headGroup.add(gogL, gogR);
  } else {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), helmetMat);
    helm.position.y = 0.27;
    headGroup.add(helm);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.14), visorMat);
    visor.position.set(0, 0.26, -0.15);
    headGroup.add(visor);
  }

  // Parachute canopy & suspension lines
  const parachuteGroup = new THREE.Group();
  parachuteGroup.visible = false;
  const canopyMat = new THREE.MeshStandardMaterial({
    color: skin.accent,
    roughness: 0.72,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const canopyStripeMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const mainCanopy = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.32, 2.2), canopyMat);
  mainCanopy.position.set(0, 4.4, 0);
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.26, 2.1), canopyStripeMat);
  wingL.position.set(-2.6, 4.05, 0);
  wingL.rotation.z = 0.45;
  const wingR = wingL.clone();
  wingR.position.x = 2.6;
  wingR.rotation.z = -0.45;
  parachuteGroup.add(mainCanopy, wingL, wingR);

  const lineMat = new THREE.LineBasicMaterial({ color: '#e2e8f0' });
  const cordCorners = [
    [-2.0, 4.3, -0.8],
    [2.0, 4.3, -0.8],
    [-2.0, 4.3, 0.8],
    [2.0, 4.3, 0.8],
  ];
  for (const [cx, cy, cz] of cordCorners) {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1.4, 0.15),
      new THREE.Vector3(cx, cy, cz),
    ]);
    parachuteGroup.add(new THREE.Line(geo, lineMat));
  }
  root.add(parachuteGroup);

  let currentWeaponMesh: THREE.Group | null = null;
  let currentWeaponId: WeaponId | null = null;
  let walkPhase = 0;

  const setWeapon = (id: WeaponId | null, wSkin: WeaponSkinId) => {
    if (currentWeaponMesh) {
      weaponMount.remove(currentWeaponMesh);
      currentWeaponMesh = null;
    }
    currentWeaponId = id;
    if (!id) return;
    currentWeaponMesh = buildWeaponMesh(id, wSkin);
    weaponMount.add(currentWeaponMesh);
    const len = WEAPONS[id].barrelLength + 0.36;
    muzzlePoint.position.set(0, 0.02, -len);
    muzzleFlash.position.copy(muzzlePoint.position);
  };

  const setArmorLevel = (level: number) => {
    armorVest.visible = level > 0 || true;
    const s = 1 + level * 0.035;
    armorVest.scale.set(s, 1, s);
    if (level === 3) {
      armorMat.color.set('#1e293b');
      armorMat.metalness = 0.72;
    } else if (level === 2) {
      armorMat.color.set('#3b4c5e');
      armorMat.metalness = 0.55;
    } else {
      armorMat.color.set(skin.armor);
      armorMat.metalness = 0.42;
    }
  };

  const animate: CharacterRig['animate'] = (opts) => {
    const {
      dt,
      time,
      speed,
      isSprinting,
      isCrouching,
      isAirborne,
      isParachuting,
      isAiming,
      isSeated,
      isEliminated,
      muzzleFlashTimer,
    } = opts;

    parachuteGroup.visible = isParachuting;
    muzzleFlash.visible = muzzleFlashTimer > 0;
    if (muzzleFlash.visible) {
      muzzleFlash.rotation.z = time * 40;
      const fs = 0.8 + muzzleFlashTimer * 8;
      muzzleFlash.scale.setScalar(fs);
    }

    if (isEliminated) {
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, -Math.PI / 2.1, 8, dt);
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, 0.22, 8, dt);
      return;
    }

    bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, 0, 10, dt);

    if (isSeated) {
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, -0.34, 10, dt);
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 1.35, 10, dt);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, 1.35, 10, dt);
      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, 0.9, 10, dt);
      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, 0.9, 10, dt);
      return;
    }

    const crouchY = isCrouching ? -0.32 : 0;
    const moving = speed > 0.45 && !isAirborne && !isParachuting;
    if (moving) {
      walkPhase += dt * (isSprinting ? 14.5 : 9.8) * Math.min(1.4, speed / 5.5);
    }

    const stride = moving ? Math.sin(walkPhase) * (isSprinting ? 0.92 : 0.62) : 0;
    const bob = moving ? Math.abs(Math.cos(walkPhase)) * (isSprinting ? 0.08 : 0.045) : Math.sin(time * 2.4) * 0.015;
    bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, crouchY + bob, 14, dt);

    if (isParachuting) {
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, -0.25 + Math.sin(time * 3) * 0.08, 8, dt);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, -0.18 - Math.sin(time * 3) * 0.08, 8, dt);
      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, 2.55, 8, dt);
      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, 2.55, 8, dt);
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, 0.16, 8, dt);
    } else if (isAirborne) {
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 0.45, 10, dt);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, -0.35, 10, dt);
      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, 0.6, 10, dt);
      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, 0.95, 10, dt);
    } else {
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, stride + (isCrouching ? 0.45 : 0), 14, dt);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, -stride + (isCrouching ? -0.18 : 0), 14, dt);

      if (currentWeaponId) {
        const aimLift = isAiming ? 1.56 : 1.32;
        rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, aimLift + (muzzleFlashTimer > 0 ? 0.09 : 0), 16, dt);
        rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, isAiming ? 0.08 : 0.14, 14, dt);
        leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, isAiming ? 1.38 : 1.05, 14, dt);
        leftArm.rotation.y = THREE.MathUtils.damp(leftArm.rotation.y, -0.45, 14, dt);
      } else {
        rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, -stride * 0.7, 14, dt);
        rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, 0, 14, dt);
        leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, stride * 0.7, 14, dt);
        leftArm.rotation.y = THREE.MathUtils.damp(leftArm.rotation.y, 0, 14, dt);
      }
    }

    headGroup.rotation.y = Math.sin(time * 0.8) * (moving ? 0.03 : 0.08);
  };

  return {
    root,
    bodyGroup,
    headGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    weaponMount,
    parachuteGroup,
    muzzlePoint,
    muzzleFlash,
    armorVest,
    backpack,
    setWeapon,
    setArmorLevel,
    animate,
  };
}

export interface VehicleRig {
  root: THREE.Group;
  wheels: THREE.Mesh[];
  headlights: THREE.Mesh[];
}

export function buildVehicleMesh(kind: 'jeep' | 'buggy', colorHex: string): VehicleRig {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.42, metalness: 0.35 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.55, metalness: 0.6 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#93c5fd',
    roughness: 0.12,
    metalness: 0.85,
    transparent: true,
    opacity: 0.65,
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#16181a', roughness: 0.9, metalness: 0.08 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.3, metalness: 0.85 });
  const headMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

  const isJeep = kind === 'jeep';
  const bodyW = isJeep ? 2.15 : 1.85;
  const bodyL = isJeep ? 4.2 : 3.5;

  // Chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(bodyW, 0.72, bodyL), bodyMat);
  chassis.position.y = 0.86;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  root.add(chassis);

  // Hood slope / bumper
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.14, 0.3, 0.36), frameMat);
  bumper.position.set(0, 0.66, -bodyL * 0.5 - 0.1);
  root.add(bumper);

  // Cabin / roll cage
  if (isJeep) {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.14, 0.82, 2.2), bodyMat);
    cab.position.set(0, 1.56, 0.28);
    cab.castShadow = true;
    root.add(cab);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(bodyW - 0.32, 0.56, 0.08), glassMat);
    wind.position.set(0, 1.54, -0.85);
    wind.rotation.x = 0.22;
    root.add(wind);
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 12), wheelMat);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, 1.25, bodyL * 0.5 + 0.14);
    root.add(spare);
  } else {
    const barPositions = [
      [-0.78, 1.5, -0.6],
      [0.78, 1.5, -0.6],
      [-0.78, 1.5, 0.9],
      [0.78, 1.5, 0.9],
    ];
    for (const [bx, by, bz] of barPositions) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.85, 8), frameMat);
      post.position.set(bx, by, bz);
      root.add(post);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.1, 1.6), frameMat);
    roof.position.set(0, 1.9, 0.15);
    root.add(roof);
  }

  // Headlights & Taillights
  const headlights: THREE.Mesh[] = [];
  for (const sx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), headMat);
    hl.position.set(sx, 0.94, -bodyL * 0.5 - 0.02);
    root.add(hl);
    headlights.push(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.08), tailMat);
    tl.position.set(sx, 0.94, bodyL * 0.5 + 0.02);
    root.add(tl);
  }

  // Wheels
  const wheels: THREE.Mesh[] = [];
  const wheelZ = isJeep ? 1.38 : 1.18;
  const wheelX = bodyW * 0.5 + 0.08;
  for (const [wx, wz] of [
    [-wheelX, -wheelZ],
    [wheelX, -wheelZ],
    [-wheelX, wheelZ],
    [wheelX, wheelZ],
  ]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.34, 14), wheelMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.48, wz);
    wheel.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.36, 8), rimMat);
    wheel.add(rim);
    root.add(wheel);
    wheels.push(wheel);
  }

  return { root, wheels, headlights };
}

export function buildCargoPlane(): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.45, metalness: 0.65 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#f5a623', roughness: 0.4, metalness: 0.3 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6, metalness: 0.5 });

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.85, 20, 12), hullMat);
  fuselage.rotation.x = Math.PI / 2;
  g.add(fuselage);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(2.1, 4.5, 12), darkMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -12.2;
  g.add(nose);

  const wings = new THREE.Mesh(new THREE.BoxGeometry(28, 0.55, 4.2), hullMat);
  wings.position.set(0, 1.2, -1);
  g.add(wings);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(28.1, 0.58, 1.0), stripeMat);
  stripe.position.set(0, 1.2, -2.2);
  g.add(stripe);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.2, 3.6), stripeMat);
  tailFin.position.set(0, 3.4, 8.6);
  g.add(tailFin);

  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.38, 2.4), hullMat);
  tailWing.position.set(0, 1.4, 8.8);
  g.add(tailWing);

  for (const ex of [-7.5, -3.8, 3.8, 7.5]) {
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.55, 2.6, 10), darkMat);
    eng.rotation.x = Math.PI / 2;
    eng.position.set(ex, 0.5, -2.8);
    g.add(eng);
  }
  return g;
}

export function buildSupplyDropMesh(): { root: THREE.Group; chute: THREE.Group; smoke: THREE.Mesh } {
  const root = new THREE.Group();
  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 1.5, 1.9),
    new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.48, metalness: 0.25 }),
  );
  crate.position.y = 0.75;
  crate.castShadow = true;
  root.add(crate);

  const tarp = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.32, 2.0),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.55, metalness: 0.15 }),
  );
  tarp.position.y = 1.52;
  root.add(tarp);

  const band = new THREE.Mesh(
    new THREE.BoxGeometry(1.96, 0.16, 1.96),
    new THREE.MeshStandardMaterial({ color: '#f5a623', roughness: 0.3, metalness: 0.6 }),
  );
  band.position.y = 0.78;
  root.add(band);

  // Rising smoke column beacon
  const smoke = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 0.16, 42, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#ef4444',
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  smoke.position.y = 22;
  root.add(smoke);

  const chute = new THREE.Group();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7, side: THREE.DoubleSide }),
  );
  dome.position.y = 5.4;
  chute.add(dome);
  root.add(chute);

  return { root, chute, smoke };
}
