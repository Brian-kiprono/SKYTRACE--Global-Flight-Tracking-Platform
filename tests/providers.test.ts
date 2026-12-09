import { describe, expect, it } from 'vitest';
import { DemoAviationProvider } from '../server/providers/demoProvider.ts';
import { OpenSkyAviationProvider } from '../server/providers/openSkyProvider.ts';
import { InMemoryCacheStore } from '../server/repositories/cacheStore.ts';

describe('DemoAviationProvider', () => {
  const demo = new DemoAviationProvider();

  it('explicitly tags all aircraft and flights as simulated demo data', async () => {
    const aircraft = await demo.getAircraft();
    expect(aircraft.length).toBeGreaterThan(100);
    for (const ac of aircraft) {
      expect(ac.isSimulated).toBe(true);
      expect(ac.dataSource).toBe('demo');
      expect(ac.latitude).toBeGreaterThanOrEqual(-90);
      expect(ac.latitude).toBeLessThanOrEqual(90);
      expect(ac.longitude).toBeGreaterThanOrEqual(-180);
      expect(ac.longitude).toBeLessThanOrEqual(180);
    }
  });

  it('filters aircraft by geographic viewport bounds and search query', async () => {
    const kenyaArea = await demo.getAircraft({
      bounds: { lamin: -10, lomin: 30, lamax: 10, lomax: 45 },
    });
    expect(kenyaArea.length).toBeGreaterThan(0);
    for (const ac of kenyaArea) {
      expect(ac.latitude).toBeGreaterThanOrEqual(-10);
      expect(ac.latitude).toBeLessThanOrEqual(10);
    }

    const nboFlights = await demo.getFlights({ q: 'NBO', page: 1, pageSize: 20 });
    expect(nboFlights.items.length).toBeGreaterThan(0);
  });

  it('returns airport intelligence including runways and nearby airports for NBO', async () => {
    const detail = await demo.getAirportById('NBO');
    expect(detail).not.toBeNull();
    expect(detail!.airport.icao).toBe('HKJK');
    expect(detail!.airport.runways.length).toBeGreaterThan(0);
    expect(detail!.nearbyAirports.length).toBeGreaterThan(0);
  });
});

describe('OpenSkyAviationProvider normalization & safeguards', () => {
  it('never marks OpenSky data as simulated and handles unauthenticated airport catalog cleanly', async () => {
    const opensky = new OpenSkyAviationProvider(new InMemoryCacheStore());
    expect(opensky.isSimulated).toBe(false);
    const ap = await opensky.getAirportById('LHR');
    expect(ap?.airport.icao).toBe('EGLL');
    expect(ap?.airport.isSimulated).toBe(false);
  });
});
