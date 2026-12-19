import { getPaperclipApiToken } from '../utils/paperclipToken.js';
import { Router, type Request, type Response } from 'express';
import { paperclipService } from '../services/paperclipService.js';

export const paperclipRouter = Router();

/**
 * GET /api/paperclip/status
 * Retorna o snapshot atual do estado do Paperclip (agentes, issues, PRs, stalls, progresso, timeline)
 */
paperclipRouter.get('/status', (_req: Request, res: Response) => {
  const snapshot = paperclipService.getSnapshot();
  res.json(snapshot);
});

/**
 * GET /api/paperclip/guardian
 * Última verificação da fila do Guardião de Pipeline (sem IA)
 */
paperclipRouter.get('/guardian', (_req: Request, res: Response) => {
  res.json(paperclipService.guardianService.getReport());
});

/**
 * GET /api/paperclip/summary
 * Retorna o resumo formatado em Markdown para o comando de chat ou visualização rápida
 */
paperclipRouter.get('/summary', (_req: Request, res: Response) => {
  const summary = paperclipService.getPaperclipSummary();
  res.json({ summary });
});

/**
 * GET /api/paperclip/stream
 * Conexão SSE em tempo real para transmissão instantânea de eventos e snapshots
 */
paperclipRouter.get('/stream', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  // Keep-alive heartbeat a cada 15s
  const keepAlive = setInterval(() => {
    try {
      if (!res.writableEnded && !res.destroyed) {
        res.write(': ping\n\n');
      }
    } catch {}
  }, 15000);

  paperclipService.registerSSEClient(res);

  req.on('close', () => {
    clearInterval(keepAlive);
  });
});

/**
 * POST /api/paperclip/poll
 * Dispara uma checagem imediata fora do intervalo regular de 35s
 */
paperclipRouter.post('/poll', async (_req: Request, res: Response) => {
  try {
    const snapshot = await paperclipService.poll();
    res.json({ success: true, snapshot });
  } catch (err: unknown) {
    const error = err instanceof Error ? err.message : String(err);
    res.status(500).json({ success: false, error });
  }
});

/**
 * POST /api/paperclip/simulate
 * Simula eventos para validação de testes E2E e critérios de aceite (error, blocked, stall)
 */
paperclipRouter.post('/simulate', async (req: Request, res: Response) => {
  const { type } = req.body;
  if (!['error', 'blocked', 'stall', 'ci_failed'].includes(type)) {
    return res.status(400).json({ error: 'Tipo inválido. Esperado: error, blocked, stall ou ci_failed' });
  }

  try {
    const event = await paperclipService.simulateEvent(type, req.body);
    res.json({ success: true, event });
  } catch (err: unknown) {
    const error = err instanceof Error ? err.message : String(err);
    res.status(500).json({ success: false, error });
  }
});

/**
 * POST /api/paperclip/webhook
 * Ponto de entrada para webhooks vindos diretamente do Paperclip
 */
paperclipRouter.post('/webhook', (req: Request, res: Response) => {
  const body = req.body;
  if (body?.event || body?.type) {
    paperclipService.addTimelineEvent({
      type: body.type || 'issue.status_changed',
      timestamp: new Date().toISOString(),
      title: body.title || 'Evento Recebido via Webhook',
      description: body.description || JSON.stringify(body),
      severity: body.severity || 'info',
      metadata: body
    });

    // Se o webhook informar issue bloqueada ou transição para blocked, aciona auto-remediação imediata
    const issueId = body.issueId || body.issue?.id || body.data?.issueId;
    if (issueId && (body.status === 'blocked' || body.type === 'issue.blocked' || body.event === 'issue_blocked')) {
      void paperclipService.autoRemediationService.remediateIssueById(String(issueId));
    }
  }
  res.json({ received: true });
});

/**
 * POST /api/paperclip/remediation/scan
 * Dispara uma varredura de auto-remediação sob demanda em todas as issues bloqueadas
 */
