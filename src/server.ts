import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';

import { configRouter } from './routes/config.js';
import { conversationsRouter } from './routes/conversations.js';
import { authRouter } from './routes/auth.js';
import { chatRouter } from './routes/chat.js';
import { quotaRouter } from './routes/quota.js';
import { mcpRouter } from './routes/mcp.js';
import { mcpHubRouter } from './routes/mcpHub.js';
import { mcpOAuthRouter } from './routes/mcpOAuth.js';
import { systemRouter } from './routes/system.js';
import { projectsRouter } from './routes/projects.js';
import { memoryRouter } from './routes/memory.js';
import { filesRouter } from './routes/files.js';
import { notificationsRouter } from './routes/notifications.js';
import { coucouRouter } from './routes/coucou.js';
import { crawlerRouter } from './routes/crawler.js';
import { paperclipRouter } from './routes/paperclip.js';
import { verifyPaperclipAgentToken } from './utils/paperclipToken.js';
import { browserLiveRouter } from './routes/browserLive.js';
import { evolutionService } from './services/evolutionService.js';
import { telemetryService } from './services/telemetryService.js';
import { workspaceManager } from './services/workspaceManager.js';
import { mcpService } from './services/mcpService.js';
import { skillScoutService } from './services/skillScoutService.js';
import { claudeGuardrailsService } from './services/claudeGuardrailsService.js';
import { gitGuardrailsService } from './services/gitGuardrailsService.js';
import { coucouPhoneLinkService } from './services/coucouPhoneLinkService.js';
import { claudeAuthService } from './services/claudeAuthService.js';
import { quotaService } from './services/quotaService.js';
import {
  createSpaAssetMiddleware,
  createIndexHtmlSender,
  applyPwaResponseHeaders
} from './utils/spaRoutingHelper.js';
import { loadDotEnvFiles } from './utils/envLoader.js';
import { buildLivenessPayload, buildReadinessPayload } from './utils/healthCheck.js';

// Carrega variáveis locais (.env) que não tenham sido injetadas diretamente pelo container
loadDotEnvFiles();

const PORT = parseInt(process.env.PORT || '8088', 10);
const WORKSPACE_DIR = process.env.WORKSPACE_DIR || '/workspace';
const CODE_SERVER_PORT = process.env.CODE_SERVER_PORT || '8089';

const app = express();
app.set('trust proxy', 1);
app.use(cors());
// Rotas com payload maior (edição in-app e upload de imagens) usam seus próprios parsers
const globalJsonParser = express.json();
app.use((req, res, next) => {
  if (req.method === 'PUT' && req.path.endsWith('/files/raw')) return next();
  if (req.method === 'POST' && req.path.endsWith('/files/upload-image')) return next();
  if (req.method === 'POST' && req.path.endsWith('/files/upload-attachment')) return next();
  return globalJsonParser(req, res, next);
});

// Validador de Segurança do PIN
function getValidAuthToken(): string | null {
  const configuredPin = (process.env.KRAKEN_PIN || '').trim();
  if (!configuredPin) return null;
  const secret = process.env.APP_SECRET || configuredPin;
  return crypto.createHmac('sha256', secret).update(`kraken_auth_${configuredPin}`).digest('hex');
}

