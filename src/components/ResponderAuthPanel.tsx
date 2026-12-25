import React, {useState} from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  Cloud,
  KeyRound,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type {
  CloudUserProfile,
  ResponderApplicationDoc,
  VerifiedResponderBadge,
} from '../hooks/useFirebaseAuth.ts';
import type {User} from 'firebase/auth';
import type {EmergencyProfile} from '../types/rescue.ts';

interface ResponderAuthPanelProps {
  mode: 'survivor' | 'rescuer';
  user: User | null;
  authReady: boolean;
  profile: CloudUserProfile | null;
  verifiedBadge: VerifiedResponderBadge | null;
  isAdmin: boolean;
  dbStatus: 'checking' | 'connected' | 'offline' | 'error';
  authError: string | null;
  myApplication: ResponderApplicationDoc | null;
  pendingApplications: ResponderApplicationDoc[];
  emergencyProfile?: EmergencyProfile;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSyncPrivateProfile?: (ice: EmergencyProfile) => Promise<void>;
  onSubmitApplication: (input: {
    agency: string;
    callsign: string;
    badgeId: string;
    vesselOrUnit?: string;
    notes?: string;
  }) => Promise<void>;
  onReviewApplication: (
    app: ResponderApplicationDoc,
    decision: 'approved' | 'rejected',
    reviewNote?: string
  ) => Promise<void>;
}

