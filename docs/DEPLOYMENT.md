# SKYTRACE Deployment Guide

SKYTRACE is designed so the **frontend** and **backend + database** can be deployed independently.

## 1. Frontend Deployment on Vercel
1. Push your repository to GitHub (verify `.env` is NOT committed).
2. Import the repository in Vercel.
3. Build settings (automatically read from `vercel.json`):
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Environment Variables (Optional):
   - `VITE_API_BASE_URL`: URL of your deployed Node.js backend (e.g. `https://api.skytrace.example.com`). Leave unset to deploy the frontend standalone in Demonstration Mode.
   - `VITE_MAP_STYLE_URL`: Optional custom MapLibre vector style JSON URL.
5. Never place `OPENSKY_PASSWORD`, `AVIATIONSTACK_API_KEY`, `FLIGHTAWARE_API_KEY`, `DATABASE_URL`, or `SESSION_SECRET` in Vercel `VITE_*` variables.

## 2. Frontend Deployment on Netlify
1. Connect the GitHub repository in Netlify.
2. Settings are preconfigured in `netlify.toml`:
   - **Build command**: `npm run build`
   - **Publish directory**: `dist`
   - **SPA Redirect**: `/* -> /index.html (200)`
3. Add `VITE_API_BASE_URL` in Netlify Site Settings -> Environment Variables if connecting to a hosted backend.

## 3. Backend Deployment (Node.js + WebSockets)
Because Vercel/Netlify static hosting does not host long-lived WebSocket servers (`ws`) or stateful upstream provider caches, deploy `server.ts` on a persistent Node.js runtime (e.g. Railway, Render, Fly.io, Cloud Run, or AWS ECS):
1. Set `NODE_ENV=production` and `PORT=3000` (or platform-assigned port).
2. Set `CORS_ORIGIN=https://your-vercel-or-netlify-domain.app`.
3. Set `SESSION_SECRET` to a 64-character random hex string.
4. Configure desired aviation provider secrets:
   - `AVIATION_PROVIDER=opensky` (or `demo`, `aviationstack`, `flightaware`)
   - `OPENSKY_USERNAME` / `OPENSKY_PASSWORD` (optional)
   - `AVIATIONSTACK_API_KEY` (optional)
   - `FLIGHTAWARE_API_KEY` (optional)
5. Build the frontend assets (`npm run build`) and start the server (`npm start` using `tsx` or compiled JS).
6. Verify health endpoint: `GET https://your-api-domain/api/v1/health`.

## 4. PostgreSQL + PostGIS & Redis Setup
1. Provision a managed PostgreSQL 15+ instance with PostGIS enabled (e.g. Neon, Supabase, RDS, Cloud SQL).
2. Apply `database/migrations/001_initial_postgis_schema.sql`.
3. Provision a managed Redis instance for distributed caching if running multiple backend replicas.
4. Set `DATABASE_URL` and `REDIS_URL` in your backend host's secret manager.
