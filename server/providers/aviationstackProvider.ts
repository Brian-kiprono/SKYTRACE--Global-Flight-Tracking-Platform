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

interface AviationstackFlightItem {
  flight_status?: string;
  departure?: {
    airport?: string;
    iata?: string;
    icao?: string;
    timezone?: string;
    scheduled?: string;
    estimated?: string;
    actual?: string;
  };
  arrival?: {
    airport?: string;
    iata?: string;
    icao?: string;
    timezone?: string;
    scheduled?: string;
    estimated?: string;
    actual?: string;
  };
  airline?: { name?: string; iata?: string; icao?: string };
  flight?: { number?: string; iata?: string; icao?: string };
  aircraft?: { registration?: string; iata?: string; icao?: string; icao24?: string } | null;
  live?: {
    updated?: string;
    latitude?: number;
    longitude?: number;
    altitude?: number;
    direction?: number;
    speed_horizontal?: number;
    speed_vertical?: number;
    is_ground?: boolean;
  } | null;
}

export class AviationstackProvider implements AviationDataProvider {
  readonly id = 'aviationstack' as const;
  readonly label = 'Aviationstack Commercial Flight API';
  readonly isSimulated = false;
  readonly attribution = 'Commercial flight schedules and live telemetry via Aviationstack';

  private readonly cache: CacheStore;
  private lastSyncAt: number | null = null;
  private lastError: string | null = null;

  constructor(cache: CacheStore) {
    this.cache = cache;
  }

  isConfigured(): boolean {
    return Boolean(getEnv().AVIATIONSTACK_API_KEY);
  }

  getHealth(): AviationProviderHealth {
    return {
      provider: 'aviationstack',
      configured: this.isConfigured(),
      isSimulated: false,
      lastSyncAt: this.lastSyncAt,
      rateLimited: false,
      lastError: this.isConfigured()
        ? this.lastError
        : 'AVIATIONSTACK_API_KEY is not configured in server environment.',
    };
  }

  private mapStatus(raw?: string): FlightStatus {
    switch (raw) {
      case 'active':
        return 'en_route';
      case 'scheduled':
        return 'scheduled';
      case 'landed':
        return 'landed';
      case 'cancelled':
        return 'cancelled';
      case 'incident':
      case 'diverted':
        return 'delayed';
      default:
        return 'unknown';
    }
  }

  private async fetchFlightsRaw(): Promise<AviationstackFlightItem[]> {
    const key = getEnv().AVIATIONSTACK_API_KEY;
    if (!key) return [];

    const cacheKey = 'aviationstack:flights:active';
    const cached = await this.cache.get<AviationstackFlightItem[]>(cacheKey);
    if (cached) return cached;

    try {
      const url = new URL('https://api.aviationstack.com/v1/flights');
      url.searchParams.set('access_key', key);
      url.searchParams.set('flight_status', 'active');
      url.searchParams.set('limit', '100');

      const res = await fetch(url.toString());
      if (!res.ok) {
        this.lastError = `Aviationstack HTTP ${res.status}`;
        return [];
      }
      const json = (await res.json()) as { data?: AviationstackFlightItem[]; error?: { message?: string } };
      if (json.error) {
        this.lastError = json.error.message ?? 'Aviationstack error';
        return [];
      }
      this.lastSyncAt = Date.now();
      this.lastError = null;
      const rows = json.data ?? [];
      await this.cache.set(cacheKey, rows, 30000);
      return rows;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Aviationstack request failed';
      logger.warn('Aviationstack fetch error', { error: this.lastError });
      return [];
    }
  }

