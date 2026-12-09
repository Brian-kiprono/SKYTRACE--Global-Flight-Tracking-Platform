import { useEffect, useState } from 'react';
import { Bookmark, Compass, MapPin, PlaneLanding, PlaneTakeoff, X } from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import type { AirportRecord, AviationDataSource, FlightRecord } from '../../types/aviation';
import { formatCoords, formatUtcAndLocal } from '../../utils/units';

interface AirportInspectorModalProps {
  airportCode: string;
  provider: AviationDataSource;
  isAuthenticated: boolean;
  isFavorite: boolean;
  onClose: () => void;
  onLocateOnMap: (airport: AirportRecord) => void;
  onSelectFlight: (flight: FlightRecord) => void;
  onToggleFavorite: (iata: string) => void;
  onRequireSignIn: () => void;
  onSwitchAirport: (iata: string) => void;
}

export function AirportInspectorModal({
  airportCode,
  provider,
  isAuthenticated,
  isFavorite,
  onClose,
  onLocateOnMap,
  onSelectFlight,
  onToggleFavorite,
  onRequireSignIn,
  onSwitchAirport,
}: AirportInspectorModalProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<{
    airport: AirportRecord;
    departures: FlightRecord[];
    arrivals: FlightRecord[];
    nearbyAirports: AirportRecord[];
  } | null>(null);
  const [boardTab, setBoardTab] = useState<'departures' | 'arrivals'>('departures');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiClient
      .getAirportDetails(airportCode, provider)
      .then((res) => {
        if (active) setDetails(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load airport data');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [airportCode, provider]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Airport intelligence details"
      className="fixed inset-0 z-40 bg-black/70 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-3xl max-h-[88vh] bg-[#0B111E] border border-slate-800 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-4">
          <div>
            {details ? (
              <>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xl font-bold text-sky-400">
                    {details.airport.iata}
                  </span>
                  <span className="text-slate-500">/</span>
                  <span className="font-mono text-base text-slate-300">
                    {details.airport.icao}
                  </span>
                </div>
                <h2 className="font-display text-lg font-semibold text-white mt-0.5">
                  {details.airport.name}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {details.airport.city}, {details.airport.country} · {details.airport.region}
                </p>
              </>
            ) : (
              <h2 className="font-display text-base font-semibold text-white">
                Airport Intelligence — {airportCode}
              </h2>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {details && (
              <>
                <button
                  type="button"
                  onClick={() => onLocateOnMap(details.airport)}
                  className="h-8 px-3 rounded-md bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Show on Map</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    isAuthenticated
                      ? onToggleFavorite(details.airport.iata)
                      : onRequireSignIn()
                  }
                  className={`h-8 px-3 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 ${
                    isFavorite
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>{isFavorite ? 'Saved' : 'Save'}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close airport modal"
              className="w-8 h-8 rounded-md border border-slate-800 text-slate-400 hover:text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {loading ? (
            <div className="py-12 text-center text-slate-400">Loading airport intelligence...</div>
          ) : error || !details ? (
            <div className="py-12 text-center text-rose-300">{error || 'Airport not found.'}</div>
          ) : (
            <>
              {/* Overview & Runway Compass */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 border border-slate-800 rounded-lg bg-[#070B12] divide-y divide-slate-800/80">
                  <div className="px-3.5 py-2.5 flex justify-between">
                    <span className="text-slate-400">Coordinates</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {formatCoords(details.airport.latitude, details.airport.longitude)}
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex justify-between">
                    <span className="text-slate-400">Elevation</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {details.airport.elevationFt !== null
                        ? `${details.airport.elevationFt.toLocaleString()} ft`
                        : 'Unavailable'}
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex justify-between">
                    <span className="text-slate-400">Timezone</span>
                    <span className="font-mono text-slate-200">{details.airport.timezone}</span>
                  </div>
                  <div className="px-3.5 py-2.5 flex justify-between">
                    <span className="text-slate-400">Operator</span>
                    <span className="text-slate-200 text-right">
                      {details.airport.operator || 'Unavailable'}
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex justify-between gap-4">
                    <span className="text-slate-400 shrink-0">Terminals</span>
                    <span className="text-slate-200 text-right">
                      {details.airport.terminals?.join(', ') || 'Unavailable'}
                    </span>
                  </div>
                </div>

                {/* SVG Runway Layout Diagram */}
                <div className="border border-slate-800 rounded-lg bg-[#070B12] p-3 flex flex-col items-center justify-between">
                  <div className="w-full flex items-center justify-between text-[11px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <Compass className="w-3.5 h-3.5 text-sky-400" />
                      Runway Geometry
                    </span>
                    <span className="font-mono">{details.airport.runways.length} RWY</span>
                  </div>
                  <svg viewBox="0 0 120 120" className="w-28 h-28 my-1">
                    <circle
                      cx="60"
                      cy="60"
                      r="50"
                      fill="none"
                      stroke="#1e293b"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    <text x="57" y="16" fill="#64748b" fontSize="8" fontFamily="monospace">
                      N
                    </text>
                    {details.airport.runways.map((rwy, idx) => {
                      const offset = (idx - (details.airport.runways.length - 1) / 2) * 12;
                      return (
                        <g
                          key={rwy.id}
                          transform={`translate(60, 60) rotate(${rwy.headingDeg}) translate(${offset}, 0)`}
                        >
                          <line
                            x1="0"
                            y1="-34"
                            x2="0"
                            y2="34"
                            stroke="#38bdf8"
                            strokeWidth="4"
                            strokeLinecap="round"
                          />
                        </g>
                      );
                    })}
                  </svg>
                  <div className="w-full space-y-1 text-[11px]">
                    {details.airport.runways.map((rwy) => (
                      <div key={rwy.id} className="flex justify-between font-mono text-slate-300">
                        <span>RWY {rwy.id}</span>
                        <span>
                          {rwy.lengthFt.toLocaleString()} ft · {rwy.surface}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Departures & Arrivals Board */}
              <div className="border border-slate-800 rounded-lg bg-[#070B12] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded-md">
                    <button
                      type="button"
                      onClick={() => setBoardTab('departures')}
                      className={`px-3 py-1 rounded text-xs font-medium inline-flex items-center gap-1.5 ${
                        boardTab === 'departures'
                          ? 'bg-sky-500/20 text-sky-200'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <PlaneTakeoff className="w-3.5 h-3.5" />
                      <span>Departures ({details.departures.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBoardTab('arrivals')}
                      className={`px-3 py-1 rounded text-xs font-medium inline-flex items-center gap-1.5 ${
                        boardTab === 'arrivals'
                          ? 'bg-sky-500/20 text-sky-200'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <PlaneLanding className="w-3.5 h-3.5" />
                      <span>Arrivals ({details.arrivals.length})</span>
                    </button>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {details.airport.isSimulated ? 'Simulated Demo Schedule' : 'Provider Board'}
                  </span>
                </div>

                {(boardTab === 'departures' ? details.departures : details.arrivals).length === 0 ? (
                  <div className="p-6 text-center text-slate-400">
                    No {boardTab} records provided by the active data source for {details.airport.iata}.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800/70 max-h-56 overflow-y-auto">
                    {(boardTab === 'departures' ? details.departures : details.arrivals).map((fl) => {
                      const peer = boardTab === 'departures' ? fl.destination : fl.origin;
                      const t = formatUtcAndLocal(
                        boardTab === 'departures'
                          ? fl.estimatedDepartureUtc ?? fl.scheduledDepartureUtc
                          : fl.estimatedArrivalUtc ?? fl.scheduledArrivalUtc,
                        details.airport.timezone
                      );
                      return (
                        <button
                          key={fl.id}
                          type="button"
                          onClick={() => onSelectFlight(fl)}
                          className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-slate-800/40 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono font-semibold text-sky-300 w-16 shrink-0">
                              {fl.flightNumber || fl.callsign}
                            </span>
                            <span className="text-slate-200 truncate">
                              {peer ? `${peer.iata} · ${peer.city}` : 'Unknown'}
                            </span>
                          </div>
                          <div className="flex items-center gap-4 font-mono tabular-nums text-slate-300 shrink-0">
                            <span>{fl.airlineIata || fl.airlineIcao}</span>
                            <span>{t.local}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Nearby Airports */}
              {details.nearbyAirports.length > 0 && (
                <div>
                  <h3 className="text-[11px] font-semibold text-slate-400 mb-2">
                    Nearby Major Airports in Catalog
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {details.nearbyAirports.map((nap) => (
                      <button
                        key={nap.iata}
                        type="button"
                        onClick={() => onSwitchAirport(nap.iata)}
                        className="p-2.5 rounded-lg border border-slate-800 bg-[#070B12] hover:border-sky-500/50 text-left transition-colors"
                      >
                        <div className="font-mono font-bold text-sky-300">{nap.iata}</div>
                        <div className="text-slate-200 truncate">{nap.city}</div>
                        <div className="text-[11px] text-slate-400 truncate">{nap.country}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
