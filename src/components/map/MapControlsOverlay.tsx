import { useState } from 'react';
import {
  Compass,
  Globe,
  Layers,
  LocateFixed,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { MAP_STYLES } from '../../config/mapConfig';
import type { MapLayerVisibility, UserPreferences } from '../../types/aviation';

interface MapControlsOverlayProps {
  mapStyle: UserPreferences['mapStyle'];
  layers: MapLayerVisibility;
  showLabels: boolean;
  clusterDenseTraffic: boolean;
  isFullscreen: boolean;
  cursorCoords: { lat: number; lon: number } | null;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetBearing: () => void;
  onResetPitch: () => void;
  onGlobalView: () => void;
  onToggleFullscreen: () => void;
  onLocateUser: () => void;
  onChangeStyle: (style: UserPreferences['mapStyle']) => void;
  onToggleLayer: (layer: keyof MapLayerVisibility) => void;
  onToggleLabels: () => void;
  onToggleClustering: () => void;
}

export function MapControlsOverlay({
  mapStyle,
  layers,
  showLabels,
  clusterDenseTraffic,
  isFullscreen,
  cursorCoords,
  onZoomIn,
  onZoomOut,
  onResetBearing,
  onResetPitch,
  onGlobalView,
  onToggleFullscreen,
  onLocateUser,
  onChangeStyle,
  onToggleLayer,
  onToggleLabels,
  onToggleClustering,
}: MapControlsOverlayProps) {
  const [layersOpen, setLayersOpen] = useState(false);

  return (
    <>
      {/* Top-right compact map action stack */}
      <div className="absolute top-3 right-3 z-10 flex flex-col gap-1.5">
        <div className="bg-[#0B111E]/92 border border-slate-800 rounded-lg p-1 flex flex-col gap-0.5 shadow-lg">
          <button
            type="button"
            onClick={onZoomIn}
            title="Zoom in"
            aria-label="Zoom in"
            className="w-9 h-9 flex items-center justify-center rounded text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onZoomOut}
            title="Zoom out"
            aria-label="Zoom out"
            className="w-9 h-9 flex items-center justify-center rounded text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors"
          >
            <Minus className="w-4 h-4" />
          </button>
          <div className="h-px bg-slate-800 my-0.5" />
          <button
            type="button"
            onClick={onResetBearing}
            title="Reset bearing to North"
            aria-label="Reset bearing"
            className="w-9 h-9 flex items-center justify-center rounded text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors"
          >
            <Compass className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onResetPitch}
            title="Reset pitch to flat"
            aria-label="Reset pitch"
            className="w-9 h-9 flex items-center justify-center rounded text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onGlobalView}
            title="Return to global view"
            aria-label="Global view"
            className="w-9 h-9 flex items-center justify-center rounded text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors"
          >
            <Globe className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onLocateUser}
            title="Center map near my location (requests browser permission)"
            aria-label="Locate my area"
            className="w-9 h-9 flex items-center justify-center rounded text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors"
          >
            <LocateFixed className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen map'}
            aria-label="Toggle fullscreen"
            className="w-9 h-9 flex items-center justify-center rounded text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>

        {/* Layer & Map Style Popover Trigger */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setLayersOpen((v) => !v)}
            aria-expanded={layersOpen}
            aria-label="Map layers and styles"
            className={`w-11 h-10 flex items-center justify-center rounded-lg border shadow-lg transition-colors ${
              layersOpen
                ? 'bg-sky-500/20 border-sky-500/60 text-sky-300'
                : 'bg-[#0B111E]/92 border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Layers className="w-4 h-4" />
          </button>

          {layersOpen && (
            <div className="absolute right-12 top-0 w-64 bg-[#0B111E]/96 border border-slate-800 rounded-lg p-3.5 shadow-2xl space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-xs font-semibold text-slate-100">Map Layers & Chart</span>
                <button
                  type="button"
                  onClick={() => setLayersOpen(false)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Close
                </button>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-slate-400">Visible Layers</p>
                {(
                  [
                    ['aircraft', 'Aircraft Positions'],
                    ['airports', 'Airports'],
                    ['trails', 'Observed Flight Trails'],
                    ['routes', 'Great-Circle Routes'],
                    ['graticule', 'Geographic Grid Lines'],
                  ] as Array<[keyof MapLayerVisibility, string]>
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between py-1 text-xs text-slate-200 cursor-pointer"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={layers[key]}
                      onChange={() => onToggleLayer(key)}
                      className="accent-sky-400 w-3.5 h-3.5"
                    />
                  </label>
                ))}
                <label className="flex items-center justify-between py-1 text-xs text-slate-200 cursor-pointer">
                  <span>Callsign & Airport Labels</span>
                  <input
                    type="checkbox"
                    checked={showLabels}
                    onChange={onToggleLabels}
                    className="accent-sky-400 w-3.5 h-3.5"
                  />
                </label>
                <label className="flex items-center justify-between py-1 text-xs text-slate-200 cursor-pointer">
                  <span>Cluster Dense Traffic</span>
                  <input
                    type="checkbox"
                    checked={clusterDenseTraffic}
                    onChange={onToggleClustering}
                    className="accent-sky-400 w-3.5 h-3.5"
                  />
                </label>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-800">
                <p className="text-[11px] font-medium text-slate-400">Basemap Style</p>
                <div className="grid grid-cols-1 gap-1">
                  {MAP_STYLES.map((style) => (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => onChangeStyle(style.id)}
                      className={`text-left px-2.5 py-1.5 rounded text-xs transition-colors ${
                        mapStyle === style.id
                          ? 'bg-sky-500/20 text-sky-200 border border-sky-500/50'
                          : 'text-slate-300 hover:bg-slate-800/70 border border-transparent'
                      }`}
                    >
                      {style.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom-left coordinate & legend strip */}
      <div className="hidden sm:flex absolute bottom-3 left-3 z-10 items-center gap-3 bg-[#0B111E]/90 border border-slate-800 rounded-md px-3 py-1.5 text-[11px] text-slate-300">
        {cursorCoords ? (
          <span className="font-mono tabular-nums text-sky-300">
            {cursorCoords.lat.toFixed(3)}°, {cursorCoords.lon.toFixed(3)}°
          </span>
        ) : (
          <span className="font-mono text-slate-400">Move pointer over map</span>
        )}
        <span className="text-slate-600" aria-hidden="true">
          ·
        </span>
        <span className="text-slate-400">
          Solid cyan: Observed trail · Dashed amber: Great-circle route
        </span>
      </div>
    </>
  );
}
