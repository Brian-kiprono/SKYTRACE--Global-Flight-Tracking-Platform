const EARTH_RADIUS_KM = 6371.0;

export function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function isValidCoordinate(lat: unknown, lon: unknown): boolean {
  if (typeof lat !== 'number' || typeof lon !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
  return lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}

export function normalizeLongitude(lon: number): number {
  let result = ((lon + 180) % 360 + 360) % 360 - 180;
  if (result === -180 && lon > 0) result = 180;
  return result;
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function initialBearingDeg(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const phi1 = toRadians(lat1);
  const phi2 = toRadians(lat2);
  const dLon = toRadians(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

export function interpolateGreatCircle(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  fraction: number
): { lat: number; lon: number; headingDeg: number } {
  const f = Math.max(0, Math.min(1, fraction));
  const phi1 = toRadians(lat1);
  const lambda1 = toRadians(lon1);
  const phi2 = toRadians(lat2);
  const lambda2 = toRadians(lon2);

  const d =
    2 *
    Math.asin(
      Math.sqrt(
        Math.sin((phi2 - phi1) / 2) ** 2 +
          Math.cos(phi1) * Math.cos(phi2) * Math.sin((lambda2 - lambda1) / 2) ** 2
      )
    );

  if (d < 1e-6) {
    return { lat: lat1, lon: lon1, headingDeg: initialBearingDeg(lat1, lon1, lat2, lon2) };
  }

  const a = Math.sin((1 - f) * d) / Math.sin(d);
  const b = Math.sin(f * d) / Math.sin(d);

  const x = a * Math.cos(phi1) * Math.cos(lambda1) + b * Math.cos(phi2) * Math.cos(lambda2);
  const y = a * Math.cos(phi1) * Math.sin(lambda1) + b * Math.cos(phi2) * Math.sin(lambda2);
  const z = a * Math.sin(phi1) + b * Math.sin(phi2);

  const lat = toDegrees(Math.atan2(z, Math.sqrt(x * x + y * y)));
  const lon = normalizeLongitude(toDegrees(Math.atan2(y, x)));

  const nextF = Math.min(1, f + 0.01);
  let headingDeg = initialBearingDeg(lat, lon, lat2, lon2);
  if (f < 0.99) {
    const a2 = Math.sin((1 - nextF) * d) / Math.sin(d);
    const b2 = Math.sin(nextF * d) / Math.sin(d);
    const x2 = a2 * Math.cos(phi1) * Math.cos(lambda1) + b2 * Math.cos(phi2) * Math.cos(lambda2);
    const y2 = a2 * Math.cos(phi1) * Math.sin(lambda1) + b2 * Math.cos(phi2) * Math.sin(lambda2);
    const z2 = a2 * Math.sin(phi1) + b2 * Math.sin(phi2);
    const latN = toDegrees(Math.atan2(z2, Math.sqrt(x2 * x2 + y2 * y2)));
    const lonN = normalizeLongitude(toDegrees(Math.atan2(y2, x2)));
    headingDeg = initialBearingDeg(lat, lon, latN, lonN);
  }

  return { lat, lon, headingDeg };
}

export function classifyRegion(lat: number, lon: number): string {
  if (lat >= 15 && lon >= -170 && lon <= -50) return 'North America';
  if (lat < 15 && lon >= -90 && lon <= -30) return 'South America';
  if (lat >= 35 && lon > -25 && lon <= 45) return 'Europe';
  if (lat < 35 && lat >= -40 && lon >= -20 && lon <= 55) return 'Africa';
  if (lat >= 12 && lat <= 45 && lon > 34 && lon <= 65) return 'Middle East';
  if (lat >= -10 && lon > 65 && lon <= 155) return 'Asia-Pacific';
  if (lat < -10 && lon >= 110 && lon <= 180) return 'Oceania';
  return 'Oceanic & Polar';
}
