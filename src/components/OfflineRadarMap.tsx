import React, {useMemo, useState} from 'react';
import {Compass, LocateFixed, Minus, Plus, Satellite} from 'lucide-react';
import {
  computeBearingDeg,
  computeDriftProjection,
  computeSatellitePass,
  formatCoord,
  haversineKm,
  kmToNauticalMiles,
} from '../lib/geoSat.ts';
import type {
  AuthorityStation,
  ComplaintRecord,
  DistressBeacon,
  GpsBreadcrumb,
  RescuerUnit,
  SafeHaven,
  StationCategory,
} from '../types/rescue.ts';

interface OfflineRadarMapProps {
  beacons: DistressBeacon[];
  complaints?: ComplaintRecord[];
  rescuers: RescuerUnit[];
  safeHavens: SafeHaven[];
  stations?: AuthorityStation[];
  selectedBeaconId: string | null;
  onSelectBeacon: (id: string) => void;
  userFix: {lat: number; lng: number};
  localBreadcrumbs: GpsBreadcrumb[];
}

const STATION_COLOR: Record<StationCategory, {fill: string; tag: string}> = {
  hospital: {fill: '#fb7185', tag: 'HOSP'},
  police_station: {fill: '#818cf8', tag: 'POL'},
  rescue_station: {fill: '#fb923c', tag: 'RSC'},
  on_air_unit: {fill: '#22d3ee', tag: 'AIR'},
};

