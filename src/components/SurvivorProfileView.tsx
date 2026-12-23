import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Anchor,
  Camera,
  CheckCircle2,
  HeartPulse,
  Phone,
  Save,
  Trash2,
  User,
} from 'lucide-react';
import type {EmergencyProfile} from '../types/rescue.ts';
import {formatIceSummary} from './MeshAndProfilePanel.tsx';

export const FISHERMAN_AVATAR_URL =
  '/src/assets/images/avatar_fisherman_animated_1797858719247.jpg';

interface SurvivorProfileViewProps {
  profile: EmergencyProfile;
  isOnline: boolean;
  onSaveProfile: (profile: EmergencyProfile) => Promise<void>;
}

export const SurvivorProfileView: React.FC<SurvivorProfileViewProps> = ({
  profile,
  isOnline,
  onSaveProfile,
}) => {
  const [draft, setDraft] = useState<EmergencyProfile>(profile);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const iceSummary = useMemo(() => formatIceSummary(draft), [draft]);

  const completionPct = useMemo(() => {
    const checks = [
      Boolean(draft.fullName.trim()),
      Boolean(draft.phone?.trim()),
      Boolean(draft.emergencyContact.trim()),
      Boolean(draft.homeHarbor?.trim()),
      Boolean(draft.boatName?.trim()),
      Boolean(draft.vesselMmsi.trim()),
      Boolean(draft.hullColor.trim()),
      Boolean(draft.bloodGroup.trim()),
    ];
    const done = checks.filter(Boolean).length;
    return Math.round((done / checks.length) * 100);
  }, [draft]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoError(false);
        setDraft((prev) => ({...prev, photoDataUrl: reader.result as string}));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    try {
      await onSaveProfile(draft);
      setSavedNotice(
        isOnline
          ? 'Your profile is saved locally and attached to future SOS alerts and reports.'
          : 'Your profile is saved offline on this device and works without internet.'
      );
    } finally {
      setSaving(false);
    }
  };

  const avatarSrc = draft.photoDataUrl || FISHERMAN_AVATAR_URL;
  const displayName = draft.fullName.trim() || 'Fisherman / Boat Skipper';
  const displayBoat = draft.boatName?.trim() || 'Add your boat name';
  const displayHarbor = draft.homeHarbor?.trim() || 'Add your home harbor';

  return (
    <div className="space-y-6">
      {/* Identity Header Banner */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="relative h-20 w-20 sm:h-24 sm:w-24 shrink-0 rounded-full overflow-hidden border-2 border-red-500/30 bg-slate-200 dark:bg-slate-800">
              {!photoError ? (
                <img
                  src={avatarSrc}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setPhotoError(true)}
                  className={`h-full w-full object-cover ${!draft.photoDataUrl ? 'scale-115' : ''}`}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-slate-500 dark:text-slate-400">
                  <User className="h-9 w-9" aria-hidden="true" />
                </div>
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="text-xs font-semibold text-red-600 dark:text-red-400">
                Fisherman &amp; Survivor Profile
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
                {displayName}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span>{displayBoat}</span>
                <span aria-hidden="true">·</span>
                <span>{displayHarbor}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-200">
                  Blood {draft.bloodGroup || 'Not set'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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

        {/* Profile completeness line */}
        <div className="mt-6 border-t border-slate-100 pt-4 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600 dark:text-slate-400">
              Emergency Readiness Profile
            </span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              {completionPct}% complete
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-red-600 transition-all duration-200"
              style={{width: `${completionPct}%`}}
            />
          </div>
        </div>
      </section>

      {/* Profile Form */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Personal & Shore Contact */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <Phone className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Personal &amp; Family Contact
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sp-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Full Name / Skipper
                </label>
                <input
                  id="sp-name"
                  type="text"
                  value={draft.fullName}
                  onChange={(e) => setDraft({...draft, fullName: e.target.value})}
                  placeholder="Your full name"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="sp-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  My Mobile / VHF Callsign
                </label>
                <input
                  id="sp-phone"
                  type="text"
                  value={draft.phone ?? ''}
                  onChange={(e) => setDraft({...draft, phone: e.target.value})}
                  placeholder="Phone number or radio ID"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sp-ice" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Family / Shore Contact
                </label>
                <input
                  id="sp-ice"
                  type="text"
                  value={draft.emergencyContact}
                  onChange={(e) => setDraft({...draft, emergencyContact: e.target.value})}
                  placeholder="Family phone or Harbor Master"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="sp-harbor" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Home Harbor / Coastal Village
                </label>
                <input
                  id="sp-harbor"
                  type="text"
                  value={draft.homeHarbor ?? ''}
                  onChange={(e) => setDraft({...draft, homeHarbor: e.target.value})}
                  placeholder="e.g., Kakinada Fishing Harbor"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Boat & Safety Details */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <Anchor className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Boat &amp; Safety Details
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sp-boat" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Boat Name / Registration
                </label>
                <input
                  id="sp-boat"
                  type="text"
                  value={draft.boatName ?? ''}
                  onChange={(e) => setDraft({...draft, boatName: e.target.value})}
                  placeholder="e.g., Sri Lakshmi · IND-AP-12"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="sp-mmsi" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Vessel MMSI (Optional)
                </label>
                <input
                  id="sp-mmsi"
                  type="text"
                  value={draft.vesselMmsi}
                  onChange={(e) => setDraft({...draft, vesselMmsi: e.target.value})}
                  placeholder="e.g., 419002481"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="sp-hull" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Boat Hull Color
                </label>
                <input
                  id="sp-hull"
                  type="text"
                  value={draft.hullColor}
                  onChange={(e) => setDraft({...draft, hullColor: e.target.value})}
                  placeholder="White / Blue"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="sp-crew" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Usual Crew Size
                </label>
                <input
                  id="sp-crew"
                  type="number"
                  min={1}
                  max={100}
                  value={draft.crewSize ?? 4}
                  onChange={(e) => setDraft({...draft, crewSize: Math.max(1, Number(e.target.value))})}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="sp-raft" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Life Raft / Vest Count
                </label>
                <input
                  id="sp-raft"
                  type="number"
                  min={0}
                  max={100}
                  value={draft.lifeRaftCapacity}
                  onChange={(e) =>
                    setDraft({...draft, lifeRaftCapacity: Math.max(0, Number(e.target.value))})
                  }
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Medical ICE + Live Preview */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <HeartPulse className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Medical Emergency Info
              </h2>
            </div>

            <div>
              <label htmlFor="sp-blood" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Blood Group
              </label>
              <select
                id="sp-blood"
                value={draft.bloodGroup}
                onChange={(e) => setDraft({...draft, bloodGroup: e.target.value})}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sp-med" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Allergies / Health Notes
              </label>
              <textarea
                id="sp-med"
                rows={3}
                value={draft.medicalConditions}
                onChange={(e) => setDraft({...draft, medicalConditions: e.target.value})}
                placeholder="e.g., Diabetes, penicillin allergy, or None"
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Shared Automatically With Every SOS &amp; Report
              </div>
              <p className="text-xs font-mono leading-relaxed text-slate-900 dark:text-slate-200">
                {iceSummary || 'Fill in your name, boat, and family contact above.'}
              </p>
            </div>

            {savedNotice && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <span>{savedNotice}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer transition-colors"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Saving...' : 'Save My Profile Offline'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
