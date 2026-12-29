import React from 'react';
import {
  Check,
  Coins,
  Lock,
  MapPin,
  Shield,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CHARACTERS,
  GAME_MODES,
  MAPS,
  WEAPON_SKINS,
  WEAPONS,
} from '../game/catalog';
import { xpForNextLevel } from '../game/storage';
import type {
  GameModeId,
  GraphicsQuality,
  HudSnapshot,
  MapId,
  MobileControlsMode,
  PlayerProgress,
  SettingsState,
  TimePreset,
  WeaponSkinId,
  WeatherMode,
} from '../game/types';

export type MenuTab = 'none' | 'character' | 'inventory' | 'modes' | 'map' | 'settings';

interface MenuModalProps {
  activeTab: MenuTab;
  progress: PlayerProgress;
  onClose: () => void;
  onSelectCharacter: (charId: string) => void;
  onSelectSkin: (charId: string, skinId: string) => void;
  onSelectWeaponSkin: (skinId: WeaponSkinId) => void;
  onSelectMode: (mode: GameModeId) => void;
  onSelectMap: (map: MapId) => void;
  onUpdateSettings: (partial: Partial<SettingsState>) => void;
  onResetProgress: () => void;
}

export const MenuModal: React.FC<MenuModalProps> = ({
  activeTab,
  progress,
  onClose,
  onSelectCharacter,
  onSelectSkin,
  onSelectWeaponSkin,
  onSelectMode,
  onSelectMap,
  onUpdateSettings,
  onResetProgress,
}) => {
  if (activeTab === 'none') return null;

  const titles: Record<Exclude<MenuTab, 'none'>, string> = {
    character: 'Operators & Skins',
    inventory: 'Armory & Progress',
    modes: 'Game Modes',
    map: 'Map Selection',
    settings: 'Settings',
  };

  const selectedChar = CHARACTERS.find((c) => c.id === progress.selectedCharacterId) ?? CHARACTERS[0];
  const nextXp = xpForNextLevel(progress.level);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3 sm:p-6">
      <div className="br-panel flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
              {titles[activeTab]}
            </h2>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-amber-400 tabular-nums">
              <Coins className="h-4 w-4" />
              <span>{progress.coins}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close panel"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white hover:bg-white/15"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="br-scroll flex-1 overflow-y-auto p-5">
          {/* CHARACTERS */}
          {activeTab === 'character' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {CHARACTERS.map((ch) => {
                  const unlocked = progress.unlockedCharacters.includes(ch.id);
                  const active = progress.selectedCharacterId === ch.id;
                  const baseSkin = ch.skins[0];
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => onSelectCharacter(ch.id)}
                      className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition ${
                        active
                          ? 'border-amber-400 bg-amber-400/15'
                          : 'border-white/12 bg-white/[0.03] hover:border-white/30'
                      }`}
                    >
                      <div className="mb-2 flex w-full items-center justify-between">
                        <span
                          className="h-6 w-6 rounded border border-white/25"
                          style={{ background: `linear-gradient(135deg, ${baseSkin.primary} 55%, ${baseSkin.accent} 55%)` }}
                        />
                        {active ? (
                          <Check className="h-4 w-4 text-amber-400" />
                        ) : !unlocked ? (
                          <Lock className="h-3.5 w-3.5 text-slate-400" />
                        ) : null}
                      </div>
                      <span className="text-sm font-bold text-white">{ch.name}</span>
                      <span className="text-[11px] text-slate-400">{ch.role}</span>
                      {!unlocked && (
                        <span className="mt-1 text-[11px] font-semibold text-amber-400 tabular-nums">
                          {ch.cost} coins
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Skins for selected operator */}
              <div className="border-t border-white/10 pt-4">
                <div className="mb-2.5 flex items-baseline justify-between">
                  <h3 className="font-display text-lg font-bold uppercase text-white">
                    {selectedChar.name} — Outfits &amp; Skins
                  </h3>
                  <span className="text-xs text-slate-400">{selectedChar.bio}</span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {selectedChar.skins.map((sk) => {
                    const unlocked = progress.unlockedSkins.includes(sk.id);
                    const equipped = progress.selectedSkinByChar[selectedChar.id] === sk.id;
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        onClick={() => onSelectSkin(selectedChar.id, sk.id)}
                        className={`flex items-center justify-between rounded-lg border p-3 text-left transition ${
                          equipped
                            ? 'border-amber-400 bg-amber-400/15'
                            : 'border-white/12 bg-white/[0.03] hover:border-white/30'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex gap-0.5">
                            <span className="h-7 w-3 rounded-sm" style={{ backgroundColor: sk.primary }} />
                            <span className="h-7 w-3 rounded-sm" style={{ backgroundColor: sk.accent }} />
                          </div>
                          <div>
                            <div className="text-sm font-semibold text-white">{sk.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {equipped ? 'Equipped' : unlocked ? 'Tap to equip' : `${sk.cost} coins`}
                            </div>
                          </div>
                        </div>
                        {equipped ? (
                          <Check className="h-4 w-4 text-amber-400" />
                        ) : !unlocked ? (
                          <Lock className="h-4 w-4 text-slate-400" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* INVENTORY / ARMORY */}
          {activeTab === 'inventory' && (
            <div className="space-y-6">
              {/* Career Progress */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                  <div className="text-xs text-slate-400">Operator Level</div>
                  <div className="font-display text-2xl font-bold text-amber-400 tabular-nums">
                    LV {progress.level}
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded bg-white/10">
                    <div
                      className="h-full bg-amber-400"
                      style={{ width: `${Math.min(100, (progress.xp / nextXp) * 100)}%` }}
                    />
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                  <div className="text-xs text-slate-400">Victory Royales</div>
                  <div className="font-display text-2xl font-bold text-emerald-400 tabular-nums">
                    {progress.wins}
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                  <div className="text-xs text-slate-400">Total Eliminations</div>
                  <div className="font-display text-2xl font-bold text-white tabular-nums">
                    {progress.totalKills}
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                  <div className="text-xs text-slate-400">Best Placement</div>
                  <div className="font-display text-2xl font-bold text-sky-400 tabular-nums">
                    #{progress.matchesPlayed > 0 ? progress.bestRank : '—'}
                  </div>
                </div>
              </div>

              {/* Weapon Finish Skins */}
              <div>
                <h3 className="font-display mb-2.5 text-lg font-bold uppercase text-white">
                  Weapon Finishes
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {WEAPON_SKINS.map((ws) => {
                    const unlocked = progress.unlockedWeaponSkins.includes(ws.id);
                    const equipped = progress.selectedWeaponSkin === ws.id;
                    return (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => onSelectWeaponSkin(ws.id)}
                        className={`flex items-center justify-between rounded-lg border p-3 text-left ${
                          equipped
                            ? 'border-amber-400 bg-amber-400/15'
                            : 'border-white/12 bg-white/[0.03] hover:border-white/30'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className="h-7 w-7 rounded border border-white/25"
                            style={{ background: `linear-gradient(135deg, ${ws.tint} 55%, ${ws.accent} 55%)` }}
                          />
                          <div>
                            <div className="text-sm font-semibold text-white">{ws.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {equipped ? 'Equipped' : unlocked ? 'Tap to equip' : `${ws.cost} coins`}
                            </div>
                          </div>
                        </div>
                        {equipped ? (
                          <Check className="h-4 w-4 text-amber-400" />
                        ) : !unlocked ? (
                          <Lock className="h-4 w-4 text-slate-400" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Weapon Arsenal reference */}
              <div>
                <h3 className="font-display mb-2.5 text-lg font-bold uppercase text-white">
                  Island Arsenal
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {Object.values(WEAPONS).map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2.5"
                    >
                      <div>
                        <div className="text-sm font-bold text-white">{w.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {w.category} · Mag {w.magSize} {w.airdropOnly ? '· Supply Drop' : ''}
                        </div>
                      </div>
                      <div className="text-right text-xs text-slate-300 tabular-nums">
                        <div>DMG {w.damage}{w.pellets > 1 ? `×${w.pellets}` : ''}</div>
                        <div className="text-slate-400">RNG {w.range}m</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* GAME MODES */}
          {activeTab === 'modes' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {GAME_MODES.map((m) => {
                const active = progress.selectedMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onSelectMode(m.id);
                      onClose();
                    }}
                    className={`flex flex-col items-start rounded-lg border p-4 text-left transition ${
                      active
                        ? 'border-amber-400 bg-amber-400/15'
                        : 'border-white/12 bg-white/[0.03] hover:border-white/30'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="font-display text-xl font-bold uppercase text-white">
                        {m.name}
                      </span>
                      {active && <Check className="h-4 w-4 text-amber-400" />}
                    </div>
                    <p className="mt-1 text-xs text-slate-300">{m.shortDesc}</p>
                    <div className="mt-2.5 text-[11px] font-medium text-amber-400/90 tabular-nums">
                      {m.players} {m.players === 1 ? 'Player' : 'Players'} · Team of {m.teamSize}
                      {!m.hasZone ? ' · Free Practice' : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* MAP SELECTION */}
          {activeTab === 'map' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {MAPS.map((m) => {
                const active = progress.selectedMap === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onSelectMap(m.id);
                      onClose();
                    }}
                    className={`flex flex-col items-start rounded-lg border p-4 text-left transition ${
                      active
                        ? 'border-amber-400 bg-amber-400/15'
                        : 'border-white/12 bg-white/[0.03] hover:border-white/30'
                    }`}
                  >
                    <div className="mb-3 flex h-28 w-full items-center justify-center rounded-md border border-white/10" style={{ background: m.id === 'ironhold' ? 'linear-gradient(135deg,#1d2d35,#3e473f,#6b4b38)' : 'linear-gradient(135deg,#104e61,#2d6e3f,#4b8447)' }}>
                      <div className="flex items-center gap-2 text-white">
                        <MapPin className="h-5 w-5" style={{ color: m.accent }} />
                        <span className="font-display text-2xl font-bold uppercase">{m.name}</span>
                      </div>
                    </div>
                    <div className="flex w-full items-center justify-between">
                      <span className="text-sm font-bold text-white">{m.subtitle}</span>
                      {active && <Check className="h-4 w-4 text-amber-400" />}
                    </div>
                    <p className="mt-1 text-xs text-slate-300">{m.description}</p>
                    <div className="mt-2.5 text-[11px] text-slate-400">
                      {m.pois.map((p) => p.name).join(' · ')}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* SETTINGS */}
          {activeTab === 'settings' && (
            <div className="space-y-4">
              {/* Graphics */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
                <div>
                  <div className="text-sm font-semibold text-white">Graphics Quality</div>
                  <div className="text-xs text-slate-400">Optimize shadows and detail for Android devices.</div>
                </div>
                <div className="flex gap-1.5">
                  {(['high', 'balanced', 'eco'] as GraphicsQuality[]).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => onUpdateSettings({ graphics: g })}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize ${
                        progress.settings.graphics === g
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-white/10 text-slate-200 hover:bg-white/20'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              {/* Time of Day */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
                <div>
                  <div className="text-sm font-semibold text-white">Environment Time</div>
                  <div className="text-xs text-slate-400">Day, sunset, night lights, or auto cycle.</div>
                </div>
                <div className="flex gap-1.5">
                  {(['day', 'sunset', 'night', 'auto'] as TimePreset[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onUpdateSettings({ timePreset: t })}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize ${
                        progress.settings.timePreset === t
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-white/10 text-slate-200 hover:bg-white/20'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Weather */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
                <div>
                  <div className="text-sm font-semibold text-white">Weather</div>
                  <div className="text-xs text-slate-400">Atmospheric fog and rain effects.</div>
                </div>
                <div className="flex gap-1.5">
                  {(['clear', 'mist', 'rain'] as WeatherMode[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onUpdateSettings({ weather: w })}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize ${
                        progress.settings.weather === w
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-white/10 text-slate-200 hover:bg-white/20'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>

              {/* Camera Sensitivity */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-3.5">
                <div>
                  <div className="text-sm font-semibold text-white">Look Sensitivity</div>
                  <div className="text-xs text-slate-400 tabular-nums">
                    {progress.settings.sensitivity.toFixed(1)}× speed
                  </div>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={2.0}
                  step={0.1}
                  value={progress.settings.sensitivity}
                  onChange={(e) => onUpdateSettings({ sensitivity: parseFloat(e.target.value) })}
                  className="w-44 accent-amber-400"
                />
              </div>

              {/* Mobile Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
                <div>
                  <div className="text-sm font-semibold text-white">Touch Controls</div>
                  <div className="text-xs text-slate-400">Show virtual joystick and thumb action buttons.</div>
                </div>
                <div className="flex gap-1.5">
                  {(['auto', 'on', 'off'] as MobileControlsMode[]).map((mc) => (
                    <button
                      key={mc}
                      type="button"
                      onClick={() => onUpdateSettings({ mobileControls: mc })}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold uppercase ${
                        progress.settings.mobileControls === mc
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-white/10 text-slate-200 hover:bg-white/20'
                      }`}
                    >
                      {mc}
                    </button>
                  ))}
                </div>
              </div>

              {/* Toggles */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ aimAssist: !progress.settings.aimAssist })}
                  className={`rounded-md border px-3.5 py-2 text-xs font-semibold ${
                    progress.settings.aimAssist
                      ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                      : 'border-white/15 bg-white/5 text-slate-300'
                  }`}
                >
                  Aim Assist: {progress.settings.aimAssist ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ muted: !progress.settings.muted })}
                  className="flex items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                >
                  {progress.settings.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  <span>Sound: {progress.settings.muted ? 'Muted' : 'On'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ musicEnabled: !progress.settings.musicEnabled })}
                  className="rounded-md border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                >
                  Music: {progress.settings.musicEnabled ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={onResetProgress}
                  className="ml-auto rounded-md border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/25"
                >
                  Reset Local Save
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface BackpackModalProps {
  hud: HudSnapshot;
  onClose: () => void;
  onUseHeal: (kind: 'medkit' | 'bandage' | 'energy') => void;
  onSwitchWeapon: (slot: number) => void;
}

export const BackpackModal: React.FC<BackpackModalProps> = ({
  hud,
  onClose,
  onUseHeal,
  onSwitchWeapon,
}) => (
  <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4">
    <div className="br-panel w-full max-w-md rounded-xl p-5">
      <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-2.5">
        <h3 className="font-display text-xl font-bold uppercase text-white">Backpack &amp; Supplies</h3>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 text-white hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Armor & Helmet */}
      <div className="mb-4 grid grid-cols-2 gap-2.5">
        <div className="flex items-center gap-2.5 rounded-lg border border-white/10 bg-white/[0.04] p-2.5">
          <Shield className="h-5 w-5 text-sky-400" />
          <div>
            <div className="text-xs font-bold text-white">Vest Lv{hud.backpack.armorLevel}</div>
            <div className="text-[11px] text-slate-400 tabular-nums">{Math.round(hud.backpack.armorDurability)}%</div>
          </div>
        </div>
        <div className="flex items-center gap-2.5 rounded-lg border border-white/10 bg-white/[0.04] p-2.5">
          <Shield className="h-5 w-5 text-amber-400" />
          <div>
            <div className="text-xs font-bold text-white">Helmet Lv{hud.backpack.helmetLevel}</div>
            <div className="text-[11px] text-slate-400">Ammo {hud.backpack.ammoPack}</div>
          </div>
        </div>
      </div>

      {/* Weapons */}
      <div className="mb-4 space-y-1.5">
        {hud.weapons.map((ws, idx) => (
          <button
            key={idx}
            type="button"
            disabled={!ws}
            onClick={() => {
              onSwitchWeapon(idx);
              onClose();
            }}
            className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs ${
              hud.activeSlot === idx && ws
                ? 'border-amber-400 bg-amber-400/15 text-white'
                : ws
                  ? 'border-white/12 bg-white/[0.03] text-slate-200 hover:border-white/30'
                  : 'border-white/5 bg-white/[0.01] text-slate-500'
            }`}
          >
            <span className="font-semibold">
              Slot {idx + 1}: {ws ? WEAPONS[ws.id].name : 'Empty'}
            </span>
            {ws && <span className="tabular-nums">{ws.ammoInMag} / {ws.reserveAmmo}</span>}
          </button>
        ))}
      </div>

      {/* Consumables */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          disabled={hud.backpack.medkits <= 0}
          onClick={() => {
            onUseHeal('medkit');
            onClose();
          }}
          className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 p-2.5 text-center disabled:opacity-40"
        >
          <div className="text-xs font-bold text-emerald-300">Medkit</div>
          <div className="text-sm font-bold text-white tabular-nums">×{hud.backpack.medkits}</div>
        </button>
        <button
          type="button"
          disabled={hud.backpack.bandages <= 0}
          onClick={() => {
            onUseHeal('bandage');
            onClose();
          }}
          className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 p-2.5 text-center disabled:opacity-40"
        >
          <div className="text-xs font-bold text-emerald-200">Bandage</div>
          <div className="text-sm font-bold text-white tabular-nums">×{hud.backpack.bandages}</div>
        </button>
        <button
          type="button"
          disabled={hud.backpack.energyDrinks <= 0}
          onClick={() => {
            onUseHeal('energy');
            onClose();
          }}
          className="rounded-lg border border-sky-400/40 bg-sky-500/15 p-2.5 text-center disabled:opacity-40"
        >
          <div className="text-xs font-bold text-sky-300">Energy</div>
          <div className="text-sm font-bold text-white tabular-nums">×{hud.backpack.energyDrinks}</div>
        </button>
      </div>
    </div>
  </div>
);
