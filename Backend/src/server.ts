import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { config } from './config.js';
import { authenticate, canReadDevices } from './modules/auth.js';
import { listDevices, parseDeviceQuery } from './modules/devices.js';

export function createService(cfg: ReturnType<typeof config>) {
  if (cfg.host !== '127.0.0.1' && cfg.host !== '::1') {
    throw new Error('Foundation must bind loopback');
  }
  const db = new pg.Pool({
    connectionString: cfg.databaseUrl,
    connectionTimeoutMillis: 3000,
    query_timeout: 5000,
  });
  // pg evicts idle connections that fail, including during database shutdown.
  db.on('error', () => {});

  const server = createServer(async (req, res) => {
    const traceId = randomUUID();
    const send = (status: number, value: unknown) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify(value));
    };
    const error = (status: number, code: string, message = code) =>
      send(status, { code, message, traceId });

    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (req.method === 'GET' && url.pathname === '/health') {
        await db.query('SELECT 1');
        send(200, { status: 'ok' });
        return;
      }
      if (req.method !== 'GET' || url.pathname !== '/api/v1/devices') {
        error(404, 'NOT_FOUND');
        return;
      }
      const principal = await authenticate(db, req.headers.authorization);
      if (!principal) {
        res.setHeader('WWW-Authenticate', 'Bearer');
        error(401, 'UNAUTHENTICATED');
        return;
      }
      if (!canReadDevices(principal)) {
        error(403, 'FORBIDDEN');
        return;
      }
      let query;
      try {
        query = parseDeviceQuery(url.searchParams);
      } catch {
        error(400, 'INVALID_INPUT');
        return;
      }
      send(200, await listDevices(db, principal, query, cfg.staleSeconds));
    } catch {
      error(503, 'UNAVAILABLE', 'Database unavailable');
    }
  });
  server.requestTimeout = 10000;
  server.headersTimeout = 5000;

  let closing: Promise<void> | undefined;
  return {
    async start() {
      const listening = once(server, 'listening');
      server.listen(cfg.port, cfg.host);
      await listening;
      return server.address() as AddressInfo;
    },
    close() {
      closing ??= (async () => {
        try {
          if (server.listening) {
            await new Promise<void>((resolve, reject) =>
              server.close(error => error ? reject(error) : resolve()));
          }
        } finally {
          await db.end();
        }
      })();
      return closing;
    },
  };
}

async function main() {
  const service = createService(config());
  try {
    await service.start();
  } catch (error) {
    await service.close();
    throw error;
  }
  console.log('Platform foundation listening on loopback');
  const close = () => {
    void service.close().catch(() => {
      console.error('Platform foundation shutdown failed');
      process.exitCode = 1;
    });
  };
  process.once('SIGTERM', close);
  process.once('SIGINT', close);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main().catch(() => {
    console.error('Platform foundation startup failed');
    process.exitCode = 1;
  });
}
