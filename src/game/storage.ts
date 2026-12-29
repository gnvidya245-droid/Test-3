import { CHARACTERS, WEAPON_SKINS } from './catalog';
import type { PlayerProgress, SettingsState } from './types';

export const PROGRESS_KEY = 'br_last_survivor_progress_v1';

export const DEFAULT_SETTINGS: SettingsState = {
  graphics: 'balanced',
  weather: 'clear',
  timePreset: 'day',
  sensitivity: 1.0,
  aimAssist: true,
  muted: false,
  musicEnabled: true,
  mobileControls: 'auto',
};

export function createDefaultProgress(): PlayerProgress {
  const selectedSkinByChar: Record<string, string> = {};
  CHARACTERS.forEach((c) => {
    selectedSkinByChar[c.id] = c.skins[0].id;
  });
  return {
    coins: 500,
    xp: 0,
    level: 1,
    matchesPlayed: 0,
    wins: 0,
    totalKills: 0,
    bestRank: 50,
    selectedCharacterId: 'kael',
    selectedSkinByChar,
    unlockedCharacters: CHARACTERS.filter((c) => c.cost === 0).map((c) => c.id),
    unlockedSkins: CHARACTERS.map((c) => c.skins[0].id),
    selectedWeaponSkin: 'standard',
    unlockedWeaponSkins: WEAPON_SKINS.filter((s) => s.cost === 0).map((s) => s.id),
    selectedMode: 'solo',
    selectedMap: 'solaris',
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const base = createDefaultProgress();
    return {
      ...base,
      ...parsed,
      selectedSkinByChar: { ...base.selectedSkinByChar, ...(parsed.selectedSkinByChar ?? {}) },
      unlockedCharacters: Array.from(
        new Set([...base.unlockedCharacters, ...(parsed.unlockedCharacters ?? [])]),
      ),
      unlockedSkins: Array.from(
        new Set([...base.unlockedSkins, ...(parsed.unlockedSkins ?? [])]),
      ),
      unlockedWeaponSkins: Array.from(
        new Set([...base.unlockedWeaponSkins, ...(parsed.unlockedWeaponSkins ?? [])]),
      ),
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
    };
  } catch {
    return createDefaultProgress();
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function xpForNextLevel(level: number): number {
  return 250 + (level - 1) * 150;
}

export function applyMatchRewards(
  prev: PlayerProgress,
  result: { rank: number; totalPlayers: number; kills: number; damage: number; won: boolean; isTraining: boolean },
): { updated: PlayerProgress; coinsEarned: number; xpEarned: number } {
  if (result.isTraining) {
    return { updated: prev, coinsEarned: 0, xpEarned: 0 };
  }
  const placementBonus = Math.max(10, Math.round((1 - (result.rank - 1) / Math.max(1, result.totalPlayers)) * 180));
  const coinsEarned = placementBonus + result.kills * 45 + (result.won ? 150 : 0);
  const xpEarned = Math.round(placementBonus * 1.1) + result.kills * 60 + Math.round(result.damage * 0.25) + (result.won ? 200 : 0);

  let xp = prev.xp + xpEarned;
  let level = prev.level;
  while (xp >= xpForNextLevel(level)) {
    xp -= xpForNextLevel(level);
    level += 1;
  }

  const updated: PlayerProgress = {
    ...prev,
    coins: prev.coins + coinsEarned,
    xp,
    level,
    matchesPlayed: prev.matchesPlayed + 1,
    wins: prev.wins + (result.won ? 1 : 0),
    totalKills: prev.totalKills + result.kills,
    bestRank: Math.min(prev.bestRank, result.rank),
  };
  saveProgress(updated);
  return { updated, coinsEarned, xpEarned };
}
