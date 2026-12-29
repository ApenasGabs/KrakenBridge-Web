import { Router, type Request, type Response } from 'express';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs/promises';
import crypto from 'crypto';
import { accountService } from '../services/accountService.js';
import { quotaService } from '../services/quotaService.js';
import { githubAuthService } from '../services/githubAuthService.js';
import { vercelAuthService } from '../services/vercelAuthService.js';
import { cloudflareAuthService } from '../services/cloudflareAuthService.js';
import { claudeAuthService } from '../services/claudeAuthService.js';
import { backupDeployService } from '../services/backupDeployService.js';
import { invalidateModelsCache } from './config.js';

export const authRouter = Router();

const WORKSPACE_DIR = process.env.WORKSPACE_DIR || '/workspace';
const TOKEN_PATH = process.env.AGY_TOKEN_PATH || '/root/.gemini/antigravity-cli/antigravity-oauth-token';

interface CurrentAuthSession {
  authUrl: string;
  verifier: string;
  state: string;
  startedAt: number;
}

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
const SESSION_FILE = path.join(DATA_DIR, 'current_auth_session.json');

// Sessão de autenticação dedicada ativa em memória com persistência em disco
let currentAuthSession: CurrentAuthSession | null = null;

async function saveCurrentSession(session: CurrentAuthSession | null): Promise<void> {
  currentAuthSession = session;
  try {
    if (session) {
      await fs.mkdir(path.dirname(SESSION_FILE), { recursive: true });
      await fs.writeFile(SESSION_FILE, JSON.stringify(session, null, 2), 'utf8');
    } else {
      await fs.unlink(SESSION_FILE).catch(() => {});
    }
  } catch {}
}

async function getCurrentSession(): Promise<CurrentAuthSession | null> {
  if (currentAuthSession) return currentAuthSession;
  try {
    const raw = await fs.readFile(SESSION_FILE, 'utf8');
    const parsed = JSON.parse(raw) as CurrentAuthSession;
    // Válido por 30 minutos
    if (Date.now() - parsed.startedAt < 30 * 60 * 1000) {
      currentAuthSession = parsed;
      return currentAuthSession;
    }
  } catch {}
  return null;
}

/**
 * Lê diretamente as credenciais salvas do Google Antigravity
 */
async function getAntigravityAuthInfo() {
  try {
    const raw = await fs.readFile(TOKEN_PATH, 'utf8');
    const info = accountService.extractAccountInfo(raw);
    if (info && info.hasToken) {
      return {
        authenticated: true,
        email: info.email,
        name: info.name,
        picture: info.picture,
        expiry: info.expiry
      };
    }
  } catch {}
  return { authenticated: false, email: null, name: null, picture: null, expiry: null };
}

// Endpoint de Status de Autenticação dos Agentes
authRouter.get('/status', async (_req: Request, res: Response) => {
  let agyInfo = await getAntigravityAuthInfo();

  // Fallback para agy models se o arquivo não existir
  if (!agyInfo.authenticated) {
    agyInfo = await new Promise((resolve) => {
      const check = spawn('agy', ['models'], { env: { ...process.env, HOME: '/root' } });
      let output = '';
      check.stdout.on('data', d => output += d.toString());
      check.stderr.on('data', d => output += d.toString());
      check.on('close', (code) => {
        const isAuth = code === 0 && !output.includes('Please sign in');
        resolve({ authenticated: isAuth, email: null, name: null, picture: null, expiry: null });
      });
      check.on('error', () => resolve({ authenticated: false, email: null, name: null, picture: null, expiry: null }));
      setTimeout(() => {
        try { check.kill(); } catch (e) {}
        resolve({ authenticated: false, email: null, name: null, picture: null, expiry: null });
      }, 6000);
    });
  }

  const isAuth = agyInfo.authenticated || !!process.env.GEMINI_API_KEY;
  const githubInfo = await githubAuthService.getStatus();
  const vercelInfo = await vercelAuthService.getStatus();
  const cloudflareInfo = await cloudflareAuthService.getStatus();
  const claudeInfo = await claudeAuthService.getStatus();
  const backupDeployInfo = await backupDeployService.getStatus(false);

  res.json({
    authenticated: isAuth,
    email: agyInfo.email,
    name: agyInfo.name,
    picture: agyInfo.picture,
    hasApiKey: !!process.env.GEMINI_API_KEY,
    isKeyValid: isAuth,
    antigravity: agyInfo,
    github: githubInfo,
    vercel: vercelInfo,
    cloudflare: cloudflareInfo,
    claude: claudeInfo,
    backupDeploy: backupDeployInfo,
    aider: { hasKey: !!process.env.OPENAI_API_KEY }
  });
});

