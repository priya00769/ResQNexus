import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {AlertOctagon, ExternalLink, RefreshCw, Volume2} from 'lucide-react';
import {speakMarineText, useLanguage} from '../lib/i18n.ts';

interface OfficialAlert {
  id: string;
  source: 'GDACS' | 'NDMA SACHET' | 'USGS' | 'NASA EONET';
  hazard: string;
  severity: string;
  title: string;
  summary: string;
  region: string;
  lat: number | null;
  lng: number | null;
  issuedAt: string;
  officialUrl: string;
}

interface FeedStatus {
  name: string;
  ok: boolean;
  count: number;
  note?: string;
}

const CACHE_KEY = 'resqnexus.officialAlerts.v1';

interface OfficialAlertsPanelProps {
  isOnline: boolean;
}

export const OfficialAlertsPanel: React.FC<OfficialAlertsPanelProps> = ({isOnline}) => {
  const {lang} = useLanguage();
  const [alerts, setAlerts] = useState<OfficialAlert[]>(() => {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as {alerts?: OfficialAlert[]};
      return Array.isArray(parsed.alerts) ? parsed.alerts : [];
    } catch {
      return [];
    }
  });
  const [feedsStatus, setFeedsStatus] = useState<FeedStatus[]>([]);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'coastal' | 'high'>('all');
  const [loading, setLoading] = useState(false);

  const loadAlerts = useCallback(
    async (force = false) => {
      if (!isOnline) return;
      setLoading(true);
      try {
        const res = await fetch(`/api/official-alerts${force ? '?force=1' : ''}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          alerts: OfficialAlert[];
          feedsStatus: FeedStatus[];
          fetchedAt: string;
        };
        setAlerts(Array.isArray(data.alerts) ? data.alerts : []);
        setFeedsStatus(Array.isArray(data.feedsStatus) ? data.feedsStatus : []);
        setFetchedAt(data.fetchedAt);
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify({alerts: data.alerts, fetchedAt: data.fetchedAt}));
        } catch {
          // Ignore quota
        }
      } finally {
        setLoading(false);
      }
    },
    [isOnline]
  );

  useEffect(() => {
    void loadAlerts(false);
  }, [loadAlerts]);

  const filtered = useMemo(() => {
    return alerts.filter((a) => {
      if (filter === 'coastal') {
        return ['cyclone', 'tsunami', 'maritime', 'flood', 'storm'].includes(a.hazard);
      }
      if (filter === 'high') {
        return ['Red', 'Orange', 'Critical', 'High'].includes(a.severity);
      }
      return true;
    });
  }, [alerts, filter]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <AlertOctagon className="h-5 w-5 text-red-600 dark:text-red-400" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Official Government Disaster Alerts ({filtered.length})
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Aggregates live public advisories from UN/EU GDACS, India NDMA SACHET (CAP RSS), USGS, and NASA EONET. Cached offline for reading at sea.
          </p>
        </div>
        <button
          type="button"
          disabled={loading || !isOnline}
          onClick={() => void loadAlerts(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {isOnline ? 'Refresh Official Feeds' : 'Offline Cache'}
        </button>
      </div>

      {feedsStatus.length > 0 && (
        <div className="flex flex-wrap gap-3 text-[11px] font-mono">
          {feedsStatus.map((fs) => (
            <span
              key={fs.name}
              className={fs.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}
              title={fs.note || ''}
            >
              {fs.name}: {fs.ok ? `${fs.count} alerts` : 'unavailable'}
            </span>
          ))}
          {fetchedAt && <span className="text-slate-500">Updated {fetchedAt.slice(11, 19)} UTC</span>}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['all', 'All Official Alerts'],
            ['coastal', 'Marine / Cyclone / Flood'],
            ['high', 'High / Red Warnings'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              filter === id
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-500">
          {loading ? 'Loading live government feeds...' : 'No alerts match this filter yet.'}
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[460px] overflow-y-auto pr-1">
          {filtered.slice(0, 30).map((a) => (
            <div key={a.id} className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="font-bold text-sky-700 dark:text-sky-400">
                  {a.source} · {a.hazard.toUpperCase()}
                </span>
                <span
                  className={
                    ['Red', 'Critical'].includes(a.severity)
                      ? 'font-bold text-red-600 dark:text-red-400'
                      : ['Orange', 'High'].includes(a.severity)
                      ? 'font-bold text-amber-600 dark:text-amber-400'
                      : 'text-slate-500'
                  }
                >
                  {a.severity}
                </span>
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">{a.title}</div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">{a.summary}</p>
              <div className="flex items-center justify-between pt-1">
                <a
                  href={a.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 hover:underline dark:text-sky-400"
                >
                  Official Bulletin <ExternalLink className="h-3 w-3" />
                </a>
                <button
                  type="button"
                  onClick={() => speakMarineText(`${a.title}. ${a.summary}`, lang)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Listen
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