  async getAircraft(filters?: AircraftFilterParams): Promise<AircraftState[]> {
    const rows = await this.fetchFlightsRaw();
    const now = Date.now();
    const states: AircraftState[] = [];
    for (const row of rows) {
      if (!row.live || !isValidCoordinate(row.live.latitude, row.live.longitude)) continue;
      const updatedMs = row.live.updated ? Date.parse(row.live.updated) : now;
      const ageSec = Math.max(0, Math.round((now - updatedMs) / 1000));
      const icao24 = (row.aircraft?.icao24 ?? row.flight?.icao ?? row.flight?.iata ?? '').toLowerCase();
      if (!icao24) continue;
      states.push({
        icao24,
        callsign: row.flight?.icao ?? null,
        registration: row.aircraft?.registration ?? null,
        aircraftType: row.aircraft?.icao ?? row.aircraft?.iata ?? null,
        aircraftModel: null,
        category: 'unknown',
        airlineIcao: row.airline?.icao ?? null,
        airlineName: row.airline?.name ?? null,
        originCountry: null,
        latitude: row.live.latitude!,
        longitude: row.live.longitude!,
        barometricAltitudeM: row.live.altitude ?? null,
        geometricAltitudeM: null,
        groundSpeedKts: row.live.speed_horizontal ? Math.round(row.live.speed_horizontal * 0.539957) : null,
        headingDeg: row.live.direction ?? null,
        verticalRateFpm: row.live.speed_vertical ? Math.round(row.live.speed_vertical * 196.8504) : null,
        squawk: null,
        onGround: Boolean(row.live.is_ground),
        lastObservedAt: updatedMs,
        positionAgeSec: ageSec,
        isStale: ageSec > 120,
        originIata: row.departure?.iata ?? null,
        originIcao: row.departure?.icao ?? null,
        destinationIata: row.arrival?.iata ?? null,
        destinationIcao: row.arrival?.icao ?? null,
        flightNumber: row.flight?.iata ?? null,
        flightStatus: this.mapStatus(row.flight_status),
        observedTrail: [],
        dataSource: 'aviationstack',
        isSimulated: false,
      });
    }
    if (!filters?.q) return states;
    const q = filters.q.toLowerCase();
    return states.filter((s) =>
      [s.callsign, s.flightNumber, s.airlineName, s.registration].filter(Boolean).join(' ').toLowerCase().includes(q)
    );
  }

  async getAircraftById(icao24: string) {
    const all = await this.getAircraft();
    return all.find((a) => a.icao24 === icao24.toLowerCase()) ?? null;
  }

  async getFlights(params?: {
    q?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<FlightRecord>> {
    const rows = await this.fetchFlightsRaw();
    const page = Math.max(1, params?.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 25));
    const records: FlightRecord[] = rows.map((row, idx) => ({
      id: `avstack-${row.flight?.iata ?? row.flight?.icao ?? idx}`,
      flightNumber: row.flight?.iata ?? null,
      callsign: row.flight?.icao ?? null,
      icao24: (row.aircraft?.icao24 ?? `av-${idx}`).toLowerCase(),
      registration: row.aircraft?.registration ?? null,
      aircraftType: row.aircraft?.icao ?? null,
      aircraftModel: null,
      airlineName: row.airline?.name ?? null,
      airlineIata: row.airline?.iata ?? null,
      airlineIcao: row.airline?.icao ?? null,
      origin: row.departure?.iata
        ? {
            iata: row.departure.iata,
            icao: row.departure.icao ?? '',
            name: row.departure.airport ?? row.departure.iata,
            city: '',
            country: '',
            latitude: 0,
            longitude: 0,
            timezone: row.departure.timezone ?? 'UTC',
          }
        : null,
      destination: row.arrival?.iata
        ? {
            iata: row.arrival.iata,
            icao: row.arrival.icao ?? '',
            name: row.arrival.airport ?? row.arrival.iata,
            city: '',
            country: '',
            latitude: 0,
            longitude: 0,
            timezone: row.arrival.timezone ?? 'UTC',
          }
        : null,
      scheduledDepartureUtc: row.departure?.scheduled ?? null,
      estimatedDepartureUtc: row.departure?.estimated ?? null,
      actualDepartureUtc: row.departure?.actual ?? null,
      scheduledArrivalUtc: row.arrival?.scheduled ?? null,
      estimatedArrivalUtc: row.arrival?.estimated ?? null,
      actualArrivalUtc: row.arrival?.actual ?? null,
      status: this.mapStatus(row.flight_status),
      distanceTotalKm: null,
      distanceFlownKm: null,
      distanceRemainingKm: null,
      progressPercent: null,
      liveState: null,
      dataSource: 'aviationstack',
      isSimulated: false,
      lastUpdatedAt: this.lastSyncAt ?? Date.now(),
    }));
    const start = (page - 1) * pageSize;
    return {
      items: records.slice(start, start + pageSize),
      total: records.length,
      page,
      pageSize,
      dataSource: 'aviationstack',
      isSimulated: false,
      fetchedAt: Date.now(),
    };
  }

  async getFlightById(idOrCallsign: string) {
    const res = await this.getFlights({ q: idOrCallsign, pageSize: 100 });
    return res.items.find(
      (f) =>
        f.id === idOrCallsign ||
        f.flightNumber?.toLowerCase() === idOrCallsign.toLowerCase() ||
        f.callsign?.toLowerCase() === idOrCallsign.toLowerCase()
    ) ?? null;
  }

  async getAirports(params?: { q?: string; page?: number; pageSize?: number }): Promise<PaginatedResult<AirportRecord>> {
    const items: AirportRecord[] = GLOBAL_AIRPORTS.map((a) => ({
      ...a,
      dataSource: 'aviationstack',
      isSimulated: false,
    }));
    const page = Math.max(1, params?.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 50));
    return {
      items: items.slice((page - 1) * pageSize, page * pageSize),
      total: items.length,
      page,
      pageSize,
      dataSource: 'aviationstack',
      isSimulated: false,
      fetchedAt: Date.now(),
    };
  }

