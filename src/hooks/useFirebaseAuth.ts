import {useCallback, useEffect, useState} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  getFirebaseAuth,
  getFirebaseDb,
  googleProvider,
  handleFirestoreError,
  OperationType,
  sanitizeFirestoreId,
  testFirestoreConnection,
} from '../lib/firebase.ts';
import type {DistressBeacon, EmergencyProfile} from '../types/rescue.ts';

export interface CloudUserProfile {
  uid: string;
  displayName: string;
  role: 'survivor' | 'responder' | 'admin';
  requestedRole: 'survivor' | 'responder';
  callsign?: string;
  agency?: string;
}

export interface VerifiedResponderBadge {
  uid: string;
  agency: string;
  callsign: string;
  badgeId: string;
  active: boolean;
}

export interface ResponderApplicationDoc {
  appId: string;
  applicantUid: string;
  displayName: string;
  agency: string;
  callsign: string;
  badgeId: string;
  vesselOrUnit?: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedByUid?: string;
  reviewNote?: string;
}

export interface AiTriageResult {
  priority: 'P1' | 'P2' | 'P3' | 'P4';
  severityScore: number;
  category: string;
  recommendedAssets: string[];
  urgencyMinutes: number;
  safetyAdvice: string;
  rationale: string;
}

export function useFirebaseAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<CloudUserProfile | null>(null);
  const [verifiedBadge, setVerifiedBadge] = useState<VerifiedResponderBadge | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [dbStatus, setDbStatus] = useState<'checking' | 'connected' | 'offline' | 'error'>('checking');
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingApplications, setPendingApplications] = useState<ResponderApplicationDoc[]>([]);
  const [myApplication, setMyApplication] = useState<ResponderApplicationDoc | null>(null);

  const loadAccountState = useCallback(async (u: User) => {
    const db = getFirebaseDb();
    const userRef = doc(db, 'users', u.uid);

    let loadedProfile: CloudUserProfile | null = null;
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const d = snap.data();
        loadedProfile = {
          uid: u.uid,
          displayName: String(d.displayName || u.displayName || 'Field User'),
          role: (d.role === 'admin' || d.role === 'responder' ? d.role : 'survivor'),
          requestedRole: d.requestedRole === 'responder' ? 'responder' : 'survivor',
          callsign: typeof d.callsign === 'string' ? d.callsign : undefined,
          agency: typeof d.agency === 'string' ? d.agency : undefined,
        };
      } else if (u.emailVerified) {
        const newDoc = {
          uid: u.uid,
          displayName: (u.displayName || u.email?.split('@')[0] || 'Field User').slice(0, 80),
          role: 'survivor' as const,
          requestedRole: 'survivor' as const,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, newDoc);
        loadedProfile = {
          uid: u.uid,
          displayName: newDoc.displayName,
          role: 'survivor',
          requestedRole: 'survivor',
        };
      }
      setProfile(loadedProfile);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${u.uid}`);
    }

    // Check admin status
    let adminFlag = Boolean(u.emailVerified && u.email === BOOTSTRAPPED_ADMIN_EMAIL);
    if (!adminFlag) {
      try {
        const adminSnap = await getDoc(doc(db, 'admins', u.uid));
        adminFlag = adminSnap.exists();
      } catch {
        // Non-admins cleanly get false
      }
    }
    setIsAdmin(adminFlag);

    // Check verified responder status
    try {
      const badgeSnap = await getDoc(doc(db, 'verifiedResponders', u.uid));
      if (badgeSnap.exists() && badgeSnap.data().active === true) {
        const bd = badgeSnap.data();
        setVerifiedBadge({
          uid: u.uid,
          agency: String(bd.agency || ''),
          callsign: String(bd.callsign || ''),
          badgeId: String(bd.badgeId || ''),
          active: true,
        });
      } else {
        setVerifiedBadge(null);
      }
    } catch {
      setVerifiedBadge(null);
    }

    // Load user's own responder application
    try {
      const myQ = query(
        collection(db, 'responderApplications'),
        where('applicantUid', '==', u.uid)
      );
      const mySnap = await getDocs(myQ);
      const docs = mySnap.docs.map((d) => d.data() as ResponderApplicationDoc);
      setMyApplication(docs[0] ?? null);
    } catch {
      setMyApplication(null);
    }

    // Admins see pending verification applications
    if (adminFlag) {
      try {
        const adminQ = query(
          collection(db, 'responderApplications'),
          where('status', '==', 'pending')
        );
        const snap = await getDocs(adminQ);
        setPendingApplications(snap.docs.map((d) => d.data() as ResponderApplicationDoc));
      } catch {
        setPendingApplications([]);
      }
    } else {
      setPendingApplications([]);
    }
  }, []);

  useEffect(() => {
    void testFirestoreConnection().then((res) => {
      if (res.ok) setDbStatus('connected');
      else if (res.offline) setDbStatus('offline');
      else setDbStatus('error');
    });

    const auth = getFirebaseAuth();
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        void loadAccountState(u);
      } else {
        setProfile(null);
        setVerifiedBadge(null);
        setIsAdmin(false);
        setMyApplication(null);
        setPendingApplications([]);
      }
    });
    return () => unsub();
  }, [loadAccountState]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const auth = getFirebaseAuth();
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setAuthError(msg);
      throw err;
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(getFirebaseAuth());
  }, []);

  const syncPrivateProfile = useCallback(
    async (ice: EmergencyProfile) => {
      if (!user || !user.emailVerified) {
        throw new Error('Sign in with a verified Google account first.');
      }
      const db = getFirebaseDb();
      const ref = doc(db, 'users', user.uid, 'private', 'info');
      try {
        await setDoc(
          ref,
          {
            uid: user.uid,
            email: (user.email || '').slice(0, 160),
            phone: (ice.phone || '').slice(0, 40),
            bloodGroup: (ice.bloodGroup || '').slice(0, 10),
            medicalNotes: (ice.medicalConditions || '').slice(0, 400),
            emergencyContact: (ice.emergencyContact || '').slice(0, 160),
            updatedAt: serverTimestamp(),
          },
          {merge: true}
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/info`);
        throw err;
      }
    },
    [user]
  );

  const submitResponderApplication = useCallback(
    async (input: {
      agency: string;
      callsign: string;
      badgeId: string;
      vesselOrUnit?: string;
      notes?: string;
    }) => {
      if (!user || !user.emailVerified) {
        throw new Error('Sign in with Google first to request responder verification.');
      }
      const db = getFirebaseDb();
      const appId = sanitizeFirestoreId(`app_${user.uid}_${Date.now()}`);
      const ref = doc(db, 'responderApplications', appId);
      const payload = {
        appId,
        applicantUid: user.uid,
        displayName: (profile?.displayName || user.displayName || 'Responder').slice(0, 80),
        agency: input.agency.trim().slice(0, 80),
        callsign: input.callsign.trim().toUpperCase().slice(0, 32),
        badgeId: input.badgeId.trim().slice(0, 48),
        ...(input.vesselOrUnit?.trim() ? {vesselOrUnit: input.vesselOrUnit.trim().slice(0, 80)} : {}),
        ...(input.notes?.trim() ? {notes: input.notes.trim().slice(0, 500)} : {}),
        status: 'pending' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(ref, payload);
        setMyApplication({
          appId,
          applicantUid: user.uid,
          displayName: payload.displayName,
          agency: payload.agency,
          callsign: payload.callsign,
          badgeId: payload.badgeId,
          vesselOrUnit: payload.vesselOrUnit,
          notes: payload.notes,
          status: 'pending',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `responderApplications/${appId}`);
        throw err;
      }
    },
    [profile?.displayName, user]
  );

  const reviewResponderApplication = useCallback(
    async (app: ResponderApplicationDoc, decision: 'approved' | 'rejected', reviewNote = '') => {
      if (!user || !isAdmin) {
        throw new Error('Only authorized administrators can review responder applications.');
      }
      const db = getFirebaseDb();
      const appRef = doc(db, 'responderApplications', app.appId);
      await updateDoc(appRef, {
        status: decision,
        reviewedByUid: user.uid,
        reviewNote: reviewNote.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });

      if (decision === 'approved') {
        const badgeRef = doc(db, 'verifiedResponders', app.applicantUid);
        await setDoc(badgeRef, {
          uid: app.applicantUid,
          agency: app.agency.slice(0, 80),
          callsign: app.callsign.slice(0, 32),
          badgeId: app.badgeId.slice(0, 48),
          verifiedByUid: user.uid,
          active: true,
          verifiedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'users', app.applicantUid), {
          role: 'responder',
          callsign: app.callsign.slice(0, 32),
          agency: app.agency.slice(0, 80),
          updatedAt: serverTimestamp(),
        });
      }

      setPendingApplications((prev) => prev.filter((item) => item.appId !== app.appId));
    },
    [isAdmin, user]
  );

  const syncBeaconToCloud = useCallback(
    async (beacon: DistressBeacon) => {
      if (!user || !user.emailVerified) return {synced: false, reason: 'Not signed in'};
      const db = getFirebaseDb();
      const beaconId = sanitizeFirestoreId(beacon.id);
      const ref = doc(db, 'beacons', beaconId);
      try {
        await setDoc(ref, {
          beaconId,
          ownerUid: user.uid,
          callsign: beacon.callsign.slice(0, 32),
          reporterName: beacon.reporterName.slice(0, 80),
          hazard: beacon.hazard,
          severity: beacon.severity,
          status: beacon.status === 'rescued' ? 'active' : beacon.status,
          lat: beacon.lat,
          lng: beacon.lng,
          peopleCount: Math.max(1, Math.min(500, beacon.peopleCount)),
          batteryPct: Math.max(0, Math.min(100, beacon.batteryPct)),
          vesselOrLocation: beacon.vesselOrLocation.slice(0, 140),
          notes: beacon.notes.slice(0, 500),
          channel: beacon.channel,
          ...(beacon.satelliteHexFrame ? {satelliteHexFrame: beacon.satelliteHexFrame.slice(0, 128)} : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return {synced: true};
      } catch (err) {
        const info = handleFirestoreError(err, OperationType.CREATE, `beacons/${beaconId}`);
        return {synced: false, reason: info.error};
      }
    },
    [user]
  );

  const saveTriageToCloud = useCallback(
    async (beaconIdRaw: string, triage: AiTriageResult) => {
      if (!user || !user.emailVerified) return false;
      const db = getFirebaseDb();
      const beaconId = sanitizeFirestoreId(beaconIdRaw);
      try {
        await setDoc(doc(db, 'beacons', beaconId, 'triage', 'latest'), {
          beaconId,
          ownerUid: user.uid,
          priority: triage.priority,
          severityScore: Math.max(0, Math.min(100, Math.round(triage.severityScore))),
          category: triage.category.slice(0, 80),
          recommendedAssets: triage.recommendedAssets.slice(0, 8),
          urgencyMinutes: Math.max(1, Math.min(1440, Math.round(triage.urgencyMinutes))),
          safetyAdvice: triage.safetyAdvice.slice(0, 600),
          rationale: triage.rationale.slice(0, 600),
          analyzedAt: serverTimestamp(),
        });
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `beacons/${beaconId}/triage/latest`);
        return false;
      }
    },
    [user]
  );

  return {
    user,
    authReady,
    profile,
    verifiedBadge,
    isAdmin,
    isVerifiedResponder: isAdmin || Boolean(verifiedBadge?.active),
    dbStatus,
    authError,
    myApplication,
    pendingApplications,
    signInWithGoogle,
    signOutUser,
    syncPrivateProfile,
    submitResponderApplication,
    reviewResponderApplication,
    syncBeaconToCloud,
    saveTriageToCloud,
    refreshAccount: () => (user ? loadAccountState(user) : Promise.resolve()),
  };
}
