import { useCallback, useState } from 'react';
import { apiClient } from '../services/apiClient';
import type { AuthenticatedUser, UserPreferences } from '../types/aviation';

export const DEFAULT_PREFERENCES: UserPreferences = {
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

const PREFS_STORAGE_KEY = 'skytrace_ui_prefs_v1';

function loadLocalPrefs(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return { ...DEFAULT_PREFERENCES, ...(JSON.parse(raw) as Partial<UserPreferences>) };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function useAuthAndPreferences() {
  // Auth token kept strictly in React memory (never persisted to localStorage)
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [guestPrefs, setGuestPrefs] = useState<UserPreferences>(loadLocalPrefs);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const preferences = user ? user.preferences : guestPrefs;

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      if (user) {
        const prev = user.preferences;
        setUser({ ...user, preferences: { ...prev, ...patch } });
        try {
          const res = await apiClient.updatePreferences(patch);
          setUser(res.user);
        } catch {
          setUser((cur) => (cur ? { ...cur, preferences: prev } : cur));
        }
      } else {
        setGuestPrefs((prev) => {
          const next = { ...prev, ...patch };
          try {
            localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // ignore storage quota errors
          }
          return next;
        });
      }
    },
    [user]
  );

  const login = useCallback(async (email: string, password: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await apiClient.login(email, password);
      apiClient.setToken(res.token);
      setUser(res.user);
      return true;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed');
      return false;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const register = useCallback(async (email: string, password: string, displayName: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await apiClient.register(email, password, displayName);
      apiClient.setToken(res.token);
      setUser(res.user);
      return true;
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Registration failed');
      return false;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiClient.logout();
    } catch {
      // Clear local session regardless
    }
    apiClient.setToken(null);
    setUser(null);
  }, []);

  const toggleWatchlist = useCallback(
    async (kind: 'flight' | 'airport' | 'aircraft', itemId: string) => {
      if (!user) return false;
      try {
        const res = await apiClient.toggleWatchlist(kind, itemId);
        setUser(res.user);
        return true;
      } catch {
        return false;
      }
    },
    [user]
  );

  return {
    user,
    isAuthenticated: Boolean(user),
    preferences,
    authError,
    authLoading,
    setAuthError,
    login,
    register,
    logout,
    updatePreferences,
    toggleWatchlist,
  };
}
