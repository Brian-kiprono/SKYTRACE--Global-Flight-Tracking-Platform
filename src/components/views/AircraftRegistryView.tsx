import { useEffect, useState } from 'react';
import { MapPin, Search } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import type { AircraftAirframeRecord, AviationDataSource } from '../../types/aviation';

interface AircraftRegistryViewProps {
  provider: AviationDataSource;
  onLocateIcao24: (icao24: string) => void;
}

export function AircraftRegistryView({
  provider,
  onLocateIcao24,
}: AircraftRegistryViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [items, setItems] = useState<AircraftAirframeRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      setLoading(true);
      apiClient
        .getAirframes({
          provider,
          q: query || undefined,
          category: category === 'all' ? undefined : category,
          page: 1,
          pageSize: 60,
        })
        .then((res) => {
          if (active) setItems(res.items);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [provider, query, category]);

  return (
    <div className="flex-1 overflow-y-auto bg-[#070B12] px-4 lg:px-8 py-6 pb-20 md:pb-8">
      <div className="max-w-7xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-white">Aircraft Airframe Registry</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Inspect ICAO24 hex identifiers, registrations, manufacturers, models, and operators.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Registration, ICAO24, B789, Boeing..."
                className="h-9 w-64 pl-9 pr-3 bg-[#0B111E] border border-slate-800 rounded-md text-xs text-slate-100 focus:outline-none focus:border-sky-400"
              />
            </div>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter by aircraft category"
              className="h-9 px-3 bg-[#0B111E] border border-slate-800 rounded-md text-xs text-slate-200"
            >
              <option value="all">All Categories</option>
              <option value="heavy">Heavy Widebody</option>
              <option value="narrow">Narrowbody</option>
              <option value="regional">Regional</option>
              <option value="cargo">Cargo Freighter</option>
            </select>
          </div>
        </div>

        <div className="border border-slate-800 rounded-lg bg-[#0B111E] overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading airframes...</div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No airframes matched your search or active provider metadata.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#080D16] border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Registration</th>
                    <th className="py-2.5 px-4 font-medium">ICAO24</th>
                    <th className="py-2.5 px-4 font-medium">Aircraft Model</th>
                    <th className="py-2.5 px-4 font-medium">Category</th>
                    <th className="py-2.5 px-4 font-medium">Operator</th>
                    <th className="py-2.5 px-4 font-medium">Country</th>
                    <th className="py-2.5 px-4 font-medium">Active Flight</th>
                    <th className="py-2.5 px-4 font-medium text-right">Map</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {items.map((af) => (
                    <tr key={af.icao24} className="hover:bg-slate-800/35 transition-colors">
                      <td className="py-2.5 px-4 font-mono font-semibold text-white">
                        {af.registration || 'Unavailable'}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-sky-300 uppercase">
                        {af.icao24}
                      </td>
                      <td className="py-2.5 px-4 text-slate-200">
                        {af.manufacturer || af.model
                          ? `${af.manufacturer ?? ''} ${af.model ?? ''}`.trim()
                          : 'Unavailable'}{' '}
                        {af.typeCode ? `(${af.typeCode})` : ''}
                      </td>
                      <td className="py-2.5 px-4 text-slate-300 capitalize">{af.category}</td>
                      <td className="py-2.5 px-4 text-slate-200">{af.operator || 'Unavailable'}</td>
                      <td className="py-2.5 px-4 text-slate-300">
                        {af.registrationCountry || 'Unavailable'}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-300">
                        {af.activeFlightNumber || 'N/A'}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onLocateIcao24(af.icao24)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 font-medium"
                        >
                          <MapPin className="w-3 h-3" />
                          <span>Locate</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
