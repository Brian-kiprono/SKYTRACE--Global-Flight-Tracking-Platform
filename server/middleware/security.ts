import cors from 'cors';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { getEnv } from '../config/env.ts';
import { logger } from '../utils/logger.ts';

export function buildSecurityMiddleware() {
  const env = getEnv();
  return helmet({
    contentSecurityPolicy:
      env.NODE_ENV === 'production'
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'", "'unsafe-inline'"],
              styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
              fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
              imgSrc: ["'self'", 'data:', 'blob:', 'https://*.basemaps.cartocdn.com', 'https://*.tile.openstreetmap.org'],
              connectSrc: [
                "'self'",
                'ws:',
                'wss:',
                'https://*.basemaps.cartocdn.com',
                'https://basemaps.cartocdn.com',
                'https://opensky-network.org',
              ],
              workerSrc: ["'self'", 'blob:'],
            },
          }
        : false,
    crossOriginEmbedderPolicy: false,
    frameguard: false, // Allow AI Studio preview iframe
  });
}

export function buildCorsMiddleware() {
  const env = getEnv();
  const allowedOrigins = new Set(
    [env.APP_URL, env.CORS_ORIGIN, 'http://localhost:3000', 'http://127.0.0.1:3000']
      .flatMap((s) => s.split(','))
      .map((s) => s.trim())
      .filter(Boolean)
  );

  return cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }
      if (allowedOrigins.has(origin) || env.NODE_ENV === 'development') {
        callback(null, true);
        return;
      }
      callback(new Error('Origin not allowed by CORS policy'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  });
}

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const env = getEnv();
  logger.error('Unhandled API error', {
    path: req.path,
    method: req.method,
    error: err.message,
  });

  const statusCode = (err as { statusCode?: number }).statusCode ?? 500;
  res.status(statusCode).json({
    ok: false,
    error:
      env.NODE_ENV === 'production' && statusCode === 500
        ? 'An internal server error occurred.'
        : err.message,
  });
}
