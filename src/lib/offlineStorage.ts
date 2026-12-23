import type {
  GpsBreadcrumb,
  LiveWeatherPayload,
  OfflineQueuedAction,
  RescueStatePayload,
} from '../types/rescue.ts';

const KEYS = {
  CACHED_STATE: 'beaconlink.cachedState.v1',
  CACHED_WEATHER: 'beaconlink.cachedWeather.v1',
  OFFLINE_QUEUE: 'beaconlink.offlineQueue.v1',
  LOCAL_GPS_LOG: 'beaconlink.localGpsLog.v1',
  ACTIVE_BEACON_ID: 'beaconlink.activeBeaconId.v1',
  ACTIVE_RESCUER_ID: 'beaconlink.activeRescuerId.v1',
  SELECTED_APP_MODE: 'beaconlink.selectedAppMode.v1',
  SURVIVAL_CHECKS: 'beaconlink.survivalChecks.v1',
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors on restricted environments
  }
}

export function loadCachedState(): RescueStatePayload | null {
  return safeRead<RescueStatePayload | null>(KEYS.CACHED_STATE, null);
}

export function saveCachedState(state: RescueStatePayload): void {
  safeWrite(KEYS.CACHED_STATE, state);
}

export function loadOfflineQueue(): OfflineQueuedAction[] {
  return safeRead<OfflineQueuedAction[]>(KEYS.OFFLINE_QUEUE, []);
}

export function saveOfflineQueue(queue: OfflineQueuedAction[]): void {
  safeWrite(KEYS.OFFLINE_QUEUE, queue);
}

export function enqueueOfflineAction(action: OfflineQueuedAction): OfflineQueuedAction[] {
  const current = loadOfflineQueue();
  const next = [...current, action];
  saveOfflineQueue(next);
  return next;
}

export function loadLocalGpsLog(): GpsBreadcrumb[] {
  return safeRead<GpsBreadcrumb[]>(KEYS.LOCAL_GPS_LOG, []);
}

export function saveLocalGpsLog(crumbs: GpsBreadcrumb[]): void {
  safeWrite(KEYS.LOCAL_GPS_LOG, crumbs.slice(-200));
}

export function loadActiveBeaconId(): string | null {
  return safeRead<string | null>(KEYS.ACTIVE_BEACON_ID, null);
}

export function saveActiveBeaconId(id: string | null): void {
  safeWrite(KEYS.ACTIVE_BEACON_ID, id);
}

export function loadSurvivalChecks(): Record<string, boolean> {
  return safeRead<Record<string, boolean>>(KEYS.SURVIVAL_CHECKS, {});
}

export function saveSurvivalChecks(checks: Record<string, boolean>): void {
  safeWrite(KEYS.SURVIVAL_CHECKS, checks);
}

export function loadCachedWeather(): LiveWeatherPayload | null {
  return safeRead<LiveWeatherPayload | null>(KEYS.CACHED_WEATHER, null);
}

export function saveCachedWeather(payload: LiveWeatherPayload): void {
  safeWrite(KEYS.CACHED_WEATHER, payload);
}

export function loadSelectedAppMode(): 'survivor' | 'rescuer' | null {
  const value = safeRead<string | null>(KEYS.SELECTED_APP_MODE, null);
  return value === 'survivor' || value === 'rescuer' ? value : null;
}

export function saveSelectedAppMode(mode: 'survivor' | 'rescuer' | null): void {
  try {
    if (mode === null) {
      localStorage.removeItem(KEYS.SELECTED_APP_MODE);
    } else {
      localStorage.setItem(KEYS.SELECTED_APP_MODE, JSON.stringify(mode));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadActiveRescuerId(): string {
  return safeRead<string>(KEYS.ACTIVE_RESCUER_ID, '');
}

export function saveActiveRescuerId(id: string): void {
  safeWrite(KEYS.ACTIVE_RESCUER_ID, id);
}
