import React, { useEffect, useState } from 'react';
import { AlertTriangle, BarChart3, RefreshCw, Users, Eye, Timer, Activity } from 'lucide-react';
import { auth } from '../firebase';

interface Ga4Totals {
  activeUsers: number;
  sessions: number;
  pageViews: number;
  avgSessionDurationSeconds: number;
  bounceRate: number;
}

interface Ga4Row {
  date: string;
  activeUsers: number;
  sessions: number;
  pageViews: number;
}

interface Ga4Response {
  configured: boolean;
  reason?: string;
  error?: string;
  source?: string;
  propertyId?: string;
  days?: number;
  totals?: Ga4Totals;
  rows?: Ga4Row[];
  fetchedAt?: string;
  measurementId?: string;
}

const formatDuration = (seconds: number): string => {
  const total = Math.round(Number(seconds) || 0);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
};

/**
 * GA4 traffic panel.
 *
 * Real numbers only: the server proxies the GA4 Data API with its own service
 * account. When credentials are missing the panel says exactly what is missing
 * instead of showing placeholder figures.
 */
export const Ga4Panel: React.FC = () => {
  const [data, setData] = useState<Ga4Response | null>(null);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState(28);
  const [error, setError] = useState('');

  const load = async (windowDays: number) => {
    setLoading(true);
    setError('');
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Administrator session expired. Sign in again.');
      const resp = await fetch(`/api/admin/ga4/report?days=${windowDays}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await resp.json()) as Ga4Response;
      if (!resp.ok) {
        throw new Error(json.error || json.reason || 'GA4 report request failed.');
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load GA4 data.');
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(days);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  const peak = Math.max(1, ...(data?.rows || []).map((r) => r.pageViews));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-lg text-[#400847] inline-flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#C83D00]" />
            Google Analytics 4
          </h2>
          <p className="text-xs text-[#5D4B61] mt-0.5">
            Measurement ID {data?.measurementId || 'G-GQX9V9CEH4'} ·{' '}
            {data?.source || 'GA4 Data API'} · users, sessions and page views are reported separately
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            {[7, 28, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  days === d
                    ? 'bg-[#400847] text-white border-[#400847]'
                    : 'bg-white text-[#400847] border-[#400847]/15'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void load(days)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#400847]/20 text-xs font-semibold text-[#400847] hover:bg-[#FAF8FB] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-950 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data && data.configured === false && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-2 text-sm text-amber-950">
          <p className="font-semibold inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> GA4 Data API is not connected yet
          </p>
          <p>
            The measurement tag is live and collecting data. Reading those numbers inside this
            dashboard needs read-only GA4 Data API access:
          </p>
          <ul className="list-disc pl-5 space-y-1 text-xs">
            <li>
              Set <code>GA4_PROPERTY_ID</code> to the numeric GA4 property id.
            </li>
            <li>
              Set <code>GOOGLE_SERVICE_ACCOUNT_JSON</code> (a service account with Viewer access on
              that property), or a short-lived <code>GA4_ACCESS_TOKEN</code>.
            </li>
          </ul>
          <p className="text-xs">Reason: {data.reason || 'credentials missing'}</p>
        </div>
      )}

      {data?.configured && data.totals && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              ['Active users', data.totals.activeUsers.toLocaleString(), Users],
              ['Sessions', data.totals.sessions.toLocaleString(), Activity],
              ['Page views', data.totals.pageViews.toLocaleString(), Eye],
              ['Avg. session', formatDuration(data.totals.avgSessionDurationSeconds), Timer],
            ].map(([label, value, Icon]) => {
              const IconComp = Icon as React.ComponentType<{ className?: string }>;
              return (
                <div key={String(label)} className="rounded-2xl bg-white border border-[#400847]/15 p-5 space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#5D4B61]">
                    <span>{String(label)}</span>
                    <IconComp className="w-4 h-4 text-[#FF5A0A]" />
                  </div>
                  <p className="text-2xl font-display font-extrabold text-[#400847] tabular-nums">
                    {String(value)}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl bg-white border border-[#400847]/15 p-5 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#5D4B61]">
              Page views per day · last {data.days} days
            </p>
            {data.rows && data.rows.length > 0 ? (
              <div className="flex items-end gap-1 h-40" role="img" aria-label="Daily page views chart">
                {data.rows.map((row) => (
                  <div key={row.date} className="flex-1 flex flex-col items-center justify-end h-full group">
                    <div
                      className="w-full rounded-t bg-[#400847] group-hover:bg-[#C83D00] transition-colors"
                      style={{ height: `${Math.max(2, (row.pageViews / peak) * 100)}%` }}
                      title={`${row.date}: ${row.pageViews} page views, ${row.activeUsers} users`}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[#5D4B61]">
                No traffic rows returned for this window. GA4 can lag by up to 48 hours for new
                properties.
              </p>
            )}
            {data.fetchedAt && (
              <p className="text-[11px] text-[#5D4B61]">
                Fetched {new Date(data.fetchedAt).toLocaleString()} · property {data.propertyId}
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-[#FAF8FB] border border-[#400847]/12 p-4 text-xs text-[#5D4B61] leading-relaxed">
            <p className="font-semibold text-[#400847] mb-1">Reading these numbers</p>
            <p>
              <strong>Users</strong> are distinct people (GA4 active users). <strong>Sessions</strong>{' '}
              count visits. <strong>Page views</strong> count page loads, so a visitor reading three
              pages produces one user, one session and three page views. Bot traffic is filtered by
              GA4 itself; these figures are live field data, not a lab measurement.
            </p>
          </div>
        </>
      )}
    </div>
  );
};
