import type {
  AircraftAirframeRecord,
  AircraftFilterParams,
  AircraftState,
  AirlineRecord,
  AirportEndpointSummary,
  AirportRecord,
  FlightRecord,
  FlightStatus,
  GeoBounds,
  ObservedTrailPoint,
} from '../../src/types/aviation.ts';
import {
  haversineDistanceKm,
  initialBearingDeg,
  interpolateGreatCircle,
  isValidCoordinate,
} from '../utils/geo.ts';
import { AIRCRAFT_MODELS, GLOBAL_AIRLINES, GLOBAL_AIRPORTS } from './referenceCatalog.ts';
import type { AviationDataProvider, AviationProviderHealth, PaginatedResult } from './types.ts';

interface DemoFlightBlueprint {
  id: string;
  icao24: string;
  registration: string;
  flightNumber: string;
  callsign: string;
  airlineIata: string;
  airlineIcao: string;
  airlineName: string;
  originIata: string;
  destinationIata: string;
  modelIndex: number;
  phaseOffset: number;
  cycleMinutes: number;
  squawk: string;
  builtYear: number;
  registrationCountry: string;
  onGroundMode: boolean;
}

const REG_PREFIX: Record<string, string> = {
  Kenya: '5Y-',
  'United Kingdom': 'G-',
  'United Arab Emirates': 'A6-',
  Qatar: 'A7-',
  Germany: 'D-',
  France: 'F-',
  Netherlands: 'PH-',
  Turkey: 'TC-',
  Ethiopia: 'ET-',
  'South Africa': 'ZS-',
  'United States': 'N',
  Canada: 'C-',
  Singapore: '9V-',
  Japan: 'JA',
  'Hong Kong SAR': 'B-',
  Australia: 'VH-',
  Brazil: 'PR-',
  India: 'VT-',
  Spain: 'EC-',
  Switzerland: 'HB-',
};

