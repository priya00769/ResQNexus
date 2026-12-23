import type {EmergencyProfile, GpsBreadcrumb, RescuerProfile} from '../types/rescue.ts';

const DB_NAME = 'beaconlink-offline-db';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const PROFILE_FALLBACK_KEY = 'beaconlink.iceProfile.v1';
const RESCUER_PROFILE_FALLBACK_KEY = 'beaconlink.rescuerProfile.v1';

const DEFAULT_PROFILE: EmergencyProfile = {
  fullName: '',
  bloodGroup: 'O+',
  medicalConditions: '',
  emergencyContact: '',
  phone: '',
  homeHarbor: '',
  boatName: '',
  crewSize: 4,
  vesselMmsi: '',
  hullColor: 'White / Blue',
  lifeRaftCapacity: 6,
  photoDataUrl: '',
};

const DEFAULT_RESCUER_PROFILE: RescuerProfile = {
  fullName: '',
  roleTitle: 'Marine Rescue Officer',
  badgeOrId: '',
  agency: '',
  unitCallsign: '',
  vesselType: 'coast_guard_vessel',
  homePort: '',
  phoneOrVhf: 'VHF Ch. 16',
  emergencyRadio: '1554 / VHF Ch. 16',
  certifications: '',
  crewCapacity: 6,
  photoDataUrl: '',
};

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const store = tx.objectStore(STORE_KV);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function saveBreadcrumbsIdb(crumbs: GpsBreadcrumb[]): Promise<void> {
  await idbSet('gps_breadcrumbs', crumbs.slice(-1000));
}

export async function loadBreadcrumbsIdb(): Promise<GpsBreadcrumb[] | null> {
  return idbGet<GpsBreadcrumb[]>('gps_breadcrumbs');
}

export async function saveEmergencyProfile(profile: EmergencyProfile): Promise<void> {
  try {
    localStorage.setItem(PROFILE_FALLBACK_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
  await idbSet('emergency_profile', profile);
}

export function loadEmergencyProfileSync(): EmergencyProfile {
  try {
    const raw = localStorage.getItem(PROFILE_FALLBACK_KEY);
    if (raw) return {...DEFAULT_PROFILE, ...(JSON.parse(raw) as Partial<EmergencyProfile>)};
  } catch {
    // Fallback
  }
  return DEFAULT_PROFILE;
}

export async function loadEmergencyProfileAsync(): Promise<EmergencyProfile> {
  const fromIdb = await idbGet<EmergencyProfile>('emergency_profile');
  if (fromIdb) return {...DEFAULT_PROFILE, ...fromIdb};
  return loadEmergencyProfileSync();
}

export async function saveRescuerProfile(profile: RescuerProfile): Promise<void> {
  try {
    localStorage.setItem(RESCUER_PROFILE_FALLBACK_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
  await idbSet('rescuer_profile', profile);
}

export function loadRescuerProfileSync(): RescuerProfile {
  try {
    const raw = localStorage.getItem(RESCUER_PROFILE_FALLBACK_KEY);
    if (raw) return {...DEFAULT_RESCUER_PROFILE, ...(JSON.parse(raw) as Partial<RescuerProfile>)};
  } catch {
    // Fallback
  }
  return DEFAULT_RESCUER_PROFILE;
}

export async function loadRescuerProfileAsync(): Promise<RescuerProfile> {
  const fromIdb = await idbGet<RescuerProfile>('rescuer_profile');
  if (fromIdb) return {...DEFAULT_RESCUER_PROFILE, ...fromIdb};
  return loadRescuerProfileSync();
}
