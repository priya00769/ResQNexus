import React, {useMemo, useState} from 'react';
import {
  BatteryCharging,
  Building2,
  CheckCircle2,
  CloudRainWind,
  Globe,
  HelpCircle,
  LogOut,
  Map as MapIcon,
  MapPin,
  Moon,
  Navigation,
  Plus,
  Power,
  Radio,
  Satellite,
  Send,
  ShieldCheck,
  Siren,
  Smartphone,
  Sun,
  User,
  UserCheck,
  WifiOff,
  Wind,
} from 'lucide-react';
import {computeBearingDeg, formatCoord, haversineKm, kmToNauticalMiles} from '../lib/geoSat.ts';
import {useLanguage} from '../lib/i18n.ts';
import type {CurrentFix} from '../hooks/useOfflineGps.ts';
import {DriftEstimatorPanel} from './DriftEstimatorPanel.tsx';
import {LanguageSwitcher} from './LanguageSwitcher.tsx';
import {NearbyStationsAnalyzer} from './NearbyStationsAnalyzer.tsx';
import {OfflineRadarMap} from './OfflineRadarMap.tsx';
import {PlayStoreReadinessPanel} from './PlayStoreReadinessPanel.tsx';
import {PWAInstallButton} from './PWAInstallButton.tsx';
import {RescueGoogleMap} from './RescueGoogleMap.tsx';
import {RescuerPartnerPortal} from './RescuerPartnerPortal.tsx';
import {RescuerProfileView} from './RescuerProfileView.tsx';
import {ResQnexusLogo} from './ResQnexusLogo.tsx';
import {SatelliteTerminal} from './SatelliteTerminal.tsx';
import {HelpGuideView} from './HelpGuideView.tsx';
import {BarChart3, Cable, Cloud, HardDrive, Share2, Sparkles} from 'lucide-react';
import {AgencyGatewayPanel} from './AgencyGatewayPanel.tsx';
import {AiTriagePanel} from './AiTriagePanel.tsx';
import {MeshRelayPanel} from './MeshRelayPanel.tsx';
import {OfficialAlertsPanel} from './OfficialAlertsPanel.tsx';
import {OfflineMapDownloader} from './OfflineMapDownloader.tsx';
import {RescueAnalyticsPanel} from './RescueAnalyticsPanel.tsx';
import {ResponderAuthPanel} from './ResponderAuthPanel.tsx';
import {SatelliteHardwarePanel} from './SatelliteHardwarePanel.tsx';
import type {useFirebaseAuth} from '../hooks/useFirebaseAuth.ts';
import type {MeshPeerPacket} from '../types/rescue.ts';
import {WindyWeatherRadar} from './WindyWeatherRadar.tsx';
import type {
  BeaconStatus,
  ComplaintRecord,
  ComplaintStatus,
  DeliveryAckStatus,
  DispatchMessage,
  DistressBeacon,
  GpsBreadcrumb,
  OfflineQueuedAction,
  RescueStatePayload,
  RescuerProfile,
  RescuerUnit,
  SatellitePacket,
  StationCategory,
} from '../types/rescue.ts';

type RescuerTab = 'inbox' | 'radar' | 'weather' | 'stations' | 'help' | 'profile';
type StationSubTab =
  | 'agencies'
  | 'auth'
  | 'triage'
  | 'analytics'
  | 'gateway'
  | 'disasters'
  | 'maps'
  | 'hardware'
  | 'mesh'
  | 'drift'
  | 'satellite'
  | 'playstore';

