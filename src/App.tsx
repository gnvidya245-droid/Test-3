import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Backpack,
  Coins,
  Crosshair,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Shield,
  Swords,
  Trophy,
  User,
} from 'lucide-react';
import { BackpackModal, MenuModal, type MenuTab } from './components/MenuModals';
import { Minimap } from './components/Minimap';
import { MobileControls } from './components/MobileControls';
import {
  CHARACTERS,
  getGameModeDef,
  getMapDef,
  WEAPON_SKINS,
  WEAPONS,
} from './game/catalog';
import { BattleRoyaleEngine } from './game/engine';
import {
  applyMatchRewards,
  createDefaultProgress,
  loadProgress,
  saveProgress,
} from './game/storage';
import type {
  GameModeId,
  HudSnapshot,
  MapId,
  PlayerProgress,
  SettingsState,
  WeaponSkinId,
} from './game/types';

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BattleRoyaleEngine | null>(null);

  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [menuTab, setMenuTab] = useState<MenuTab>('none');
  const [backpackOpen, setBackpackOpen] = useState(false);
  const [mapExpanded, setMapExpanded] = useState(false);

  const isTouchDevice = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 920;
  }, []);

  const showTouchControls =
    progress.settings.mobileControls === 'on' ||
    (progress.settings.mobileControls === 'auto' && isTouchDevice);
  const showTouchControlsRef = useRef(showTouchControls);
  showTouchControlsRef.current = showTouchControls;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new BattleRoyaleEngine(
      el,
      progressRef.current,
      (snap) => setHud(snap),
      (res) => {
        const { updated, coinsEarned, xpEarned } = applyMatchRewards(progressRef.current, res);
        setProgress(updated);
        engine.setLastRewards(coinsEarned, xpEarned);
      },
    );
    engineRef.current = engine;

    // Desktop right-click aim & left-click fire fallback when no modals open
    const onMouseDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement)?.closest('button,input,select')) return;
      if (e.button === 2) engine.setInput({ aimHeld: true });
      if (e.button === 0 && engineRef.current) {
        engine.setInput({ fireHeld: true });
      }
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 2) engine.setInput({ aimHeld: false });
      if (e.button === 0) engine.setInput({ fireHeld: false });
    };
    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyB' || e.code === 'Tab') {
        e.preventDefault();
        setBackpackOpen((v) => !v);
      } else if (e.code === 'KeyM') {
        setMapExpanded((v) => !v);
      }
    };

    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKey);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const commitProgress = (next: PlayerProgress) => {
    setProgress(next);
    saveProgress(next);
    engineRef.current?.syncFromProgress(next);
  };

  const handleSelectCharacter = (charId: string) => {
    const ch = CHARACTERS.find((c) => c.id === charId);
    if (!ch) return;
    if (progress.unlockedCharacters.includes(charId)) {
      commitProgress({ ...progress, selectedCharacterId: charId });
    } else if (progress.coins >= ch.cost) {
      commitProgress({
        ...progress,
        coins: progress.coins - ch.cost,
        unlockedCharacters: [...progress.unlockedCharacters, charId],
        selectedCharacterId: charId,
      });
    }
  };

  const handleSelectSkin = (charId: string, skinId: string) => {
    const ch = CHARACTERS.find((c) => c.id === charId);
    const sk = ch?.skins.find((s) => s.id === skinId);
    if (!ch || !sk) return;
    if (progress.unlockedSkins.includes(skinId)) {
      commitProgress({
        ...progress,
        selectedSkinByChar: { ...progress.selectedSkinByChar, [charId]: skinId },
      });
    } else if (progress.coins >= sk.cost) {
      commitProgress({
        ...progress,
        coins: progress.coins - sk.cost,
        unlockedSkins: [...progress.unlockedSkins, skinId],
        selectedSkinByChar: { ...progress.selectedSkinByChar, [charId]: skinId },
      });
    }
  };

  const handleSelectWeaponSkin = (skinId: WeaponSkinId) => {
    const ws = WEAPON_SKINS.find((s) => s.id === skinId);
    if (!ws) return;
    if (progress.unlockedWeaponSkins.includes(skinId)) {
      commitProgress({ ...progress, selectedWeaponSkin: skinId });
    } else if (progress.coins >= ws.cost) {
      commitProgress({
        ...progress,
        coins: progress.coins - ws.cost,
        unlockedWeaponSkins: [...progress.unlockedWeaponSkins, skinId],
        selectedWeaponSkin: skinId,
      });
    }
  };

  const handleSelectMode = (mode: GameModeId) => {
    commitProgress({ ...progress, selectedMode: mode });
  };

  const handleSelectMap = (map: MapId) => {
    commitProgress({ ...progress, selectedMap: map });
  };

  const handleUpdateSettings = (partial: Partial<SettingsState>) => {
    commitProgress({ ...progress, settings: { ...progress.settings, ...partial } });
  };

  const handleResetProgress = () => {
    commitProgress(createDefaultProgress());
    setMenuTab('none');
  };

  const handlePlay = () => {
    setMenuTab('none');
    setBackpackOpen(false);
    setMapExpanded(false);
    engineRef.current?.startMatch(progress.selectedMode, progress.selectedMap);
  };

  const modeDef = getGameModeDef(progress.selectedMode);
  const mapDef = getMapDef(progress.selectedMap);
  const charDef = CHARACTERS.find((c) => c.id === progress.selectedCharacterId) ?? CHARACTERS[0];

  const isPlaying = hud?.screen === 'playing';
  const isMenu = !hud || hud.screen === 'menu';

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0d1216] text-slate-100">
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="fixed inset-0 z-0 h-full w-full" />

      {/* Damage & storm edge vignette flashes */}
      {isPlaying && (hud.damageFlash > 0.01 || hud.zoneFlash > 0.01) && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            boxShadow: `inset 0 0 110px rgba(239, 68, 68, ${Math.min(0.85, hud.damageFlash * 0.75 + hud.zoneFlash * 0.55)})`,
          }}
        />
      )}

      {/* MAIN MENU OVERLAY (Live 3D Character & Island Showcase behind) */}
      {isMenu && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-pad p-4 sm:p-6">
          {/* Subtle top & bottom gradient scrims for crisp readability without blocking 3D showcase */}
          <div className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-28 bg-gradient-to-b from-black/75 to-transparent" />
          <div className="pointer-events-none fixed inset-x-0 bottom-0 -z-10 h-44 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />

          {/* Header Bar */}
          <header className="pointer-events-auto flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h1 className="font-display text-2xl font-extrabold uppercase tracking-wide text-white drop-shadow sm:text-4xl">
                Battle Royale: <span className="text-amber-400">Last Survivor</span>
              </h1>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-300">
                <span>{charDef.name}</span>
                <span aria-hidden="true">·</span>
                <span>{mapDef.name}</span>
                <span aria-hidden="true">·</span>
                <span>{modeDef.name}</span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-4">
              <div className="hidden items-center gap-3 text-sm font-semibold text-white tabular-nums sm:flex">
                <span className="text-slate-300">Lv {progress.level}</span>
                <span className="flex items-center gap-1 text-amber-400">
                  <Coins className="h-4 w-4" />
                  {progress.coins}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMenuTab('settings')}
                aria-label="Open Settings"
                className="br-btn-secondary flex h-10 w-10 items-center justify-center rounded-lg"
              >
                <Settings className="h-5 w-5" />
              </button>
            </div>
          </header>

          {/* Bottom Navigation & Primary Play Action */}
          <div className="pointer-events-auto flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() => setMenuTab('character')}
                className="br-btn-secondary flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold uppercase tracking-wide whitespace-nowrap"
              >
                <User className="h-4 w-4 text-amber-400" />
                <span>Character</span>
              </button>
              <button
                type="button"
                onClick={() => setMenuTab('inventory')}
                className="br-btn-secondary flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold uppercase tracking-wide whitespace-nowrap"
              >
                <Backpack className="h-4 w-4 text-sky-400" />
                <span>Inventory</span>
              </button>
              <button
                type="button"
                onClick={() => setMenuTab('modes')}
                className="br-btn-secondary flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold uppercase tracking-wide whitespace-nowrap"
              >
                <Swords className="h-4 w-4 text-emerald-400" />
                <span>Game Modes</span>
              </button>
              <button
                type="button"
                onClick={() => setMenuTab('map')}
                className="br-btn-secondary flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold uppercase tracking-wide whitespace-nowrap"
              >
                <MapIcon className="h-4 w-4 text-amber-300" />
                <span>Map Selection</span>
              </button>
              <button
                type="button"
                onClick={() => setMenuTab('settings')}
                className="br-btn-secondary flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold uppercase tracking-wide whitespace-nowrap sm:hidden"
              >
                <Settings className="h-4 w-4" />
                <span>Settings</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handlePlay}
              className="br-btn-primary flex min-w-[200px] items-center justify-center gap-2.5 rounded-lg px-8 py-3.5 font-display text-2xl font-extrabold uppercase tracking-wider shadow-xl"
            >
              <Play className="h-6 w-6 fill-current" />
              <span>Play</span>
            </button>
          </div>
        </div>
      )}

      {/* IN-GAME HUD */}
      {isPlaying && hud && (
        <>
          {/* Center Reticle & Hit Marker */}
          {hud.stage === 'combat' && !hud.inVehicle && (
            <div className="pointer-events-none fixed left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2">
              <div className={`relative flex items-center justify-center transition-transform ${hud.isAiming ? 'scale-75' : 'scale-100'}`}>
                <div className="h-1.5 w-1.5 rounded-full bg-white shadow" />
                <div className="absolute -top-3.5 h-2.5 w-0.5 bg-white/85" />
                <div className="absolute -bottom-3.5 h-2.5 w-0.5 bg-white/85" />
                <div className="absolute -left-3.5 h-0.5 w-2.5 bg-white/85" />
                <div className="absolute -right-3.5 h-0.5 w-2.5 bg-white/85" />
              </div>
              {hud.hitMarker > 0.05 && (
                <div
                  className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-amber-400"
                  style={{ opacity: hud.hitMarker }}
                >
                  <Crosshair className="h-7 w-7 rotate-45 stroke-[2.5]" />
                </div>
              )}
            </div>
          )}

          {/* Top Bar: Minimap + Match Stats + Kill Feed + Pause */}
          <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between p-3 safe-pad">
            {/* Left: Minimap & Match Counters */}
            <div className="pointer-events-auto flex items-start gap-2.5">
              <Minimap
                hud={hud}
                expanded={mapExpanded}
                onToggleExpand={() => setMapExpanded((v) => !v)}
              />
              <div className="br-panel-soft rounded-lg px-3 py-2 text-xs">
                <div className="flex items-center gap-3 font-display text-lg font-bold leading-none tabular-nums">
                  {hud.mode === 'training' ? (
                    <span className="text-amber-400">HITS {hud.trainingHits}</span>
                  ) : (
                    <>
                      <span className="text-white">
                        <span className="text-slate-400 text-xs font-sans mr-1">ALIVE</span>
                        {hud.aliveCount}
                      </span>
                      <span className="text-amber-400">
                        <span className="text-slate-400 text-xs font-sans mr-1">KILLS</span>
                        {hud.kills}
                      </span>
                    </>
                  )}
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-300 tabular-nums">
                  <span>{formatClock(hud.matchSeconds)}</span>
                  {hud.mode !== 'training' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className={hud.inSafeZone ? 'text-emerald-400' : 'text-rose-400 font-bold'}>
                        {hud.zoneShrinking ? `Zone ${hud.zonePhase} closing ${hud.zoneTimer}s` : `Zone ${hud.zonePhase} in ${hud.zoneTimer}s`}
                      </span>
                    </>
                  )}
                </div>
                {(hud.stage === 'plane' || hud.stage === 'freefall' || hud.stage === 'parachute') && (
                  <div className="mt-1 text-[11px] font-semibold text-amber-300 tabular-nums">
                    Altitude {hud.altitude}m
                  </div>
                )}
                {hud.inVehicle && (
                  <div className="mt-1 text-[11px] font-semibold text-sky-300 tabular-nums">
                    {hud.vehicleSpeed} km/h · Fuel {hud.vehicleFuel}%
                  </div>
                )}
              </div>
            </div>

            {/* Right: Pause + Kill Feed */}
            <div className="flex flex-col items-end gap-2">
              <div className="pointer-events-auto flex items-center gap-2">
                {!showTouchControls && (
                  <button
                    type="button"
                    onClick={() => setBackpackOpen((v) => !v)}
                    aria-label="Open Backpack"
                    className="br-panel-soft flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-white hover:border-amber-400"
                  >
                    <Backpack className="h-4 w-4 text-amber-400" />
                    <span className="hidden sm:inline">Bag</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => engineRef.current?.setScreen('paused')}
                  aria-label="Pause Game"
                  className="br-panel-soft flex h-9 w-9 items-center justify-center rounded-lg text-white hover:border-amber-400"
                >
                  <Pause className="h-4 w-4" />
                </button>
              </div>

              {hud.killFeed.length > 0 && (
                <div className="hidden flex-col items-end gap-1 sm:flex">
                  {hud.killFeed.slice(0, 4).map((k) => (
                    <div
                      key={k.id}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                        k.isPlayerInvolved ? 'bg-amber-500/30 text-amber-100 border border-amber-400/50' : 'bg-black/55 text-slate-300'
                      }`}
                    >
                      {k.killer} <span className="text-slate-400">[{k.weapon}]</span> {k.victim}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Toast & Kill Banner */}
          <div className="pointer-events-none fixed left-1/2 top-20 z-20 flex -translate-x-1/2 flex-col items-center gap-1.5">
            {hud.killBanner && (
              <div className="rounded-lg border border-amber-400 bg-black/75 px-4 py-1.5 font-display text-lg font-extrabold uppercase tracking-wider text-amber-400">
                {hud.killBanner}
              </div>
            )}
            {hud.toastText && (
              <div className="rounded-md bg-black/70 px-3.5 py-1 text-xs font-medium text-white">
                {hud.toastText}
              </div>
            )}
            {hud.healingLabel && (
              <div className="w-44 rounded-lg border border-emerald-400/50 bg-black/80 px-3 py-1.5">
                <div className="mb-1 text-center text-[11px] font-semibold text-emerald-300">
                  {hud.healingLabel}
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded bg-white/15">
                  <div className="h-full bg-emerald-400" style={{ width: `${hud.healingProgress * 100}%` }} />
                </div>
              </div>
            )}
            {hud.isReloading && (
              <div className="w-36 rounded-md bg-black/75 px-2.5 py-1">
                <div className="mb-0.5 text-center text-[10px] font-semibold uppercase text-amber-300">
                  Reloading
                </div>
                <div className="h-1 w-full overflow-hidden rounded bg-white/15">
                  <div className="h-full bg-amber-400" style={{ width: `${hud.reloadProgress * 100}%` }} />
                </div>
              </div>
            )}
          </div>

          {/* Bottom-Center Health, Energy, Armor & Weapon Slots */}
          <div className="pointer-events-none fixed bottom-3 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-1.5 safe-pad">
            {/* Weapon slots */}
            <div className="pointer-events-auto flex items-center gap-1.5">
              {hud.weapons.map((ws, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={!ws}
                  onClick={() => engineRef.current?.switchWeaponSlot(idx)}
                  className={`flex min-w-[78px] flex-col items-start rounded-md border px-2.5 py-1 text-left transition sm:min-w-[104px] ${
                    hud.activeSlot === idx && ws
                      ? 'border-amber-400 bg-black/80 text-white'
                      : ws
                        ? 'border-white/15 bg-black/55 text-slate-300 hover:border-white/35'
                        : 'border-white/5 bg-black/30 text-slate-600'
                  }`}
                >
                  <span className="truncate text-[10px] font-bold uppercase leading-tight">
                    {ws ? WEAPONS[ws.id].name : `Slot ${idx + 1}`}
                  </span>
                  <span className="text-[11px] font-semibold text-amber-400 tabular-nums leading-tight">
                    {ws ? `${ws.ammoInMag}/${ws.reserveAmmo}` : '—'}
                  </span>
                </button>
              ))}
            </div>

            {/* Health & Energy Bars */}
            <div className="br-panel-soft flex w-[250px] items-center gap-2 rounded-lg px-2.5 py-1.5 sm:w-[330px]">
              <div className="flex items-center gap-1 text-[10px] font-bold text-slate-300">
                <Shield className="h-3.5 w-3.5 text-sky-400" />
                <span className="tabular-nums">{hud.backpack.armorLevel}</span>
              </div>
              <div className="flex-1 space-y-1">
                <div className="relative h-2.5 w-full overflow-hidden rounded-sm bg-black/60">
                  <div
                    className={`h-full transition-[width] duration-100 ${
                      hud.health < 30 ? 'bg-rose-500' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${(hud.health / hud.maxHealth) * 100}%` }}
                  />
                </div>
                <div className="relative h-1.5 w-full overflow-hidden rounded-sm bg-black/60">
                  <div
                    className="h-full bg-amber-400 transition-[width] duration-100"
                    style={{ width: `${(hud.energy / hud.maxEnergy) * 100}%` }}
                  />
                </div>
              </div>
              <div className="w-8 text-right font-display text-sm font-bold text-white tabular-nums">
                {hud.health}
              </div>
            </div>
          </div>

          {/* Mobile Controls & Look Drag Pad */}
          <MobileControls
            hud={hud}
            showTouchControls={showTouchControls}
            onMove={(x, z, sprint) => engineRef.current?.setInput({ moveX: x, moveZ: z, sprintHeld: sprint })}
            onLook={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
            onFire={(held) => engineRef.current?.setInput({ fireHeld: held })}
            onAim={(held) => engineRef.current?.setInput({ aimHeld: held })}
            onJump={() => engineRef.current?.tryJump()}
            onCrouch={() => engineRef.current?.toggleCrouch()}
            onReload={() => engineRef.current?.startReload()}
            onGrenade={() => engineRef.current?.throwGrenade()}
            onHeal={() => engineRef.current?.useBestHeal()}
            onInteract={() => engineRef.current?.interact()}
            onToggleBackpack={() => setBackpackOpen((v) => !v)}
          />
        </>
      )}

      {/* IN-MATCH BACKPACK MODAL */}
      {isPlaying && hud && backpackOpen && (
        <BackpackModal
          hud={hud}
          onClose={() => setBackpackOpen(false)}
          onUseHeal={(kind) => engineRef.current?.useHeal(kind)}
          onSwitchWeapon={(slot) => engineRef.current?.switchWeaponSlot(slot)}
        />
      )}

      {/* PAUSE MENU */}
      {hud?.screen === 'paused' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
          <div className="br-panel w-full max-w-sm rounded-xl p-6 text-center">
            <h2 className="font-display text-3xl font-extrabold uppercase text-white">Paused</h2>
            <p className="mt-1 text-xs text-slate-400">
              {getMapDef(hud.mapId).name} · {getGameModeDef(hud.mode).name}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.setScreen('playing')}
                className="br-btn-primary rounded-lg py-2.5 text-sm font-bold uppercase"
              >
                Resume Match
              </button>
              <button
                type="button"
                onClick={() => setMenuTab('settings')}
                className="br-btn-secondary rounded-lg py-2.5 text-sm font-bold uppercase"
              >
                Settings
              </button>
              <button
                type="button"
                onClick={handlePlay}
                className="br-btn-secondary rounded-lg py-2.5 text-sm font-bold uppercase"
              >
                Restart Match
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.setScreen('menu')}
                className="rounded-lg border border-rose-500/40 bg-rose-500/15 py-2.5 text-sm font-bold uppercase text-rose-300 hover:bg-rose-500/25"
              >
                Return to Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY / ELIMINATED SCREEN */}
      {(hud?.screen === 'victory' || hud?.screen === 'eliminated') && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
          <div className="br-panel w-full max-w-md rounded-xl p-6 text-center">
            {hud.screen === 'victory' ? (
              <Trophy className="mx-auto mb-2 h-12 w-12 text-amber-400" />
            ) : (
              <RotateCcw className="mx-auto mb-2 h-10 w-10 text-rose-400" />
            )}
            <h2
              className={`font-display text-4xl font-extrabold uppercase tracking-wide ${
                hud.screen === 'victory' ? 'text-amber-400' : 'text-white'
              }`}
            >
              {hud.screen === 'victory' ? 'Victory Royale' : 'Eliminated'}
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              Rank #{hud.rank} of {hud.totalPlayers} · {getMapDef(hud.mapId).name}
            </p>

            <div className="my-5 grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-lg border border-white/10 bg-white/[0.04] p-2.5">
                <div className="text-[11px] text-slate-400">Kills</div>
                <div className="font-display text-2xl font-bold text-white tabular-nums">{hud.kills}</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.04] p-2.5">
                <div className="text-[11px] text-slate-400">Damage</div>
                <div className="font-display text-2xl font-bold text-white tabular-nums">{hud.damageDealt}</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.04] p-2.5">
                <div className="text-[11px] text-slate-400">Coins</div>
                <div className="font-display text-2xl font-bold text-amber-400 tabular-nums">+{hud.coinsEarned}</div>
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.setScreen('menu')}
                className="br-btn-secondary flex-1 rounded-lg py-3 text-sm font-bold uppercase"
              >
                Main Menu
              </button>
              <button
                type="button"
                onClick={handlePlay}
                className="br-btn-primary flex-1 rounded-lg py-3 text-sm font-bold uppercase"
              >
                Play Again
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MAIN MENU / SETTINGS MODALS */}
      <MenuModal
        activeTab={menuTab}
        progress={progress}
        onClose={() => setMenuTab('none')}
        onSelectCharacter={handleSelectCharacter}
        onSelectSkin={handleSelectSkin}
        onSelectWeaponSkin={handleSelectWeaponSkin}
        onSelectMode={handleSelectMode}
        onSelectMap={handleSelectMap}
        onUpdateSettings={handleUpdateSettings}
        onResetProgress={handleResetProgress}
      />
    </div>
  );
}

export default App;
