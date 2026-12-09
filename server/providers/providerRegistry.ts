import type {
  AnalyticsSnapshot,
  AviationDataSource,
  ProviderMetaStatus,
} from '../../src/types/aviation.ts';
import { getEnv } from '../config/env.ts';
import { sharedCacheStore } from '../repositories/cacheStore.ts';
import { classifyRegion } from '../utils/geo.ts';
import { AeroApiProvider } from './aeroApiProvider.ts';
import { AviationstackProvider } from './aviationstackProvider.ts';
import { DemoAviationProvider } from './demoProvider.ts';
import { OpenSkyAviationProvider } from './openSkyProvider.ts';
import type { AviationDataProvider } from './types.ts';

class ProviderRegistry {
  private readonly providers: Map<AviationDataSource, AviationDataProvider>;
  private activeId: AviationDataSource;

  constructor() {
    const demo = new DemoAviationProvider();
    const opensky = new OpenSkyAviationProvider(sharedCacheStore);
    const aviationstack = new AviationstackProvider(sharedCacheStore);
    const flightaware = new AeroApiProvider();

    this.providers = new Map<AviationDataSource, AviationDataProvider>([
      ['demo', demo],
      ['opensky', opensky],
      ['aviationstack', aviationstack],
      ['flightaware', flightaware],
    ]);

    const configured = getEnv().AVIATION_PROVIDER;
    const chosen = this.providers.get(configured);
    this.activeId = chosen && chosen.isConfigured() ? configured : 'demo';
  }

  getProvider(overrideId?: AviationDataSource): AviationDataProvider {
    if (overrideId) {
      const p = this.providers.get(overrideId);
      if (p && p.isConfigured()) return p;
    }
    return this.providers.get(this.activeId)!;
  }

  setActiveProvider(id: AviationDataSource): { ok: boolean; error?: string } {
    const p = this.providers.get(id);
    if (!p) {
      return { ok: false, error: `Unknown provider: ${id}` };
    }
    if (!p.isConfigured()) {
      return {
        ok: false,
        error: `${p.label} requires server-side API credentials before activation.`,
      };
    }
    this.activeId = id;
    return { ok: true };
  }

  getMetaStatus(): ProviderMetaStatus {
    const active = this.getProvider();
    const health = active.getHealth();
    return {
      activeProvider: active.id,
      isSimulated: active.isSimulated,
      availableProviders: [
        {
          id: 'demo',
          label: 'Demonstration Simulator',
          configured: true,
          requiresKey: false,
          attribution: 'Simulated global dataset — not live aviation data',
          notes: 'Runs immediately without API keys across 210+ global corridors.',
        },
        {
          id: 'opensky',
          label: 'OpenSky Network',
          configured: true,
          requiresKey: false,
          attribution: 'The OpenSky Network (https://opensky-network.org)',
          notes: 'Real live ADS-B state vectors. Optional OPENSKY_USERNAME/PASSWORD increases rate limits.',
        },
        {
          id: 'aviationstack',
          label: 'Aviationstack',
          configured: this.providers.get('aviationstack')!.isConfigured(),
          requiresKey: true,
          attribution: 'Aviationstack Commercial API',
          notes: 'Requires AVIATIONSTACK_API_KEY in server environment.',
        },
        {
          id: 'flightaware',
          label: 'FlightAware AeroAPI',
          configured: this.providers.get('flightaware')!.isConfigured(),
          requiresKey: true,
          attribution: 'FlightAware AeroAPI v4',
          notes: 'Requires FLIGHTAWARE_API_KEY in server environment.',
        },
      ],
      lastSyncAt: health.lastSyncAt,
      rateLimited: health.rateLimited,
      lastError: health.lastError,
      storageMode: getEnv().DATABASE_URL ? 'postgres' : 'dev-store',
    };
  }