  async getAirportById(code: string) {
    const upper = code.trim().toUpperCase();
    const ap = GLOBAL_AIRPORTS.find((a) => a.iata === upper || a.icao === upper);
    if (!ap) return null;
    return {
      airport: { ...ap, dataSource: 'aviationstack' as const, isSimulated: false },
      departures: [],
      arrivals: [],
      nearbyAirports: [],
    };
  }

  async getAirlines(): Promise<PaginatedResult<AirlineRecord>> {
    const items: AirlineRecord[] = GLOBAL_AIRLINES.map((a) => ({
      ...a,
      activeFlightCount: 0,
      dataSource: 'aviationstack',
      isSimulated: false,
    }));
    return {
      items,
      total: items.length,
      page: 1,
      pageSize: items.length,
      dataSource: 'aviationstack',
      isSimulated: false,
      fetchedAt: Date.now(),
    };
  }

  async getAirlineById(code: string) {
    const upper = code.trim().toUpperCase();
    const al = GLOBAL_AIRLINES.find((a) => a.iata === upper || a.icao === upper);
    if (!al) return null;
    return {
      airline: { ...al, activeFlightCount: 0, dataSource: 'aviationstack' as const, isSimulated: false },
      activeFlights: [],
      fleet: [],
    };
  }

  async getAircraftDetails(): Promise<PaginatedResult<AircraftAirframeRecord>> {
    return {
      items: [],
      total: 0,
      page: 1,
      pageSize: 25,
      dataSource: 'aviationstack',
      isSimulated: false,
      fetchedAt: Date.now(),
    };
  }

  async getAircraftAirframeById() {
    return null;
  }

  async getFlightHistory(): Promise<ObservedTrailPoint[]> {
    return [];
  }

  async getRoute(originIata: string, destinationIata: string) {
    const origin = GLOBAL_AIRPORTS.find((a) => a.iata === originIata.toUpperCase());
    const destination = GLOBAL_AIRPORTS.find((a) => a.iata === destinationIata.toUpperCase());
    if (!origin || !destination) return null;
    return {
      origin: { ...origin, dataSource: 'aviationstack' as const, isSimulated: false },
      destination: { ...destination, dataSource: 'aviationstack' as const, isSimulated: false },
      distanceKm: Math.round(
        haversineDistanceKm(origin.latitude, origin.longitude, destination.latitude, destination.longitude)
      ),
    };
  }
}
