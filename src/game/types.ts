export type AppScreen = 'menu' | 'playing' | 'paused' | 'victory' | 'eliminated';

export type MatchStage = 'plane' | 'freefall' | 'parachute' | 'combat';

export type GameModeId = 'solo' | 'duo' | 'squad' | 'training' | 'offline_ai';

export type MapId = 'solaris' | 'ironhold';

export type WeatherMode = 'clear' | 'mist' | 'rain';

export type TimePreset = 'day' | 'sunset' | 'night' | 'auto';

export type GraphicsQuality = 'high' | 'balanced' | 'eco';

export type WeaponId =
  | 'viper9'
  | 'raptor_ar'
  | 'jackal_smg'
  | 'titan12'
  | 'falcon_dmr'
  | 'phantom_lmg';

export type WeaponSkinId = 'standard' | 'obsidian' | 'cobalt' | 'gold_apex' | 'desert_camo';

export type MobileControlsMode = 'auto' | 'on' | 'off';

export interface CharacterSkin {
  id: string;
  name: string;
  cost: number;
  primary: string;
  secondary: string;
  accent: string;
  armor: string;
  helmet: string;
  visor: string;
}

export interface CharacterDef {
  id: string;
  name: string;
  role: string;
  bio: string;
  cost: number;
  bodyScale: number;
  headgear: 'helmet' | 'cap' | 'hood' | 'beret' | 'goggles' | 'visor';
  skinTone: string;
  skins: CharacterSkin[];
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  category: 'Pistol' | 'Assault Rifle' | 'SMG' | 'Shotgun' | 'Marksman' | 'LMG';
  damage: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number; // seconds
  range: number;
  spread: number; // radians base
  adsSpread: number;
  pellets: number;
  adsFov: number;
  recoil: number;
  color: string;
  barrelLength: number;
  auto: boolean;
  airdropOnly?: boolean;
}

export interface WeaponSlotState {
  id: WeaponId;
  ammoInMag: number;
  reserveAmmo: number;
}

export interface BackpackState {
  medkits: number; // +50 HP
  bandages: number; // +20 HP
  energyDrinks: number; // +40 Energy
  grenades: number;
  armorLevel: number; // 0..3
  armorDurability: number; // 0..100
  helmetLevel: number; // 0..3
  ammoPack: number;
}

export interface GameModeDef {
  id: GameModeId;
  name: string;
  shortDesc: string;
  players: number;
  teamSize: number;
  hasZone: boolean;
  botDifficulty: number;
}

export interface MapDef {
  id: MapId;
  name: string;
  subtitle: string;
  description: string;
  size: number;
  accent: string;
  defaultTime: TimePreset;
  defaultWeather: WeatherMode;
  pois: Array<{ name: string; x: number; z: number; kind: string }>;
}

export interface SettingsState {
  graphics: GraphicsQuality;
  weather: WeatherMode;
  timePreset: TimePreset;
  sensitivity: number; // 0.3 .. 2.0
  aimAssist: boolean;
  muted: boolean;
  musicEnabled: boolean;
  mobileControls: MobileControlsMode;
}

export interface PlayerProgress {
  coins: number;
  xp: number;
  level: number;
  matchesPlayed: number;
  wins: number;
  totalKills: number;
  bestRank: number;
  selectedCharacterId: string;
  selectedSkinByChar: Record<string, string>;
  unlockedCharacters: string[];
  unlockedSkins: string[];
  selectedWeaponSkin: WeaponSkinId;
  unlockedWeaponSkins: WeaponSkinId[];
  selectedMode: GameModeId;
  selectedMap: MapId;
  settings: SettingsState;
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  isPlayerInvolved: boolean;
  time: number;
}

export interface MinimapBlip {
  x: number;
  z: number;
  kind: 'enemy' | 'ally' | 'vehicle' | 'drop' | 'loot' | 'target';
}

export interface HudSnapshot {
  screen: AppScreen;
  stage: MatchStage;
  mode: GameModeId;
  mapId: MapId;
  health: number;
  maxHealth: number;
  energy: number;
  maxEnergy: number;
  aliveCount: number;
  totalPlayers: number;
  kills: number;
  damageDealt: number;
  rank: number;
  matchSeconds: number;
  zonePhase: number;
  zoneTimer: number;
  zoneShrinking: boolean;
  inSafeZone: boolean;
  zoneCenterX: number;
  zoneCenterZ: number;
  zoneRadius: number;
  nextZoneCenterX: number;
  nextZoneCenterZ: number;
  nextZoneRadius: number;
  activeSlot: number;
  weapons: [WeaponSlotState | null, WeaponSlotState | null, WeaponSlotState | null];
  isReloading: boolean;
  reloadProgress: number;
  isAiming: boolean;
  isCrouching: boolean;
  isSprinting: boolean;
  inVehicle: boolean;
  vehicleSpeed: number;
  vehicleFuel: number;
  altitude: number;
  backpack: BackpackState;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  zoneName: string;
  interactPrompt: string | null;
  interactKind: 'loot' | 'vehicle' | 'drop' | 'eject' | 'parachute' | null;
  healingProgress: number;
  healingLabel: string | null;
  hitMarker: number; // 0..1
  damageFlash: number; // 0..1
  zoneFlash: number; // 0..1
  killBanner: string | null;
  killFeed: KillFeedEntry[];
  toastText: string | null;
  minimapBlips: MinimapBlip[];
  mapPoiList: Array<{ name: string; x: number; z: number }>;
  timeOfDay: number;
  coinsEarned: number;
  xpEarned: number;
  alliesAlive: number;
  trainingHits: number;
}
