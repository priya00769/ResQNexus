import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  Anchor,
  Building2,
  CheckSquare,
  CloudLightning,
  Compass,
  Mountain,
  Radio,
  RefreshCw,
  Square,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import {
  computeBearingDeg,
  encodeSatelliteFrame,
  formatCoord,
  haversineKm,
  kmToNauticalMiles,
} from '../lib/geoSat.ts';
import {MorseBeaconAudio} from '../lib/morseAudio.ts';
import {loadSurvivalChecks, saveSurvivalChecks} from '../lib/offlineStorage.ts';
import {formatIceSummary} from './MeshAndProfilePanel.tsx';
import type {CurrentFix} from '../hooks/useOfflineGps.ts';
import type {
  DistressBeacon,
  DistressSeverity,
  EmergencyProfile,
  HazardType,
  SafeHaven,
  TransportChannel,
} from '../types/rescue.ts';

interface SosBeaconPanelProps {
  currentFix: CurrentFix;
  isOnline: boolean;
  stationsCount: number;
  onDiscoverStations: (lat: number, lng: number) => Promise<{discovered: number; stations: unknown[]} | null>;
  onSetManualFix: (lat: number, lng: number, speedKnots?: number, headingDeg?: number) => void;
  onBroadcastBeacon: (payload: Partial<DistressBeacon> & {lat: number; lng: number}) => Promise<{
    beacon: DistressBeacon;
    queued: boolean;
  }>;
  activeBeacon: DistressBeacon | null;
  onBeaconCreated: (beacon: DistressBeacon) => void;
  safeHavens: SafeHaven[];
  emergencyProfile: EmergencyProfile;
}

const HAZARD_OPTIONS: Array<{id: HazardType; label: string; icon: React.ReactNode}> = [
  {id: 'maritime', label: 'Boat / At Sea', icon: <Anchor className="h-4 w-4" />},
  {id: 'cyclone', label: 'Cyclone / Storm', icon: <CloudLightning className="h-4 w-4" />},
  {id: 'flood', label: 'Coastal Flood', icon: <Waves className="h-4 w-4" />},
  {id: 'earthquake', label: 'Other Hazard', icon: <Mountain className="h-4 w-4" />},
];

const SEVERITY_OPTIONS: Array<{id: DistressSeverity; label: string}> = [
  {id: 'critical', label: 'Sinking / Critical'},
  {id: 'vessel_adrift', label: 'Boat Adrift / Engine Off'},
  {id: 'medical', label: 'Crew Injury / Medical'},
  {id: 'urgent', label: 'Urgent Rescue'},
];

const SURVIVAL_PROTOCOLS: Record<HazardType, string[]> = {
  maritime: [
    'Ensure all crew wear lifejackets and secure loose deck gear.',
    'Deploy sea anchor or drogue to keep bow into cyclone swell.',
    'Activate waterproof SBD beacon & conserve battery below 20%.',
    'Stay with vessel hull unless structural sinking is imminent.',
  ],
  cyclone: [
    'Move to reinforced interior room or highest concrete slab above surge.',
    'Disconnect main electrical breakers and shut off cooking gas.',
    'Keep emergency water, whistle, and charged power bank sealed.',
    'Wait for official all-clear; eye calm is followed by reverse wind.',
  ],
  flood: [
    'Evacuate ground floor before water exceeds 30 cm; avoid flowing currents.',
    'Never touch downed power lines or submerged electrical panels.',
    'Signal rescuers from rooftop with bright cloth or SOS strobe.',
    'Ration sealed drinking water; do not consume floodwater.',
  ],
  earthquake: [
    'Drop, cover head and neck, and hold under sturdy structural frame.',
    'If trapped in rubble, tap rhythmically on pipes instead of shouting.',
    'Cover nose and mouth with cloth against concrete dust.',
    'Avoid elevators and damaged stairwells during aftershocks.',
  ],
};

