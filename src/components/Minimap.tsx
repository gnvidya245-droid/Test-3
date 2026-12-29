import React, { useMemo } from 'react';
import { WORLD_HALF } from '../game/catalog';
import { riverCenterX } from '../game/terrain';
import type { HudSnapshot } from '../game/types';

interface MinimapProps {
  hud: HudSnapshot;
  expanded: boolean;
  onToggleExpand: () => void;
}

export const Minimap: React.FC<MinimapProps> = ({ hud, expanded, onToggleExpand }) => {
  const size = expanded ? 280 : 124;
  const viewHalf = WORLD_HALF;

  const toMap = (x: number, z: number) => ({
    x: ((x + viewHalf) / (viewHalf * 2)) * size,
    y: ((z + viewHalf) / (viewHalf * 2)) * size,
  });

  const riverPath = useMemo(() => {
    const pts: string[] = [];
    for (let z = -100; z <= 220; z += 16) {
      const rx = riverCenterX(z);
      const px = ((rx + WORLD_HALF) / (WORLD_HALF * 2)) * size;
      const py = ((z + WORLD_HALF) / (WORLD_HALF * 2)) * size;
      pts.push(`${pts.length === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`);
    }
    return pts.join(' ');
  }, [size]);

  const pPos = toMap(hud.playerX, hud.playerZ);
  const zCur = toMap(hud.zoneCenterX, hud.zoneCenterZ);
  const zNext = toMap(hud.nextZoneCenterX, hud.nextZoneCenterZ);
  const scaleR = (r: number) => (r / (viewHalf * 2)) * size;
  const arrowDeg = -(hud.playerYaw * 180) / Math.PI;

  const isIron = hud.mapId === 'ironhold';

  return (
    <button
      type="button"
      onClick={onToggleExpand}
      aria-label={expanded ? 'Close full map' : 'Expand map'}
      className="relative overflow-hidden rounded-lg border border-white/20 bg-[#10222d] shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
        {/* Ocean backdrop */}
        <rect x={0} y={0} width={size} height={size} fill={isIron ? '#162833' : '#0f3947'} />
        {/* Island silhouette */}
        <circle
          cx={size * 0.5}
          cy={size * 0.5}
          r={size * 0.44}
          fill={isIron ? '#444f42' : '#35663d'}
          stroke={isIron ? '#6f695b' : '#b8a578'}
          strokeWidth={expanded ? 3 : 2}
        />
        {/* Mountain ridge indicator */}
        <circle
          cx={toMap(-14, -136).x}
          cy={toMap(-14, -136).y}
          r={scaleR(42)}
          fill={isIron ? '#57534e' : '#64748b'}
          opacity={0.65}
        />
        {/* Winding Saffron River */}
        <path
          d={riverPath}
          fill="none"
          stroke={isIron ? '#234a5c' : '#1b899e'}
          strokeWidth={expanded ? 6 : 3.5}
          strokeLinecap="round"
        />

        {/* POI markers */}
        {expanded &&
          hud.mapPoiList.map((poi) => {
            const pt = toMap(poi.x, poi.z);
            return (
              <g key={poi.name}>
                <circle cx={pt.x} cy={pt.y} r={2.5} fill="#e2e8f0" />
                <text
                  x={pt.x}
                  y={pt.y - 5}
                  textAnchor="middle"
                  fill="#f8fafc"
                  fontSize="8.5"
                  fontWeight="600"
                  stroke="#0d1216"
                  strokeWidth="2.2"
                  paintOrder="stroke"
                >
                  {poi.name}
                </text>
              </g>
            );
          })}

        {/* Current shrinking zone */}
        {hud.mode !== 'training' && (
          <>
            <circle
              cx={zCur.x}
              cy={zCur.y}
              r={Math.max(1, scaleR(hud.zoneRadius))}
              fill="none"
              stroke="#ef4444"
              strokeWidth={expanded ? 2 : 1.5}
            />
            <circle
              cx={zNext.x}
              cy={zNext.y}
              r={Math.max(1, scaleR(hud.nextZoneRadius))}
              fill="none"
              stroke="#ffffff"
              strokeWidth={expanded ? 1.5 : 1}
              strokeDasharray="3 2"
            />
          </>
        )}

        {/* World blips */}
        {hud.minimapBlips.map((b, i) => {
          const pt = toMap(b.x, b.z);
          if (b.kind === 'enemy') {
            return <circle key={i} cx={pt.x} cy={pt.y} r={expanded ? 3.5 : 2.6} fill="#ef4444" />;
          }
          if (b.kind === 'ally') {
            return <circle key={i} cx={pt.x} cy={pt.y} r={expanded ? 3.5 : 2.6} fill="#38bdf8" />;
          }
          if (b.kind === 'drop') {
            return <rect key={i} x={pt.x - 3} y={pt.y - 3} width={6} height={6} fill="#f5a623" stroke="#fff" strokeWidth={0.8} />;
          }
          if (b.kind === 'vehicle' && expanded) {
            return <circle key={i} cx={pt.x} cy={pt.y} r={2.2} fill="#facc15" />;
          }
          return null;
        })}

        {/* Player arrow */}
        <g transform={`translate(${pPos.x.toFixed(1)}, ${pPos.y.toFixed(1)}) rotate(${arrowDeg.toFixed(1)})`}>
          <polygon
            points="0,-6 4.5,5 0,2.5 -4.5,5"
            fill="#f5a623"
            stroke="#0d1216"
            strokeWidth="1.2"
          />
        </g>
      </svg>

      {!expanded && (
        <div className="pointer-events-none absolute bottom-1 left-1.5 right-1.5 truncate text-center text-[9px] font-semibold text-white/90 drop-shadow">
          {hud.zoneName}
        </div>
      )}
    </button>
  );
};