  async getAnalyticsSnapshot(providerOverride?: AviationDataSource): Promise<AnalyticsSnapshot> {
    const provider = this.getProvider(providerOverride);
    const states = await provider.getAircraft();

    let airborneCount = 0;
    let onGroundCount = 0;
    let staleCount = 0;

    const regionCounts = new Map<string, number>();
    const altBands = new Map<string, number>([
      ['Ground / <5k ft', 0],
      ['5k – 18k ft', 0],
      ['18k – 30k ft', 0],
      ['30k – 38k ft', 0],
      ['> 38k ft', 0],
    ]);
    const speedBands = new Map<string, number>([
      ['< 150 kts', 0],
      ['150 – 300 kts', 0],
      ['300 – 450 kts', 0],
      ['450+ kts', 0],
    ]);
    const airlineCounts = new Map<string, { name: string; code: string; count: number }>();
    const airportTraffic = new Map<string, { code: string; name: string; departures: number; arrivals: number }>();

    for (const ac of states) {
      if (ac.onGround) onGroundCount++;
      else airborneCount++;
      if (ac.isStale) staleCount++;

      const reg = classifyRegion(ac.latitude, ac.longitude);
      regionCounts.set(reg, (regionCounts.get(reg) ?? 0) + 1);

      const altFt = ac.barometricAltitudeM !== null ? ac.barometricAltitudeM * 3.28084 : 0;
      if (ac.onGround || altFt < 5000) {
        altBands.set('Ground / <5k ft', (altBands.get('Ground / <5k ft') ?? 0) + 1);
      } else if (altFt < 18000) {
        altBands.set('5k – 18k ft', (altBands.get('5k – 18k ft') ?? 0) + 1);
      } else if (altFt < 30000) {
        altBands.set('18k – 30k ft', (altBands.get('18k – 30k ft') ?? 0) + 1);
      } else if (altFt <= 38000) {
        altBands.set('30k – 38k ft', (altBands.get('30k – 38k ft') ?? 0) + 1);
      } else {
        altBands.set('> 38k ft', (altBands.get('> 38k ft') ?? 0) + 1);
      }

      const spd = ac.groundSpeedKts ?? 0;
      if (spd < 150) speedBands.set('< 150 kts', (speedBands.get('< 150 kts') ?? 0) + 1);
      else if (spd < 300) speedBands.set('150 – 300 kts', (speedBands.get('150 – 300 kts') ?? 0) + 1);
      else if (spd < 450) speedBands.set('300 – 450 kts', (speedBands.get('300 – 450 kts') ?? 0) + 1);
      else speedBands.set('450+ kts', (speedBands.get('450+ kts') ?? 0) + 1);

      if (ac.airlineIcao) {
        const existing = airlineCounts.get(ac.airlineIcao) ?? {
          name: ac.airlineName ?? ac.airlineIcao,
          code: ac.airlineIcao,
          count: 0,
        };
        existing.count++;
        airlineCounts.set(ac.airlineIcao, existing);
      }

      if (ac.originIata) {
        const cur = airportTraffic.get(ac.originIata) ?? {
          code: ac.originIata,
          name: ac.originIata,
          departures: 0,
          arrivals: 0,
        };
        cur.departures++;
        airportTraffic.set(ac.originIata, cur);
      }
      if (ac.destinationIata) {
        const cur = airportTraffic.get(ac.destinationIata) ?? {
          code: ac.destinationIata,
          name: ac.destinationIata,
          departures: 0,
          arrivals: 0,
        };
        cur.arrivals++;
        airportTraffic.set(ac.destinationIata, cur);
      }
    }

    return {
      generatedAt: Date.now(),
      dataSource: provider.id,
      isSimulated: provider.isSimulated,
      totalTracked: states.length,
      airborneCount,
      onGroundCount,
      staleCount,
      byRegion: Array.from(regionCounts.entries())
        .map(([region, count]) => ({ region, count }))
        .sort((a, b) => b.count - a.count),
      byAltitudeBand: Array.from(altBands.entries()).map(([band, count]) => ({ band, count })),
      bySpeedBand: Array.from(speedBands.entries()).map(([band, count]) => ({ band, count })),
      topAirlines: Array.from(airlineCounts.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 8),
      topAirports: Array.from(airportTraffic.values())
        .sort((a, b) => b.departures + b.arrivals - (a.departures + a.arrivals))
        .slice(0, 8),
    };
  }
}

export const providerRegistry = new ProviderRegistry();
