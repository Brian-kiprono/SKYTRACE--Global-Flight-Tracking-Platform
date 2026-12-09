import { useEffect, useState } from 'react';
import { MapPin, Search } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import type { AirportRecord, AviationDataSource } from '../../types/aviation';

interface AirportsViewProps {
  provider: AviationDataSource;
  onInspectAirport: (code: string) => void;
  onLocateAirport: (airport: AirportRecord) => void;
}

const REGIONS = ['all', 'Africa', 'Europe', 'Middle East', 'North America', 'South America', 'Asia-Pacific', 'Oceania'];

export function AirportsView({
  provider,
  onInspectAirport,
  onLocateAirport,
}: AirportsViewProps) {
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState('all');
  const [airports, setAirports] = useState<AirportRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      setLoading(true);
      apiClient
        .getAirports({
          provider,
          q: query || undefined,
          region: region === 'all' ? undefined : region,
          page: 1,
          pageSize: 60,
        })
        .then((res) => {
          if (active) setAirports(res.items);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [provider, query, region]);

  return (
    <div className="flex-1 overflow-y-auto bg-[#070B12] px-4 lg:px-8 py-6 pb-20 md:pb-8">
      <div className="max-w-7xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-white">Airport Intelligence</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Explore global hubs, runway geometry, elevation, terminals, and live traffic boards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Name, IATA, ICAO, city..."
                className="h-9 w-60 pl-9 pr-3 bg-[#0B111E] border border-slate-800 rounded-md text-xs text-slate-100 focus:outline-none focus:border-sky-400"
              />
            </div>

            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              aria-label="Filter by region"
              className="h-9 px-3 bg-[#0B111E] border border-slate-800 rounded-md text-xs text-slate-200"
            >
              {REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r === 'all' ? 'All Regions' : r}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading airports...</div>
        ) : airports.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            No airports matched your filter criteria.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {airports.map((ap) => (
              <div
                key={ap.iata}
                className="border border-slate-800 rounded-lg bg-[#0B111E] p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-base font-bold text-sky-400">
                      {ap.iata} · {ap.icao}
                    </span>
                    <span className="text-[11px] text-slate-400">{ap.region}</span>
                  </div>
                  <h2 className="font-display text-sm font-semibold text-white mt-1">{ap.name}</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {ap.city}, {ap.country}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-slate-300 pt-2 border-t border-slate-800/80">
                  <div>
                    ELEV:{' '}
                    {ap.elevationFt !== null ? `${ap.elevationFt.toLocaleString()} ft` : 'N/A'}
                  </div>
                  <div className="text-right">{ap.runways.length} Runways</div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onInspectAirport(ap.iata)}
                    className="flex-1 h-8 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition-colors"
                  >
                    Inspect Airport
                  </button>
                  <button
                    type="button"
                    onClick={() => onLocateAirport(ap)}
                    className="h-8 px-3 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-xs font-medium inline-flex items-center gap-1 transition-colors"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Map</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