// Endpoint para Listar Contas Conectadas
authRouter.get('/accounts', async (_req: Request, res: Response) => {
  try {
    const data = await accountService.listAccounts();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Endpoint para Alternar Conta Ativa (1 clique)
authRouter.post('/accounts/switch', async (req: Request, res: Response) => {
  try {
    const { email } = req.body || {};
    if (!email) return res.status(400).json({ error: 'Email não informado.' });

    const switched = await accountService.switchAccount(email);
    // Dispara atualização oficial ao vivo das cotas para a nova conta ativa
    quotaService.fetchLiveQuotaFromGoogle(true).catch(() => {});
    res.json({ success: true, account: switched, message: `Conta alternada para ${email} com sucesso!` });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Endpoint para Validar Status do PIN do App
authRouter.get('/pin/status', (req: Request, res: Response) => {
  const configuredPin = (process.env.KRAKEN_PIN || '').trim();
  if (!configuredPin) {
    return res.json({ required: false, authenticated: true });
  }

  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim() || (req.query.token as string | undefined);
  const secret = process.env.APP_SECRET || configuredPin;
  const expectedToken = crypto.createHmac('sha256', secret).update(`kraken_auth_${configuredPin}`).digest('hex');
  const authenticated = !!(token && token === expectedToken);

  res.json({
    required: true,
    authenticated
  });
});

// Endpoint para Login com PIN
authRouter.post('/pin/verify', (req: Request, res: Response) => {
  const configuredPin = (process.env.KRAKEN_PIN || '').trim();
  if (!configuredPin) {
    return res.json({ success: true, message: 'Nenhum PIN configurado.' });
  }

  const { pin } = req.body || {};
  if (!pin || String(pin).trim() !== configuredPin) {
    return res.status(401).json({ success: false, error: 'PIN incorreto. Tente novamente.' });
  }

  // Gera token de sessão assinado por hash HMAC
  const secret = process.env.APP_SECRET || configuredPin;
  const token = crypto.createHmac('sha256', secret).update(`kraken_auth_${configuredPin}`).digest('hex');

  res.json({
    success: true,
    token,
    message: 'Acesso liberado com sucesso!'
  });
});

// Endpoint para Remover uma Conta Salva
authRouter.delete('/accounts/:email', async (req: Request, res: Response) => {
  try {
    const email = String(req.params.email);
    const result = await accountService.removeAccount(email);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

import {
  DEFAULT_GOOGLE_CLIENT_ID,
  getGoogleClientId,
  getGoogleClientSecret,
  GOOGLE_REDIRECT_URI,
  GOOGLE_SCOPES
} from '../config/authConfig.js';

export {
  DEFAULT_GOOGLE_CLIENT_ID,
  getGoogleClientId,
  getGoogleClientSecret,
  GOOGLE_REDIRECT_URI,
  GOOGLE_SCOPES
};

function generatePKCE() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const state = crypto.randomBytes(16).toString('base64url');
  return { verifier, challenge, state };
}

// Endpoint para Iniciar Fluxo de Autenticação Google Antigravity
authRouter.post('/antigravity/start', async (req: Request, res: Response) => {
  const { force } = req.body || {};
  const currentAuth = await getAntigravityAuthInfo();

  // Se já está autenticado e o usuário não pediu para forçar login de nova conta
  if (currentAuth.authenticated && !force) {
    return res.json({
      status: 'already_authenticated',
      alreadyAuthenticated: true,
      email: currentAuth.email,
      name: currentAuth.name,
      message: `Você já está conectado com a conta Google (${currentAuth.email || 'Autenticado'})!`
    });
  }

  const clientId = getGoogleClientId();
  if (!clientId) {
    return res.status(400).json({
      status: 'error',
      error: 'GOOGLE_CLIENT_ID não configurado no servidor. Defina a variável de ambiente GOOGLE_CLIENT_ID.'
    });
  }

  const { verifier, challenge, state } = generatePKCE();

  // Monta a URL oficial do Google OAuth com PKCE exato utilizado pelo agy
  const params = new URLSearchParams({
    access_type: 'offline',
    client_id: clientId,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'consent',
    redirect_uri: GOOGLE_REDIRECT_URI,
    response_type: 'code',
    scope: GOOGLE_SCOPES,
    state
  });

  const authUrl = `https://accounts.google.com/o/oauth2/auth?${params.toString()}`;

  await saveCurrentSession({
    authUrl,
    verifier,
    state,
    startedAt: Date.now()
  });

  return res.json({
    status: 'waiting_for_code',
    authUrl
  });
});

// Endpoint para Submeter Código de Autorização Google Antigravity
authRouter.post('/antigravity/submit-code', async (req: Request, res: Response) => {
  let { code } = req.body || {};
  if (!code) {
    return res.status(400).json({
      success: false,
      status: 'error',
      error: 'Código de autorização não fornecido.',
      message: 'Código de autorização não fornecido.'
    });
  }

  // Sanitização rigorosa do código colado pelo usuário
  code = String(code).trim().replace(/^['"]|['"]$/g, '').trim();
  if (code.includes('code=')) {
    const m = code.match(/[?&]code=([^&]+)/);
    if (m) code = decodeURIComponent(m[1]);
  }
  code = code.trim();

  try {
    const session = await getCurrentSession();
    const verifier = session?.verifier;

    if (!verifier) {
      return res.status(400).json({
        success: false,
        status: 'error',
        error: 'Sessão de autorização expirada ou não encontrada. Por favor, clique em "Iniciar Login via Google OAuth" para gerar um novo link antes de colar o código.',
        message: 'Sessão de autorização expirada ou não encontrada. Por favor, clique em "Iniciar Login via Google OAuth" para gerar um novo link antes de colar o código.'
      });
    }

    const clientId = getGoogleClientId();
    const clientSecret = getGoogleClientSecret();

    if (!clientId) {
      return res.status(400).json({
        success: false,
        status: 'error',
        error: 'GOOGLE_CLIENT_ID não configurado no servidor.',
        message: 'GOOGLE_CLIENT_ID não configurado no servidor.'
      });
    }

    // 1. Troca direta de código por tokens no Google OAuth
    const tokenParams = new URLSearchParams({
      code,
      client_id: clientId,
      redirect_uri: GOOGLE_REDIRECT_URI,
      grant_type: 'authorization_code'
    });

    if (clientSecret) {
      tokenParams.set('client_secret', clientSecret);
    }

    if (verifier) {
      tokenParams.set('code_verifier', verifier);
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: tokenParams.toString()
    });

    const tokenJson = await tokenRes.json() as {
      error?: string;
      error_description?: string;
      access_token?: string;
      token_type?: string;
      refresh_token?: string;
      expires_in?: number;
      id_token?: string;
    };

    if (!tokenRes.ok || tokenJson.error) {
      const errMsg = tokenJson.error_description || tokenJson.error || 'Código de autorização inválido ou expirado.';
      console.error('[Auth] Erro ao trocar código OAuth no Google:', tokenJson);
      return res.status(400).json({
        success: false,
        status: 'error',
        error: `Google OAuth Error: ${errMsg}`,
        message: `Google OAuth Error: ${errMsg}`
      });
    }

    // 2. Montar objeto no formato exato esperado pelo Antigravity CLI (agy)
    const expiresInSec = tokenJson.expires_in || 3600;
    const expiryDate = new Date(Date.now() + expiresInSec * 1000).toISOString();

    let idToken = tokenJson.id_token || '';

    // Se por alguma razão o id_token não veio ou não contém email, busca via userinfo
    if (tokenJson.access_token) {
      const parsed = idToken ? accountService.extractAccountInfo({ id_token: idToken }) : null;
      if (!parsed?.email) {
        try {
          const userinfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${tokenJson.access_token}` }
          });
          if (userinfoRes.ok) {
            const uData = await userinfoRes.json() as { email?: string; name?: string; picture?: string };
            if (!idToken && uData.email) {
              const b64 = Buffer.from(JSON.stringify(uData)).toString('base64url');
              idToken = `header.${b64}.signature`;
            }
          }
        } catch (e) {
          console.warn('[Auth] Não foi possível consultar userinfo do Google:', (e as Error).message);
        }
      }
    }

    const agyTokenStructure = {
      token: {
        access_token: tokenJson.access_token,
        token_type: tokenJson.token_type || 'Bearer',
        refresh_token: tokenJson.refresh_token || '',
        expiry: expiryDate
      },
      auth_method: 'consumer',
      id_token: idToken
    };

    // 3. Salvar no store multi-contas e definir como ativa
    const saved = await accountService.saveTokenData(agyTokenStructure, true);

    // 4. Disparar atualização ao vivo da cota para a nova conta
    quotaService.fetchLiveQuotaFromGoogle(true).catch(() => {});

    await saveCurrentSession(null);

    return res.json({
      success: true,
      status: 'success',
      email: saved?.email,
      name: saved?.name,
      message: `Conta ${saved?.email || 'Google'} autenticada e ativada com sucesso!`
    });
  } catch (err) {
    console.error('[Auth] Erro ao trocar código OAuth:', err);
    return res.status(500).json({
      success: false,
      status: 'error',
      error: `Erro ao comunicar com Google OAuth: ${(err as Error).message}`
    });
  }
});

// ==========================================
// ENDPOINTS CLAUDE CODE CLI AUTH
// ==========================================

// Obter status do Claude Code
authRouter.get('/claude/status', async (_req: Request, res: Response) => {
  try {
    const status = await claudeAuthService.getStatus();
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Iniciar fluxo OAuth do Claude Code (gera URL para o usuário abrir no navegador)
authRouter.post('/claude/start', async (req: Request, res: Response) => {
  try {
    const { force } = req.body || {};
    const result = await claudeAuthService.startAuth(!!force);
    res.json(result);
  } catch (err) {
    res.status(500).json({ status: 'error', error: (err as Error).message });
  }
});

// Submeter código de autorização obtido no navegador
authRouter.post('/claude/submit-code', async (req: Request, res: Response) => {
  try {
    const { code } = req.body || {};
    if (!code) {
      return res.status(400).json({
        success: false,
        status: 'error',
        error: 'Código de autorização não fornecido.',
        message: 'Código de autorização não fornecido.'
      });
    }
    const result = await claudeAuthService.submitCode(code);
    if (result.success) {
      await invalidateModelsCache(true);
    }
    res.status(result.success ? 200 : 400).json(result);
  } catch (err) {
    res.status(500).json({
      success: false,
      status: 'error',
      error: (err as Error).message,
      message: (err as Error).message
    });
  }
});

// Desconectar Claude Code
authRouter.post('/claude/logout', async (_req: Request, res: Response) => {
  try {
    const result = await claudeAuthService.logout();
    await invalidateModelsCache(true);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Endpoint para Salvar Chaves de API (Claude / OpenAI / Gemini / Groq / AI Studio)
authRouter.post('/keys', async (req: Request, res: Response) => {
  const { geminiApiKey, anthropicApiKey, openaiApiKey, groqApiKey, aistudioApiKey } = req.body || {};
  if (geminiApiKey) process.env.GEMINI_API_KEY = geminiApiKey.trim();
  if (anthropicApiKey) {
    process.env.ANTHROPIC_API_KEY = anthropicApiKey.trim();
    await invalidateModelsCache(true);
  }
  if (openaiApiKey) process.env.OPENAI_API_KEY = openaiApiKey.trim();
  if (groqApiKey) process.env.GROQ_API_KEY = groqApiKey.trim();
  if (aistudioApiKey) process.env.AISTUDIO_API_KEY = aistudioApiKey.trim();

  try {
    const envPath = path.join(WORKSPACE_DIR, '.env');
    let envContent = '';
    try { envContent = await fs.readFile(envPath, 'utf8'); } catch (e) {}

    const upsertKey = (k: string, v?: string) => {
      if (!v || !v.trim()) return;
      const clean = v.trim();
      const rx = new RegExp(`^${k}=.*$`, 'm');
      if (rx.test(envContent)) {
        envContent = envContent.replace(rx, `${k}=${clean}`);
      } else {
        envContent += `\n${k}=${clean}\n`;
      }
    };

    upsertKey('GEMINI_API_KEY', geminiApiKey);
    upsertKey('ANTHROPIC_API_KEY', anthropicApiKey);
    upsertKey('OPENAI_API_KEY', openaiApiKey);
    upsertKey('GROQ_API_KEY', groqApiKey);
    upsertKey('AISTUDIO_API_KEY', aistudioApiKey);

    await fs.writeFile(envPath, envContent.trim() + '\n', { encoding: 'utf8', mode: 0o600 });
  } catch (e) {
    console.error('Erro ao persistir .env:', e);
  }

  res.json({
    status: 'saved',
    gemini: !!process.env.GEMINI_API_KEY,
    claude: !!process.env.ANTHROPIC_API_KEY,
    aider: !!process.env.OPENAI_API_KEY,
    groq: !!process.env.GROQ_API_KEY,
    aistudio: !!(process.env.AISTUDIO_API_KEY || process.env.GEMINI_API_KEY)
  });
});

// ==========================================
// ENDPOINTS GITHUB AUTH & CLI CONFIGURATION
// ==========================================

// Obter status do GitHub CLI
authRouter.get('/github/status', async (_req: Request, res: Response) => {
  try {
    const status = await githubAuthService.getStatus();
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Iniciar fluxo OAuth Device Code do GitHub
authRouter.post('/github/device/start', async (_req: Request, res: Response) => {
  try {
    const data = await githubAuthService.startDeviceFlow();
    res.json({
      success: true,
      userCode: data.userCode,
      verificationUri: data.verificationUri,
      interval: data.interval
    });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Polling do código do dispositivo
authRouter.get('/github/device/poll', async (_req: Request, res: Response) => {
  try {
    const result = await githubAuthService.pollToken();
    res.json(result);
  } catch (err) {
    res.status(500).json({ status: 'error', error: (err as Error).message });
  }
});

// Salvar PAT diretamente (opção alternativa)
authRouter.post('/github/token', async (req: Request, res: Response) => {
  try {
    const { token } = req.body || {};
    if (!token) return res.status(400).json({ error: 'Token não informado.' });
    const result = await githubAuthService.saveToken(token);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Desconectar GitHub CLI
authRouter.post('/github/logout', async (_req: Request, res: Response) => {
  try {
    await githubAuthService.logout();
    res.json({ success: true, message: 'GitHub desconectado com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ==========================================
// ENDPOINTS VERCEL AUTH & CLI CONFIGURATION
// ==========================================

// Obter status do Vercel CLI
authRouter.get('/vercel/status', async (_req: Request, res: Response) => {
  try {
    const status = await vercelAuthService.getStatus();
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Iniciar fluxo OAuth Device Code da Vercel
authRouter.post('/vercel/device/start', async (_req: Request, res: Response) => {
  try {
    const data = await vercelAuthService.startDeviceFlow();
    res.json({
      success: true,
      userCode: data.userCode,
      verificationUri: data.verificationUri,
      verificationUriComplete: data.verificationUriComplete,
      interval: data.interval
    });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Polling do código do dispositivo Vercel
authRouter.get('/vercel/device/poll', async (_req: Request, res: Response) => {
  try {
    const result = await vercelAuthService.pollToken();
    res.json(result);
  } catch (err) {
    res.status(500).json({ status: 'error', error: (err as Error).message });
  }
});

// Salvar PAT diretamente (opção alternativa)
authRouter.post('/vercel/token', async (req: Request, res: Response) => {
  try {
    const { token } = req.body || {};
    if (!token) return res.status(400).json({ error: 'Token não informado.' });
    const result = await vercelAuthService.saveToken(token);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Desconectar Vercel CLI
authRouter.post('/vercel/logout', async (_req: Request, res: Response) => {
  try {
    await vercelAuthService.logout();
    res.json({ success: true, message: 'Vercel desconectada com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// ==============================================
// ENDPOINTS CLOUDFLARE AUTH & WRANGLER CONFIG
// ==============================================

// Obter status do Cloudflare / Wrangler
authRouter.get('/cloudflare/status', async (_req: Request, res: Response) => {
  try {
    const status = await cloudflareAuthService.getStatus();
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Salvar API Token da Cloudflare (com accountId opcional)
authRouter.post('/cloudflare/token', async (req: Request, res: Response) => {
  try {
    const { token, accountId } = req.body || {};
    if (!token) return res.status(400).json({ error: 'Token não informado.' });
    const result = await cloudflareAuthService.saveToken(token, accountId);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Iniciar fluxo OAuth Device Code do Cloudflare Wrangler (`wrangler login --device`)
authRouter.post('/cloudflare/device/start', async (req: Request, res: Response) => {
  try {
    const { useKeyring } = req.body || {};
    const data = await cloudflareAuthService.startDeviceFlow(!!useKeyring);
    res.json({
      success: true,
      userCode: data.userCode,
      verificationUri: data.verificationUri,
      verificationUriComplete: data.verificationUriComplete,
      expiresIn: data.expiresIn,
      interval: data.interval
    });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Polling do código de dispositivo do Cloudflare Wrangler
authRouter.get('/cloudflare/device/poll', async (_req: Request, res: Response) => {
  try {
    const result = await cloudflareAuthService.pollDeviceFlow();
    res.json(result);
  } catch (err) {
    res.status(500).json({ status: 'error', error: (err as Error).message });
  }
});

// Alternar modo para OAuth (limpando tokens manuais)
authRouter.post('/cloudflare/mode', async (req: Request, res: Response) => {
  try {
    const { mode } = req.body || {};
    if (mode === 'oauth') {
      const result = await cloudflareAuthService.switchToOAuth();
      return res.json(result);
    }
    res.json({ success: true, message: `Modo ${mode || 'padrão'} selecionado.` });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Configurar preferência de Keyring no Wrangler
authRouter.post('/cloudflare/keyring', async (req: Request, res: Response) => {
  try {
    const { enabled } = req.body || {};
    await cloudflareAuthService.setKeyringPreference(!!enabled);
    res.json({ success: true, keyringEnabled: !!enabled });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Desconectar Cloudflare / Wrangler
authRouter.post('/cloudflare/logout', async (_req: Request, res: Response) => {
  try {
    await cloudflareAuthService.logout();
    res.json({ success: true, message: 'Cloudflare desconectada com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// =========================================================
// ENDPOINTS CONTA BACKUP DE DEPLOY (GITHUB + VERCEL MIRROR)
// =========================================================

authRouter.get('/backup-deploy/status', async (req: Request, res: Response) => {
  try {
    const verify = req.query.verify === 'true';
    const status = await backupDeployService.getStatus(verify);
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

authRouter.post('/backup-deploy/github/device/start', async (_req: Request, res: Response) => {
  try {
    const data = await backupDeployService.startGithubDeviceFlow();
    res.json({
      success: true,
      userCode: data.userCode,
      verificationUri: data.verificationUri,
      interval: data.interval
    });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

authRouter.get('/backup-deploy/github/device/poll', async (_req: Request, res: Response) => {
  try {
    const result = await backupDeployService.pollGithubToken();
    res.json(result);
  } catch (err) {
    res.status(500).json({ status: 'error', error: (err as Error).message });
  }
});

authRouter.post('/backup-deploy/github/token', async (req: Request, res: Response) => {
  try {
    const { token } = req.body || {};
    if (!token) return res.status(400).json({ error: 'Token do GitHub Backup não informado.' });
    const result = await backupDeployService.saveGithubToken(String(token));
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

authRouter.post('/backup-deploy/github/logout', async (_req: Request, res: Response) => {
  try {
    await backupDeployService.logoutGithub();
    res.json({ success: true, message: 'GitHub Backup desconectado com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

authRouter.post('/backup-deploy/vercel/device/start', async (_req: Request, res: Response) => {
  try {
    const data = await backupDeployService.startVercelDeviceFlow();
    res.json({
      success: true,
      userCode: data.userCode,
      verificationUri: data.verificationUri,
      verificationUriComplete: data.verificationUriComplete,
      interval: data.interval
    });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

authRouter.get('/backup-deploy/vercel/device/poll', async (_req: Request, res: Response) => {
  try {
    const result = await backupDeployService.pollVercelToken();
    res.json(result);
  } catch (err) {
    res.status(500).json({ status: 'error', error: (err as Error).message });
  }
});

authRouter.post('/backup-deploy/vercel/token', async (req: Request, res: Response) => {
  try {
    const { token, teamId } = req.body || {};
    if (!token) return res.status(400).json({ error: 'Token da Vercel Backup não informado.' });
    const result = await backupDeployService.saveVercelToken(
      String(token),
      teamId ? String(teamId) : undefined
    );
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

authRouter.post('/backup-deploy/vercel/logout', async (_req: Request, res: Response) => {
  try {
    await backupDeployService.logoutVercel();
    res.json({ success: true, message: 'Vercel Backup desconectada com sucesso.' });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

authRouter.post('/backup-deploy/provision', async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const result = await backupDeployService.provisionProject({
      sourceRepo: String(body.sourceRepo || ''),
      projectName: body.projectName ? String(body.projectName) : undefined,
      branch: body.branch ? String(body.branch) : undefined,
      installSyncWorkflow:
        body.installSyncWorkflow !== undefined ? Boolean(body.installSyncWorkflow) : true,
      copyEnvFromPrimaryVercel:
        body.copyEnvFromPrimaryVercel !== undefined ? Boolean(body.copyEnvFromPrimaryVercel) : true,
      primaryVercelProjectName: body.primaryVercelProjectName
        ? String(body.primaryVercelProjectName)
        : undefined,
      removePrimaryVercelProject: Boolean(body.removePrimaryVercelProject),
      envVars:
        body.envVars && typeof body.envVars === 'object'
          ? (body.envVars as Record<string, string>)
          : undefined
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

