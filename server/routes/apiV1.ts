import { Router } from 'express';
import { z } from 'zod';
import type {
  AircraftFilterParams,
  AviationDataSource,
  FlightStatus,
  GeoBounds,
} from '../../src/types/aviation.ts';
import { type AuthenticatedRequest, requireAuth } from '../middleware/auth.ts';
import { createRateLimiter } from '../middleware/rateLimit.ts';
import { providerRegistry } from '../providers/providerRegistry.ts';
import { userRepository } from '../repositories/userRepository.ts';

const providerEnum = z.enum(['demo', 'opensky', 'aviationstack', 'flightaware']);

const aircraftQuerySchema = z.object({
  provider: providerEnum.optional(),
  q: z.string().max(80).optional(),
  airline: z.string().max(40).optional(),
  aircraftType: z.string().max(40).optional(),
  country: z.string().max(60).optional(),
  airport: z.string().max(10).optional(),
  minAltFt: z.coerce.number().min(0).max(80000).optional(),
  maxAltFt: z.coerce.number().min(0).max(80000).optional(),
  minSpeedKts: z.coerce.number().min(0).max(2000).optional(),
  maxSpeedKts: z.coerce.number().min(0).max(2000).optional(),
  status: z
    .enum(['all', 'scheduled', 'climbing', 'en_route', 'descending', 'landed', 'delayed', 'cancelled', 'unknown'])
    .optional(),
  freshness: z.enum(['all', 'live', 'stale']).optional(),
  lamin: z.coerce.number().min(-90).max(90).optional(),
  lomin: z.coerce.number().min(-180).max(180).optional(),
  lamax: z.coerce.number().min(-90).max(90).optional(),
  lomax: z.coerce.number().min(-180).max(180).optional(),
});

