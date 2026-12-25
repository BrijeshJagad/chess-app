import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { setupApiRoutes } from '../backend/api/routes';
import { stockfishService } from '../backend/services/stockfish';

const app = express();
app.use(express.json());
setupApiRoutes(app);

let server: http.Server;
let baseUrl = '';

async function ensureServer(): Promise<void> {
  if (baseUrl) return;
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
}

describe('Stockfish API routes', () => {
  after(async () => {
    stockfishService.shutdown();
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('GET /api/health returns ok status', async () => {
    await ensureServer();
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status: string };
    assert.equal(body.status, 'ok');
  });

  it('POST /api/engine/analyze rejects invalid FEN', async () => {
    await ensureServer();
    const res = await fetch(`${baseUrl}/api/engine/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fen: 'not-a-valid-fen' }),
    });
    assert.equal(res.status, 400);
  });

  it('GET /api/insights/telemetry returns memory and engine info', async () => {
    await ensureServer();
    const res = await fetch(`${baseUrl}/api/insights/telemetry`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { success: boolean; telemetry: { memory: { rssMb: number } } };
    assert.equal(body.success, true);
    assert.ok(body.telemetry.memory.rssMb > 0);
  });
});
