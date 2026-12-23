import React, {useMemo, useState} from 'react';
import {
  Building2,
  CheckCircle2,
  Hospital,
  MessageSquare,
  Plane,
  Radio,
  Send,
  ShieldAlert,
} from 'lucide-react';
import {computeBearingDeg, haversineKm, kmToNauticalMiles} from '../lib/geoSat.ts';
import type {
  AlertDelivery,
  AuthorityStation,
  DispatchMessage,
  DistressBeacon,
  RescuerUnit,
  StationCategory,
} from '../types/rescue.ts';

interface SurvivorDeliveryTrackerProps {
  activeBeacon: DistressBeacon | null;
  beacons: DistressBeacon[];
  onSelectBeacon: (id: string) => void;
  rescuers: RescuerUnit[];
  stations: AuthorityStation[];
  deliveries: AlertDelivery[];
  messages: DispatchMessage[];
  onSendMessage: (input: {
    beaconId: string;
    senderRole: 'survivor' | 'rescuer' | 'dispatch';
    senderName: string;
    body: string;
    channel: DispatchMessage['channel'];
  }) => Promise<{queued: boolean}>;
  userFix: {lat: number; lng: number};
  isOnline: boolean;
}

const CATEGORY_META: Record<
  StationCategory,
  {label: string; short: string; icon: React.ReactNode; accent: string}
> = {
  hospital: {
    label: 'Nearby Hospital',
    short: 'Hospital',
    icon: <Hospital className="h-4 w-4 text-rose-600 dark:text-rose-400" />,
    accent: 'text-rose-700 dark:text-rose-400',
  },
  police_station: {
    label: 'Police Station',
    short: 'Police',
    icon: <ShieldAlert className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
    accent: 'text-indigo-700 dark:text-indigo-400',
  },
  rescue_station: {
    label: 'Rescue Station',
    short: 'Rescue Base',
    icon: <Building2 className="h-4 w-4 text-orange-600 dark:text-orange-400" />,
    accent: 'text-orange-700 dark:text-orange-400',
  },
  on_air_unit: {
    label: 'Rescuer On-Air',
    short: 'On-Air',
    icon: <Plane className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />,
    accent: 'text-cyan-700 dark:text-cyan-400',
  },
};

