import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AttributionControl,
  Map as MapLibreMap,
  type GeoJSONSource,
  type MapMouseEvent,
} from 'maplibre-gl';
import { DEFAULT_MAP_VIEW, getMapStyleOption, TACTICAL_OFFLINE_STYLE } from '../../config/mapConfig';
import type {
  AircraftState,
  AirportRecord,
  GeoBounds,
  MapLayerVisibility,
  UserPreferences,
} from '../../types/aviation';
import { buildGreatCircleSegments, projectDeadReckoning, splitAtAntimeridian } from '../../utils/geoClient';
import { formatFlightLevelOrAlt, formatSpeed } from '../../utils/units';
import { MapControlsOverlay } from './MapControlsOverlay';

interface GlobalFlightMapProps {
  aircraft: AircraftState[];
  airports: AirportRecord[];
  selectedAircraft: AircraftState | null;
  followSelected: boolean;
  preferences: UserPreferences;
  layers: MapLayerVisibility;
  flyToTarget: { lon: number; lat: number; zoom: number; ts: number } | null;
  onSelectAircraft: (ac: AircraftState | null) => void;
  onSelectAirport: (airport: AirportRecord) => void;
  onBoundsChange: (bounds: GeoBounds) => void;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onToggleLayer: (layer: keyof MapLayerVisibility) => void;
}

function registerAircraftIcon(map: MapLibreMap, name: string, variant: 'heavy' | 'narrow' | 'regional') {
  if (map.hasImage(name)) return;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  if (variant === 'heavy') {
    // Widebody swept-wing jet pointing North (0 deg)
    ctx.moveTo(32, 4);
    ctx.lineTo(36, 18);
    ctx.lineTo(59, 34);
    ctx.lineTo(59, 40);
    ctx.lineTo(36, 32);
    ctx.lineTo(35, 50);
    ctx.lineTo(44, 57);
    ctx.lineTo(44, 61);
    ctx.lineTo(32, 57);
    ctx.lineTo(20, 61);
    ctx.lineTo(20, 57);
    ctx.lineTo(29, 50);
    ctx.lineTo(28, 32);
    ctx.lineTo(5, 40);
    ctx.lineTo(5, 34);
    ctx.lineTo(28, 18);
  } else if (variant === 'regional') {
    // Sleek regional jet
    ctx.moveTo(32, 7);
    ctx.lineTo(35, 22);
    ctx.lineTo(53, 35);
    ctx.lineTo(53, 39);
    ctx.lineTo(35, 32);
    ctx.lineTo(34, 49);
    ctx.lineTo(42, 56);
    ctx.lineTo(42, 59);
    ctx.lineTo(32, 55);
    ctx.lineTo(22, 59);
    ctx.lineTo(22, 56);
    ctx.lineTo(30, 49);
    ctx.lineTo(29, 32);
    ctx.lineTo(11, 39);
    ctx.lineTo(11, 35);
    ctx.lineTo(29, 22);
  } else {
    // Standard narrowbody commercial jet
    ctx.moveTo(32, 5);
    ctx.lineTo(35.5, 20);
    ctx.lineTo(56, 35);
    ctx.lineTo(56, 40);
    ctx.lineTo(35.5, 32);
    ctx.lineTo(34.5, 50);
    ctx.lineTo(43, 57);
    ctx.lineTo(43, 60);
    ctx.lineTo(32, 56);
    ctx.lineTo(21, 60);
    ctx.lineTo(21, 57);
    ctx.lineTo(29.5, 50);
    ctx.lineTo(28.5, 32);
    ctx.lineTo(8, 40);
    ctx.lineTo(8, 35);
    ctx.lineTo(28.5, 20);
  }
  ctx.closePath();
  ctx.fill();

  const imgData = ctx.getImageData(0, 0, size, size);
  map.addImage(name, imgData, { sdf: true });
}

