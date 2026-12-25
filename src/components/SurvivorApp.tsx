import React, {useMemo, useState} from 'react';
import {
  Anchor,
  BatteryCharging,
  CheckCircle2,
  CloudRainWind,
  Compass,
  FileWarning,
  HelpCircle,
  LogOut,
  Map as MapIcon,
  Moon,
  Radio,
  Satellite,
  Send,
  Share2,
  Smartphone,
  Sun,
  User,
  WifiOff,
} from 'lucide-react';
import {formatCoord} from '../lib/geoSat.ts';
import {useLanguage} from '../lib/i18n.ts';
import type {CurrentFix} from '../hooks/useOfflineGps.ts';
import {LanguageSwitcher} from './LanguageSwitcher.tsx';
import {formatIceSummary, MeshAndProfilePanel} from './MeshAndProfilePanel.tsx';
import {NearbyStationsAnalyzer} from './NearbyStationsAnalyzer.tsx';
import {OfflineGpsPanel} from './OfflineGpsPanel.tsx';
import {OfflineRadarMap} from './OfflineRadarMap.tsx';
import {PlayStoreReadinessPanel} from './PlayStoreReadinessPanel.tsx';
import {PWAInstallButton} from './PWAInstallButton.tsx';
import {RescueGoogleMap} from './RescueGoogleMap.tsx';
import {ResQnexusLogo} from './ResQnexusLogo.tsx';
import {SatelliteTerminal} from './SatelliteTerminal.tsx';
import {SeaSafetyKit} from './SeaSafetyKit.tsx';
import {SosBeaconPanel} from './SosBeaconPanel.tsx';
import {SurvivorDeliveryTracker} from './SurvivorDeliveryTracker.tsx';
import {SurvivorProfileView} from './SurvivorProfileView.tsx';
import {HelpGuideView} from './HelpGuideView.tsx';
import {AlertOctagon, Cable, Cloud, HardDrive} from 'lucide-react';
import {MeshRelayPanel} from './MeshRelayPanel.tsx';
import {OfficialAlertsPanel} from './OfficialAlertsPanel.tsx';
import {OfflineMapDownloader} from './OfflineMapDownloader.tsx';
import {ResponderAuthPanel} from './ResponderAuthPanel.tsx';
import {SatelliteHardwarePanel} from './SatelliteHardwarePanel.tsx';
import type {useFirebaseAuth} from '../hooks/useFirebaseAuth.ts';
import {WindyWeatherRadar} from './WindyWeatherRadar.tsx';
import type {
  ComplaintCategory,
  ComplaintRecord,
  DispatchMessage,
  DistressBeacon,
  EmergencyProfile,
  GpsBreadcrumb,
  MeshPeerPacket,
  OfflineQueuedAction,
  RescueStatePayload,
  SatellitePacket,
  StationCategory,
} from '../types/rescue.ts';

type SurvivorTab = 'sos' | 'radar' | 'weather' | 'satgps' | 'help' | 'profile';
type SatSubTab = 'seakit' | 'alerts' | 'maps' | 'satellite' | 'hardware' | 'mesh' | 'gps' | 'account' | 'playstore';

