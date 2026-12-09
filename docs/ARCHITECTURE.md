# SKYTRACE Architecture Overview

## 1. Design Goals
SKYTRACE separates geospatial presentation, real-time distribution, and upstream aviation data providers so that:
1. The frontend works immediately in demonstration mode or connected to a dedicated Node.js API.
2. External provider schemas (OpenSky Network, Aviationstack, FlightAware AeroAPI) are normalized on the backend before reaching browser clients.
3. Simulated demonstration traffic and genuine live ADS-B telemetry are explicitly tagged (`isSimulated`, `dataSource`) at every layer.

## 2. System Layers
- **Web Client (`src/`)**: React 19 + TypeScript + Vite + MapLibre GL JS + Recharts.
  - WebGL GeoJSON symbol/line layers render aircraft icons rotated by `headingDeg` without DOM marker overhead.
  - Great-circle routes and observed trails split cleanly at the International Date Line (`±180°`).
  - WebSocket client (`/ws`) subscribes to viewport bounds with automatic REST polling fallback and static frontend fallback when hosted without a backend.
- **API & Realtime Server (`server/`)**: Node.js + Express + `ws` WebSocketServer.
  - `server/providers/providerRegistry.ts` manages `DemoAviationProvider`, `OpenSkyAviationProvider`, `AviationstackProvider`, and `AeroApiProvider`.
  - `server/repositories/cacheStore.ts` caches upstream provider snapshots to prevent rate-limit exhaustion.
  - `server/routes/apiV1.ts` validates all query/body inputs with `zod` and enforces sliding-window rate limits.
- **Database Schema (`database/migrations/001_initial_postgis_schema.sql`)**:
  - PostgreSQL 16 + PostGIS 3.4 schema with `GEOGRAPHY(POINT, 4326)` spatial GIST indexes for airports and bounded position history.
  - When `DATABASE_URL` is omitted, `UserRepository` runs against a local server-side dev store (`data/dev-users.json`).