interface RescuerAppProps {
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
  onStartTracking: () => void;
  onSetManualFix: (lat: number, lng: number, speedKnots?: number, headingDeg?: number) => GpsBreadcrumb;
  activeRescuerId: string;
  onSelectRescuerId: (id: string) => void;
  selectedBeaconId: string | null;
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
    address?: string;
  }) => Promise<unknown>;
  onDiscoverStations: (
    lat: number,
    lng: number,
    radiusKm?: number
  ) => Promise<{discovered: number; radiusKm?: number; stations: unknown[]} | null>;
  onAcceptMission: (beaconId: string, rescuerId: string) => Promise<unknown>;
  onAcceptComplaint: (complaintId: string, rescuerId: string, note?: string) => Promise<unknown>;
  onUpdateComplaint: (
    id: string,
    patch: {status?: ComplaintStatus; assignedAgency?: string; resolutionNote?: string}
  ) => Promise<unknown>;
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
  offlineQueue: OfflineQueuedAction[];
  isSyncing: boolean;
  onSyncNow: () => Promise<void>;
  rescuerProfile: RescuerProfile;
  onSaveRescuerProfile: (profile: RescuerProfile) => Promise<void>;
  batterySaver: boolean;
  onToggleBatterySaver: () => void;
  firebaseAuth: ReturnType<typeof useFirebaseAuth>;
  meshPeerId: string;
  meshActivePeers: string[];
  meshReceivedPackets: MeshPeerPacket[];
  onBroadcastMeshSos: (
    input: Omit<MeshPeerPacket, 'packetId' | 'senderPeerId' | 'hops' | 'sentAt'>
  ) => MeshPeerPacket;
  onRelayMeshToServer: (pkt: MeshPeerPacket) => Promise<void>;
}

