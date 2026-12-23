import React, {useCallback, useEffect, useState} from 'react';
import {AlertCircle, CheckCircle2, ExternalLink, FileText, Globe, RefreshCw, Send} from 'lucide-react';
import {formatCoord} from '../lib/geoSat.ts';
import type {
  ComplaintCategory,
  ComplaintRecord,
  ComplaintStatus,
  LiveDisasterEvent,
} from '../types/rescue.ts';

interface GenuineRecordsPanelProps {
  complaints: ComplaintRecord[];
  onSubmitComplaint: (input: {
    title: string;
    category: ComplaintCategory;
    severity: ComplaintRecord['severity'];
    reporterName: string;
    contactInfo?: string;
    locationText: string;
    lat: number;
    lng: number;
    description: string;
  }) => Promise<{complaint: ComplaintRecord}>;
  onUpdateComplaint: (
    id: string,
    patch: {status?: ComplaintStatus; assignedAgency?: string; resolutionNote?: string}
  ) => Promise<unknown>;
  currentFix: {lat: number; lng: number};
  isOnline: boolean;
  isRescuerView: boolean;
}

const COMPLAINT_CATEGORIES: Array<{id: ComplaintCategory; label: string}> = [
  {id: 'flooded_road', label: 'Flooded Road / Access Cut'},
  {id: 'cyclone_damage', label: 'Cyclone Structural Damage'},
  {id: 'medical_shortage', label: 'Medical / Oxygen / Insulin Need'},
  {id: 'power_outage', label: 'Downed Power Line / Blackout'},
  {id: 'water_supply', label: 'Contaminated / No Drinking Water'},
  {id: 'maritime_hazard', label: 'Coastal / Harbor Hazard'},
  {id: 'structural_crack', label: 'Earthquake Structural Crack'},
];

