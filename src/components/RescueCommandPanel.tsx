import React, {useMemo, useState} from 'react';
import {CheckCircle, MessageSquare, Navigation, Send, ShieldCheck} from 'lucide-react';
import {
  computeBearingDeg,
  computeDriftProjection,
  formatCoord,
  haversineKm,
  kmToNauticalMiles,
} from '../lib/geoSat.ts';
import type {
  BeaconStatus,
  DispatchMessage,
  DistressBeacon,
  HazardType,
  RescuerUnit,
} from '../types/rescue.ts';

interface RescueCommandPanelProps {
  beacons: DistressBeacon[];
  rescuers: RescuerUnit[];
  messages: DispatchMessage[];
  selectedBeaconId: string | null;
  onSelectBeacon: (id: string) => void;
  onUpdateBeacon: (
    id: string,
    patch: {status?: BeaconStatus; assignedRescuerId?: string | null}
  ) => Promise<DistressBeacon>;
  onAdvanceRescuer: (rescuerId: string, minutes?: number) => Promise<unknown>;
  onSendMessage: (input: {
    beaconId: string;
    senderRole: 'survivor' | 'rescuer' | 'dispatch';
    senderName: string;
    body: string;
    channel: DispatchMessage['channel'];
  }) => Promise<{queued: boolean}>;
  isOnline: boolean;
}

