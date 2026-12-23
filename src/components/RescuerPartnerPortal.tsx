import React, {useMemo, useState} from 'react';
import {
  Building2,
  CheckCircle,
  Hospital,
  MapPin,
  Navigation,
  Plane,
  Plus,
  Power,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  Siren,
} from 'lucide-react';
import {
  computeBearingDeg,
  computeDriftProjection,
  formatCoord,
  haversineKm,
  kmToNauticalMiles,
} from '../lib/geoSat.ts';
import type {
  AlertDelivery,
  BeaconStatus,
  DeliveryAckStatus,
  DispatchMessage,
  DistressBeacon,
  RescuerUnit,
  StationCategory,
} from '../types/rescue.ts';

interface RescuerPartnerPortalProps {
  beacons: DistressBeacon[];
  rescuers: RescuerUnit[];
  stationsCount: number;
  deliveries: AlertDelivery[];
  messages: DispatchMessage[];
  activeRescuerId: string;
  currentFix: {lat: number; lng: number};
  onSelectRescuerId: (id: string) => void;
  onSelectBeacon: (id: string) => void;
  onRegisterRescuer: (input: {
    callsign: string;
    unitType: RescuerUnit['unitType'];
    agency: string;
    lat: number;
    lng: number;
    speedKnots?: number;
  }) => Promise<{rescuer: RescuerUnit}>;
  onRegisterStation: (input: {
    name: string;
    category: StationCategory;
    callsign: string;
    lat: number;
    lng: number;
    radioChannel: string;
    emergencyLine: string;
  }) => Promise<unknown>;
  onDiscoverStations: (lat: number, lng: number) => Promise<{discovered: number; stations: unknown[]} | null>;
  onAcceptMission: (beaconId: string, rescuerId: string) => Promise<unknown>;
  onToggleDuty: (rescuerId: string, onDuty: boolean) => Promise<unknown>;
  onAdvanceRescuer: (rescuerId: string, minutes?: number) => Promise<unknown>;
  onUpdateBeacon: (
    id: string,
    patch: {status?: BeaconStatus; assignedRescuerId?: string | null}
  ) => Promise<DistressBeacon>;
  onAcknowledgeDelivery: (
    deliveryId: string,
    status: Exclude<DeliveryAckStatus, 'delivered'>,
    acknowledgedBy: string
  ) => Promise<unknown>;
  onSendMessage: (input: {
    beaconId: string;
    senderRole: 'survivor' | 'rescuer' | 'dispatch';
    senderName: string;
    body: string;
    channel: DispatchMessage['channel'];
  }) => Promise<{queued: boolean}>;
  isOnline: boolean;
}

const CATEGORY_OPTIONS: Array<{id: 'all' | StationCategory; label: string}> = [
  {id: 'all', label: 'All Agencies'},
  {id: 'hospital', label: 'Hospitals'},
  {id: 'police_station', label: 'Police Stations'},
  {id: 'rescue_station', label: 'Rescue Stations'},
  {id: 'on_air_unit', label: 'On-Air Units'},
];

const CATEGORY_ICON: Record<StationCategory, React.ReactNode> = {
  hospital: <Hospital className="h-4 w-4 text-rose-600 dark:text-rose-400" />,
  police_station: <ShieldAlert className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />,
  rescue_station: <Building2 className="h-4 w-4 text-orange-600 dark:text-orange-400" />,
  on_air_unit: <Plane className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />,
};