// Middleware de autenticação de PIN para APIs críticas
const pinAuthMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  const configuredPin = (process.env.KRAKEN_PIN || '').trim();
  // Se não houver KRAKEN_PIN configurado, acesso liberado
  if (!configuredPin) return next();

  const fullPath = (req.baseUrl || '') + (req.path || '');
  if (
    fullPath.endsWith('/health') ||
    fullPath.endsWith('/healthz') ||
    fullPath.endsWith('/readyz') ||
    fullPath.endsWith('/auth/pin/status') ||
    fullPath.endsWith('/auth/pin/verify') ||
    fullPath.endsWith('/system/evolution/status') ||
    (fullPath.endsWith('/system/self-reload') && (req.ip === '127.0.0.1' || req.ip === '::1' || req.ip === '::ffff:127.0.0.1' || req.hostname === 'localhost'))
  ) {
    return next();
  }

  // Verifica token via cabeçalho Authorization ou query param
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim() || (req.query.token as string | undefined);
  const expectedToken = getValidAuthToken();

  if (token && expectedToken && token === expectedToken) {
    return next();
  }

  // Permite que agentes autenticados do Paperclip acionem o reparo de permissões do workspace sob demanda
  const normalizedPath = fullPath.replace(/\/+$/, '');
  const isWorkspaceHealRoute =
    req.method === 'POST' &&
    (normalizedPath === '/api/paperclip/remediation/workspace-heal' ||
      normalizedPath === '/chat/api/paperclip/remediation/workspace-heal');
  const bearerMatch = typeof authHeader === 'string' ? authHeader.match(/^Bearer\s+(.+)$/i) : null;
  const bearerToken = bearerMatch?.[1]?.trim();

  if (isWorkspaceHealRoute && bearerToken) {
    try {
      if (await verifyPaperclipAgentToken(bearerToken)) {
        return next();
      }
    } catch {
      // fail-closed: segue para resposta 401 abaixo
    }
  }

  return res.status(401).json({
    error: 'Acesso não autorizado. Digite o PIN de segurança para continuar.',
    requirePin: true
  });
};

// Servir frontend estático (prioriza build do Vite se existir, senão fallback para public/)
const distDir = [
  path.resolve('frontend/dist'),
  path.resolve('dist'),
  path.resolve('public')
].find(dir => fs.existsSync(path.join(dir, 'index.html'))) || path.resolve('public');

// Interceptar e servir assets estáticos mesmo quando solicitados com caminhos relativos aninhados (ex: /c/assets/*, /chat/c/assets/*)
app.use(createSpaAssetMiddleware(distDir));

// Servir arquivos estáticos na raiz e em /chat (desativa index automático para permitir injeção dinâmica de <base>)
const staticOptions = {
  index: false as const,
  setHeaders: (res: Response, filePath: string) => {
    applyPwaResponseHeaders(res, filePath);
  }
};
app.use(express.static(distDir, staticOptions));
app.use('/chat', express.static(distDir, staticOptions));

// Servir bundle pré-minificado do Monaco Editor localmente (100% offline no Homelab)
const monacoMinDir = path.resolve('frontend/node_modules/monaco-editor/min/vs');
if (fs.existsSync(monacoMinDir)) {
  app.use('/monaco/vs', express.static(monacoMinDir));
  app.use('/chat/monaco/vs', express.static(monacoMinDir));
  app.use((req: Request, res: Response, next: NextFunction) => {
    const monacoMatch = req.path.match(/\/monaco\/vs\/(.+)$/);
    if (monacoMatch) {
      const target = path.join(monacoMinDir, monacoMatch[1]);
      if (fs.existsSync(target)) return res.sendFile(target);
    }
    next();
  });
}

// Injeção dinâmica de <base href> ao entregar o index.html para garantir resolução canônica dos assets
const sendIndexHtml = createIndexHtmlSender(distDir);

// Rotas principais entregam o index.html com <base> configurado
app.get('/', sendIndexHtml);
app.get('/chat', (req: Request, res: Response) => {
  if (req.path === '/chat') {
    const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    return res.redirect(301, `/chat/${query}`);
  }
  sendIndexHtml(req, res);
});
app.get('/chat/', sendIndexHtml);

// Endpoints padronizados de Liveness e Readiness (Status Hub Health Contract)
const handleHealthz = (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json(buildLivenessPayload());
};

const handleReadyz = (_req: Request, res: Response) => {
  const { httpCode, body } = buildReadinessPayload({
    workspaceDir: WORKSPACE_DIR,
    isDraining: evolutionService.isDrainingActive(),
  });
  res.setHeader('Cache-Control', 'no-store');
  res.status(httpCode).json(body);
};

