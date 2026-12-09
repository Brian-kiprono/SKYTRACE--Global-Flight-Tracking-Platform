import type {
  AircraftAirframeRecord,
  AircraftFilterParams,
  AircraftState,
  AirlineRecord,
  AirportRecord,
  FlightRecord,
  FlightStatus,
  GeoBounds,
  ObservedTrailPoint,
} from '../../src/types/aviation.ts';
import { getEnv } from '../config/env.ts';
import type { CacheStore } from '../repositories/cacheStore.ts';
import { haversineDistanceKm, isValidCoordinate } from '../utils/geo.ts';
import { logger } from '../utils/logger.ts';
import { GLOBAL_AIRLINES, GLOBAL_AIRPORTS } from './referenceCatalog.ts';
import type { AviationDataProvider, AviationProviderHealth, PaginatedResult } from './types.ts';

type OpenSkyStateVector = [
  string, // 0: icao24
  string | null, // 1: callsign
  string, // 2: origin_country
  number | null, // 3: time_position
  number, // 4: last_contact
  number | null, // 5: longitude
  number | null, // 6: latitude
  number | null, // 7: baro_altitude (meters)
  boolean, // 8: on_ground
  number | null, // 9: velocity (m/s)
  number | null, // 10: true_track (deg)
  number | null, // 11: vertical_rate (m/s)
  number[] | null, // 12: sensors
  number | null, // 13: geo_altitude (meters)
  string | null, // 14: squawk
  boolean, // 15: spi
  number, // 16: position_source
];

interface OpenSkyResponse {
  time: number;
  states: OpenSkyStateVector[] | null;
}

const MAX_TRAIL_POINTS = 25;
const STALE_THRESHOLD_SEC = 60;

export class OpenSkyAviationProvider implements AviationDataProvider {
  readonly id = 'opensky' as const;
  readonly label = 'OpenSky Network (Live ADS-B)';
  readonly isSimulated = false;
  readonly attribution = 'Live ADS-B state vectors provided by The OpenSky Network';

  private readonly cache: CacheStore;
  private readonly airports: AirportRecord[];
  private readonly airlineByIcao: Map<string, (typeof GLOBAL_AIRLINES)[number]>;
  private readonly trailBuffer = new Map<string, ObservedTrailPoint[]>();
  private readonly latestByIcao = new Map<string, AircraftState>();

  private lastSyncAt: number | null = null;
  private rateLimitedUntil = 0;
  private backoffMs = 15000;
  private lastError: string | null = null;

  constructor(cache: CacheStore) {
    this.cache = cache;
    this.airports = GLOBAL_AIRPORTS.map((a) => ({
      ...a,
      dataSource: 'opensky',
      isSimulated: false,
    }));
    this.airlineByIcao = new Map(GLOBAL_AIRLINES.map((al) => [al.icao, al]));
  }

  isConfigured(): boolean {
    return true; // OpenSky offers both unauthenticated public access and authenticated access
  }

  getHealth(): AviationProviderHealth {
    return {
      provider: 'opensky',
      configured: true,
      isSimulated: false,
      lastSyncAt: this.lastSyncAt,
      rateLimited: Date.now() < this.rateLimitedUntil,
      lastError: this.lastError,
    };
  }