function registerAirportIcon(map: MapLibreMap) {
  if (map.hasImage('airport-pin')) return;
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(16, 16, 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#0ea5e9';
  ctx.beginPath();
  ctx.arc(16, 16, 3.5, 0, Math.PI * 2);
  ctx.fill();
  map.addImage('airport-pin', ctx.getImageData(0, 0, size, size));
}

export function GlobalFlightMap({
  aircraft,
  airports,
  selectedAircraft,
  followSelected,
  preferences,
  layers,
  flyToTarget,
  onSelectAircraft,
  onSelectAirport,
  onBoundsChange,
  onUpdatePreferences,
  onToggleLayer,
}: GlobalFlightMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [hoveredInfo, setHoveredInfo] = useState<{
    x: number;
    y: number;
    title: string;
    subtitle: string;
  } | null>(null);

  const aircraftMapRef = useRef<Map<string, AircraftState>>(new Map());
  const airportMapRef = useRef<Map<string, AirportRecord>>(new Map());
  const lastSyncRef = useRef<number>(Date.now());
  const selectedIcaoRef = useRef<string | null>(null);
  const onSelectAircraftRef = useRef(onSelectAircraft);
  const onSelectAirportRef = useRef(onSelectAirport);
  const onBoundsChangeRef = useRef(onBoundsChange);
  const preferencesRef = useRef(preferences);

  onSelectAircraftRef.current = onSelectAircraft;
  onSelectAirportRef.current = onSelectAirport;
  onBoundsChangeRef.current = onBoundsChange;
  preferencesRef.current = preferences;
  selectedIcaoRef.current = selectedAircraft?.icao24 ?? null;

  useEffect(() => {
    const map = new Map<string, AircraftState>();
    for (const ac of aircraft) {
      map.set(ac.icao24, ac);
    }
    aircraftMapRef.current = map;
    lastSyncRef.current = Date.now();
  }, [aircraft]);

  useEffect(() => {
    const map = new Map<string, AirportRecord>();
    for (const ap of airports) {
      map.set(ap.iata, ap);
    }
    airportMapRef.current = map;
  }, [airports]);

  const installDataLayers = useCallback((map: MapLibreMap) => {
    registerAircraftIcon(map, 'aircraft-heavy', 'heavy');
    registerAircraftIcon(map, 'aircraft-narrow', 'narrow');
    registerAircraftIcon(map, 'aircraft-regional', 'regional');
    registerAirportIcon(map);

    if (!map.getSource('graticule-overlay')) {
      map.addSource('graticule-overlay', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: [
            ...Array.from({ length: 13 }, (_, idx) => ({
              type: 'Feature' as const,
              properties: {},
              geometry: {
                type: 'LineString' as const,
                coordinates: [
                  [-180 + idx * 30, -82],
                  [-180 + idx * 30, 82],
                ],
              },
            })),
            ...Array.from({ length: 9 }, (_, idx) => ({
              type: 'Feature' as const,
              properties: {},
              geometry: {
                type: 'LineString' as const,
                coordinates: [
                  [-180, -60 + idx * 15],
                  [180, -60 + idx * 15],
                ],
              },
            })),
          ],
        },
      });
    }
    if (!map.getLayer('graticule-overlay-line')) {
      map.addLayer({
        id: 'graticule-overlay-line',
        type: 'line',
        source: 'graticule-overlay',
        paint: {
          'line-color': '#1e293b',
          'line-opacity': 0.35,
          'line-width': 0.8,
        },
      });
    }

    if (!map.getSource('route-source')) {
      map.addSource('route-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
    }
    if (!map.getLayer('route-line')) {
      map.addLayer({
        id: 'route-line',
        type: 'line',
        source: 'route-source',
        paint: {
          'line-color': '#f59e0b',
          'line-width': 2,
          'line-dasharray': [3, 3],
          'line-opacity': 0.85,
        },
      });
    }

    if (!map.getSource('trail-source')) {
      map.addSource('trail-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
    }
    if (!map.getLayer('trail-line')) {
      map.addLayer({
        id: 'trail-line',
        type: 'line',
        source: 'trail-source',
        paint: {
          'line-color': '#22d3ee',
          'line-width': 2.6,
          'line-opacity': 0.92,
        },
      });
    }

    if (!map.getSource('airports-source')) {
      map.addSource('airports-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
    }
    if (!map.getLayer('airports-layer')) {
      map.addLayer({
        id: 'airports-layer',
        type: 'symbol',
        source: 'airports-source',
        layout: {
          'icon-image': 'airport-pin',
          'icon-size': ['interpolate', ['linear'], ['zoom'], 2, 0.45, 7, 0.8],
          'icon-allow-overlap': true,
          'text-field': ['get', 'iata'],
          'text-font': ['Open Sans Semibold', 'Arial Unicode MS Regular'],
          'text-size': 11,
          'text-offset': [0, 1.25],
          'text-optional': true,
        },
        paint: {
          'text-color': '#93c5fd',
          'text-halo-color': '#060a12',
          'text-halo-width': 1.5,
        },
      });
    }

    const useCluster = preferencesRef.current.clusterDenseTraffic;
    if (!map.getSource('aircraft-source')) {
      map.addSource('aircraft-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        cluster: useCluster,
        clusterRadius: 36,
        clusterMaxZoom: 6,
      });
    }

    if (useCluster && !map.getLayer('aircraft-clusters')) {
      map.addLayer({
        id: 'aircraft-clusters',
        type: 'circle',
        source: 'aircraft-source',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': '#0284c7',
          'circle-opacity': 0.78,
          'circle-radius': ['step', ['get', 'point_count'], 14, 25, 19, 100, 24],
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#38bdf8',
        },
      });
      map.addLayer({
        id: 'aircraft-cluster-count',
        type: 'symbol',
        source: 'aircraft-source',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': '{point_count_abbreviated}',
          'text-size': 11,
        },
        paint: {
          'text-color': '#ffffff',
        },
      });
    }

    if (!map.getLayer('aircraft-layer')) {
      map.addLayer({
        id: 'aircraft-layer',
        type: 'symbol',
        source: 'aircraft-source',
        filter: ['!', ['has', 'point_count']],
        layout: {
          'icon-image': ['get', 'iconName'],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 1.5, 0.34, 6, 0.54, 11, 0.74],
          'icon-rotate': ['get', 'heading'],
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
          'text-field': ['step', ['zoom'], '', 5.5, ['get', 'label']],
          'text-size': 10.5,
          'text-offset': [0, 1.4],
          'text-optional': true,
        },
        paint: {
          'icon-color': [
            'case',
            ['==', ['get', 'selected'], 1],
            '#22d3ee',
            ['==', ['get', 'isStale'], 1],
            '#f59e0b',
            ['==', ['get', 'onGround'], 1],
            '#94a3b8',
            ['>', ['get', 'altM'], 9000],
            '#38bdf8',
            '#34d399',
          ],
          'text-color': '#e2e8f0',
          'text-halo-color': '#060a12',
          'text-halo-width': 1.5,
        },
      });
    }
  }, []);

  // Initialize MapLibre GL map once
  useEffect(() => {
    if (!containerRef.current) return;
    const styleOpt = getMapStyleOption(preferences.mapStyle);
    let fallbackApplied = false;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: styleOpt.styleUrl,
      center: [DEFAULT_MAP_VIEW.longitude, DEFAULT_MAP_VIEW.latitude],
      zoom: DEFAULT_MAP_VIEW.zoom,
      maxZoom: 16,
      minZoom: 1.2,
      attributionControl: false,
    });

    map.addControl(
      new AttributionControl({
        compact: true,
        customAttribution: styleOpt.attribution,
      }),
      'bottom-right'
    );

    map.on('error', () => {
      if (!fallbackApplied) {
        fallbackApplied = true;
        map.setStyle(TACTICAL_OFFLINE_STYLE);
      }
    });

    map.on('style.load', () => {
      installDataLayers(map);
      setMapReady(true);
    });

    map.on('moveend', () => {
      const b = map.getBounds();
      onBoundsChangeRef.current({
        lamin: Math.max(-85, b.getSouth()),
        lomin: Math.max(-180, b.getWest()),
        lamax: Math.min(85, b.getNorth()),
        lomax: Math.min(180, b.getEast()),
      });
    });

    map.on('mousemove', (e: MapMouseEvent) => {
      setCursorCoords({ lat: e.lngLat.lat, lon: e.lngLat.lng });

      if (!map.getLayer('aircraft-layer')) return;
      const acFeats = map.queryRenderedFeatures(e.point, { layers: ['aircraft-layer'] });
      if (acFeats.length > 0) {
        map.getCanvas().style.cursor = 'pointer';
        const props = acFeats[0].properties as {
          icao24: string;
          label: string;
          altM: number;
          speedKts: number;
          airline: string;
        };
        const prefs = preferencesRef.current;
        setHoveredInfo({
          x: e.point.x,
          y: e.point.y,
          title: props.label || props.icao24.toUpperCase(),
          subtitle: `${props.airline || 'Unknown'} · ${formatFlightLevelOrAlt(
            props.altM,
            prefs.altitudeUnit
          )} · ${formatSpeed(props.speedKts, prefs.speedUnit)}`,
        });
        return;
      }

      if (map.getLayer('airports-layer')) {
        const apFeats = map.queryRenderedFeatures(e.point, { layers: ['airports-layer'] });
        if (apFeats.length > 0) {
          map.getCanvas().style.cursor = 'pointer';
          const props = apFeats[0].properties as { iata: string; name: string; city: string };
          setHoveredInfo({
            x: e.point.x,
            y: e.point.y,
            title: `${props.iata} — ${props.city}`,
            subtitle: props.name,
          });
          return;
        }
      }

      map.getCanvas().style.cursor = '';
      setHoveredInfo(null);
    });

    map.on('click', (e: MapMouseEvent) => {
      if (map.getLayer('aircraft-layer')) {
        const acFeats = map.queryRenderedFeatures(e.point, { layers: ['aircraft-layer'] });
        if (acFeats.length > 0) {
          const icao24 = String(acFeats[0].properties?.icao24 ?? '');
          const found = aircraftMapRef.current.get(icao24);
          if (found) {
            onSelectAircraftRef.current(found);
            return;
          }
        }
      }
      if (map.getLayer('airports-layer')) {
        const apFeats = map.queryRenderedFeatures(e.point, { layers: ['airports-layer'] });
        if (apFeats.length > 0) {
          const iata = String(apFeats[0].properties?.iata ?? '');
          const found = airportMapRef.current.get(iata);
          if (found) {
            onSelectAirportRef.current(found);
            return;
          }
        }
      }
    });

    mapRef.current = map;

    return () => {
      setMapReady(false);
      map.remove();
      mapRef.current = null;
    };
    // Re-create map if clustering toggle changes because GeoJSON source cluster option is immutable after creation
  }, [installDataLayers, preferences.clusterDenseTraffic]);

  // Apply style changes cleanly without destroying map state
  const prevStyleRef = useRef(preferences.mapStyle);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || prevStyleRef.current === preferences.mapStyle) return;
    prevStyleRef.current = preferences.mapStyle;
    setMapReady(false);
    map.setStyle(getMapStyleOption(preferences.mapStyle).styleUrl);
  }, [preferences.mapStyle]);

  // Update GeoJSON sources efficiently on WebGL thread + optional bounded dead-reckoning animation
  const pushAircraftGeoJson = useCallback(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const src = map.getSource('aircraft-source') as GeoJSONSource | undefined;
    if (!src) return;

    const now = Date.now();
    const elapsedSec = Math.min(12, Math.max(0, (now - lastSyncRef.current) / 1000));
    const useInterp = preferencesRef.current.interpolateMotion;

    const features = aircraft.map((ac) => {
      const pos =
        useInterp && !ac.onGround && !ac.isStale
          ? projectDeadReckoning(
              ac.latitude,
              ac.longitude,
              ac.headingDeg,
              ac.groundSpeedKts,
              elapsedSec
            )
          : { lat: ac.latitude, lon: ac.longitude };

      const iconName =
        ac.category === 'heavy' || ac.category === 'cargo'
          ? 'aircraft-heavy'
          : ac.category === 'regional' || ac.category === 'light'
            ? 'aircraft-regional'
            : 'aircraft-narrow';

      return {
        type: 'Feature' as const,
        geometry: {
          type: 'Point' as const,
          coordinates: [pos.lon, pos.lat],
        },
        properties: {
          icao24: ac.icao24,
          label: preferencesRef.current.showLabels
            ? ac.flightNumber || ac.callsign || ac.icao24.toUpperCase()
            : '',
          heading: ac.headingDeg ?? 0,
          iconName,
          selected: ac.icao24 === selectedIcaoRef.current ? 1 : 0,
          isStale: ac.isStale ? 1 : 0,
          onGround: ac.onGround ? 1 : 0,
          altM: ac.barometricAltitudeM ?? 0,
          speedKts: ac.groundSpeedKts ?? 0,
          airline: ac.airlineName || ac.originCountry || '',
        },
      };
    });

    src.setData({ type: 'FeatureCollection', features });
  }, [aircraft, mapReady]);

  useEffect(() => {
    pushAircraftGeoJson();
    if (!preferences.interpolateMotion || !mapReady) return;
    const timer = setInterval(pushAircraftGeoJson, 350);
    return () => clearInterval(timer);
  }, [pushAircraftGeoJson, preferences.interpolateMotion, mapReady]);

  // Update airport GeoJSON source
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const src = map.getSource('airports-source') as GeoJSONSource | undefined;
    if (!src) return;
    src.setData({
      type: 'FeatureCollection',
      features: airports.map((ap) => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [ap.longitude, ap.latitude],
        },
        properties: {
          iata: ap.iata,
          icao: ap.icao,
          name: ap.name,
          city: ap.city,
        },
      })),
    });
  }, [airports, mapReady]);

  // Update selected aircraft observed trail & great-circle planned route
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const trailSrc = map.getSource('trail-source') as GeoJSONSource | undefined;
    const routeSrc = map.getSource('route-source') as GeoJSONSource | undefined;

    if (!selectedAircraft) {
      trailSrc?.setData({ type: 'FeatureCollection', features: [] });
      routeSrc?.setData({ type: 'FeatureCollection', features: [] });
      return;
    }

    const trailCoords: Array<[number, number]> = selectedAircraft.observedTrail.map((p) => [
      p.lon,
      p.lat,
    ]);
    trailCoords.push([selectedAircraft.longitude, selectedAircraft.latitude]);
    const trailSegs = splitAtAntimeridian(trailCoords);

    trailSrc?.setData({
      type: 'FeatureCollection',
      features: trailSegs.map((coords) => ({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: coords },
      })),
    });

    if (selectedAircraft.originIata && selectedAircraft.destinationIata) {
      const originAp = airportMapRef.current.get(selectedAircraft.originIata);
      const destAp = airportMapRef.current.get(selectedAircraft.destinationIata);
      if (originAp && destAp) {
        const routeSegs = buildGreatCircleSegments(
          originAp.latitude,
          originAp.longitude,
          destAp.latitude,
          destAp.longitude
        );
        routeSrc?.setData({
          type: 'FeatureCollection',
          features: routeSegs.map((coords) => ({
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: coords },
          })),
        });
      } else {
        routeSrc?.setData({ type: 'FeatureCollection', features: [] });
      }
    } else {
      routeSrc?.setData({ type: 'FeatureCollection', features: [] });
    }

    if (followSelected) {
      map.easeTo({
        center: [selectedAircraft.longitude, selectedAircraft.latitude],
        duration: 800,
      });
    }
  }, [selectedAircraft, followSelected, mapReady]);

  // Toggle layer visibility independently
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const toggle = (layerId: string, visible: boolean) => {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none');
      }
    };
    toggle('aircraft-layer', layers.aircraft);
    toggle('aircraft-clusters', layers.aircraft);
    toggle('aircraft-cluster-count', layers.aircraft);
    toggle('airports-layer', layers.airports);
    toggle('trail-line', layers.trails);
    toggle('route-line', layers.routes);
    toggle('graticule-overlay-line', layers.graticule);
  }, [layers, mapReady]);

  // Handle external camera flyTo triggers (e.g. jump to Nairobi, or jump from Flights/Airports directory)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToTarget) return;
    map.flyTo({
      center: [flyToTarget.lon, flyToTarget.lat],
      zoom: flyToTarget.zoom,
      duration: 1100,
    });
  }, [flyToTarget]);

  const handleToggleFullscreen = () => {
    const el = containerRef.current?.parentElement;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const handleLocateUser = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        mapRef.current?.flyTo({
          center: [pos.coords.longitude, pos.coords.latitude],
          zoom: 7.5,
          duration: 1000,
        });
      },
      () => {
        // User declined or geolocation unavailable — do nothing
      },
      { timeout: 6000 }
    );
  };

  return (
    <div className="relative flex-1 w-full h-full min-h-[420px] bg-[#060a12] overflow-hidden">
      <div ref={containerRef} className="w-full h-full" />

      {hoveredInfo && (
        <div
          className="pointer-events-none absolute z-20 px-2.5 py-1.5 bg-[#0A0F1A]/95 border border-slate-700 rounded shadow-xl text-xs"
          style={{
            left: Math.min(hoveredInfo.x + 14, window.innerWidth - 220),
            top: Math.max(12, hoveredInfo.y - 44),
          }}
        >
          <div className="font-mono font-semibold text-sky-300">{hoveredInfo.title}</div>
          <div className="text-[11px] text-slate-300">{hoveredInfo.subtitle}</div>
        </div>
      )}

      <MapControlsOverlay
        mapStyle={preferences.mapStyle}
        layers={layers}
        showLabels={preferences.showLabels}
        clusterDenseTraffic={preferences.clusterDenseTraffic}
        isFullscreen={isFullscreen}
        cursorCoords={cursorCoords}
        onZoomIn={() => mapRef.current?.zoomIn({ duration: 250 })}
        onZoomOut={() => mapRef.current?.zoomOut({ duration: 250 })}
        onResetBearing={() => mapRef.current?.resetNorth({ duration: 350 })}
        onResetPitch={() => mapRef.current?.setPitch(0, { duration: 350 })}
        onGlobalView={() =>
          mapRef.current?.flyTo({
            center: [DEFAULT_MAP_VIEW.longitude, DEFAULT_MAP_VIEW.latitude],
            zoom: DEFAULT_MAP_VIEW.zoom,
            bearing: 0,
            pitch: 0,
            duration: 900,
          })
        }
        onToggleFullscreen={handleToggleFullscreen}
        onLocateUser={handleLocateUser}
        onChangeStyle={(style) => onUpdatePreferences({ mapStyle: style })}
        onToggleLayer={onToggleLayer}
        onToggleLabels={() => onUpdatePreferences({ showLabels: !preferences.showLabels })}
        onToggleClustering={() =>
          onUpdatePreferences({ clusterDenseTraffic: !preferences.clusterDenseTraffic })
        }
      />
    </div>
  );
}
