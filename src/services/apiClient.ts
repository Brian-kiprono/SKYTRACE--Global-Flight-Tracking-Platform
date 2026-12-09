import type {
  AircraftAirframeRecord,
  AircraftFilterParams,
  AircraftState,
  AirlineRecord,
  AirportRecord,
  AnalyticsSnapshot,
  AuthenticatedUser,
  AviationDataSource,
  FlightRecord,
  ObservedTrailPoint,
  ProviderMetaStatus,
  UserPreferences,
} from '../types/aviation';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

function buildApiUrl(path: string, query?: Record<string, string | number | undefined | null>): string {
  const url = new URL(`${API_BASE}${path}`, window.location.origin);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }
  return API_BASE ? url.toString() : `${url.pathname}${url.search}`;
}

export class ApiClient {
  private bearerToken: string | null = null;

  setToken(token: string | null) {
    this.bearerToken = token;
  }

  private async request<T>(
    path: string,
    options?: RequestInit & { query?: Record<string, string | number | undefined | null> }
  ): Promise<T> {
    const url = buildApiUrl(path, options?.query);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((options?.headers as Record<string, string>) ?? {}),
    };
    if (this.bearerToken) {
      headers.Authorization = `Bearer ${this.bearerToken}`;
    }

    const res = await fetch(url, {
      ...options,
      headers,
    });
    const json = (await res.json()) as T & { ok?: boolean; error?: string };
    if (!res.ok || json.ok === false) {
      throw new Error(json.error || `Request failed with HTTP ${res.status}`);
    }
    return json;
  }

  async getMeta(): Promise<ProviderMetaStatus> {
    const res = await this.request<{ data: ProviderMetaStatus }>('/api/v1/meta');
    return res.data;
  }

  async setProvider(provider: AviationDataSource): Promise<ProviderMetaStatus> {
    const res = await this.request<{ data: ProviderMetaStatus }>('/api/v1/meta/provider', {
      method: 'POST',
      body: JSON.stringify({ provider }),
    });
    return res.data;
  }

  async getAircraft(
    filters: AircraftFilterParams & { provider?: AviationDataSource },
    signal?: AbortSignal
  ): Promise<{
    items: AircraftState[];
    dataSource: AviationDataSource;
    isSimulated: boolean;
    attribution: string;
    fetchedAt: number;
    rateLimited: boolean;
    providerError: string | null;
  }> {
    return this.request('/api/v1/aircraft', {
      signal,
      query: {
        provider: filters.provider,
        q: filters.q,
        airline: filters.airline,
        aircraftType: filters.aircraftType,
        country: filters.country,
        airport: filters.airport,
        minAltFt: filters.minAltFt,
        maxAltFt: filters.maxAltFt,
        minSpeedKts: filters.minSpeedKts,
        maxSpeedKts: filters.maxSpeedKts,
        status: filters.status,
        freshness: filters.freshness,
        lamin: filters.bounds?.lamin,
        lomin: filters.bounds?.lomin,
        lamax: filters.bounds?.lamax,
        lomax: filters.bounds?.lomax,
      },
    });
  }

  async getAircraftHistory(icao24: string, provider?: AviationDataSource): Promise<ObservedTrailPoint[]> {
    const res = await this.request<{ items: ObservedTrailPoint[] }>(
      `/api/v1/aircraft/${encodeURIComponent(icao24)}/history`,
      { query: { provider } }
    );
    return res.items;
  }

  async getFlights(params: {
    provider?: AviationDataSource;
    q?: string;
    status?: string;
    airline?: string;
    airport?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{
    items: FlightRecord[];
    total: number;
    page: number;
    pageSize: number;
    dataSource: AviationDataSource;
    isSimulated: boolean;
    fetchedAt: number;
  }> {
    return this.request('/api/v1/flights', { query: params });
  }

  async getFlightById(idOrCallsign: string, provider?: AviationDataSource): Promise<FlightRecord> {
    const res = await this.request<{ data: FlightRecord }>(
      `/api/v1/flights/${encodeURIComponent(idOrCallsign)}`,
      { query: { provider } }
    );
    return res.data;
  }

  async getAirports(params: {
    provider?: AviationDataSource;
    q?: string;
    region?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{
    items: AirportRecord[];
    total: number;
    page: number;
    pageSize: number;
    dataSource: AviationDataSource;
    isSimulated: boolean;
  }> {
    return this.request('/api/v1/airports', { query: params });
  }

  async getAirportDetails(
    code: string,
    provider?: AviationDataSource
  ): Promise<{
    airport: AirportRecord;
    departures: FlightRecord[];
    arrivals: FlightRecord[];
    nearbyAirports: AirportRecord[];
  }> {
    const res = await this.request<{
      data: {
        airport: AirportRecord;
        departures: FlightRecord[];
        arrivals: FlightRecord[];
        nearbyAirports: AirportRecord[];
      };
    }>(`/api/v1/airports/${encodeURIComponent(code)}`, { query: { provider } });
    return res.data;
  }

  async getAirlines(params: {
    provider?: AviationDataSource;
    q?: string;
    country?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{
    items: AirlineRecord[];
    total: number;
    page: number;
    pageSize: number;
    dataSource: AviationDataSource;
    isSimulated: boolean;
  }> {
    return this.request('/api/v1/airlines', { query: params });
  }

  async getAirlineDetails(code: string, provider?: AviationDataSource) {
    const res = await this.request<{
      data: {
        airline: AirlineRecord;
        activeFlights: FlightRecord[];
        fleet: AircraftAirframeRecord[];
      };
    }>(`/api/v1/airlines/${encodeURIComponent(code)}`, { query: { provider } });
    return res.data;
  }

  async getAirframes(params: {
    provider?: AviationDataSource;
    q?: string;
    category?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{
    items: AircraftAirframeRecord[];
    total: number;
    page: number;
    pageSize: number;
    dataSource: AviationDataSource;
    isSimulated: boolean;
  }> {
    return this.request('/api/v1/airframes', { query: params });
  }

  async getAnalytics(provider?: AviationDataSource): Promise<AnalyticsSnapshot> {
    const res = await this.request<{ data: AnalyticsSnapshot }>('/api/v1/analytics', {
      query: { provider },
    });
    return res.data;
  }

  async searchUnified(
    q: string,
    provider?: AviationDataSource,
    signal?: AbortSignal
  ): Promise<{
    flights: FlightRecord[];
    airports: AirportRecord[];
    airlines: AirlineRecord[];
    airframes: AircraftAirframeRecord[];
  }> {
    return this.request('/api/v1/search', { query: { q, provider }, signal });
  }

  async register(email: string, password: string, displayName: string) {
    return this.request<{ token: string; user: AuthenticatedUser }>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, displayName }),
    });
  }

  async login(email: string, password: string) {
    return this.request<{ token: string; user: AuthenticatedUser }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  async logout() {
    return this.request('/api/v1/auth/logout', { method: 'POST' });
  }

  async updatePreferences(patch: Partial<UserPreferences>) {
    return this.request<{ user: AuthenticatedUser }>('/api/v1/user/preferences', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  }

  async toggleWatchlist(kind: 'flight' | 'airport' | 'aircraft', itemId: string) {
    return this.request<{ user: AuthenticatedUser }>('/api/v1/user/watchlist', {
      method: 'POST',
      body: JSON.stringify({ kind, itemId }),
    });
  }
}

export const apiClient = new ApiClient();

export function getWebSocketUrl(): string {
  if (API_BASE) {
    return API_BASE.replace(/^http/, 'ws') + '/ws';
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}
