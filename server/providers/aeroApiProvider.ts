import type {
  AircraftAirframeRecord,
  AircraftState,
  AirlineRecord,
  AirportRecord,
  FlightRecord,
  ObservedTrailPoint,
} from '../../src/types/aviation.ts';
import { getEnv } from '../config/env.ts';
import { haversineDistanceKm } from '../utils/geo.ts';
import { GLOBAL_AIRLINES, GLOBAL_AIRPORTS } from './referenceCatalog.ts';
import type { AviationDataProvider, AviationProviderHealth, PaginatedResult } from './types.ts';

export class AeroApiProvider implements AviationDataProvider {
  readonly id = 'flightaware' as const;
  readonly label = 'FlightAware AeroAPI v4';
  readonly isSimulated = false;
  readonly attribution = 'Flight tracking & airport boards powered by FlightAware AeroAPI';

  private lastSyncAt: number | null = null;
  private lastError: string | null = null;

  isConfigured(): boolean {
    return Boolean(getEnv().FLIGHTAWARE_API_KEY);
  }

  getHealth(): AviationProviderHealth {
    return {
      provider: 'flightaware',
      configured: this.isConfigured(),
      isSimulated: false,
      lastSyncAt: this.lastSyncAt,
      rateLimited: false,
      lastError: this.isConfigured()
        ? this.lastError
        : 'FLIGHTAWARE_API_KEY is not configured in server environment.',
    };
  }

  private async requestAero<T>(path: string): Promise<T | null> {
    const key = getEnv().FLIGHTAWARE_API_KEY;
    if (!key) return null;
    try {
      const res = await fetch(`https://aeroapi.flightaware.com/aeroapi${path}`, {
        headers: {
          'x-apikey': key,
          Accept: 'application/json',
        },
      });
      if (!res.ok) {
        this.lastError = `FlightAware AeroAPI HTTP ${res.status}`;
        return null;
      }
      this.lastSyncAt = Date.now();
      this.lastError = null;
      return (await res.json()) as T;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'AeroAPI network error';
      return null;
    }
  }

  async getAircraft(): Promise<AircraftState[]> {
    // AeroAPI flight search by bounding box /flights/search
    if (!this.isConfigured()) return [];
    const data = await this.requestAero<{
      flights?: Array<{
        ident?: string;
        ident_iata?: string;
        fa_flight_id?: string;
        aircraft_type?: string;
        registration?: string;
        origin?: { code_iata?: string; code_icao?: string };
        destination?: { code_iata?: string; code_icao?: string };
        last_position?: {
          latitude?: number;
          longitude?: number;
          altitude?: number;
          groundspeed?: number;
          heading?: number;
          timestamp?: string;
        };
      }>;
    }>('/flights/search?query=-aboveAlt%2010&max_pages=1');

    const now = Date.now();
    return (data?.flights ?? [])
      .filter((f) => f.last_position?.latitude !== undefined && f.last_position?.longitude !== undefined)
      .map((f) => {
        const ts = f.last_position?.timestamp ? Date.parse(f.last_position.timestamp) : now;
        return {
          icao24: (f.fa_flight_id ?? f.ident ?? 'unknown').toLowerCase(),
          callsign: f.ident ?? null,
          registration: f.registration ?? null,
          aircraftType: f.aircraft_type ?? null,
          aircraftModel: null,
          category: 'unknown',
          airlineIcao: f.ident?.slice(0, 3) ?? null,
          airlineName: null,
          originCountry: null,
          latitude: f.last_position!.latitude!,
          longitude: f.last_position!.longitude!,
          barometricAltitudeM:
            f.last_position?.altitude !== undefined
              ? Math.round(f.last_position.altitude * 100 * 0.3048)
              : null,
          geometricAltitudeM: null,
          groundSpeedKts: f.last_position?.groundspeed ?? null,
          headingDeg: f.last_position?.heading ?? null,
          verticalRateFpm: null,
          squawk: null,
          onGround: false,
          lastObservedAt: ts,
          positionAgeSec: Math.max(0, Math.round((now - ts) / 1000)),
          isStale: now - ts > 90000,
          originIata: f.origin?.code_iata ?? null,
          originIcao: f.origin?.code_icao ?? null,
          destinationIata: f.destination?.code_iata ?? null,
          destinationIcao: f.destination?.code_icao ?? null,
          flightNumber: f.ident_iata ?? null,
          flightStatus: 'en_route',
          observedTrail: [],
          dataSource: 'flightaware',
          isSimulated: false,
        };
      });
  }

  async getAircraftById(icao24: string) {
    const all = await this.getAircraft();
    return all.find((a) => a.icao24 === icao24.toLowerCase()) ?? null;
  }

  async getFlights(): Promise<PaginatedResult<FlightRecord>> {
    return {
      items: [],
      total: 0,
      page: 1,
      pageSize: 25,
      dataSource: 'flightaware',
      isSimulated: false,
      fetchedAt: Date.now(),
    };
  }

  async getFlightById() {
    return null;
  }

  async getAirports(): Promise<PaginatedResult<AirportRecord>> {
    const items = GLOBAL_AIRPORTS.map((a) => ({
      ...a,
      dataSource: 'flightaware' as const,
      isSimulated: false,
    }));
    return {
      items,
      total: items.length,
      page: 1,
      pageSize: items.length,
      dataSource: 'flightaware',
      isSimulated: false,
      fetchedAt: Date.now(),
    };
  }

  async getAirportById(code: string) {
    const upper = code.trim().toUpperCase();
    const ap = GLOBAL_AIRPORTS.find((a) => a.iata === upper || a.icao === upper);
    if (!ap) return null;
    return {
      airport: { ...ap, dataSource: 'flightaware' as const, isSimulated: false },
      departures: [],
      arrivals: [],
      nearbyAirports: [],
    };
  }

  async getAirlines(): Promise<PaginatedResult<AirlineRecord>> {
    const items = GLOBAL_AIRLINES.map((a) => ({
      ...a,
      activeFlightCount: 0,
      dataSource: 'flightaware' as const,
      isSimulated: false,
    }));
    return {
      items,
      total: items.length,
      page: 1,
      pageSize: items.length,
      dataSource: 'flightaware',
      isSimulated: false,
      fetchedAt: Date.now(),
    };
  }

  async getAirlineById(code: string) {
    const upper = code.trim().toUpperCase();
    const al = GLOBAL_AIRLINES.find((a) => a.iata === upper || a.icao === upper);
    if (!al) return null;
    return {
      airline: { ...al, activeFlightCount: 0, dataSource: 'flightaware' as const, isSimulated: false },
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
      dataSource: 'flightaware',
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
      origin: { ...origin, dataSource: 'flightaware' as const, isSimulated: false },
      destination: { ...destination, dataSource: 'flightaware' as const, isSimulated: false },
      distanceKm: Math.round(
        haversineDistanceKm(origin.latitude, origin.longitude, destination.latitude, destination.longitude)
      ),
    };
  }
}