const ROUTE_PAIRS: Array<[string, string, string]> = [
  ['NBO', 'LHR', 'KQ'],
  ['NBO', 'DXB', 'KQ'],
  ['NBO', 'AMS', 'KQ'],
  ['NBO', 'JFK', 'KQ'],
  ['NBO', 'JNB', 'KQ'],
  ['NBO', 'ADD', 'KQ'],
  ['NBO', 'MBA', 'KQ'],
  ['NBO', 'EBB', 'KQ'],
  ['NBO', 'DAR', 'KQ'],
  ['LHR', 'JFK', 'BA'],
  ['LHR', 'DXB', 'BA'],
  ['LHR', 'SIN', 'BA'],
  ['LHR', 'NBO', 'BA'],
  ['LHR', 'HND', 'BA'],
  ['LHR', 'LAX', 'BA'],
  ['LHR', 'YYZ', 'BA'],
  ['LHR', 'JNB', 'BA'],
  ['DXB', 'LHR', 'EK'],
  ['DXB', 'JFK', 'EK'],
  ['DXB', 'SIN', 'EK'],
  ['DXB', 'SYD', 'EK'],
  ['DXB', 'NBO', 'EK'],
  ['DXB', 'BOM', 'EK'],
  ['DXB', 'DEL', 'EK'],
  ['DXB', 'GRU', 'EK'],
  ['DXB', 'CDG', 'EK'],
  ['DOH', 'LHR', 'QR'],
  ['DOH', 'NBO', 'QR'],
  ['DOH', 'JFK', 'QR'],
  ['DOH', 'SYD', 'QR'],
  ['DOH', 'BKK', 'QR'],
  ['FRA', 'JFK', 'LH'],
  ['FRA', 'SIN', 'LH'],
  ['FRA', 'HND', 'LH'],
  ['FRA', 'GRU', 'LH'],
  ['FRA', 'NBO', 'LH'],
  ['FRA', 'ORD', 'LH'],
  ['CDG', 'JFK', 'AF'],
  ['CDG', 'NBO', 'AF'],
  ['CDG', 'HND', 'AF'],
  ['CDG', 'GRU', 'AF'],
  ['CDG', 'LAX', 'AF'],
  ['AMS', 'JFK', 'KL'],
  ['AMS', 'NBO', 'KL'],
  ['AMS', 'SIN', 'KL'],
  ['AMS', 'BOG', 'KL'],
  ['IST', 'JFK', 'TK'],
  ['IST', 'NBO', 'TK'],
  ['IST', 'HND', 'TK'],
  ['IST', 'GRU', 'TK'],
  ['IST', 'DXB', 'TK'],
  ['ADD', 'LHR', 'ET'],
  ['ADD', 'JFK', 'ET'],
  ['ADD', 'NBO', 'ET'],
  ['ADD', 'DXB', 'ET'],
  ['ADD', 'SIN', 'ET'],
  ['ADD', 'GRU', 'ET'],
  ['JNB', 'LHR', 'SA'],
  ['JNB', 'NBO', 'SA'],
  ['JNB', 'FRA', 'SA'],
  ['ATL', 'LHR', 'DL'],
  ['JFK', 'CDG', 'DL'],
  ['JFK', 'AMS', 'DL'],
  ['JFK', 'LAX', 'DL'],
  ['ATL', 'GRU', 'DL'],
  ['JFK', 'GRU', 'AA'],
  ['LAX', 'HND', 'AA'],
  ['ORD', 'LHR', 'AA'],
  ['JFK', 'MAD', 'AA'],
  ['SFO', 'HND', 'UA'],
  ['ORD', 'FRA', 'UA'],
  ['SFO', 'SIN', 'UA'],
  ['LAX', 'SYD', 'UA'],
  ['ORD', 'MEX', 'UA'],
  ['YYZ', 'LHR', 'AC'],
  ['YYZ', 'HND', 'AC'],
  ['YYZ', 'FRA', 'AC'],
  ['SIN', 'LHR', 'SQ'],
  ['SIN', 'SYD', 'SQ'],
  ['SIN', 'HND', 'SQ'],
  ['SIN', 'SFO', 'SQ'],
  ['SIN', 'FRA', 'SQ'],
  ['HND', 'LAX', 'JL'],
  ['HND', 'LHR', 'JL'],
  ['HND', 'SIN', 'JL'],
  ['HND', 'SYD', 'JL'],
  ['HND', 'SFO', 'NH'],
  ['HND', 'FRA', 'NH'],
  ['HND', 'ICN', 'NH'],
  ['HKG', 'LHR', 'CX'],
  ['HKG', 'LAX', 'CX'],
  ['HKG', 'SYD', 'CX'],
  ['HKG', 'ICN', 'CX'],
  ['SYD', 'LAX', 'QF'],
  ['SYD', 'SIN', 'QF'],
  ['MEL', 'AKL', 'QF'],
  ['SYD', 'HND', 'QF'],
  ['GRU', 'MAD', 'LA'],
  ['GRU', 'BOG', 'LA'],
  ['GRU', 'JFK', 'LA'],
  ['DEL', 'LHR', 'AI'],
  ['BOM', 'DXB', 'AI'],
  ['DEL', 'SFO', 'AI'],
  ['MAD', 'BOG', 'IB'],
  ['MAD', 'MEX', 'IB'],
  ['ZRH', 'JFK', 'LX'],
  ['ZRH', 'NBO', 'LX'],
  ['ZRH', 'SIN', 'LX'],
  ['CAI', 'LHR', 'ET'],
  ['CMN', 'CDG', 'AF'],
];

function deterministicHash(seed: number): string {
  const hex = ((seed * 2654435761) >>> 0).toString(16).padStart(6, '0');
  return hex.slice(0, 6);
}

