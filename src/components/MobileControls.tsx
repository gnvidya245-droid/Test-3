import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  Backpack,
  Bomb,
  Car,
  Crosshair,
  Heart,
  Plane,
  RotateCw,
  Shield,
  Target,
} from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface MobileControlsProps {
  hud: HudSnapshot;
  showTouchControls: boolean;
  onMove: (x: number, z: number, sprint: boolean) => void;
  onLook: (dx: number, dy: number) => void;
  onFire: (held: boolean) => void;
  onAim: (held: boolean) => void;
  onJump: () => void;
  onCrouch: () => void;
  onReload: () => void;
  onGrenade: () => void;
  onHeal: () => void;
  onInteract: () => void;
  onToggleBackpack: () => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  hud,
  showTouchControls,
  onMove,
  onLook,
  onFire,
  onAim,
  onJump,
  onCrouch,
  onReload,
  onGrenade,
  onHeal,
  onInteract,
  onToggleBackpack,
}) => {
  const joyPointerId = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });

  const lookPointerId = useRef<number | null>(null);
  const lastLook = useRef({ x: 0, y: 0 });

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    joyPointerId.current = e.pointerId;
    joyOrigin.current = { x: cx, y: cy };
    updateJoy(e.clientX, e.clientY);
  };

  const updateJoy = (clientX: number, clientY: number) => {
    const maxR = 44;
    let dx = clientX - joyOrigin.current.x;
    let dy = clientY - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy, active: true });
    const nx = dx / maxR;
    const nz = dy / maxR;
    onMove(nx, nz, Math.hypot(nx, nz) > 0.88 && nz < -0.4);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    joyPointerId.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onMove(0, 0, false);
  };

  // Right-side transparent camera look drag pad
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    lookPointerId.current = e.pointerId;
    lastLook.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lastLook.current.x;
    const dy = e.clientY - lastLook.current.y;
    lastLook.current = { x: e.clientX, y: e.clientY };
    onLook(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20">
      {/* Right-side invisible drag area for smooth camera rotation */}
      <div
        className="pointer-events-auto absolute inset-y-0 left-[30%] right-0 touch-none"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
      />

      {/* Contextual Action Button (Eject / Parachute / Loot / Drive / Supply Drop) */}
      {hud.interactPrompt && (
        <div className="pointer-events-auto absolute bottom-32 left-1/2 -translate-x-1/2 sm:bottom-36">
          <button
            type="button"
            onClick={onInteract}
            className="br-btn-primary flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-bold uppercase tracking-wide shadow-xl"
          >
            {hud.interactKind === 'eject' || hud.interactKind === 'parachute' ? (
              <Plane className="h-4 w-4" />
            ) : hud.interactKind === 'vehicle' ? (
              <Car className="h-4 w-4" />
            ) : (
              <Shield className="h-4 w-4" />
            )}
            <span>{hud.interactPrompt}</span>
          </button>
        </div>
      )}

      {showTouchControls && (
        <>
          {/* Left Floating Joystick */}
          <div
            className="pointer-events-auto absolute bottom-7 left-6 flex h-32 w-32 touch-none items-center justify-center rounded-full border border-white/25 bg-black/30"
            onPointerDown={handleJoyDown}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyUp}
            onPointerCancel={handleJoyUp}
          >
            <div className="h-14 w-14 rounded-full border border-white/15" />
            <div
              className="pointer-events-none absolute h-12 w-12 rounded-full border-2 border-amber-400 bg-amber-400/35"
              style={{
                transform: `translate(${knob.x}px, ${knob.y}px)`,
                opacity: knob.active ? 1 : 0.78,
              }}
            />
          </div>

          {/* Left Secondary Fire button for mobile two-thumb play */}
          {hud.stage === 'combat' && !hud.inVehicle && (
            <button
              type="button"
              aria-label="Fire Left"
              onPointerDown={(e) => {
                e.stopPropagation();
                onFire(true);
              }}
              onPointerUp={() => onFire(false)}
              onPointerCancel={() => onFire(false)}
              onPointerLeave={() => onFire(false)}
              className="pointer-events-auto absolute bottom-44 left-8 flex h-12 w-12 items-center justify-center rounded-full border border-amber-300/70 bg-amber-500/30 text-amber-100 active:scale-95"
            >
              <Target className="h-5 w-5" />
            </button>
          )}

          {/* Right Action Cluster */}
          {hud.stage === 'combat' && (
            <div className="pointer-events-none absolute bottom-6 right-5 flex flex-col items-end gap-2.5">
              {/* Top utility row */}
              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={onHeal}
                  aria-label="Use Heal"
                  className="flex h-11 w-11 flex-col items-center justify-center rounded-full border border-emerald-400/60 bg-black/55 text-emerald-300 active:scale-95"
                >
                  <Heart className="h-4 w-4" />
                  <span className="text-[9px] font-bold tabular-nums">
                    {hud.backpack.medkits + hud.backpack.bandages}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onGrenade}
                  aria-label="Throw Grenade"
                  className="flex h-11 w-11 flex-col items-center justify-center rounded-full border border-rose-400/60 bg-black/55 text-rose-300 active:scale-95"
                >
                  <Bomb className="h-4 w-4" />
                  <span className="text-[9px] font-bold tabular-nums">{hud.backpack.grenades}</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleBackpack}
                  aria-label="Open Backpack"
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white active:scale-95"
                >
                  <Backpack className="h-4 w-4" />
                </button>
              </div>

              {/* Main combat row */}
              <div className="pointer-events-auto flex items-end gap-3">
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={onCrouch}
                    aria-label="Crouch"
                    className={`flex h-12 w-12 items-center justify-center rounded-full border text-[11px] font-bold active:scale-95 ${
                      hud.isCrouching
                        ? 'border-amber-400 bg-amber-400/35 text-amber-100'
                        : 'border-white/25 bg-black/55 text-white'
                    }`}
                  >
                    {hud.isCrouching ? 'LOW' : 'CRH'}
                  </button>
                  <button
                    type="button"
                    onClick={onReload}
                    aria-label="Reload"
                    className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white active:scale-95"
                  >
                    <RotateCw className="h-5 w-5" />
                  </button>
                </div>

                {/* Large primary Fire trigger */}
                <button
                  type="button"
                  aria-label="Fire"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onFire(true);
                  }}
                  onPointerUp={() => onFire(false)}
                  onPointerCancel={() => onFire(false)}
                  onPointerLeave={() => onFire(false)}
                  className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-amber-300 bg-amber-500/45 text-white shadow-lg active:scale-95 active:bg-amber-500/70"
                >
                  <Target className="h-8 w-8" />
                </button>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    aria-label="Aim"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onAim(true);
                    }}
                    onPointerUp={() => onAim(false)}
                    onPointerCancel={() => onAim(false)}
                    onPointerLeave={() => onAim(false)}
                    className={`flex h-12 w-12 items-center justify-center rounded-full border active:scale-95 ${
                      hud.isAiming
                        ? 'border-amber-400 bg-amber-400/40 text-white'
                        : 'border-white/25 bg-black/55 text-white'
                    }`}
                  >
                    <Crosshair className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={onJump}
                    aria-label="Jump"
                    className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white active:scale-95"
                  >
                    <ArrowUp className="h-5 w-5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