app.get('/healthz', handleHealthz);
app.get('/readyz', handleReadyz);

// Aplicar middleware de autenticação nas APIs
app.use('/api', pinAuthMiddleware);
app.use('/chat/api', pinAuthMiddleware);

// Rotas da API Modular (registradas em /api e /chat/api para suporte a subcaminho)
const registerRoutes = (prefix: string) => {
  app.use(`${prefix}/config`, configRouter);
  app.use(`${prefix}/conversations`, conversationsRouter);
  app.use(`${prefix}/auth`, authRouter);
  app.use(`${prefix}/chat`, chatRouter);
  app.use(`${prefix}/quota`, quotaRouter);
  app.use(`${prefix}/mcp`, mcpRouter);
  app.use(`${prefix}/system`, systemRouter);
  app.use(`${prefix}/projects`, projectsRouter);
  app.use(`${prefix}/memory`, memoryRouter);
  app.use(`${prefix}/files`, filesRouter);
  app.use(`${prefix}/notifications`, notificationsRouter);
  app.use(`${prefix}/coucou`, coucouRouter);
  app.use(`${prefix}/crawler`, crawlerRouter);
  app.use(`${prefix}/paperclip`, paperclipRouter);
  app.use(`${prefix}/browser-live`, browserLiveRouter);

  app.post(`${prefix}/stop`, (_req: Request, res: Response) => res.redirect(307, `${prefix}/chat/stop`));

  app.get(`${prefix}/healthz`, handleHealthz);
  app.get(`${prefix}/readyz`, handleReadyz);

  app.get(`${prefix}/health`, (_req: Request, res: Response) => {
    res.json({
      status: 'healthy',
      app: 'KrakenBridge Web (TypeScript)',
      pinProtected: !!(process.env.KRAKEN_PIN && process.env.KRAKEN_PIN.trim()),
      uptime: process.uptime(),
      workspaceDir: WORKSPACE_DIR
    });
  });
};

registerRoutes('/api');
registerRoutes('/chat/api');

// Rotas OAuth 2.1 para o MCP Hub Gateway (/.well-known/* e /oauth/*)
app.use(mcpOAuthRouter);

// Rota do MCP Hub Gateway (unifica ai-memory, anytype e vikunja sob /mcp para acesso via Cloudflare/Claude)
app.use('/mcp', mcpHubRouter);
app.use('/chat/mcp', mcpHubRouter);

// Redirecionamento SPA para index.html (tanto para / quanto para /chat/*) com <base href> dinâmico
app.get('*', (req: Request, res: Response, next: NextFunction) => {
  if (
    req.path.startsWith('/api') ||
    req.path.startsWith('/chat/api') ||
    req.path.startsWith('/mcp') ||
    req.path.startsWith('/chat/mcp') ||
    req.path.startsWith('/.well-known') ||
    req.path.startsWith('/oauth')
  ) {
    return next();
  }
  sendIndexHtml(req, res);
});

// Função para registrar automaticamente o roteamento no ZimaOS Gateway
const registerZimaosGatewayRoute = async (): Promise<boolean> => {
  const gatewayCandidates = [
    'http://127.0.0.1:80/v1/gateway/routes',
    'http://host.docker.internal:80/v1/gateway/routes',
    'http://172.17.0.1:80/v1/gateway/routes'
  ];

  for (const url of gatewayCandidates) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: '/chat',
          target: `http://127.0.0.1:${PORT}`
        })
      });
      if (response.ok) {
        console.log(`[KrakenBridge] Rota /chat registrada com sucesso no ZimaOS Gateway (${url})`);
        return true;
      }
    } catch {
      // Ignora e tenta o próximo candidato
    }
  }
  return false;
};

