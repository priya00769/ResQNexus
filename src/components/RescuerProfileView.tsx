import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Camera,
  CheckCircle2,
  Power,
  Radio,
  Save,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type {RescueStatePayload, RescuerProfile, RescuerUnit} from '../types/rescue.ts';

export const RESCUER_AVATAR_URL =
  '/src/assets/images/avatar_rescuer_animated_1797858718616.jpg';

const VESSEL_TYPE_LABELS: Record<RescuerUnit['unitType'], string> = {
  coast_guard_vessel: 'Coast Guard / Patrol Boat',
  sar_helicopter: 'Marine Rescue Helicopter',
  amphibious_team: 'Fishing Co-op Rescue Boat',
  medical_urban_sar: 'Harbor Medical / Ambulance',
};

interface RescuerProfileViewProps {
  profile: RescuerProfile;
  state: RescueStatePayload;
  activeUnit: RescuerUnit | null;
  offlineQueueCount: number;
  isOnline: boolean;
  currentFix: {lat: number; lng: number};
  onSaveProfile: (profile: RescuerProfile) => Promise<void>;
  onToggleDuty: (rescuerId: string, onDuty: boolean) => Promise<unknown>;
  onRegisterRescuer: (input: {
    callsign: string;
    unitType: RescuerUnit['unitType'];
    agency: string;
    lat: number;
    lng: number;
    speedKnots?: number;
  }) => Promise<{rescuer: RescuerUnit}>;
  onSelectRescuerId: (id: string) => void;
}

