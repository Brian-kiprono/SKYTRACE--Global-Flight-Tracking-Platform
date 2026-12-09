import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { getEnv } from './server/config/env.ts';
import { buildCorsMiddleware, buildSecurityMiddleware, errorHandler } from './server/middleware/security.ts';
import { attachRealtimeStreams } from './server/realtime/streamServer.ts';
import { buildApiV1Router } from './server/routes/apiV1.ts';
import { logger } from './server/utils/logger.ts';

export function createExpressApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(buildSecurityMiddleware());
  app.use(buildCorsMiddleware());
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/v1', buildApiV1Router());
  app.use(errorHandler);
  return app;
}

async function startServer() {
  const env = getEnv();
  const app = createExpressApp();
  const httpServer = http.createServer(app);
  const cleanupStreams = attachRealtimeStreams(app, httpServer);

  if (env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(env.PORT, '0.0.0.0', () => {
    logger.info('SKYTRACE server listening', {
      port: env.PORT,
      mode: env.NODE_ENV,
      provider: env.AVIATION_PROVIDER,
    });
  });

  const shutdown = (signal: string) => {
    logger.info('Graceful shutdown initiated', { signal });
    cleanupStreams();
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

const isMainModule =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.resolve(process.argv[1]).endsWith('server.ts');

if (isMainModule) {
  startServer().catch((err) => {
    logger.error('Failed to start SKYTRACE server', {
      error: err instanceof Error ? err.message : 'unknown',
    });
    process.exit(1);
  });
}
