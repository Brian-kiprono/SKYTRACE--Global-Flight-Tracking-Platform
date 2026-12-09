import type { Server as HttpServer } from 'http';
import type { Express, Request, Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type { AviationDataSource, GeoBounds } from '../../src/types/aviation.ts';
import { providerRegistry } from '../providers/providerRegistry.ts';
import { logger } from '../utils/logger.ts';

interface ClientSubscription {
  ws: WebSocket;
  bounds?: GeoBounds;
  provider?: AviationDataSource;
}

export function attachRealtimeStreams(app: Express, httpServer: HttpServer): () => void {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  const clients = new Set<ClientSubscription>();

  async function sendSnapshot(sub: ClientSubscription, eventType: 'aircraft:snapshot' | 'aircraft:delta') {
    if (sub.ws.readyState !== WebSocket.OPEN) return;
    try {
      const provider = providerRegistry.getProvider(sub.provider);
      const items = await provider.getAircraft({ bounds: sub.bounds });
      const health = provider.getHealth();
      sub.ws.send(
        JSON.stringify({
          type: eventType,
          dataSource: provider.id,
          isSimulated: provider.isSimulated,
          attribution: provider.attribution,
          rateLimited: health.rateLimited,
          providerError: health.lastError,
          fetchedAt: Date.now(),
          items,
        })
      );
    } catch (err) {
      logger.warn('WebSocket snapshot send failed', {
        error: err instanceof Error ? err.message : 'unknown',
      });
    }
  }

  wss.on('connection', (ws) => {
    const sub: ClientSubscription = { ws };
    clients.add(sub);
    void sendSnapshot(sub, 'aircraft:snapshot');

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          bounds?: GeoBounds;
          provider?: AviationDataSource;
        };
        if (msg.type === 'subscribe') {
          sub.bounds = msg.bounds;
          sub.provider = msg.provider;
          void sendSnapshot(sub, 'aircraft:snapshot');
        }
      } catch {
        // Ignore malformed client frames safely
      }
    });

    ws.on('close', () => {
      clients.delete(sub);
    });
  });

  // Periodic broadcast tick: 2s for Demo simulator, 15s for live providers
  let tickCount = 0;
  const interval = setInterval(() => {
    tickCount += 1;
    for (const sub of clients) {
      const activeProvider = providerRegistry.getProvider(sub.provider);
      if (activeProvider.id !== 'demo' && tickCount % 7 !== 0) {
        continue;
      }
      void sendSnapshot(sub, 'aircraft:delta');
    }
  }, 2000);

  // Server-Sent Events (SSE) fallback for environments without WebSocket upgrade
  app.get('/api/v1/stream', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const pushEvent = async () => {
      const provider = providerRegistry.getProvider();
      const items = await provider.getAircraft();
      const health = provider.getHealth();
      res.write(
        `data: ${JSON.stringify({
          type: 'aircraft:delta',
          dataSource: provider.id,
          isSimulated: provider.isSimulated,
          rateLimited: health.rateLimited,
          providerError: health.lastError,
          fetchedAt: Date.now(),
          items,
        })}\n\n`
      );
    };

    void pushEvent();
    const timer = setInterval(() => void pushEvent(), 3000);
    req.on('close', () => {
      clearInterval(timer);
    });
  });

  return () => {
    clearInterval(interval);
    for (const sub of clients) {
      sub.ws.close();
    }
    wss.close();
  };
}
