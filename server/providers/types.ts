import type {
  AircraftAirframeRecord,
  AircraftFilterParams,
  AircraftState,
  AirlineRecord,
  AirportRecord,
  AviationDataSource,
  FlightRecord,
  GeoBounds,
  ObservedTrailPoint,
} from '../../src/types/aviation.ts';

export interface AviationProviderHealth {
  provider: AviationDataSource;
  configured: boolean;
  isSimulated: boolean;
  lastSyncAt: number | null;
  rateLimited: boolean;
  lastError: string | null;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  dataSource: AviationDataSource;
  isSimulated: boolean;
  fetchedAt: number;
}

export interface AviationDataProvider {
  readonly id: AviationDataSource;
  readonly label: string;
  readonly isSimulated: boolean;
  readonly attribution: string;

  isConfigured(): boolean;
  getHealth(): AviationProviderHealth;

  getAircraft(filters?: AircraftFilterParams): Promise<AircraftState[]>;
  getAircraftById(icao24: string): Promise<AircraftState | null>;

  getFlights(params?: {
    q?: string;
    status?: string;
    airline?: string;
    airport?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<FlightRecord>>;
  getFlightById(idOrCallsign: string): Promise<FlightRecord | null>;

  getAirports(params?: {
    q?: string;
    country?: string;
    region?: string;
    bounds?: GeoBounds;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<AirportRecord>>;
  getAirportById(code: string): Promise<{
    airport: AirportRecord;
    departures: FlightRecord[];
    arrivals: FlightRecord[];
    nearbyAirports: AirportRecord[];
  } | null>;

  getAirlines(params?: {
    q?: string;
    country?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<AirlineRecord>>;
  getAirlineById(code: string): Promise<{
    airline: AirlineRecord;
    activeFlights: FlightRecord[];
    fleet: AircraftAirframeRecord[];
  } | null>;

  getAircraftDetails(params?: {
    q?: string;
    category?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<AircraftAirframeRecord>>;
  getAircraftAirframeById(icao24: string): Promise<{
    airframe: AircraftAirframeRecord;
    liveState: AircraftState | null;
    currentFlight: FlightRecord | null;
  } | null>;

  getFlightHistory(icao24: string): Promise<ObservedTrailPoint[]>;
  getRoute(originIata: string, destinationIata: string): Promise<{
    origin: AirportRecord;
    destination: AirportRecord;
    distanceKm: number;
  } | null>;
}
