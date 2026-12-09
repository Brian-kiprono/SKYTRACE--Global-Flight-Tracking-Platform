export type AviationDataSource = 'demo' | 'opensky' | 'aviationstack' | 'flightaware';

export type AircraftCategory =
  | 'heavy'
  | 'narrow'
  | 'regional'
  | 'cargo'
  | 'rotorcraft'
  | 'light'
  | 'unknown';

export type FlightStatus =
  | 'scheduled'
  | 'climbing'
  | 'en_route'
  | 'descending'
  | 'landed'
  | 'delayed'
  | 'cancelled'
  | 'unknown';

export interface ObservedTrailPoint {
  lat: number;
  lon: number;
  altM: number | null;
  timestamp: number;
}

export interface AircraftState {
  icao24: string;
  callsign: string | null;
  registration: string | null;
  aircraftType: string | null;
  aircraftModel: string | null;
  category: AircraftCategory;
  airlineIcao: string | null;
  airlineName: string | null;
  originCountry: string | null;
  latitude: number;
  longitude: number;
  barometricAltitudeM: number | null;
  geometricAltitudeM: number | null;
  groundSpeedKts: number | null;
  headingDeg: number | null;
  verticalRateFpm: number | null;
  squawk: string | null;
  onGround: boolean;
  lastObservedAt: number;
  positionAgeSec: number;
  isStale: boolean;
  originIata: string | null;
  originIcao: string | null;
  destinationIata: string | null;
  destinationIcao: string | null;
  flightNumber: string | null;
  flightStatus: FlightStatus;
  observedTrail: ObservedTrailPoint[];
  dataSource: AviationDataSource;
  isSimulated: boolean;
}

export interface AirportEndpointSummary {
  iata: string;
  icao: string;
  name: string;
  city: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface FlightRecord {
  id: string;
  flightNumber: string | null;
  callsign: string | null;
  icao24: string;
  registration: string | null;
  aircraftType: string | null;
  aircraftModel: string | null;
  airlineName: string | null;
  airlineIata: string | null;
  airlineIcao: string | null;
  origin: AirportEndpointSummary | null;
  destination: AirportEndpointSummary | null;
  scheduledDepartureUtc: string | null;
  estimatedDepartureUtc: string | null;
  actualDepartureUtc: string | null;
  scheduledArrivalUtc: string | null;
  estimatedArrivalUtc: string | null;
  actualArrivalUtc: string | null;
  status: FlightStatus;
  distanceTotalKm: number | null;
  distanceFlownKm: number | null;
  distanceRemainingKm: number | null;
  progressPercent: number | null;
  liveState: AircraftState | null;
  dataSource: AviationDataSource;
  isSimulated: boolean;
  lastUpdatedAt: number;
}

export interface RunwayInfo {
  id: string;
  lengthFt: number;
  widthFt: number | null;
  surface: string;
  headingDeg: number;
}

export interface AirportRecord {
  iata: string;
  icao: string;
  name: string;
  city: string;
  country: string;
  region: string;
  latitude: number;
  longitude: number;
  elevationFt: number | null;
  timezone: string;
  operator: string | null;
  terminals: string[] | null;
  runways: RunwayInfo[];
  dataSource: AviationDataSource;
  isSimulated: boolean;
}

export interface AirlineRecord {
  iata: string;
  icao: string;
  name: string;
  callsign: string | null;
  country: string;
  fleetSize: number | null;
  primaryHubs: string[];
  activeFlightCount: number;
  dataSource: AviationDataSource;
  isSimulated: boolean;
}

export interface AircraftAirframeRecord {
  icao24: string;
  registration: string | null;
  manufacturer: string | null;
  model: string | null;
  typeCode: string | null;
  category: AircraftCategory;
  operator: string | null;
  airlineIcao: string | null;
  registrationCountry: string | null;
  builtYear: number | null;
  activeFlightNumber: string | null;
  lastSeenAt: number | null;
  dataSource: AviationDataSource;
  isSimulated: boolean;
}

export interface AnalyticsSnapshot {
  generatedAt: number;
  dataSource: AviationDataSource;
  isSimulated: boolean;
  totalTracked: number;
  airborneCount: number;
  onGroundCount: number;
  staleCount: number;
  byRegion: Array<{ region: string; count: number }>;
  byAltitudeBand: Array<{ band: string; count: number }>;
  bySpeedBand: Array<{ band: string; count: number }>;
  topAirlines: Array<{ name: string; code: string; count: number }>;
  topAirports: Array<{ code: string; name: string; departures: number; arrivals: number }>;
}

export interface ProviderMetaStatus {
  activeProvider: AviationDataSource;
  isSimulated: boolean;
  availableProviders: Array<{
    id: AviationDataSource;
    label: string;
    configured: boolean;
    requiresKey: boolean;
    attribution: string;
    notes: string;
  }>;
  lastSyncAt: number | null;
  rateLimited: boolean;
  lastError: string | null;
  storageMode: 'postgres' | 'dev-store';
}

export interface GeoBounds {
  lamin: number;
  lomin: number;
  lamax: number;
  lomax: number;
}

export type AltitudeUnit = 'ft' | 'm';
export type SpeedUnit = 'kts' | 'kmh';
export type DistanceUnit = 'nm' | 'km';

export interface UserPreferences {
  altitudeUnit: AltitudeUnit;
  speedUnit: SpeedUnit;
  distanceUnit: DistanceUnit;
  mapStyle: 'dark-matter' | 'voyager' | 'positron' | 'tactical-grid';
  showTrails: boolean;
  showRoutes: boolean;
  showAirports: boolean;
  showLabels: boolean;
  interpolateMotion: boolean;
  clusterDenseTraffic: boolean;
}

export interface UserWatchlist {
  savedFlightIds: string[];
  favoriteAirports: string[];
  favoriteAircraftIcao24: string[];
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
  preferences: UserPreferences;
  watchlist: UserWatchlist;
}

export interface MapLayerVisibility {
  aircraft: boolean;
  airports: boolean;
  routes: boolean;
  trails: boolean;
  graticule: boolean;
}

export interface AircraftFilterParams {
  q?: string;
  airline?: string;
  aircraftType?: string;
  country?: string;
  airport?: string;
  minAltFt?: number;
  maxAltFt?: number;
  minSpeedKts?: number;
  maxSpeedKts?: number;
  status?: FlightStatus | 'all';
  freshness?: 'all' | 'live' | 'stale';
  bounds?: GeoBounds;
}
