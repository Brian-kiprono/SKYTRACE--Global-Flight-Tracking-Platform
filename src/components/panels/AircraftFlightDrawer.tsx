import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Crosshair,
  MapPin,
  Navigation,
  Plane,
  X,
} from 'lucide-react';
import { apiClient } from '../../services/apiClient';
import type {
  AircraftState,
  FlightRecord,
  UserPreferences,
  UserWatchlist,
} from '../../types/aviation';
import {
  formatAltitude,
  formatCoords,
  formatDistance,
  formatRelativeAge,
  formatSpeed,
  formatUtcAndLocal,
  formatVerticalRate,
  statusLabel,
} from '../../utils/units';

interface AircraftFlightDrawerProps {
  aircraft: AircraftState;
  preferences: UserPreferences;
  followSelected: boolean;
  isAuthenticated: boolean;
  watchlist: UserWatchlist | null;
  onToggleFollow: () => void;
  onClose: () => void;
  onSelectAirportCode: (iataOrIcao: string) => void;
  onToggleWatchlist: (kind: 'flight' | 'aircraft', id: string) => void;
  onRequireSignIn: () => void;
}

export function AircraftFlightDrawer({
  aircraft,
  preferences,
  followSelected,
  isAuthenticated,
  watchlist,
  onToggleFollow,
  onClose,
  onSelectAirportCode,
  onToggleWatchlist,
  onRequireSignIn,
}: AircraftFlightDrawerProps) {
  const [flightDetail, setFlightDetail] = useState<FlightRecord | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingDetail(true);
    const key = aircraft.flightNumber || aircraft.callsign || aircraft.icao24;
    apiClient
      .getFlightById(key, aircraft.dataSource)
      .then((res) => {
        if (active) setFlightDetail(res);
      })
      .catch(() => {
        if (active) setFlightDetail(null);
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [aircraft.icao24, aircraft.flightNumber, aircraft.callsign, aircraft.dataSource]);

  const flightId = flightDetail?.id ?? aircraft.flightNumber ?? aircraft.icao24;
  const isFlightSaved = watchlist?.savedFlightIds.includes(flightId) ?? false;
  const isAircraftSaved = watchlist?.favoriteAircraftIcao24.includes(aircraft.icao24) ?? false;

  const depSched = formatUtcAndLocal(
    flightDetail?.scheduledDepartureUtc ?? null,
    flightDetail?.origin?.timezone
  );
  const depActualOrEst = formatUtcAndLocal(
    flightDetail?.actualDepartureUtc ?? flightDetail?.estimatedDepartureUtc ?? null,
    flightDetail?.origin?.timezone
  );
  const arrSched = formatUtcAndLocal(
    flightDetail?.scheduledArrivalUtc ?? null,
    flightDetail?.destination?.timezone
  );
  const arrEst = formatUtcAndLocal(
    flightDetail?.estimatedArrivalUtc ?? null,
    flightDetail?.destination?.timezone
  );

  return (
    <aside
      aria-label="Selected aircraft and flight telemetry"
      className="fixed sm:absolute bottom-14 sm:bottom-3 right-0 sm:right-3 sm:top-3 w-full sm:w-[380px] max-h-[58vh] sm:max-h-[calc(100%-24px)] bg-[#0B111E]/96 border-t sm:border border-slate-800 sm:rounded-lg shadow-2xl z-20 flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-800 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Plane className="w-4 h-4 text-sky-400 shrink-0" />
            <h2 className="font-display text-base font-bold text-white truncate font-mono">
              {aircraft.flightNumber || aircraft.callsign || aircraft.icao24.toUpperCase()}
            </h2>
            {aircraft.callsign && aircraft.flightNumber && (
              <span className="text-xs font-mono text-slate-400">· {aircraft.callsign}</span>
            )}
          </div>
          <p className="text-xs text-slate-300 truncate mt-0.5">
            {aircraft.airlineName || aircraft.originCountry || 'Operator unavailable'}
            {aircraft.aircraftModel ? ` · ${aircraft.aircraftModel}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Deselect aircraft"
          className="w-8 h-8 rounded-md border border-slate-800 bg-slate-900/70 text-slate-400 hover:text-white flex items-center justify-center shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Honest Data Source & Freshness Strip */}
      <div
        className={`px-4 py-1.5 text-[11px] border-b flex items-center justify-between gap-2 ${
          aircraft.isSimulated
            ? 'bg-amber-950/30 border-amber-800/40 text-amber-200'
            : aircraft.isStale
              ? 'bg-rose-950/30 border-rose-800/40 text-rose-200'
              : 'bg-slate-900/60 border-slate-800 text-slate-300'
        }`}
      >
        <span className="flex items-center gap-1.5 truncate">
          {aircraft.isStale && <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />}
          <span>
            {aircraft.isSimulated ? 'Simulated Demo' : `Live (${aircraft.dataSource})`} ·{' '}
            {statusLabel(aircraft.flightStatus)}
          </span>
        </span>
        <span className="font-mono tabular-nums shrink-0">
          {aircraft.isStale ? 'STALE · ' : ''}
          {formatRelativeAge(aircraft.lastObservedAt)}
        </span>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        {/* Route & Schedule Block */}
        {flightDetail?.origin && flightDetail?.destination ? (
          <div className="border border-slate-800 rounded-lg p-3 bg-[#070B12] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onSelectAirportCode(flightDetail.origin!.iata)}
                className="text-left group"
              >
                <div className="font-mono text-lg font-bold text-white group-hover:text-sky-300 transition-colors">
                  {flightDetail.origin.iata}
                </div>
                <div className="text-[11px] text-slate-400 truncate max-w-[120px]">
                  {flightDetail.origin.city}
                </div>
              </button>

              <div className="flex-1 flex flex-col items-center px-2">
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-sky-400 rounded-full transition-all"
                    style={{ width: `${flightDetail.progressPercent ?? 0}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono text-slate-400 mt-1">
                  {flightDetail.progressPercent ?? 0}% est. progress
                </span>
              </div>

              <button
                type="button"
                onClick={() => onSelectAirportCode(flightDetail.destination!.iata)}
                className="text-right group"
              >
                <div className="font-mono text-lg font-bold text-white group-hover:text-sky-300 transition-colors">
                  {flightDetail.destination.iata}
                </div>
                <div className="text-[11px] text-slate-400 truncate max-w-[120px]">
                  {flightDetail.destination.city}
                </div>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800/80 text-[11px]">
              <div>
                <div className="text-slate-400">Departure</div>
                <div className="text-slate-200 font-mono tabular-nums mt-0.5">
                  Sched: {depSched.local}
                </div>
                <div className="text-sky-300 font-mono tabular-nums">
                  {flightDetail.actualDepartureUtc ? 'Actual' : 'Est'}: {depActualOrEst.local}
                </div>
              </div>
              <div className="text-right">
                <div className="text-slate-400">Arrival</div>
                <div className="text-slate-200 font-mono tabular-nums mt-0.5">
                  Sched: {arrSched.local}
                </div>
                <div className="text-amber-300 font-mono tabular-nums">
                  Est: {arrEst.local}
                </div>
              </div>
            </div>

            {flightDetail.distanceTotalKm !== null && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px] text-slate-400">
                <span>
                  Flown (est):{' '}
                  <strong className="text-slate-200 font-mono">
                    {formatDistance(flightDetail.distanceFlownKm, preferences.distanceUnit)}
                  </strong>
                </span>
                <span>
                  Remaining (est):{' '}
                  <strong className="text-slate-200 font-mono">
                    {formatDistance(flightDetail.distanceRemainingKm, preferences.distanceUnit)}
                  </strong>
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="border border-slate-800 rounded-lg p-3 bg-[#070B12] text-slate-400 text-[11px]">
            {loadingDetail
              ? 'Resolving route metadata...'
              : 'Origin and destination route information is not supplied by this ADS-B feed.'}
          </div>
        )}

        {/* Live Telemetry Grid */}
        <div>
          <h3 className="text-[11px] font-semibold text-slate-400 mb-2">
            Observed Aircraft Telemetry
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded bg-[#070B12] border border-slate-800/90">
              <div className="text-[11px] text-slate-400">Barometric Altitude</div>
              <div className="font-mono text-sm font-semibold text-white tabular-nums mt-0.5">
                {aircraft.onGround
                  ? 'On Ground'
                  : formatAltitude(aircraft.barometricAltitudeM, preferences.altitudeUnit)}
              </div>
            </div>
            <div className="p-2.5 rounded bg-[#070B12] border border-slate-800/90">
              <div className="text-[11px] text-slate-400">Ground Speed</div>
              <div className="font-mono text-sm font-semibold text-white tabular-nums mt-0.5">
                {formatSpeed(aircraft.groundSpeedKts, preferences.speedUnit)}
              </div>
            </div>
            <div className="p-2.5 rounded bg-[#070B12] border border-slate-800/90">
              <div className="text-[11px] text-slate-400">Vertical Rate</div>
              <div className="font-mono text-sm font-semibold text-white tabular-nums mt-0.5">
                {formatVerticalRate(aircraft.verticalRateFpm, preferences.altitudeUnit)}
              </div>
            </div>
            <div className="p-2.5 rounded bg-[#070B12] border border-slate-800/90">
              <div className="text-[11px] text-slate-400">True Track / Heading</div>
              <div className="font-mono text-sm font-semibold text-white tabular-nums mt-0.5">
                {aircraft.headingDeg !== null ? `${aircraft.headingDeg}°` : 'Unavailable'}
              </div>
            </div>
          </div>
        </div>

        {/* Airframe & Transponder Metadata */}
        <div className="border border-slate-800 rounded-lg divide-y divide-slate-800/80 bg-[#070B12]">
          <div className="px-3 py-2 flex justify-between">
            <span className="text-slate-400">ICAO24 Hex</span>
            <span className="font-mono text-slate-200 uppercase">{aircraft.icao24}</span>
          </div>
          <div className="px-3 py-2 flex justify-between">
            <span className="text-slate-400">Registration</span>
            <span className="font-mono text-slate-200">
              {aircraft.registration || 'Unavailable'}
            </span>
          </div>
          <div className="px-3 py-2 flex justify-between">
            <span className="text-slate-400">Aircraft Type</span>
            <span className="font-mono text-slate-200">
              {aircraft.aircraftType || 'Unavailable'}
            </span>
          </div>
          <div className="px-3 py-2 flex justify-between">
            <span className="text-slate-400">Squawk Code</span>
            <span className="font-mono text-slate-200">{aircraft.squawk || 'Unavailable'}</span>
          </div>
          <div className="px-3 py-2 flex justify-between">
            <span className="text-slate-400">Coordinates</span>
            <span className="font-mono text-slate-200 tabular-nums">
              {formatCoords(aircraft.latitude, aircraft.longitude)}
            </span>
          </div>
          <div className="px-3 py-2 flex justify-between">
            <span className="text-slate-400">Observed Trail Points</span>
            <span className="font-mono text-slate-200 tabular-nums">
              {aircraft.observedTrail.length}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={onToggleFollow}
            className={`flex-1 min-w-[130px] h-9 px-3 rounded-md border font-medium flex items-center justify-center gap-1.5 transition-colors ${
              followSelected
                ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>{followSelected ? 'Following Camera' : 'Follow Aircraft'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              isAuthenticated
                ? onToggleWatchlist('flight', flightId)
                : onRequireSignIn()
            }
            className={`h-9 px-3 rounded-md border font-medium flex items-center justify-center gap-1.5 transition-colors ${
              isFlightSaved
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>{isFlightSaved ? 'Saved' : 'Save Flight'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              isAuthenticated
                ? onToggleWatchlist('aircraft', aircraft.icao24)
                : onRequireSignIn()
            }
            className={`h-9 px-3 rounded-md border font-medium flex items-center justify-center gap-1.5 transition-colors ${
              isAircraftSaved
                ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>{isAircraftSaved ? 'Airframe Saved' : 'Watch Airframe'}</span>
          </button>

          {aircraft.originIata && (
            <button
              type="button"
              onClick={() => onSelectAirportCode(aircraft.originIata!)}
              className="h-9 px-3 rounded-md border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 flex items-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5 text-sky-400" />
              <span>{aircraft.originIata}</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