export const SurvivorDeliveryTracker: React.FC<SurvivorDeliveryTrackerProps> = ({
  activeBeacon,
  beacons,
  onSelectBeacon,
  rescuers,
  stations,
  deliveries,
  messages,
  onSendMessage,
  userFix,
  isOnline,
}) => {
  const [msgText, setMsgText] = useState('');
  const [sending, setSending] = useState(false);

  const beaconDeliveries = useMemo(() => {
    if (!activeBeacon) return [];
    return deliveries.filter((d) => d.beaconId === activeBeacon.id);
  }, [activeBeacon, deliveries]);

  const assignedUnit = useMemo(() => {
    if (!activeBeacon?.assignedRescuerId) return null;
    return rescuers.find((r) => r.id === activeBeacon.assignedRescuerId) ?? null;
  }, [activeBeacon, rescuers]);

  const unitEta = useMemo(() => {
    if (!activeBeacon || !assignedUnit) return null;
    const km = haversineKm(assignedUnit.lat, assignedUnit.lng, activeBeacon.lat, activeBeacon.lng);
    const nm = kmToNauticalMiles(km);
    const bearing = computeBearingDeg(assignedUnit.lat, assignedUnit.lng, activeBeacon.lat, activeBeacon.lng);
    const etaMin =
      assignedUnit.speedKnots > 0 ? Math.max(1, Math.round((nm / assignedUnit.speedKnots) * 60)) : null;
    return {nm, km, bearing, etaMin};
  }, [activeBeacon, assignedUnit]);

  const nearestByCategory = useMemo(() => {
    const refLat = activeBeacon?.lat ?? userFix.lat;
    const refLng = activeBeacon?.lng ?? userFix.lng;
    const cats: StationCategory[] = ['hospital', 'police_station', 'rescue_station', 'on_air_unit'];
    return cats
      .map((cat) => {
        const list = stations
          .filter((s) => s.category === cat && s.onDuty)
          .map((s) => ({
            station: s,
            km: haversineKm(refLat, refLng, s.lat, s.lng),
            bearing: computeBearingDeg(refLat, refLng, s.lat, s.lng),
          }))
          .sort((a, b) => a.km - b.km);
        if (cat === 'hospital' && list.length > 1) {
          const general = list.find(
            (item) => item.station.facilityTier !== 'specialty_clinic' && item.km <= list[0].km + 4
          );
          if (general) return general;
        }
        return list[0] ?? null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [activeBeacon?.lat, activeBeacon?.lng, stations, userFix.lat, userFix.lng]);

  const threadMessages = useMemo(() => {
    if (!activeBeacon) return [];
    return messages.filter((m) => m.beaconId === activeBeacon.id);
  }, [activeBeacon, messages]);

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBeacon || !msgText.trim()) return;
    setSending(true);
    try {
      await onSendMessage({
        beaconId: activeBeacon.id,
        senderRole: 'survivor',
        senderName: activeBeacon.reporterName,
        body: msgText.trim(),
        channel: isOnline ? activeBeacon.channel : 'offline_sync',
      });
      setMsgText('');
    } finally {
      setSending(false);
    }
  };

  const progressStage = !activeBeacon
    ? 0
    : activeBeacon.status === 'rescued'
    ? 4
    : assignedUnit && activeBeacon.status === 'en_route'
    ? 3
    : assignedUnit || beaconDeliveries.some((d) => d.status !== 'delivered')
    ? 2
    : 1;

  return (
    <div className="space-y-6">
      {/* Live Rescue Order-Style Progress Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Live Help Delivery & Rescue Tracker
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Every SOS automatically dispatches to nearby hospitals, police stations, rescue stations, and on-air aircraft.
            </p>
          </div>

          {beacons.length > 0 && (
            <select
              aria-label="Select your active SOS beacon"
              value={activeBeacon?.id || ''}
              onChange={(e) => onSelectBeacon(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {beacons.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.callsign} ({b.status.replace('_', ' ')})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* 4-Stage Progress Steps */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            {step: 1, title: 'SOS Broadcasted', sub: activeBeacon ? activeBeacon.callsign : 'Waiting for SOS'},
            {
              step: 2,
              title: 'Agencies Alerted',
              sub: `${beaconDeliveries.length} nearby stations notified`,
            },
            {
              step: 3,
              title: 'Rescuer En Route',
              sub: assignedUnit
                ? `${assignedUnit.callsign}${unitEta?.etaMin ? ` · ~${unitEta.etaMin}m` : ''}`
                : 'Awaiting unit accept',
            },
            {
              step: 4,
              title: 'Survivors Safe',
              sub: activeBeacon?.status === 'rescued' ? 'Rescue confirmed' : 'Active monitoring',
            },
          ].map((item) => {
            const reached = progressStage >= item.step;
            return (
              <div
                key={item.step}
                className={`rounded-lg border p-3 ${
                  reached
                    ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/30'
                    : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span
                    className={
                      reached ? 'text-emerald-800 dark:text-emerald-300' : 'text-slate-500 dark:text-slate-400'
                    }
                  >
                    {item.step}. {item.title}
                  </span>
                  {reached && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                </div>
                <p className="mt-1 text-xs font-mono text-slate-600 dark:text-slate-300 truncate">
                  {item.sub}
                </p>
              </div>
            );
          })}
        </div>

        {/* Multi-Agency Delivery Receipts */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Help Message Delivery Receipts ({beaconDeliveries.length})
            </h3>
            {assignedUnit && unitEta && (
              <span className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-400 tabular-nums">
                Assigned: {assignedUnit.callsign} · {unitEta.nm.toFixed(1)} nm ({unitEta.bearing}°)
                {unitEta.etaMin ? ` · ETA ${unitEta.etaMin} min` : ''}
              </span>
            )}
          </div>

          {beaconDeliveries.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Broadcast an SOS above to automatically route help alerts to the nearest Hospital, Police Station, Rescue Station, and On-Air unit.
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
              {beaconDeliveries.map((dlv) => {
                const meta = CATEGORY_META[dlv.targetCategory];
                const statusLabel =
                  dlv.status === 'en_route'
                    ? 'Unit En Route'
                    : dlv.status === 'acknowledged'
                    ? 'Acknowledged'
                    : 'Delivered';
                const statusTone =
                  dlv.status === 'en_route'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : dlv.status === 'acknowledged'
                    ? 'text-sky-700 dark:text-sky-400'
                    : 'text-amber-700 dark:text-amber-400';

                return (
                  <div
                    key={dlv.id}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                        {meta.icon}
                        <span>{meta.label}</span>
                      </div>
                      <span className={`text-xs font-semibold uppercase ${statusTone}`}>{statusLabel}</span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {dlv.targetName}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{dlv.distanceKm} km away</span>
                      <span aria-hidden="true">·</span>
                      <span>Bearing {dlv.bearingDeg}°</span>
                      <span aria-hidden="true">·</span>
                      <span>Sent {dlv.deliveredAt.slice(11, 19)} UTC</span>
                    </div>
                    {dlv.acknowledgedBy && (
                      <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                        Confirmed by {dlv.acknowledgedBy}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Split: Nearby Stations Directory & Direct Rescuer Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Nearest Emergency Stations & On-Air Coverage
            </h3>
          </div>
          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {nearestByCategory.map(({station, km, bearing}) => {
              const meta = CATEGORY_META[station.category];
              return (
                <div key={station.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      {meta.icon}
                      <span className={meta.accent}>{meta.short}</span>
                      <span className="text-slate-900 dark:text-slate-100">{station.name}</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {station.radioChannel} · Tel {station.emergencyLine}
                    </div>
                  </div>
                  <div className="text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
                    <div>{km.toFixed(1)} km</div>
                    <div className="text-slate-500">{bearing}°</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Direct Two-Way Comms with Rescuers
              </h3>
            </div>
            {activeBeacon && (
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {activeBeacon.callsign}
              </span>
            )}
          </div>

          <div className="mt-3 space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
            {threadMessages.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No radio replies yet. Send a situation update or wait for your assigned rescue partner.
              </p>
            ) : (
              threadMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-lg border p-3 text-xs ${
                    msg.senderRole === 'rescuer'
                      ? 'border-sky-200 bg-sky-50/70 dark:border-sky-900/50 dark:bg-sky-950/30'
                      : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {msg.senderName} ({msg.senderRole})
                    </span>
                    <span className="font-mono tabular-nums">{msg.timestamp.slice(11, 19)} UTC</span>
                  </div>
                  <p className="mt-1 text-slate-800 dark:text-slate-200">{msg.body}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleReply} className="mt-3 flex gap-2">
            <input
              type="text"
              disabled={!activeBeacon}
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              placeholder={
                activeBeacon
                  ? isOnline
                    ? 'Message rescue team / hospital...'
                    : 'Queue offline reply...'
                  : 'Broadcast or select an SOS first'
              }
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={!activeBeacon || sending || !msgText.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