export const RescuerProfileView: React.FC<RescuerProfileViewProps> = ({
  profile,
  state,
  activeUnit,
  offlineQueueCount,
  isOnline,
  currentFix,
  onSaveProfile,
  onToggleDuty,
  onRegisterRescuer,
  onSelectRescuerId,
}) => {
  const [draft, setDraft] = useState<RescuerProfile>(profile);
  const [saving, setSaving] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const isOnDuty = activeUnit ? activeUnit.availability !== 'off_duty' : false;

  const stats = useMemo(() => {
    const activeSos = state.beacons.filter((b) => b.status !== 'rescued').length;
    const openComplaints = state.complaints.filter((c) => c.status !== 'resolved').length;
    const rescuedTotal =
      state.beacons.filter((b) => b.status === 'rescued').length +
      state.complaints.filter((c) => c.status === 'resolved').length;
    return {activeSos, openComplaints, rescuedTotal};
  }, [state.beacons, state.complaints]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoError(false);
        setDraft((prev) => ({...prev, photoDataUrl: reader.result as string}));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await onSaveProfile(draft);
      setNotice(
        isOnline
          ? 'Rescuer profile saved locally to this device.'
          : 'Rescuer profile saved offline and ready without internet.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndCheckIn = async () => {
    const callsign = (draft.unitCallsign || activeUnit?.callsign || '').trim().toUpperCase();
    const agency = (draft.agency || activeUnit?.agency || '').trim();
    if (!callsign || !agency) {
      setNotice('Enter your Team Callsign and Agency Name first.');
      return;
    }
    setCheckingIn(true);
    setNotice(null);
    try {
      await onSaveProfile({...draft, unitCallsign: callsign, agency});
      const res = await onRegisterRescuer({
        callsign,
        agency,
        unitType: draft.vesselType,
        lat: currentFix.lat,
        lng: currentFix.lng,
        speedKnots: draft.vesselType === 'sar_helicopter' ? 110 : draft.vesselType === 'coast_guard_vessel' ? 24 : 18,
      });
      onSelectRescuerId(res.rescuer.id);
      setNotice(
        isOnline
          ? `Profile saved and unit ${res.rescuer.callsign} checked in ON DUTY.`
          : `Profile saved and unit ${res.rescuer.callsign} checked in locally (offline). Will sync automatically later.`
      );
    } finally {
      setCheckingIn(false);
    }
  };

  const avatarSrc = draft.photoDataUrl || RESCUER_AVATAR_URL;
  const displayName = draft.fullName.trim() || 'Rescue Team Officer';
  const displayRole = draft.roleTitle.trim() || 'Marine Rescue Officer';
  const displayAgency = draft.agency.trim() || activeUnit?.agency || 'Add agency / harbor group';
  const displayCallsign = draft.unitCallsign.trim() || activeUnit?.callsign || 'No callsign yet';

  return (
    <div className="space-y-6">
      {/* Rescuer Identity Banner */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="relative h-20 w-20 sm:h-24 sm:w-24 shrink-0 rounded-full overflow-hidden border-2 border-sky-500/40 bg-slate-200 dark:bg-slate-800">
              {!photoError ? (
                <img
                  src={avatarSrc}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setPhotoError(true)}
                  className={`h-full w-full object-cover ${!draft.photoDataUrl ? 'scale-110' : ''}`}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-slate-500 dark:text-slate-400">
                  <ShieldCheck className="h-9 w-9" aria-hidden="true" />
                </div>
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="text-xs font-semibold text-sky-700 dark:text-sky-400">
                {displayRole} · {activeUnit ? (isOnDuty ? 'On Duty' : 'Off Duty') : 'Unit Not Checked In'}
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
                {displayName}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {displayCallsign}
                </span>
                <span aria-hidden="true">·</span>
                <span>{displayAgency}</span>
                {draft.badgeOrId.trim() && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">ID {draft.badgeOrId.trim()}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeUnit && (
              <button
                type="button"
                disabled={Boolean(activeUnit.assignedBeaconId)}
                onClick={() => void onToggleDuty(activeUnit.id, !isOnDuty)}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                  isOnDuty
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
                }`}
              >
                <Power className="h-4 w-4" aria-hidden="true" />
                {isOnDuty ? 'On Duty' : 'Go On Duty'}
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              Change Photo
            </button>
            {draft.photoDataUrl && (
              <button
                type="button"
                onClick={() => {
                  setPhotoError(false);
                  setDraft((prev) => ({...prev, photoDataUrl: ''}));
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-red-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Live Duty Overview Strip (real counts only) */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-slate-100 pt-5 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Active SOS Alerts</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {stats.activeSos}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Open Boat Reports</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {stats.openComplaints}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Completed Rescues</div>
            <div className="mt-1 font-display text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {stats.rescuedTotal}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Saved Offline Queue</div>
            <div className="mt-1 font-display text-2xl font-bold text-sky-700 dark:text-sky-400 tabular-nums">
              {offlineQueueCount}
            </div>
          </div>
        </div>
      </section>

      {/* Profile Details Form */}
      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <UserCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Officer &amp; Agency Details
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="rp-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Full Name
                </label>
                <input
                  id="rp-name"
                  type="text"
                  value={draft.fullName}
                  onChange={(e) => setDraft({...draft, fullName: e.target.value})}
                  placeholder="Officer or boat captain name"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="rp-role" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Role / Rank
                </label>
                <input
                  id="rp-role"
                  type="text"
                  value={draft.roleTitle}
                  onChange={(e) => setDraft({...draft, roleTitle: e.target.value})}
                  placeholder="e.g., Boat Coxswain / SAR Lead"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="rp-agency" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Agency / Rescue Group
                </label>
                <input
                  id="rp-agency"
                  type="text"
                  value={draft.agency}
                  onChange={(e) => setDraft({...draft, agency: e.target.value})}
                  placeholder="Coast Guard / Harbor Rescue / Co-op"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="rp-badge" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Badge / License ID (Optional)
                </label>
                <input
                  id="rp-badge"
                  type="text"
                  value={draft.badgeOrId}
                  onChange={(e) => setDraft({...draft, badgeOrId: e.target.value})}
                  placeholder="e.g., CG-AP-409"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label htmlFor="rp-certs" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Training &amp; Medical Skills
              </label>
              <textarea
                id="rp-certs"
                rows={2}
                value={draft.certifications}
                onChange={(e) => setDraft({...draft, certifications: e.target.value})}
                placeholder="e.g., First Aid, CPR, Night Sea Navigation, Rescue Diving"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Right Column: Vessel & Radio Details + Quick Check-In */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <Radio className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Vessel &amp; Radio Setup
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="rp-callsign" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Unit Callsign
                </label>
                <input
                  id="rp-callsign"
                  type="text"
                  value={draft.unitCallsign}
                  onChange={(e) => setDraft({...draft, unitCallsign: e.target.value.toUpperCase()})}
                  placeholder="CG-PATROL-1"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="rp-crew" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Rescue Capacity
                </label>
                <input
                  id="rp-crew"
                  type="number"
                  min={1}
                  max={200}
                  value={draft.crewCapacity}
                  onChange={(e) => setDraft({...draft, crewCapacity: Math.max(1, Number(e.target.value))})}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label htmlFor="rp-type" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Unit / Vessel Type
              </label>
              <select
                id="rp-type"
                value={draft.vesselType}
                onChange={(e) => setDraft({...draft, vesselType: e.target.value as RescuerUnit['unitType']})}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {(Object.keys(VESSEL_TYPE_LABELS) as RescuerUnit['unitType'][]).map((k) => (
                  <option key={k} value={k}>
                    {VESSEL_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="rp-port" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Home Port / Base
                </label>
                <input
                  id="rp-port"
                  type="text"
                  value={draft.homePort}
                  onChange={(e) => setDraft({...draft, homePort: e.target.value})}
                  placeholder="Harbor base"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="rp-radio" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  VHF / Direct Phone
                </label>
                <input
                  id="rp-radio"
                  type="text"
                  value={draft.phoneOrVhf}
                  onChange={(e) => setDraft({...draft, phoneOrVhf: e.target.value})}
                  placeholder="VHF Ch. 16 / Phone"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            {notice && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <span>{notice}</span>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white hover:bg-sky-700 disabled:opacity-60 cursor-pointer transition-colors"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {saving ? 'Saving...' : 'Save Rescuer Profile'}
              </button>
              <button
                type="button"
                disabled={checkingIn}
                onClick={() => void handleSaveAndCheckIn()}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-sky-300 bg-sky-50 px-4 py-2.5 text-xs font-bold text-sky-900 hover:bg-sky-100 disabled:opacity-60 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200 cursor-pointer transition-colors"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {checkingIn
                  ? 'Checking In...'
                  : isOnline
                  ? 'Save & Check In Unit On Duty'
                  : 'Save & Check In Unit (Offline)'}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
