# SKYTRACE Security & Compliance Model

## 1. Secret Boundaries
- All aviation provider keys (`OPENSKY_PASSWORD`, `AVIATIONSTACK_API_KEY`, `FLIGHTAWARE_API_KEY`), database URLs, and `SESSION_SECRET` remain strictly on the Node.js server.
- Browser code only receives public `VITE_*` configuration and normalized telemetry responses.

## 2. Authentication & Session Handling
- Passwords are hashed using Node's `crypto.scryptSync` with per-user 16-byte random salts and verified via constant-time `crypto.timingSafeEqual`.
- Session tokens are HMAC-SHA256 signed Bearer tokens held in browser React memory (not `localStorage`) and verified on every protected `/api/v1/user/*` and `/api/v1/auth/me` request, with server-side revocation on sign-out.

## 3. API Hardening
- Input schemas are validated with `zod` before reaching provider adapters.
- `helmet` applies security headers and CSP in production; `cors` restricts cross-origin requests to configured origins.
- Sliding-window rate limiters protect `/api/v1` and `/api/v1/auth` routes.
- Structured logging automatically redacts sensitive keys (`password`, `token`, `authorization`, `apiKey`).

## 4. Operational & Legal Disclaimer
- SKYTRACE is an informational aviation intelligence platform, NOT an air traffic control or certified flight safety instrument.
- Simulated demonstration aircraft are explicitly tagged and displayed as `DEMO DATA — NOT LIVE AVIATION INFORMATION`.
