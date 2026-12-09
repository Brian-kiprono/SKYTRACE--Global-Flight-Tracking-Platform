import { useCallback, useMemo, useState } from 'react';
import { StatusBanner } from './components/layout/StatusBanner';
import { type AppTab, TopNav } from './components/layout/TopNav';
import { GlobalFlightMap } from './components/map/GlobalFlightMap';
import { MapSearchFilterBar } from './components/map/MapSearchFilterBar';
import { AircraftFlightDrawer } from './components/panels/AircraftFlightDrawer';
import { AirportInspectorModal } from './components/panels/AirportInspectorModal';
import { AccountModal } from './components/views/AccountModal';
import { AircraftRegistryView } from './components/views/AircraftRegistryView';
import { AirlinesView } from './components/views/AirlinesView';
import { AirportsView } from './components/views/AirportsView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { FlightsView } from './components/views/FlightsView';
import { SettingsDrawer } from './components/views/SettingsDrawer';
import { useAuthAndPreferences } from './hooks/useAuth';
import { useAviationData } from './hooks/useAviationData';
import type {
  AircraftFilterParams,
  AircraftState,
  AirportRecord,
  AviationDataSource,
  FlightRecord,
  GeoBounds,
  MapLayerVisibility,
} from './types/aviation';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('map');
  const [provider, setProvider] = useState<AviationDataSource>('demo');
  const [filters, setFilters] = useState<AircraftFilterParams>({});
  const [bounds, setBounds] = useState<GeoBounds | undefined>(undefined);
  const [selectedIcao24, setSelectedIcao24] = useState<string | null>(null);
  const [followSelected, setFollowSelected] = useState(false);
  const [inspectAirportCode, setInspectAirportCode] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [flyToTarget, setFlyToTarget] = useState<{
    lon: number;
    lat: number;
    zoom: number;
    ts: number;
  } | null>(null);

  const auth = useAuthAndPreferences();

  const layers: MapLayerVisibility = useMemo(
    () => ({
      aircraft: true,
      airports: auth.preferences.showAirports,
      routes: auth.preferences.showRoutes,
      trails: auth.preferences.showTrails,
      graticule: true,
    }),
    [auth.preferences]
  );

  const aviation = useAviationData({
    provider,
    filters,
    bounds,
  });

  const selectedAircraft = useMemo(() => {
    if (!selectedIcao24) return null;
    return aviation.aircraft.find((a) => a.icao24 === selectedIcao24) ?? null;
  }, [aviation.aircraft, selectedIcao24]);

  const handleToggleLayer = useCallback(
    (layer: keyof MapLayerVisibility) => {
      if (layer === 'airports') {
        void auth.updatePreferences({ showAirports: !auth.preferences.showAirports });
      } else if (layer === 'routes') {
        void auth.updatePreferences({ showRoutes: !auth.preferences.showRoutes });
      } else if (layer === 'trails') {
        void auth.updatePreferences({ showTrails: !auth.preferences.showTrails });
      }
    },
    [auth]
  );

  const handleJumpRegion = useCallback((lon: number, lat: number, zoom: number) => {
    setFlyToTarget({ lon, lat, zoom, ts: Date.now() });
  }, []);

  const handleSelectAircraft = useCallback((ac: AircraftState | null) => {
    setSelectedIcao24(ac?.icao24 ?? null);
    if (!ac) setFollowSelected(false);
  }, []);

  const handleTrackFlightOnMap = useCallback((flight: FlightRecord) => {
    setActiveTab('map');
    if (flight.liveState) {
      setSelectedIcao24(flight.liveState.icao24);
      setFlyToTarget({
        lon: flight.liveState.longitude,
        lat: flight.liveState.latitude,
        zoom: 5.5,
        ts: Date.now(),
      });
    } else if (flight.origin) {
      setFlyToTarget({
        lon: flight.origin.longitude,
        lat: flight.origin.latitude,
        zoom: 5.5,
        ts: Date.now(),
      });
    }
  }, []);

  const handleLocateAirport = useCallback((airport: AirportRecord) => {
    setInspectAirportCode(null);
    setActiveTab('map');
    setFlyToTarget({
      lon: airport.longitude,
      lat: airport.latitude,
      zoom: 9.2,
      ts: Date.now(),
    });
  }, []);

  const handleLocateIcao24 = useCallback(
    (icao24: string) => {
      setActiveTab('map');
      setSelectedIcao24(icao24);
      const found = aviation.aircraft.find((a) => a.icao24 === icao24);
      if (found) {
        setFlyToTarget({
          lon: found.longitude,
          lat: found.latitude,
          zoom: 6.2,
          ts: Date.now(),
        });
      }
    },
    [aviation.aircraft]
  );

  const handleSwitchProvider = useCallback(
    async (next: AviationDataSource) => {
      const res = await aviation.switchProvider(next);
      if (res.ok) {
        setProvider(next);
        setSelectedIcao24(null);
      }
      return res;
    },
    [aviation]
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[#070B12] text-slate-100 overflow-hidden">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAccount={() => setAccountOpen(true)}
        userDisplayName={auth.user?.displayName ?? null}
      />

      <StatusBanner
        dataSource={aviation.dataSource}
        isSimulated={aviation.isSimulated}
        connectionState={aviation.connectionState}
        lastUpdatedAt={aviation.lastUpdatedAt}
        aircraftCount={aviation.aircraft.length}
        rateLimited={aviation.rateLimited}
        providerError={aviation.providerError}
        onOpenProviderSettings={() => setSettingsOpen(true)}
        onRefresh={() => void aviation.refreshNow()}
      />

      <main className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        {activeTab === 'map' && (
          <div className="relative flex-1 w-full h-full">
            <GlobalFlightMap
              aircraft={aviation.aircraft}
              airports={aviation.airports}
              selectedAircraft={selectedAircraft}
              followSelected={followSelected}
              preferences={auth.preferences}
              layers={layers}
              flyToTarget={flyToTarget}
              onSelectAircraft={handleSelectAircraft}
              onSelectAirport={(ap) => setInspectAirportCode(ap.iata)}
              onBoundsChange={setBounds}
              onUpdatePreferences={auth.updatePreferences}
              onToggleLayer={handleToggleLayer}
            />

            <MapSearchFilterBar
              aircraft={aviation.aircraft}
              filters={filters}
              preferences={auth.preferences}
              selectedIcao24={selectedIcao24}
              onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
              onResetFilters={() => setFilters({})}
              onSelectAircraft={(ac) => {
                setSelectedIcao24(ac.icao24);
                setFlyToTarget({
                  lon: ac.longitude,
                  lat: ac.latitude,
                  zoom: 5.8,
                  ts: Date.now(),
                });
              }}
              onJumpRegion={handleJumpRegion}
            />

            {selectedAircraft && (
              <AircraftFlightDrawer
                aircraft={selectedAircraft}
                preferences={auth.preferences}
                followSelected={followSelected}
                isAuthenticated={auth.isAuthenticated}
                watchlist={auth.user?.watchlist ?? null}
                onToggleFollow={() => setFollowSelected((v) => !v)}
                onClose={() => {
                  setSelectedIcao24(null);
                  setFollowSelected(false);
                }}
                onSelectAirportCode={(code) => setInspectAirportCode(code)}
                onToggleWatchlist={(kind, id) => void auth.toggleWatchlist(kind, id)}
                onRequireSignIn={() => setAccountOpen(true)}
              />
            )}
          </div>
        )}

        {activeTab === 'flights' && (
          <FlightsView
            provider={provider}
            preferences={auth.preferences}
            onTrackFlightOnMap={handleTrackFlightOnMap}
          />
        )}

        {activeTab === 'airports' && (
          <AirportsView
            provider={provider}
            onInspectAirport={(code) => setInspectAirportCode(code)}
            onLocateAirport={handleLocateAirport}
          />
        )}

        {activeTab === 'airlines' && (
          <AirlinesView provider={provider} onTrackFlightOnMap={handleTrackFlightOnMap} />
        )}

        {activeTab === 'aircraft' && (
          <AircraftRegistryView provider={provider} onLocateIcao24={handleLocateIcao24} />
        )}

        {activeTab === 'analytics' && <AnalyticsView provider={provider} />}
      </main>

      {inspectAirportCode && (
        <AirportInspectorModal
          airportCode={inspectAirportCode}
          provider={provider}
          isAuthenticated={auth.isAuthenticated}
          isFavorite={
            auth.user?.watchlist.favoriteAirports.includes(inspectAirportCode.toUpperCase()) ?? false
          }
          onClose={() => setInspectAirportCode(null)}
          onLocateOnMap={handleLocateAirport}
          onSelectFlight={(fl) => {
            setInspectAirportCode(null);
            handleTrackFlightOnMap(fl);
          }}
          onToggleFavorite={(iata) => void auth.toggleWatchlist('airport', iata)}
          onRequireSignIn={() => setAccountOpen(true)}
          onSwitchAirport={(iata) => setInspectAirportCode(iata)}
        />
      )}

      {settingsOpen && (
        <SettingsDrawer
          preferences={auth.preferences}
          meta={aviation.meta}
          activeProvider={provider}
          onClose={() => setSettingsOpen(false)}
          onUpdatePreferences={auth.updatePreferences}
          onSwitchProvider={handleSwitchProvider}
        />
      )}

      {accountOpen && (
        <AccountModal
          user={auth.user}
          authError={auth.authError}
          authLoading={auth.authLoading}
          storageMode={aviation.meta?.storageMode ?? 'dev-store'}
          onClose={() => setAccountOpen(false)}
          onLogin={auth.login}
          onRegister={auth.register}
          onLogout={auth.logout}
          onRemoveWatchlist={(kind, id) => void auth.toggleWatchlist(kind, id)}
          onJumpAirport={(iata) => {
            setAccountOpen(false);
            setInspectAirportCode(iata);
          }}
          onJumpAircraft={(icao24) => {
            setAccountOpen(false);
            handleLocateIcao24(icao24);
          }}
          onClearError={() => auth.setAuthError(null)}
        />
      )}
    </div>
  );
}
