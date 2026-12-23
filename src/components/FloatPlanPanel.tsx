import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, CheckCircle2, Clock, Copy, Check, Send} from 'lucide-react';
import {formatCoord} from '../lib/geoSat.ts';
import {useLanguage} from '../lib/i18n.ts';
import type {CurrentFix} from '../hooks/useOfflineGps.ts';
import type {ComplaintCategory, ComplaintRecord, EmergencyProfile} from '../types/rescue.ts';

const FLOAT_PLAN_KEY = 'resqnexus.floatPlan.v1';

interface FloatPlanRecord {
  departureHarbor: string;
  fishingZone: string;
  boatName: string;
  crewCount: number;
  shoreContact: string;
  startedAtIso: string;
  dueBackAtIso: string;
  status: 'active' | 'safe';
}

function readPlan(): FloatPlanRecord | null {
  try {
    const raw = localStorage.getItem(FLOAT_PLAN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FloatPlanRecord;
    return parsed?.dueBackAtIso ? parsed : null;
  } catch {
    return null;
  }
}

function savePlan(plan: FloatPlanRecord | null): void {
  try {
    if (!plan) localStorage.removeItem(FLOAT_PLAN_KEY);
    else localStorage.setItem(FLOAT_PLAN_KEY, JSON.stringify(plan));
  } catch {
    // Ignore storage issues
  }
}

interface FloatPlanPanelProps {
  currentFix: CurrentFix;
  emergencyProfile: EmergencyProfile;
  isOnline: boolean;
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
    description: string;
  }) => Promise<{complaint: ComplaintRecord; queued: boolean}>;
}