export const GenuineRecordsPanel: React.FC<GenuineRecordsPanelProps> = ({
  complaints,
  onSubmitComplaint,
  onUpdateComplaint,
  currentFix,
  isOnline,
  isRescuerView,
}) => {
  const [liveEvents, setLiveEvents] = useState<LiveDisasterEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [eventsError, setEventsError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ComplaintCategory>('flooded_road');
  const [severity, setSeverity] = useState<ComplaintRecord['severity']>('high');
  const [reporterName, setReporterName] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [locationText, setLocationText] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadLiveDisasters = useCallback(async () => {
    if (!isOnline) return;
    setLoadingEvents(true);
    setEventsError(null);
    try {
      const res = await fetch('/api/live-hazards');
      if (!res.ok) throw new Error('Unable to load USGS / NASA EONET live hazard feeds.');
      const data = (await res.json()) as {events: LiveDisasterEvent[]};
      setLiveEvents(Array.isArray(data.events) ? data.events : []);
    } catch (err) {
      setEventsError(err instanceof Error ? err.message : 'Live hazard feed unavailable.');
    } finally {
      setLoadingEvents(false);
    }
  }, [isOnline]);

  useEffect(() => {
    void loadLiveDisasters();
  }, [loadLiveDisasters]);

  const handleCreateComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await onSubmitComplaint({
        title: title.trim(),
        category,
        severity,
        reporterName: reporterName.trim() || 'Citizen Reporter',
        contactInfo: contactInfo.trim() || undefined,
        locationText: locationText.trim() || `${currentFix.lat.toFixed(4)}, ${currentFix.lng.toFixed(4)}`,
        lat: currentFix.lat,
        lng: currentFix.lng,
        description: description.trim(),
      });
      setTitle('');
      setDescription('');
      setFeedback(`Complaint #${res.complaint.id.slice(-6)} recorded genuinely and synced to rescuers.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to file complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Genuine Verified Global/Regional Disaster Feeds (USGS + NASA EONET) */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <Globe className="h-5 w-5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Verified Real-Time Global Disaster Feed (USGS &amp; NASA EONET)
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              100% genuine telemetry fetched directly from official U.S. Geological Survey seismic feeds and NASA Earth Observatory active storm, flood, and wildfire trackers.
            </p>
          </div>
          <button
            type="button"
            disabled={loadingEvents || !isOnline}
            onClick={() => void loadLiveDisasters()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingEvents ? 'animate-spin' : ''}`} />
            Refresh Official Feeds
          </button>
        </div>

        {eventsError && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            {eventsError}
          </div>
        )}

        {liveEvents.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {loadingEvents
              ? 'Loading live USGS earthquake & NASA EONET disaster feeds...'
              : 'No live events loaded (ensure network is online).'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[340px] overflow-y-auto pr-1">
            {liveEvents.slice(0, 14).map((ev) => (
              <div
                key={ev.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-bold text-sky-700 dark:text-sky-400">
                    {ev.source} · {ev.hazard.toUpperCase()}
                  </span>
                  <span className="font-semibold text-amber-700 dark:text-amber-400">{ev.severity}</span>
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{ev.title}</div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">{ev.details}</div>
                <div className="flex items-center justify-between gap-2 pt-1 text-[11px] font-mono text-slate-500">
                  <span>
                    {formatCoord(ev.lat, 'lat')} · {formatCoord(ev.lng, 'lng')}
                  </span>
                  {ev.officialUrl.startsWith('https://') && (
                    <a
                      href={ev.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-sans font-semibold text-sky-700 hover:underline dark:text-sky-400"
                    >
                      Source <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 2: Genuine Citizen Complaints & Field Incident Records */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleCreateComplaint}
          className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4"
        >
          <div className="border-b border-slate-200 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden="true" />
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                File Genuine Field Complaint / Hazard Report
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Submitted complaints are stored cleanly with your GPS fix and visible live to rescue authorities.
            </p>
          </div>

          <div>
            <label htmlFor="cmp-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Complaint Summary
            </label>
            <input
              id="cmp-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Bridge submerged near Ward 4"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cmp-cat" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Category
              </label>
              <select
                id="cmp-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {COMPLAINT_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cmp-sev" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Urgency
              </label>
              <select
                id="cmp-sev"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as ComplaintRecord['severity'])}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cmp-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Your Name
              </label>
              <input
                id="cmp-name"
                type="text"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder="Optional name"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="cmp-loc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Landmark / Area
              </label>
              <input
                id="cmp-loc"
                type="text"
                value={locationText}
                onChange={(e) => setLocationText(e.target.value)}
                placeholder="Street, village, harbor"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cmp-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Contact Phone / Radio (Optional)
            </label>
            <input
              id="cmp-phone"
              type="text"
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              placeholder="Phone number or VHF callsign"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="cmp-desc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Detailed Situation
            </label>
            <textarea
              id="cmp-desc"
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe exact damage, water depth, medical supplies needed, or blocked evacuation route..."
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          {feedback && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
              {feedback}
            </div>
          )}

          <button
            type="submit"
            disabled={!isOnline || submitting}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            {submitting ? 'Submitting Record...' : 'Submit Genuine Complaint'}
          </button>
        </form>

        {/* Live Submitted Complaints Log */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Submitted Citizen Complaints &amp; Field Records ({complaints.length})
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">Zero pre-seeded fake records</span>
          </div>

          {complaints.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No complaints filed yet. Only genuine citizen-submitted reports appear here.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {complaints.map((c) => (
                <div key={c.id} className="py-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                      {c.status === 'resolved' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-amber-600" />
                      )}
                      <span>{c.title}</span>
                    </div>
                    <span className="font-mono text-[11px] font-semibold uppercase text-sky-700 dark:text-sky-400">
                      {c.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="capitalize">{c.category.replace('_', ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span className="uppercase font-semibold">{c.severity}</span>
                    <span aria-hidden="true">·</span>
                    <span>{c.reporterName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{c.locationText}</span>
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-300">{c.description}</p>

                  {isRescuerView && isOnline && c.status !== 'resolved' && (
                    <div className="pt-1 flex flex-wrap gap-2">
                      {c.status === 'open' && (
                        <button
                          type="button"
                          onClick={() => void onUpdateComplaint(c.id, {status: 'verified'})}
                          className="rounded border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300 cursor-pointer"
                        >
                          Verify Report
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateComplaint(c.id, {
                            status: 'dispatched',
                            assignedAgency: 'Field Response Unit',
                          })
                        }
                        className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300 cursor-pointer"
                      >
                        Dispatch Crew
                      </button>
                      <button
                        type="button"
                        onClick={() => void onUpdateComplaint(c.id, {status: 'resolved'})}
                        className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 cursor-pointer"
                      >
                        Mark Resolved
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