function buildBlueprints(): DemoFlightBlueprint[] {
  const airlineMap = new Map(GLOBAL_AIRLINES.map((a) => [a.iata, a]));
  const blueprints: DemoFlightBlueprint[] = [];

  for (let i = 0; i < ROUTE_PAIRS.length * 2; i++) {
    const pair = ROUTE_PAIRS[i % ROUTE_PAIRS.length];
    const reverse = i >= ROUTE_PAIRS.length;
    const originIata = reverse ? pair[1] : pair[0];
    const destinationIata = reverse ? pair[0] : pair[1];
    const airline = airlineMap.get(pair[2]) ?? GLOBAL_AIRLINES[i % GLOBAL_AIRLINES.length];

    const flightNumDigits = 100 + ((i * 37) % 890);
    const flightNumber = `${airline.iata}${flightNumDigits}`;
    const callsign = `${airline.icao}${flightNumDigits}${reverse ? 'A' : ''}`;
    const icao24 = deterministicHash(i + 4100);
    const prefix = REG_PREFIX[airline.country] ?? 'N';
    const regSuffix =
      prefix === 'N'
        ? `${100 + ((i * 19) % 899)}${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + ((i * 3) % 26))}`
        : `${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + ((i * 5) % 26))}${String.fromCharCode(65 + ((i * 7) % 26))}`;
    const registration = `${prefix}${regSuffix}`;

    const isShortHaul =
      (originIata === 'NBO' && ['MBA', 'EBB', 'DAR'].includes(destinationIata)) ||
      (destinationIata === 'NBO' && ['MBA', 'EBB', 'DAR'].includes(originIata)) ||
      (originIata === 'HND' && destinationIata === 'ICN') ||
      (originIata === 'MEL' && destinationIata === 'AKL');

    const modelIndex = isShortHaul ? 4 + (i % 5) : i % 4 === 0 ? 9 : i % 4;
    const onGroundMode = i % 15 === 0;

    blueprints.push({
      id: `demo-${icao24}-${flightNumber}`,
      icao24,
      registration,
      flightNumber,
      callsign,
      airlineIata: airline.iata,
      airlineIcao: airline.icao,
      airlineName: airline.name,
      originIata,
      destinationIata,
      modelIndex,
      phaseOffset: ((i * 0.137) % 1),
      cycleMinutes: isShortHaul ? 85 : 220 + (i % 140),
      squawk: `${1 + (i % 7)}${(i * 3) % 8}${(i * 5) % 8}${(i * 7) % 8}`,
      builtYear: 2012 + (i % 13),
      registrationCountry: airline.country,
      onGroundMode,
    });
  }

  return blueprints;
}

export class DemoAviationProvider implements AviationDataProvider {
  readonly id = 'demo' as const;
  readonly label = 'SKYTRACE Demonstration Dataset (Simulated)';
  readonly isSimulated = true;
  readonly attribution = 'Simulated global air traffic dataset for demonstration only';

  private readonly airports: AirportRecord[];
  private readonly airportMap: Map<string, AirportRecord>;
  private readonly blueprints: DemoFlightBlueprint[];
  private lastSyncAt: number = Date.now();

  constructor() {
    this.airports = GLOBAL_AIRPORTS.map((a) => ({
      ...a,
      dataSource: 'demo',
      isSimulated: true,
    }));
    this.airportMap = new Map(this.airports.map((a) => [a.iata, a]));
    this.blueprints = buildBlueprints();
  }

  isConfigured(): boolean {
    return true;
  }

  getHealth(): AviationProviderHealth {
    return {
      provider: 'demo',
      configured: true,
      isSimulated: true,
      lastSyncAt: this.lastSyncAt,
      rateLimited: false,
      lastError: null,
    };
  }

