import type {
  CharacterDef,
  GameModeDef,
  MapDef,
  WeaponDef,
  WeaponId,
  WeaponSkinId,
} from './types';

export const WORLD_HALF = 240; // 480x480 playable island
export const WATER_LEVEL = 0;

export const GAME_MODES: GameModeDef[] = [
  {
    id: 'solo',
    name: 'Solo Battle Royale',
    shortDesc: '50 combatants, every survivor for themselves.',
    players: 50,
    teamSize: 1,
    hasZone: true,
    botDifficulty: 1.0,
  },
  {
    id: 'duo',
    name: 'Duo Battle Royale',
    shortDesc: 'Team up with an AI partner against 24 rival duos.',
    players: 50,
    teamSize: 2,
    hasZone: true,
    botDifficulty: 1.05,
  },
  {
    id: 'squad',
    name: 'Squad Battle Royale',
    shortDesc: 'Command a 4-operator squad in full-scale combat.',
    players: 50,
    teamSize: 4,
    hasZone: true,
    botDifficulty: 1.1,
  },
  {
    id: 'training',
    name: 'Training Ground',
    shortDesc: 'Practice aim, weapons, recoil, and driving with no storm.',
    players: 1,
    teamSize: 1,
    hasZone: false,
    botDifficulty: 0.5,
  },
  {
    id: 'offline_ai',
    name: 'Offline AI Battle',
    shortDesc: 'Fast-paced 30-bot skirmish with aggressive AI opponents.',
    players: 30,
    teamSize: 1,
    hasZone: true,
    botDifficulty: 1.25,
  },
];

export const MAPS: MapDef[] = [
  {
    id: 'solaris',
    name: 'Solaris Island',
    subtitle: 'Tropical Coastal Archipelago',
    description:
      'Sun-drenched island with Solace City, Fort Vance military base, Emerald Canopy jungle, Skyline Airfield, twin mountain peaks, rivers, bridges, and Rustworks factory.',
    size: WORLD_HALF * 2,
    accent: '#22c55e',
    defaultTime: 'day',
    defaultWeather: 'clear',
    pois: [
      { name: 'Solace City', x: -75, z: -55, kind: 'city' },
      { name: 'Fort Vance', x: 88, z: -78, kind: 'military' },
      { name: 'Emerald Canopy', x: -108, z: 75, kind: 'jungle' },
      { name: 'Kestrel Village', x: 35, z: 32, kind: 'village' },
      { name: 'Port Ash', x: -20, z: 145, kind: 'village' },
      { name: 'Skyline Airfield', x: 112, z: 88, kind: 'airport' },
      { name: 'Twin Peaks', x: -14, z: -136, kind: 'mountain' },
      { name: 'Rustworks', x: 10, z: -12, kind: 'factory' },
    ],
  },
  {
    id: 'ironhold',
    name: 'Ironhold Ridge',
    subtitle: 'High-Altitude Tactical Dusk',
    description:
      'Slate highland terrain with steeper mountain passes, industrial factory yards, stormy coastal winds, and moody golden-hour contrast.',
    size: WORLD_HALF * 2,
    accent: '#f5a623',
    defaultTime: 'sunset',
    defaultWeather: 'mist',
    pois: [
      { name: 'Iron Citadel', x: -75, z: -55, kind: 'city' },
      { name: 'Vanguard Outpost', x: 88, z: -78, kind: 'military' },
      { name: 'Pine Hollow', x: -108, z: 75, kind: 'jungle' },
      { name: 'Ashbrook', x: 35, z: 32, kind: 'village' },
      { name: 'Harbor Seven', x: -20, z: 145, kind: 'village' },
      { name: 'Ridge Airfield', x: 112, z: 88, kind: 'airport' },
      { name: 'Obsidian Spire', x: -14, z: -136, kind: 'mountain' },
      { name: 'Smelter Yard', x: 10, z: -12, kind: 'factory' },
    ],
  },
];

