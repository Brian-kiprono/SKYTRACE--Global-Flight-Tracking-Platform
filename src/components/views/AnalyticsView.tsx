import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RefreshCw } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import type { AnalyticsSnapshot, AviationDataSource } from '../../types/aviation';

interface AnalyticsViewProps {
  provider: AviationDataSource;
}

export function AnalyticsView({ provider }: AnalyticsViewProps) {
  const [snapshot, setSnapshot] = useState<AnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getAnalytics(provider);
      setSnapshot(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to compute analytics snapshot');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAnalytics();
  }, [provider]);

  return (
    <div className="flex-1 overflow-y-auto bg-[#070B12] px-4 lg:px-8 py-6 pb-20 md:pb-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-white">
              Aviation Traffic Analytics
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              {snapshot?.isSimulated
                ? 'Derived strictly from the active SKYTRACE Demonstration Dataset (simulated — not real global aviation totals).'
                : `Derived from live ${snapshot?.dataSource ?? provider} state observations.`}
            </p>
          </div>
          <button
            type="button"
            onClick={loadAnalytics}
            className="h-9 px-3.5 rounded-md border border-slate-800 bg-[#0B111E] hover:bg-slate-800 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 self-start"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Snapshot</span>
          </button>
        </div>

        {loading && !snapshot ? (
          <div className="py-12 text-center text-xs text-slate-400">
            Aggregating traffic snapshot...
          </div>
        ) : error ? (
          <div className="py-12 text-center text-xs text-rose-300">{error}</div>
        ) : snapshot ? (
          <>
            {/* 4-Column KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="border border-slate-800 rounded-lg bg-[#0B111E] p-4">
                <div className="text-xs text-slate-400">Currently Tracked</div>
                <div className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
                  {snapshot.totalTracked.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Source: {snapshot.isSimulated ? 'Simulated Demo' : snapshot.dataSource}
                </div>
              </div>
              <div className="border border-slate-800 rounded-lg bg-[#0B111E] p-4">
                <div className="text-xs text-slate-400">Airborne Aircraft</div>
                <div className="font-mono text-2xl font-bold text-sky-400 tabular-nums mt-1">
                  {snapshot.airborneCount.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">In flight above ground</div>
              </div>
              <div className="border border-slate-800 rounded-lg bg-[#0B111E] p-4">
                <div className="text-xs text-slate-400">On Ground</div>
                <div className="font-mono text-2xl font-bold text-slate-200 tabular-nums mt-1">
                  {snapshot.onGroundCount.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">Taxiing or parked</div>
              </div>
              <div className="border border-slate-800 rounded-lg bg-[#0B111E] p-4">
                <div className="text-xs text-slate-400">Stale Reports (&gt;60s)</div>
                <div className="font-mono text-2xl font-bold text-amber-400 tabular-nums mt-1">
                  {snapshot.staleCount.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">Older position vectors</div>
              </div>
            </div>

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="border border-slate-800 rounded-lg bg-[#0B111E] p-4 space-y-3">
                <h2 className="font-display text-sm font-semibold text-white">
                  Tracked Aircraft by Geographic Region
                </h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={snapshot.byRegion} margin={{ top: 8, right: 12, left: -12, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis
                        dataKey="region"
                        tick={{ fill: '#94a3b8', fontSize: 11 }}
                        angle={-20}
                        textAnchor="end"
                        interval={0}
                      />
                      <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0A0F1A',
                          borderColor: '#334155',
                          color: '#f8fafc',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="count" fill="#38bdf8" radius={[4, 4, 0, 0]} name="Aircraft" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="border border-slate-800 rounded-lg bg-[#0B111E] p-4 space-y-3">
                <h2 className="font-display text-sm font-semibold text-white">
                  Altitude Distribution Bands
                </h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={snapshot.byAltitudeBand} margin={{ top: 8, right: 12, left: -12, bottom: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="band" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                      <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0A0F1A',
                          borderColor: '#334155',
                          color: '#f8fafc',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="count" fill="#22d3ee" radius={[4, 4, 0, 0]} name="Aircraft" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="border border-slate-800 rounded-lg bg-[#0B111E] p-4 space-y-3">
                <h2 className="font-display text-sm font-semibold text-white">
                  Ground Speed Spectrum
                </h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={snapshot.bySpeedBand} margin={{ top: 8, right: 12, left: -12, bottom: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="band" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                      <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0A0F1A',
                          borderColor: '#334155',
                          color: '#f8fafc',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="count" fill="#34d399" radius={[4, 4, 0, 0]} name="Aircraft" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="border border-slate-800 rounded-lg bg-[#0B111E] p-4 space-y-3">
                <h2 className="font-display text-sm font-semibold text-white">
                  Top Active Airlines & Airport Activity
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <div className="text-[11px] font-medium text-slate-400 mb-2">
                      Most Active Airlines
                    </div>
                    <div className="space-y-1.5">
                      {snapshot.topAirlines.map((al) => (
                        <div
                          key={al.code}
                          className="flex items-center justify-between py-1 border-b border-slate-800/70"
                        >
                          <span className="text-slate-200 truncate pr-2">{al.name}</span>
                          <span className="font-mono tabular-nums text-sky-300">{al.count}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-400 mb-2">
                      Busiest Corridor Hubs
                    </div>
                    {snapshot.topAirports.length === 0 ? (
                      <p className="text-slate-500 text-[11px]">
                        Origin/destination airport pairings are unavailable in raw ADS-B mode.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {snapshot.topAirports.map((ap) => (
                          <div
                            key={ap.code}
                            className="flex items-center justify-between py-1 border-b border-slate-800/70"
                          >
                            <span className="font-mono text-slate-200">{ap.code}</span>
                            <span className="font-mono tabular-nums text-slate-400">
                              {ap.departures} dep · {ap.arrivals} arr
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
