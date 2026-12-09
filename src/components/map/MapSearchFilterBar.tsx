import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Filter,
  Plane,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { REGIONAL_PRESETS } from '../../config/mapConfig';
import type {
  AircraftFilterParams,
  AircraftState,
  FlightStatus,
  UserPreferences,
} from '../../types/aviation';
import { formatFlightLevelOrAlt, formatSpeed, statusLabel } from '../../utils/units';

interface MapSearchFilterBarProps {
  aircraft: AircraftState[];
  filters: AircraftFilterParams;
  preferences: UserPreferences;
  selectedIcao24: string | null;
  onChangeFilters: (patch: Partial<AircraftFilterParams>) => void;
  onResetFilters: () => void;
  onSelectAircraft: (ac: AircraftState) => void;
  onJumpRegion: (lon: number, lat: number, zoom: number) => void;
}

export function MapSearchFilterBar({
  aircraft,
  filters,
  preferences,
  selectedIcao24,
  onChangeFilters,
  onResetFilters,
  onSelectAircraft,
  onJumpRegion,
}: MapSearchFilterBarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [searchDraft, setSearchDraft] = useState(filters.q ?? '');

  // Debounce search input by 250ms
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchDraft !== (filters.q ?? '')) {
        onChangeFilters({ q: searchDraft });
      }
    }, 250);
    return () => clearTimeout(t);
  }, [searchDraft, filters.q, onChangeFilters]);

  const activeFilterCount = [
    filters.airline,
    filters.aircraftType,
    filters.country,
    filters.airport,
    filters.minAltFt,
    filters.maxAltFt,
    filters.minSpeedKts,
    filters.status && filters.status !== 'all' ? filters.status : undefined,
    filters.freshness && filters.freshness !== 'all' ? filters.freshness : undefined,
  ].filter(Boolean).length;

  if (collapsed) {
    return (
      <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="h-10 px-3 bg-[#0B111E]/95 border border-slate-800 rounded-lg shadow-lg flex items-center gap-2 text-xs font-medium text-slate-200 hover:text-white hover:border-slate-700 transition-colors"
        >
          <Search className="w-3.5 h-3.5 text-sky-400" />
          <span>Search & Traffic</span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Search and flight filter panel"
      className="absolute top-3 left-3 z-10 w-[calc(100vw-24px)] sm:w-[348px] max-h-[calc(100%-24px)] flex flex-col bg-[#0B111E]/94 border border-slate-800 rounded-lg shadow-2xl overflow-hidden"
    >
      {/* Search Header */}
      <div className="p-3 border-b border-slate-800/90 space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Flight, callsign, ICAO24, airport, airline..."
              aria-label="Search flights, aircraft, or airports"
              className="w-full h-9 pl-8 pr-8 bg-[#070B12] border border-slate-700/80 rounded-md text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
            {searchDraft && (
              <button
                type="button"
                onClick={() => {
                  setSearchDraft('');
                  onChangeFilters({ q: '' });
                }}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            title="Toggle advanced filters"
            aria-label="Toggle advanced filters"
            className={`h-9 px-2.5 rounded-md border flex items-center gap-1 text-xs font-medium transition-colors shrink-0 ${
              showAdvanced || activeFilterCount > 0
                ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                : 'bg-[#070B12] border-slate-700/80 text-slate-300 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {activeFilterCount > 0 && <span className="font-mono">{activeFilterCount}</span>}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            title="Collapse panel"
            aria-label="Collapse search panel"
            className="h-9 w-8 rounded-md border border-slate-800 bg-[#070B12] text-slate-400 hover:text-white flex items-center justify-center shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Regional Exploration Jumps */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar">
          {REGIONAL_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onJumpRegion(preset.longitude, preset.latitude, preset.zoom)}
              className="px-2 py-1 text-[11px] font-medium rounded bg-slate-900/90 hover:bg-slate-800 text-slate-300 hover:text-sky-300 border border-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Expandable Multi-Criteria Filter Panel */}
      {showAdvanced && (
        <div className="p-3 bg-[#080D16] border-b border-slate-800 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-200 flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-sky-400" />
              Traffic Filters
            </span>
            <button
              type="button"
              onClick={() => {
                setSearchDraft('');
                onResetFilters();
              }}
              className="text-sky-400 hover:text-sky-300 text-[11px]"
            >
              Reset all
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Status</label>
              <select
                value={filters.status ?? 'all'}
                onChange={(e) =>
                  onChangeFilters({ status: e.target.value as FlightStatus | 'all' })
                }
                className="w-full h-8 px-2 bg-[#0B111E] border border-slate-700 rounded text-xs text-slate-200"
              >
                <option value="all">All Statuses</option>
                <option value="climbing">Climbing</option>
                <option value="en_route">En Route</option>
                <option value="descending">Descending</option>
                <option value="scheduled">On Ground / Scheduled</option>
                <option value="landed">Landed</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Freshness</label>
              <select
                value={filters.freshness ?? 'all'}
                onChange={(e) =>
                  onChangeFilters({
                    freshness: e.target.value as 'all' | 'live' | 'stale',
                  })
                }
                className="w-full h-8 px-2 bg-[#0B111E] border border-slate-700 rounded text-xs text-slate-200"
              >
                <option value="all">All Observations</option>
                <option value="live">Fresh (&lt; 60s)</option>
                <option value="stale">Stale (&gt; 60s)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Airline / Code</label>
              <input
                type="text"
                value={filters.airline ?? ''}
                onChange={(e) => onChangeFilters({ airline: e.target.value || undefined })}
                placeholder="e.g. KQA, BAW"
                className="w-full h-8 px-2 bg-[#0B111E] border border-slate-700 rounded text-xs text-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Airport (IATA/ICAO)</label>
              <input
                type="text"
                value={filters.airport ?? ''}
                onChange={(e) => onChangeFilters({ airport: e.target.value || undefined })}
                placeholder="e.g. NBO, LHR"
                className="w-full h-8 px-2 bg-[#0B111E] border border-slate-700 rounded text-xs text-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Min Alt (ft)</label>
              <input
                type="number"
                min={0}
                max={60000}
                step={1000}
                value={filters.minAltFt ?? ''}
                onChange={(e) =>
                  onChangeFilters({
                    minAltFt: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                placeholder="0"
                className="w-full h-8 px-2 bg-[#0B111E] border border-slate-700 rounded text-xs text-slate-200 font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Min Speed (kts)</label>
              <input
                type="number"
                min={0}
                max={900}
                step={25}
                value={filters.minSpeedKts ?? ''}
                onChange={(e) =>
                  onChangeFilters({
                    minSpeedKts: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                placeholder="0"
                className="w-full h-8 px-2 bg-[#0B111E] border border-slate-700 rounded text-xs text-slate-200 font-mono"
              />
            </div>
          </div>
        </div>
      )}

      {/* Viewport Aircraft Feed List */}
      <div className="hidden sm:flex flex-col flex-1 min-h-0 max-h-[340px]">
        <div className="px-3 py-2 border-b border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
          <span>Tracked Aircraft in Region</span>
          <span className="font-mono tabular-nums text-slate-300">
            {aircraft.length.toLocaleString()}
          </span>
        </div>

        <div className="overflow-y-auto divide-y divide-slate-800/60">
          {aircraft.length === 0 ? (
            <div className="p-5 text-center text-xs text-slate-400">
              No aircraft match the current viewport and filter criteria.
            </div>
          ) : (
            aircraft.slice(0, 40).map((ac) => {
              const selected = ac.icao24 === selectedIcao24;
              return (
                <button
                  key={ac.icao24}
                  type="button"
                  onClick={() => onSelectAircraft(ac)}
                  className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 transition-colors ${
                    selected
                      ? 'bg-sky-500/15 text-white'
                      : 'hover:bg-slate-800/50 text-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Plane className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span className="font-mono text-xs font-semibold truncate">
                        {ac.flightNumber || ac.callsign || ac.icao24.toUpperCase()}
                      </span>
                      {ac.originIata && ac.destinationIata && (
                        <span className="text-[11px] font-mono text-slate-400">
                          {ac.originIata} → {ac.destinationIata}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {ac.airlineName || ac.originCountry || 'Unknown operator'} ·{' '}
                      {ac.aircraftType || statusLabel(ac.flightStatus)}
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums text-[11px] shrink-0">
                    <div className="text-slate-200">
                      {ac.onGround
                        ? 'GND'
                        : formatFlightLevelOrAlt(ac.barometricAltitudeM, preferences.altitudeUnit)}
                    </div>
                    <div className="text-slate-400">
                      {formatSpeed(ac.groundSpeedKts, preferences.speedUnit)}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}