app.listen(PORT, '0.0.0.0', () => {
  const pinSet = !!(process.env.KRAKEN_PIN && process.env.KRAKEN_PIN.trim());
  console.log(`[KrakenBridge] Servidor ativo (TypeScript) na porta ${PORT}`);
  console.log(`[KrakenBridge] Proteção por PIN: ${pinSet ? 'ATIVADA' : 'DESATIVADA'}`);
  console.log(`[KrakenBridge] Rotas prontas em http://0.0.0.0:${PORT} e http://0.0.0.0:${PORT}/chat`);
  console.log(`[KrakenBridge] Workspace montado em: ${WORKSPACE_DIR}`);
  console.log(`[KrakenBridge] Conexão IDE na porta: ${CODE_SERVER_PORT}`);

  // Registra no Gateway imediatamente e a cada 5 minutos
  registerZimaosGatewayRoute();
  setInterval(registerZimaosGatewayRoute, 5 * 60 * 1000);

  // Checa se este boot é decorrente de um ciclo de auto-evolução
  evolutionService.checkAndResumeAfterBoot();

  // Purgar eventuais workspaces efêmeros órfãos deixados por reinícios anteriores
  workspaceManager.purgeOrphanWorkspaces().catch((err) => {
    console.warn('[KrakenBridge] Aviso ao purgar workspaces órfãos:', err?.message || err);
  });

  // Provisionar automaticamente os servidores MCP SQLite locais caso os bancos existam
  mcpService.ensureHomelabSqliteServers().catch((err) => {
    console.warn('[KrakenBridge] Aviso ao provisionar servidores MCP SQLite locais:', err?.message || err);
  });

  // Provisionar servidor MCP Crawl4AI do Homelab
  mcpService.ensureHomelabCrawl4AiServer().catch((err) => {
    console.warn('[KrakenBridge] Aviso ao provisionar MCP Crawl4AI:', err?.message || err);
  });

  // Auto-provisionar o subsistema nativo Skill Scout e hooks do skills.sh
  skillScoutService.ensureSkillScoutProvisioned().catch((err) => {
    console.warn('[KrakenBridge] Aviso ao provisionar Skill Scout nativo:', err?.message || err);
  });

  // Auto-provisionar guardrails do Claude Code (hooks de narração/code review + CLAUDE.md) (#184)
  claudeGuardrailsService.ensureProvisioned().catch((err) => {
    console.warn('[KrakenBridge] Aviso ao provisionar guardrails do Claude:', err?.message || err);
  });

  // Auto-provisionar os Git Guardrails (PreToolUse e Git Pre-Push Hook) para impedir pushes na main
  gitGuardrailsService.ensureGuardrailsProvisioned().catch((err) => {
    console.warn('[KrakenBridge] Aviso ao provisionar Git Guardrails:', err?.message || err);
  });

  // Inicializar servidor Coucou Phone Link TLS/WebSocket para smartphone
  coucouPhoneLinkService.start().catch((err) => {
    console.warn('[KrakenBridge] Aviso ao iniciar Coucou Phone Link:', err?.message || err);
  });

  // Assegurar armazenamento persistente e auto-cura do cofre do Claude Code e MCPs essenciais (Anytype + AI Memory)
  claudeAuthService
    .ensurePersistentStorage()
    .then(() => mcpService.ensureClaudeCoreMcpServers())
    .catch((err) => {
      console.warn('[KrakenBridge] Aviso ao assegurar persistência do Claude / MCPs essenciais:', err?.message || err);
    });

  // Inicializar cache persistente de cotas multi-contas (AGY + Claude Code) e auto-refresh periódico
  quotaService.init().catch((err) => {
    console.warn('[KrakenBridge] Aviso ao inicializar cache de cotas:', err?.message || err);
  });

  // Auto-bootstrap Out-of-the-Box da stack de telemetria e contenção de cgroups
  setTimeout(() => {
    telemetryService.autoBootstrapOnStartup();
  }, 2500);
});
