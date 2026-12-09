import { describe, expect, it } from 'vitest';
import {
  classifyRegion,
  haversineDistanceKm,
  interpolateGreatCircle,
  isValidCoordinate,
} from '../server/utils/geo.ts';
import { buildGreatCircleSegments, splitAtAntimeridian } from '../src/utils/geoClient.ts';
import { formatAltitude, formatDistance, formatSpeed } from '../src/utils/units.ts';

describe('Geospatial math & antimeridian handling', () => {
  it('computes accurate Haversine distance between Nairobi (NBO) and London (LHR)', () => {
    const dist = haversineDistanceKm(-1.3192, 36.9278, 51.47, -0.4543);
    expect(dist).toBeGreaterThan(6750);
    expect(dist).toBeLessThan(6900);
  });

  it('validates geographic coordinates and rejects NaN/out-of-bounds', () => {
    expect(isValidCoordinate(-1.3192, 36.9278)).toBe(true);
    expect(isValidCoordinate(91, 0)).toBe(false);
    expect(isValidCoordinate(0, -181)).toBe(false);
    expect(isValidCoordinate(NaN, 10)).toBe(false);
    expect(isValidCoordinate(null, 10)).toBe(false);
  });

  it('interpolates midpoint along great circle between NBO and DXB', () => {
    const mid = interpolateGreatCircle(-1.3192, 36.9278, 25.2532, 55.3657, 0.5);
    expect(mid.lat).toBeGreaterThan(10);
    expect(mid.lat).toBeLessThan(15);
    expect(mid.lon).toBeGreaterThan(44);
    expect(mid.lon).toBeLessThan(48);
    expect(mid.headingDeg).toBeGreaterThan(25);
    expect(mid.headingDeg).toBeLessThan(55);
  });

  it('splits trans-Pacific route across the International Date Line', () => {
    const segments = buildGreatCircleSegments(35.5494, 139.7798, 33.9416, -118.4085, 48);
    expect(segments.length).toBeGreaterThanOrEqual(2);
    for (const seg of segments) {
      for (let i = 1; i < seg.length; i++) {
        expect(Math.abs(seg[i][0] - seg[i - 1][0])).toBeLessThan(180);
      }
    }
  });

  it('handles explicit antimeridian jump in splitAtAntimeridian', () => {
    const split = splitAtAntimeridian([
      [175, 20],
      [179, 21],
      [-179, 22],
      [-174, 23],
    ]);
    expect(split.length).toBe(2);
  });

  it('classifies regions accurately', () => {
    expect(classifyRegion(-1.3192, 36.9278)).toBe('Africa');
    expect(classifyRegion(51.47, -0.4543)).toBe('Europe');
    expect(classifyRegion(40.6413, -73.7781)).toBe('North America');
  });
});

describe('Unit conversions', () => {
  it('converts meters to feet and meters accurately', () => {
    expect(formatAltitude(10000, 'm')).toBe('10,000 m');
    expect(formatAltitude(10000, 'ft')).toBe('32,808 ft');
    expect(formatAltitude(null, 'ft')).toBe('Unavailable');
  });

  it('converts knots to km/h and km to nautical miles accurately', () => {
    expect(formatSpeed(500, 'kts')).toBe('500 kts');
    expect(formatSpeed(500, 'kmh')).toBe('926 km/h');
    expect(formatDistance(1000, 'nm')).toBe('540 nm');
    expect(formatDistance(1000, 'km')).toBe('1,000 km');
  });
});
