import dotenv from 'dotenv';
dotenv.config();

import http from 'http';
import path from 'path';
import express, { Request, Response, NextFunction } from 'express';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const next = require('next');
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import client from 'prom-client';
import logger from './backend/services/logger';
import { stockfishService } from './backend/services/stockfish';
import { setupApiRoutes } from './backend/api/routes';
import { register, metricsMiddleware } from './backend/services/metrics';
import {
  attachWebSocketServer,
  gameManager,
  shutdownBotEngine,
} from './backend/multiplayer/gameManager';

new client.Gauge({
  name: 'stockfish_ws_connected_players',
  help: 'Current number of connected WebSocket players in the multiplayer lobby',
  registers: [register],
  collect() {
    this.set(gameManager.getPresenceSnapshot().onlineCount);
  },
});

new client.Gauge({
  name: 'stockfish_active_games',
  help: 'Current number of active public multiplayer games',
  registers: [register],
  collect() {
    this.set(gameManager.getActiveGamesList().length);
  },
});

const isProdFlag = process.argv.includes('--prod');
if (isProdFlag) {
  process.env['NODE_ENV'] = 'production';
}
const dev = process.env['NODE_ENV'] !== 'production';
const nextApp = next({ dev, dir: path.resolve(__dirname, 'frontend') });
const handle = nextApp.getRequestHandler();

const PORT = Number(process.env['PORT'] || 3000);
const allowedOrigins = (process.env['CORS_ORIGINS'] || '*')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: { error: 'Too many requests, please try again later.' },
});

const heavyLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 6,
  message: { error: 'Benchmark rate limit exceeded. Please wait a minute.' },
});

process.on('unhandledRejection', (reason: unknown) => {
  logger.error('system.unhandled_rejection', 'Unhandled Promise Rejection', { error: reason as Error });
});

function shutdownServices(): void {
  gameManager.destroy();
  shutdownBotEngine();
  stockfishService.shutdown();
}

process.on('uncaughtException', (err: Error) => {
  logger.error('system.uncaught_exception', 'Fatal uncaught exception', { error: err });
  shutdownServices();
  process.exit(1);
});

process.on('SIGINT', () => {
  shutdownServices();
  process.exit(0);
});

process.on('SIGTERM', () => {
  shutdownServices();
  process.exit(0);
});

nextApp
  .prepare()
  .then(async () => {
    logger.info('system.startup', 'Starting single-module Stockfish Studio server...');

    // Initialize Stockfish UCI engine (non-fatal if binary absent in frontend-only preview)
    try {
      await stockfishService.init();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.warn('engine.init_deferred', `Engine initialization deferred: ${message}`);
    }

    const server = express();

    server.use(
      helmet({
        contentSecurityPolicy: {
          useDefaults: true,
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
            imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
            fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
            connectSrc: ["'self'", 'https:', 'http:', 'ws:', 'wss:'],
            objectSrc: ["'none'"],
            baseUri: ["'self'"],
            formAction: ["'self'"],
            frameAncestors: ["'self'"],
          },
        },
        crossOriginEmbedderPolicy: false,
        referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      })
    );

    server.use((req: Request, res: Response, nextFn: NextFunction) => {
      const origin = req.headers.origin;
      if (allowedOrigins.includes('*')) {
        res.setHeader('Access-Control-Allow-Origin', '*');
      } else if (origin && allowedOrigins.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
      }
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      if (req.method === 'OPTIONS') {
        res.sendStatus(200);
        return;
      }
      nextFn();
    });

    server.use(express.json({ limit: '1mb' }));
    server.use(metricsMiddleware);

    server.use((req: Request, res: Response, nextFn: NextFunction) => {
      if (req.path.startsWith('/_next') || req.path.endsWith('.ico')) {
        nextFn();
        return;
      }
      const start = Date.now();
      res.on('finish', () => {
        const durationMs = Date.now() - start;
        const level = res.statusCode >= 500 ? logger.error : res.statusCode >= 400 ? logger.warn : logger.info;
        level('http.request', `${req.method} ${req.originalUrl} -> ${res.statusCode} (${durationMs}ms)`, {
          method: req.method,
          path: req.path,
          statusCode: res.statusCode,
          durationMs,
        });
      });
      nextFn();
    });

    server.get('/metrics', async (req: Request, res: Response) => {
      if (process.env['METRICS_AUTH_TOKEN']) {
        const authHeader = req.headers.authorization;
        if (!authHeader || authHeader !== `Bearer ${process.env['METRICS_AUTH_TOKEN']}`) {
          res.status(401).send('Unauthorized');
          return;
        }
      }
      try {
        res.setHeader('Content-Type', register.contentType);
        res.send(await register.metrics());
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        res.status(500).send(msg);
      }
    });

    server.use('/api/', limiter);
    server.use('/api/engine/bench', heavyLimiter);
    setupApiRoutes(server);

    server.all(/.*/, (req: Request, res: Response) => {
      return handle(req, res);
    });

    server.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
      logger.error('http.error', `Express error on ${req.method} ${req.originalUrl}: ${err.message}`, err);
      res.status(500).json({ error: 'Internal Server Error', message: dev ? err.message : undefined });
    });

    const httpServer = http.createServer(server);
    attachWebSocketServer(httpServer, { path: '/ws', manager: gameManager });

    httpServer.listen(PORT, () => {
      const mode = dev ? 'development (HMR enabled)' : 'production';
      logger.info('system.ready', `Stockfish Studio [${mode}] running on http://localhost:${PORT} (ws://localhost:${PORT}/ws)`, {
        port: PORT,
        wsPath: '/ws',
        mode: dev ? 'development' : 'production',
      });
    });
  })
  .catch((err: Error) => {
    logger.error('system.fatal', `Fatal startup error: ${err.message}`, err);
    process.exit(1);
  });
