# SKYTRACE — Global Aviation Intelligence & Flight Tracking Platform

SKYTRACE is a full-stack geospatial aviation intelligence platform built with React, TypeScript, MapLibre GL JS (WebGL), Express, and WebSockets. It renders global aircraft positions, observed flight trails, great-circle routes, airport runway intelligence, airline operations, and traffic analytics in a restrained dark aviation interface.

SKYTRACE runs immediately in **Demonstration Mode** without paid APIs, database credentials, or external accounts, while maintaining a clean server-side provider abstraction (`DemoAviationProvider`, `OpenSkyAviationProvider`, `AviationstackProvider`, `AeroApiProvider`) to transition to genuine live aviation feeds.

---

## 1. Project Overview

SKYTRACE separates map rendering from aviation data providers so that:
- Thousands of aircraft markers render smoothly via GPU-accelerated WebGL GeoJSON symbol layers rather than heavy DOM elements.
- Real-time data retrieval, rate-limit caching, coordinate validation, and provider secrets stay strictly on the Node.js backend.
- Simulated demonstration traffic and genuine live ADS-B telemetry are **explicitly distinguished** in every API response and UI banner (`DEMO DATA — NOT LIVE AVIATION INFORMATION`).

## 2. Main Features

- **Interactive Global WebGL Flight Map**: Smooth zooming, panning, pitch/bearing controls, coordinate readout, regional quick-jumps (Nairobi, London, Dubai, New York, Tokyo, Singapore, Johannesburg, São Paulo), selectable vector basemaps, and offline tactical graticule fallback.
- **Aircraft & Flight Telemetry Inspector**: Heading-rotated aircraft symbols, actual observed flight trails (solid cyan) separated from great-circle planned routes (dashed amber, antimeridian-safe), scheduled/estimated/actual timestamps, unit conversions (`ft`/`m`, `kts`/`km/h`, `nm`/`km`), and staleness indicators.
- **Global Search & Multi-Criteria Filtering**: Debounced search by flight number, callsign, ICAO24, registration, airline, or airport; filter by altitude, speed, flight status, and observation freshness.
- **Airport Intelligence**: Runway compass SVG diagrams, elevation, timezone, terminals, arrival/departure boards, nearby airports, and direct map navigation.
- **Airlines & Airframe Registry**: Carrier directories, fleet listings, and ICAO24 airframe lookup.
- **Aviation Traffic Analytics**: Recharts visualizations for regional distribution, altitude bands, ground speed spectrum, and hub activity derived strictly from the active dataset.
- **User Accounts & Watchlist**: Server-verified registration/sign-in (`scrypt` password hashing + HMAC-SHA256 Bearer tokens), saved flights, favorite airports, and watched aircraft.

## 3. Screenshots

> *Screenshots will be added after initial production deployment.*
> - `[Placeholder: Live Global Map & Telemetry Inspector — Dark Aviation View]`
> - `[Placeholder: Airport Intelligence & Runway Diagram Modal]`
> - `[Placeholder: Aviation Traffic Analytics Dashboard]`

## 4. Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, MapLibre GL JS, Recharts, Lucide React
- **Backend**: Node.js, Express, `ws` WebSockets + SSE fallback, Zod validation, Helmet, CORS
- **Database & Cache Ready**: PostgreSQL 16 + PostGIS 3.4 SQL migrations (`database/migrations/`), Redis-compatible `CacheStore` abstraction
- **Testing**: Vitest

## 5. Architecture Overview

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for full details:
1. **Browser Client (`src/`)**: Subscribes to `/ws` with viewport bounds and falls back cleanly to REST polling (`/api/v1/aircraft`) or static demonstration data when deployed standalone.
2. **Backend API (`server/`)**: Routes requests through `providerRegistry` to the active `AviationDataProvider` adapter, caches upstream responses in `CacheStore`, and enforces input validation and rate limits.
3. **Database Schema (`database/`)**: Includes PostGIS spatial GIST indexes for airports and bounded position history.

## 6. Folder Structure