export const OfflineRadarMap: React.FC<OfflineRadarMapProps> = ({
  beacons,
  complaints = [],
  rescuers,
  safeHavens,
  stations = [],
  selectedBeaconId,
  onSelectBeacon,
  userFix,
  localBreadcrumbs,
}) => {
  const [rangeDegrees, setRangeDegrees] = useState(0.75);
  const [radarMode, setRadarMode] = useState<'satellite' | 'telemetry'>('satellite');

  const selectedBeacon = useMemo(
    () => beacons.find((b) => b.id === selectedBeaconId) ?? beacons[0] ?? null,
    [beacons, selectedBeaconId]
  );

  const center = useMemo(() => {
    if (selectedBeacon) {
      return {lat: selectedBeacon.lat, lng: selectedBeacon.lng};
    }
    return userFix;
  }, [selectedBeacon, userFix]);

  const satPass = useMemo(() => computeSatellitePass(center.lat, center.lng, Date.now()), [center.lat, center.lng]);

  const project = (lat: number, lng: number) => {
    const halfW = 360;
    const halfH = 230;
    const x = halfW + ((lng - center.lng) / rangeDegrees) * 240;
    const y = halfH - ((lat - center.lat) / rangeDegrees) * 210;
    return {x, y};
  };

  const userPoint = project(userFix.lat, userFix.lng);

  // Offline procedural satellite terrain & bathymetry relief polygons anchored to world grid
  const satelliteReliefContours = useMemo(() => {
    const baseLat = Math.floor(center.lat * 2) / 2;
    const baseLng = Math.floor(center.lng * 2) / 2;
    const contours: Array<{d: string; fill: string; stroke: string; opacity: number}> = [];
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        const seedLat = baseLat + i * 0.35;
        const seedLng = baseLng + j * 0.35;
        const h = Math.sin(seedLat * 12.9898 + seedLng * 78.233) * 43758.5453;
        const frac = h - Math.floor(h);
        const pts: string[] = [];
        const steps = 10;
        const rx = 0.22 + frac * 0.18;
        const ry = 0.18 + ((frac * 7) % 1) * 0.16;
        for (let k = 0; k < steps; k++) {
          const ang = (k / steps) * Math.PI * 2;
          const wobble = 0.72 + 0.35 * Math.sin(ang * 3 + frac * 6.28);
          const p = project(seedLat + Math.sin(ang) * ry * wobble, seedLng + Math.cos(ang) * rx * wobble);
          pts.push(`${k === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`);
        }
        pts.push('Z');
        const isElevation = frac > 0.46;
        contours.push({
          d: pts.join(' '),
          fill: isElevation ? '#132a24' : '#082032',
          stroke: isElevation ? '#1f493d' : '#0f3554',
          opacity: isElevation ? 0.55 : 0.48,
        });
      }
    }
    return contours;
  }, [center.lat, center.lng, rangeDegrees]);

  const trailPoints = useMemo(() => {
    const src = selectedBeacon?.breadcrumbs?.length ? selectedBeacon.breadcrumbs : localBreadcrumbs;
    return src
      .map((pt) => {
        const p = project(pt.lat, pt.lng);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ');
  }, [localBreadcrumbs, selectedBeacon, center.lat, center.lng, rangeDegrees]);

  const drift = useMemo(() => {
    const src = selectedBeacon?.breadcrumbs?.length ? selectedBeacon.breadcrumbs : localBreadcrumbs;
    return computeDriftProjection(src);
  }, [localBreadcrumbs, selectedBeacon]);

  const nearestRescuer = useMemo(() => {
    if (!selectedBeacon || rescuers.length === 0) return null;
    let best: {unit: RescuerUnit; km: number; bearing: number} | null = null;
    for (const unit of rescuers) {
      const km = haversineKm(unit.lat, unit.lng, selectedBeacon.lat, selectedBeacon.lng);
      if (!best || km < best.km) {
        best = {
          unit,
          km,
          bearing: computeBearingDeg(unit.lat, unit.lng, selectedBeacon.lat, selectedBeacon.lng),
        };
      }
    }
    return best;
  }, [rescuers, selectedBeacon]);

  return (
    <div className="relative w-full h-[460px] lg:h-[540px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 overflow-hidden select-none">
      {/* Top Satellite Radar Overlay Bar */}
      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-xs backdrop-blur-sm">
          <Satellite className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span className="font-semibold text-slate-100">Offline Satellite Map Radar</span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span className="font-mono text-emerald-300 tabular-nums">
            {satPass.constellation} ({satPass.elevationDeg}° EL)
          </span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span className="font-mono text-slate-300 tabular-nums">
            {formatCoord(center.lat, 'lat')} {formatCoord(center.lng, 'lng')}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 p-1 backdrop-blur-sm">
          <button
            type="button"
            onClick={() => setRadarMode((m) => (m === 'satellite' ? 'telemetry' : 'satellite'))}
            className="flex h-8 px-2.5 items-center gap-1 rounded-md text-xs font-medium text-emerald-300 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Compass className="h-3.5 w-3.5" />
            {radarMode === 'satellite' ? 'Sat Terrain' : 'Vector Grid'}
          </button>
          <button
            type="button"
            onClick={() => setRangeDegrees((r) => Math.max(0.15, Number((r * 0.65).toFixed(3))))}
            aria-label="Zoom in radar"
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setRangeDegrees((r) => Math.min(3.5, Number((r * 1.45).toFixed(3))))}
            aria-label="Zoom out radar"
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setRangeDegrees(0.75)}
            aria-label="Reset radar zoom"
            className="flex h-8 px-2 items-center gap-1 rounded-md text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </div>

      <svg viewBox="0 0 720 460" className="h-full w-full" role="img" aria-label="Offline Satellite Map and GPS Coordinate Radar">
        <defs>
          <radialGradient id="satEarthGrad" cx="50%" cy="50%" r="65%">
            <stop offset="0%" stopColor="#0a1f2e" />
            <stop offset="60%" stopColor="#061421" />
            <stop offset="100%" stopColor="#020810" />
          </radialGradient>
          <linearGradient id="radarBeamGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="satFootprint" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0.14" />
            <stop offset="75%" stopColor="#34d399" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="720" height="460" fill="url(#satEarthGrad)" />

        {/* Offline Satellite Topographic & Bathymetric Contours */}
        {radarMode === 'satellite' && (
          <g>
            {satelliteReliefContours.map((c, idx) => (
              <path
                key={idx}
                d={c.d}
                fill={c.fill}
                fillOpacity={c.opacity}
                stroke={c.stroke}
                strokeWidth="1"
              />
            ))}
          </g>
        )}

        {/* Orbital Satellite Ground-Track Arc & Beam Footprint */}
        <path
          d={`M -40 ${380 - (satPass.azimuthDeg % 140)} Q 360 ${140 + (satPass.elevationDeg % 80)} 760 ${80 + (satPass.azimuthDeg % 120)}`}
          fill="none"
          stroke="#10b981"
          strokeOpacity="0.28"
          strokeWidth="1.5"
          strokeDasharray="6 6"
        />
        <circle cx={userPoint.x} cy={userPoint.y} r="135" fill="url(#satFootprint)" />

        {/* Lat/Lon Graticule */}
        {[-0.6, -0.3, 0, 0.3, 0.6].map((offset) => {
          const x = 360 + offset * 240;
          const y = 230 + offset * 210;
          return (
            <g key={offset} opacity="0.22">
              <line x1={x} y1="0" x2={x} y2="460" stroke="#475569" strokeWidth="1" strokeDasharray="3 5" />
              <line x1="0" y1={y} x2="720" y2={y} stroke="#475569" strokeWidth="1" strokeDasharray="3 5" />
            </g>
          );
        })}

        {/* Concentric Radar Range Rings */}
        {[70, 140, 210].map((radius, idx) => (
          <g key={radius}>
            <circle
              cx="360"
              cy="230"
              r={radius}
              fill="none"
              stroke="#1e3a4c"
              strokeWidth="1.25"
            />
            <text
              x="366"
              y={230 - radius + 12}
              fill="#64748b"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              {Math.round(kmToNauticalMiles((rangeDegrees * 111 * radius) / 220))} nm
            </text>
            {idx === 2 && (
              <>
                <text x="356" y="18" fill="#94a3b8" fontSize="10" fontFamily="JetBrains Mono, monospace">N</text>
                <text x="356" y="448" fill="#64748b" fontSize="10" fontFamily="JetBrains Mono, monospace">S</text>
                <text x="18" y="234" fill="#64748b" fontSize="10" fontFamily="JetBrains Mono, monospace">W</text>
                <text x="694" y="234" fill="#64748b" fontSize="10" fontFamily="JetBrains Mono, monospace">E</text>
              </>
            )}
          </g>
        ))}

        {/* Radar Sweep Sector */}
        <path d="M360,230 L570,230 A210,210 0 0,0 508,82 Z" fill="url(#radarBeamGrad)" opacity="0.6" />

        {/* Crosshairs */}
        <line x1="360" y1="24" x2="360" y2="436" stroke="#1e293b" strokeWidth="1" />
        <line x1="40" y1="230" x2="680" y2="230" stroke="#1e293b" strokeWidth="1" />

        {/* Intercept line from assigned rescuer to selected beacon */}
        {selectedBeacon && selectedBeacon.assignedRescuerId && (() => {
          const unit = rescuers.find((r) => r.id === selectedBeacon.assignedRescuerId);
          if (!unit) return null;
          const bPt = project(selectedBeacon.lat, selectedBeacon.lng);
          const uPt = project(unit.lat, unit.lng);
          return (
            <line
              x1={uPt.x}
              y1={uPt.y}
              x2={bPt.x}
              y2={bPt.y}
              stroke="#38bdf8"
              strokeWidth="1.5"
              strokeDasharray="6 4"
            />
          );
        })()}

        {/* Maritime Drift Search-Area Cone */}
        {drift && (() => {
          const pts = drift.conePolygon
            .map((p) => {
              const xy = project(p.lat, p.lng);
              return `${xy.x.toFixed(1)},${xy.y.toFixed(1)}`;
            })
            .join(' ');
          const p1h = project(drift.projected1h.lat, drift.projected1h.lng);
          return (
            <g>
              <polygon
                points={pts}
                fill="#f59e0b"
                fillOpacity="0.14"
                stroke="#f59e0b"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              <circle cx={p1h.x} cy={p1h.y} r="3" fill="#fbbf24" />
              <text x={p1h.x + 7} y={p1h.y + 3} fill="#fcd34d" fontSize="9" fontFamily="JetBrains Mono, monospace">
                +1h DRIFT
              </text>
            </g>
          );
        })()}

        {/* GPS breadcrumb drift polyline */}
        {trailPoints && (
          <polyline
            fill="none"
            stroke="#f59e0b"
            strokeWidth="2"
            strokeLinejoin="round"
            points={trailPoints}
            opacity="0.85"
          />
        )}

        {/* Safe Harbors & Cyclone Shelters */}
        {safeHavens.map((haven) => {
          const pt = project(haven.lat, haven.lng);
          return (
            <g key={haven.id} transform={`translate(${pt.x}, ${pt.y})`}>
              <rect x="-5" y="-5" width="10" height="10" rx="2" fill="#0d9488" stroke="#0f172a" strokeWidth="1.5" />
              <text x="9" y="3" fill="#5eead4" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                {haven.name.split(' ').slice(0, 2).join(' ')}
              </text>
            </g>
          );
        })}

        {/* Hospitals, Police Stations, Rescue Stations & On-Air Rescuers */}
        {stations.map((st) => {
          const pt = project(st.lat, st.lng);
          const style = STATION_COLOR[st.category];
          return (
            <g key={st.id} transform={`translate(${pt.x}, ${pt.y})`}>
              <polygon points="0,-6 6,0 0,6 -6,0" fill={style.fill} stroke="#0f172a" strokeWidth="1.5" />
              <text x="9" y="3" fill={style.fill} fontSize="9" fontFamily="JetBrains Mono, monospace">
                {style.tag} · {st.callsign}
              </text>
            </g>
          );
        })}

        {/* Genuine Citizen Complaints */}
        {complaints.map((cmp) => {
          const pt = project(cmp.lat, cmp.lng);
          const color = cmp.status === 'resolved' ? '#10b981' : cmp.status === 'dispatched' ? '#38bdf8' : '#fb923c';
          return (
            <g key={cmp.id} transform={`translate(${pt.x}, ${pt.y})`}>
              <rect x="-5" y="-5" width="10" height="10" fill={color} stroke="#0f172a" strokeWidth="1.5" transform="rotate(45)" />
              <text x="10" y="3" fill="#fed7aa" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                CMP · {cmp.title.slice(0, 14)}
              </text>
            </g>
          );
        })}

        {/* Current Device GPS / Satellite Signal Fix Marker */}
        <g transform={`translate(${userPoint.x}, ${userPoint.y})`}>
          <circle r="12" fill="none" stroke="#34d399" strokeWidth="1.5" opacity="0.7" />
          <circle r="4.5" fill="#34d399" />
          <text x="13" y="4" fill="#a7f3d0" fontSize="10" fontFamily="JetBrains Mono, monospace">
            SAT LOCK · YOU
          </text>
        </g>

        {/* Rescuer Units */}
        {rescuers.map((unit) => {
          const pt = project(unit.lat, unit.lng);
          const color = unit.availability === 'available' ? '#10b981' : '#38bdf8';
          return (
            <g key={unit.id} transform={`translate(${pt.x}, ${pt.y})`}>
              <polygon
                points="0,-9 7,7 0,3 -7,7"
                fill={color}
                stroke="#0f172a"
                strokeWidth="1.5"
                transform={`rotate(${unit.headingDeg})`}
              />
              <text x="11" y="4" fill="#cbd5e1" fontSize="10" fontFamily="JetBrains Mono, monospace">
                {unit.callsign}
              </text>
            </g>
          );
        })}

        {/* Distress Beacons */}
        {beacons.map((b) => {
          const pt = project(b.lat, b.lng);
          const isSelected = selectedBeacon?.id === b.id;
          const color =
            b.status === 'rescued'
              ? '#10b981'
              : b.severity === 'critical'
              ? '#ef4444'
              : '#f59e0b';
          return (
            <g
              key={b.id}
              transform={`translate(${pt.x}, ${pt.y})`}
              onClick={() => onSelectBeacon(b.id)}
              style={{cursor: 'pointer'}}
            >
              {isSelected && (
                <circle r="16" fill="none" stroke="#f8fafc" strokeWidth="1.5" strokeDasharray="4 3" />
              )}
              <circle r="7.5" fill={color} stroke="#0f172a" strokeWidth="2" />
              <text x="11" y="-4" fill="#f8fafc" fontSize="11" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                {b.callsign}
              </text>
              <text x="11" y="9" fill="#94a3b8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                {b.hazard.toUpperCase()} · {b.peopleCount}P
              </text>
            </g>
          );
        })}
      </svg>

      {/* Bottom Legend & Bearing Summary */}
      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-2 text-xs backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-4 text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> SOS Signal
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rotate-45 bg-orange-400" /> Citizen Complaint
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Rescue Unit / Sat Lock
          </span>
        </div>

        {selectedBeacon && nearestRescuer && (
          <div className="font-mono text-slate-200 tabular-nums">
            {drift ? `Drift ${drift.speedKnots}kt (${drift.bearingDeg}°) · ` : ''}
            Nearest: {nearestRescuer.unit.callsign} ·{' '}
            {kmToNauticalMiles(nearestRescuer.km).toFixed(1)} nm ({nearestRescuer.bearing}°)
          </div>
        )}
      </div>
    </div>
  );
};