export const FloatPlanPanel: React.FC<FloatPlanPanelProps> = ({
  currentFix,
  emergencyProfile,
  isOnline,
  onSubmitComplaint,
}) => {
  const {t} = useLanguage();
  const [plan, setPlan] = useState<FloatPlanRecord | null>(() => readPlan());
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [harbor, setHarbor] = useState(emergencyProfile.homeHarbor || '');
  const [zone, setZone] = useState('');
  const [boatName, setBoatName] = useState(emergencyProfile.boatName || '');
  const [crew, setCrew] = useState(emergencyProfile.crewSize ?? 4);
  const [contact, setContact] = useState(emergencyProfile.emergencyContact || '');
  const [hoursOut, setHoursOut] = useState(8);

  const [copied, setCopied] = useState(false);
  const [alertSentMsg, setAlertSentMsg] = useState<string | null>(null);
  const [sendingAlert, setSendingAlert] = useState(false);

  useEffect(() => {
    if (!plan || plan.status !== 'active') return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [plan]);

  const timeRemainingMs = useMemo(() => {
    if (!plan || plan.status !== 'active') return 0;
    return new Date(plan.dueBackAtIso).getTime() - nowMs;
  }, [nowMs, plan]);

  const isOverdue = Boolean(plan && plan.status === 'active' && timeRemainingMs <= 0);

  const countdownLabel = useMemo(() => {
    const abs = Math.abs(timeRemainingMs);
    const hrs = Math.floor(abs / 3600000);
    const mins = Math.floor((abs % 3600000) / 60000);
    const secs = Math.floor((abs % 60000) / 1000);
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }, [timeRemainingMs]);

  const handleStartTrip = (e: React.FormEvent) => {
    e.preventDefault();
    const now = Date.now();
    const next: FloatPlanRecord = {
      departureHarbor: harbor.trim() || 'Home Harbor',
      fishingZone: zone.trim() || 'Offshore Fishing Zone',
      boatName: boatName.trim() || 'Fishing Boat',
      crewCount: Math.max(1, crew),
      shoreContact: contact.trim(),
      startedAtIso: new Date(now).toISOString(),
      dueBackAtIso: new Date(now + hoursOut * 3600000).toISOString(),
      status: 'active',
    };
    setPlan(next);
    savePlan(next);
    setAlertSentMsg(null);
  };

  const handleMarkSafe = () => {
    if (!plan) return;
    const next: FloatPlanRecord = {...plan, status: 'safe'};
    setPlan(next);
    savePlan(next);
    setAlertSentMsg('Marked safe! Your trip timer is stopped.');
  };

  const handleClearPlan = () => {
    setPlan(null);
    savePlan(null);
    setAlertSentMsg(null);
  };

  const buildShareText = () => {
    if (!plan) return '';
    return [
      `RESQNEXUS FLOAT PLAN${isOverdue ? ' [OVERDUE ALERT]' : ''}`,
      `Boat: ${plan.boatName} (${plan.crewCount} crew)`,
      `From: ${plan.departureHarbor} -> ${plan.fishingZone}`,
      `Expected Return: ${new Date(plan.dueBackAtIso).toLocaleString()}`,
      `Last GPS: ${currentFix.lat.toFixed(5)}, ${currentFix.lng.toFixed(5)}`,
      plan.shoreContact ? `Shore Contact: ${plan.shoreContact}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSendOverdueAlert = async () => {
    if (!plan) return;
    setSendingAlert(true);
    try {
      const res = await onSubmitComplaint({
        title: `Overdue Boat: ${plan.boatName}`,
        category: 'maritime_hazard',
        severity: 'critical',
        reporterName: emergencyProfile.fullName || plan.boatName,
        contactInfo: plan.shoreContact || emergencyProfile.phone,
        locationText: `${plan.fishingZone} (from ${plan.departureHarbor})`,
        lat: currentFix.lat,
        lng: currentFix.lng,
        peopleCount: plan.crewCount,
        description: `Float plan overdue. Departed ${new Date(plan.startedAtIso).toLocaleString()}, expected back ${new Date(plan.dueBackAtIso).toLocaleString()}. Last GPS attached automatically.`,
      });
      setAlertSentMsg(
        res.queued
          ? 'Overdue alert saved offline and queued to send automatically when signal returns.'
          : 'Overdue alert sent live to the Rescuer App with your GPS location.'
      );
    } finally {
      setSendingAlert(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
        <div className="border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {t.floatPlan} &amp; Return Timer
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Save your trip before sailing so family and rescuers know where you went and when you should return.
          </p>
        </div>

        <form onSubmit={handleStartTrip} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="fp-harbor" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Departure Harbor
              </label>
              <input
                id="fp-harbor"
                type="text"
                required
                value={harbor}
                onChange={(e) => setHarbor(e.target.value)}
                placeholder="e.g., Kakinada Harbor"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="fp-zone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Fishing Zone / Direction
              </label>
              <input
                id="fp-zone"
                type="text"
                required
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                placeholder="e.g., 14 nm East-Northeast"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label htmlFor="fp-boat" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Boat Name
              </label>
              <input
                id="fp-boat"
                type="text"
                value={boatName}
                onChange={(e) => setBoatName(e.target.value)}
                placeholder="Boat name"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="fp-crew" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Crew Count
              </label>
              <input
                id="fp-crew"
                type="number"
                min={1}
                max={100}
                value={crew}
                onChange={(e) => setCrew(Math.max(1, Number(e.target.value)))}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="fp-contact" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Family Contact
              </label>
              <input
                id="fp-contact"
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Phone number"
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Expected Return In
            </span>
            <div className="flex flex-wrap gap-2">
              {[4, 8, 12, 24, 36].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHoursOut(h)}
                  className={`min-h-[40px] rounded-xl px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                    hoursOut === h
                      ? 'bg-sky-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  +{h} hrs
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[46px] rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-sky-700 cursor-pointer"
          >
            {t.startTrip}
          </button>
        </form>
      </div>

      {/* Live Countdown & Overdue Action Card */}
      <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
        {!plan ? (
          <div className="py-10 text-center space-y-2">
            <Clock className="h-8 w-8 mx-auto text-slate-400" aria-hidden="true" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">No Active Trip Timer</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Start a float plan on the left before leaving harbor. The timer stays saved on your phone even offline.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-xs font-bold uppercase ${
                  plan.status === 'safe'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : isOverdue
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-sky-600 dark:text-sky-400'
                }`}
              >
                {plan.status === 'safe' ? 'Returned Safe' : isOverdue ? 'Overdue Alert' : 'At Sea — Timer Active'}
              </span>
              <button
                type="button"
                onClick={handleClearPlan}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Clear
              </button>
            </div>

            <div
              className={`rounded-2xl border p-5 text-center ${
                isOverdue
                  ? 'border-red-300 bg-red-50 dark:border-red-900/70 dark:bg-red-950/40'
                  : plan.status === 'safe'
                  ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/30'
                  : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950'
              }`}
            >
              <div className="text-xs text-slate-600 dark:text-slate-400">
                {plan.status === 'safe'
                  ? 'Trip Completed Safely'
                  : isOverdue
                  ? 'Overdue By'
                  : 'Time Until Expected Return'}
              </div>
              <div
                className={`mt-1 font-mono text-4xl font-extrabold tabular-nums ${
                  isOverdue ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'
                }`}
              >
                {plan.status === 'safe' ? 'SAFE' : countdownLabel}
              </div>
              <div className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                {plan.boatName} · {plan.crewCount} crew · {plan.departureHarbor} → {plan.fishingZone}
              </div>
            </div>

            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              Due back: {new Date(plan.dueBackAtIso).toLocaleString()} · GPS {formatCoord(currentFix.lat, 'lat')} {formatCoord(currentFix.lng, 'lng')}
            </div>

            {alertSentMsg && (
              <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                {alertSentMsg}
              </div>
            )}

            <div className="flex flex-wrap gap-2.5">
              {plan.status === 'active' && (
                <button
                  type="button"
                  onClick={handleMarkSafe}
                  className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {t.backSafe}
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied!' : 'Copy Family Msg'}
              </button>
            </div>

            {plan.status === 'active' && (
              <button
                type="button"
                disabled={sendingAlert}
                onClick={() => void handleSendOverdueAlert()}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
              >
                {isOverdue ? <AlertTriangle className="h-4 w-4" /> : <Send className="h-4 w-4" />}
                {sendingAlert
                  ? 'Sending Alert...'
                  : isOnline
                  ? t.overdueAlert
                  : `${t.overdueAlert} (Offline Queue)`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