interface SurvivorAppProps {
  state: RescueStatePayload;
  wsStatus: string;
  isOnline: boolean;
  simulatedBlackout: boolean;
  onToggleBlackout: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onExitToSplash: () => void;
  mapsApiKey?: string;
  mapsQuotaExceeded: boolean;
  currentFix: CurrentFix;
  breadcrumbs: GpsBreadcrumb[];
  gpsWatching: boolean;
  gpsError: string | null;
  onStartTracking: () => void;
  onStopTracking: () => void;
  onSetManualFix: (lat: number, lng: number, speedKnots?: number, headingDeg?: number) => GpsBreadcrumb;
  onClearTrack: () => void;
  selectedBeaconId: string | null;
  onSelectBeacon: (id: string) => void;
  onBroadcastBeacon: (payload: Partial<DistressBeacon> & {lat: number; lng: number}) => Promise<{
    beacon: DistressBeacon;
    queued: boolean;
  }>;
  onSubmitComplaint: (input: {
    title: string;
    category: ComplaintCategory;
    severity: ComplaintRecord['severity'];
    reporterName: string;
    contactInfo?: string;
    locationText: string;
    lat: number;
    lng: number;
    peopleCount?: number;
    iceSummary?: string;
    description: string;
  }) => Promise<{complaint: ComplaintRecord; queued: boolean}>;
  onSendMessage: (input: {
    beaconId: string;
    senderRole: 'survivor' | 'rescuer' | 'dispatch';
    senderName: string;
    body: string;
    channel: DispatchMessage['channel'];
  }) => Promise<{queued: boolean}>;
  onAppendBreadcrumbToBeacon: (beaconId: string, crumb: GpsBreadcrumb) => Promise<void>;
  onTransmitSatelliteBurst: (params: {
    hexFrame: string;
    callsign?: string;
    reporterName?: string;
    vesselOrLocation?: string;
    notes?: string;
    constellation?: 'LEO-Burst-A' | 'LEO-Burst-B' | 'COSPAS-406';
    elevationDeg?: number;
    snrDb?: number;
  }) => Promise<{queued: boolean; packet?: SatellitePacket; beacon?: DistressBeacon}>;
  onDiscoverStations: (
    lat: number,
    lng: number,
    radiusKm?: number
  ) => Promise<{discovered: number; radiusKm?: number; stations: unknown[]} | null>;
  onRegisterStation: (input: {
    name: string;
    category: StationCategory;
    callsign: string;
    lat: number;
    lng: number;
    radioChannel: string;
    emergencyLine: string;
    address?: string;
  }) => Promise<unknown>;
  offlineQueue: OfflineQueuedAction[];
  isSyncing: boolean;
  onSyncNow: () => Promise<void>;
  emergencyProfile: EmergencyProfile;
  onSaveProfile: (profile: EmergencyProfile) => Promise<void>;
  meshPeerId: string;
  meshActivePeers: string[];
  meshReceivedPackets: MeshPeerPacket[];
  onBroadcastMeshSos: (input: {
    callsign: string;
    hazard: DistressBeacon['hazard'];
    lat: number;
    lng: number;
    peopleCount: number;
    batteryPct: number;
    hexFrame: string;
    iceSummary?: string;
  }) => MeshPeerPacket;
  onRelayMeshToServer: (pkt: MeshPeerPacket) => Promise<void>;
  batterySaver: boolean;
  onToggleBatterySaver: () => void;
  firebaseAuth: ReturnType<typeof useFirebaseAuth>;
}

const COMPLAINT_CATEGORIES: Array<{id: ComplaintCategory; label: string}> = [
  {id: 'maritime_hazard', label: 'Engine Failure / Boat Adrift'},
  {id: 'cyclone_damage', label: 'Rough Waves / Cyclone Danger'},
  {id: 'medical_shortage', label: 'Crew Injury / Medical Aid'},
  {id: 'water_supply', label: 'No Drinking Water / Fuel Low'},
  {id: 'flooded_road', label: 'Flooded Harbor / Road Cut'},
  {id: 'power_outage', label: 'Fog / Lost Way / Lights Out'},
  {id: 'structural_crack', label: 'Hull Leak / Damage'},
];

