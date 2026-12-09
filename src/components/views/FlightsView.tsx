import { useEffect, useState } from 'react';
import { ArrowRight, MapPin, Search } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import type { AviationDataSource, FlightRecord, UserPreferences } from '../../types/aviation';
import { formatDistance, formatUtcAndLocal, statusLabel } from '../../utils/units';

interface FlightsViewProps {
  provider: AviationDataSource;
  preferences: UserPreferences;
  onTrackFlightOnMap: (flight: FlightRecord) => void;
}

export function FlightsView({ provider, preferences, onTrackFlightOnMap }: FlightsViewProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flights, setFlights] = useState<FlightRecord[]>([]);
  const [total, setTotal] = useState(0);
  const pageSize = 20;

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(query);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiClient
      .getFlights({
        provider,
        q: debouncedQuery || undefined,
        status: status === 'all' ? undefined : status,
        page,
        pageSize,
      })
      .then((res) => {
        if (!active) return;
        setFlights(res.items);
        setTotal(res.total);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load flights');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [provider, debouncedQuery, status, page]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="flex-1 overflow-y-auto bg-[#070B12] px-4 lg:px-8 py-6 pb-20 md:pb-8">
      <div className="max-w-7xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-white">Global Flights Explorer</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Search active flights by flight number, callsign, registration, airline, or route.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search flight, callsign, NBO..."
                className="h-9 w-64 pl-9 pr-3 bg-[#0B111E] border border-slate-800 rounded-md text-xs text-slate-100 focus:outline-none focus:border-sky-400"
              />
            </div>

            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by flight status"
              className="h-9 px-3 bg-[#0B111E] border border-slate-800 rounded-md text-xs text-slate-200"
            >
              <option value="all">All Statuses</option>
              <option value="climbing">Climbing</option>
              <option value="en_route">En Route</option>
              <option value="descending">Descending</option>
              <option value="scheduled">Scheduled / Ground</option>
            </select>
          </div>
        </div>

        <div className="border border-slate-800 rounded-lg bg-[#0B111E] overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading flights...</div>
          ) : error ? (
            <div className="p-8 text-center text-xs text-rose-300">{error}</div>
          ) : flights.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No flights matched your search criteria.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#080D16] border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Flight / Callsign</th>
                    <th className="py-2.5 px-4 font-medium">Airline</th>
                    <th className="py-2.5 px-4 font-medium">Route</th>
                    <th className="py-2.5 px-4 font-medium">Equipment</th>
                    <th className="py-2.5 px-4 font-medium">Schedule (UTC)</th>
                    <th className="py-2.5 px-4 font-medium text-right">Distance</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium text-right">Map</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {flights.map((fl) => {
                    const dep = formatUtcAndLocal(fl.scheduledDepartureUtc);
                    const arr = formatUtcAndLocal(fl.estimatedArrivalUtc);
                    return (
                      <tr key={fl.id} className="hover:bg-slate-800/35 transition-colors">
                        <td className="py-2.5 px-4 font-mono">
                          <div className="font-semibold text-white">
                            {fl.flightNumber || fl.callsign || fl.icao24.toUpperCase()}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {fl.callsign || fl.icao24}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-200">
                          {fl.airlineName || fl.airlineIcao || 'Unavailable'}
                        </td>
                        <td className="py-2.5 px-4 font-mono">
                          {fl.origin && fl.destination ? (
                            <span className="inline-flex items-center gap-1.5 text-slate-200">
                              <span>{fl.origin.iata}</span>
                              <ArrowRight className="w-3 h-3 text-slate-500" />
                              <span>{fl.destination.iata}</span>
                            </span>
                          ) : (
                            <span className="text-slate-500">Unavailable</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-300">
                          {fl.aircraftType || 'N/A'}{' '}
                          {fl.registration ? `· ${fl.registration}` : ''}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-300">
                          {fl.scheduledDepartureUtc ? `${dep.utc} → ${arr.utc}` : 'Unavailable'}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-300">
                          {formatDistance(fl.distanceTotalKm, preferences.distanceUnit)}
                        </td>
                        <td className="py-2.5 px-4 text-slate-200">{statusLabel(fl.status)}</td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => onTrackFlightOnMap(fl)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 font-medium transition-colors"
                          >
                            <MapPin className="w-3 h-3" />
                            <span>Track</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span className="font-mono tabular-nums">
              {total.toLocaleString()} flights · Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded border border-slate-800 bg-slate-900 disabled:opacity-40 hover:text-white"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded border border-slate-800 bg-slate-900 disabled:opacity-40 hover:text-white"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
