import React, {useMemo, useState} from 'react';
import {Check, Copy, HeartPulse, Radio, Save, Share2, UploadCloud, Users} from 'lucide-react';
import {encodeSatelliteFrame, formatCoord} from '../lib/geoSat.ts';
import type {CurrentFix} from '../hooks/useOfflineGps.ts';
import type {EmergencyProfile, HazardType, MeshPeerPacket} from '../types/rescue.ts';

export function formatIceSummary(profile: EmergencyProfile): string {
  const parts: string[] = [];
  if (profile.fullName.trim()) parts.push(profile.fullName.trim());
  if (profile.phone?.trim()) parts.push(`Ph ${profile.phone.trim()}`);
  if (profile.homeHarbor?.trim()) parts.push(`Harbor: ${profile.homeHarbor.trim()}`);
  if (profile.boatName?.trim()) parts.push(`Boat: ${profile.boatName.trim()}`);
  if (profile.bloodGroup.trim()) parts.push(`Blood ${profile.bloodGroup.trim()}`);
  if (profile.medicalConditions.trim()) parts.push(profile.medicalConditions.trim());
  if (profile.vesselMmsi.trim()) parts.push(`MMSI ${profile.vesselMmsi.trim()}`);
  if (profile.hullColor.trim()) parts.push(`Hull: ${profile.hullColor.trim()}`);
  if (profile.lifeRaftCapacity > 0) parts.push(`Raft cap ${profile.lifeRaftCapacity}`);
  if (profile.emergencyContact.trim()) parts.push(`ICE ${profile.emergencyContact.trim()}`);
  return parts.join(' · ');
}

interface MeshAndProfilePanelProps {
  peerId: string;
  activePeers: string[];
  receivedPackets: MeshPeerPacket[];
  onBroadcastMeshSos: (
    input: Omit<MeshPeerPacket, 'packetId' | 'senderPeerId' | 'hops' | 'sentAt'>
  ) => MeshPeerPacket;
  onRelayToServer: (packet: MeshPeerPacket) => Promise<void>;
  currentFix: CurrentFix;
  isOnline: boolean;
  profile: EmergencyProfile;
  onSaveProfile: (profile: EmergencyProfile) => Promise<void>;
}

