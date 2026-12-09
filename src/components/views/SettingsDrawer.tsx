import { useState } from 'react';
import { AlertCircle, CheckCircle2, Database, ShieldAlert, X } from 'lucide-react';
import type {
  AviationDataSource,
  ProviderMetaStatus,
  UserPreferences,
} from '../../types/aviation';

interface SettingsDrawerProps {
  preferences: UserPreferences;
  meta: ProviderMetaStatus | null;
  activeProvider: AviationDataSource;
  onClose: () => void;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onSwitchProvider: (provider: AviationDataSource) => Promise<{ ok: boolean; error?: string }>;
}

export function SettingsDrawer({
  preferences,
  meta,
  activeProvider,
  onClose,
  onUpdatePreferences,
  onSwitchProvider,
}: SettingsDrawerProps) {
  const [switching, setSwitching] = useState(false);
  const [switchMsg, setSwitchMsg] = useState<string | null>(null);

  const handleSelectProvider = async (id: AviationDataSource) => {
    setSwitching(true);
    setSwitchMsg(null);
    const res = await onSwitchProvider(id);
    setSwitching(false);
    if (!res.ok) {
      setSwitchMsg(res.error || 'Could not activate provider.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Platform settings and data source configuration"
      className="fixed inset-0 z-40 bg-black/70 flex justify-end"
    >
      <div className="w-full max-w-md h-full bg-[#0B111E] border-l border-slate-800 flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-white">
              Platform Settings & Data Sources
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Units, tracking visualization, and aviation provider selection
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-8 h-8 rounded-md border border-slate-800 text-slate-400 hover:text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6 text-xs">
          {/* Aviation Data Provider Switcher */}
          <section className="space-y-2.5">
            <h3 className="font-semibold text-slate-200 flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-sky-400" />
              <span>Aviation Data Provider</span>
            </h3>

            {switchMsg && (
              <div className="p-2.5 rounded border border-rose-800/60 bg-rose-950/30 text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{switchMsg}</span>
              </div>
            )}

            <div className="space-y-2">
              {(meta?.availableProviders ?? []).map((p) => {
                const active = activeProvider === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={switching || !p.configured}
                    onClick={() => handleSelectProvider(p.id)}
                    className={`w-full text-left p-3 rounded-lg border transition-colors ${
                      active
                        ? 'bg-sky-500/15 border-sky-500/60 text-white'
                        : p.configured
                          ? 'bg-[#070B12] border-slate-800 hover:border-slate-700 text-slate-200'
                          : 'bg-[#070B12]/60 border-slate-800/50 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{p.label}</span>
                      <span className="font-mono text-[11px]">
                        {active ? (
                          <span className="text-sky-300 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Active
                          </span>
                        ) : p.configured ? (
                          'Ready'
                        ) : (
                          'Key Required'
                        )}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">{p.notes}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Measurement Units */}
          <section className="space-y-3 pt-4 border-t border-slate-800">
            <h3 className="font-semibold text-slate-200">Measurement Units</h3>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">Altitude</span>
                <div className="flex bg-[#070B12] border border-slate-800 rounded p-0.5">
                  {(['ft', 'm'] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => onUpdatePreferences({ altitudeUnit: u })}
                      className={`px-3 py-1 rounded text-[11px] font-mono ${
                        preferences.altitudeUnit === u
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {u === 'ft' ? 'Feet (ft)' : 'Meters (m)'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-300">Ground Speed</span>
                <div className="flex bg-[#070B12] border border-slate-800 rounded p-0.5">
                  {(['kts', 'kmh'] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => onUpdatePreferences({ speedUnit: u })}
                      className={`px-3 py-1 rounded text-[11px] font-mono ${
                        preferences.speedUnit === u
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {u === 'kts' ? 'Knots (kts)' : 'km/h'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-300">Distance</span>
                <div className="flex bg-[#070B12] border border-slate-800 rounded p-0.5">
                  {(['nm', 'km'] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => onUpdatePreferences({ distanceUnit: u })}
                      className={`px-3 py-1 rounded text-[11px] font-mono ${
                        preferences.distanceUnit === u
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {u === 'nm' ? 'Nautical Miles' : 'Kilometers'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Map & Motion Preferences */}
          <section className="space-y-2.5 pt-4 border-t border-slate-800">
            <h3 className="font-semibold text-slate-200">Map & Telemetry Behavior</h3>
            <label className="flex items-center justify-between py-1 cursor-pointer">
              <div>
                <div className="text-slate-200">Visual Dead-Reckoning Motion</div>
                <div className="text-[11px] text-slate-400">
                  Smoothly interpolates aircraft markers between server observations
                </div>
              </div>
              <input
                type="checkbox"
                checked={preferences.interpolateMotion}
                onChange={() =>
                  onUpdatePreferences({ interpolateMotion: !preferences.interpolateMotion })
                }
                className="accent-sky-400 w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between py-1 cursor-pointer">
              <div>
                <div className="text-slate-200">Cluster High-Density Airspace</div>
                <div className="text-[11px] text-slate-400">
                  Groups overlapping markers at low zoom levels
                </div>
              </div>
              <input
                type="checkbox"
                checked={preferences.clusterDenseTraffic}
                onChange={() =>
                  onUpdatePreferences({ clusterDenseTraffic: !preferences.clusterDenseTraffic })
                }
                className="accent-sky-400 w-4 h-4"
              />
            </label>
          </section>

          {/* Legal, Safety & Attribution Disclosure */}
          <section className="space-y-2 pt-4 border-t border-slate-800 text-[11px] text-slate-400 leading-relaxed">
            <h3 className="font-semibold text-slate-200 flex items-center gap-1.5 text-xs">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
              <span>Operational Disclaimer & Data Attribution</span>
            </h3>
            <p>
              SKYTRACE is an aviation intelligence and informational platform. It is NOT an
              official aviation authority, air traffic control system, or certified navigation
              instrument and must never be used for safety-critical flight operations.
            </p>
            <p>
              Demonstration mode traffic is simulated along great-circle arcs and is explicitly
              labelled as simulated. Live ADS-B state vectors, when enabled, are attributed to The
              OpenSky Network, Aviationstack, or FlightAware AeroAPI subject to each provider&apos;s
              terms. Map tiles are provided by OpenStreetMap contributors and CARTO.
            </p>
            <p>
              Storage mode:{' '}
              <span className="font-mono text-slate-300">
                {meta?.storageMode === 'postgres'
                  ? 'PostgreSQL + PostGIS'
                  : 'Local server dev store (configure DATABASE_URL for PostgreSQL)'}
              </span>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