  private computeLiveState(bp: DemoFlightBlueprint, nowMs: number): {
    aircraft: AircraftState;
    progress: number;
    distanceTotalKm: number;
    origin: AirportRecord;
    destination: AirportRecord;
  } {
    const origin = this.airportMap.get(bp.originIata)!;
    const destination = this.airportMap.get(bp.destinationIata)!;
    const model = AIRCRAFT_MODELS[bp.modelIndex];
    const distanceTotalKm = haversineDistanceKm(
      origin.latitude,
      origin.longitude,
      destination.latitude,
      destination.longitude
    );

    const cycleMs = bp.cycleMinutes * 60 * 1000;
    const rawProgress = ((nowMs / cycleMs) + bp.phaseOffset) % 1;

    if (bp.onGroundMode) {
      const headingDeg = initialBearingDeg(
        origin.latitude,
        origin.longitude,
        destination.latitude,
        destination.longitude
      );
      const jitterLat = origin.latitude + ((bp.phaseOffset - 0.5) * 0.008);
      const jitterLon = origin.longitude + ((bp.phaseOffset - 0.5) * 0.008);
      return {
        origin,
        destination,
        distanceTotalKm,
        progress: 0,
        aircraft: {
          icao24: bp.icao24,
          callsign: bp.callsign,
          registration: bp.registration,
          aircraftType: model.typeCode,
          aircraftModel: `${model.manufacturer} ${model.model}`,
          category: model.category,
          airlineIcao: bp.airlineIcao,
          airlineName: bp.airlineName,
          originCountry: bp.registrationCountry,
          latitude: jitterLat,
          longitude: jitterLon,
          barometricAltitudeM: Math.round((origin.elevationFt ?? 0) * 0.3048),
          geometricAltitudeM: Math.round((origin.elevationFt ?? 0) * 0.3048),
          groundSpeedKts: 14,
          headingDeg: Math.round(headingDeg),
          verticalRateFpm: 0,
          squawk: bp.squawk,
          onGround: true,
          lastObservedAt: nowMs,
          positionAgeSec: 0,
          isStale: false,
          originIata: origin.iata,
          originIcao: origin.icao,
          destinationIata: destination.iata,
          destinationIcao: destination.icao,
          flightNumber: bp.flightNumber,
          flightStatus: 'scheduled',
          observedTrail: [{ lat: jitterLat, lon: jitterLon, altM: 0, timestamp: nowMs }],
          dataSource: 'demo',
          isSimulated: true,
        },
      };
    }

    const pos = interpolateGreatCircle(
      origin.latitude,
      origin.longitude,
      destination.latitude,
      destination.longitude,
      rawProgress
    );

    let altitudeFactor = 1;
    let speedFactor = 1;
    let verticalRateFpm = 0;
    let flightStatus: FlightStatus = 'en_route';

    if (rawProgress < 0.09) {
      altitudeFactor = Math.max(0.08, rawProgress / 0.09);
      speedFactor = 0.45 + 0.55 * altitudeFactor;
      verticalRateFpm = 1950;
      flightStatus = 'climbing';
    } else if (rawProgress > 0.89) {
      altitudeFactor = Math.max(0.06, (1 - rawProgress) / 0.11);
      speedFactor = 0.42 + 0.58 * altitudeFactor;
      verticalRateFpm = -1650;
      flightStatus = 'descending';
    }

    const baroAltM = Math.round(model.cruiseAltM * altitudeFactor);
    const groundSpeedKts = Math.round(model.cruiseKts * speedFactor);

    const trail: ObservedTrailPoint[] = [];
    const trailSteps = 12;
    const trailSpan = Math.min(rawProgress, 0.16);
    for (let s = trailSteps; s >= 0; s--) {
      const f = Math.max(0, rawProgress - (trailSpan * s) / trailSteps);
      const pt = interpolateGreatCircle(
        origin.latitude,
        origin.longitude,
        destination.latitude,
        destination.longitude,
        f
      );
      if (isValidCoordinate(pt.lat, pt.lon)) {
        const ptAltFactor =
          f < 0.09 ? Math.max(0.08, f / 0.09) : f > 0.89 ? Math.max(0.06, (1 - f) / 0.11) : 1;
        trail.push({
          lat: Number(pt.lat.toFixed(5)),
          lon: Number(pt.lon.toFixed(5)),
          altM: Math.round(model.cruiseAltM * ptAltFactor),
          timestamp: nowMs - Math.round((rawProgress - f) * cycleMs),
        });
      }
    }

    return {
      origin,
      destination,
      distanceTotalKm,
      progress: rawProgress,
      aircraft: {
        icao24: bp.icao24,
        callsign: bp.callsign,
        registration: bp.registration,
        aircraftType: model.typeCode,
        aircraftModel: `${model.manufacturer} ${model.model}`,
        category: model.category,
        airlineIcao: bp.airlineIcao,
        airlineName: bp.airlineName,
        originCountry: bp.registrationCountry,
        latitude: Number(pos.lat.toFixed(5)),
        longitude: Number(pos.lon.toFixed(5)),
        barometricAltitudeM: baroAltM,
        geometricAltitudeM: baroAltM + 45,
        groundSpeedKts,
        headingDeg: Math.round(pos.headingDeg),
        verticalRateFpm,
        squawk: bp.squawk,
        onGround: false,
        lastObservedAt: nowMs,
        positionAgeSec: 0,
        isStale: false,
        originIata: origin.iata,
        originIcao: origin.icao,
        destinationIata: destination.iata,
        destinationIcao: destination.icao,
        flightNumber: bp.flightNumber,
        flightStatus,
        observedTrail: trail,
        dataSource: 'demo',
        isSimulated: true,
      },
    };
  }

