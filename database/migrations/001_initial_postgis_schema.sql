-- ============================================================================
-- SKYTRACE PostgreSQL + PostGIS Schema Migration (001)
-- Run against PostgreSQL 15+ with PostGIS 3+ enabled.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Users & Authentication
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  altitude_unit TEXT NOT NULL DEFAULT 'ft' CHECK (altitude_unit IN ('ft', 'm')),
  speed_unit TEXT NOT NULL DEFAULT 'kts' CHECK (speed_unit IN ('kts', 'kmh')),
  distance_unit TEXT NOT NULL DEFAULT 'nm' CHECK (distance_unit IN ('nm', 'km')),
  map_style TEXT NOT NULL DEFAULT 'dark-matter',
  show_trails BOOLEAN NOT NULL DEFAULT TRUE,
  show_routes BOOLEAN NOT NULL DEFAULT TRUE,
  show_airports BOOLEAN NOT NULL DEFAULT TRUE,
  show_labels BOOLEAN NOT NULL DEFAULT TRUE,
  interpolate_motion BOOLEAN NOT NULL DEFAULT TRUE,
  cluster_dense_traffic BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Reference Aviation Entities
CREATE TABLE IF NOT EXISTS airports (
  iata CHAR(3) PRIMARY KEY,
  icao CHAR(4) NOT NULL UNIQUE,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  country TEXT NOT NULL,
  region TEXT NOT NULL,
  location GEOGRAPHY(POINT, 4326) NOT NULL,
  elevation_ft INTEGER,
  timezone TEXT NOT NULL,
  operator TEXT,
  terminals JSONB,
  runways JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_airports_location_gist ON airports USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_airports_region ON airports (region);

CREATE TABLE IF NOT EXISTS airlines (
  icao CHAR(3) PRIMARY KEY,
  iata CHAR(2),
  name TEXT NOT NULL,
  callsign TEXT,
  country TEXT NOT NULL,
  fleet_size INTEGER,
  primary_hubs JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS aircraft_metadata (
  icao24 CHAR(6) PRIMARY KEY,
  registration TEXT,
  manufacturer TEXT,
  model TEXT,
  type_code TEXT,
  category TEXT NOT NULL DEFAULT 'unknown',
  operator TEXT,
  airline_icao CHAR(3) REFERENCES airlines(icao) ON DELETE SET NULL,
  registration_country TEXT,
  built_year INTEGER,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS flight_records (
  id TEXT PRIMARY KEY,
  flight_number TEXT,
  callsign TEXT,
  icao24 CHAR(6) REFERENCES aircraft_metadata(icao24) ON DELETE SET NULL,
  airline_icao CHAR(3) REFERENCES airlines(icao) ON DELETE SET NULL,
  origin_iata CHAR(3) REFERENCES airports(iata) ON DELETE SET NULL,
  destination_iata CHAR(3) REFERENCES airports(iata) ON DELETE SET NULL,
  scheduled_departure_utc TIMESTAMPTZ,
  estimated_departure_utc TIMESTAMPTZ,
  actual_departure_utc TIMESTAMPTZ,
  scheduled_arrival_utc TIMESTAMPTZ,
  estimated_arrival_utc TIMESTAMPTZ,
  actual_arrival_utc TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'unknown',
  data_source TEXT NOT NULL,
  is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_flights_callsign ON flight_records (callsign);
CREATE INDEX IF NOT EXISTS idx_flights_status ON flight_records (status);

-- 3. User Saved Watchlist
CREATE TABLE IF NOT EXISTS saved_flights (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  flight_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, flight_id)
);

CREATE TABLE IF NOT EXISTS favorite_airports (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  airport_iata CHAR(3) NOT NULL REFERENCES airports(iata) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, airport_iata)
);

CREATE TABLE IF NOT EXISTS favorite_aircraft (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  icao24 CHAR(6) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, icao24)
);

-- 4. Bounded Position Trail History (with retention policy index)
CREATE TABLE IF NOT EXISTS observed_position_history (
  id BIGSERIAL PRIMARY KEY,
  icao24 CHAR(6) NOT NULL,
  position GEOGRAPHY(POINT, 4326) NOT NULL,
  baro_altitude_m INTEGER,
  ground_speed_kts INTEGER,
  heading_deg SMALLINT,
  data_source TEXT NOT NULL,
  observed_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pos_history_icao_time
  ON observed_position_history (icao24, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_pos_history_geo
  ON observed_position_history USING GIST (position);