export const WEAPON_SKINS: Array<{
  id: WeaponSkinId;
  name: string;
  cost: number;
  tint: string;
  accent: string;
  metalness: number;
  roughness: number;
}> = [
  { id: 'standard', name: 'Factory Steel', cost: 0, tint: '#363d44', accent: '#6b7280', metalness: 0.72, roughness: 0.42 },
  { id: 'desert_camo', name: 'Dune Tactical', cost: 250, tint: '#b5986b', accent: '#6e5b3e', metalness: 0.28, roughness: 0.72 },
  { id: 'cobalt', name: 'Cobalt Pulse', cost: 450, tint: '#214d73', accent: '#38bdf8', metalness: 0.68, roughness: 0.34 },
  { id: 'obsidian', name: 'Obsidian Ops', cost: 650, tint: '#161b20', accent: '#ef4444', metalness: 0.85, roughness: 0.24 },
  { id: 'gold_apex', name: 'Sovereign Gold', cost: 1000, tint: '#c9972e', accent: '#fef08a', metalness: 0.92, roughness: 0.18 },
];

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  viper9: {
    id: 'viper9',
    name: 'Viper-9',
    category: 'Pistol',
    damage: 18,
    fireRate: 4.5,
    magSize: 15,
    reloadTime: 1.15,
    range: 85,
    spread: 0.032,
    adsSpread: 0.012,
    pellets: 1,
    adsFov: 56,
    recoil: 0.008,
    color: '#94a3b8',
    barrelLength: 0.34,
    auto: false,
  },
  raptor_ar: {
    id: 'raptor_ar',
    name: 'Raptor AR',
    category: 'Assault Rifle',
    damage: 25,
    fireRate: 7.5,
    magSize: 30,
    reloadTime: 1.65,
    range: 175,
    spread: 0.028,
    adsSpread: 0.007,
    pellets: 1,
    adsFov: 46,
    recoil: 0.011,
    color: '#f5a623',
    barrelLength: 0.72,
    auto: true,
  },
  jackal_smg: {
    id: 'jackal_smg',
    name: 'Jackal SMG',
    category: 'SMG',
    damage: 17,
    fireRate: 11.2,
    magSize: 35,
    reloadTime: 1.35,
    range: 105,
    spread: 0.044,
    adsSpread: 0.018,
    pellets: 1,
    adsFov: 52,
    recoil: 0.009,
    color: '#38bdf8',
    barrelLength: 0.52,
    auto: true,
  },
  titan12: {
    id: 'titan12',
    name: 'Titan-12',
    category: 'Shotgun',
    damage: 16,
    fireRate: 1.35,
    magSize: 6,
    reloadTime: 1.9,
    range: 36,
    spread: 0.115,
    adsSpread: 0.075,
    pellets: 6,
    adsFov: 56,
    recoil: 0.036,
    color: '#ef4444',
    barrelLength: 0.68,
    auto: false,
  },
  falcon_dmr: {
    id: 'falcon_dmr',
    name: 'Falcon DMR',
    category: 'Marksman',
    damage: 64,
    fireRate: 1.65,
    magSize: 10,
    reloadTime: 2.0,
    range: 260,
    spread: 0.018,
    adsSpread: 0.0016,
    pellets: 1,
    adsFov: 28,
    recoil: 0.028,
    color: '#a855f7',
    barrelLength: 0.94,
    auto: false,
  },
  phantom_lmg: {
    id: 'phantom_lmg',
    name: 'Phantom LMG',
    category: 'LMG',
    damage: 32,
    fireRate: 8.6,
    magSize: 60,
    reloadTime: 2.35,
    range: 195,
    spread: 0.032,
    adsSpread: 0.009,
    pellets: 1,
    adsFov: 44,
    recoil: 0.012,
    color: '#facc15',
    barrelLength: 0.86,
    auto: true,
    airdropOnly: true,
  },
};

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'kael',
    name: 'Kael',
    role: 'Vanguard Striker',
    bio: 'Balanced front-line specialist trained for urban breach ops.',
    cost: 0,
    bodyScale: 1.0,
    headgear: 'helmet',
    skinTone: '#d9a47a',
    skins: [
      { id: 'kael_default', name: 'Field Olive', cost: 0, primary: '#495a46', secondary: '#2c332d', accent: '#f5a623', armor: '#3a403a', helmet: '#495a46', visor: '#1e293b' },
      { id: 'kael_night', name: 'Night Ops', cost: 200, primary: '#1f2937', secondary: '#111827', accent: '#38bdf8', armor: '#2c3545', helmet: '#161f2c', visor: '#0ea5e9' },
      { id: 'kael_apex', name: 'Solar Vanguard', cost: 500, primary: '#a8641f', secondary: '#2a221c', accent: '#fde047', armor: '#3b3026', helmet: '#d98c24', visor: '#f59e0b' },
    ],
  },
  {
    id: 'nadia',
    name: 'Nadia',
    role: 'Urban Recon',
    bio: 'Swift rooftop scout built for fast city flanking.',
    cost: 0,
    bodyScale: 0.94,
    headgear: 'cap',
    skinTone: '#c68d65',
    skins: [
      { id: 'nadia_default', name: 'Slate Runner', cost: 0, primary: '#35495e', secondary: '#1e293b', accent: '#38bdf8', armor: '#26323e', helmet: '#253445', visor: '#0ea5e9' },
      { id: 'nadia_crimson', name: 'Crimson Vector', cost: 220, primary: '#7f1d1d', secondary: '#1f1616', accent: '#fb7185', armor: '#2f2222', helmet: '#991b1b', visor: '#fca5a5' },
    ],
  },
  {
    id: 'rohan',
    name: 'Rohan',
    role: 'Desert Marksman',
    bio: 'Patient long-range spotter across dunes and highland ridges.',
    cost: 0,
    bodyScale: 1.0,
    headgear: 'goggles',
    skinTone: '#b87d56',
    skins: [
      { id: 'rohan_default', name: 'Sandhawk', cost: 0, primary: '#b38d62', secondary: '#4d3b28', accent: '#facc15', armor: '#6b533b', helmet: '#8c6d4a', visor: '#d97706' },
      { id: 'rohan_storm', name: 'Dust Storm', cost: 250, primary: '#57534e', secondary: '#292524', accent: '#f97316', armor: '#44403c', helmet: '#57534e', visor: '#fb923c' },
    ],
  },
  {
    id: 'zara',
    name: 'Zara',
    role: 'Cyber Medic',
    bio: 'Field trauma expert who dominates late-zone rotations.',
    cost: 0,
    bodyScale: 0.94,
    headgear: 'visor',
    skinTone: '#9b6b4d',
    skins: [
      { id: 'zara_default', name: 'Pulse White', cost: 0, primary: '#cbd5e1', secondary: '#1e293b', accent: '#10b981', armor: '#334155', helmet: '#e2e8f0', visor: '#10b981' },
      { id: 'zara_hazard', name: 'Hazard Bio', cost: 300, primary: '#0f766e', secondary: '#132a27', accent: '#5eead4', armor: '#1f3b37', helmet: '#14b8a6', visor: '#99f6e4' },
    ],
  },
  {
    id: 'viktor',
    name: 'Viktor',
    role: 'Heavy Breacher',
    bio: 'Armored juggernaut built for bunker pushes and holdouts.',
    cost: 200,
    bodyScale: 1.07,
    headgear: 'helmet',
    skinTone: '#dfb394',
    skins: [
      { id: 'viktor_default', name: 'Ironclad', cost: 0, primary: '#475569', secondary: '#1e293b', accent: '#ef4444', armor: '#334155', helmet: '#3f4b5a', visor: '#ef4444' },
      { id: 'viktor_olive', name: 'Siege Tank', cost: 280, primary: '#3f4e37', secondary: '#1d2419', accent: '#f5a623', armor: '#2e3827', helmet: '#4b5b42', visor: '#facc15' },
    ],
  },
  {
    id: 'meera',
    name: 'Meera',
    role: 'Jungle Scout',
    bio: 'Silent tracker adapted to thick foliage and river crossings.',
    cost: 200,
    bodyScale: 0.95,
    headgear: 'hood',
    skinTone: '#b07850',
    skins: [
      { id: 'meera_default', name: 'Moss Ghost', cost: 0, primary: '#2d5a43', secondary: '#182b21', accent: '#86efac', armor: '#233b2e', helmet: '#254a36', visor: '#22c55e' },
      { id: 'meera_autumn', name: 'Amber Fern', cost: 250, primary: '#854d0e', secondary: '#2c1f10', accent: '#fde047', armor: '#453017', helmet: '#713f12', visor: '#fbbf24' },
    ],
  },
  {
    id: 'tarek',
    name: 'Tarek',
    role: 'Airfield Pilot',
    bio: 'Precision drop expert comfortable behind any wheel.',
    cost: 250,
    bodyScale: 1.0,
    headgear: 'goggles',
    skinTone: '#c88d64',
    skins: [
      { id: 'tarek_default', name: 'Skyline Ace', cost: 0, primary: '#1d4ed8', secondary: '#1e293b', accent: '#f5a623', armor: '#334155', helmet: '#1e3a8a', visor: '#facc15' },
      { id: 'tarek_asphalt', name: 'Stealth Wing', cost: 320, primary: '#27272a', secondary: '#18181b', accent: '#f97316', armor: '#3f3f46', helmet: '#27272a', visor: '#fb923c' },
    ],
  },
  {
    id: 'elena',
    name: 'Elena',
    role: 'Frost Sniper',
    bio: 'High-altitude sharpshooter calibrated for ridge warfare.',
    cost: 300,
    bodyScale: 0.96,
    headgear: 'beret',
    skinTone: '#e8c4aa',
    skins: [
      { id: 'elena_default', name: 'Glacier', cost: 0, primary: '#64748b', secondary: '#e2e8f0', accent: '#38bdf8', armor: '#475569', helmet: '#0284c7', visor: '#bae6fd' },
      { id: 'elena_onyx', name: 'Arctic Onyx', cost: 350, primary: '#1e293b', secondary: '#f1f5f9', accent: '#06b6d4', armor: '#334155', helmet: '#0f172a', visor: '#22d3ee' },
    ],
  },
  {
    id: 'dante',
    name: 'Dante',
    role: 'Iron Mercenary',
    bio: 'Veteran contractor outfitted for sustained firefights.',
    cost: 350,
    bodyScale: 1.05,
    headgear: 'beret',
    skinTone: '#a97455',
    skins: [
      { id: 'dante_default', name: 'Red Syndicate', cost: 0, primary: '#991b1b', secondary: '#1c1917', accent: '#f5a623', armor: '#292524', helmet: '#7f1d1d', visor: '#fbbf24' },
      { id: 'dante_brass', name: 'Brass Hound', cost: 400, primary: '#78350f', secondary: '#1c1917', accent: '#fcd34d', armor: '#451a03', helmet: '#92400e', visor: '#fde68a' },
    ],
  },
  {
    id: 'sora',
    name: 'Sora',
    role: 'Night Ghost',
    bio: 'Stealth operative built for dark circles and close ambushes.',
    cost: 400,
    bodyScale: 0.94,
    headgear: 'hood',
    skinTone: '#e6c0a2',
    skins: [
      { id: 'sora_default', name: 'Phantom Indigo', cost: 0, primary: '#312e81', secondary: '#0f172a', accent: '#c084fc', armor: '#1e1b4b', helmet: '#3730a3', visor: '#e879f9' },
      { id: 'sora_gold', name: 'Eclipse Gold', cost: 480, primary: '#171717', secondary: '#0a0a0a', accent: '#f5a623', armor: '#262626', helmet: '#171717', visor: '#facc15' },
    ],
  },
];

