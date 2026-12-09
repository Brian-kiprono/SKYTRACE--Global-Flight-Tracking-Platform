import { useCallback, useEffect, useRef, useState } from 'react';
import { generateStaticFallbackAircraft, STATIC_AIRPORTS_SEED } from '../data/staticFallback';
import { apiClient, getWebSocketUrl } from '../services/apiClient';
import type {
  AircraftFilterParams,
  AircraftState,
  AirportRecord,
  AviationDataSource,
  GeoBounds,
  ProviderMetaStatus,
} from '../types/aviation';

export type StreamConnectionState = 'connecting' | 'websocket' | 'polling' | 'static-fallback' | 'error';

export function useAviationData(options: {
  provider: AviationDataSource;
  filters: AircraftFilterParams;
  bounds?: GeoBounds;
}) {
  const [aircraft, setAircraft] = useState<AircraftState[]>([]);
  const [airports, setAirports] = useState<AirportRecord[]>([]);
  const [meta, setMeta] = useState<ProviderMetaStatus | null>(null);
  const [connectionState, setConnectionState] = useState<StreamConnectionState>('connecting');
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [dataSource, setDataSource] = useState<AviationDataSource>(options.provider);
  const [isSimulated, setIsSimulated] = useState<boolean>(options.provider === 'demo');
  const [providerError, setProviderError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  const wsRef = useRef<WebSocket | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const hasActiveFilters = Boolean(
    options.filters.q ||
      options.filters.airline ||
      options.filters.aircraftType ||
      options.filters.country ||
      options.filters.airport ||
      options.filters.minAltFt !== undefined ||
      options.filters.maxAltFt !== undefined ||
      options.filters.minSpeedKts !== undefined ||
      options.filters.maxSpeedKts !== undefined ||
      (options.filters.status && options.filters.status !== 'all') ||
      (options.filters.freshness && options.filters.freshness !== 'all')
  );

  const fetchMeta = useCallback(async () => {
    try {
      const m = await apiClient.getMeta();
      setMeta(m);
      setDataSource(m.activeProvider);
      setIsSimulated(m.isSimulated);
      setRateLimited(m.rateLimited);
      setProviderError(m.lastError);
      return m;
    } catch {
      return null;
    }
  }, []);

  const fetchAirports = useCallback(async () => {
    try {
      const res = await apiClient.getAirports({ page: 1, pageSize: 100 });
      setAirports(res.items);
    } catch {
      setAirports(STATIC_AIRPORTS_SEED);
    }
  }, []);

  const fetchAircraftRest = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await apiClient.getAircraft(
        { ...options.filters, bounds: options.bounds, provider: options.provider },
        controller.signal
      );
      setAircraft(res.items);
      setDataSource(res.dataSource);
      setIsSimulated(res.isSimulated);
      setLastUpdatedAt(res.fetchedAt);
      setRateLimited(res.rateLimited);
      setProviderError(res.providerError);
      setLoading(false);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      // Only fall back to static bundle if backend API is completely unreachable (e.g. static Vercel/Netlify deploy)
      setConnectionState('static-fallback');
      setAircraft(generateStaticFallbackAircraft());
      setAirports((prev) => (prev.length ? prev : STATIC_AIRPORTS_SEED));
      setDataSource('demo');
      setIsSimulated(true);
      setLastUpdatedAt(Date.now());
      setProviderError('Backend API unreachable — displaying static frontend demonstration dataset.');
      setLoading(false);
    }
  }, [options.bounds, options.filters, options.provider]);

  // Initial load of meta & airports
  useEffect(() => {
    void fetchMeta();
    void fetchAirports();
  }, [fetchMeta, fetchAirports]);

  // Real-time WebSocket when no attribute filters are narrowing the stream; REST polling when filtered
  useEffect(() => {
    if (hasActiveFilters) {
      wsRef.current?.close();
      wsRef.current = null;
      setConnectionState('polling');
      void fetchAircraftRest();
      const timer = setInterval(() => void fetchAircraftRest(), options.provider === 'demo' ? 3000 : 15000);
      return () => clearInterval(timer);
    }

    let closedByEffect = false;
    let fallbackTimer: ReturnType<typeof setInterval> | null = null;

    const connectWs = () => {
      try {
        const ws = new WebSocket(getWebSocketUrl());
        wsRef.current = ws;

        ws.onopen = () => {
          if (closedByEffect) return;
          setConnectionState('websocket');
          ws.send(
            JSON.stringify({
              type: 'subscribe',
              bounds: options.bounds,
              provider: options.provider,
            })
          );
        };

        ws.onmessage = (evt) => {
          if (closedByEffect) return;
          try {
            const msg = JSON.parse(evt.data as string) as {
              type: string;
              dataSource: AviationDataSource;
              isSimulated: boolean;
              rateLimited: boolean;
              providerError: string | null;
              fetchedAt: number;
              items: AircraftState[];
            };
            if (msg.type === 'aircraft:snapshot' || msg.type === 'aircraft:delta') {
              setAircraft(msg.items);
              setDataSource(msg.dataSource);
              setIsSimulated(msg.isSimulated);
              setRateLimited(msg.rateLimited);
              setProviderError(msg.providerError);
              setLastUpdatedAt(msg.fetchedAt);
              setLoading(false);
            }
          } catch {
            // ignore malformed frame
          }
        };

        ws.onerror = () => {
          if (closedByEffect) return;
          setConnectionState('polling');
        };

        ws.onclose = () => {
          if (closedByEffect) return;
          setConnectionState('polling');
          if (!fallbackTimer) {
            void fetchAircraftRest();
            fallbackTimer = setInterval(
              () => void fetchAircraftRest(),
              options.provider === 'demo' ? 3000 : 15000
            );
          }
        };
      } catch {
        setConnectionState('polling');
        void fetchAircraftRest();
        fallbackTimer = setInterval(
          () => void fetchAircraftRest(),
          options.provider === 'demo' ? 3000 : 15000
        );
      }
    };

    connectWs();

    return () => {
      closedByEffect = true;
      wsRef.current?.close();
      wsRef.current = null;
      if (fallbackTimer) clearInterval(fallbackTimer);
    };
  }, [hasActiveFilters, options.provider, options.bounds, fetchAircraftRest]);

  // Update WebSocket subscription whenever bounds or provider changes
  useEffect(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && !hasActiveFilters) {
      ws.send(
        JSON.stringify({
          type: 'subscribe',
          bounds: options.bounds,
          provider: options.provider,
        })
      );
    }
  }, [options.bounds, options.provider, hasActiveFilters]);

  const switchProvider = useCallback(
    async (next: AviationDataSource) => {
      setLoading(true);
      setProviderError(null);
      try {
        const updatedMeta = await apiClient.setProvider(next);
        setMeta(updatedMeta);
        setDataSource(updatedMeta.activeProvider);
        setIsSimulated(updatedMeta.isSimulated);
        setRateLimited(updatedMeta.rateLimited);
        setProviderError(updatedMeta.lastError);
        await fetchAircraftRest();
        return { ok: true as const };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to switch provider';
        setProviderError(msg);
        setLoading(false);
        return { ok: false as const, error: msg };
      }
    },
    [fetchAircraftRest]
  );

  return {
    aircraft,
    airports,
    meta,
    connectionState,
    lastUpdatedAt,
    dataSource,
    isSimulated,
    providerError,
    rateLimited,
    loading,
    refreshNow: fetchAircraftRest,
    switchProvider,
  };
}
