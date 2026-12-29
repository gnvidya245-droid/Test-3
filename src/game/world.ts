import * as THREE from 'three';
import { WORLD_HALF } from './catalog';
import { BRIDGES, getTerrainHeight, getWalkableHeight, riverCenterX } from './terrain';
import type { MaterialTextures } from './textures';
import type { MapId, WeaponId } from './types';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  blocksBullets: boolean;
}

export interface LootSpawnDef {
  x: number;
  y: number;
  z: number;
  kind: 'weapon' | 'medkit' | 'bandage' | 'energy' | 'armor' | 'helmet' | 'ammo' | 'grenade';
  weaponId?: WeaponId;
  level?: number;
}

export interface VehicleSpawnDef {
  x: number;
  z: number;
  yaw: number;
  kind: 'jeep' | 'buggy';
  color: string;
}

export interface BuiltWorld {
  group: THREE.Group;
  colliders: ColliderBox[];
  lootSpawns: LootSpawnDef[];
  vehicleSpawns: VehicleSpawnDef[];
  cityWindowMat: THREE.MeshStandardMaterial;
  lampBulbMat: THREE.MeshBasicMaterial;
  waterMesh: THREE.Mesh;
  radarDish: THREE.Object3D | null;
  trainingTargets: Array<{ mesh: THREE.Group; baseX: number; baseZ: number; phase: number; speed: number; alive: boolean; respawnTimer: number; hp: number }>;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function buildIslandWorld(
  mapId: MapId,
  textures: MaterialTextures,
  isTraining: boolean,
  isLowDetail: boolean,
): BuiltWorld {
  const group = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const lootSpawns: LootSpawnDef[] = [];
  const vehicleSpawns: VehicleSpawnDef[] = [];
  const trainingTargets: BuiltWorld['trainingTargets'] = [];
  const rand = seededRandom(mapId === 'ironhold' ? 9182 : 4217);

  const addCollider = (cx: number, cz: number, w: number, d: number, topY: number, blocksBullets = true) => {
    colliders.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
      maxY: topY,
      blocksBullets,
    });
  };

  const addLootSpot = (x: number, z: number, kind?: LootSpawnDef['kind'], weaponId?: WeaponId) => {
    const y = getWalkableHeight(x, z, mapId);
    if (y < 0.2) return;
    if (kind) {
      lootSpawns.push({ x, y, z, kind, weaponId, level: kind === 'armor' || kind === 'helmet' ? (rand() > 0.65 ? 2 : 1) : undefined });
      return;
    }
    const r = rand();
    if (r < 0.34) {
      const pool: WeaponId[] = ['raptor_ar', 'raptor_ar', 'jackal_smg', 'jackal_smg', 'titan12', 'falcon_dmr'];
      lootSpawns.push({ x, y, z, kind: 'weapon', weaponId: pool[Math.floor(rand() * pool.length)] });
    } else if (r < 0.48) {
      lootSpawns.push({ x, y, z, kind: 'ammo' });
    } else if (r < 0.61) {
      lootSpawns.push({ x, y, z, kind: 'medkit' });
    } else if (r < 0.72) {
      lootSpawns.push({ x, y, z, kind: 'bandage' });
    } else if (r < 0.83) {
      lootSpawns.push({ x, y, z, kind: 'energy' });
    } else if (r < 0.91) {
      lootSpawns.push({ x, y, z, kind: 'armor', level: rand() > 0.72 ? 3 : rand() > 0.35 ? 2 : 1 });
    } else if (r < 0.96) {
      lootSpawns.push({ x, y, z, kind: 'helmet', level: rand() > 0.6 ? 2 : 1 });
    } else {
      lootSpawns.push({ x, y, z, kind: 'grenade' });
    }
  };

  // Terrain Mesh with vertex colors per biome & elevation
  const segs = isLowDetail ? 96 : 128;
  const span = WORLD_HALF * 2 + 120;
  const terrainGeo = new THREE.PlaneGeometry(span, span, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();

  const isIron = mapId === 'ironhold';
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const vy = getTerrainHeight(vx, vz, mapId);
    pos.setY(i, vy);

    if (vy < -0.5) {
      col.set(isIron ? '#2d3b42' : '#2a6f75');
    } else if (vy < 1.35) {
      col.set(isIron ? '#7c7565' : '#c9b485'); // shoreline / riverbank
    } else if (vy > 19) {
      col.set(isIron ? '#475569' : '#64748b'); // peak rock
    } else if (vy > 11.5) {
      col.set(isIron ? '#57534e' : '#6d785a'); // highland slope
    } else {
      const jungleDist = Math.hypot(vx + 108, vz - 75);
      if (jungleDist < 68) {
        col.set(isIron ? '#384b3c' : '#2f6838');
      } else {
        const tint = (Math.sin(vx * 0.08) + Math.cos(vz * 0.08)) * 0.025;
        col.set(isIron ? '#525f4d' : '#4f7f42').offsetHSL(0, tint, tint);
      }
    }
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Extended Ocean Water Plane (horizon fade-off, zero void box!)
  const waterGeo = new THREE.PlaneGeometry(2400, 2400, 1, 1);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: isIron ? '#1d3c4a' : '#137a8c',
    roughness: 0.22,
    metalness: 0.35,
    transparent: true,
    opacity: 0.84,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = 0.0;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // Shared materials
  const cityWindowMat = new THREE.MeshStandardMaterial({
    map: textures.cityWindow,
    emissive: '#ffffff',
    emissiveMap: textures.cityWindowNight,
    emissiveIntensity: 0.05,
    roughness: 0.45,
    metalness: 0.32,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    color: isIron ? '#7b838c' : '#a8adb2',
    roughness: 0.86,
    metalness: 0.08,
  });
  const darkRoofMat = new THREE.MeshStandardMaterial({
    color: '#2c333b',
    roughness: 0.82,
    metalness: 0.22,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    roughness: 0.42,
    metalness: 0.72,
  });
  const factoryMat = new THREE.MeshStandardMaterial({
    map: textures.metalCorrugated,
    roughness: 0.62,
    metalness: 0.52,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    map: textures.brick,
    color: isIron ? '#8b8378' : '#d6c7ae',
    roughness: 0.88,
    metalness: 0.04,
  });
  const terraRoofMat = new THREE.MeshStandardMaterial({
    color: isIron ? '#5b3a31' : '#8f4332',
    roughness: 0.8,
    metalness: 0.05,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.wood,
    roughness: 0.84,
    metalness: 0.05,
  });
  const sandbagMat = new THREE.MeshStandardMaterial({
    map: textures.sandbag,
    roughness: 0.94,
    metalness: 0.02,
  });
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphalt,
    roughness: 0.88,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const lampBulbMat = new THREE.MeshBasicMaterial({ color: '#fde68a' });

  // Helper: Multi-part streetlamp
  const addStreetLamp = (x: number, z: number) => {
    const y = getTerrainHeight(x, z, mapId);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 6.2, 6), steelMat);
    pole.position.set(x, y + 3.1, z);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.14), steelMat);
    arm.position.set(x + 0.6, y + 6.1, z);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.28), lampBulbMat);
    bulb.position.set(x + 1.15, y + 6.0, z);
    group.add(pole, arm, bulb);
  };

  // Helper: Road segment connecting points
  const addRoad = (x1: number, z1: number, x2: number, z2: number, width = 8.5) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const cx = (x1 + x2) * 0.5;
    const cz = (z1 + z2) * 0.5;
    const gy = Math.max(0.6, getWalkableHeight(cx, cz, mapId) + 0.14);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(width, 0.16, len), roadMat);
    seg.position.set(cx, gy, cz);
    seg.rotation.y = Math.atan2(dx, dz);
    seg.receiveShadow = true;
    group.add(seg);
  };

  // Main Roads & Bridges
  addRoad(-115, -55, -28, -55, 10);
  addRoad(18, -55, 92, -55, 9.5);
  addRoad(-75, -92, -75, 18, 9.5);
  addRoad(88, -82, 88, 72, 9);
  addRoad(18, 18, 96, 18, 9);
  addRoad(-48, 18, -80, 18, 9);

  // 3 Bridges across the Saffron River
  for (const b of BRIDGES) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(b.width, 0.9, b.depth), concreteMat);
    deck.position.set(b.x, b.deckY - 0.45, b.z);
    deck.receiveShadow = true;
    deck.castShadow = true;
    group.add(deck);

    // Side rails & steel arches
    for (const sz of [-b.depth * 0.47, b.depth * 0.47]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(b.width, 1.15, 0.45), steelMat);
      rail.position.set(b.x, b.deckY + 0.55, b.z + sz);
      group.add(rail);
      for (let px = -10; px <= 10; px += 10) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.6, 0.45), steelMat);
        post.position.set(b.x + px, b.deckY + 1.8, b.z + sz);
        group.add(post);
      }
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(b.width - 6, 0.4, 0.42), steelMat);
      topBeam.position.set(b.x, b.deckY + 3.55, b.z + sz);
      group.add(topBeam);
    }

    // Bridge piers down into riverbed
    for (const px of [-b.width * 0.36, b.width * 0.36]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.2, 6.2, b.depth * 0.9), concreteMat);
      pier.position.set(b.x + px, b.deckY - 3.3, b.z);
      group.add(pier);
    }
  }

  // 1. MODERN CITY (Solace City / Iron Citadel) around (-75, -55)
  const cityPadY = 4.5;
  const cityBase = new THREE.Mesh(
    new THREE.BoxGeometry(78, 0.2, 74),
    new THREE.MeshStandardMaterial({ color: '#454b52', roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1 }),
  );
  cityBase.position.set(-75, cityPadY + 0.04, -55);
  cityBase.receiveShadow = true;
  group.add(cityBase);

  const cityBuildings = [
    { x: -96, z: -78, w: 14, d: 14, h: 24 },
    { x: -75, z: -80, w: 16, d: 12, h: 18 },
    { x: -53, z: -76, w: 12, d: 14, h: 28 },
    { x: -98, z: -55, w: 13, d: 16, h: 20 },
    { x: -53, z: -52, w: 13, d: 15, h: 16 },
    { x: -94, z: -32, w: 15, d: 12, h: 14 },
    { x: -73, z: -30, w: 14, d: 13, h: 22 },
    { x: -52, z: -30, w: 12, d: 12, h: 12 },
  ];
  for (const b of cityBuildings) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), cityWindowMat);
    body.position.set(b.x, cityPadY + b.h * 0.5, b.z);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const parapet = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.6, 0.9, b.d + 0.6), darkRoofMat);
    parapet.position.set(b.x, cityPadY + b.h + 0.35, b.z);
    group.add(parapet);

    const ac = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 2.2), concreteMat);
    ac.position.set(b.x + 1.5, cityPadY + b.h + 1.3, b.z - 1.2);
    group.add(ac);

    addCollider(b.x, b.z, b.w, b.d, cityPadY + b.h);
    // Loot right at building entrance/curb
    addLootSpot(b.x, b.z + b.d * 0.5 + 2.4);
    if (rand() > 0.45) addLootSpot(b.x + b.w * 0.5 + 2.2, b.z);
  }
  addStreetLamp(-64, -64);
  addStreetLamp(-84, -64);
  addStreetLamp(-64, -44);
  addStreetLamp(-84, -44);

  // Central city loot plaza fountain
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 0.6, 16), concreteMat);
  plaza.position.set(-75, cityPadY + 0.3, -55);
  group.add(plaza);
  addLootSpot(-75, -49.5, 'weapon', 'raptor_ar');
  addLootSpot(-70, -55, 'armor');

  // 2. MILITARY BASE (Fort Vance) around (88, -78)
  const milY = 5.5;
  const milBase = new THREE.Mesh(
    new THREE.BoxGeometry(68, 0.2, 62),
    new THREE.MeshStandardMaterial({ color: '#5b6157', roughness: 0.94, polygonOffset: true, polygonOffsetFactor: -1 }),
  );
  milBase.position.set(88, milY + 0.04, -78);
  milBase.receiveShadow = true;
  group.add(milBase);

  // Barracks
  for (const bz of [-96, -78]) {
    const barrack = new THREE.Mesh(new THREE.BoxGeometry(20, 6.2, 9), concreteMat);
    barrack.position.set(74, milY + 3.1, bz);
    barrack.castShadow = true;
    barrack.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(21, 0.7, 9.8), steelMat);
    roof.position.set(74, milY + 6.45, bz);
    group.add(barrack, roof);
    addCollider(74, bz, 20, 9, milY + 6.8);
    addLootSpot(74, bz + 6.2, 'weapon', 'raptor_ar');
    addLootSpot(79, bz + 6.2, 'ammo');
  }

  // Command Tower + rotating radar dish
  const tower = new THREE.Mesh(new THREE.BoxGeometry(9, 16, 9), concreteMat);
  tower.position.set(106, milY + 8, -90);
  tower.castShadow = true;
  group.add(tower);
  addCollider(106, -90, 9, 9, milY + 16);
  const radarDish = new THREE.Group();
  radarDish.position.set(106, milY + 18.2, -90);
  const dishPed = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 2.2, 8), steelMat);
  dishPed.position.y = -1.1;
  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(3.2, 12, 8, 0, Math.PI * 2, 0, 1.05),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.4, metalness: 0.5, side: THREE.DoubleSide }),
  );
  dish.rotation.x = Math.PI * 0.65;
  radarDish.add(dishPed, dish);
  group.add(radarDish);

  // Watchtowers on corners
  for (const [tx, tz] of [
    [60, -104],
    [116, -52],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(3.2, 9.5, 3.2), steelMat);
    leg.position.set(tx, milY + 4.75, tz);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.4, 5.2), concreteMat);
    cab.position.set(tx, milY + 10.6, tz);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.5, 5.8), darkRoofMat);
    cap.position.set(tx, milY + 12.4, tz);
    group.add(leg, cab, cap);
    addCollider(tx, tz, 3.6, 3.6, milY + 12.6);
  }

  // Helipad circle
  const heli = new THREE.Mesh(
    new THREE.CylinderGeometry(8.5, 8.8, 0.28, 24),
    new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 }),
  );
  heli.position.set(104, milY + 0.14, -64);
  const hRing = new THREE.Mesh(
    new THREE.RingGeometry(6.6, 7.3, 24),
    new THREE.MeshBasicMaterial({ color: '#f5a623', side: THREE.DoubleSide }),
  );
  hRing.rotation.x = -Math.PI / 2;
  hRing.position.set(104, milY + 0.3, -64);
  group.add(heli, hRing);
  addLootSpot(104, -64, 'weapon', 'falcon_dmr');
  addLootSpot(100, -64, 'armor');

  // Sandbag cover walls
  for (const [sx, sz, rot] of [
    [88, -60, 0],
    [66, -64, Math.PI / 2],
    [94, -84, 0],
  ]) {
    const sb = new THREE.Mesh(new THREE.BoxGeometry(7.5, 1.35, 1.2), sandbagMat);
    sb.position.set(sx, milY + 0.68, sz);
    sb.rotation.y = rot;
    sb.castShadow = true;
    group.add(sb);
    addCollider(sx, sz, rot === 0 ? 7.5 : 1.4, rot === 0 ? 1.4 : 7.5, milY + 1.4);
  }

  // 3. AIRPORT (Skyline Airfield) around (112, 88)
  const airY = 3.8;
  const runwayMesh = new THREE.Mesh(
    new THREE.BoxGeometry(22, 0.24, 96),
    new THREE.MeshStandardMaterial({ map: textures.runway, roughness: 0.84, metalness: 0.06, polygonOffset: true, polygonOffsetFactor: -1 }),
  );
  runwayMesh.position.set(122, airY + 0.08, 88);
  runwayMesh.receiveShadow = true;
  group.add(runwayMesh);

  // Two open-sided aircraft hangars
  for (const hz of [66, 108]) {
    const hw = 18;
    const hd = 16;
    const wallL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 8.5, hd), factoryMat);
    wallL.position.set(92 - hw * 0.5, airY + 4.25, hz);
    const wallR = wallL.clone();
    wallR.position.x = 92 + hw * 0.5;
    const backW = new THREE.Mesh(new THREE.BoxGeometry(hw, 8.5, 1.1), factoryMat);
    backW.position.set(92, airY + 4.25, hz - hd * 0.5);
    const roofH = new THREE.Mesh(new THREE.CylinderGeometry(hw * 0.52, hw * 0.52, hd + 0.8, 12, 1, false, 0, Math.PI), steelMat);
    roofH.rotation.z = Math.PI / 2;
    roofH.rotation.y = Math.PI / 2;
    roofH.scale.set(1, 0.35, 1);
    roofH.position.set(92, airY + 8.5, hz);
    group.add(wallL, wallR, backW, roofH);
    addCollider(92 - hw * 0.5, hz, 1.2, hd, airY + 8.5);
    addCollider(92 + hw * 0.5, hz, 1.2, hd, airY + 8.5);
    addCollider(92, hz - hd * 0.5, hw, 1.2, airY + 8.5);
    // Loot right inside open hangars!
    addLootSpot(92, hz, 'weapon', hz === 66 ? 'raptor_ar' : 'jackal_smg');
    addLootSpot(96, hz + 3, 'medkit');
    addLootSpot(88, hz - 2, 'energy');
  }

  // Control Tower
  const atcBase = new THREE.Mesh(new THREE.BoxGeometry(7, 17, 7), concreteMat);
  atcBase.position.set(82, airY + 8.5, 42);
  atcBase.castShadow = true;
  const atcGlass = new THREE.Mesh(new THREE.BoxGeometry(10, 4.2, 10), cityWindowMat);
  atcGlass.position.set(82, airY + 18.2, 42);
  const atcCap = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.8, 11.2), darkRoofMat);
  atcCap.position.set(82, airY + 20.6, 42);
  group.add(atcBase, atcGlass, atcCap);
  addCollider(82, 42, 7.2, 7.2, airY + 20.6);

  // 4. ABANDONED FACTORY (Rustworks) around (10, -12)
  const facY = 3.8;
  const warehouse = new THREE.Mesh(new THREE.BoxGeometry(26, 9.5, 16), factoryMat);
  warehouse.position.set(12, facY + 4.75, -14);
  warehouse.castShadow = true;
  warehouse.receiveShadow = true;
  group.add(warehouse);
  addCollider(12, -14, 26, 16, facY + 9.5);
  // Smokestacks
  for (const sx of [2, 12]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 22, 10), concreteMat);
    stack.position.set(sx, facY + 11, -24);
    stack.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.18, 2.2, 10), terraRoofMat);
    stripe.position.set(sx, facY + 18.5, -24);
    group.add(stack, stripe);
    addCollider(sx, -24, 2.6, 2.6, facY + 22);
  }
  // Shipping containers
  const contColors = ['#b91c1c', '#1d4ed8', '#d97706', '#15803d'];
  const containers = [
    { x: 24, z: 2, yaw: 0 },
    { x: 30, z: 2, yaw: 0 },
    { x: -4, z: 0, yaw: Math.PI / 2 },
    { x: 14, z: 10, yaw: 0 },
  ];
  containers.forEach((c, i) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 3.0, 8.2),
      new THREE.MeshStandardMaterial({ color: contColors[i % contColors.length], roughness: 0.65, metalness: 0.35 }),
    );
    mesh.position.set(c.x, facY + 1.5, c.z);
    mesh.rotation.y = c.yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    addCollider(c.x, c.z, c.yaw === 0 ? 3.2 : 8.2, c.yaw === 0 ? 8.2 : 3.2, facY + 3.0);
  });
  addLootSpot(6, -3, 'weapon', 'titan12');
  addLootSpot(18, -3, 'energy');
  addLootSpot(22, 10, 'armor');

  // 5. SMALL VILLAGES (Kestrel Village & Port Ash)
  const addHouse = (x: number, z: number, w = 8.5, d = 7.5, h = 4.6) => {
    const gy = getTerrainHeight(x, z, mapId);
    if (gy < 1.2) return;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), brickMat);
    body.position.set(x, gy + h * 0.5, z);
    body.castShadow = true;
    body.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 3.2, 4), terraRoofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(x, gy + h + 1.55, z);
    roof.castShadow = true;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.5, 0.25), woodMat);
    door.position.set(x, gy + 1.25, z + d * 0.5 + 0.08);
    group.add(body, roof, door);
    addCollider(x, z, w, d, gy + h + 2);
    addLootSpot(x, z + d * 0.5 + 2.0);
  };

  // Kestrel Village
  [
    [28, 26],
    [42, 24],
    [24, 42],
    [44, 40],
    [54, 34],
  ].forEach(([hx, hz]) => addHouse(hx, hz));

  // Port Ash (south coast village)
  [
    [-34, 138],
    [-16, 134],
    [-4, 148],
    [-28, 158],
    [14, 140],
  ].forEach(([hx, hz]) => addHouse(hx, hz, 8, 7, 4.4));

  // Wooden dock at Port Ash
  const dock = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.45, 22), woodMat);
  dock.position.set(-20, 1.35, 184);
  group.add(dock);

  // 6. DENSE JUNGLE & SCATTERED TREES (InstancedMesh for crisp Android framerate!)
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4028', roughness: 0.94, metalness: 0.02 });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: isIron ? '#385741' : '#2d7a3c',
    roughness: 0.86,
    metalness: 0.04,
  });
  const treeCount = isLowDetail ? 190 : 320;
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.46, 5.2, 6);
  trunkGeo.translate(0, 2.6, 0);
  const canopyGeo = new THREE.ConeGeometry(2.8, 5.8, 7);
  canopyGeo.translate(0, 6.4, 0);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
  trunkInst.castShadow = !isLowDetail;
  canopyInst.castShadow = !isLowDetail;
  canopyInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const cTint = new THREE.Color();
  let placedTrees = 0;

  const isClearOfPOI = (x: number, z: number): boolean => {
    if (Math.hypot(x + 75, z + 55) < 42) return false; // city
    if (Math.hypot(x - 88, z + 78) < 38) return false; // mil base
    if (Math.hypot(x - 108, z - 88) < 48) return false; // airport
    if (Math.hypot(x - 10, z + 12) < 28) return false; // factory
    if (Math.hypot(x - 35, z - 32) < 22) return false; // kestrel
    if (Math.hypot(x + 20, z - 145) < 24) return false; // port ash
    if (Math.abs(x - riverCenterX(z)) < 14 && z > -100 && z < 210) return false; // river
    return true;
  };

  for (let attempt = 0; attempt < treeCount * 6 && placedTrees < treeCount; attempt++) {
    // Bias 55% of trees into Dense Jungle SW
    let x: number;
    let z: number;
    if (placedTrees < treeCount * 0.52) {
      x = -108 + (rand() - 0.5) * 115;
      z = 75 + (rand() - 0.5) * 115;
    } else {
      x = (rand() - 0.5) * (WORLD_HALF * 1.82);
      z = (rand() - 0.5) * (WORLD_HALF * 1.82);
    }
    if (Math.hypot(x, z) > WORLD_HALF - 26) continue;
    if (!isClearOfPOI(x, z)) continue;
    const y = getTerrainHeight(x, z, mapId);
    if (y < 1.2 || y > 17) continue;

    const sc = 0.78 + rand() * 0.65;
    dummy.position.set(x, y - 0.15, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
    dummy.scale.set(sc, sc * (0.9 + rand() * 0.35), sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(placedTrees, dummy.matrix);
    canopyInst.setMatrixAt(placedTrees, dummy.matrix);
    cTint.set(isIron ? '#385741' : '#2d7a3c').offsetHSL((rand() - 0.5) * 0.04, 0, (rand() - 0.5) * 0.12);
    canopyInst.setColorAt(placedTrees, cTint);
    if (placedTrees % 4 === 0 && sc > 0.9) {
      addCollider(x, z, 0.9, 0.9, y + 6, true);
    }
    placedTrees++;
  }
  trunkInst.count = placedTrees;
  canopyInst.count = placedTrees;
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  group.add(trunkInst, canopyInst);

  // 7. MOUNTAINS & ROCK BOULDERS (InstancedMesh)
  const rockCount = isLowDetail ? 75 : 130;
  const rockGeo = new THREE.DodecahedronGeometry(2.1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: isIron ? '#4f555c' : '#6f7479', roughness: 0.92, metalness: 0.06 });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = !isLowDetail;
  rockInst.receiveShadow = true;
  let placedRocks = 0;
  for (let attempt = 0; attempt < rockCount * 5 && placedRocks < rockCount; attempt++) {
    const x = placedRocks < rockCount * 0.55 ? -14 + (rand() - 0.5) * 140 : (rand() - 0.5) * (WORLD_HALF * 1.85);
    const z = placedRocks < rockCount * 0.55 ? -136 + (rand() - 0.5) * 80 : (rand() - 0.5) * (WORLD_HALF * 1.85);
    if (!isClearOfPOI(x, z)) continue;
    const y = getTerrainHeight(x, z, mapId);
    if (y < 0.8) continue;
    const s = 0.65 + rand() * 1.4;
    dummy.position.set(x, y + s * 0.5, z);
    dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    dummy.scale.set(s * 1.2, s * 0.85, s);
    dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, dummy.matrix);
    if (s > 1.25) {
      addCollider(x, z, s * 2.1, s * 2.1, y + s * 1.5, true);
    }
    placedRocks++;
  }
  rockInst.count = placedRocks;
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // Additional scattered jungle & ridge loot
  for (let i = 0; i < 18; i++) {
    const lx = -108 + (rand() - 0.5) * 90;
    const lz = 75 + (rand() - 0.5) * 90;
    addLootSpot(lx, lz);
  }

  // Vehicle spawns on roads, airport, city, military base
  vehicleSpawns.push(
    { x: -62, z: -55, yaw: Math.PI / 2, kind: 'jeep', color: '#3b4f3a' },
    { x: 64, z: -55, yaw: -Math.PI / 2, kind: 'buggy', color: '#c27829' },
    { x: 112, z: 48, yaw: Math.PI, kind: 'jeep', color: '#475569' },
    { x: 26, z: 18, yaw: Math.PI / 2, kind: 'buggy', color: '#9f2a2a' },
    { x: -54, z: 18, yaw: 0, kind: 'jeep', color: '#2b4c6f' },
    { x: -2, z: 122, yaw: 0, kind: 'buggy', color: '#d9a841' },
  );

  // Training Ground special target range near Kestrel Village
  if (isTraining) {
    const rangeX = 0;
    const rangeZ = 0;
    const gy = getWalkableHeight(rangeX, rangeZ, mapId);
    // Weapon supply lineup
    const rackWeapons: WeaponId[] = ['raptor_ar', 'jackal_smg', 'titan12', 'falcon_dmr', 'phantom_lmg', 'viper9'];
    rackWeapons.forEach((wid, idx) => {
      addLootSpot(rangeX - 7.5 + idx * 3, rangeZ + 12, 'weapon', wid);
    });
    addLootSpot(rangeX - 6, rangeZ + 15, 'medkit');
    addLootSpot(rangeX - 3, rangeZ + 15, 'energy');
    addLootSpot(rangeX, rangeZ + 15, 'armor');
    addLootSpot(rangeX + 3, rangeZ + 15, 'grenade');

    // Armored silhouette targets
    const targetMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45, metalness: 0.25 });
    const postMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6, metalness: 0.6 });
    for (let i = 0; i < 8; i++) {
      const tx = rangeX - 14 + (i % 4) * 9.5;
      const tz = rangeZ - (i < 4 ? 14 : 28);
      const ty = getWalkableHeight(tx, tz, mapId);
      const tg = new THREE.Group();
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.0, 0.4), postMat);
      stand.position.y = 0.5;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 0.2), targetMat);
      plate.position.y = 1.4;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.22), new THREE.MeshStandardMaterial({ color: '#f5a623' }));
      head.position.y = 2.35;
      tg.add(stand, plate, head);
      tg.position.set(tx, Math.max(gy - 1, ty), tz);
      group.add(tg);
      trainingTargets.push({
        mesh: tg,
        baseX: tx,
        baseZ: tz,
        phase: i * 1.1,
        speed: i >= 4 ? 1.8 : 0,
        alive: true,
        respawnTimer: 0,
        hp: 60,
      });
    }
  }

  return {
    group,
    colliders,
    lootSpawns,
    vehicleSpawns,
    cityWindowMat,
    lampBulbMat,
    waterMesh,
    radarDish,
    trainingTargets,
    dispose: () => {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
    },
  };
}
