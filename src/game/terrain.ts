import { getMapDef, WORLD_HALF } from './catalog';
import type { MapId } from './types';

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    v += amp * smoothNoise(x * freq, z * freq);
    freq *= 2.02;
    amp *= 0.48;
  }
  return v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// River curve X coordinate as a function of Z
export function riverCenterX(z: number): number {
  return Math.sin(z * 0.0155) * 44 - 16 + Math.cos(z * 0.008) * 14;
}

// Three bridges spanning the Saffron River
export const BRIDGES = [
  { z: -55, x: riverCenterX(-55), width: 28, depth: 10.5, deckY: 3.1 },
  { z: 18, x: riverCenterX(18), width: 28, depth: 10.5, deckY: 3.1 },
  { z: 98, x: riverCenterX(98), width: 28, depth: 10.5, deckY: 3.1 },
];

// Flat pads for major POIs so buildings sit cleanly on level ground
const FLAT_PADS = [
  { x: -75, z: -55, r: 46, y: 4.5 }, // Modern City
  { x: 88, z: -78, r: 42, y: 5.5 }, // Military Base
  { x: 112, z: 88, r: 58, y: 3.8 }, // Airport
  { x: 10, z: -12, r: 28, y: 3.8 }, // Abandoned Factory
  { x: 35, z: 32, r: 26, y: 4.0 }, // Kestrel Village
  { x: -20, z: 145, r: 28, y: 3.4 }, // Port Ash
];

export function isInsideBridge(x: number, z: number): { onBridge: boolean; deckY: number } {
  for (let i = 0; i < BRIDGES.length; i++) {
    const b = BRIDGES[i];
    if (Math.abs(x - b.x) <= b.width * 0.5 && Math.abs(z - b.z) <= b.depth * 0.5) {
      return { onBridge: true, deckY: b.deckY };
    }
  }
  return { onBridge: false, deckY: 0 };
}

export function getTerrainHeight(x: number, z: number, mapId: MapId = 'solaris'): number {
  const dist = Math.hypot(x, z);
  const edge = WORLD_HALF - 18;
  const islandMask = 1 - smoothstep(edge - 46, edge + 24, dist);

  const ridgeAmp = mapId === 'ironhold' ? 14 : 9.5;
  const n = fbm(x * 0.014 + 4.2, z * 0.014 + 1.9);
  let h = (n - 0.34) * ridgeAmp + 2.4;

  // Twin Peaks mountain cluster in the north
  const m1 = Math.max(0, 1 - Math.hypot(x + 18, z + 138) / 56);
  const m2 = Math.max(0, 1 - Math.hypot(x - 28, z + 150) / 48);
  const m3 = Math.max(0, 1 - Math.hypot(x + 142, z + 12) / 52);
  const peakBoost = mapId === 'ironhold' ? 38 : 30;
  h += (m1 * m1 + m2 * m2 * 0.85 + m3 * m3 * 0.65) * peakBoost;

  // Gentle rolling hills in Emerald Canopy jungle (SW)
  const jungle = Math.max(0, 1 - Math.hypot(x + 108, z - 75) / 62);
  h += jungle * 5.2 * (smoothNoise(x * 0.04, z * 0.04) * 0.8 + 0.2);

  // Apply island drop-off into ocean
  h = h * islandMask - (1 - islandMask) * 8.5;

  // Blend flat pads for city, base, airport, factory, villages
  for (let i = 0; i < FLAT_PADS.length; i++) {
    const p = FLAT_PADS[i];
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r + 18) {
      const w = 1 - smoothstep(p.r - 4, p.r + 18, d);
      h = h * (1 - w) + p.y * w;
    }
  }

  // Carve winding river running North-to-South through the island
  if (z > -105 && z < 235) {
    const rx = riverCenterX(z);
    const rd = Math.abs(x - rx);
    if (rd < 19) {
      const fadeEnd = smoothstep(-105, -75, z);
      const bank = (1 - smoothstep(6.5, 19, rd)) * fadeEnd;
      const riverBed = -2.2;
      h = h * (1 - bank) + riverBed * bank;
    }
  }

  return h;
}

export function getWalkableHeight(x: number, z: number, mapId: MapId = 'solaris'): number {
  const bridge = isInsideBridge(x, z);
  const terrain = getTerrainHeight(x, z, mapId);
  if (bridge.onBridge) {
    return Math.max(terrain, bridge.deckY);
  }
  return terrain;
}

export function isWaterAt(x: number, z: number, mapId: MapId = 'solaris'): boolean {
  if (isInsideBridge(x, z).onBridge) return false;
  return getTerrainHeight(x, z, mapId) < -0.15;
}

export function getZoneName(x: number, z: number, mapId: MapId = 'solaris'): string {
  const map = getMapDef(mapId);
  if (Math.hypot(x, z) > WORLD_HALF - 10) return 'Open Ocean';
  let best = map.pois[0];
  let bestDist = Infinity;
  for (const poi of map.pois) {
    const d = Math.hypot(x - poi.x, z - poi.z);
    if (d < bestDist) {
      bestDist = d;
      best = poi;
    }
  }
  if (bestDist < 58) return best.name;
  const rx = riverCenterX(z);
  if (Math.abs(x - rx) < 16 && z > -100 && z < 200) return 'Saffron River';
  return `${best.name} Outskirts`;
}
