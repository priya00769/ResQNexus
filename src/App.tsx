import {useCallback, useEffect, useRef, useState} from 'react';
import {AiVoiceAssistant} from './components/AiVoiceAssistant.tsx';
import {RescuerApp} from './components/RescuerApp.tsx';
import {SplashScreen, type SelectedAppMode} from './components/SplashScreen.tsx';
import {SurvivorApp} from './components/SurvivorApp.tsx';
import {useFirebaseAuth} from './hooks/useFirebaseAuth.ts';
import {useMeshRelay} from './hooks/useMeshRelay.ts';
import {useOfflineGps} from './hooks/useOfflineGps.ts';
import {useOnlineStatus} from './hooks/useOnlineStatus.ts';
import {useRescueNetwork} from './hooks/useRescueNetwork.ts';
import {
  loadEmergencyProfileAsync,
  loadEmergencyProfileSync,
  loadRescuerProfileAsync,
  loadRescuerProfileSync,
  saveEmergencyProfile,
  saveRescuerProfile,
} from './lib/indexedDb.ts';
import {haversineKm} from './lib/geoSat.ts';
import {LanguageProvider} from './lib/i18n.ts';
import {
  loadActiveBeaconId,
  loadActiveRescuerId,
  loadSelectedAppMode,
  saveActiveBeaconId,
  saveActiveRescuerId,
  saveSelectedAppMode,
} from './lib/offlineStorage.ts';
import type {EmergencyProfile, MeshPeerPacket, RescuerProfile} from './types/rescue.ts';

const BATTERY_MODE_KEY = 'resqnexus.seaBatteryMode.v1';

