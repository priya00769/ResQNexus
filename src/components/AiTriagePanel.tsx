import React, {useState} from 'react';
import {Activity, AlertTriangle, Clock, ShieldCheck, Sparkles} from 'lucide-react';
import {useLanguage} from '../lib/i18n.ts';
import type {AiTriageResult} from '../hooks/useFirebaseAuth.ts';
import type {ComplaintRecord, DistressBeacon} from '../types/rescue.ts';

interface AiTriagePanelProps {
  beacons: DistressBeacon[];
  complaints: ComplaintRecord[];
  currentFix: {lat: number; lng: number};
  isOnline: boolean;
  onSaveTriage?: (beaconId: string, triage: AiTriageResult) => Promise<boolean>;
}

const PRIORITY_STYLE: Record<AiTriageResult['priority'], string> = {
  P1: 'bg-red-600 text-white',
  P2: 'bg-orange-500 text-white',
  P3: 'bg-amber-400 text-slate-950',
  P4: 'bg-emerald-600 text-white',
};

export const AiTriagePanel: React.FC<AiTriagePanelProps> = ({
  beacons,
  complaints,
  currentFix,
  isOnline,
  onSaveTriage,
}) => {
  const {lang} = useLanguage();
  const [selectedKey, setSelectedKey] = useState('custom');
  const [customNotes, setCustomNotes] = useState('');
  const [customHazard, setCustomHazard] = useState('maritime');
  const [customPeople, setCustomPeople] = useState(4);
  const [windKnots, setWindKnots] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<(AiTriageResult & {modelUsed?: string; cloudSaved?: boolean}) | null>(null);

  const runTriage = async () => {
    setLoading(true);
    setError(null);
    setResult(null);

    let payload: Record<string, unknown> = {
      hazard: customHazard,
      peopleCount: customPeople,
      lat: currentFix.lat,
      lng: currentFix.lng,
      notes: customNotes.trim(),
      windKnots: windKnots ? Number(windKnots) : undefined,
      language: lang,
    };
    let linkedBeaconId: string | null = null;

    if (selectedKey.startsWith('b:')) {
      const b = beacons.find((x) => x.id === selectedKey.slice(2));
      if (b) {
        linkedBeaconId = b.id;
        payload = {
          title: `${b.callsign} (${b.reporterName})`,
          hazard: b.hazard,
          severityHint: b.severity,
          peopleCount: b.peopleCount,
          batteryPct: b.batteryPct,
          lat: b.lat,
          lng: b.lng,
          notes: b.notes,
          iceSummary: b.iceSummary,
          windKnots: windKnots ? Number(windKnots) : undefined,
          language: lang,
        };
      }
    } else if (selectedKey.startsWith('c:')) {
      const c = complaints.find((x) => x.id === selectedKey.slice(2));
      if (c) {
        payload = {
          title: c.title,
          hazard: c.category,
          severityHint: c.severity,
          peopleCount: c.peopleCount ?? 1,
          lat: c.lat,
          lng: c.lng,
          notes: c.description,
          iceSummary: c.iceSummary,
          windKnots: windKnots ? Number(windKnots) : undefined,
          language: lang,
        };
      }
    }

    if (!String(payload.notes || '').trim()) {
      setError('Select an incident or enter incident notes to classify.');
      setLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/triage', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as AiTriageResult & {modelUsed?: string; error?: string};
      if (!res.ok) throw new Error(data.error || 'Triage failed.');
      let cloudSaved = false;
      if (linkedBeaconId && onSaveTriage) {
        cloudSaved = await onSaveTriage(linkedBeaconId, data);
      }
      setResult({...data, cloudSaved});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to classify emergency.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-5">
      <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-sky-600 dark:text-sky-400" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            AI Emergency Classification &amp; Prioritization
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          Scores real distress beacons and incident reports from P1 (immediate life threat) to P4 with recommended rescue assets, target ETA window, and crew safety actions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Incident Source
            </label>
            <select
              value={selectedKey}
              onChange={(e) => setSelectedKey(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="custom">Enter incident description manually</option>
              {beacons.map((b) => (
                <option key={`b:${b.id}`} value={`b:${b.id}`}>
                  [SOS] {b.callsign} — {b.hazard} ({b.peopleCount}P)
                </option>
              ))}
              {complaints.map((c) => (
                <option key={`c:${c.id}`} value={`c:${c.id}`}>
                  [Report] {c.title} ({c.peopleCount ?? 1}P)
                </option>
              ))}
            </select>
          </div>

          {selectedKey === 'custom' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Hazard</label>
                  <select
                    value={customHazard}
                    onChange={(e) => setCustomHazard(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="maritime">Maritime</option>
                    <option value="cyclone">Cyclone</option>
                    <option value="flood">Flood</option>
                    <option value="earthquake">Earthquake</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">People</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={customPeople}
                    onChange={(e) => setCustomPeople(Math.max(1, Number(e.target.value)))}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Wind (kt)</label>
                  <input
                    type="number"
                    value={windKnots}
                    onChange={(e) => setWindKnots(e.target.value)}
                    placeholder="e.g. 28"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Incident Details
                </label>
                <textarea
                  rows={3}
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="Describe situation (e.g., wooden trawler taking water 12 nm offshore, engine stopped, 1 injured crew member, battery 18%)."
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading || !isOnline}
            onClick={() => void runTriage()}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
          >
            <Activity className={`h-4 w-4 ${loading ? 'animate-pulse' : ''}`} />
            {loading ? 'Analyzing Emergency...' : isOnline ? 'Run AI Triage Classification' : 'Connect Online for AI Triage'}
          </button>
        </div>

        <div className="lg:col-span-6">
          {!result ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700">
              Select a distress report and run AI triage to generate P1–P4 urgency scoring and asset recommendations.
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className={`rounded-md px-2.5 py-1 font-mono text-sm font-extrabold ${PRIORITY_STYLE[result.priority]}`}>
                    {result.priority}
                  </span>
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{result.category}</div>
                    <div className="text-[11px] font-mono text-slate-500">
                      Score {result.severityScore}/100 · Target response ≤ {result.urgencyMinutes} min
                    </div>
                  </div>
                </div>
                <Clock className="h-5 w-5 text-slate-400" />
              </div>

              <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    result.severityScore >= 85
                      ? 'bg-red-600'
                      : result.severityScore >= 60
                      ? 'bg-orange-500'
                      : result.severityScore >= 35
                      ? 'bg-amber-400'
                      : 'bg-emerald-600'
                  }`}
                  style={{width: `${result.severityScore}%`}}
                />
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                  Recommended Rescue Assets
                </div>
                <ul className="list-disc pl-5 text-slate-700 dark:text-slate-300 space-y-0.5">
                  {result.recommendedAssets.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-1 text-xs">
                <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  Immediate Crew Safety Guidance
                </div>
                <p className="text-slate-700 dark:text-slate-300">{result.safetyAdvice}</p>
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-400 border-t border-slate-200 pt-2.5 dark:border-slate-800">
                <strong>Rationale:</strong> {result.rationale}
                {result.cloudSaved && (
                  <span className="block mt-1 font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                    Saved securely to Firestore triage record.
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