export const RescuerPartnerPortal: React.FC<RescuerPartnerPortalProps> = ({
  beacons,
  rescuers,
  stationsCount,
  deliveries,
  messages,
  activeRescuerId,
  currentFix,
  onSelectRescuerId,
  onSelectBeacon,
  onRegisterRescuer,
  onRegisterStation,
  onDiscoverStations,
  onAcceptMission,
  onToggleDuty,
  onAdvanceRescuer,
  onUpdateBeacon,
  onAcknowledgeDelivery,
  onSendMessage,
  isOnline,
}) => {
  const [agencyFilter, setAgencyFilter] = useState<'all' | StationCategory>('all');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [partnerNotice, setPartnerNotice] = useState<{kind: 'ok' | 'err'; text: string} | null>(null);
  const [replyText, setReplyText] = useState('');

  const [showCheckIn, setShowCheckIn] = useState(rescuers.length === 0);
  const [checkInTab, setCheckInTab] = useState<'unit' | 'station'>('unit');
  const [unitCallsign, setUnitCallsign] = useState('');
  const [unitAgency, setUnitAgency] = useState('');
  const [unitType, setUnitType] = useState<RescuerUnit['unitType']>('coast_guard_vessel');
  const [unitSpeedKnots, setUnitSpeedKnots] = useState(18);

  const [stationName, setStationName] = useState('');
  const [stationCallsign, setStationCallsign] = useState('');
  const [stationCategory, setStationCategory] = useState<StationCategory>('rescue_station');
  const [stationRadio, setStationRadio] = useState('VHF Ch 16');
  const [stationPhone, setStationPhone] = useState('');

  const activeUnit = useMemo(
    () => rescuers.find((r) => r.id === activeRescuerId) ?? rescuers[0] ?? null,
    [activeRescuerId, rescuers]
  );

  const assignedMission = useMemo(() => {
    if (!activeUnit?.assignedBeaconId) return null;
    return beacons.find((b) => b.id === activeUnit.assignedBeaconId && b.status !== 'rescued') ?? null;
  }, [activeUnit, beacons]);

  const incomingRequests = useMemo(() => {
    return beacons
      .filter((b) => b.status === 'active' && !b.assignedRescuerId)
      .map((b) => {
        const refLat = activeUnit ? activeUnit.lat : currentFix.lat;
        const refLng = activeUnit ? activeUnit.lng : currentFix.lng;
        const km = haversineKm(refLat, refLng, b.lat, b.lng);
        return {
          beacon: b,
          nm: kmToNauticalMiles(km),
          bearing: computeBearingDeg(refLat, refLng, b.lat, b.lng),
        };
      })
      .sort((a, b) => a.nm - b.nm);
  }, [activeUnit, beacons, currentFix.lat, currentFix.lng]);

  const filteredDeliveries = useMemo(() => {
    return deliveries.filter((d) => (agencyFilter === 'all' ? true : d.targetCategory === agencyFilter));
  }, [agencyFilter, deliveries]);

  const missionMessages = useMemo(() => {
    if (!assignedMission) return [];
    return messages.filter((m) => m.beaconId === assignedMission.id);
  }, [assignedMission, messages]);

  const missionTelemetry = useMemo(() => {
    if (!activeUnit || !assignedMission) return null;
    const km = haversineKm(activeUnit.lat, activeUnit.lng, assignedMission.lat, assignedMission.lng);
    const nm = kmToNauticalMiles(km);
    const bearing = computeBearingDeg(activeUnit.lat, activeUnit.lng, assignedMission.lat, assignedMission.lng);
    const etaMin =
      activeUnit.speedKnots > 0 ? Math.max(1, Math.round((nm / activeUnit.speedKnots) * 60)) : null;
    const drift = computeDriftProjection(assignedMission.breadcrumbs);
    return {nm, bearing, etaMin, drift};
  }, [activeUnit, assignedMission]);

  const isOnDuty = activeUnit ? activeUnit.availability !== 'off_duty' : false;

  const handleRegisterUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline || !unitCallsign.trim() || !unitAgency.trim()) return;
    setBusyAction('register-unit');
    setPartnerNotice(null);
    try {
      const res = await onRegisterRescuer({
        callsign: unitCallsign.trim().toUpperCase(),
        agency: unitAgency.trim(),
        unitType,
        lat: currentFix.lat,
        lng: currentFix.lng,
        speedKnots: unitSpeedKnots,
      });
      onSelectRescuerId(res.rescuer.id);
      setUnitCallsign('');
      setUnitAgency('');
      setShowCheckIn(false);
      setPartnerNotice({
        kind: 'ok',
        text: `Unit ${res.rescuer.callsign} checked in at live GPS coordinates and marked ON DUTY.`,
      });
    } catch (err) {
      setPartnerNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to register rescue unit.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegisterStationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline || !stationName.trim()) return;
    setBusyAction('register-station');
    setPartnerNotice(null);
    try {
      await onRegisterStation({
        name: stationName.trim(),
        category: stationCategory,
        callsign: stationCallsign.trim().toUpperCase() || stationName.trim().slice(0, 8).toUpperCase(),
        lat: currentFix.lat,
        lng: currentFix.lng,
        radioChannel: stationRadio.trim() || 'VHF Ch 16',
        emergencyLine: stationPhone.trim() || '112',
      });
      setStationName('');
      setStationCallsign('');
      setStationPhone('');
      setPartnerNotice({
        kind: 'ok',
        text: `Registered station at ${formatCoord(currentFix.lat, 'lat')} · ${formatCoord(currentFix.lng, 'lng')}.`,
      });
    } catch (err) {
      setPartnerNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to register station.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDiscoverOsmStations = async () => {
    if (!isOnline) return;
    setBusyAction('discover-stations');
    setPartnerNotice(null);
    try {
      const res = await onDiscoverStations(currentFix.lat, currentFix.lng);
      setPartnerNotice({
        kind: 'ok',
        text: res
          ? `Synced ${res.stations.length} real nearby emergency stations (${res.discovered} newly discovered from OpenStreetMap).`
          : 'Nearby emergency station lookup finished.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleDuty = async () => {
    if (!activeUnit || !isOnline) return;
    setBusyAction('duty');
    setPartnerNotice(null);
    try {
      await onToggleDuty(activeUnit.id, !isOnDuty);
      setPartnerNotice({
        kind: 'ok',
        text: !isOnDuty
          ? `${activeUnit.callsign} is now ON DUTY and ready to accept distress requests.`
          : `${activeUnit.callsign} switched to OFF DUTY standby.`,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleAccept = async (beaconId: string) => {
    if (!activeUnit || !isOnline) return;
    setBusyAction(beaconId);
    setPartnerNotice(null);
    try {
      await onAcceptMission(beaconId, activeUnit.id);
      onSelectBeacon(beaconId);
      setPartnerNotice({
        kind: 'ok',
        text: `Mission accepted by ${activeUnit.callsign}. Survivor & stations notified live.`,
      });
    } catch (err) {
      setPartnerNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to accept SOS mission.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleAdvance = async () => {
    if (!activeUnit || !isOnline) return;
    setBusyAction('advance');
    try {
      await onAdvanceRescuer(activeUnit.id, 10);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCompleteMission = async (status: BeaconStatus) => {
    if (!assignedMission || !isOnline) return;
    setBusyAction(`status-${status}`);
    try {
      await onUpdateBeacon(assignedMission.id, {status});
      setPartnerNotice({
        kind: 'ok',
        text:
          status === 'rescued'
            ? `Confirmed ${assignedMission.callsign} survivors safe. ${activeUnit?.callsign} is available for next request.`
            : `Updated ${assignedMission.callsign} mission status to ${status.replace('_', ' ')}.`,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendPartnerMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignedMission || !activeUnit || !replyText.trim()) return;
    setBusyAction('chat');
    try {
      await onSendMessage({
        beaconId: assignedMission.id,
        senderRole: 'rescuer',
        senderName: activeUnit.callsign,
        body: replyText.trim(),
        channel: isOnline ? 'cellular' : 'offline_sync',
      });
      setReplyText('');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Rescuer Partner Identity & Shift Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <label htmlFor="partner-unit-select" className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Active Rescue Partner Unit:
            </label>
            {rescuers.length > 0 ? (
              <select
                id="partner-unit-select"
                value={activeUnit?.id || ''}
                onChange={(e) => onSelectRescuerId(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-mono font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {rescuers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.callsign} · {u.agency} ({u.unitType === 'sar_helicopter' ? 'On-Air' : u.availability.replace('_', ' ')})
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                No rescue unit checked in yet — register your live unit below
              </span>
            )}
          </div>
          {activeUnit ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
              <span>
                {formatCoord(activeUnit.lat, 'lat')} · {formatCoord(activeUnit.lng, 'lng')}
              </span>
              <span aria-hidden="true">·</span>
              <span>Speed {activeUnit.speedKnots} kt</span>
              <span aria-hidden="true">·</span>
              <span>Heading {activeUnit.headingDeg}°</span>
            </div>
          ) : (
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Device GPS: {formatCoord(currentFix.lat, 'lat')} · {formatCoord(currentFix.lng, 'lng')} · {stationsCount} real station(s) indexed
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!isOnline || busyAction === 'discover-stations'}
            onClick={() => void handleDiscoverOsmStations()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busyAction === 'discover-stations' ? 'animate-spin' : ''}`} />
            Sync Nearby Stations ({stationsCount})
          </button>

          <button
            type="button"
            onClick={() => setShowCheckIn((prev) => !prev)}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            {showCheckIn ? 'Hide Check-In' : 'Check In Unit / Station'}
          </button>

          {activeUnit && (
            <button
              type="button"
              disabled={!isOnline || busyAction === 'duty' || Boolean(assignedMission)}
              onClick={() => void handleToggleDuty()}
              className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                isOnDuty
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'border border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <Power className="h-4 w-4" aria-hidden="true" />
              {assignedMission
                ? 'On Active Mission'
                : isOnDuty
                ? 'ON DUTY · Receiving SOS'
                : 'OFF DUTY · Go Online'}
            </button>
          )}
        </div>
      </div>

      {/* Live Rescuer Unit / Station Check-In Panel */}
      {(showCheckIn || rescuers.length === 0) && (
        <div className="rounded-xl border border-sky-200 bg-white p-5 dark:border-sky-900/60 dark:bg-slate-900 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Partner Check-In (Live GPS Position)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Register an active rescue vessel, SAR helicopter, flood team, or local station. No pre-seeded demo units are used.
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setCheckInTab('unit')}
                className={`rounded-md px-3 py-1 text-xs font-semibold cursor-pointer ${
                  checkInTab === 'unit'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Mobile Rescue Unit
              </button>
              <button
                type="button"
                onClick={() => setCheckInTab('station')}
                className={`rounded-md px-3 py-1 text-xs font-semibold cursor-pointer ${
                  checkInTab === 'station'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Hospital / Police / Air Base
              </button>
            </div>
          </div>

          {checkInTab === 'unit' ? (
            <form onSubmit={handleRegisterUnit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Callsign</label>
                <input
                  type="text"
                  required
                  value={unitCallsign}
                  onChange={(e) => setUnitCallsign(e.target.value)}
                  placeholder="e.g. CG-RESCUE-04"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Agency / Team</label>
                <input
                  type="text"
                  required
                  value={unitAgency}
                  onChange={(e) => setUnitAgency(e.target.value)}
                  placeholder="e.g. Coast Guard / NDRF"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Unit Class</label>
                <select
                  value={unitType}
                  onChange={(e) => {
                    const nextType = e.target.value as RescuerUnit['unitType'];
                    setUnitType(nextType);
                    setUnitSpeedKnots(nextType === 'sar_helicopter' ? 110 : nextType === 'coast_guard_vessel' ? 24 : 18);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="coast_guard_vessel">Coast Guard / Rescue Boat</option>
                  <option value="sar_helicopter">On-Air SAR Helicopter</option>
                  <option value="amphibious_team">Flood / Amphibious Team</option>
                  <option value="medical_urban_sar">Medical / Urban SAR</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Speed (kt) · Live GPS
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={unitSpeedKnots}
                    onChange={(e) => setUnitSpeedKnots(Math.max(1, Number(e.target.value)))}
                    className="w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    {currentFix.lat.toFixed(2)}, {currentFix.lng.toFixed(2)}
                  </span>
                </div>
              </div>
              <button
                type="submit"
                disabled={!isOnline || busyAction === 'register-unit'}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
              >
                <MapPin className="h-3.5 w-3.5" />
                {busyAction === 'register-unit' ? 'Checking In...' : 'Go Online Here'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterStationSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Facility Name</label>
                <input
                  type="text"
                  required
                  value={stationName}
                  onChange={(e) => setStationName(e.target.value)}
                  placeholder="e.g. District Trauma Hospital"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Category</label>
                <select
                  value={stationCategory}
                  onChange={(e) => setStationCategory(e.target.value as StationCategory)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="hospital">Hospital / Trauma</option>
                  <option value="police_station">Police Station</option>
                  <option value="rescue_station">Fire / Rescue Station</option>
                  <option value="on_air_unit">On-Air Dispatch Base</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Callsign / Radio</label>
                <input
                  type="text"
                  value={stationCallsign}
                  onChange={(e) => setStationCallsign(e.target.value)}
                  placeholder="e.g. HOSP-ALPHA"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Hotline / VHF</label>
                <input
                  type="text"
                  value={stationPhone}
                  onChange={(e) => setStationPhone(e.target.value)}
                  placeholder="112 / VHF Ch 16"
                  onBlur={() => {
                    if (!stationRadio) setStationRadio('VHF Ch 16');
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={!isOnline || busyAction === 'register-station'}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
              >
                <Building2 className="h-3.5 w-3.5" />
                {busyAction === 'register-station' ? 'Registering...' : 'Register Station'}
              </button>
            </form>
          )}
        </div>
      )}

      {partnerNotice && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm ${
            partnerNotice.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
          }`}
        >
          {partnerNotice.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Active Assigned Mission OR Incoming SOS Requests Queue */}
        <div className="lg:col-span-6 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Navigation className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Active Assigned Rescue Mission
                </h2>
              </div>
              {assignedMission && (
                <span className="font-mono text-xs font-bold uppercase text-sky-700 dark:text-sky-400">
                  {assignedMission.status.replace('_', ' ')}
                </span>
              )}
            </div>

            {!activeUnit ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Check in your rescue vessel, helicopter, or field team above to accept incoming SOS distress calls.
              </p>
            ) : !assignedMission ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No active mission assigned to {activeUnit.callsign}. Accept an incoming SOS distress request below to start navigation.
              </p>
            ) : (
              <>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-lg font-bold text-slate-900 dark:text-white">
                      {assignedMission.callsign} · {assignedMission.reporterName}
                    </span>
                    <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      {assignedMission.peopleCount} people · {assignedMission.batteryPct}% bat
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {assignedMission.vesselOrLocation} — {assignedMission.notes}
                  </p>
                  {assignedMission.iceSummary && (
                    <p className="mt-1.5 text-xs font-mono text-amber-800 dark:text-amber-300">
                      ICE: {assignedMission.iceSummary}
                    </p>
                  )}
                  {missionTelemetry && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-xs text-sky-700 dark:text-sky-400 tabular-nums">
                      <span>Intercept: {missionTelemetry.nm.toFixed(1)} nm</span>
                      <span aria-hidden="true">·</span>
                      <span>Bearing {missionTelemetry.bearing}°</span>
                      {missionTelemetry.etaMin !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>ETA ~{missionTelemetry.etaMin} min</span>
                        </>
                      )}
                      {missionTelemetry.drift && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 dark:text-amber-400">
                            Target Drift {missionTelemetry.drift.speedKnots}kt ({missionTelemetry.drift.bearingDeg}°)
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!isOnline || busyAction === 'advance'}
                    onClick={() => void handleAdvance()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    {busyAction === 'advance' ? 'Advancing...' : 'Advance Intercept (+10 min)'}
                  </button>

                  <button
                    type="button"
                    disabled={!isOnline || busyAction === 'status-en_route'}
                    onClick={() => void handleCompleteMission('en_route')}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap"
                  >
                    Mark En Route
                  </button>

                  <button
                    type="button"
                    disabled={!isOnline || busyAction === 'status-rescued'}
                    onClick={() => void handleCompleteMission('rescued')}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle className="h-3.5 w-3.5" />
                    Confirm Survivors Safe
                  </button>
                </div>

                {/* Live Radio with Survivor */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Survivor Radio Link
                  </div>
                  <div className="space-y-2 max-h-[150px] overflow-y-auto pr-1">
                    {missionMessages.map((msg) => (
                      <div key={msg.id} className="rounded-lg bg-slate-50 p-2.5 text-xs dark:bg-slate-800/60">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {msg.senderName}:{' '}
                        </span>
                        <span className="text-slate-700 dark:text-slate-300">{msg.body}</span>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleSendPartnerMsg} className="flex gap-2">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Send ETA / rescue instructions to survivor..."
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      disabled={!replyText.trim() || busyAction === 'chat'}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send
                    </button>
                  </form>
                </div>
              </>
            )}
          </div>

          {/* Incoming SOS Request Feed (Unassigned Orders) */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Siren className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Incoming Unassigned SOS Requests ({incomingRequests.length})
                </h2>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">Sorted by distance</span>
            </div>

            {incomingRequests.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No unassigned live SOS requests right now. Real distress signals broadcast from Survivor App appear here immediately.
              </p>
            ) : (
              <div className="space-y-3">
                {incomingRequests.map(({beacon, nm, bearing}) => (
                  <div
                    key={beacon.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                          {beacon.callsign}
                        </span>
                        <span className="text-xs font-bold uppercase text-red-600 dark:text-red-400">
                          {beacon.severity} · {beacon.hazard}
                        </span>
                      </div>
                      <span className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-400 tabular-nums">
                        {nm.toFixed(1)} nm · {bearing}°
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      {beacon.reporterName} · {beacon.peopleCount} people · {beacon.batteryPct}% bat ·{' '}
                      {beacon.vesselOrLocation}
                    </div>
                    {beacon.iceSummary && (
                      <div className="text-xs font-mono text-amber-800 dark:text-amber-300">
                        ICE: {beacon.iceSummary}
                      </div>
                    )}

                    <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatCoord(beacon.lat, 'lat')} · {formatCoord(beacon.lng, 'lng')}
                      </span>
                      <button
                        type="button"
                        disabled={!isOnline || !activeUnit || !isOnDuty || busyAction === beacon.id}
                        onClick={() => void handleAccept(beacon.id)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        <Radio className="h-3.5 w-3.5" />
                        {busyAction === beacon.id
                          ? 'Accepting...'
                          : !activeUnit
                          ? 'Check In Unit First'
                          : !isOnDuty
                          ? 'Go On Duty to Accept'
                          : 'Accept Rescue Mission'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Multi-Agency Help Alert Inbox */}
        <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div className="border-b border-slate-200 pb-4 dark:border-slate-800 space-y-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Multi-Agency Alert Inbox (Hospitals · Police · Rescue · On-Air)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live SOS help messages routed automatically to real nearby stations synced from OpenStreetMap and checked-in units.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAgencyFilter(opt.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    agencyFilter === opt.id
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {filteredDeliveries.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No alert deliveries yet. When a survivor broadcasts an SOS signal, matching nearby hospitals, police stations, rescue stations, and on-air units receive live dispatches here.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[640px] overflow-y-auto pr-1">
              {filteredDeliveries.map((dlv) => {
                const statusColor =
                  dlv.status === 'en_route'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : dlv.status === 'acknowledged'
                    ? 'text-sky-700 dark:text-sky-400'
                    : 'text-amber-700 dark:text-amber-400';

                return (
                  <div key={dlv.id} className="py-3.5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                        {CATEGORY_ICON[dlv.targetCategory]}
                        <span>{dlv.targetName}</span>
                      </div>
                      <span className={`text-xs font-semibold uppercase ${statusColor}`}>
                        {dlv.status.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        SOS {dlv.beaconCallsign}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{dlv.distanceKm} km</span>
                      <span aria-hidden="true">·</span>
                      <span>{dlv.bearingDeg}°</span>
                      <span aria-hidden="true">·</span>
                      <span>{dlv.deliveredAt.slice(11, 19)} UTC</span>
                    </div>

                    <p className="text-xs text-slate-700 dark:text-slate-300">{dlv.messageSummary}</p>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {dlv.status === 'delivered' && isOnline && (
                        <button
                          type="button"
                          onClick={() =>
                            void onAcknowledgeDelivery(
                              dlv.id,
                              'acknowledged',
                              activeUnit?.callsign || 'Station Duty Desk'
                            )
                          }
                          className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300 cursor-pointer"
                        >
                          Acknowledge Receipt
                        </button>
                      )}
                      {dlv.status !== 'en_route' && isOnline && (
                        <button
                          type="button"
                          onClick={() =>
                            void onAcknowledgeDelivery(
                              dlv.id,
                              'en_route',
                              activeUnit?.callsign || 'Station Dispatch'
                            )
                          }
                          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 cursor-pointer"
                        >
                          Confirm Unit En Route
                        </button>
                      )}
                      {dlv.acknowledgedBy && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Handled by {dlv.acknowledgedBy}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
