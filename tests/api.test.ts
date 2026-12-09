import http from 'http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createExpressApp } from '../server.ts';

let server: http.Server;
let baseUrl = '';

beforeAll(async () => {
  const app = createExpressApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('SKYTRACE API v1 integration tests', () => {
  it('returns health status and demo provider metadata', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; provider: string; isSimulated: boolean };
    expect(body.ok).toBe(true);
    expect(body.provider).toBe('demo');
    expect(body.isSimulated).toBe(true);
  });

  it('validates invalid query parameters with HTTP 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/aircraft?lamin=999`);
    expect(res.status).toBe(400);
  });

  it('supports unified search across flights, airports, airlines, and airframes', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search?q=NBO`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      flights: unknown[];
      airports: Array<{ iata: string }>;
    };
    expect(body.ok).toBe(true);
    expect(body.airports.some((a) => a.iata === 'NBO')).toBe(true);
    expect(body.flights.length).toBeGreaterThan(0);
  });

  it('enforces auth on protected endpoints and supports register -> me -> watchlist -> logout', async () => {
    const unauth = await fetch(`${baseUrl}/api/v1/auth/me`);
    expect(unauth.status).toBe(401);

    const email = `pilot-${Date.now()}@skytrace.test`;
    const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: 'StrongPassword123!',
        displayName: 'Test Dispatcher',
      }),
    });
    expect(regRes.status).toBe(201);
    const regBody = (await regRes.json()) as { token: string; user: { email: string } };
    expect(regBody.token).toBeTruthy();

    const watchRes = await fetch(`${baseUrl}/api/v1/user/watchlist`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regBody.token}`,
      },
      body: JSON.stringify({ kind: 'airport', itemId: 'NBO' }),
    });
    expect(watchRes.status).toBe(200);
    const watchBody = (await watchRes.json()) as {
      user: { watchlist: { favoriteAirports: string[] } };
    };
    expect(watchBody.user.watchlist.favoriteAirports).toContain('NBO');

    const logoutRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${regBody.token}` },
    });
    expect(logoutRes.status).toBe(200);

    const afterLogout = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${regBody.token}` },
    });
    expect(afterLogout.status).toBe(401);
  });
});
