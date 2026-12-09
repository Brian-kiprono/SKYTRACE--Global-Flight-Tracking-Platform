import type { AltitudeUnit, DistanceUnit, SpeedUnit } from '../types/aviation';

const METERS_TO_FEET = 3.280839895;
const KNOTS_TO_KMH = 1.852;
const KM_TO_NM = 0.539956803;

export function formatAltitude(meters: number | null, unit: AltitudeUnit): string {
  if (meters === null || !Number.isFinite(meters)) return 'Unavailable';
  if (unit === 'm') {
    return `${Math.round(meters).toLocaleString()} m`;
  }
  const feet = Math.round(meters * METERS_TO_FEET);
  return `${feet.toLocaleString()} ft`;
}

export function formatFlightLevelOrAlt(meters: number | null, unit: AltitudeUnit): string {
  if (meters === null || !Number.isFinite(meters)) return 'N/A';
  const feet = Math.round(meters * METERS_TO_FEET);
  if (unit === 'm') return `${Math.round(meters).toLocaleString()} m`;
  if (feet >= 18000) return `FL${Math.round(feet / 100)}`;
  return `${feet.toLocaleString()} ft`;
}

export function formatSpeed(knots: number | null, unit: SpeedUnit): string {
  if (knots === null || !Number.isFinite(knots)) return 'Unavailable';
  if (unit === 'kmh') {
    return `${Math.round(knots * KNOTS_TO_KMH).toLocaleString()} km/h`;
  }
  return `${Math.round(knots).toLocaleString()} kts`;
}

export function formatDistance(km: number | null, unit: DistanceUnit): string {
  if (km === null || !Number.isFinite(km)) return 'Unavailable';
  if (unit === 'nm') {
    return `${Math.round(km * KM_TO_NM).toLocaleString()} nm`;
  }
  return `${Math.round(km).toLocaleString()} km`;
}

export function formatVerticalRate(fpm: number | null, unit: AltitudeUnit): string {
  if (fpm === null || !Number.isFinite(fpm)) return 'Unavailable';
  const sign = fpm > 0 ? '+' : '';
  if (unit === 'm') {
    const mps = (fpm * 0.00508).toFixed(1);
    return `${sign}${mps} m/s`;
  }
  return `${sign}${Math.round(fpm).toLocaleString()} ft/min`;
}

export function formatCoords(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(3)}° ${latDir}, ${Math.abs(lon).toFixed(3)}° ${lonDir}`;
}

export function formatRelativeAge(epochMs: number): string {
  const diffSec = Math.max(0, Math.round((Date.now() - epochMs) / 1000));
  if (diffSec < 5) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  return `${Math.floor(mins / 60)}h ago`;
}

export function formatUtcAndLocal(isoOrMs: string | number | null, timeZone?: string): {
  utc: string;
  local: string;
} {
  if (!isoOrMs) return { utc: 'Unavailable', local: 'Unavailable' };
  const date = typeof isoOrMs === 'number' ? new Date(isoOrMs) : new Date(isoOrMs);
  if (Number.isNaN(date.getTime())) return { utc: 'Unavailable', local: 'Unavailable' };

  const utc = date.toISOString().slice(11, 16) + ' UTC';
  try {
    const local = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timeZone || undefined,
      timeZoneName: 'short',
    }).format(date);
    return { utc, local };
  } catch {
    return { utc, local: utc };
  }
}

export function statusLabel(status: string): string {
  switch (status) {
    case 'climbing':
      return 'Climbing';
    case 'en_route':
      return 'En Route';
    case 'descending':
      return 'Descending';
    case 'landed':
      return 'Landed';
    case 'scheduled':
      return 'Scheduled';
    case 'delayed':
      return 'Delayed';
    case 'cancelled':
      return 'Cancelled';
    default:
      return 'Unknown';
  }
}