```
skytrace/
├── database/migrations/        # PostgreSQL + PostGIS schema SQL
├── docs/                       # Architecture, Deployment, and Security guides
├── server/
│   ├── config/                 # Zod-validated environment configuration
│   ├── middleware/             # Helmet, CORS, rate limiting, Bearer auth
│   ├── providers/              # Demo, OpenSky, Aviationstack, AeroAPI adapters
│   ├── realtime/               # WebSocket (/ws) & SSE (/api/v1/stream) server
│   ├── repositories/           # CacheStore & UserRepository
│   ├── routes/                 # Versioned /api/v1/* REST endpoints
│   └── utils/                  # Great-circle geo math & structured logger
├── src/
│   ├── components/             # Map, layout, panels, and directory views
│   ├── config/                 # MapLibre styles & regional presets
│   ├── data/                   # Static frontend demo fallback
│   ├── hooks/                  # Real-time aviation & auth hooks
│   ├── services/               # Typed API client
│   ├── types/                  # Shared TypeScript aviation interfaces
│   └── utils/                  # Unit conversions & antimeridian line splitting
├── tests/                      # Vitest unit, provider, and API integration tests
├── docker-compose.yml          # Optional local PostGIS + Redis containers
├── netlify.toml                # Netlify static frontend deployment config
├── vercel.json                 # Vercel static frontend deployment config
└── server.ts                   # Full-stack Node.js + Vite entry point
```

## 7. Prerequisites

