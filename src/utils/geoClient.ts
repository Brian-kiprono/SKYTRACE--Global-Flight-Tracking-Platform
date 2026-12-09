const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/**
 * Generates great-circle arc segments between two coordinates and splits cleanly
 * whenever consecutive longitudes cross the International Date Line (±180°).
 */
export function buildGreatCircleSegments(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  steps = 64
): Array<Array<[number, number]>> {
  const phi1 = lat1 * DEG2RAD;
  const lam1 = lon1 * DEG2RAD;
  const phi2 = lat2 * DEG2RAD;
  const lam2 = lon2 * DEG2RAD;

  const d =
    2 *
    Math.asin(
      Math.sqrt(
        Math.sin((phi2 - phi1) / 2) ** 2 +
          Math.cos(phi1) * Math.cos(phi2) * Math.sin((lam2 - lam1) / 2) ** 2
      )
    );

  const points: Array<[number, number]> = [];
  if (d < 1e-6) {
    return [
      [
        [lon1, lat1],
        [lon2, lat2],
      ],
    ];
  }

  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const a = Math.sin((1 - f) * d) / Math.sin(d);
    const b = Math.sin(f * d) / Math.sin(d);

    const x = a * Math.cos(phi1) * Math.cos(lam1) + b * Math.cos(phi2) * Math.cos(lam2);
    const y = a * Math.cos(phi1) * Math.sin(lam1) + b * Math.cos(phi2) * Math.sin(lam2);
    const z = a * Math.sin(phi1) + b * Math.sin(phi2);

    const lat = Math.atan2(z, Math.sqrt(x * x + y * y)) * RAD2DEG;
    const lon = Math.atan2(y, x) * RAD2DEG;
    points.push([Number(lon.toFixed(5)), Number(lat.toFixed(5))]);
  }

  return splitAtAntimeridian(points);
}

/**
 * Splits a polyline into multiple LineString segments wherever a segment jumps
 * across the ±180° International Date Line (>180° longitude delta).
 */
export function splitAtAntimeridian(coords: Array<[number, number]>): Array<Array<[number, number]>> {
  if (coords.length < 2) return coords.length ? [coords] : [];
  const segments: Array<Array<[number, number]>> = [];
  let current: Array<[number, number]> = [coords[0]];

  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1];
    const curr = coords[i];
    if (Math.abs(curr[0] - prev[0]) > 180) {
      if (current.length >= 2) segments.push(current);
      current = [curr];
    } else {
      current.push(curr);
    }
  }
  if (current.length >= 2) {
    segments.push(current);
  }
  return segments;
}

/**
 * Dead-reckoning visual interpolation helper (used ONLY for smooth visual
 * framing between ticks while preserving observed coordinates & timestamps).
 */
export function projectDeadReckoning(
  lat: number,
  lon: number,
  headingDeg: number | null,
  groundSpeedKts: number | null,
  elapsedSec: number
): { lat: number; lon: number } {
  if (
    headingDeg === null ||
    groundSpeedKts === null ||
    groundSpeedKts < 20 ||
    elapsedSec <= 0 ||
    elapsedSec > 20
  ) {
    return { lat, lon };
  }
  const distKm = (groundSpeedKts * 1.852 * elapsedSec) / 3600;
  const angularDist = distKm / 6371.0;
  const brng = headingDeg * DEG2RAD;
  const phi1 = lat * DEG2RAD;
  const lam1 = lon * DEG2RAD;

  const phi2 = Math.asin(
    Math.sin(phi1) * Math.cos(angularDist) +
      Math.cos(phi1) * Math.sin(angularDist) * Math.cos(brng)
  );
  const lam2 =
    lam1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(angularDist) * Math.cos(phi1),
      Math.cos(angularDist) - Math.sin(phi1) * Math.sin(phi2)
    );

  let nextLon = lam2 * RAD2DEG;
  if (nextLon > 180) nextLon -= 360;
  if (nextLon < -180) nextLon += 360;

  return {
    lat: Math.max(-85, Math.min(85, phi2 * RAD2DEG)),
    lon: nextLon,
  };
}
