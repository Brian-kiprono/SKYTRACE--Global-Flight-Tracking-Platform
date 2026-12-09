import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { AuthenticatedUser, UserPreferences, UserWatchlist } from '../../src/types/aviation.ts';
import { getEnv } from '../config/env.ts';
import { logger } from '../utils/logger.ts';

interface StoredUserRecord {
  id: string;
  email: string;
  displayName: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  preferences: UserPreferences;
  watchlist: UserWatchlist;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  altitudeUnit: 'ft',
  speedUnit: 'kts',
  distanceUnit: 'nm',
  mapStyle: 'dark-matter',
  showTrails: true,
  showRoutes: true,
  showAirports: true,
  showLabels: true,
  interpolateMotion: true,
  clusterDenseTraffic: false,
};

export const DEFAULT_USER_WATCHLIST: UserWatchlist = {
  savedFlightIds: [],
  favoriteAirports: [],
  favoriteAircraftIcao24: [],
};

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const computed = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

class UserRepository {
  private readonly usersById = new Map<string, StoredUserRecord>();
  private readonly usersByEmail = new Map<string, StoredUserRecord>();
  private readonly revokedTokenJtis = new Set<string>();
  private readonly signingSecret: string;
  private readonly devStoreFile: string;

  constructor() {
    const env = getEnv();
    this.signingSecret = env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
    this.devStoreFile = path.resolve(process.cwd(), 'data', 'dev-users.json');
    this.loadDevStore();
  }

  private loadDevStore(): void {
    try {
      if (fs.existsSync(this.devStoreFile)) {
        const raw = fs.readFileSync(this.devStoreFile, 'utf8');
        const records = JSON.parse(raw) as StoredUserRecord[];
        for (const rec of records) {
          this.usersById.set(rec.id, rec);
          this.usersByEmail.set(rec.email.toLowerCase(), rec);
        }
      }
    } catch (err) {
      logger.warn('Could not read dev user store, starting clean', {
        error: err instanceof Error ? err.message : 'unknown',
      });
    }
  }

  private persistDevStore(): void {
    try {
      const dir = path.dirname(this.devStoreFile);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const rows = Array.from(this.usersById.values());
      fs.writeFileSync(this.devStoreFile, JSON.stringify(rows, null, 2), 'utf8');
    } catch (err) {
      logger.warn('Dev user store persistence skipped', {
        error: err instanceof Error ? err.message : 'unknown',
      });
    }
  }

  private toPublicUser(rec: StoredUserRecord): AuthenticatedUser {
    return {
      id: rec.id,
      email: rec.email,
      displayName: rec.displayName,
      createdAt: rec.createdAt,
      preferences: { ...rec.preferences },
      watchlist: {
        savedFlightIds: [...rec.watchlist.savedFlightIds],
        favoriteAirports: [...rec.watchlist.favoriteAirports],
        favoriteAircraftIcao24: [...rec.watchlist.favoriteAircraftIcao24],
      },
    };
  }

  createSessionToken(userId: string): string {
    const payload = {
      sub: userId,
      jti: crypto.randomBytes(12).toString('hex'),
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    };
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.signingSecret)
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  verifySessionToken(token: string): { userId: string; jti: string } | null {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.signingSecret)
      .update(encoded)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    try {
      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
        sub: string;
        jti: string;
        exp: number;
      };
      if (Date.now() > payload.exp) return null;
      if (this.revokedTokenJtis.has(payload.jti)) return null;
      return { userId: payload.sub, jti: payload.jti };
    } catch {
      return null;
    }
  }

  revokeToken(jti: string): void {
    this.revokedTokenJtis.add(jti);
  }

  async register(email: string, password: string, displayName: string): Promise<AuthenticatedUser> {
    const normalizedEmail = email.trim().toLowerCase();
    if (this.usersByEmail.has(normalizedEmail)) {
      const err = new Error('An account with this email already exists.') as Error & {
        statusCode?: number;
      };
      err.statusCode = 409;
      throw err;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const record: StoredUserRecord = {
      id: crypto.randomUUID(),
      email: normalizedEmail,
      displayName: displayName.trim(),
      passwordSalt: salt,
      passwordHash: hashPassword(password, salt),
      createdAt: new Date().toISOString(),
      preferences: { ...DEFAULT_USER_PREFERENCES },
      watchlist: {
        savedFlightIds: [],
        favoriteAirports: [],
        favoriteAircraftIcao24: [],
      },
    };
    this.usersById.set(record.id, record);
    this.usersByEmail.set(normalizedEmail, record);
    this.persistDevStore();
    return this.toPublicUser(record);
  }

  async authenticate(email: string, password: string): Promise<AuthenticatedUser | null> {
    const normalizedEmail = email.trim().toLowerCase();
    const record = this.usersByEmail.get(normalizedEmail);
    if (!record) return null;
    if (!verifyPassword(password, record.passwordSalt, record.passwordHash)) {
      return null;
    }
    return this.toPublicUser(record);
  }

  async getById(userId: string): Promise<AuthenticatedUser | null> {
    const rec = this.usersById.get(userId);
    return rec ? this.toPublicUser(rec) : null;
  }

  async updatePreferences(
    userId: string,
    patch: Partial<UserPreferences>
  ): Promise<AuthenticatedUser | null> {
    const rec = this.usersById.get(userId);
    if (!rec) return null;
    rec.preferences = { ...rec.preferences, ...patch };
    this.persistDevStore();
    return this.toPublicUser(rec);
  }

  async toggleWatchlistItem(
    userId: string,
    kind: 'flight' | 'airport' | 'aircraft',
    itemId: string
  ): Promise<AuthenticatedUser | null> {
    const rec = this.usersById.get(userId);
    if (!rec) return null;

    const clean = itemId.trim();
    const listKey =
      kind === 'flight'
        ? 'savedFlightIds'
        : kind === 'airport'
          ? 'favoriteAirports'
          : 'favoriteAircraftIcao24';

    const current = rec.watchlist[listKey];
    const idx = current.indexOf(clean);
    if (idx >= 0) {
      current.splice(idx, 1);
    } else {
      current.push(clean);
    }
    this.persistDevStore();
    return this.toPublicUser(rec);
  }
}

export const userRepository = new UserRepository();