export const ResponderAuthPanel: React.FC<ResponderAuthPanelProps> = ({
  mode,
  user,
  authReady,
  profile,
  verifiedBadge,
  isAdmin,
  dbStatus,
  authError,
  myApplication,
  pendingApplications,
  emergencyProfile,
  onSignIn,
  onSignOut,
  onSyncPrivateProfile,
  onSubmitApplication,
  onReviewApplication,
}) => {
  const [agency, setAgency] = useState('');
  const [callsign, setCallsign] = useState('');
  const [badgeId, setBadgeId] = useState('');
  const [vesselOrUnit, setVesselOrUnit] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{kind: 'ok' | 'err'; text: string} | null>(null);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agency.trim() || !callsign.trim() || !badgeId.trim()) return;
    setBusy('apply');
    setFeedback(null);
    try {
      await onSubmitApplication({
        agency,
        callsign,
        badgeId,
        vesselOrUnit,
        notes,
      });
      setFeedback({
        kind: 'ok',
        text: 'Verification request submitted to Firestore. An authorized administrator will review your badge credentials.',
      });
      setAgency('');
      setCallsign('');
      setBadgeId('');
      setVesselOrUnit('');
      setNotes('');
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to submit verification request.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleSyncIce = async () => {
    if (!emergencyProfile || !onSyncPrivateProfile) return;
    setBusy('ice');
    setFeedback(null);
    try {
      await onSyncPrivateProfile(emergencyProfile);
      setFeedback({
        kind: 'ok',
        text: 'Private ICE medical info encrypted and synced to your owner-only Firestore vault.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to sync private ICE profile.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleReview = async (app: ResponderApplicationDoc, decision: 'approved' | 'rejected') => {
    setBusy(app.appId);
    setFeedback(null);
    try {
      await onReviewApplication(
        app,
        decision,
        decision === 'approved' ? 'Verified via admin portal' : 'Could not confirm credentials'
      );
      setFeedback({
        kind: 'ok',
        text: `${app.callsign} (${app.agency}) ${decision}.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Review action failed.',
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <Cloud className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Verified Responder Auth &amp; Cloud Database
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Backed by Firebase Firestore &amp; Google Sign-In with role-based access control. Private medical details stay strictly isolated under your own account ID.
            </p>
          </div>
          <span
            className={`text-xs font-mono font-bold uppercase ${
              dbStatus === 'connected'
                ? 'text-emerald-700 dark:text-emerald-400'
                : dbStatus === 'offline'
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-slate-500'
            }`}
          >
            Cloud DB: {dbStatus === 'connected' ? 'Ready' : dbStatus === 'offline' ? 'Offline Queue' : dbStatus}
          </span>
        </div>

        {(authError || feedback) && (
          <div
            role="status"
            className={`rounded-lg border px-4 py-2.5 text-xs ${
              feedback?.kind === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
            }`}
          >
            {feedback?.text || authError}
          </div>
        )}

        {!authReady ? (
          <p className="text-xs text-slate-500">Checking account session...</p>
        ) : !user ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="space-y-1">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Sign in to enable Cloud Backup &amp; Verified Roles
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Use your Google account. Emergency SOS still works locally offline without signing in.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700 cursor-pointer whitespace-nowrap"
            >
              <KeyRound className="h-4 w-4" />
              Sign In with Google
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {profile?.displayName || user.displayName || user.email}
                  </span>
                  {isAdmin && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-purple-700 dark:text-purple-400">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      ADMIN
                    </span>
                  )}
                  {verifiedBadge && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      VERIFIED ({verifiedBadge.callsign})
                    </span>
                  )}
                  {!isAdmin && !verifiedBadge && (
                    <span className="text-xs font-semibold text-slate-500 uppercase">
                      Role: {profile?.role || 'survivor'}
                    </span>
                  )}
                </div>
                <div className="font-mono text-[11px] text-slate-500">
                  {user.email} · {user.emailVerified ? 'Verified email' : 'Unverified email'} · UID {user.uid.slice(0, 10)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {mode === 'survivor' && emergencyProfile && onSyncPrivateProfile && (
                  <button
                    type="button"
                    disabled={busy === 'ice'}
                    onClick={() => void handleSyncIce()}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 cursor-pointer"
                  >
                    <Cloud className="h-3.5 w-3.5" />
                    {busy === 'ice' ? 'Syncing...' : 'Backup Private ICE'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            </div>

            {/* Verified Responder Application Form */}
            {!verifiedBadge && !isAdmin && (
              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 space-y-3">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Apply for Official Verified Responder Authorization
                  </h3>
                </div>
                {myApplication ? (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <strong>Application {myApplication.status.toUpperCase()}:</strong> {myApplication.callsign} ·{' '}
                      {myApplication.agency} (Badge {myApplication.badgeId}).
                      {myApplication.reviewNote ? ` Note: ${myApplication.reviewNote}` : ''}
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleApply} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Agency</label>
                      <input
                        type="text"
                        required
                        value={agency}
                        onChange={(e) => setAgency(e.target.value)}
                        placeholder="Coast Guard / Marine Police"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Callsign</label>
                      <input
                        type="text"
                        required
                        value={callsign}
                        onChange={(e) => setCallsign(e.target.value)}
                        placeholder="CG-EAST-12"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Badge / License ID</label>
                      <input
                        type="text"
                        required
                        value={badgeId}
                        onChange={(e) => setBadgeId(e.target.value)}
                        placeholder="IND-CG-4402"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={busy === 'apply'}
                      className="min-h-[38px] rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
                    >
                      {busy === 'apply' ? 'Submitting...' : 'Submit Verification'}
                    </button>
                    <input
                      type="text"
                      value={vesselOrUnit}
                      onChange={(e) => setVesselOrUnit(e.target.value)}
                      placeholder="Vessel / Station name (optional)"
                      className="sm:col-span-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Radio watch / certifications (optional)"
                      className="sm:col-span-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </form>
                )}
              </div>
            )}

            {/* Admin Approval Queue */}
            {isAdmin && (
              <div className="rounded-xl border border-purple-200 bg-purple-50/40 p-4 dark:border-purple-900/50 dark:bg-purple-950/20 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Admin Queue: Pending Responder Verifications ({pendingApplications.length})
                  </h3>
                </div>
                {pendingApplications.length === 0 ? (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    No pending verification applications right now.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {pendingApplications.map((app) => (
                      <div
                        key={app.appId}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="text-xs space-y-0.5">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {app.callsign} · {app.displayName} ({app.agency})
                          </div>
                          <div className="font-mono text-slate-500">
                            Badge: {app.badgeId}
                            {app.vesselOrUnit ? ` · ${app.vesselOrUnit}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy === app.appId}
                            onClick={() => void handleReview(app, 'approved')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busy === app.appId}
                            onClick={() => void handleReview(app, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-800 hover:bg-red-100 cursor-pointer"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