function readBatteryMode(): boolean {
  try {
    return localStorage.getItem(BATTERY_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

function getInitialAppMode(): SelectedAppMode | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const role = params.get('role');
    if (role === 'survivor' || role === 'rescuer') {
      saveSelectedAppMode(role);
      return role;
    }
    return loadSelectedAppMode();
  } catch {
    return loadSelectedAppMode();
  }
}

export default function App() {
  const [selectedApp, setSelectedApp] = useState<SelectedAppMode | null>(() => getInitialAppMode());
  const [activeRescuerId, setActiveRescuerId] = useState<string>(() => loadActiveRescuerId());
  const [darkMode, setDarkMode] = useState(false);
  const [batterySaver, setBatterySaver] = useState<boolean>(() => readBatteryMode());
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [selectedBeaconId, setSelectedBeaconId] = useState<string | null>(() => loadActiveBeaconId());
  const [emergencyProfile, setEmergencyProfile] = useState<EmergencyProfile>(() => loadEmergencyProfileSync());
  const [rescuerProfile, setRescuerProfile] = useState<RescuerProfile>(() => loadRescuerProfileSync());
  const relayedMeshIdsRef = useRef<Set<string>>(new Set());
  const lastStationSyncRef = useRef<{lat: number; lng: number} | null>(null);

  const {isOnline, simulatedBlackout, setSimulatedBlackout} = useOnlineStatus();
  const network = useRescueNetwork(isOnline);
  const gps = useOfflineGps(batterySaver);
  const firebaseAuth = useFirebaseAuth();

  const relayMeshPacketToServer = useCallback(
    async (pkt: MeshPeerPacket) => {
      if (!isOnline || relayedMeshIdsRef.current.has(pkt.packetId)) return;
      relayedMeshIdsRef.current.add(pkt.packetId);
      await network.transmitSatelliteBurst({
        hexFrame: pkt.hexFrame,
        callsign: pkt.callsign,
        reporterName: `Mesh Relay (${pkt.senderPeerId})`,
        vesselOrLocation: `Peer Mesh Hop ${pkt.hops}`,
        notes: pkt.iceSummary ? `Relayed via local peer mesh · ICE: ${pkt.iceSummary}` : 'Relayed via local peer mesh',
        constellation: 'LEO-Burst-A',
      });
    },
    [isOnline, network.transmitSatelliteBurst]
  );

  const mesh = useMeshRelay(isOnline, relayMeshPacketToServer);
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  useEffect(() => {
    void loadEmergencyProfileAsync().then((loaded) => setEmergencyProfile(loaded));
    void loadRescuerProfileAsync().then((loaded) => setRescuerProfile(loaded));
  }, []);

  useEffect(() => {
    if (!isOnline) return;
    const prev = lastStationSyncRef.current;
    const movedKm = prev ? haversineKm(prev.lat, prev.lng, gps.currentFix.lat, gps.currentFix.lng) : Infinity;
    if (prev && movedKm < 1.0 && network.state.stations.length > 0) return;
    lastStationSyncRef.current = {lat: gps.currentFix.lat, lng: gps.currentFix.lng};
    void network.discoverNearbyStations(gps.currentFix.lat, gps.currentFix.lng, 12);
  }, [gps.currentFix.lat, gps.currentFix.lng, isOnline, network]);

  useEffect(() => {
    if (network.state.rescuers.length === 0) {
      return;
    }
    const exists = network.state.rescuers.some((r) => r.id === activeRescuerId);
    if (!exists) {
      const nextId = network.state.rescuers[0].id;
      setActiveRescuerId(nextId);
      saveActiveRescuerId(nextId);
    }
  }, [activeRescuerId, network.state.rescuers]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  useEffect(() => {
    const root = document.documentElement;
    if (batterySaver) {
      root.classList.add('sea-battery-mode');
      root.classList.add('dark');
    } else {
      root.classList.remove('sea-battery-mode');
    }
    try {
      localStorage.setItem(BATTERY_MODE_KEY, String(batterySaver));
    } catch {
      // Ignore storage errors
    }
  }, [batterySaver]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    if (!selectedBeaconId && network.state.beacons.length > 0) {
      setSelectedBeaconId(network.state.beacons[0].id);
    }
  }, [network.state.beacons, selectedBeaconId]);

  const handleSaveProfile = useCallback(async (profile: EmergencyProfile) => {
    setEmergencyProfile(profile);
    await saveEmergencyProfile(profile);
  }, []);

  const handleSaveRescuerProfile = useCallback(async (profile: RescuerProfile) => {
    setRescuerProfile(profile);
    await saveRescuerProfile(profile);
  }, []);

  const handleSelectBeacon = (id: string) => {
    setSelectedBeaconId(id);
    saveActiveBeaconId(id);
  };

  const handleSelectAppMode = (mode: SelectedAppMode | null) => {
    setSelectedApp(mode);
    saveSelectedAppMode(mode);
    try {
      const url = new URL(window.location.href);
      if (mode) url.searchParams.set('role', mode);
      else url.searchParams.delete('role');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // Ignore history restrictions in sandboxed environments
    }
  };

  const handleSelectRescuer = (id: string) => {
    setActiveRescuerId(id);
    saveActiveRescuerId(id);
  };

  const quotaBanner = mapsQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account. Offline Satellite Radar remains active.
      </span>
    </div>
  ) : null;

  if (selectedApp === null) {
    return (
      <LanguageProvider>
        {quotaBanner}
        <SplashScreen
          currentFix={gps.currentFix}
          isOnline={isOnline}
          onEnterApp={handleSelectAppMode}
        />
        <AiVoiceAssistant
          role="survivor"
          isOnline={isOnline}
          currentFix={gps.currentFix}
          batterySaver={batterySaver}
        />
      </LanguageProvider>
    );
  }

  if (selectedApp === 'survivor') {
    return (
      <LanguageProvider>
        {quotaBanner}
        <SurvivorApp
          state={network.state}
          wsStatus={network.wsStatus}
          isOnline={isOnline}
          simulatedBlackout={simulatedBlackout}
          onToggleBlackout={() => setSimulatedBlackout((p) => !p)}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onExitToSplash={() => handleSelectAppMode(null)}
          mapsApiKey={mapsApiKey}
          mapsQuotaExceeded={mapsQuotaExceeded}
          currentFix={gps.currentFix}
          breadcrumbs={gps.breadcrumbs}
          gpsWatching={gps.watching}
          gpsError={gps.gpsError}
          onStartTracking={gps.startTracking}
          onStopTracking={gps.stopTracking}
          onSetManualFix={gps.setManualFix}
          onClearTrack={gps.clearTrack}
          selectedBeaconId={selectedBeaconId}
          onSelectBeacon={handleSelectBeacon}
          onBroadcastBeacon={async (payload) => {
            const res = await network.broadcastBeacon(payload);
            if (firebaseAuth.user?.emailVerified) {
              void firebaseAuth.syncBeaconToCloud(res.beacon);
            }
            return res;
          }}
          onSubmitComplaint={network.submitComplaint}
          onSendMessage={network.sendMessage}
          onAppendBreadcrumbToBeacon={network.appendBreadcrumbToServer}
          onTransmitSatelliteBurst={network.transmitSatelliteBurst}
          onDiscoverStations={network.discoverNearbyStations}
          onRegisterStation={network.registerStation}
          offlineQueue={network.offlineQueue}
          isSyncing={network.isSyncing}
          onSyncNow={network.syncOfflineQueue}
          emergencyProfile={emergencyProfile}
          onSaveProfile={handleSaveProfile}
          meshPeerId={mesh.peerId}
          meshActivePeers={mesh.activePeers}
          meshReceivedPackets={mesh.receivedPackets}
          onBroadcastMeshSos={mesh.broadcastMeshSos}
          onRelayMeshToServer={relayMeshPacketToServer}
          batterySaver={batterySaver}
          onToggleBatterySaver={() => setBatterySaver((b) => !b)}
          firebaseAuth={firebaseAuth}
        />
        <AiVoiceAssistant
          role="survivor"
          isOnline={isOnline}
          currentFix={gps.currentFix}
          batterySaver={batterySaver}
        />
      </LanguageProvider>
    );
  }

  return (
    <LanguageProvider>
      {quotaBanner}
      <RescuerApp
        state={network.state}
        wsStatus={network.wsStatus}
        isOnline={isOnline}
        simulatedBlackout={simulatedBlackout}
        onToggleBlackout={() => setSimulatedBlackout((p) => !p)}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onExitToSplash={() => handleSelectAppMode(null)}
        mapsApiKey={mapsApiKey}
        mapsQuotaExceeded={mapsQuotaExceeded}
        currentFix={gps.currentFix}
        breadcrumbs={gps.breadcrumbs}
        gpsWatching={gps.watching}
        onStartTracking={gps.startTracking}
        onSetManualFix={gps.setManualFix}
        activeRescuerId={activeRescuerId}
        onSelectRescuerId={handleSelectRescuer}
        selectedBeaconId={selectedBeaconId}
        onSelectBeacon={handleSelectBeacon}
        onRegisterRescuer={network.registerRescuer}
        onRegisterStation={network.registerStation}
        onDiscoverStations={network.discoverNearbyStations}
        onAcceptMission={network.acceptMission}
        onAcceptComplaint={network.acceptComplaint}
        onUpdateComplaint={network.updateComplaint}
        onToggleDuty={network.toggleRescuerDuty}
        onAdvanceRescuer={network.advanceRescuer}
        onUpdateBeacon={network.updateBeacon}
        onAcknowledgeDelivery={network.acknowledgeDelivery}
        onSendMessage={network.sendMessage}
        onTransmitSatelliteBurst={network.transmitSatelliteBurst}
        offlineQueue={network.offlineQueue}
        isSyncing={network.isSyncing}
        onSyncNow={network.syncOfflineQueue}
        rescuerProfile={rescuerProfile}
        onSaveRescuerProfile={handleSaveRescuerProfile}
        batterySaver={batterySaver}
        onToggleBatterySaver={() => setBatterySaver((b) => !b)}
        firebaseAuth={firebaseAuth}
        meshPeerId={mesh.peerId}
        meshActivePeers={mesh.activePeers}
        meshReceivedPackets={mesh.receivedPackets}
        onBroadcastMeshSos={mesh.broadcastMeshSos}
        onRelayMeshToServer={relayMeshPacketToServer}
      />
      <AiVoiceAssistant
        role="rescuer"
        isOnline={isOnline}
        currentFix={gps.currentFix}
        batterySaver={batterySaver}
      />
    </LanguageProvider>
  );
}