paperclipRouter.post('/remediation/scan', async (_req: Request, res: Response) => {
  try {
    const report = await paperclipService.autoRemediationService.scanAndRemediate();
    res.json({ success: true, report });
  } catch (err: unknown) {
    const error = err instanceof Error ? err.message : String(err);
    res.status(500).json({ success: false, error });
  }
});

/**
 * POST /api/paperclip/remediation/execute
 * Executa auto-remediação pontual para uma issue específica
 */
paperclipRouter.post('/remediation/execute', async (req: Request, res: Response) => {
  const { issueId } = req.body;
  if (!issueId) {
    return res.status(400).json({ error: 'Parâmetro issueId obrigatório' });
  }

  try {
    const result = await paperclipService.autoRemediationService.remediateIssueById(String(issueId));
    res.json({ success: true, result });
  } catch (err: unknown) {
    const error = err instanceof Error ? err.message : String(err);
    res.status(500).json({ success: false, error });
  }
});

/**
 * POST /api/paperclip/remediation/workspace-heal
 * Reparo sob demanda de permissões de workspace, .worktrees/<projeto>, .git/worktrees e index.lock
 */
paperclipRouter.post('/remediation/workspace-heal', async (req: Request, res: Response) => {
  const { project, path: targetPath, fixGitLock } = req.body || {};
  if (!project && !targetPath) {
    return res.status(400).json({ success: false, error: 'Informe ao menos "project" ou "path"' });
  }
  if (project !== undefined && typeof project !== 'string') {
    return res.status(400).json({ success: false, error: 'Parâmetro "project" deve ser string' });
  }
  if (targetPath !== undefined && typeof targetPath !== 'string') {
    return res.status(400).json({ success: false, error: 'Parâmetro "path" deve ser string' });
  }
  if (fixGitLock !== undefined && typeof fixGitLock !== 'boolean') {
    return res.status(400).json({ success: false, error: 'Parâmetro "fixGitLock" deve ser boolean' });
  }

  try {
    const result = await paperclipService.autoRemediationService.healWorkspacePermissions({
      project,
      path: targetPath,
      fixGitLock: fixGitLock ?? true
    });
    if (result.rejected) {
      return res.status(400).json({ success: false, result });
    }
    if (!result.success && result.targets.length === 0) {
      return res.status(404).json({ success: false, result });
    }
    if (!result.success) {
      return res.status(422).json({ success: false, result });
    }
    return res.json({ success: true, result });
  } catch (err: unknown) {
    const error = err instanceof Error ? err.message : String(err);
    return res.status(500).json({ success: false, error });
  }
});

/**
 * GET /api/paperclip/remediation/history
 * Retorna o histórico de remediações recentes executadas pelo Kraken SRE
 */
paperclipRouter.get('/remediation/history', (_req: Request, res: Response) => {
  const history = paperclipService.autoRemediationService.getRecentRemediations();
  res.json({ history });
});

/**
 * POST /api/paperclip/action
 * Ações rápidas seguras (fase 2): wakeup de agente
 */
paperclipRouter.post('/action', async (req: Request, res: Response) => {
  const { action, agentId, issueId } = req.body;

  if (action === 'wakeup' && agentId) {
    try {
      const paperclipUrl = process.env.PAPERCLIP_URL || 'http://192.168.31.5:3101';
      const token = getPaperclipApiToken();
      const response = await fetch(`${paperclipUrl}/api/agents/${agentId}/wakeup`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ reason: 'kraken_operator_action', issueId })
      });

      if (!response.ok) {
        const text = await response.text();
        return res.status(response.status).json({ error: text });
      }

      const json = await response.json().catch(() => ({}));
      return res.json({ success: true, result: json });
    } catch (err: unknown) {
      const error = err instanceof Error ? err.message : String(err);
      return res.status(500).json({ error });
    }
  }

  return res.status(400).json({ error: 'Ação não suportada' });
});
