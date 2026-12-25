import type { Request, Response, NextFunction } from 'express';
import client from 'prom-client';

export const register = new client.Registry();
client.collectDefaultMetrics({ register });

export const httpRequestsTotal = new client.Counter({
  name: 'stockfish_web_http_requests_total',
  help: 'Total HTTP requests processed',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

export const engineAnalysesTotal = new client.Counter({
  name: 'stockfish_engine_analyses_total',
  help: 'Total Stockfish UCI analysis runs completed',
  labelNames: ['operation'],
  registers: [register],
});

export const engineAnalysisDuration = new client.Histogram({
  name: 'stockfish_engine_analysis_duration_seconds',
  help: 'Duration of Stockfish engine requests in seconds',
  labelNames: ['operation'],
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20],
  registers: [register],
});

export const engineLastNps = new client.Gauge({
  name: 'stockfish_engine_last_nps',
  help: 'Most recent Stockfish nodes per second reading',
  registers: [register],
});

export const engineReadyGauge = new client.Gauge({
  name: 'stockfish_engine_ready',
  help: 'Whether the Stockfish UCI process is ready (1 = ready, 0 = down)',
  registers: [register],
});

export function metricsMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (req.path.startsWith('/_next') || req.path === '/metrics') {
    next();
    return;
  }

  res.on('finish', () => {
    const route = req.path.startsWith('/api/') ? req.path : 'frontend';
    httpRequestsTotal.inc({
      method: req.method,
      route,
      status_code: String(res.statusCode),
    });
  });

  next();
}