  private buildHeaders(): Record<string, string> {
    const env = getEnv();
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'SKYTRACE-Aviation-Platform/1.0',
    };
    if (env.OPENSKY_USERNAME && env.OPENSKY_PASSWORD) {
      const encoded = Buffer.from(`${env.OPENSKY_USERNAME}:${env.OPENSKY_PASSWORD}`).toString(
        'base64'
      );
      headers.Authorization = `Basic ${encoded}`;
    }
    return headers;
  }

  private normalizeVector(vec: OpenSkyStateVector, nowMs: number): AircraftState | null {
    const icao24 = (vec[0] ?? '').trim().toLowerCase();
    const lon = vec[5];
    const lat = vec[6];
    if (!icao24 || !isValidCoordinate(lat, lon)) {
      return null;
    }

    const rawCallsign = vec[1]?.trim() || null;
    const airlinePrefix = rawCallsign ? rawCallsign.slice(0, 3).toUpperCase() : '';
    const matchedAirline = this.airlineByIcao.get(airlinePrefix) ?? null;

    const lastContactSec = vec[3] ?? vec[4];
    const lastObservedAt = lastContactSec ? lastContactSec * 1000 : nowMs;
    const positionAgeSec = Math.max(0, Math.round((nowMs - lastObservedAt) / 1000));
    const isStale = positionAgeSec > STALE_THRESHOLD_SEC;

    const prev = this.latestByIcao.get(icao24);
    if (prev && lastObservedAt < prev.lastObservedAt) {
      return prev; // Reject out-of-order state messages
    }

    const groundSpeedKts =
      typeof vec[9] === 'number' && Number.isFinite(vec[9])
        ? Math.round(vec[9] * 1.94384)
        : null;
    const verticalRateFpm =
      typeof vec[11] === 'number' && Number.isFinite(vec[11])
        ? Math.round(vec[11] * 196.8504)
        : null;

    let flightStatus: FlightStatus = 'en_route';
    if (vec[8]) {
      flightStatus = 'landed';
    } else if ((verticalRateFpm ?? 0) > 350) {
      flightStatus = 'climbing';
    } else if ((verticalRateFpm ?? 0) < -350) {
      flightStatus = 'descending';
    }

    const existingTrail = this.trailBuffer.get(icao24) ?? [];
    const lastPt = existingTrail[existingTrail.length - 1];
    if (
      !lastPt ||
      lastPt.timestamp < lastObservedAt &&
        (Math.abs(lastPt.lat - lat!) > 0.001 || Math.abs(lastPt.lon - lon!) > 0.001)
    ) {
      existingTrail.push({
        lat: Number(lat!.toFixed(5)),
        lon: Number(lon!.toFixed(5)),
        altM: vec[7] ?? null,
        timestamp: lastObservedAt,
      });
      if (existingTrail.length > MAX_TRAIL_POINTS) {
        existingTrail.shift();
      }
      this.trailBuffer.set(icao24, existingTrail);
    }

    const state: AircraftState = {
      icao24,
      callsign: rawCallsign,
      registration: null, // OpenSky state vector does not supply airframe registration directly
      aircraftType: null,
      aircraftModel: null,
      category: 'unknown',
      airlineIcao: matchedAirline ? matchedAirline.icao : airlinePrefix || null,
      airlineName: matchedAirline ? matchedAirline.name : null,
      originCountry: vec[2] || null,
      latitude: Number(lat!.toFixed(5)),
      longitude: Number(lon!.toFixed(5)),
      barometricAltitudeM: vec[7] !== null ? Math.round(vec[7]) : null,
      geometricAltitudeM: vec[13] !== null ? Math.round(vec[13]) : null,
      groundSpeedKts,
      headingDeg:
        typeof vec[10] === 'number' && Number.isFinite(vec[10]) ? Math.round(vec[10]) : null,
      verticalRateFpm,
      squawk: vec[14] || null,
      onGround: Boolean(vec[8]),
      lastObservedAt,
      positionAgeSec,
      isStale,
      originIata: null, // Honest: OpenSky ADS-B states do not provide origin/destination
      originIcao: null,
      destinationIata: null,
      destinationIcao: null,
      flightNumber: null,
      flightStatus,
      observedTrail: [...existingTrail],
      dataSource: 'opensky',
      isSimulated: false,
    };

    this.latestByIcao.set(icao24, state);
    return state;
  }

  private buildUrl(bounds?: GeoBounds): string {
    const base = 'https://opensky-network.org/api/states/all';
    if (!bounds) return base;
    const params = new URLSearchParams({
      lamin: Math.max(-90, bounds.lamin).toFixed(3),
      lomin: Math.max(-180, bounds.lomin).toFixed(3),
      lamax: Math.min(90, bounds.lamax).toFixed(3),
      lomax: Math.min(180, bounds.lomax).toFixed(3),
    });
    return `${base}?${params.toString()}`;
  }

  async getAircraft(filters?: AircraftFilterParams): Promise<AircraftState[]> {
    const now = Date.now();
    const boundsKey = filters?.bounds
      ? `${filters.bounds.lamin.toFixed(1)}_${filters.bounds.lomin.toFixed(1)}_${filters.bounds.lamax.toFixed(1)}_${filters.bounds.lomax.toFixed(1)}`
      : 'global';
    const cacheKey = `opensky:states:${boundsKey}`;

    const cached = await this.cache.get<AircraftState[]>(cacheKey);
    if (cached) {
      return this.applyFilters(cached, filters);
    }

    if (now < this.rateLimitedUntil) {
      const fallback = Array.from(this.latestByIcao.values());
      return this.applyFilters(fallback, filters);
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const url = this.buildUrl(filters?.bounds);
      const response = await fetch(url, {
        headers: this.buildHeaders(),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (response.status === 429) {
        this.backoffMs = Math.min(120000, this.backoffMs * 2);
        this.rateLimitedUntil = Date.now() + this.backoffMs;
        this.lastError = `OpenSky rate limit reached (429). Retrying after ${Math.round(
          this.backoffMs / 1000
        )}s.`;
        logger.warn('OpenSky rate limit hit', { backoffMs: this.backoffMs });
        return this.applyFilters(Array.from(this.latestByIcao.values()), filters);
      }

      if (!response.ok) {
        this.lastError = `OpenSky API returned HTTP ${response.status}`;
        logger.warn('OpenSky non-OK response', { status: response.status });
        return this.applyFilters(Array.from(this.latestByIcao.values()), filters);
      }

      const payload = (await response.json()) as OpenSkyResponse;
      this.backoffMs = 15000;
      this.rateLimitedUntil = 0;
      this.lastError = null;
      this.lastSyncAt = Date.now();

      const seenIcao = new Set<string>();
      const normalized: AircraftState[] = [];
      for (const vec of payload.states ?? []) {
        const st = this.normalizeVector(vec, this.lastSyncAt);
        if (st && !seenIcao.has(st.icao24)) {
          seenIcao.add(st.icao24);
          normalized.push(st);
        }
      }

      // Limit unclustered global cache size safely while preserving full regional viewports
      const bounded = normalized.slice(0, 2500);
      await this.cache.set(cacheKey, bounded, 12000);
      return this.applyFilters(bounded, filters);
    } catch (err) {
      this.lastError =
        err instanceof Error ? `OpenSky upstream unavailable: ${err.message}` : 'OpenSky fetch failed';
      logger.warn('OpenSky fetch error', { error: this.lastError });
      return this.applyFilters(Array.from(this.latestByIcao.values()), filters);
    }
  }

  private applyFilters(items: AircraftState[], filters?: AircraftFilterParams): AircraftState[] {
    if (!filters) return items;
    return items.filter((ac) => {
      if (filters.q) {
        const q = filters.q.trim().toLowerCase();
        const hay = [ac.icao24, ac.callsign, ac.airlineName, ac.originCountry, ac.squawk]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filters.country && !ac.originCountry?.toLowerCase().includes(filters.country.toLowerCase())) {
        return false;
      }
      if (filters.airline) {
        const a = filters.airline.toLowerCase();
        if (!(ac.airlineIcao?.toLowerCase().includes(a) || ac.airlineName?.toLowerCase().includes(a))) {
          return false;
        }
      }
      if (filters.status && filters.status !== 'all' && ac.flightStatus !== filters.status) {
        return false;
      }
      if (filters.freshness === 'live' && ac.isStale) return false;
      if (filters.freshness === 'stale' && !ac.isStale) return false;
      const altFt = ac.barometricAltitudeM !== null ? ac.barometricAltitudeM * 3.28084 : 0;
      if (filters.minAltFt !== undefined && altFt < filters.minAltFt) return false;
      if (filters.maxAltFt !== undefined && altFt > filters.maxAltFt) return false;
      if (filters.minSpeedKts !== undefined && (ac.groundSpeedKts ?? 0) < filters.minSpeedKts) {
        return false;
      }
      if (filters.maxSpeedKts !== undefined && (ac.groundSpeedKts ?? 0) > filters.maxSpeedKts) {
        return false;
      }
      return true;
    });
  }

  async getAircraftById(icao24: string): Promise<AircraftState | null> {
    const clean = icao24.trim().toLowerCase();
    const cached = this.latestByIcao.get(clean);
    if (cached) return cached;
    const states = await this.getAircraft();
    return states.find((s) => s.icao24 === clean) ?? null;
  }

  private stateToFlight(ac: AircraftState): FlightRecord {
    return {
      id: `opensky-${ac.icao24}`,
      flightNumber: null, // Honest: OpenSky ADS-B vector provides callsign, not commercial IATA flight number
      callsign: ac.callsign,
      icao24: ac.icao24,
      registration: ac.registration,
      aircraftType: ac.aircraftType,
      aircraftModel: ac.aircraftModel,
      airlineName: ac.airlineName,
      airlineIata: null,
      airlineIcao: ac.airlineIcao,
      origin: null,
      destination: null,
      scheduledDepartureUtc: null,
      estimatedDepartureUtc: null,
      actualDepartureUtc: null,
      scheduledArrivalUtc: null,
      estimatedArrivalUtc: null,
      actualArrivalUtc: null,
      status: ac.flightStatus,
      distanceTotalKm: null,
      distanceFlownKm: null,
      distanceRemainingKm: null,
      progressPercent: null,
      liveState: ac,
      dataSource: 'opensky',
      isSimulated: false,
      lastUpdatedAt: ac.lastObservedAt,
    };
  }

  async getFlights(params?: {
    q?: string;
    status?: string;
    airline?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<FlightRecord>> {
    const page = Math.max(1, params?.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 25));
    const states = await this.getAircraft({
      q: params?.q,
      status: (params?.status as FlightStatus) ?? 'all',
      airline: params?.airline,
    });
    const records = states.map((s) => this.stateToFlight(s));
    const total = records.length;
    const start = (page - 1) * pageSize;
    return {
      items: records.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      dataSource: 'opensky',
      isSimulated: false,
      fetchedAt: this.lastSyncAt ?? Date.now(),
    };
  }

  async getFlightById(idOrCallsign: string): Promise<FlightRecord | null> {
    const key = idOrCallsign.trim().toLowerCase().replace(/^opensky-/, '');
    const states = Array.from(this.latestByIcao.values());
    const match =
      states.find((s) => s.icao24 === key || s.callsign?.toLowerCase() === key) ??
      (await this.getAircraftById(key));
    return match ? this.stateToFlight(match) : null;
  }

  async getAirports(params?: {
    q?: string;
    country?: string;
    region?: string;
    bounds?: GeoBounds;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<AirportRecord>> {
    const page = Math.max(1, params?.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 50));
    let items = this.airports;
    if (params?.q) {
      const q = params.q.trim().toLowerCase();
      items = items.filter((a) =>
        [a.name, a.iata, a.icao, a.city, a.country, a.region].join(' ').toLowerCase().includes(q)
      );
    }
    if (params?.country) {
      items = items.filter((a) => a.country.toLowerCase() === params.country!.toLowerCase());
    }
    if (params?.region && params.region !== 'all') {
      items = items.filter((a) => a.region.toLowerCase() === params.region!.toLowerCase());
    }
    const start = (page - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize),
      total: items.length,
      page,
      pageSize,
      dataSource: 'opensky',
      isSimulated: false,
      fetchedAt: Date.now(),
    };
  }

  async getAirportById(code: string) {
    const upper = code.trim().toUpperCase();
    const airport = this.airports.find((a) => a.iata === upper || a.icao === upper);
    if (!airport) return null;
    const nearbyAirports = this.airports
      .filter((other) => other.iata !== airport.iata)
      .map((other) => ({
        airport: other,
        dist: haversineDistanceKm(airport.latitude, airport.longitude, other.latitude, other.longitude),
      }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 4)
      .map((x) => x.airport);
    return { airport, departures: [], arrivals: [], nearbyAirports };
  }

  async getAirlines(params?: { q?: string; country?: string; page?: number; pageSize?: number }) {
    const page = Math.max(1, params?.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 30));
    const states = Array.from(this.latestByIcao.values());
    let items: AirlineRecord[] = GLOBAL_AIRLINES.map((al) => ({
      ...al,
      activeFlightCount: states.filter((s) => s.airlineIcao === al.icao).length,
      dataSource: 'opensky',
      isSimulated: false,
    }));
    if (params?.q) {
      const q = params.q.trim().toLowerCase();
      items = items.filter((a) =>
        [a.name, a.iata, a.icao, a.callsign ?? '', a.country].join(' ').toLowerCase().includes(q)
      );
    }
    const start = (page - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize),
      total: items.length,
      page,
      pageSize,
      dataSource: 'opensky' as const,
      isSimulated: false,
      fetchedAt: Date.now(),
    };
  }

  async getAirlineById(code: string) {
    const upper = code.trim().toUpperCase();
    const al = GLOBAL_AIRLINES.find((a) => a.iata === upper || a.icao === upper);
    if (!al) return null;
    const matching = Array.from(this.latestByIcao.values()).filter((s) => s.airlineIcao === al.icao);
    return {
      airline: {
        ...al,
        activeFlightCount: matching.length,
        dataSource: 'opensky' as const,
        isSimulated: false,
      },
      activeFlights: matching.map((m) => this.stateToFlight(m)),
      fleet: [],
    };
  }

  async getAircraftDetails(params?: { q?: string; category?: string; page?: number; pageSize?: number }) {
    const page = Math.max(1, params?.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 30));
    let items: AircraftAirframeRecord[] = Array.from(this.latestByIcao.values()).map((s) => ({
      icao24: s.icao24,
      registration: s.registration,
      manufacturer: null,
      model: s.aircraftModel,
      typeCode: s.aircraftType,
      category: s.category,
      operator: s.airlineName,
      airlineIcao: s.airlineIcao,
      registrationCountry: s.originCountry,
      builtYear: null,
      activeFlightNumber: s.callsign,
      lastSeenAt: s.lastObservedAt,
      dataSource: 'opensky',
      isSimulated: false,
    }));
    if (params?.q) {
      const q = params.q.trim().toLowerCase();
      items = items.filter((a) =>
        [a.icao24, a.operator, a.registrationCountry, a.activeFlightNumber]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }
    const start = (page - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize),
      total: items.length,
      page,
      pageSize,
      dataSource: 'opensky' as const,
      isSimulated: false,
      fetchedAt: Date.now(),
    };
  }

  async getAircraftAirframeById(icao24: string) {
    const state = await this.getAircraftById(icao24);
    if (!state) return null;
    return {
      airframe: {
        icao24: state.icao24,
        registration: state.registration,
        manufacturer: null,
        model: state.aircraftModel,
        typeCode: state.aircraftType,
        category: state.category,
        operator: state.airlineName,
        airlineIcao: state.airlineIcao,
        registrationCountry: state.originCountry,
        builtYear: null,
        activeFlightNumber: state.callsign,
        lastSeenAt: state.lastObservedAt,
        dataSource: 'opensky' as const,
        isSimulated: false,
      },
      liveState: state,
      currentFlight: this.stateToFlight(state),
    };
  }

  async getFlightHistory(icao24: string): Promise<ObservedTrailPoint[]> {
    return this.trailBuffer.get(icao24.trim().toLowerCase()) ?? [];
  }

  async getRoute(originIata: string, destinationIata: string) {
    const origin = this.airports.find((a) => a.iata === originIata.toUpperCase());
    const destination = this.airports.find((a) => a.iata === destinationIata.toUpperCase());
    if (!origin || !destination) return null;
    return {
      origin,
      destination,
      distanceKm: Math.round(
        haversineDistanceKm(origin.latitude, origin.longitude, destination.latitude, destination.longitude)
      ),
    };
  }
}