- **Node.js 20 LTS or newer** (https://nodejs.org/)
- **Visual Studio Code** on Windows, macOS, or Linux
- **Git**
- *(Optional)* Docker Desktop for local PostgreSQL + PostGIS and Redis

## 8. Installation (Windows & VS Code)

1. Open **Visual Studio Code**.
2. Open the integrated terminal (`Ctrl + ~`) and ensure you are in the project root folder (`skytrace`).
3. Install dependencies:
   ```powershell
   npm install
   ```
4. Copy the example environment file:
   ```powershell
   Copy-Item .env.example .env
   ```

## 9. Environment Variable Setup

Edit `.env` (never commit `.env` to Git). By default, `AVIATION_PROVIDER=demo` requires **zero API keys**.

| Variable | Side | Purpose |
| --- | --- | --- |
| `AVIATION_PROVIDER` | Server | `demo`, `opensky`, `aviationstack`, or `flightaware` |
| `OPENSKY_USERNAME` / `OPENSKY_PASSWORD` | Server | Optional OpenSky Network account credentials |
| `AVIATIONSTACK_API_KEY` | Server | Optional Aviationstack commercial flight API key |
| `FLIGHTAWARE_API_KEY` | Server | Optional FlightAware AeroAPI v4 key |
| `DATABASE_URL` | Server | Optional PostgreSQL/PostGIS connection string |
| `REDIS_URL` | Server | Optional Redis connection string |
| `SESSION_SECRET` | Server | Secret used to sign Bearer session tokens |
| `VITE_API_BASE_URL` | Client | Backend API URL when frontend is hosted separately |
| `VITE_MAP_STYLE_URL` | Client | Custom MapLibre style JSON URL |

## 10. Demonstration Mode

By default, SKYTRACE starts in **Demonstration Mode**:
- Simulates 210+ aircraft flying realistic great-circle corridors worldwide with climb/cruise/descent profiles and observed trails.
- Displays a prominent **`DEMO DATA — NOT LIVE AVIATION INFORMATION`** banner across the top of the workspace.

## 11. Live Aviation API Configuration

To enable genuine live ADS-B data via **OpenSky Network**:
1. Open **Settings** in the app and select **OpenSky Network** (or set `AVIATION_PROVIDER=opensky` in `.env`).
2. For higher request quotas, register at https://opensky-network.org and set `OPENSKY_USERNAME` and `OPENSKY_PASSWORD` in `.env` (server-side only).
3. For commercial schedules/gates via **Aviationstack** or **FlightAware AeroAPI**, configure `AVIATIONSTACK_API_KEY` or `FLIGHTAWARE_API_KEY` in `.env`.

## 12. Supported Data Providers

| Provider | Coverage & Data | Free Tier | Key Required |
| --- | --- | --- | --- |
| **Demo Simulator** | Global corridors, schedules, runways | Unlimited (local) | No |
| **OpenSky Network** | Live ADS-B state vectors (`icao24`, callsign, pos, alt, speed, track) | Yes (rate-limited) | Optional |
| **Aviationstack** | Commercial flight schedules, airlines, live status | Limited free tier | Yes |
| **FlightAware AeroAPI** | Comprehensive flight tracking & airport boards | Pay-as-you-go | Yes |

## 13. Database Setup

For quickstart development, SKYTRACE runs without a database using `data/dev-users.json` for user accounts.
To enable PostgreSQL + PostGIS locally:
```powershell
docker compose up -d
```
The migration script `database/migrations/001_initial_postgis_schema.sql` runs automatically on first container startup.

## 14. Authentication Setup

Authentication uses server-side `scrypt` password hashing and HMAC-SHA256 Bearer tokens held strictly in browser memory (not `localStorage`). Public tracking works without signing in; creating an account unlocks persistent saved flights, favorite airports, and watched airframes.

## 15. Local Development

Run the full-stack server (Express API + WebSockets + Vite frontend on `http://localhost:3000`):
```powershell
npm run dev
```
To run only the Vite frontend (testing standalone static mode):
```powershell
npm run dev:web
```

## 16. Available Scripts

- `npm run dev` — Start full-stack Express + WebSocket + Vite dev server on port 3000
- `npm run dev:web` — Start standalone Vite frontend dev server
- `npm run build` — Build production frontend bundle to `dist/`
- `npm start` — Run production Node.js server (`server.ts`)
- `npm run typecheck` — Run strict TypeScript type checking (`tsc --noEmit`)
- `npm run lint` — Verify TypeScript/syntax integrity
- `npm run test` — Run Vitest automated test suite

## 17. Testing

```powershell
npm run test
```
Covers geospatial math (great-circle interpolation, International Date Line splitting, unit conversions), provider normalization/staleness/invalid-coordinate rejection, and Express API validation/auth/search endpoints.

## 18. Production Build

```powershell
npm run build
```
Outputs optimized static assets into `dist/`.

## 19. Vercel Deployment

1. Import the repository into Vercel (`vercel.json` is preconfigured).
2. Leave `VITE_API_BASE_URL` blank for standalone Demonstration Mode, or set it to your hosted Node.js API URL.
3. Deploy. Never add server secrets to `VITE_*` variables.

## 20. Netlify Deployment

1. Connect the repository in Netlify (`netlify.toml` is preconfigured with `dist` and SPA rewrites).
2. Optionally set `VITE_API_BASE_URL` in Site Environment Variables.

## 21. Backend Deployment

Deploy `server.ts` to a Node.js host supporting WebSockets (Railway, Render, Fly.io, Cloud Run). See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for step-by-step instructions.

## 22. Database Deployment

Provision a managed PostgreSQL 15+ instance with PostGIS enabled, apply `database/migrations/001_initial_postgis_schema.sql`, and set `DATABASE_URL` on the backend host.

## 23. Security Practices

See [`docs/SECURITY.md`](docs/SECURITY.md). All API keys stay on the server; inputs are validated with Zod; Helmet, CORS, and sliding-window rate limits are enabled.

## 24. API Limitations

Unauthenticated OpenSky Network requests are subject to upstream rate limits (10–30s intervals) and do not include commercial airport origin/destination schedules. SKYTRACE displays `"Unavailable"` rather than inventing missing fields.

## 25. Data Attribution

- **OpenSky Network**: Live ADS-B state vectors provided by The OpenSky Network (non-commercial/terms-compliant usage).
- **Map Tiles**: © OpenStreetMap contributors · © CARTO.
- **Demonstration Mode**: Simulated traffic generated deterministically by SKYTRACE for evaluation only.

## 26. Troubleshooting

- **Port 3000 already in use on Windows**: Set `PORT=3001` in `.env` and update `APP_URL=http://localhost:3001`.
- **Map tiles fail to load behind a corporate firewall**: Switch map style to **Radar Graticule** in the Map Layers menu; SKYTRACE also falls back automatically on tile network errors.
- **OpenSky returns HTTP 429**: The backend caches state vectors and backs off automatically; wait 15–30 seconds or add `OPENSKY_USERNAME`/`OPENSKY_PASSWORD` in `.env`.

## 27. Contribution Guidelines

1. Fork the repository and create a feature branch.
2. Run `npm run typecheck` and `npm run test` before opening a pull request.
3. Never commit `.env` files, credentials, or API keys.

## 28. License Information

Released under the [MIT License](LICENSE).
