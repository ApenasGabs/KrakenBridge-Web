import { Router, type Request, type Response } from 'express';
import {
  browserLiveService,
  isValidTargetId,
  validateBrowserLiveInputAction
} from '../services/browserLiveService.js';
import type { BrowserLiveStreamEvent } from '../types/browserLive.js';

export const browserLiveRouter = Router();

const HEARTBEAT_INTERVAL_MS = 15000;

const parseOptionalPositiveInt = (raw: unknown): number | undefined => {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};

// GET /api/browser-live/sessions - Lista abas ativas no Browserless e metadados do último frame
browserLiveRouter.get('/sessions', async (req: Request, res: Response) => {
  try {
    const targetParam = typeof req.query.targetId === 'string' ? req.query.targetId : undefined;
    const preferredTargetId = isValidTargetId(targetParam) ? targetParam : null;
    const snapshot = await browserLiveService.getSessionsSnapshot(preferredTargetId);
    res.setHeader('Cache-Control', 'no-store');
    res.json(snapshot);
  } catch (err) {
    res.status(500).json({
      available: false,
      browserlessConfigured: true,
      tabs: [],
      activeTargetId: null,
      lastFrame: null,
      history: [],
      error: (err as Error).message
    });
  }
});

// GET /api/browser-live/stream - Stream SSE com frames JPEG em tempo real via CDP Page.startScreencast
browserLiveRouter.get('/stream', (req: Request, res: Response) => {
  const targetParam = typeof req.query.targetId === 'string' ? req.query.targetId : undefined;
  if (targetParam && !isValidTargetId(targetParam)) {
    res.status(400).json({ error: 'targetId inválido.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  let closed = false;

  const sendEvent = (event: BrowserLiveStreamEvent) => {
    if (closed || res.writableEnded) return;
    try {
      res.write(`event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`);
    } catch {
      cleanup();
    }
  };

  const unsubscribe = browserLiveService.subscribe(
    {
      targetId: targetParam ?? null,
      quality: parseOptionalPositiveInt(req.query.quality),
      maxWidth: parseOptionalPositiveInt(req.query.maxWidth),
      maxHeight: parseOptionalPositiveInt(req.query.maxHeight)
    },
    sendEvent
  );

  const heartbeat = setInterval(() => {
    if (closed || res.writableEnded) return;
    try {
      res.write(': keepalive\n\n');
    } catch {
      cleanup();
    }
  }, HEARTBEAT_INTERVAL_MS);

  const cleanup = () => {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    unsubscribe();
  };

  req.on('close', cleanup);
  req.on('error', cleanup);
  res.on('close', cleanup);
});

// POST /api/browser-live/input - Despacha eventos de interação (clique, scroll, texto, teclas, navegação) via CDP
browserLiveRouter.post('/input', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as { targetId?: unknown; action?: unknown };
  if (!isValidTargetId(body.targetId)) {
    res.status(400).json({ ok: false, error: 'targetId inválido.' });
    return;
  }

  const action = validateBrowserLiveInputAction(body.action);
  if (!action) {
    res.status(400).json({ ok: false, error: 'Ação de interação inválida ou não permitida.' });
    return;
  }

  try {
    const result = await browserLiveService.dispatchInput(body.targetId, action);
    if (!result.ok) {
      res.status(409).json(result);
      return;
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({
      ok: false,
      targetId: body.targetId,
      actionType: action.type,
      error: (err as Error).message
    });
  }
});