export const RescuerApp: React.FC<RescuerAppProps> = (props) => {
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
    onStartTracking,
    onSetManualFix,
    activeRescuerId,
    onSelectRescuerId,
    selectedBeaconId,
    onSelectBeacon,
    onRegisterRescuer,
    onRegisterStation,
    onDiscoverStations,
    onAcceptMission,
    onAcceptComplaint,
    onUpdateComplaint,
    onToggleDuty,
    onAdvanceRescuer,
    onUpdateBeacon,
    onAcknowledgeDelivery,
    onSendMessage,
    onTransmitSatelliteBurst,
    offlineQueue,
    isSyncing,
    onSyncNow,
    rescuerProfile,
    onSaveRescuerProfile,
    batterySaver,
    onToggleBatterySaver,
    firebaseAuth,
    meshPeerId,
    meshActivePeers,
    meshReceivedPackets,
    onBroadcastMeshSos,
    onRelayMeshToServer,
  } = props;

  const {t} = useLanguage();
  const [tab, setTab] = useState<RescuerTab>('inbox');
  const [stationSubTab, setStationSubTab] = useState<StationSubTab>('agencies');
  const [inboxFilter, setInboxFilter] = useState<'all' | 'complaints' | 'sos'>('all');
  const [showDriftTool, setShowDriftTool] = useState(false);
  const [preferOfflineRadar, setPreferOfflineRadar] = useState(false);

  const [showCheckIn, setShowCheckIn] = useState(state.rescuers.length === 0);
  const [unitCallsign, setUnitCallsign] = useState('');
  const [unitAgency, setUnitAgency] = useState('');
  const [unitType, setUnitType] = useState<RescuerUnit['unitType']>('coast_guard_vessel');
  const [unitSpeedKnots, setUnitSpeedKnots] = useState(20);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{kind: 'ok' | 'err'; text: string} | null>(null);
  const [replyText, setReplyText] = useState('');

  const activeUnit = useMemo(
    () => state.rescuers.find((r) => r.id === activeRescuerId) ?? state.rescuers[0] ?? null,
    [activeRescuerId, state.rescuers]
  );

  const isOnDuty = activeUnit ? activeUnit.availability !== 'off_duty' : false;

  const assignedMission = useMemo(() => {
    if (!activeUnit?.assignedBeaconId) return null;
    return state.beacons.find((b) => b.id === activeUnit.assignedBeaconId && b.status !== 'rescued') ?? null;
  }, [activeUnit, state.beacons]);

  const missionMessages = useMemo(() => {
    if (!assignedMission) return [];
    return state.messages.filter((m) => m.beaconId === assignedMission.id);
  }, [assignedMission, state.messages]);

  const pendingComplaints = useMemo(
    () => state.complaints.filter((c) => c.status === 'open' || c.status === 'verified'),
    [state.complaints]
  );

  const unassignedBeacons = useMemo(
    () => state.beacons.filter((b) => b.status === 'active' && !b.assignedRescuerId),
    [state.beacons]
  );

  const pendingTotal = pendingComplaints.length + unassignedBeacons.length;
  const useLiveGoogleMap = Boolean(mapsApiKey) && isOnline && !preferOfflineRadar && !mapsQuotaExceeded;

  const handleCheckInUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitCallsign.trim() || !unitAgency.trim()) return;
    setBusyId('check-in');
    setNotice(null);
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
      setNotice({
        kind: 'ok',
        text: isOnline
          ? `Unit ${res.rescuer.callsign} checked in ON DUTY and ready to accept boat rescues.`
          : `Unit ${res.rescuer.callsign} saved locally (offline). Ready now and will sync automatically when signal returns.`,
      });
    } catch (err) {
      setNotice({kind: 'err', text: err instanceof Error ? err.message : 'Check-in failed.'});
    } finally {
      setBusyId(null);
    }
  };

  const handleAcceptComplaint = async (cmp: ComplaintRecord) => {
    if (!activeUnit) return;
    setBusyId(cmp.id);
    setNotice(null);
    try {
      await onAcceptComplaint(cmp.id, activeUnit.id);
      setNotice({
        kind: 'ok',
        text: isOnline
          ? `Accepted "${cmp.title}" for ${activeUnit.callsign}. Boat crew notified live.`
          : `Accepted "${cmp.title}" offline for ${activeUnit.callsign}. Saved locally and will sync automatically when signal returns.`,
      });
    } catch (err) {
      setNotice({kind: 'err', text: err instanceof Error ? err.message : 'Could not accept complaint.'});
    } finally {
      setBusyId(null);
    }
  };

  const handleAcceptSos = async (beacon: DistressBeacon) => {
    if (!activeUnit) return;
    setBusyId(beacon.id);
    setNotice(null);
    try {
      await onAcceptMission(beacon.id, activeUnit.id);
      onSelectBeacon(beacon.id);
      setNotice({
        kind: 'ok',
        text: isOnline
          ? `Accepted SOS mission ${beacon.callsign}. Navigate via Map or advance intercept below.`
          : `Accepted SOS mission ${beacon.callsign} offline. Saved locally and will sync automatically when signal returns.`,
      });
    } catch (err) {
      setNotice({kind: 'err', text: err instanceof Error ? err.message : 'Could not accept SOS mission.'});
    } finally {
      setBusyId(null);
    }
  };

  const handleSendMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignedMission || !activeUnit || !replyText.trim()) return;
    setBusyId('chat');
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
      setBusyId(null);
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
              setTab('inbox');
            }}
            className="inline-flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            <ResQnexusLogo size="xs" />
            <span>ResQnexus Rescuer</span>
          </a>

          <nav className="hidden md:flex items-center gap-5 text-sm font-medium">
            {(
              [
                ['inbox', t.requests],
                ['radar', t.map],
                ['weather', t.weather],
                ['stations', t.stations],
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
                    ? 'border-sky-600 text-slate-950 dark:border-sky-400 dark:text-white font-semibold'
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
              onClick={() => setTab('inbox')}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Siren className="h-3.5 w-3.5" aria-hidden="true" />
              Pending ({pendingTotal})
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-7xl px-4 sm:px-6 pt-5 space-y-6">
        {/* Rescuer Status & App Controls Strip */}
        <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
            {activeUnit ? (
              <>
                <select
                  aria-label="Active rescue unit"
                  value={activeUnit.id}
                  onChange={(e) => onSelectRescuerId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                >
                  {state.rescuers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.callsign} · {u.agency}
                    </option>
                  ))}
                </select>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatCoord(activeUnit.lat, 'lat')} {formatCoord(activeUnit.lng, 'lng')}
                </span>
              </>
            ) : (
              <span className="font-semibold text-amber-700 dark:text-amber-400">
                Check in your rescue unit below to accept survivor complaints &amp; SOS calls
              </span>
            )}
            <span aria-hidden="true">·</span>
            <span>{isOnline ? (wsStatus === 'live' ? 'Dispatch Live' : 'Reconnecting...') : 'Offline Mode (Local Cache)'}</span>
            {offlineQueue.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                  {offlineQueue.length} saved offline
                </span>
                {isOnline && (
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={() => void onSyncNow()}
                    className="rounded-md bg-amber-600 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-amber-700 cursor-pointer"
                  >
                    {isSyncing ? 'Syncing...' : 'Sync Now'}
                  </button>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeUnit && (
              <button
                type="button"
                disabled={Boolean(assignedMission)}
                onClick={() => void onToggleDuty(activeUnit.id, !isOnDuty)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                  isOnDuty
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'border border-slate-300 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                {isOnDuty ? 'ON DUTY' : 'OFF DUTY'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowCheckIn((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300 cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              {showCheckIn ? 'Hide Form' : 'Add Team'}
            </button>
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

        {/* Quick Rescue Unit Check-In Form */}
        {(showCheckIn || state.rescuers.length === 0) && (
          <form
            onSubmit={handleCheckInUnit}
            className="rounded-xl border border-sky-200 bg-white p-5 dark:border-sky-900/60 dark:bg-slate-900 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Team Name / ID</label>
              <input
                type="text"
                required
                value={unitCallsign}
                onChange={(e) => setUnitCallsign(e.target.value)}
                placeholder="e.g. CG-PATROL-1"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Agency / Group</label>
              <input
                type="text"
                required
                value={unitAgency}
                onChange={(e) => setUnitAgency(e.target.value)}
                placeholder="Coast Guard / Harbor Rescue / Marine Police"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Unit Type</label>
              <select
                value={unitType}
                onChange={(e) => {
                  const nextType = e.target.value as RescuerUnit['unitType'];
                  setUnitType(nextType);
                  setUnitSpeedKnots(nextType === 'sar_helicopter' ? 110 : nextType === 'coast_guard_vessel' ? 24 : 18);
                }}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="coast_guard_vessel">Coast Guard / Patrol Boat</option>
                <option value="sar_helicopter">Marine Rescue Helicopter</option>
                <option value="amphibious_team">Fishing Co-op Rescue Boat</option>
                <option value="medical_urban_sar">Harbor Medical / Ambulance</option>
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
                <span className="text-[11px] font-mono text-slate-500">
                  {currentFix.lat.toFixed(2)}, {currentFix.lng.toFixed(2)}
                </span>
              </div>
            </div>
            <button
              type="submit"
              disabled={busyId === 'check-in'}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
            >
              <MapPin className="h-3.5 w-3.5" />
              {busyId === 'check-in' ? 'Saving...' : isOnline ? 'Check In Rescue Unit' : 'Check In Unit (Offline)'}
            </button>
          </form>
        )}

        {notice && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-xs sm:text-sm ${
              notice.kind === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Tab 1: Rescue Inbox (Genuine Complaints + SOS Signals + Accept Rescue) */}
        {tab === 'inbox' && (
          <div className="space-y-6">
            {/* Active SOS Navigation Card (if unit is currently dispatched to an SOS) */}
            {assignedMission && activeUnit && (
              <div className="rounded-xl border border-sky-300 bg-white p-6 dark:border-sky-800 dark:bg-slate-900 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <Navigation className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Active Rescue Mission: {assignedMission.callsign} ({assignedMission.reporterName})
                    </h2>
                  </div>
                  <span className="font-mono text-xs font-bold uppercase text-sky-700 dark:text-sky-400">
                    {assignedMission.status.replace('_', ' ')}
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="space-y-3">
                    <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                      <p>
                        <strong>Location:</strong> {assignedMission.vesselOrLocation} ({formatCoord(assignedMission.lat, 'lat')} ·{' '}
                        {formatCoord(assignedMission.lng, 'lng')})
                      </p>
                      <p>
                        <strong>Details:</strong> {assignedMission.peopleCount} people · {assignedMission.batteryPct}% bat ·{' '}
                        {assignedMission.notes}
                      </p>
                      {assignedMission.iceSummary && (
                        <p className="font-mono text-amber-800 dark:text-amber-300">
                          <strong>Medical/ICE:</strong> {assignedMission.iceSummary}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => void onAdvanceRescuer(activeUnit.id, 10)}
                        className="rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-700 cursor-pointer"
                      >
                        Move Closer (+10 min)
                      </button>
                      <button
                        type="button"
                        onClick={() => void onUpdateBeacon(assignedMission.id, {status: 'rescued'})}
                        className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        {isOnline ? 'Mark Everyone Safe' : 'Mark Safe (Offline Queue)'}
                      </button>
                    </div>
                  </div>

                  {/* Direct Survivor Chat */}
                  <div className="space-y-2">
                    <div className="max-h-[120px] overflow-y-auto space-y-1.5 pr-1">
                      {missionMessages.map((m) => (
                        <div key={m.id} className="rounded-lg bg-slate-50 px-3 py-1.5 text-xs dark:bg-slate-800">
                          <strong>{m.senderName}:</strong> {m.body}
                        </div>
                      ))}
                    </div>
                    <form onSubmit={handleSendMsg} className="flex gap-2">
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Send ETA or instructions to survivor..."
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={!replyText.trim() || busyId === 'chat'}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Send
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            )}

            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-lg bg-slate-200/80 p-1 dark:bg-slate-800">
                {(
                  [
                    ['all', `All Requests (${state.complaints.length + state.beacons.length})`],
                    ['complaints', `Reports (${state.complaints.length})`],
                    ['sos', `SOS Alerts (${state.beacons.length})`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setInboxFilter(id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      inboxFilter === id
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowDriftTool((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 cursor-pointer whitespace-nowrap"
                >
                  <Wind className="h-3.5 w-3.5" />
                  {showDriftTool ? 'Hide Drift Estimator' : t.driftEstimator}
                </button>
                <button
                  type="button"
                  onClick={() => setTab('help')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline dark:text-sky-400 cursor-pointer"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  Watch How to Accept
                </button>
              </div>
            </div>

            {showDriftTool && (
              <DriftEstimatorPanel
                beacons={state.beacons}
                complaints={state.complaints}
                fallbackFix={{lat: currentFix.lat, lng: currentFix.lng}}
              />
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Genuine Citizen Complaints & Shared Details */}
              {(inboxFilter === 'all' || inboxFilter === 'complaints') && (
                <div className={`${inboxFilter === 'all' ? 'lg:col-span-6' : 'lg:col-span-12'} rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4`}>
                  <div className="border-b border-slate-200 pb-3 dark:border-slate-800">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Boats &amp; Fishermen Asking for Help ({state.complaints.length})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Read boat details, crew count, nautical miles, and compass bearing, then tap Accept Rescue if your vessel can respond.
                    </p>
                  </div>

                  {state.complaints.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                      No citizen complaints submitted yet. Any complaint filed in the Survivor App (online or offline) appears here.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {state.complaints.map((cmp) => {
                        const refLat = activeUnit ? activeUnit.lat : currentFix.lat;
                        const refLng = activeUnit ? activeUnit.lng : currentFix.lng;
                        const distNm = kmToNauticalMiles(haversineKm(refLat, refLng, cmp.lat, cmp.lng));
                        const brg = computeBearingDeg(refLat, refLng, cmp.lat, cmp.lng);
                        return (
                          <div
                            key={cmp.id}
                            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-bold text-slate-900 dark:text-white">{cmp.title}</span>
                              <span
                                className={`text-xs font-bold uppercase ${
                                  cmp.status === 'resolved'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : cmp.status === 'dispatched'
                                    ? 'text-sky-600 dark:text-sky-400'
                                    : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                {cmp.severity} · {cmp.status}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                              <span>{cmp.reporterName}</span>
                              {cmp.contactInfo && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{cmp.contactInfo}</span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span>{cmp.peopleCount ?? 1}P</span>
                              <span aria-hidden="true">·</span>
                              <span className="text-sky-700 dark:text-sky-400">
                                {distNm.toFixed(1)} nm ({brg}°)
                              </span>
                            </div>

                            <p className="text-xs text-slate-700 dark:text-slate-300">{cmp.description}</p>

                            {cmp.iceSummary && (
                              <div className="text-xs font-mono text-amber-800 dark:text-amber-300">
                                Medical/ICE: {cmp.iceSummary}
                              </div>
                            )}

                            <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                              {cmp.locationText} · {formatCoord(cmp.lat, 'lat')} {formatCoord(cmp.lng, 'lng')}
                            </div>

                            {cmp.acceptedByCallsign && (
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="h-4 w-4" />
                                Accepted by {cmp.assignedAgency || cmp.acceptedByCallsign}
                              </div>
                            )}

                            {cmp.status !== 'resolved' && (
                              <div className="pt-1 flex flex-wrap gap-2">
                                {cmp.status !== 'dispatched' && (
                                  <button
                                    type="button"
                                    disabled={!activeUnit || !isOnDuty || busyId === cmp.id}
                                    onClick={() => void handleAcceptComplaint(cmp)}
                                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                                  >
                                    <UserCheck className="h-3.5 w-3.5" />
                                    {!activeUnit
                                      ? 'Check In Unit to Accept'
                                      : !isOnDuty
                                      ? 'Go On Duty'
                                      : busyId === cmp.id
                                      ? 'Accepting...'
                                      : isOnline
                                      ? 'Accept Rescue'
                                      : 'Accept Rescue (Offline)'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void onUpdateComplaint(cmp.id, {status: 'resolved'})}
                                  className="min-h-[38px] rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 cursor-pointer"
                                >
                                  {isOnline ? 'Mark Rescued' : 'Mark Rescued (Offline)'}
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Live SOS Distress Signals Feed */}
              {(inboxFilter === 'all' || inboxFilter === 'sos') && (
                <div className={`${inboxFilter === 'all' ? 'lg:col-span-6' : 'lg:col-span-12'} rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4`}>
                  <div className="border-b border-slate-200 pb-3 dark:border-slate-800">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Urgent SOS Alerts ({state.beacons.length})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Live emergency buttons sent via internet, nearby phones, or satellite message.
                    </p>
                  </div>

                  {state.beacons.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                      No active SOS distress signals right now.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {state.beacons.map((b) => {
                        const refLat = activeUnit ? activeUnit.lat : currentFix.lat;
                        const refLng = activeUnit ? activeUnit.lng : currentFix.lng;
                        const distNm = kmToNauticalMiles(haversineKm(refLat, refLng, b.lat, b.lng));
                        const brg = computeBearingDeg(refLat, refLng, b.lat, b.lng);
                        return (
                          <div
                            key={b.id}
                            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                                {b.callsign} · {b.reporterName}
                              </span>
                              <span className="text-xs font-bold uppercase text-red-600 dark:text-red-400">
                                {b.severity} · {b.status.replace('_', ' ')}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                              <span>{b.hazard.toUpperCase()}</span>
                              <span aria-hidden="true">·</span>
                              <span>{b.peopleCount}P</span>
                              <span aria-hidden="true">·</span>
                              <span>{b.batteryPct}% bat</span>
                              <span aria-hidden="true">·</span>
                              <span className="text-sky-700 dark:text-sky-400">
                                {distNm.toFixed(1)} nm ({brg}°)
                              </span>
                            </div>

                            <p className="text-xs text-slate-700 dark:text-slate-300">
                              {b.vesselOrLocation} — {b.notes}
                            </p>

                            {b.iceSummary && (
                              <div className="text-xs font-mono text-amber-800 dark:text-amber-300">
                                ICE: {b.iceSummary}
                              </div>
                            )}

                            <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                {formatCoord(b.lat, 'lat')} {formatCoord(b.lng, 'lng')}
                              </span>
                              {b.status === 'active' && !b.assignedRescuerId && (
                                <button
                                  type="button"
                                  disabled={!activeUnit || !isOnDuty || busyId === b.id}
                                  onClick={() => void handleAcceptSos(b)}
                                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                                >
                                  <Radio className="h-3.5 w-3.5" />
                                  {!activeUnit
                                    ? 'Check In Unit First'
                                    : !isOnDuty
                                    ? 'Go On Duty'
                                    : isOnline
                                    ? 'Accept SOS Rescue'
                                    : 'Accept SOS (Offline)'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Satellite Map Radar */}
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
              <button
                type="button"
                disabled={!isOnline}
                onClick={() => void onDiscoverStations(currentFix.lat, currentFix.lng)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
              >
                Sync Real Stations ({state.stations.length})
              </button>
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

        {/* Tab 3: Windy Weather & Cyclone Tracking */}
        {tab === 'weather' && (
          <WindyWeatherRadar
            lat={currentFix.lat}
            lng={currentFix.lng}
            isOnline={isOnline}
            mapsApiKey={mapsApiKey}
            mapsQuotaExceeded={mapsQuotaExceeded}
          />
        )}

        {/* Tab 4: Stations, Multi-Agency Alerts, Satellite Receiver, Official Disasters & Play Readiness */}
        {tab === 'stations' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
              {(
                [
                  {id: 'agencies', label: 'Agencies & Teams', icon: <Building2 className="h-3.5 w-3.5" />},
                  {id: 'auth', label: 'Auth & Cloud DB', icon: <Cloud className="h-3.5 w-3.5" />},
                  {id: 'triage', label: 'AI Triage', icon: <Sparkles className="h-3.5 w-3.5" />},
                  {id: 'analytics', label: 'Analytics & Optimizer', icon: <BarChart3 className="h-3.5 w-3.5" />},
                  {id: 'gateway', label: 'Coast Guard Gateway', icon: <ShieldCheck className="h-3.5 w-3.5" />},
                  {id: 'disasters', label: 'Official Alerts', icon: <Globe className="h-3.5 w-3.5" />},
                  {id: 'maps', label: 'Offline Maps', icon: <HardDrive className="h-3.5 w-3.5" />},
                  {id: 'hardware', label: 'Sat Hardware', icon: <Cable className="h-3.5 w-3.5" />},
                  {id: 'mesh', label: 'Mesh & QR', icon: <Share2 className="h-3.5 w-3.5" />},
                  {id: 'drift', label: t.driftEstimator, icon: <Wind className="h-3.5 w-3.5" />},
                  {id: 'satellite', label: 'Satellite Messages', icon: <Satellite className="h-3.5 w-3.5" />},
                  {id: 'playstore', label: 'Android & Privacy', icon: <Smartphone className="h-3.5 w-3.5" />},
                ] as const
              ).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setStationSubTab(sub.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    stationSubTab === sub.id
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {sub.icon}
                  {sub.label}
                </button>
              ))}
            </div>

            {stationSubTab === 'auth' && (
              <ResponderAuthPanel
                mode="rescuer"
                user={firebaseAuth.user}
                authReady={firebaseAuth.authReady}
                profile={firebaseAuth.profile}
                verifiedBadge={firebaseAuth.verifiedBadge}
                isAdmin={firebaseAuth.isAdmin}
                dbStatus={firebaseAuth.dbStatus}
                authError={firebaseAuth.authError}
                myApplication={firebaseAuth.myApplication}
                pendingApplications={firebaseAuth.pendingApplications}
                onSignIn={firebaseAuth.signInWithGoogle}
                onSignOut={firebaseAuth.signOutUser}
                onSubmitApplication={firebaseAuth.submitResponderApplication}
                onReviewApplication={firebaseAuth.reviewResponderApplication}
              />
            )}

            {stationSubTab === 'triage' && (
              <AiTriagePanel
                beacons={state.beacons}
                complaints={state.complaints}
                currentFix={{lat: currentFix.lat, lng: currentFix.lng}}
                isOnline={isOnline}
                onSaveTriage={firebaseAuth.saveTriageToCloud}
              />
            )}

            {stationSubTab === 'analytics' && (
              <RescueAnalyticsPanel
                beacons={state.beacons}
                complaints={state.complaints}
                rescuers={state.rescuers}
                onAssignUnit={onAcceptMission}
              />
            )}

            {stationSubTab === 'gateway' && (
              <AgencyGatewayPanel beacons={state.beacons} isOnline={isOnline} />
            )}

            {stationSubTab === 'maps' && (
              <OfflineMapDownloader currentFix={currentFix} isOnline={isOnline} />
            )}

            {stationSubTab === 'hardware' && (
              <SatelliteHardwarePanel
                currentFix={currentFix}
                onNmeaFix={(lat, lng, speed, heading) => onSetManualFix(lat, lng, speed, heading)}
              />
            )}

            {stationSubTab === 'mesh' && (
              <MeshRelayPanel
                peerId={meshPeerId}
                activePeers={meshActivePeers}
                receivedPackets={meshReceivedPackets}
                onBroadcastMeshSos={onBroadcastMeshSos}
                onRelayToServer={onRelayMeshToServer}
                currentFix={currentFix}
                isOnline={isOnline}
              />
            )}

            {stationSubTab === 'drift' && (
              <DriftEstimatorPanel
                beacons={state.beacons}
                complaints={state.complaints}
                fallbackFix={{lat: currentFix.lat, lng: currentFix.lng}}
              />
            )}

            {stationSubTab === 'agencies' && (
              <RescuerPartnerPortal
                beacons={state.beacons}
                rescuers={state.rescuers}
                stationsCount={state.stations.length}
                deliveries={state.deliveries}
                messages={state.messages}
                activeRescuerId={activeRescuerId}
                currentFix={{lat: currentFix.lat, lng: currentFix.lng}}
                onSelectRescuerId={onSelectRescuerId}
                onSelectBeacon={onSelectBeacon}
                onRegisterRescuer={onRegisterRescuer}
                onRegisterStation={onRegisterStation}
                onDiscoverStations={onDiscoverStations}
                onAcceptMission={onAcceptMission}
                onToggleDuty={onToggleDuty}
                onAdvanceRescuer={onAdvanceRescuer}
                onUpdateBeacon={onUpdateBeacon}
                onAcknowledgeDelivery={onAcknowledgeDelivery}
                onSendMessage={onSendMessage}
                isOnline={isOnline}
              />
            )}

            {stationSubTab === 'satellite' && (
              <SatelliteTerminal
                currentFix={currentFix}
                isOnline={isOnline}
                packets={state.satellitePackets}
                onTransmitBurst={onTransmitSatelliteBurst}
              />
            )}

            {stationSubTab === 'disasters' && (
              <OfficialAlertsPanel isOnline={isOnline} />
            )}

            {stationSubTab === 'playstore' && <PlayStoreReadinessPanel />}
          </div>
        )}

        {/* Tab 5: Animated Video Guides & Searchable FAQ */}
        {tab === 'help' && <HelpGuideView defaultRole="rescuer" />}

        {/* Tab 6: Rescuer Officer & Unit Profile */}
        {tab === 'profile' && (
          <RescuerProfileView
            profile={rescuerProfile}
            state={state}
            activeUnit={activeUnit}
            offlineQueueCount={offlineQueue.length}
            isOnline={isOnline}
            currentFix={{lat: currentFix.lat, lng: currentFix.lng}}
            onSaveProfile={onSaveRescuerProfile}
            onToggleDuty={onToggleDuty}
            onRegisterRescuer={onRegisterRescuer}
            onSelectRescuerId={onSelectRescuerId}
          />
        )}
      </main>

      {/* Mobile Bottom Thumb-Zone Navigation */}
      <nav
        aria-label="Rescuer navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95"
      >
        <div className="grid h-16 grid-cols-6">
          {(
            [
              {id: 'inbox', label: 'Inbox', icon: <Siren className="h-5 w-5" />},
              {id: 'radar', label: 'Map', icon: <MapIcon className="h-5 w-5" />},
              {id: 'weather', label: 'Weather', icon: <CloudRainWind className="h-5 w-5" />},
              {id: 'stations', label: 'Stations', icon: <ShieldCheck className="h-5 w-5" />},
              {id: 'help', label: 'Videos', icon: <HelpCircle className="h-5 w-5" />},
              {id: 'profile', label: 'Profile', icon: <User className="h-5 w-5" />},
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer ${
                tab === item.id ? 'text-sky-600 dark:text-sky-400 font-semibold' : 'text-slate-600 dark:text-slate-400'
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