export const BOT_NAMES = [
  'Asher', 'Vance', 'Kira', 'Milo', 'Soren', 'Juno', 'Zane', 'Freya', 'Knox', 'Iris',
  'Axel', 'Nova', 'Caleb', 'Lyra', 'Orion', 'Tessa', 'Damon', 'Maya', 'Felix', 'Rhea',
  'Gideon', 'Cleo', 'Rowan', 'Vera', 'Cole', 'Amara', 'Bram', 'Nora', 'Drake', 'Kaya',
  'Malik', 'Sienna', 'Elias', 'Zuri', 'Quinn', 'Leila', 'Marco', 'Yuki', 'Victor', 'Hana',
  'Tariq', 'Ines', 'Nikhil', 'Sofia', 'Arjun', 'Lina', 'Dev', 'Chloe', 'Rafael', 'Kiran',
];

export function getCharacter(id: string): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

export function getCharacterSkin(charId: string, skinId?: string) {
  const ch = getCharacter(charId);
  return ch.skins.find((s) => s.id === skinId) ?? ch.skins[0];
}

export function getWeaponSkin(id: WeaponSkinId) {
  return WEAPON_SKINS.find((s) => s.id === id) ?? WEAPON_SKINS[0];
}

export function getMapDef(id: string): MapDef {
  return MAPS.find((m) => m.id === id) ?? MAPS[0];
}

export function getGameModeDef(id: string): GameModeDef {
  return GAME_MODES.find((m) => m.id === id) ?? GAME_MODES[0];
}