export const SosBeaconPanel: React.FC<SosBeaconPanelProps> = ({
  currentFix,
  isOnline,
  stationsCount,
  onDiscoverStations,
  onSetManualFix,
  onBroadcastBeacon,
  activeBeacon,
  onBeaconCreated,
  safeHavens,
  emergencyProfile,
}) => {
  const [hazard, setHazard] = useState<HazardType>('maritime');
  const [severity, setSeverity] = useState<DistressSeverity>('critical');
  const [callsign, setCallsign] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [vesselOrLocation, setVesselOrLocation] = useState('');
  const [peopleCount, setPeopleCount] = useState(1);
  const [batteryPct, setBatteryPct] = useState(75);
  const [channel, setChannel] = useState<TransportChannel>('satellite_burst');
  const [notes, setNotes] = useState('');
  const [attachIce, setAttachIce] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [showCoordOverride, setShowCoordOverride] = useState(false);
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');
  const [feedback, setFeedback] = useState<{kind: 'ok' | 'err'; text: string} | null>(null);

  const [morseActive, setMorseActive] = useState(false);
  const [strobeLit, setStrobeLit] = useState(false);
  const morseRef = useRef<MorseBeaconAudio | null>(null);
  const [survivalChecks, setSurvivalChecks] = useState<Record<string, boolean>>(() =>
    loadSurvivalChecks()
  );

  const compiledIce = useMemo(() => formatIceSummary(emergencyProfile), [emergencyProfile]);

  const nearestHaven = useMemo(() => {
    if (safeHavens.length === 0) return null;
    let best: {haven: SafeHaven; nm: number; bearing: number} | null = null;
    for (const haven of safeHavens) {
      const nm = kmToNauticalMiles(haversineKm(currentFix.lat, currentFix.lng, haven.lat, haven.lng));
      if (!best || nm < best.nm) {
        best = {
          haven,
          nm,
          bearing: computeBearingDeg(currentFix.lat, currentFix.lng, haven.lat, haven.lng),
        };
      }
    }
    return best;
  }, [currentFix.lat, currentFix.lng, safeHavens]);

  useEffect(() => {
    morseRef.current = new MorseBeaconAudio();
    return () => {
      morseRef.current?.stop();
    };
  }, []);

  const toggleMorse = () => {
    if (!morseRef.current) return;
    if (morseActive) {
      morseRef.current.stop();
      setMorseActive(false);
      setStrobeLit(false);
    } else {
      morseRef.current.start((lit) => setStrobeLit(lit));
      setMorseActive(true);
    }
  };

  const toggleProtocolCheck = (key: string) => {
    setSurvivalChecks((prev) => {
      const next = {...prev, [key]: !prev[key]};
      saveSurvivalChecks(next);
      return next;
    });
  };

  const encodedPreview = useMemo(
    () =>
      encodeSatelliteFrame({
        lat: currentFix.lat,
        lng: currentFix.lng,
        hazard,
        severity,
        peopleCount,
        batteryPct,
      }),
    [currentFix.lat, currentFix.lng, hazard, severity, peopleCount, batteryPct]
  );

  const handleDiscoverStations = async () => {
    if (!isOnline) return;
    setDiscovering(true);
    setFeedback(null);
    try {
      const res = await onDiscoverStations(currentFix.lat, currentFix.lng);
      setFeedback({
        kind: 'ok',
        text: res
          ? `Linked ${res.stations.length} real nearby Hospitals, Police Stations, and Rescue Stations from OpenStreetMap around your GPS fix.`
          : 'Nearby station lookup completed.',
      });
    } finally {
      setDiscovering(false);
    }
  };

  const handleApplyManualCoords = () => {
    const lat = Number(manualLat);
    const lng = Number(manualLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setFeedback({kind: 'err', text: 'Enter valid WGS-84 latitude (-90..90) and longitude (-180..180).'});
      return;
    }
    onSetManualFix(lat, lng, 0, 0);
    setShowCoordOverride(false);
    setFeedback({kind: 'ok', text: `Updated distress GPS coordinates to ${lat.toFixed(4)}, ${lng.toFixed(4)}.`});
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const result = await onBroadcastBeacon({
        callsign: callsign.trim() || `SOS-${Date.now().toString().slice(-4)}`,
        reporterName: reporterName.trim() || 'Survivor',
        hazard,
        severity,
        lat: currentFix.lat,
        lng: currentFix.lng,
        accuracyMeters: currentFix.accuracyMeters,
        peopleCount,
        batteryPct,
        vesselOrLocation: vesselOrLocation.trim() || 'Live GPS Fix Reported',
        notes: notes.trim() || 'Immediate emergency assistance requested.',
        iceSummary: attachIce && compiledIce ? compiledIce : undefined,
        channel: isOnline ? channel : 'offline_sync',
        satelliteHexFrame: encodedPreview.hex,
      });
      onBeaconCreated(result.beacon);
      setFeedback({
        kind: 'ok',
        text: result.queued
          ? `Offline SOS queued for ${result.beacon.callsign}. Satellite Burst hex packet ready below.`
          : `Genuine distress signal broadcasted for ${result.beacon.callsign}. Nearby hospitals, police, rescue stations, and rescuers notified in real time.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to transmit distress signal.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Genuine Distress Broadcast Form */}
      <form
        onSubmit={handleBroadcast}
        className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Marine &amp; Boat SOS Alert
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Send your boat’s GPS position to Coast Guard, fishing harbors, hospitals, police, and nearby rescue boats—even far from shore without internet.
            </p>
          </div>
          <div className="text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <div>{formatCoord(currentFix.lat, 'lat')}</div>
            <div>{formatCoord(currentFix.lng, 'lng')}</div>
            <button
              type="button"
              onClick={() => {
                setManualLat(currentFix.lat.toFixed(5));
                setManualLng(currentFix.lng.toFixed(5));
                setShowCoordOverride((v) => !v);
              }}
              className="mt-1 text-[11px] font-sans font-semibold text-sky-600 hover:underline dark:text-sky-400 cursor-pointer"
            >
              {showCoordOverride ? 'Close GPS Edit' : 'Update Coordinates'}
            </button>
          </div>
        </div>

        {showCoordOverride && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/70 flex flex-wrap items-end gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">Latitude</label>
              <input
                type="number"
                step="any"
                value={manualLat}
                onChange={(e) => setManualLat(e.target.value)}
                className="mt-1 w-32 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-slate-600 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">Longitude</label>
              <input
                type="number"
                step="any"
                value={manualLng}
                onChange={(e) => setManualLng(e.target.value)}
                className="mt-1 w-32 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-slate-600 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <button
              type="button"
              onClick={handleApplyManualCoords}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
            >
              Lock Coordinates
            </button>
          </div>
        )}

        {/* Real Station Discovery Banner */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
          <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <Building2 className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>
              <strong className="tabular-nums">{stationsCount}</strong> real nearby hospitals, police, and rescue stations indexed for alert routing.
            </span>
          </div>
          <button
            type="button"
            disabled={!isOnline || discovering}
            onClick={() => void handleDiscoverStations()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${discovering ? 'animate-spin' : ''}`} />
            {discovering ? 'Finding Stations...' : 'Refresh Nearby Stations'}
          </button>
        </div>

        {/* Hazard Type Segmented Selector */}
        <div className="mt-5">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Emergency Category
          </label>
          <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {HAZARD_OPTIONS.map((opt) => {
              const active = hazard === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setHazard(opt.id)}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'border-red-600 bg-red-50 text-red-700 dark:border-red-500 dark:bg-red-950/50 dark:text-red-300'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Severity & Channel */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Distress Priority
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {SEVERITY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSeverity(opt.id)}
                  className={`min-h-[40px] rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    severity === opt.id
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="sos-channel" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Preferred Broadcast Path
            </label>
            <select
              id="sos-channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value as TransportChannel)}
              className="mt-2 h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="satellite_burst">Satellite Burst Relay (LEO / COSPAS)</option>
              <option value="cellular">Cellular Emergency Packet</option>
              <option value="mesh">Local VHF / Peer Mesh Relay</option>
            </select>
          </div>
        </div>

        {/* Identity & Counts */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sos-callsign" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Boat Name / Registration No.
            </label>
            <input
              id="sos-callsign"
              type="text"
              required
              value={callsign}
              onChange={(e) => setCallsign(e.target.value)}
              placeholder="e.g. IND-AP-204 or SEA-STAR"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="sos-reporter" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Captain / Fisherman Name
            </label>
            <input
              id="sos-reporter"
              type="text"
              required
              value={reporterName}
              onChange={(e) => setReporterName(e.target.value)}
              placeholder="Captain or boat owner name"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="sos-people" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Crew / People On Board
            </label>
            <input
              id="sos-people"
              type="number"
              min={1}
              max={255}
              value={peopleCount}
              onChange={(e) => setPeopleCount(Math.max(1, Number(e.target.value)))}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="sos-battery" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Device Battery ({batteryPct}%)
            </label>
            <input
              id="sos-battery"
              type="range"
              min={1}
              max={100}
              value={batteryPct}
              onChange={(e) => setBatteryPct(Number(e.target.value))}
              className="mt-3.5 w-full accent-red-600"
            />
          </div>
        </div>

        <div className="mt-4">
          <label htmlFor="sos-vessel" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Boat Color, Type &amp; Harbor / Sea Area
          </label>
          <input
            id="sos-vessel"
            type="text"
            value={vesselOrLocation}
            onChange={(e) => setVesselOrLocation(e.target.value)}
            placeholder="e.g. Blue wooden trawler, ~8 nm east of Kakinada harbor"
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div className="mt-4">
          <label htmlFor="sos-notes" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            What Happened? (Engine, Leak, Fuel, or Injury)
          </label>
          <textarea
            id="sos-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Tell rescuers if engine died, water is entering, out of fuel, or anyone is hurt..."
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <label className="mt-3 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={attachIce}
            onChange={(e) => setAttachIce(e.target.checked)}
            className="mt-0.5 rounded border-slate-300 accent-red-600"
          />
          <span>
            Attach offline Medical & Vessel ICE Profile{' '}
            <span className="font-mono text-slate-500 dark:text-slate-400">
              {compiledIce ? `(${compiledIce})` : '(Configure in Sat · GPS · App tab)'}
            </span>
          </span>
        </label>

        {feedback && (
          <div
            role="status"
            className={`mt-4 rounded-lg border px-4 py-3 text-sm ${
              feedback.kind === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2.5 rounded-lg bg-red-600 px-6 py-3 text-sm font-bold text-white hover:bg-red-700 active:scale-[0.99] disabled:opacity-60 transition-all cursor-pointer whitespace-nowrap"
          >
            <Radio className="h-4 w-4" aria-hidden="true" />
            {submitting
              ? 'Transmitting Distress...'
              : isOnline
              ? 'Broadcast SOS Distress'
              : 'Queue Offline SOS & Encode Burst'}
          </button>

          <button
            type="button"
            onClick={toggleMorse}
            className={`min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              morseActive
                ? 'border-amber-500 bg-amber-500 text-slate-950'
                : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            {morseActive ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            {morseActive ? 'Stop SOS Audio & Strobe' : 'Acoustic SOS Beacon'}
          </button>
        </div>
      </form>

      {/* Right Column: Strobe, Encoded Burst Frame, Survival Protocol */}
      <div className="lg:col-span-5 space-y-6">
        {morseActive && (
          <div
            className={`rounded-xl border p-5 transition-colors ${
              strobeLit
                ? 'border-red-500 bg-red-600 text-white'
                : 'border-slate-800 bg-slate-950 text-slate-200'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">Acoustic & Visual SOS Active (... --- ...)</span>
              <span className="font-mono text-xs">1046.5 Hz</span>
            </div>
            <p className="mt-1 text-xs opacity-90">
              High-contrast strobe and maritime Morse tone active for low-visibility search crews.
            </p>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Compact Satellite Frame Preview
            </h3>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              16 bytes · CRC {encodedPreview.crc16}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
            Packed binary frame ready for low-bandwidth LEO satellite or VHF packet relay when cellular towers fail.
          </p>
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs break-all text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-amber-300">
            {encodedPreview.hex}
          </div>

          {activeBeacon && (
            <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Active Beacon: {activeBeacon.callsign}
                </span>
                <span className="font-semibold uppercase text-red-600 dark:text-red-400">
                  {activeBeacon.status.replace('_', ' ')}
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {activeBeacon.breadcrumbs.length} GPS fixes logged · Channel: {activeBeacon.channel.replace('_', ' ')}
                </span>
              </div>
            </div>
          )}
        </div>

        {nearestHaven && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Nearest Fishing Harbor / Safe Shelter
              </h3>
              <span className="font-mono text-xs font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                {nearestHaven.nm.toFixed(1)} nm · {nearestHaven.bearing}°
              </span>
            </div>
            <p className="mt-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
              {nearestHaven.haven.name}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="capitalize">{nearestHaven.haven.kind.replace('_', ' ')}</span> · Capacity{' '}
              {nearestHaven.haven.capacity}
              {nearestHaven.haven.vhfChannel ? ` · ${nearestHaven.haven.vhfChannel}` : ''}
            </p>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Offline Survival Protocol ({hazard.charAt(0).toUpperCase() + hazard.slice(1)})
            </h3>
          </div>
          <ul className="mt-4 space-y-2.5">
            {SURVIVAL_PROTOCOLS[hazard].map((step, idx) => {
              const key = `${hazard}-${idx}`;
              const checked = !!survivalChecks[key];
              return (
                <li key={key}>
                  <button
                    type="button"
                    onClick={() => toggleProtocolCheck(key)}
                    className="flex w-full items-start gap-3 rounded-lg p-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    {checked ? (
                      <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <span
                      className={
                        checked
                          ? 'text-slate-400 line-through dark:text-slate-500'
                          : 'text-slate-700 dark:text-slate-200'
                      }
                    >
                      {step}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
};