const paginationSchema = z.object({
  provider: providerEnum.optional(),
  q: z.string().max(80).optional(),
  status: z.string().max(30).optional(),
  airline: z.string().max(40).optional(),
  airport: z.string().max(10).optional(),
  country: z.string().max(60).optional(),
  region: z.string().max(40).optional(),
  category: z.string().max(30).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

const registerSchema = z.object({
  email: z.string().email().max(120),
  password: z.string().min(8).max(128),
  displayName: z.string().min(2).max(60),
});

const loginSchema = z.object({
  email: z.string().email().max(120),
  password: z.string().min(1).max(128),
});

const preferencesPatchSchema = z.object({
  altitudeUnit: z.enum(['ft', 'm']).optional(),
  speedUnit: z.enum(['kts', 'kmh']).optional(),
  distanceUnit: z.enum(['nm', 'km']).optional(),
  mapStyle: z.enum(['dark-matter', 'voyager', 'positron', 'tactical-grid']).optional(),
  showTrails: z.boolean().optional(),
  showRoutes: z.boolean().optional(),
  showAirports: z.boolean().optional(),
  showLabels: z.boolean().optional(),
  interpolateMotion: z.boolean().optional(),
  clusterDenseTraffic: z.boolean().optional(),
});

const watchlistToggleSchema = z.object({
  kind: z.enum(['flight', 'airport', 'aircraft']),
  itemId: z.string().min(1).max(80),
});

export function buildApiV1Router(): Router {
  const router = Router();

  const generalLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 180,
    name: 'api-v1',
  });
  const authLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 25,
    name: 'api-auth',
  });

  router.use(generalLimiter);

  router.get('/health', (_req, res) => {
    const meta = providerRegistry.getMetaStatus();
    res.json({
      ok: true,
      service: 'skytrace-api',
      version: '1.0.0',
      timestampUtc: new Date().toISOString(),
      provider: meta.activeProvider,
      isSimulated: meta.isSimulated,
      rateLimited: meta.rateLimited,
      storageMode: meta.storageMode,
    });
  });

  router.get('/meta', (_req, res) => {
    res.json({
      ok: true,
      data: providerRegistry.getMetaStatus(),
    });
  });

  router.post('/meta/provider', (req, res) => {
    const parsed = z.object({ provider: providerEnum }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid provider selection.' });
      return;
    }
    const result = providerRegistry.setActiveProvider(parsed.data.provider);
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error });
      return;
    }
    res.json({ ok: true, data: providerRegistry.getMetaStatus() });
  });

  router.get('/aircraft', async (req, res, next) => {
    try {
      const parsed = aircraftQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({ ok: false, error: 'Invalid aircraft query parameters.' });
        return;
      }
      const q = parsed.data;
      const provider = providerRegistry.getProvider(q.provider as AviationDataSource | undefined);
      let bounds: GeoBounds | undefined;
      if (
        q.lamin !== undefined &&
        q.lomin !== undefined &&
        q.lamax !== undefined &&
        q.lomax !== undefined
      ) {
        bounds = { lamin: q.lamin, lomin: q.lomin, lamax: q.lamax, lomax: q.lomax };
      }

      const filters: AircraftFilterParams = {
        q: q.q,
        airline: q.airline,
        aircraftType: q.aircraftType,
        country: q.country,
        airport: q.airport,
        minAltFt: q.minAltFt,
        maxAltFt: q.maxAltFt,
        minSpeedKts: q.minSpeedKts,
        maxSpeedKts: q.maxSpeedKts,
        status: q.status as FlightStatus | 'all' | undefined,
        freshness: q.freshness,
        bounds,
      };

      const aircraft = await provider.getAircraft(filters);
      const health = provider.getHealth();
      res.json({
        ok: true,
        dataSource: provider.id,
        isSimulated: provider.isSimulated,
        attribution: provider.attribution,
        fetchedAt: Date.now(),
        rateLimited: health.rateLimited,
        providerError: health.lastError,
        total: aircraft.length,
        items: aircraft,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/aircraft/:icao24', async (req, res, next) => {
    try {
      const icao24 = req.params.icao24.trim();
      const providerOverride = providerEnum.safeParse(req.query.provider).data;
      const provider = providerRegistry.getProvider(providerOverride);
      const state = await provider.getAircraftById(icao24);
      if (!state) {
        res.status(404).json({ ok: false, error: 'Aircraft not found in active tracking window.' });
        return;
      }
      res.json({ ok: true, data: state });
    } catch (err) {
      next(err);
    }
  });

  router.get('/aircraft/:icao24/history', async (req, res, next) => {
    try {
      const providerOverride = providerEnum.safeParse(req.query.provider).data;
      const provider = providerRegistry.getProvider(providerOverride);
      const trail = await provider.getFlightHistory(req.params.icao24);
      res.json({
        ok: true,
        dataSource: provider.id,
        isSimulated: provider.isSimulated,
        items: trail,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/flights', async (req, res, next) => {
    try {
      const parsed = paginationSchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({ ok: false, error: 'Invalid flights query parameters.' });
        return;
      }
      const p = parsed.data;
      const provider = providerRegistry.getProvider(p.provider);
      const result = await provider.getFlights({
        q: p.q,
        status: p.status,
        airline: p.airline,
        airport: p.airport,
        page: p.page,
        pageSize: p.pageSize,
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  router.get('/flights/:id', async (req, res, next) => {
    try {
      const providerOverride = providerEnum.safeParse(req.query.provider).data;
      const provider = providerRegistry.getProvider(providerOverride);
      const flight = await provider.getFlightById(req.params.id);
      if (!flight) {
        res.status(404).json({ ok: false, error: 'Flight record not found.' });
        return;
      }
      res.json({ ok: true, data: flight });
    } catch (err) {
      next(err);
    }
  });

  router.get('/airports', async (req, res, next) => {
    try {
      const parsed = paginationSchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({ ok: false, error: 'Invalid airport query parameters.' });
        return;
      }
      const p = parsed.data;
      const provider = providerRegistry.getProvider(p.provider);
      const result = await provider.getAirports({
        q: p.q,
        country: p.country,
        region: p.region,
        page: p.page,
        pageSize: p.pageSize,
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  router.get('/airports/:code', async (req, res, next) => {
    try {
      const providerOverride = providerEnum.safeParse(req.query.provider).data;
      const provider = providerRegistry.getProvider(providerOverride);
      const details = await provider.getAirportById(req.params.code);
      if (!details) {
        res.status(404).json({ ok: false, error: 'Airport not found.' });
        return;
      }
      res.json({ ok: true, data: details });
    } catch (err) {
      next(err);
    }
  });

  router.get('/airlines', async (req, res, next) => {
    try {
      const parsed = paginationSchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({ ok: false, error: 'Invalid airline query parameters.' });
        return;
      }
      const p = parsed.data;
      const provider = providerRegistry.getProvider(p.provider);
      const result = await provider.getAirlines({
        q: p.q,
        country: p.country,
        page: p.page,
        pageSize: p.pageSize,
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  router.get('/airlines/:code', async (req, res, next) => {
    try {
      const providerOverride = providerEnum.safeParse(req.query.provider).data;
      const provider = providerRegistry.getProvider(providerOverride);
      const details = await provider.getAirlineById(req.params.code);
      if (!details) {
        res.status(404).json({ ok: false, error: 'Airline not found.' });
        return;
      }
      res.json({ ok: true, data: details });
    } catch (err) {
      next(err);
    }
  });

  router.get('/airframes', async (req, res, next) => {
    try {
      const parsed = paginationSchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({ ok: false, error: 'Invalid airframes query parameters.' });
        return;
      }
      const p = parsed.data;
      const provider = providerRegistry.getProvider(p.provider);
      const result = await provider.getAircraftDetails({
        q: p.q,
        category: p.category,
        page: p.page,
        pageSize: p.pageSize,
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  router.get('/airframes/:icao24', async (req, res, next) => {
    try {
      const providerOverride = providerEnum.safeParse(req.query.provider).data;
      const provider = providerRegistry.getProvider(providerOverride);
      const details = await provider.getAircraftAirframeById(req.params.icao24);
      if (!details) {
        res.status(404).json({ ok: false, error: 'Airframe record not found.' });
        return;
      }
      res.json({ ok: true, data: details });
    } catch (err) {
      next(err);
    }
  });

  router.get('/routes', async (req, res, next) => {
    try {
      const origin = typeof req.query.origin === 'string' ? req.query.origin.trim() : '';
      const destination =
        typeof req.query.destination === 'string' ? req.query.destination.trim() : '';
      if (!origin || !destination) {
        res.status(400).json({ ok: false, error: 'origin and destination codes are required.' });
        return;
      }
      const provider = providerRegistry.getProvider();
      const route = await provider.getRoute(origin, destination);
      if (!route) {
        res.status(404).json({ ok: false, error: 'Route endpoints not found.' });
        return;
      }
      res.json({ ok: true, data: route });
    } catch (err) {
      next(err);
    }
  });

  router.get('/analytics', async (req, res, next) => {
    try {
      const providerOverride = providerEnum.safeParse(req.query.provider).data;
      const snapshot = await providerRegistry.getAnalyticsSnapshot(providerOverride);
      res.json({ ok: true, data: snapshot });
    } catch (err) {
      next(err);
    }
  });

  router.get('/search', async (req, res, next) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (!q) {
        res.json({
          ok: true,
          flights: [],
          airports: [],
          airlines: [],
          airframes: [],
        });
        return;
      }
      const providerOverride = providerEnum.safeParse(req.query.provider).data;
      const provider = providerRegistry.getProvider(providerOverride);

      const [flights, airports, airlines, airframes] = await Promise.all([
        provider.getFlights({ q, page: 1, pageSize: 8 }),
        provider.getAirports({ q, page: 1, pageSize: 8 }),
        provider.getAirlines({ q, page: 1, pageSize: 6 }),
        provider.getAircraftDetails({ q, page: 1, pageSize: 6 }),
      ]);

      res.json({
        ok: true,
        dataSource: provider.id,
        isSimulated: provider.isSimulated,
        flights: flights.items,
        airports: airports.items,
        airlines: airlines.items,
        airframes: airframes.items,
      });
    } catch (err) {
      next(err);
    }
  });

  // --- Authentication & User Account Endpoints ---
  router.post('/auth/register', authLimiter, async (req, res, next) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          ok: false,
          error: parsed.error.issues.map((i) => i.message).join(' '),
        });
        return;
      }
      const user = await userRepository.register(
        parsed.data.email,
        parsed.data.password,
        parsed.data.displayName
      );
      const token = userRepository.createSessionToken(user.id);
      res.status(201).json({ ok: true, token, user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/login', authLimiter, async (req, res, next) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ ok: false, error: 'Valid email and password are required.' });
        return;
      }
      const user = await userRepository.authenticate(parsed.data.email, parsed.data.password);
      if (!user) {
        res.status(401).json({ ok: false, error: 'Invalid email or password.' });
        return;
      }
      const token = userRepository.createSessionToken(user.id);
      res.json({ ok: true, token, user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authTokenJti) {
      userRepository.revokeToken(req.authTokenJti);
    }
    res.json({ ok: true });
  });

  router.get('/auth/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = await userRepository.getById(req.authUserId!);
    if (!user) {
      res.status(404).json({ ok: false, error: 'User not found.' });
      return;
    }
    res.json({ ok: true, user });
  });

  router.put('/user/preferences', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = preferencesPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid user preferences payload.' });
      return;
    }
    const user = await userRepository.updatePreferences(req.authUserId!, parsed.data);
    if (!user) {
      res.status(404).json({ ok: false, error: 'User not found.' });
      return;
    }
    res.json({ ok: true, user });
  });

  router.post('/user/watchlist', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = watchlistToggleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid watchlist payload.' });
      return;
    }
    const user = await userRepository.toggleWatchlistItem(
      req.authUserId!,
      parsed.data.kind,
      parsed.data.itemId
    );
    if (!user) {
      res.status(404).json({ ok: false, error: 'User not found.' });
      return;
    }
    res.json({ ok: true, user });
  });

  return router;
}