  private matchesBounds(lat: number, lon: number, bounds?: GeoBounds): boolean {
    if (!bounds) return true;
    const inLat = lat >= bounds.lamin && lat <= bounds.lamax;
    if (!inLat) return false;
    if (bounds.lomin <= bounds.lomax) {
      return lon >= bounds.lomin && lon <= bounds.lomax;
    }
    return lon >= bounds.lomin || lon <= bounds.lomax;
  }

  private matchesFilters(ac: AircraftState, filters?: AircraftFilterParams): boolean {
    if (!filters) return true;
    if (filters.bounds && !this.matchesBounds(ac.latitude, ac.longitude, filters.bounds)) {
      return false;
    }
    if (filters.q) {
      const q = filters.q.trim().toLowerCase();
      const hay = [
        ac.icao24,
        ac.callsign,
        ac.flightNumber,
        ac.registration,
        ac.airlineName,
        ac.airlineIcao,
        ac.originIata,
        ac.destinationIata,
        ac.aircraftType,
        ac.aircraftModel,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (filters.airline) {
      const a = filters.airline.toLowerCase();
      if (
        !(ac.airlineIcao?.toLowerCase().includes(a) || ac.airlineName?.toLowerCase().includes(a))
      ) {
        return false;
      }
    }
    if (filters.aircraftType) {
      const t = filters.aircraftType.toLowerCase();
      if (
        !(
          ac.aircraftType?.toLowerCase().includes(t) ||
          ac.aircraftModel?.toLowerCase().includes(t)
        )
      ) {
        return false;
      }
    }
    if (filters.country) {
      if (!ac.originCountry?.toLowerCase().includes(filters.country.toLowerCase())) return false;
    }
    if (filters.airport) {
      const ap = filters.airport.toUpperCase();
      if (
        ac.originIata !== ap &&
        ac.destinationIata !== ap &&
        ac.originIcao !== ap &&
        ac.destinationIcao !== ap
      ) {
        return false;
      }
    }
    if (filters.status && filters.status !== 'all') {
      if (ac.flightStatus !== filters.status) return false;
    }
    if (filters.freshness === 'live' && ac.isStale) return false;
    if (filters.freshness === 'stale' && !ac.isStale) return false;

    const altFt = ac.barometricAltitudeM !== null ? ac.barometricAltitudeM * 3.28084 : 0;
    if (filters.minAltFt !== undefined && altFt < filters.minAltFt) return false;
    if (filters.maxAltFt !== undefined && altFt > filters.maxAltFt) return false;

    if (
      filters.minSpeedKts !== undefined &&
      (ac.groundSpeedKts ?? 0) < filters.minSpeedKts
    ) {
      return false;
    }
    if (
      filters.maxSpeedKts !== undefined &&
      (ac.groundSpeedKts ?? 0) > filters.maxSpeedKts
    ) {
      return false;
    }
    return true;
  }

  async getAircraft(filters?: AircraftFilterParams): Promise<AircraftState[]> {
    const now = Date.now();
    this.lastSyncAt = now;
    const states: AircraftState[] = [];
    for (const bp of this.blueprints) {
      const { aircraft } = this.computeLiveState(bp, now);
      if (this.matchesFilters(aircraft, filters)) {
        states.push(aircraft);
      }
    }
    return states;
  }

  async getAircraftById(icao24: string): Promise<AircraftState | null> {
    const clean = icao24.trim().toLowerCase();
    const bp = this.blueprints.find((b) => b.icao24 === clean);
    if (!bp) return null;
    return this.computeLiveState(bp, Date.now()).aircraft;
  }

  private toEndpointSummary(ap: AirportRecord): AirportEndpointSummary {
    return {
      iata: ap.iata,
      icao: ap.icao,
      name: ap.name,
      city: ap.city,
      country: ap.country,
      latitude: ap.latitude,
      longitude: ap.longitude,
      timezone: ap.timezone,
    };
  }

  private buildFlightRecord(bp: DemoFlightBlueprint, nowMs: number): FlightRecord {
    const { aircraft, progress, distanceTotalKm, origin, destination } = this.computeLiveState(
      bp,
      nowMs
    );
    const cycleMs = bp.cycleMinutes * 60 * 1000;
    const elapsedMs = Math.round(progress * cycleMs);
    const remainingMs = Math.max(0, cycleMs - elapsedMs);
    const depEpoch = nowMs - elapsedMs;
    const arrEpoch = nowMs + remainingMs;

    const distanceFlownKm = Math.round(distanceTotalKm * progress);
    const distanceRemainingKm = Math.max(0, Math.round(distanceTotalKm - distanceFlownKm));

    return {
      id: bp.id,
      flightNumber: bp.flightNumber,
      callsign: bp.callsign,
      icao24: bp.icao24,
      registration: bp.registration,
      aircraftType: aircraft.aircraftType,
      aircraftModel: aircraft.aircraftModel,
      airlineName: bp.airlineName,
      airlineIata: bp.airlineIata,
      airlineIcao: bp.airlineIcao,
      origin: this.toEndpointSummary(origin),
      destination: this.toEndpointSummary(destination),
      scheduledDepartureUtc: new Date(depEpoch - 3 * 60 * 1000).toISOString(),
      estimatedDepartureUtc: new Date(depEpoch).toISOString(),
      actualDepartureUtc: bp.onGroundMode ? null : new Date(depEpoch).toISOString(),
      scheduledArrivalUtc: new Date(arrEpoch).toISOString(),
      estimatedArrivalUtc: new Date(arrEpoch + 4 * 60 * 1000).toISOString(),
      actualArrivalUtc: null,
      status: aircraft.flightStatus,
      distanceTotalKm: Math.round(distanceTotalKm),
      distanceFlownKm,
      distanceRemainingKm,
      progressPercent: Math.round(progress * 100),
      liveState: aircraft,
      dataSource: 'demo',
      isSimulated: true,
      lastUpdatedAt: nowMs,
    };
  }

  async getFlights(params?: {
    q?: string;
    status?: string;
    airline?: string;
    airport?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<FlightRecord>> {
    const now = Date.now();
    const page = Math.max(1, params?.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 25));

    let records = this.blueprints.map((bp) => this.buildFlightRecord(bp, now));
    if (params?.q) {
      const q = params.q.trim().toLowerCase();
      records = records.filter((f) =>
        [
          f.flightNumber,
          f.callsign,
          f.icao24,
          f.registration,
          f.airlineName,
          f.origin?.iata,
          f.origin?.city,
          f.destination?.iata,
          f.destination?.city,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }
    if (params?.status && params.status !== 'all') {
      records = records.filter((f) => f.status === params.status);
    }
    if (params?.airline) {
      const a = params.airline.toLowerCase();
      records = records.filter(
        (f) =>
          f.airlineIata?.toLowerCase() === a ||
          f.airlineIcao?.toLowerCase() === a ||
          f.airlineName?.toLowerCase().includes(a)
      );
    }
    if (params?.airport) {
      const ap = params.airport.toUpperCase();
      records = records.filter(
        (f) => f.origin?.iata === ap || f.destination?.iata === ap || f.origin?.icao === ap || f.destination?.icao === ap
      );
    }

    const total = records.length;
    const start = (page - 1) * pageSize;
    return {
      items: records.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      dataSource: 'demo',
      isSimulated: true,
      fetchedAt: now,
    };
  }

  async getFlightById(idOrCallsign: string): Promise<FlightRecord | null> {
    const key = idOrCallsign.trim().toLowerCase();
    const bp = this.blueprints.find(
      (b) =>
        b.id.toLowerCase() === key ||
        b.icao24.toLowerCase() === key ||
        b.callsign.toLowerCase() === key ||
        b.flightNumber.toLowerCase() === key
    );
    if (!bp) return null;
    return this.buildFlightRecord(bp, Date.now());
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
    if (params?.bounds) {
      items = items.filter((a) => this.matchesBounds(a.latitude, a.longitude, params.bounds));
    }

    const total = items.length;
    const start = (page - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      dataSource: 'demo',
      isSimulated: true,
      fetchedAt: Date.now(),
    };
  }

  async getAirportById(code: string) {
    const upper = code.trim().toUpperCase();
    const airport = this.airports.find((a) => a.iata === upper || a.icao === upper);
    if (!airport) return null;

    const now = Date.now();
    const allFlights = this.blueprints.map((bp) => this.buildFlightRecord(bp, now));
    const departures = allFlights.filter((f) => f.origin?.iata === airport.iata);
    const arrivals = allFlights.filter((f) => f.destination?.iata === airport.iata);

    const nearbyAirports = this.airports
      .filter((other) => other.iata !== airport.iata)
      .map((other) => ({
        airport: other,
        dist: haversineDistanceKm(
          airport.latitude,
          airport.longitude,
          other.latitude,
          other.longitude
        ),
      }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 4)
      .map((x) => x.airport);

    return { airport, departures, arrivals, nearbyAirports };
  }

  async getAirlines(params?: {
    q?: string;
    country?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<AirlineRecord>> {
    const page = Math.max(1, params?.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 30));

    let items: AirlineRecord[] = GLOBAL_AIRLINES.map((al) => ({
      ...al,
      activeFlightCount: this.blueprints.filter((bp) => bp.airlineIcao === al.icao).length,
      dataSource: 'demo',
      isSimulated: true,
    }));

    if (params?.q) {
      const q = params.q.trim().toLowerCase();
      items = items.filter((a) =>
        [a.name, a.iata, a.icao, a.callsign ?? '', a.country].join(' ').toLowerCase().includes(q)
      );
    }
    if (params?.country && params.country !== 'all') {
      items = items.filter((a) => a.country.toLowerCase() === params.country!.toLowerCase());
    }

    const total = items.length;
    const start = (page - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      dataSource: 'demo',
      isSimulated: true,
      fetchedAt: Date.now(),
    };
  }

  async getAirlineById(code: string) {
    const upper = code.trim().toUpperCase();
    const al = GLOBAL_AIRLINES.find((a) => a.iata === upper || a.icao === upper);
    if (!al) return null;

    const now = Date.now();
    const matchingBps = this.blueprints.filter((bp) => bp.airlineIcao === al.icao);
    const activeFlights = matchingBps.map((bp) => this.buildFlightRecord(bp, now));
    const fleet: AircraftAirframeRecord[] = matchingBps.map((bp) => {
      const m = AIRCRAFT_MODELS[bp.modelIndex];
      return {
        icao24: bp.icao24,
        registration: bp.registration,
        manufacturer: m.manufacturer,
        model: m.model,
        typeCode: m.typeCode,
        category: m.category,
        operator: al.name,
        airlineIcao: al.icao,
        registrationCountry: bp.registrationCountry,
        builtYear: bp.builtYear,
        activeFlightNumber: bp.flightNumber,
        lastSeenAt: now,
        dataSource: 'demo',
        isSimulated: true,
      };
    });

    return {
      airline: {
        ...al,
        activeFlightCount: activeFlights.length,
        dataSource: 'demo' as const,
        isSimulated: true,
      },
      activeFlights,
      fleet,
    };
  }

  async getAircraftDetails(params?: {
    q?: string;
    category?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<AircraftAirframeRecord>> {
    const now = Date.now();
    const page = Math.max(1, params?.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, params?.pageSize ?? 30));

    let items: AircraftAirframeRecord[] = this.blueprints.map((bp) => {
      const m = AIRCRAFT_MODELS[bp.modelIndex];
      return {
        icao24: bp.icao24,
        registration: bp.registration,
        manufacturer: m.manufacturer,
        model: m.model,
        typeCode: m.typeCode,
        category: m.category,
        operator: bp.airlineName,
        airlineIcao: bp.airlineIcao,
        registrationCountry: bp.registrationCountry,
        builtYear: bp.builtYear,
        activeFlightNumber: bp.flightNumber,
        lastSeenAt: now,
        dataSource: 'demo',
        isSimulated: true,
      };
    });

    if (params?.q) {
      const q = params.q.trim().toLowerCase();
      items = items.filter((a) =>
        [
          a.icao24,
          a.registration,
          a.manufacturer,
          a.model,
          a.typeCode,
          a.operator,
          a.registrationCountry,
          a.activeFlightNumber,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }
    if (params?.category && params.category !== 'all') {
      items = items.filter((a) => a.category === params.category);
    }

    const total = items.length;
    const start = (page - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      dataSource: 'demo',
      isSimulated: true,
      fetchedAt: now,
    };
  }

  async getAircraftAirframeById(icao24: string) {
    const clean = icao24.trim().toLowerCase();
    const bp = this.blueprints.find((b) => b.icao24 === clean);
    if (!bp) return null;
    const now = Date.now();
    const m = AIRCRAFT_MODELS[bp.modelIndex];
    const flight = this.buildFlightRecord(bp, now);
    return {
      airframe: {
        icao24: bp.icao24,
        registration: bp.registration,
        manufacturer: m.manufacturer,
        model: m.model,
        typeCode: m.typeCode,
        category: m.category,
        operator: bp.airlineName,
        airlineIcao: bp.airlineIcao,
        registrationCountry: bp.registrationCountry,
        builtYear: bp.builtYear,
        activeFlightNumber: bp.flightNumber,
        lastSeenAt: now,
        dataSource: 'demo' as const,
        isSimulated: true,
      },
      liveState: flight.liveState,
      currentFlight: flight,
    };
  }

  async getFlightHistory(icao24: string): Promise<ObservedTrailPoint[]> {
    const state = await this.getAircraftById(icao24);
    return state?.observedTrail ?? [];
  }

  async getRoute(originIata: string, destinationIata: string) {
    const origin = this.airportMap.get(originIata.toUpperCase());
    const destination = this.airportMap.get(destinationIata.toUpperCase());
    if (!origin || !destination) return null;
    return {
      origin,
      destination,
      distanceKm: Math.round(
        haversineDistanceKm(
          origin.latitude,
          origin.longitude,
          destination.latitude,
          destination.longitude
        )
      ),
    };
  }
}
