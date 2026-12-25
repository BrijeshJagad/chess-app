import type { Application, Request, Response } from 'express';
import { Chess } from 'chess.js';
import { stockfishService } from '../services/stockfish';
import { getRecentLogs } from '../services/telemetry';
import logger from '../services/logger';
import { listBots, getBotById } from '../bots/catalog';
import { generateBotMove } from '../bots/botPlayer';
import { listTimeControls } from '../multiplayer/timeControls';
import { gameManager } from '../multiplayer/gameManager';
import { TelemetrySnapshot } from '../../types/common';

function validateFen(fen: unknown): string | null {
  if (typeof fen !== 'string') return null;
  const trimmed = fen.trim();
  if (!trimmed || trimmed.length > 120) return null;
  try {
    new Chess(trimmed);
    return trimmed;
  } catch {
    return null;
  }
}

export function setupApiRoutes(app: Application): void {
  app.get('/api/health', (_req: Request, res: Response) => {
    const status = stockfishService.getStatus();
    const presence = gameManager.getPresenceSnapshot();
    res.json({
      status: 'ok',
      engineReady: status.ready,
      engineId: status.engineId,
      onlinePlayers: presence.onlineCount,
      activeGames: presence.activeGames.length,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/time-controls', (_req: Request, res: Response) => {
    res.json({
      success: true,
      timeControls: listTimeControls(true),
    });
  });

  app.get('/api/bots', (_req: Request, res: Response) => {
    res.json({
      success: true,
      bots: listBots(),
    });
  });

  app.post('/api/bots/:id/move', async (req: Request, res: Response) => {
    const rawId = req.params['id'];
    const botId = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!botId) {
      res.status(400).json({ success: false, error: 'Missing bot ID' });
      return;
    }

    const bot = getBotById(botId);
    if (!bot) {
      res.status(404).json({ success: false, error: `Unknown bot "${botId}"` });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const fen = validateFen(body?.['fen']);
    if (!fen) {
      res.status(400).json({ success: false, error: 'Invalid or missing FEN string' });
      return;
    }

    const remainingTimeMs =
      typeof body?.['remainingTimeMs'] === 'number' && Number.isFinite(body['remainingTimeMs'])
        ? body['remainingTimeMs']
        : undefined;
    const incrementMs =
      typeof body?.['incrementMs'] === 'number' && Number.isFinite(body['incrementMs'])
        ? body['incrementMs']
        : undefined;
    const maxMovetimeMs =
      typeof body?.['maxMovetimeMs'] === 'number' && Number.isFinite(body['maxMovetimeMs'])
        ? Math.max(80, Math.min(10000, body['maxMovetimeMs']))
        : undefined;

    try {
      const result = await generateBotMove({
        fen,
        botId: bot.id,
        remainingTimeMs,
        incrementMs,
        maxMovetimeMs,
      });
      res.json({
        success: true,
        bot,
        move: result,
        bestMove: result.uci,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error('api.bot_move_failed', `Bot ${bot.id} move failed: ${message}`);
      res.status(503).json({ success: false, error: message });
    }
  });

  app.get('/api/lobby/snapshot', (_req: Request, res: Response) => {
    res.json({
      success: true,
      presence: gameManager.getPresenceSnapshot(),
    });
  });

  app.get('/api/games/:id', (req: Request, res: Response) => {
    const rawId = req.params['id'];
    const gameId = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!gameId) {
      res.status(400).json({ success: false, error: 'Missing game ID' });
      return;
    }

    const game = gameManager.getGameSnapshot(gameId);
    if (!game) {
      res.status(404).json({ success: false, error: `Game "${gameId}" not found` });
      return;
    }

    res.json({
      success: true,
      game,
    });
  });

  app.get('/api/engine/status', (_req: Request, res: Response) => {
    res.json({
      success: true,
      engine: stockfishService.getStatus(),
    });
  });

  app.post('/api/engine/analyze', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const fen = validateFen(body?.['fen']);
    if (!fen) {
      res.status(400).json({ success: false, error: 'Invalid or missing FEN string' });
      return;
    }

    const depth = typeof body?.['depth'] === 'number' ? body['depth'] : undefined;
    const movetimeMs = typeof body?.['movetimeMs'] === 'number' ? body['movetimeMs'] : undefined;
    const multiPv = typeof body?.['multiPv'] === 'number' ? body['multiPv'] : undefined;
    const skillLevel = typeof body?.['skillLevel'] === 'number' ? body['skillLevel'] : undefined;

    try {
      const result = await stockfishService.analyze({ fen, depth, movetimeMs, multiPv, skillLevel });
      res.json({ success: true, result });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error('api.analyze_failed', message);
      res.status(503).json({ success: false, error: message });
    }
  });

  app.post('/api/engine/bestmove', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const fen = validateFen(body?.['fen']);
    if (!fen) {
      res.status(400).json({ success: false, error: 'Invalid or missing FEN string' });
      return;
    }

    const movetimeMs = typeof body?.['movetimeMs'] === 'number' ? body['movetimeMs'] : 600;
    const skillLevel = typeof body?.['skillLevel'] === 'number' ? body['skillLevel'] : 20;

    try {
      const result = await stockfishService.analyze({ fen, movetimeMs, multiPv: 1, skillLevel });
      res.json({
        success: true,
        bestMove: result.bestMove,
        ponder: result.ponder,
        score: result.lines[0]?.score,
        depth: result.depth,
        nps: result.nps,
        timeMs: result.timeMs,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error('api.bestmove_failed', message);
      res.status(503).json({ success: false, error: message });
    }
  });

  app.post('/api/engine/eval', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const fen = validateFen(body?.['fen']);
    if (!fen) {
      res.status(400).json({ success: false, error: 'Invalid or missing FEN string' });
      return;
    }

    try {
      const result = await stockfishService.staticEval(fen);
      res.json({ success: true, result });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error('api.eval_failed', message);
      res.status(503).json({ success: false, error: message });
    }
  });

  app.post('/api/engine/perft', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const fen = validateFen(body?.['fen']);
    if (!fen) {
      res.status(400).json({ success: false, error: 'Invalid or missing FEN string' });
      return;
    }

    const depth = typeof body?.['depth'] === 'number' ? body['depth'] : 3;

    try {
      const result = await stockfishService.perft(fen, depth);
      res.json({ success: true, result });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error('api.perft_failed', message);
      res.status(503).json({ success: false, error: message });
    }
  });

  app.post('/api/engine/bench', async (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown> | undefined;
    const hashMb = typeof body?.['hashMb'] === 'number' ? body['hashMb'] : 16;
    const threads = typeof body?.['threads'] === 'number' ? body['threads'] : 1;
    const depth = typeof body?.['depth'] === 'number' ? body['depth'] : 13;

    try {
      const result = await stockfishService.runBench(hashMb, threads, depth);
      res.json({ success: true, result });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error('api.bench_failed', message);
      res.status(503).json({ success: false, error: message });
    }
  });

  app.get('/api/insights/telemetry', (req: Request, res: Response) => {
    const limitParam = Number(req.query['limit'] ?? 100);
    const limit = Number.isFinite(limitParam) ? limitParam : 100;
    const mem = process.memoryUsage();
    const snapshot: TelemetrySnapshot = {
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      nodeVersion: process.version,
      platform: `${process.platform}-${process.arch}`,
      memory: {
        rssMb: Number((mem.rss / (1024 * 1024)).toFixed(1)),
        heapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
        heapTotalMb: Number((mem.heapTotal / (1024 * 1024)).toFixed(1)),
        externalMb: Number((mem.external / (1024 * 1024)).toFixed(1)),
      },
      engine: stockfishService.getStatus(),
      logs: getRecentLogs(limit),
    };

    res.json({ success: true, telemetry: snapshot });
  });
}