export const RescueCommandPanel: React.FC<RescueCommandPanelProps> = ({
  beacons,
  rescuers,
  messages,
  selectedBeaconId,
  onSelectBeacon,
  onUpdateBeacon,
  onAdvanceRescuer,
  onSendMessage,
  isOnline,
}) => {
  const [hazardFilter, setHazardFilter] = useState<'all' | HazardType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'rescued'>('all');
  const [senderRole, setSenderRole] = useState<'rescuer' | 'survivor'>('rescuer');
  const [messageInput, setMessageInput] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [advancingUnitId, setAdvancingUnitId] = useState<string | null>(null);

  const filteredBeacons = useMemo(() => {
    return beacons.filter((b) => {
      if (hazardFilter !== 'all' && b.hazard !== hazardFilter) return false;
      if (statusFilter === 'open' && b.status === 'rescued') return false;
      if (statusFilter === 'rescued' && b.status !== 'rescued') return false;
      return true;
    });
  }, [beacons, hazardFilter, statusFilter]);

  const selectedBeacon = useMemo(
    () => beacons.find((b) => b.id === selectedBeaconId) ?? filteredBeacons[0] ?? null,
    [beacons, filteredBeacons, selectedBeaconId]
  );

  const threadMessages = useMemo(() => {
    if (!selectedBeacon) return [];
    return messages.filter((m) => m.beaconId === selectedBeacon.id);
  }, [messages, selectedBeacon]);

  const selectedAssignedUnit = useMemo(() => {
    if (!selectedBeacon?.assignedRescuerId) return null;
    return rescuers.find((r) => r.id === selectedBeacon.assignedRescuerId) ?? null;
  }, [rescuers, selectedBeacon]);

  const selectedDrift = useMemo(() => {
    if (!selectedBeacon) return null;
    return computeDriftProjection(selectedBeacon.breadcrumbs);
  }, [selectedBeacon]);

  const selectedIntercept = useMemo(() => {
    if (!selectedBeacon || !selectedAssignedUnit) return null;
    const km = haversineKm(
      selectedAssignedUnit.lat,
      selectedAssignedUnit.lng,
      selectedBeacon.lat,
      selectedBeacon.lng
    );
    const nm = kmToNauticalMiles(km);
    const bearing = computeBearingDeg(
      selectedAssignedUnit.lat,
      selectedAssignedUnit.lng,
      selectedBeacon.lat,
      selectedBeacon.lng
    );
    const etaMinutes =
      selectedAssignedUnit.speedKnots > 0
        ? Math.max(1, Math.round((nm / selectedAssignedUnit.speedKnots) * 60))
        : null;
    return {nm, bearing, etaMinutes};
  }, [selectedAssignedUnit, selectedBeacon]);

  const handleAdvanceUnit = async (rescuerId: string) => {
    if (!isOnline) return;
    setAdvancingUnitId(rescuerId);
    try {
      await onAdvanceRescuer(rescuerId, 10);
    } finally {
      setAdvancingUnitId(null);
    }
  };

  const handleDispatchChange = async (beaconId: string, rescuerId: string) => {
    if (!isOnline) return;
    await onUpdateBeacon(beaconId, {
      assignedRescuerId: rescuerId || null,
      status: rescuerId ? 'dispatched' : 'active',
    });
  };

  const handleStatusChange = async (beaconId: string, status: BeaconStatus) => {
    if (!isOnline) return;
    await onUpdateBeacon(beaconId, {status});
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBeacon || !messageInput.trim()) return;
    setSendingMsg(true);
    try {
      const assignedUnit = rescuers.find((r) => r.id === selectedBeacon.assignedRescuerId);
      await onSendMessage({
        beaconId: selectedBeacon.id,
        senderRole,
        senderName:
          senderRole === 'rescuer'
            ? assignedUnit?.callsign || 'Rescue Command'
            : selectedBeacon.reporterName,
        body: messageInput.trim(),
        channel: isOnline ? selectedBeacon.channel : 'offline_sync',
      });
      setMessageInput('');
    } finally {
      setSendingMsg(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Distress Triage Queue */}
      <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Active Distress Triage & Dispatch
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select a beacon to inspect drift breadcrumbs, assign coast guard or SAR units, and open two-way comms.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(['all', 'maritime', 'cyclone', 'flood', 'earthquake'] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHazardFilter(h)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    hazardFilter === h
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {h}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter by rescue status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'open' | 'rescued')}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">All Status</option>
              <option value="open">Open Distress</option>
              <option value="rescued">Rescued</option>
            </select>
          </div>
        </div>

        {filteredBeacons.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No distress beacons match the active filters.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredBeacons.map((b) => {
              const isSelected = selectedBeacon?.id === b.id;
              const assigned = rescuers.find((r) => r.id === b.assignedRescuerId);
              const distNm = assigned
                ? kmToNauticalMiles(haversineKm(assigned.lat, assigned.lng, b.lat, b.lng)).toFixed(1)
                : null;
              const bearing = assigned
                ? computeBearingDeg(assigned.lat, assigned.lng, b.lat, b.lng)
                : null;

              const statusColor =
                b.status === 'rescued'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : b.severity === 'critical'
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-amber-700 dark:text-amber-400';

              return (
                <div
                  key={b.id}
                  onClick={() => onSelectBeacon(b.id)}
                  className={`p-4 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-50 dark:bg-slate-800/70'
                      : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                        {b.callsign}
                      </span>
                      <span className={`text-xs font-semibold uppercase ${statusColor}`}>
                        {b.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatCoord(b.lat, 'lat')} · {formatCoord(b.lng, 'lng')}
                    </div>
                  </div>

                  {/* Clean unboxed metadata per zero-pill discipline */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <span className="capitalize">{b.hazard}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{b.peopleCount} people</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{b.batteryPct}% bat</span>
                    <span aria-hidden="true">·</span>
                    <span>{b.channel.replace('_', ' ')}</span>
                    {distNm && bearing !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-sky-700 dark:text-sky-400 tabular-nums">
                          {assigned?.callsign} {distNm} nm ({bearing}°)
                        </span>
                      </>
                    )}
                  </div>

                  <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-300">
                    {b.vesselOrLocation} — {b.notes}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Beacon Dispatch Actions & Two-Way Comms */}
      <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
        {!selectedBeacon ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Select a distress beacon from the queue to assign a rescue team or send emergency radio messages.
          </p>
        ) : (
          <>
            <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {selectedBeacon.callsign} · {selectedBeacon.reporterName}
                </h3>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  ±{selectedBeacon.accuracyMeters}m fix
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {selectedBeacon.vesselOrLocation}
              </p>

              {selectedBeacon.iceSummary && (
                <p className="mt-1.5 text-xs font-mono text-amber-800 dark:text-amber-300">
                  ICE: {selectedBeacon.iceSummary}
                </p>
              )}

              {(selectedDrift || selectedIntercept) && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                  {selectedDrift && (
                    <span>
                      Drift {selectedDrift.speedKnots} kt ({selectedDrift.bearingDeg}°)
                    </span>
                  )}
                  {selectedDrift && selectedIntercept && <span aria-hidden="true">·</span>}
                  {selectedIntercept && selectedAssignedUnit && (
                    <span className="text-sky-700 dark:text-sky-400">
                      {selectedAssignedUnit.callsign} {selectedIntercept.nm.toFixed(1)} nm ({selectedIntercept.bearing}°)
                      {selectedIntercept.etaMinutes !== null ? ` · ETA ~${selectedIntercept.etaMinutes}m` : ''}
                    </span>
                  )}
                </div>
              )}

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="assign-unit" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Assign Rescue Unit
                  </label>
                  <select
                    id="assign-unit"
                    disabled={!isOnline}
                    value={selectedBeacon.assignedRescuerId || ''}
                    onChange={(e) => void handleDispatchChange(selectedBeacon.id, e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="">Unassigned</option>
                    {rescuers.map((unit) => (
                      <option key={unit.id} value={unit.id}>
                        {unit.callsign} ({unit.agency})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="beacon-status" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Mission Status
                  </label>
                  <select
                    id="beacon-status"
                    disabled={!isOnline}
                    value={selectedBeacon.status}
                    onChange={(e) => void handleStatusChange(selectedBeacon.id, e.target.value as BeaconStatus)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="active">Active SOS</option>
                    <option value="dispatched">Unit Dispatched</option>
                    <option value="en_route">Rescuer En Route</option>
                    <option value="rescued">Rescued / Safe</option>
                  </select>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {selectedAssignedUnit && selectedBeacon.status !== 'rescued' && isOnline && (
                  <button
                    type="button"
                    disabled={advancingUnitId === selectedAssignedUnit.id}
                    onClick={() => void handleAdvanceUnit(selectedAssignedUnit.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300 cursor-pointer whitespace-nowrap"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    {advancingUnitId === selectedAssignedUnit.id
                      ? 'Advancing...'
                      : `Advance ${selectedAssignedUnit.callsign} (+10 min)`}
                  </button>
                )}

                {selectedBeacon.status !== 'rescued' && isOnline && (
                  <button
                    type="button"
                    onClick={() => void handleStatusChange(selectedBeacon.id, 'rescued')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle className="h-3.5 w-3.5" />
                    Confirm Survivors Safe / Mark Rescued
                  </button>
                )}
              </div>
            </div>

            {/* Live Two-Way Comms */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Emergency Radio & Relay Log
                  </h4>
                </div>
                <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5 dark:bg-slate-800">
                  {(['rescuer', 'survivor'] as const).map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setSenderRole(role)}
                      className={`px-2 py-1 text-[11px] font-medium rounded capitalize cursor-pointer ${
                        senderRole === role
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-slate-100'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      As {role}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
                {threadMessages.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No radio messages logged for this beacon yet.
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

              <form onSubmit={handleSendChat} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  placeholder={isOnline ? 'Send radio/text dispatch...' : 'Queue offline dispatch message...'}
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={sendingMsg || !messageInput.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 cursor-pointer whitespace-nowrap"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              </form>
            </div>
          </>
        )}

        {/* Active Fleet Summary */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            Standby & Dispatched Rescue Units ({rescuers.length})
          </div>
          <div className="mt-2.5 space-y-2">
            {rescuers.map((u) => (
              <div key={u.id} className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{u.callsign}</span>
                  <span className="ml-2">
                    {u.agency} · <span className="capitalize">{u.availability.replace('_', ' ')}</span>
                  </span>
                </div>
                {u.assignedBeaconId && isOnline && (
                  <button
                    type="button"
                    disabled={advancingUnitId === u.id}
                    onClick={() => void handleAdvanceUnit(u.id)}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {advancingUnitId === u.id ? 'Moving...' : '+10m Step'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
