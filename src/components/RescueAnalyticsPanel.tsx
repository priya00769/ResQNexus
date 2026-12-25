import React, {useMemo, useState} from 'react';
import {BarChart3, Compass, Navigation, Target, Users} from 'lucide-react';
import {computeBearingDeg, haversineKm, kmToNauticalMiles} from '../lib/geoSat.ts';
import type {ComplaintRecord, DistressBeacon, RescuerUnit} from '../types/rescue.ts';

interface RescueAnalyticsPanelProps {
  beacons: DistressBeacon[];
  complaints: ComplaintRecord[];
  rescuers: RescuerUnit[];
  onAssignUnit?: (beaconId: string, rescuerId: string) => Promise<unknown>;
}

export const RescueAnalyticsPanel: React.FC<RescueAnalyticsPanelProps> = ({
  beacons,
  complaints,
  rescuers,
  onAssignUnit,
}) => {
  const [selectedBeaconId, setSelectedBeaconId] = useState<string>(beacons[0]?.id || '');
  const [assignMsg, setAssignMsg] = useState<string | null>(null);

  const metrics = useMemo(() => {
    const activeSos = beacons.filter((b) => b.status !== 'rescued').length;
    const rescuedSos = beacons.filter((b) => b.status === 'rescued').length;
    const openReports = complaints.filter((c) => c.status !== 'resolved').length;
    const resolvedReports = complaints.filter((c) => c.status === 'resolved').length;
    const totalSurvivorsAtRisk =
      beacons.filter((b) => b.status !== 'rescued').reduce((s, b) => s + b.peopleCount, 0) +
      complaints.filter((c) => c.status !== 'resolved').reduce((s, c) => s + (c.peopleCount ?? 1), 0);
    const availableUnits = rescuers.filter((r) => r.availability === 'available').length;

    const byChannel: Record<string, number> = {cellular: 0, mesh: 0, satellite_burst: 0, offline_sync: 0};
    for (const b of beacons) byChannel[b.channel] = (byChannel[b.channel] ?? 0) + 1;

    const byHazard: Record<string, number> = {maritime: 0, cyclone: 0, flood: 0, earthquake: 0};
    for (const b of beacons) byHazard[b.hazard] = (byHazard[b.hazard] ?? 0) + 1;

    const responseDurationsMin: number[] = [];
    for (const c of complaints) {
      if (c.acceptedAt && c.createdAt) {
        const diff = (new Date(c.acceptedAt).getTime() - new Date(c.createdAt).getTime()) / 60000;
        if (Number.isFinite(diff) && diff >= 0) responseDurationsMin.push(diff);
      }
    }
    const avgAckMin =
      responseDurationsMin.length > 0
        ? (responseDurationsMin.reduce((a, b) => a + b, 0) / responseDurationsMin.length).toFixed(1)
        : null;

    return {
      activeSos,
      rescuedSos,
      openReports,
      resolvedReports,
      totalSurvivorsAtRisk,
      availableUnits,
      byChannel,
      byHazard,
      avgAckMin,
    };
  }, [beacons, complaints, rescuers]);

  const targetBeacon = useMemo(
    () => beacons.find((b) => b.id === selectedBeaconId) ?? beacons.find((b) => b.status !== 'rescued') ?? beacons[0] ?? null,
    [beacons, selectedBeaconId]
  );

  const rankedUnits = useMemo(() => {
    if (!targetBeacon) return [];
    return rescuers
      .map((u) => {
        const distKm = haversineKm(u.lat, u.lng, targetBeacon.lat, targetBeacon.lng);
        const distNm = kmToNauticalMiles(distKm);
        const speed = Math.max(1, u.speedKnots);
        const etaMin = (distNm / speed) * 60;
        const bearing = computeBearingDeg(u.lat, u.lng, targetBeacon.lat, targetBeacon.lng);
        // Composite optimization score (lower ETA + available status = higher score)
        const availabilityBonus =
          u.availability === 'available' ? 35 : u.availability === 'on_scene' ? 10 : u.availability === 'dispatched' ? 0 : -40;
        const typeBonus =
          targetBeacon.severity === 'critical' && u.unitType === 'sar_helicopter' ? 15 : 5;
        const score = Math.max(0, Math.min(100, Math.round(100 - etaMin * 0.45 + availabilityBonus + typeBonus)));
        return {unit: u, distNm, etaMin, bearing, score};
      })
      .sort((a, b) => b.score - a.score);
  }, [rescuers, targetBeacon]);

  const maxChannel = Math.max(1, ...Object.values(metrics.byChannel));
  const maxHazard = Math.max(1, ...Object.values(metrics.byHazard));

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-6">
      <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-sky-600 dark:text-sky-400" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Emergency Analytics &amp; Response Optimization
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          Live operational metrics computed strictly from real SOS beacons, incident reports, and active rescue units. Zero simulated numbers.
        </p>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Active SOS / Open Reports</div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-red-600 dark:text-red-400 tabular-nums">
            {metrics.activeSos + metrics.openReports}
          </div>
          <div className="text-[11px] text-slate-500">{metrics.activeSos} SOS · {metrics.openReports} reports</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Survivors Needing Help</div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums flex items-center gap-1.5">
            <Users className="h-5 w-5 text-sky-600" />
            {metrics.totalSurvivorsAtRisk}
          </div>
          <div className="text-[11px] text-slate-500">{metrics.rescuedSos + metrics.resolvedReports} resolved total</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Available Rescue Units</div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {metrics.availableUnits}/{rescuers.length}
          </div>
          <div className="text-[11px] text-slate-500">Ready on duty</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
          <div className="text-[11px] font-semibold uppercase text-slate-500">Avg Report Ack Time</div>
          <div className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {metrics.avgAckMin ? `${metrics.avgAckMin}m` : '—'}
          </div>
          <div className="text-[11px] text-slate-500">Real accepted timestamps</div>
        </div>
      </div>

      {/* SVG Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 space-y-3">
          <div className="text-xs font-bold text-slate-900 dark:text-white">Beacons by Transport Channel</div>
          <div className="space-y-2.5">
            {Object.entries(metrics.byChannel).map(([key, count]) => (
              <div key={key} className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono">
                  <span className="uppercase">{key.replace('_', ' ')}</span>
                  <span className="font-bold">{count}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-sky-600 transition-all"
                    style={{width: `${(count / maxChannel) * 100}%`}}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 space-y-3">
          <div className="text-xs font-bold text-slate-900 dark:text-white">Beacons by Hazard Category</div>
          <div className="space-y-2.5">
            {Object.entries(metrics.byHazard).map(([key, count]) => (
              <div key={key} className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono">
                  <span className="uppercase">{key}</span>
                  <span className="font-bold">{count}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-amber-500 transition-all"
                    style={{width: `${(count / maxHazard) * 100}%`}}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Response Optimization Ranker */}
      <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-5 dark:border-sky-900/50 dark:bg-sky-950/20 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Optimal Nearest-Unit Assignment Ranker
            </h3>
          </div>
          {beacons.length > 0 && (
            <select
              value={targetBeacon?.id || ''}
              onChange={(e) => setSelectedBeaconId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {beacons.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.callsign} ({b.hazard} · {b.status})
                </option>
              ))}
            </select>
          )}
        </div>

        {assignMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
            {assignMsg}
          </div>
        )}

        {!targetBeacon || rankedUnits.length === 0 ? (
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Add at least one active SOS beacon and check in rescue units to rank optimal intercept pairings by nautical distance, speed, bearing, and duty availability.
          </p>
        ) : (
          <div className="space-y-2">
            {rankedUnits.map((row, idx) => (
              <div
                key={row.unit.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-0.5 text-xs">
                  <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                    <span className="font-mono text-sky-600">#{idx + 1}</span>
                    <span>{row.unit.callsign} ({row.unit.agency})</span>
                    <span className="font-mono text-[11px] uppercase text-slate-500">
                      {row.unit.availability.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Compass className="h-3 w-3" /> {row.distNm.toFixed(1)} nm ({row.bearing}°)
                    </span>
                    <span>ETA ~{Math.round(row.etaMin)} min @ {row.unit.speedKnots} kt</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                      Fit Score: {row.score}/100
                    </span>
                  </div>
                </div>
                {onAssignUnit && targetBeacon.status !== 'rescued' && (
                  <button
                    type="button"
                    disabled={row.unit.availability === 'off_duty'}
                    onClick={() => {
                      void onAssignUnit(targetBeacon.id, row.unit.id).then(() => {
                        setAssignMsg(`Assigned ${row.unit.callsign} to ${targetBeacon.callsign} (ETA ~${Math.round(row.etaMin)} min).`);
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    Assign Unit
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
