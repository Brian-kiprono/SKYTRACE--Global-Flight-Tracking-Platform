import { useEffect, useState } from 'react';
import { ArrowLeft, MapPin, Search } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import type {
  AircraftAirframeRecord,
  AirlineRecord,
  AviationDataSource,
  FlightRecord,
} from '../../types/aviation';
import { statusLabel } from '../../utils/units';

interface AirlinesViewProps {
  provider: AviationDataSource;
  onTrackFlightOnMap: (flight: FlightRecord) => void;
}

export function AirlinesView({ provider, onTrackFlightOnMap }: AirlinesViewProps) {
  const [query, setQuery] = useState('');
  const [airlines, setAirlines] = useState<AirlineRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDetail, setSelectedDetail] = useState<{
    airline: AirlineRecord;
    activeFlights: FlightRecord[];
    fleet: AircraftAirframeRecord[];
  } | null>(null);

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      setLoading(true);
      apiClient
        .getAirlines({ provider, q: query || undefined, page: 1, pageSize: 50 })
        .then((res) => {
          if (active) setAirlines(res.items);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [provider, query]);

  const openAirline = async (icao: string) => {
    try {
      const detail = await apiClient.getAirlineDetails(icao, provider);
      setSelectedDetail(detail);
    } catch {
      // ignore
    }
  };

  if (selectedDetail) {
    return (
      <div className="flex-1 overflow-y-auto bg-[#070B12] px-4 lg:px-8 py-6 pb-20 md:pb-8">
        <div className="max-w-7xl mx-auto space-y-5">
          <button
            type="button"
            onClick={() => setSelectedDetail(null)}
            className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Airlines Directory</span>
          </button>

          <div className="border border-slate-800 rounded-lg bg-[#0B111E] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="font-mono text-sm font-bold text-sky-400">
                {selectedDetail.airline.iata} / {selectedDetail.airline.icao}
                {selectedDetail.airline.callsign
                  ? ` · Callsign: ${selectedDetail.airline.callsign}`
                  : ''}
              </div>
              <h1 className="font-display text-2xl font-bold text-white mt-1">
                {selectedDetail.airline.name}
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                {selectedDetail.airline.country} · Primary Hubs:{' '}
                {selectedDetail.airline.primaryHubs.join(', ') || 'Unavailable'}
              </p>
            </div>
            <div className="flex gap-6 font-mono tabular-nums text-xs">
              <div>
                <div className="text-slate-400">Reference Fleet</div>
                <div className="text-lg font-bold text-white">
                  {selectedDetail.airline.fleetSize ?? 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Tracked Now</div>
                <div className="text-lg font-bold text-sky-400">
                  {selectedDetail.activeFlights.length}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="border border-slate-800 rounded-lg bg-[#0B111E] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 text-xs font-semibold text-white">
                Active Flights ({selectedDetail.activeFlights.length})
              </div>
              {selectedDetail.activeFlights.length === 0 ? (
                <div className="p-6 text-xs text-slate-400">
                  No active flights currently observed for this carrier.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/70 max-h-96 overflow-y-auto">
                  {selectedDetail.activeFlights.map((fl) => (
                    <div
                      key={fl.id}
                      className="px-4 py-3 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-mono font-semibold text-white">
                          {fl.flightNumber || fl.callsign}
                        </div>
                        <div className="text-slate-400 mt-0.5">
                          {fl.origin && fl.destination
                            ? `${fl.origin.iata} → ${fl.destination.iata}`
                            : 'Route unavailable'}{' '}
                          · {statusLabel(fl.status)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onTrackFlightOnMap(fl)}
                        className="px-2.5 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 font-medium inline-flex items-center gap-1"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>Track</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border border-slate-800 rounded-lg bg-[#0B111E] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 text-xs font-semibold text-white">
                Observed Airframes ({selectedDetail.fleet.length})
              </div>
              {selectedDetail.fleet.length === 0 ? (
                <div className="p-6 text-xs text-slate-400">
                  Airframe fleet metadata is unavailable in the active ADS-B provider.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/70 max-h-96 overflow-y-auto">
                  {selectedDetail.fleet.map((ac) => (
                    <div
                      key={ac.icao24}
                      className="px-4 py-3 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-mono font-semibold text-white">
                          {ac.registration || ac.icao24.toUpperCase()}
                        </div>
                        <div className="text-slate-400 mt-0.5">
                          {ac.manufacturer} {ac.model} ({ac.typeCode})
                        </div>
                      </div>
                      <span className="font-mono text-slate-300">
                        {ac.activeFlightNumber || ac.icao24}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[#070B12] px-4 lg:px-8 py-6 pb-20 md:pb-8">
      <div className="max-w-7xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-white">Airlines Directory</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Inspect global carriers, ICAO callsigns, hubs, and active tracked operations.
            </p>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search airline, IATA, ICAO, country..."
              className="h-9 w-64 pl-9 pr-3 bg-[#0B111E] border border-slate-800 rounded-md text-xs text-slate-100 focus:outline-none focus:border-sky-400"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading airlines...</div>
        ) : airlines.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">No airlines found.</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {airlines.map((al) => (
              <button
                key={al.icao}
                type="button"
                onClick={() => openAirline(al.icao)}
                className="text-left border border-slate-800 hover:border-sky-500/50 rounded-lg bg-[#0B111E] p-4 transition-colors space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-sky-400">
                    {al.iata} · {al.icao}
                  </span>
                  <span className="font-mono text-xs text-slate-300 tabular-nums">
                    {al.activeFlightCount} active
                  </span>
                </div>
                <div>
                  <h2 className="font-display text-sm font-semibold text-white">{al.name}</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {al.country} · Callsign: {al.callsign || 'N/A'}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                  <span>Hubs: {al.primaryHubs.join(', ')}</span>
                  <span>Fleet: {al.fleetSize ?? 'N/A'}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
