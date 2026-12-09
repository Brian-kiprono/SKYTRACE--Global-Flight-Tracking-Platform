import type { StyleSpecification } from 'maplibre-gl';
import type { UserPreferences } from '../types/aviation';

export interface MapStyleOption {
  id: UserPreferences['mapStyle'];
  label: string;
  description: string;
  styleUrl: string | StyleSpecification;
  attribution: string;
}

const CUSTOM_ENV_STYLE = import.meta.env.VITE_MAP_STYLE_URL as string | undefined;

export const TACTICAL_OFFLINE_STYLE: StyleSpecification = {
  version: 8,
  name: 'SKYTRACE Tactical Radar Grid',
  sources: {
    graticule: {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [
          ...Array.from({ length: 13 }, (_, idx) => {
            const lon = -180 + idx * 30;
            return {
              type: 'Feature' as const,
              properties: {},
              geometry: {
                type: 'LineString' as const,
                coordinates: [
                  [lon, -80],
                  [lon, 80],
                ],
              },
            };
          }),
          ...Array.from({ length: 9 }, (_, idx) => {
            const lat = -60 + idx * 15;
            return {
              type: 'Feature' as const,
              properties: {},
              geometry: {
                type: 'LineString' as const,
                coordinates: [
                  [-180, lat],
                  [180, lat],
                ],
              },
            };
          }),
        ],
      },
    },
  },
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': '#060a12' },
    },
    {
      id: 'graticule-lines',
      type: 'line',
      source: 'graticule',
      paint: {
        'line-color': '#162235',
        'line-width': 1,
      },
    },
  ],
};

export const MAP_STYLES: MapStyleOption[] = [
  {
    id: 'dark-matter',
    label: 'Dark Aviation',
    description: 'Deep obsidian vector basemap optimized for live aircraft telemetry',
    styleUrl:
      CUSTOM_ENV_STYLE && CUSTOM_ENV_STYLE.trim().length > 0
        ? CUSTOM_ENV_STYLE.trim()
        : 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
    attribution: '© OpenStreetMap contributors · © CARTO',
  },
  {
    id: 'voyager',
    label: 'Navigation',
    description: 'High-contrast terrain & geographic borders chart',
    styleUrl: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
    attribution: '© OpenStreetMap contributors · © CARTO',
  },
  {
    id: 'positron',
    label: 'Daylight Chart',
    description: 'Clean light monochrome chart for daylight operations',
    styleUrl: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
    attribution: '© OpenStreetMap contributors · © CARTO',
  },
  {
    id: 'tactical-grid',
    label: 'Radar Graticule',
    description: 'Zero-network vector coordinate grid (offline resilient)',
    styleUrl: TACTICAL_OFFLINE_STYLE,
    attribution: 'SKYTRACE Coordinate Graticule',
  },
];

export const DEFAULT_MAP_VIEW = {
  longitude: 18,
  latitude: 20,
  zoom: 2.1,
  pitch: 0,
  bearing: 0,
};

export const REGIONAL_PRESETS: Array<{
  id: string;
  label: string;
  longitude: number;
  latitude: number;
  zoom: number;
}> = [
  { id: 'global', label: 'Global', longitude: 18, latitude: 20, zoom: 2.0 },
  { id: 'nairobi', label: 'Nairobi', longitude: 36.9278, latitude: -1.3192, zoom: 6.2 },
  { id: 'london', label: 'London', longitude: -0.4543, latitude: 51.47, zoom: 6.2 },
  { id: 'dubai', label: 'Dubai', longitude: 55.3657, latitude: 25.2532, zoom: 6.0 },
  { id: 'new-york', label: 'New York', longitude: -73.7781, latitude: 40.6413, zoom: 6.0 },
  { id: 'tokyo', label: 'Tokyo', longitude: 139.7798, latitude: 35.5494, zoom: 6.0 },
  { id: 'singapore', label: 'Singapore', longitude: 103.9915, latitude: 1.3644, zoom: 6.2 },
  { id: 'johannesburg', label: 'Johannesburg', longitude: 28.246, latitude: -26.1392, zoom: 6.0 },
  { id: 'sao-paulo', label: 'São Paulo', longitude: -46.4731, latitude: -23.4356, zoom: 5.8 },
];

export function getMapStyleOption(id: UserPreferences['mapStyle']): MapStyleOption {
  return MAP_STYLES.find((s) => s.id === id) ?? MAP_STYLES[0];
}