export const MeshAndProfilePanel: React.FC<MeshAndProfilePanelProps> = ({
  peerId,
  activePeers,
  receivedPackets,
  onBroadcastMeshSos,
  onRelayToServer,
  currentFix,
  isOnline,
  profile,
  onSaveProfile,
}) => {
  const [draft, setDraft] = useState<EmergencyProfile>(profile);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  const [meshCallsign, setMeshCallsign] = useState('');
  const [meshHazard, setMeshHazard] = useState<HazardType>('maritime');
  const [meshPeople, setMeshPeople] = useState(1);
  const [meshBattery, setMeshBattery] = useState(75);
  const [relayingId, setRelayingId] = useState<string | null>(null);
  const [relayedIds, setRelayedIds] = useState<Record<string, boolean>>({});
  const [meshNotice, setMeshNotice] = useState<string | null>(null);
  const [copiedPayload, setCopiedPayload] = useState(false);

  const iceSummary = useMemo(() => formatIceSummary(draft), [draft]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSavedMsg(null);
    try {
      await onSaveProfile(draft);
      setProfileSavedMsg('ICE profile stored in IndexedDB for offline SOS & mesh packets.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleBroadcastMesh = () => {
    const frame = encodeSatelliteFrame({
      lat: currentFix.lat,
      lng: currentFix.lng,
      hazard: meshHazard,
      severity: 'critical',
      peopleCount: meshPeople,
      batteryPct: meshBattery,
    });
    const pkt = onBroadcastMeshSos({
      callsign: meshCallsign.trim() || peerId,
      hazard: meshHazard,
      lat: currentFix.lat,
      lng: currentFix.lng,
      peopleCount: meshPeople,
      batteryPct: meshBattery,
      hexFrame: frame.hex,
      iceSummary: iceSummary || undefined,
    });
    setMeshNotice(
      `Mesh packet ${pkt.callsign} (${frame.hex.slice(0, 12)}...) transmitted over local BroadcastChannel.`
    );
  };

  const handleManualRelay = async (pkt: MeshPeerPacket) => {
    if (!isOnline) return;
    setRelayingId(pkt.packetId);
    try {
      await onRelayToServer(pkt);
      setRelayedIds((prev) => ({...prev, [pkt.packetId]: true}));
      setMeshNotice(`Relayed mesh packet from ${pkt.senderPeerId} to rescue satellite uplink.`);
    } finally {
      setRelayingId(null);
    }
  };

  const handleCopySharePayload = async () => {
    const frame = encodeSatelliteFrame({
      lat: currentFix.lat,
      lng: currentFix.lng,
      hazard: meshHazard,
      severity: 'critical',
      peopleCount: meshPeople,
      batteryPct: meshBattery,
    });
    const text = [
      `SOS RESQNEXUS DISTRESS`,
      `Callsign: ${meshCallsign.trim() || peerId}`,
      `Hazard: ${meshHazard.toUpperCase()} (${meshPeople} people, ${meshBattery}% bat)`,
      `Position: ${currentFix.lat.toFixed(5)}, ${currentFix.lng.toFixed(5)}`,
      `SBD Hex: ${frame.hex}`,
      iceSummary ? `ICE: ${iceSummary}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedPayload(true);
      window.setTimeout(() => setCopiedPayload(false), 2500);
    } catch {
      setMeshNotice('Clipboard access unavailable in this browser context.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Peer-to-Peer Local Mesh Relay */}
      <div className="lg:col-span-7 space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <Share2 className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Local Peer Mesh Relay
                </h2>
              </div>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Shares compressed SOS packets across local browser peers when internet is down; any online node relays packets to Rescue Command.
              </p>
            </div>
            <div className="text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <div className="font-bold text-slate-900 dark:text-white">{peerId}</div>
              <div>{activePeers.length} nearby peer(s)</div>
            </div>
          </div>

          {/* Active Peers Strip */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <Users className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <span>Discovered local peers:</span>
            {activePeers.length === 0 ? (
              <span className="text-slate-500 dark:text-slate-400">
                None detected yet — open ResQnexus in another tab on this browser to test zero-server relay.
              </span>
            ) : (
              <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                {activePeers.join(' · ')}
              </span>
            )}
          </div>

          {/* Quick Mesh Broadcast Parameters */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="mesh-callsign" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Callsign
              </label>
              <input
                id="mesh-callsign"
                type="text"
                value={meshCallsign}
                onChange={(e) => setMeshCallsign(e.target.value)}
                placeholder="e.g. VESSEL-01"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="mesh-hazard" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Hazard
              </label>
              <select
                id="mesh-hazard"
                value={meshHazard}
                onChange={(e) => setMeshHazard(e.target.value as HazardType)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="maritime">Maritime</option>
                <option value="cyclone">Cyclone</option>
                <option value="flood">Flood</option>
                <option value="earthquake">Earthquake</option>
              </select>
            </div>

            <div>
              <label htmlFor="mesh-people" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Survivors
              </label>
              <input
                id="mesh-people"
                type="number"
                min={1}
                max={255}
                value={meshPeople}
                onChange={(e) => setMeshPeople(Math.max(1, Number(e.target.value)))}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="mesh-battery" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Battery %
              </label>
              <input
                id="mesh-battery"
                type="number"
                min={1}
                max={100}
                value={meshBattery}
                onChange={(e) => setMeshBattery(Math.max(1, Math.min(100, Number(e.target.value))))}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          {meshNotice && (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
            >
              {meshNotice}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleBroadcastMesh}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap"
            >
              <Radio className="h-4 w-4" aria-hidden="true" />
              Broadcast Peer Mesh SOS
            </button>

            <button
              type="button"
              onClick={() => void handleCopySharePayload()}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
            >
              {copiedPayload ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              {copiedPayload ? 'Copied Distress Payload' : 'Copy Distress Share Payload'}
            </button>
          </div>
        </div>

        {/* Mesh Packet Log */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Mesh Relay Packet Log ({receivedPackets.length})
            </h3>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {isOnline ? 'Gateway Relay Ready' : 'Offline Hop Store'}
            </span>
          </div>

          {receivedPackets.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
              No local mesh SOS packets heard yet. Broadcast a peer mesh packet above or from an adjacent browser tab.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {receivedPackets.map((pkt) => (
                <div key={pkt.packetId} className="py-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                        {pkt.callsign}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        from {pkt.senderPeerId} · {pkt.hops} hop · {pkt.hazard.toUpperCase()} · {pkt.peopleCount}P
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {pkt.sentAt.slice(11, 19)} UTC
                    </span>
                  </div>
                  <div className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    {formatCoord(pkt.lat, 'lat')} · {formatCoord(pkt.lng, 'lng')} · HEX {pkt.hexFrame}
                  </div>
                  {pkt.iceSummary && (
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      ICE: {pkt.iceSummary}
                    </div>
                  )}
                  <div className="pt-1">
                    <button
                      type="button"
                      disabled={!isOnline || relayingId === pkt.packetId || relayedIds[pkt.packetId]}
                      onClick={() => void handleManualRelay(pkt)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300 cursor-pointer"
                    >
                      <UploadCloud className="h-3.5 w-3.5" />
                      {relayedIds[pkt.packetId]
                        ? 'Relayed to Rescue Server'
                        : relayingId === pkt.packetId
                        ? 'Relaying...'
                        : 'Relay to Rescue Server'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Emergency Medical & Vessel ICE Profile */}
      <form
        onSubmit={handleSaveProfile}
        className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4"
      >
        <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <HeartPulse className="h-5 w-5 text-red-600 dark:text-red-400" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Emergency ICE & Vessel Profile
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Stored offline in IndexedDB. Rescuers receive blood group, medical alerts, MMSI, and hull markers automatically with your SOS.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label htmlFor="ice-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Full Name / Skipper
            </label>
            <input
              id="ice-name"
              type="text"
              value={draft.fullName}
              onChange={(e) => setDraft({...draft, fullName: e.target.value})}
              placeholder="Full Name or Boat Captain"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="ice-blood" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Blood Group
            </label>
            <select
              id="ice-blood"
              value={draft.bloodGroup}
              onChange={(e) => setDraft({...draft, bloodGroup: e.target.value})}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="ice-medical" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Medical Conditions / Allergies
          </label>
          <input
            id="ice-medical"
            type="text"
            value={draft.medicalConditions}
            onChange={(e) => setDraft({...draft, medicalConditions: e.target.value})}
            placeholder="Insulin-dependent, penicillin allergy, none..."
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div>
          <label htmlFor="ice-contact" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Next-of-Kin / Shore Contact
          </label>
          <input
            id="ice-contact"
            type="text"
            value={draft.emergencyContact}
            onChange={(e) => setDraft({...draft, emergencyContact: e.target.value})}
            placeholder="Shore family / Harbor Master phone"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="ice-mmsi" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Vessel MMSI
            </label>
            <input
              id="ice-mmsi"
              type="text"
              value={draft.vesselMmsi}
              onChange={(e) => setDraft({...draft, vesselMmsi: e.target.value})}
              placeholder="419002481"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="ice-hull" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Hull Color
            </label>
            <input
              id="ice-hull"
              type="text"
              value={draft.hullColor}
              onChange={(e) => setDraft({...draft, hullColor: e.target.value})}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="ice-raft" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Life Raft Cap
            </label>
            <input
              id="ice-raft"
              type="number"
              min={0}
              max={100}
              value={draft.lifeRaftCapacity}
              onChange={(e) => setDraft({...draft, lifeRaftCapacity: Math.max(0, Number(e.target.value))})}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Compiled ICE Summary Attached to SOS
          </div>
          <p className="mt-1 text-xs font-mono text-slate-800 dark:text-slate-200">
            {iceSummary || 'No ICE fields filled yet.'}
          </p>
        </div>

        {profileSavedMsg && (
          <div
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            {profileSavedMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={savingProfile}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 cursor-pointer"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          {savingProfile ? 'Saving to IndexedDB...' : 'Save Offline ICE Profile'}
        </button>
      </form>
    </div>
  );
};
