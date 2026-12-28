import { Router, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import { mcpHubService, type JsonRpcRequest } from '../services/mcpHubService.js';
import { mcpOAuthService, type McpOAuthService } from '../services/mcpOAuthService.js';
import { resolvePublicOrigin } from './mcpOAuth.js';

export const createMcpHubRouter = (oauthService: McpOAuthService = mcpOAuthService): Router => {
  const router = Router();

  // Mapa de sessões ativas para suporte a clientes SSE (Server-Sent Events)
  const activeSseSessions = new Map<string, Response>();

  // Validador de autenticação para o endpoint /mcp (OAuth 2.1 Bearer + compatibilidade PIN/Bearer legado)
  const mcpAuthMiddleware = (req: Request, res: Response, next: () => void) => {
    const authHeader = req.headers.authorization || '';
    const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    const bearerToken = bearerMatch ? bearerMatch[1].trim() : '';

    // 1. Valida access token OAuth 2.1 (sempre via header Authorization, nunca em query string)
    if (bearerToken && oauthService.verifyAccessToken(bearerToken)) {
      return next();
    }

    const configuredPin = (process.env.KRAKEN_PIN || '').trim();
    // Se não houver KRAKEN_PIN configurado, o acesso ao homelab é liberado
    if (!configuredPin) return next();

    const secret = process.env.APP_SECRET || configuredPin;
    const expectedPinToken = crypto.createHmac('sha256', secret).update(`kraken_auth_${configuredPin}`).digest('hex');
    const allowedLegacyTokens = new Set<string>();
    if (expectedPinToken) allowedLegacyTokens.add(expectedPinToken);
    if (configuredPin) allowedLegacyTokens.add(configuredPin);

    const envAiMemoryToken = (process.env.AI_MEMORY_TOKEN || process.env.AI_MEMORY_AUTH_TOKEN || '').trim();
    if (envAiMemoryToken) allowedLegacyTokens.add(envAiMemoryToken);

    const legacyToken =
      bearerToken || (req.query.token as string | undefined)?.trim() || (req.query.pin as string | undefined)?.trim() || '';

    if (legacyToken && allowedLegacyTokens.has(legacyToken)) {
      return next();
    }

    // Falha de autenticação — retorna 401 com discovery OAuth 2.1 (RFC 9728) sem vazar IPs ou metadados internos
    const origin = resolvePublicOrigin(req);
    const metadataPath =
      req.baseUrl === '/chat/mcp'
        ? '/.well-known/oauth-protected-resource/chat/mcp'
        : '/.well-known/oauth-protected-resource';
    res.setHeader(
      'WWW-Authenticate',
      `Bearer realm="kraken-mcp-hub", resource_metadata="${origin}${metadataPath}"`
    );
    res.setHeader('Cache-Control', 'no-store');

    return res.status(401).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Acesso não autorizado ao Kraken MCP Hub. Autentique via OAuth 2.1 ou forneça o token autorizado.'
      }
    });
  };

  router.use(mcpAuthMiddleware);

  // GET /mcp - Suporte a SSE para clientes MCP que utilizam EventSource ou status autenticado (sem IPs internos)
  router.get('/', (req: Request, res: Response) => {
    const acceptHeader = req.headers.accept || '';

    if (acceptHeader.includes('text/event-stream')) {
      const sessionId = crypto.randomUUID();

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');

      activeSseSessions.set(sessionId, res);

      // Envia o endpoint relativo para POST de mensagens respeitando sub-rotas (/mcp ou /chat/mcp)
      const baseUrl = req.baseUrl || '/mcp';
      const endpointUrl = `${baseUrl}/messages?sessionId=${sessionId}`;
      res.write(`event: endpoint\ndata: ${endpointUrl}\n\n`);

      // Keepalive a cada 15 segundos
      const keepaliveTimer = setInterval(() => {
        if (!res.writableEnded && !res.destroyed) {
          res.write(': keepalive\n\n');
        }
      }, 15000);

      const cleanup = () => {
        clearInterval(keepaliveTimer);
        activeSseSessions.delete(sessionId);
      };

      req.on('close', cleanup);
      res.on('close', cleanup);

      return;
    }

    // Status operacional autenticado — nunca expõe IPs ou URLs internas privadas
    const status = mcpHubService.getStatus();
    const mountPath = req.baseUrl || '/mcp';
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'online',
      service: 'Kraken MCP Hub Gateway',
      version: '1.1.0',
      auth: ['oauth2.1', 'bearer'],
      endpoints: {
        http: mountPath,
        sse: mountPath,
        messages: `${mountPath}/messages`
      },
      downstream: {
        aiMemory: status.aiMemoryConfigured,
        anytype: status.anytypeReady,
        vikunja: status.vikunjaConfigured,
        floorcery: status.floorceryConfigured
      }
    });
  });

  // DELETE /mcp - Encerramento de sessão Streamable HTTP MCP
  router.delete('/', (_req: Request, res: Response) => {
    return res.status(204).end();
  });

  // POST /mcp - Endpoint primário Streamable HTTP POST JSON-RPC (MCP 2024-11-05)
  router.post('/', async (req: Request, res: Response) => {
    try {
      const body = req.body as JsonRpcRequest;
      if (!body || typeof body !== 'object' || body.jsonrpc !== '2.0' || !body.method) {
        return res.status(400).json({
          jsonrpc: '2.0',
          id: body?.id ?? null,
          error: {
            code: -32600,
            message: 'Invalid Request: Objeto JSON-RPC 2.0 inválido'
          }
        });
      }

      const response = await mcpHubService.handleJsonRpc(body);

      if (response === null) {
        // Notificação (ex: notifications/initialized) não tem corpo de resposta
        return res.status(204).end();
      }

      return res.json(response);
    } catch (err) {
      return res.status(500).json({
        jsonrpc: '2.0',
        id: req.body?.id ?? null,
        error: {
          code: -32603,
          message: `Internal error: ${(err as Error).message}`
        }
      });
    }
  });

  // POST /mcp/messages - Envio de mensagens para sessões SSE abertas
  router.post('/messages', async (req: Request, res: Response) => {
    try {
      const sessionId = req.query.sessionId as string | undefined;
      const body = req.body as JsonRpcRequest;

      if (!body || typeof body !== 'object' || body.jsonrpc !== '2.0' || !body.method) {
        return res.status(400).json({
          jsonrpc: '2.0',
          id: body?.id ?? null,
          error: {
            code: -32600,
            message: 'Invalid Request: Objeto JSON-RPC 2.0 inválido'
          }
        });
      }

      const response = await mcpHubService.handleJsonRpc(body);

      if (sessionId && activeSseSessions.has(sessionId)) {
        const sseRes = activeSseSessions.get(sessionId)!;
        if (!sseRes.writableEnded && response !== null) {
          sseRes.write(`event: message\ndata: ${JSON.stringify(response)}\n\n`);
        }
        return res.status(202).send('Accepted');
      }

      // Fallback: se não houver stream SSE ativo, responde no próprio POST
      if (response === null) {
        return res.status(204).end();
      }
      return res.json(response);
    } catch (err) {
      return res.status(500).json({
        jsonrpc: '2.0',
        id: req.body?.id ?? null,
        error: {
          code: -32603,
          message: `Internal error: ${(err as Error).message}`
        }
      });
    }
  });

  return router;
};

export const mcpHubRouter = createMcpHubRouter();