export const SurvivorApp: React.FC<SurvivorAppProps> = (props) => {
  const {
    state,
    wsStatus,
    isOnline,
    simulatedBlackout,
    onToggleBlackout,
    darkMode,
    onToggleDarkMode,
    onExitToSplash,
    mapsApiKey,
    mapsQuotaExceeded,
    currentFix,
    breadcrumbs,
    gpsWatching,
    gpsError,
    onStartTracking,
    onStopTracking,
    onSetManualFix,
    onClearTrack,
    selectedBeaconId,
    onSelectBeacon,
    onBroadcastBeacon,
    onSubmitComplaint,
    onSendMessage,
    onAppendBreadcrumbToBeacon,
    onTransmitSatelliteBurst,
    onDiscoverStations,
    onRegisterStation,
    offlineQueue,
    isSyncing,
    onSyncNow,
    emergencyProfile,
    onSaveProfile,
    meshPeerId,
    meshActivePeers,
    meshReceivedPackets,
    onBroadcastMeshSos,
    onRelayMeshToServer,
    batterySaver,
    onToggleBatterySaver,
    firebaseAuth,
  } = props;

  const {t} = useLanguage();
  const [tab, setTab] = useState<SurvivorTab>('sos');
  const [sosMode, setSosMode] = useState<'sos' | 'complaint'>('sos');
  const [satSubTab, setSatSubTab] = useState<SatSubTab>('seakit');
  const [preferOfflineRadar, setPreferOfflineRadar] = useState(false);

  // Complaint Form State (Works Online & Offline)
  const [cmpTitle, setCmpTitle] = useState('');
  const [cmpCategory, setCmpCategory] = useState<ComplaintCategory>('maritime_hazard');
  const [cmpSeverity, setCmpSeverity] = useState<ComplaintRecord['severity']>('high');
  const [cmpReporter, setCmpReporter] = useState(emergencyProfile.fullName || '');
  const [cmpContact, setCmpContact] = useState(emergencyProfile.emergencyContact || '');
  const [cmpLocation, setCmpLocation] = useState('');
  const [cmpPeople, setCmpPeople] = useState(1);
  const [cmpDesc, setCmpDesc] = useState('');
  const [cmpAttachIce, setCmpAttachIce] = useState(true);
  const [cmpSubmitting, setCmpSubmitting] = useState(false);
  const [cmpFeedback, setCmpFeedback] = useState<{kind: 'ok' | 'err'; text: string} | null>(null);

  const compiledIce = useMemo(() => formatIceSummary(emergencyProfile), [emergencyProfile]);

  const activeBeacon = useMemo(
    () => state.beacons.find((b) => b.id === selectedBeaconId) ?? state.beacons[0] ?? null,
    [selectedBeaconId, state.beacons]
  );

  const useLiveGoogleMap = Boolean(mapsApiKey) && isOnline && !preferOfflineRadar && !mapsQuotaExceeded;

  const handleComplaintSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmpTitle.trim() || !cmpDesc.trim()) return;
    setCmpSubmitting(true);
    setCmpFeedback(null);
    try {
      const res = await onSubmitComplaint({
        title: cmpTitle.trim(),
        category: cmpCategory,
        severity: cmpSeverity,
        reporterName: cmpReporter.trim() || 'Survivor',
        contactInfo: cmpContact.trim() || undefined,
        locationText: cmpLocation.trim() || `${currentFix.lat.toFixed(4)}, ${currentFix.lng.toFixed(4)}`,
        lat: currentFix.lat,
        lng: currentFix.lng,
        peopleCount: cmpPeople,
        iceSummary: cmpAttachIce && compiledIce ? compiledIce : undefined,
        description: cmpDesc.trim(),
      });
      setCmpTitle('');
      setCmpDesc('');
      setCmpFeedback({
        kind: 'ok',
        text: res.queued
          ? `Offline complaint queued with 16-byte satellite frame (${res.complaint.satelliteHexFrame?.slice(0, 12)}...). Rescuers receive it as soon as uplink completes.`
          : `Genuine complaint #${res.complaint.id.slice(-6)} sent live to Rescuer App with your GPS location and details.`,
      });
    } catch (err) {
      setCmpFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to send complaint.',
      });
    } finally {
      setCmpSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 pb-20 md:pb-10">
      {/* Top Bar: Strict 3-Zone Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 h-16">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setTab('sos');
            }}
            className="inline-flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            <ResQnexusLogo size="xs" />
            <span>ResQnexus Survivor</span>
          </a>

          <nav className="hidden md:flex items-center gap-5 text-sm font-medium">
            {(
              [
                ['sos', t.getHelp],
                ['radar', t.map],
                ['weather', t.weather],
                ['satgps', t.tools],
                ['help', t.videos],
                ['profile', t.profile],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === id
                    ? 'border-red-600 text-slate-950 dark:border-red-500 dark:text-white font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                setTab('sos');
                setSosMode('sos');
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              {t.sendSos}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-7xl px-4 sm:px-6 pt-5 space-y-6">
        {/* Clean Single-Line App Utility Strip */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatCoord(currentFix.lat, 'lat')} · {formatCoord(currentFix.lng, 'lng')}
            </span>
            <span aria-hidden="true">·</span>
            <span>{isOnline ? (wsStatus === 'live' ? 'Satellite + Live Link' : 'Connecting...') : 'Offline Satellite Queue'}</span>
            {offlineQueue.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                  {offlineQueue.length} queued
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <LanguageSwitcher />
            <button
              type="button"
              onClick={onToggleBatterySaver}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                batterySaver
                  ? 'border-amber-500 bg-amber-500 text-slate-950'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <BatteryCharging className="h-3.5 w-3.5" />
              {batterySaver ? t.exitBattery : t.batteryMode}
            </button>
            <PWAInstallButton />
            <button
              type="button"
              onClick={onToggleBlackout}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                simulatedBlackout
                  ? 'border-amber-500 bg-amber-500 text-slate-950'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <WifiOff className="h-3.5 w-3.5" />
              {simulatedBlackout ? t.exitOffline : t.offlineTest}
            </button>
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {darkMode ? 'Day' : 'Night'}
            </button>
            <button
              type="button"
              onClick={onExitToSplash}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              {t.switchApp}
            </button>
          </div>
        </section>

        {/* Tab 1: Simplified SOS & Offline Hazard Complaint */}
        {tab === 'sos' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl bg-slate-200/80 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setSosMode('sos')}
                  className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    sosMode === 'sos'
                      ? 'bg-red-600 text-white'
                      : 'text-slate-700 hover:text-slate-950 dark:text-slate-300'
                  }`}
                >
                  Emergency Alert (SOS)
                </button>
                <button
                  type="button"
                  onClick={() => setSosMode('complaint')}
                  className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    sosMode === 'complaint'
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-700 hover:text-slate-950 dark:text-slate-300'
                  }`}
                >
                  Report a Problem (Offline OK)
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTab('satgps');
                    setSatSubTab('seakit');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-900 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 cursor-pointer whitespace-nowrap"
                >
                  <Anchor className="h-3.5 w-3.5" />
                  {t.seaKit}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('help')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  Watch How It Works
                </button>
                <button
                  type="button"
                  onClick={gpsWatching ? onStopTracking : onStartTracking}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    gpsWatching
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                  }`}
                >
                  <Compass className="h-3.5 w-3.5" />
                  {gpsWatching ? 'GPS Location Active' : 'Lock My Location'}
                </button>
              </div>
            </div>

            {sosMode === 'sos' ? (
              <SosBeaconPanel
                currentFix={currentFix}
                isOnline={isOnline}
                stationsCount={state.stations.length}
                onDiscoverStations={onDiscoverStations}
                onSetManualFix={onSetManualFix}
                onBroadcastBeacon={onBroadcastBeacon}
                activeBeacon={activeBeacon}
                onBeaconCreated={(beacon) => onSelectBeacon(beacon.id)}
                safeHavens={state.safeHavens}
                emergencyProfile={emergencyProfile}
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Offline-Capable Complaint & Details Form */}
                <form
                  onSubmit={handleComplaintSubmit}
                  className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4"
                >
                  <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      Report a Problem &amp; Ask for Help
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Works with or without internet. Your location is attached automatically and sent to rescuers.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="s-cmp-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Short Title
                    </label>
                    <input
                      id="s-cmp-title"
                      type="text"
                      required
                      value={cmpTitle}
                      onChange={(e) => setCmpTitle(e.target.value)}
                      placeholder="e.g., Boat engine stopped 8 nm offshore"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="s-cmp-cat" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Type of Problem
                      </label>
                      <select
                        id="s-cmp-cat"
                        value={cmpCategory}
                        onChange={(e) => setCmpCategory(e.target.value as ComplaintCategory)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      >
                        {COMPLAINT_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="s-cmp-sev" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        How Urgent?
                      </label>
                      <select
                        id="s-cmp-sev"
                        value={cmpSeverity}
                        onChange={(e) => setCmpSeverity(e.target.value as ComplaintRecord['severity'])}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      >
                        <option value="critical">Critical</option>
                        <option value="high">High</option>
                        <option value="medium">Medium</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="s-cmp-people" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        People Count
                      </label>
                      <input
                        id="s-cmp-people"
                        type="number"
                        min={1}
                        max={255}
                        value={cmpPeople}
                        onChange={(e) => setCmpPeople(Math.max(1, Number(e.target.value)))}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="s-cmp-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Your Name
                      </label>
                      <input
                        id="s-cmp-name"
                        type="text"
                        required
                        value={cmpReporter}
                        onChange={(e) => setCmpReporter(e.target.value)}
                        placeholder="Full name"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="s-cmp-contact" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Phone / Family Contact / VHF
                      </label>
                      <input
                        id="s-cmp-contact"
                        type="text"
                        value={cmpContact}
                        onChange={(e) => setCmpContact(e.target.value)}
                        placeholder="Contact number or radio callsign"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="s-cmp-loc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Place / Landmark (your GPS is added automatically)
                    </label>
                    <input
                      id="s-cmp-loc"
                      type="text"
                      value={cmpLocation}
                      onChange={(e) => setCmpLocation(e.target.value)}
                      placeholder="Harbor name, buoy, sea direction, or coastal village"
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <div>
                    <label htmlFor="s-cmp-desc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Boat &amp; Crew Details for Rescuers
                    </label>
                    <textarea
                      id="s-cmp-desc"
                      rows={3}
                      required
                      value={cmpDesc}
                      onChange={(e) => setCmpDesc(e.target.value)}
                      placeholder="Boat color, engine or leak status, fuel left, wave height, or crew injuries..."
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>

                  <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cmpAttachIce}
                      onChange={(e) => setCmpAttachIce(e.target.checked)}
                      className="mt-0.5 accent-red-600"
                    />
                    <span>
                      Include my blood group &amp; family contact{' '}
                      <span className="font-mono text-slate-500">
                        {compiledIce ? `(${compiledIce})` : '(Save it inside Tools tab)'}
                      </span>
                    </span>
                  </label>

                  {cmpFeedback && (
                    <div
                      role="status"
                      className={`rounded-lg border px-4 py-3 text-xs sm:text-sm ${
                        cmpFeedback.kind === 'ok'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                          : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
                      }`}
                    >
                      {cmpFeedback.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={cmpSubmitting}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-3 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                    {cmpSubmitting
                      ? 'Sending Report...'
                      : isOnline
                      ? 'Send Report to Rescuers'
                      : 'Save Report Offline (Auto-Sends Later)'}
                  </button>
                </form>

                {/* Right Column: Live Complaint Rescue Status */}
                <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
                  <div className="border-b border-slate-200 pb-3 dark:border-slate-800">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Your Submitted Complaints ({state.complaints.length})
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Rescuers observe genuine records here and accept them when dispatching help.
                    </p>
                  </div>

                  {state.complaints.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No complaints filed yet. Submit a report on the left — it works both online and offline.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
                      {state.complaints.map((c) => (
                        <div key={c.id} className="py-3.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-slate-900 dark:text-white">{c.title}</span>
                            <span
                              className={`text-xs font-bold uppercase ${
                                c.status === 'resolved'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : c.status === 'dispatched'
                                  ? 'text-sky-600 dark:text-sky-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {c.status}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            {c.peopleCount ?? 1}P · {formatCoord(c.lat, 'lat')} {formatCoord(c.lng, 'lng')}
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-300">{c.description}</p>
                          {c.acceptedByCallsign && (
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 pt-1">
                              <CheckCircle2 className="h-4 w-4" />
                              Accepted by {c.assignedAgency || c.acceptedByCallsign}
                            </div>
                          )}
                          {c.satelliteHexFrame && (
                            <div className="text-[11px] font-mono text-slate-500 truncate">
                              SAT Frame: {c.satelliteHexFrame}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            <SurvivorDeliveryTracker
              activeBeacon={activeBeacon}
              beacons={state.beacons}
              onSelectBeacon={onSelectBeacon}
              rescuers={state.rescuers}
              stations={state.stations}
              deliveries={state.deliveries}
              messages={state.messages}
              onSendMessage={onSendMessage}
              userFix={{lat: currentFix.lat, lng: currentFix.lng}}
              isOnline={isOnline}
            />
          </div>
        )}

        {/* Tab 2: Satellite Map Radar (Google Satellite online / Offline Satellite Radar offline) */}
        {tab === 'radar' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setPreferOfflineRadar(false)}
                  disabled={!mapsApiKey || !isOnline || mapsQuotaExceeded}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer disabled:opacity-50 ${
                    useLiveGoogleMap ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Live Satellite Map
                </button>
                <button
                  type="button"
                  onClick={() => setPreferOfflineRadar(true)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    !useLiveGoogleMap ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Offline Satellite Radar
                </button>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Displays satellite terrain radar, SOS beacons, complaints, and rescue teams even offline.
              </span>
            </div>

            {useLiveGoogleMap && mapsApiKey ? (
              <RescueGoogleMap
                apiKey={mapsApiKey}
                beacons={state.beacons}
                complaints={state.complaints}
                rescuers={state.rescuers}
                safeHavens={state.safeHavens}
                stations={state.stations}
                selectedBeaconId={selectedBeaconId}
                onSelectBeacon={onSelectBeacon}
                userFix={{lat: currentFix.lat, lng: currentFix.lng}}
                localBreadcrumbs={breadcrumbs}
              />
            ) : (
              <OfflineRadarMap
                beacons={state.beacons}
                complaints={state.complaints}
                rescuers={state.rescuers}
                safeHavens={state.safeHavens}
                stations={state.stations}
                selectedBeaconId={selectedBeaconId}
                onSelectBeacon={onSelectBeacon}
                userFix={{lat: currentFix.lat, lng: currentFix.lng}}
                localBreadcrumbs={breadcrumbs}
              />
            )}

            <NearbyStationsAnalyzer
              currentFix={currentFix}
              stations={state.stations}
              isOnline={isOnline}
              gpsWatching={gpsWatching}
              onStartTracking={onStartTracking}
              onSetManualFix={onSetManualFix}
              onDiscoverStations={onDiscoverStations}
              onRegisterStation={onRegisterStation}
            />
          </div>
        )}

        {/* Tab 3: Live Weather & Cyclone Radar */}
        {tab === 'weather' && (
          <WindyWeatherRadar
            lat={currentFix.lat}
            lng={currentFix.lng}
            isOnline={isOnline}
            mapsApiKey={mapsApiKey}
            mapsQuotaExceeded={mapsQuotaExceeded}
          />
        )}

        {/* Tab 4: Satellite Communication, Offline GPS, Medical Profile & Play App */}
        {tab === 'satgps' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
              {(
                [
                  {id: 'seakit', label: t.seaKit, icon: <Anchor className="h-3.5 w-3.5" />},
                  {id: 'alerts', label: 'Official Alerts', icon: <AlertOctagon className="h-3.5 w-3.5" />},
                  {id: 'maps', label: 'Offline Maps', icon: <HardDrive className="h-3.5 w-3.5" />},
                  {id: 'satellite', label: 'Satellite Message', icon: <Satellite className="h-3.5 w-3.5" />},
                  {id: 'hardware', label: 'Sat Hardware', icon: <Cable className="h-3.5 w-3.5" />},
                  {id: 'mesh', label: 'Mesh & QR', icon: <Share2 className="h-3.5 w-3.5" />},
                  {id: 'gps', label: 'GPS Tracker', icon: <Compass className="h-3.5 w-3.5" />},
                  {id: 'account', label: 'Cloud Account', icon: <Cloud className="h-3.5 w-3.5" />},
                  {id: 'playstore', label: 'Android & Privacy', icon: <Smartphone className="h-3.5 w-3.5" />},
                ] as const
              ).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSatSubTab(sub.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    satSubTab === sub.id
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {sub.icon}
                  {sub.label}
                </button>
              ))}
            </div>

            {satSubTab === 'seakit' && (
              <SeaSafetyKit
                currentFix={currentFix}
                safeHavens={state.safeHavens}
                emergencyProfile={emergencyProfile}
                isOnline={isOnline}
                onSubmitComplaint={onSubmitComplaint}
              />
            )}

            {satSubTab === 'alerts' && <OfficialAlertsPanel isOnline={isOnline} />}

            {satSubTab === 'maps' && (
              <OfflineMapDownloader currentFix={currentFix} isOnline={isOnline} />
            )}

            {satSubTab === 'satellite' && (
              <SatelliteTerminal
                currentFix={currentFix}
                isOnline={isOnline}
                packets={state.satellitePackets}
                onTransmitBurst={onTransmitSatelliteBurst}
              />
            )}

            {satSubTab === 'hardware' && (
              <SatelliteHardwarePanel
                currentFix={currentFix}
                onNmeaFix={(lat, lng, speed, heading) => onSetManualFix(lat, lng, speed, heading)}
              />
            )}

            {satSubTab === 'gps' && (
              <OfflineGpsPanel
                currentFix={currentFix}
                breadcrumbs={breadcrumbs}
                watching={gpsWatching}
                gpsError={gpsError}
                onStartTracking={onStartTracking}
                onStopTracking={onStopTracking}
                onSetManualFix={onSetManualFix}
                onClearTrack={onClearTrack}
                activeBeacon={activeBeacon}
                onAppendBreadcrumbToBeacon={onAppendBreadcrumbToBeacon}
                rescuers={state.rescuers}
                safeHavens={state.safeHavens}
                offlineQueue={offlineQueue}
                isOnline={isOnline}
                isSyncing={isSyncing}
                onSyncNow={onSyncNow}
              />
            )}

            {satSubTab === 'mesh' && (
              <div className="space-y-5">
                <MeshRelayPanel
                  peerId={meshPeerId}
                  activePeers={meshActivePeers}
                  receivedPackets={meshReceivedPackets}
                  onBroadcastMeshSos={onBroadcastMeshSos}
                  onRelayToServer={onRelayMeshToServer}
                  currentFix={currentFix}
                  isOnline={isOnline}
                />
                <MeshAndProfilePanel
                  peerId={meshPeerId}
                  activePeers={meshActivePeers}
                  receivedPackets={meshReceivedPackets}
                  onBroadcastMeshSos={onBroadcastMeshSos}
                  onRelayToServer={onRelayMeshToServer}
                  currentFix={currentFix}
                  isOnline={isOnline}
                  profile={emergencyProfile}
                  onSaveProfile={onSaveProfile}
                />
              </div>
            )}

            {satSubTab === 'account' && (
              <ResponderAuthPanel
                mode="survivor"
                user={firebaseAuth.user}
                authReady={firebaseAuth.authReady}
                profile={firebaseAuth.profile}
                verifiedBadge={firebaseAuth.verifiedBadge}
                isAdmin={firebaseAuth.isAdmin}
                dbStatus={firebaseAuth.dbStatus}
                authError={firebaseAuth.authError}
                myApplication={firebaseAuth.myApplication}
                pendingApplications={firebaseAuth.pendingApplications}
                emergencyProfile={emergencyProfile}
                onSignIn={firebaseAuth.signInWithGoogle}
                onSignOut={firebaseAuth.signOutUser}
                onSyncPrivateProfile={firebaseAuth.syncPrivateProfile}
                onSubmitApplication={firebaseAuth.submitResponderApplication}
                onReviewApplication={firebaseAuth.reviewResponderApplication}
              />
            )}

            {satSubTab === 'playstore' && <PlayStoreReadinessPanel />}
          </div>
        )}

        {/* Tab 5: Animated Video Guides & Searchable FAQ */}
        {tab === 'help' && <HelpGuideView defaultRole="survivor" />}

        {/* Tab 6: Fisherman & Survivor Profile */}
        {tab === 'profile' && (
          <SurvivorProfileView
            profile={emergencyProfile}
            isOnline={isOnline}
            onSaveProfile={async (next) => {
              await onSaveProfile(next);
              if (next.fullName.trim() && !cmpReporter.trim()) setCmpReporter(next.fullName.trim());
              if ((next.phone || next.emergencyContact).trim() && !cmpContact.trim()) {
                setCmpContact((next.phone || next.emergencyContact).trim());
              }
            }}
          />
        )}
      </main>

      {/* Mobile Bottom Thumb-Zone Navigation (<= 15% height) */}
      <nav
        aria-label="Survivor navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95"
      >
        <div className="grid h-16 grid-cols-6">
          {(
            [
              {id: 'sos', label: 'Help', icon: <FileWarning className="h-5 w-5" />},
              {id: 'radar', label: 'Map', icon: <MapIcon className="h-5 w-5" />},
              {id: 'weather', label: 'Weather', icon: <CloudRainWind className="h-5 w-5" />},
              {id: 'satgps', label: 'Tools', icon: <Satellite className="h-5 w-5" />},
              {id: 'help', label: 'Videos', icon: <HelpCircle className="h-5 w-5" />},
              {id: 'profile', label: 'Profile', icon: <User className="h-5 w-5" />},
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer ${
                tab === item.id ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.icon}
              <span className="text-[10px] leading-none">{item.label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
};
