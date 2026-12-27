import express, { Router, type Request, type Response } from 'express';
import { mcpOAuthService, McpOAuthService, OAuthError } from '../services/mcpOAuthService.js';

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const resolvePublicOrigin = (req: Request): string => {
  const configured = (process.env.KRAKEN_PUBLIC_URL || '').trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Fallback para headers da requisição
    }
  }

  const rawProto = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim().toLowerCase();
  const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim();
  const host = forwardedHost || req.get('host') || 'localhost:8088';
  const proto =
    rawProto === 'http' || rawProto === 'https'
      ? rawProto
      : host.includes('localhost') || host.startsWith('127.0.0.1')
        ? 'http'
        : req.protocol === 'http' || req.protocol === 'https'
          ? req.protocol
          : 'https';

  try {
    return new URL(`${proto}://${host}`).origin;
  } catch {
    return 'http://localhost:8088';
  }
};

const CSRF_COOKIE_NAME = 'kraken_oauth_csrf';

const readCookie = (req: Request, name: string): string => {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return '';
};

const buildConsentCsp = (redirectUri: string): string => {
  try {
    const redirectOrigin = new URL(redirectUri).origin;
    return `default-src 'none'; style-src 'unsafe-inline'; form-action 'self' ${redirectOrigin}; frame-ancestors 'none'`;
  } catch {
    return "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'";
  }
};

const setCsrfCookie = (req: Request, res: Response, token: string): void => {
  const isSecure = resolvePublicOrigin(req).startsWith('https://');
  const attrs = [
    `${CSRF_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/oauth/authorize',
    'Max-Age=600'
  ];
  if (isSecure) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
};

const renderConsentPage = (params: {
  clientName: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  state: string;
  scope: string;
  resource: string;
  csrfToken: string;
  requirePin: boolean;
  errorMessage?: string;
}): string => {
  const scopes = params.scope
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Autorizar acesso — Kraken MCP Hub</title>
  <style>
    :root { color-scheme: dark; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #0b1020;
      color: #e5e7eb;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      padding: 16px;
    }
    .card {
      width: 100%;
      max-width: 440px;
      background: #131a2e;
      border: 1px solid #26314f;
      border-radius: 16px;
      padding: 24px;
      box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
    }
    h1 { font-size: 1.25rem; margin: 0 0 8px; color: #f8fafc; }
    p { font-size: 0.92rem; line-height: 1.45; color: #94a3b8; margin: 0 0 16px; }
    .meta {
      background: #0d1324;
      border: 1px solid #1e2942;
      border-radius: 10px;
      padding: 12px 14px;
      margin-bottom: 16px;
      font-size: 0.85rem;
    }
    .meta strong { color: #e2e8f0; }
    .badges { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .badge {
      background: #1d2b4f;
      color: #93c5fd;
      padding: 3px 8px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    label { display: block; font-size: 0.85rem; color: #cbd5e1; margin-bottom: 6px; }
    input[type="password"] {
      width: 100%;
      box-sizing: border-box;
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid #334155;
      background: #0b1020;
      color: #f8fafc;
      font-size: 1rem;
      margin-bottom: 16px;
    }
    .error {
      background: #3b1219;
      border: 1px solid #7f1d1d;
      color: #fecaca;
      border-radius: 10px;
      padding: 10px 12px;
      font-size: 0.85rem;
      margin-bottom: 14px;
    }
    .actions { display: flex; gap: 10px; }
    button {
      flex: 1;
      padding: 11px 14px;
      border-radius: 10px;
      border: 0;
      font-size: 0.95rem;
      font-weight: 600;
      cursor: pointer;
    }
    .approve { background: #3b82f6; color: #ffffff; }
    .deny { background: #1e293b; color: #cbd5e1; }
  </style>
</head>
<body>
  <main class="card">
    <h1>Autorizar Kraken MCP Hub</h1>
    <p>O aplicativo <strong>${escapeHtml(params.clientName)}</strong> está solicitando acesso autenticado às ferramentas do Homelab (<strong>AI Memory</strong>, <strong>Anytype</strong> e <strong>Vikunja</strong>).</p>
    <div class="meta">
      <div><strong>Cliente:</strong> ${escapeHtml(params.clientName)}</div>
      <div class="badges">
        ${scopes.map((s) => `<span class="badge">${escapeHtml(s)}</span>`).join('')}
      </div>
    </div>
    ${params.errorMessage ? `<div class="error" role="alert">${escapeHtml(params.errorMessage)}</div>` : ''}
    <form method="POST" action="/oauth/authorize">
      <input type="hidden" name="csrf_token" value="${escapeHtml(params.csrfToken)}" />
      <input type="hidden" name="client_id" value="${escapeHtml(params.clientId)}" />
      <input type="hidden" name="redirect_uri" value="${escapeHtml(params.redirectUri)}" />
      <input type="hidden" name="response_type" value="code" />
      <input type="hidden" name="code_challenge" value="${escapeHtml(params.codeChallenge)}" />
      <input type="hidden" name="code_challenge_method" value="${escapeHtml(params.codeChallengeMethod)}" />
      <input type="hidden" name="state" value="${escapeHtml(params.state)}" />
      <input type="hidden" name="scope" value="${escapeHtml(params.scope)}" />
      <input type="hidden" name="resource" value="${escapeHtml(params.resource)}" />
      ${
        params.requirePin
          ? `<label for="pin">PIN de segurança do Kraken</label>
             <input id="pin" name="pin" type="password" autocomplete="current-password" inputmode="numeric" required autofocus />`
          : ''
      }
      <div class="actions">
        <button class="deny" type="submit" name="decision" value="deny" formnovalidate>Negar</button>
        <button class="approve" type="submit" name="decision" value="approve">Autorizar</button>
      </div>
    </form>
  </main>
</body>
</html>`;
};

export const createMcpOAuthRouter = (oauthService: McpOAuthService = mcpOAuthService): Router => {
  const router = Router();
  const formParser = express.urlencoded({ extended: false });

  // Rate limit simples em memória para tentativas de PIN no POST /oauth/authorize
  const pinAttempts = new Map<string, { count: number; resetAt: number }>();
  const checkPinRateLimit = (ip: string): boolean => {
    const now = Date.now();
    for (const [k, v] of pinAttempts.entries()) {
      if (v.resetAt <= now) pinAttempts.delete(k);
    }
    const rec = pinAttempts.get(ip);
    if (!rec || rec.resetAt <= now) {
      pinAttempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
      return true;
    }
    if (rec.count >= 15) return false;
    rec.count += 1;
    return true;
  };

  // RFC 9728 — Protected Resource Metadata
  const makeProtectedResourceHandler = (resourcePath: string) => (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      resource: `${origin}${resourcePath}`,
      authorization_servers: [origin],
      scopes_supported: ['mcp:read', 'mcp:write'],
      bearer_methods_supported: ['header']
    });
  };

  router.get('/.well-known/oauth-protected-resource', makeProtectedResourceHandler('/mcp'));
  router.get('/.well-known/oauth-protected-resource/mcp', makeProtectedResourceHandler('/mcp'));
  router.get('/.well-known/oauth-protected-resource/chat/mcp', makeProtectedResourceHandler('/chat/mcp'));

  // RFC 8414 — Authorization Server Metadata
  router.get('/.well-known/oauth-authorization-server', (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      issuer: origin,
      authorization_endpoint: `${origin}/oauth/authorize`,
      token_endpoint: `${origin}/oauth/token`,
      registration_endpoint: `${origin}/oauth/register`,
      revocation_endpoint: `${origin}/oauth/revoke`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: ['mcp:read', 'mcp:write']
    });
  });

  // RFC 7591 — Dynamic Client Registration
  router.post('/oauth/register', (req: Request, res: Response) => {
    try {
      const client = oauthService.registerClient(req.body || {});
      res.setHeader('Cache-Control', 'no-store');
      return res.status(201).json({
        client_id: client.clientId,
        client_name: client.clientName,
        redirect_uris: client.redirectUris,
        grant_types: client.grantTypes,
        response_types: client.responseTypes,
        token_endpoint_auth_method: client.tokenEndpointAuthMethod,
        client_id_issued_at: Math.floor(client.createdAt / 1000)
      });
    } catch (err) {
      if (err instanceof OAuthError) {
        return res.status(err.statusCode).json({
          error: err.oauthError,
          error_description: err.message
        });
      }
      return res.status(500).json({ error: 'server_error', error_description: (err as Error).message });
    }
  });

  // OAuth 2.1 Authorization Endpoint (GET — tela de consentimento)
  router.get('/oauth/authorize', (req: Request, res: Response) => {
    try {
      const validated = oauthService.validateAuthorizeRequest({
        clientId: req.query.client_id as string | undefined,
        redirectUri: req.query.redirect_uri as string | undefined,
        responseType: req.query.response_type as string | undefined,
        codeChallenge: req.query.code_challenge as string | undefined,
        codeChallengeMethod: req.query.code_challenge_method as string | undefined,
        scope: req.query.scope as string | undefined,
        resource: req.query.resource as string | undefined
      });

      const csrfToken = oauthService.issueCsrfToken();
      const requirePin = Boolean((process.env.KRAKEN_PIN || '').trim());

      setCsrfCookie(req, res, csrfToken);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Content-Security-Policy', buildConsentCsp(validated.redirectUri));
      return res.status(200).type('html').send(
        renderConsentPage({
          clientName: validated.client.clientName,
          clientId: validated.client.clientId,
          redirectUri: validated.redirectUri,
          codeChallenge: validated.codeChallenge,
          codeChallengeMethod: 'S256',
          state: (req.query.state as string | undefined) || '',
          scope: validated.scope,
          resource: validated.resource || '',
          csrfToken,
          requirePin
        })
      );
    } catch (err) {
      if (err instanceof OAuthError) {
        return res.status(err.statusCode).json({
          error: err.oauthError,
          error_description: err.message
        });
      }
      return res.status(500).json({ error: 'server_error', error_description: (err as Error).message });
    }
  });

  // OAuth 2.1 Authorization Endpoint (POST — aprovação/negação + validação de PIN)
  router.post('/oauth/authorize', formParser, (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const validated = oauthService.validateAuthorizeRequest({
        clientId: body.client_id,
        redirectUri: body.redirect_uri,
        responseType: body.response_type || 'code',
        codeChallenge: body.code_challenge,
        codeChallengeMethod: body.code_challenge_method || 'S256',
        scope: body.scope,
        resource: body.resource
      });

      const state = typeof body.state === 'string' ? body.state : '';
      const cookieCsrf = readCookie(req, CSRF_COOKIE_NAME);

      if (!cookieCsrf || cookieCsrf !== body.csrf_token || !oauthService.consumeCsrfToken(body.csrf_token)) {
        return res.status(403).json({
          error: 'invalid_request',
          error_description: 'Token CSRF inválido ou expirado. Recarregue a página de autorização.'
        });
      }

      if (body.decision === 'deny') {
        const denyUrl = new URL(validated.redirectUri);
        denyUrl.searchParams.set('error', 'access_denied');
        denyUrl.searchParams.set('error_description', 'O usuário negou a solicitação de acesso.');
        if (state) denyUrl.searchParams.set('state', state);
        return res.redirect(302, denyUrl.toString());
      }

      const clientIp = req.ip || 'unknown';
      if (!checkPinRateLimit(clientIp)) {
        return res.status(429).json({
          error: 'temporarily_unavailable',
          error_description: 'Muitas tentativas de PIN. Aguarde alguns minutos e tente novamente.'
        });
      }

      if (!oauthService.verifyPin(body.pin)) {
        const csrfToken = oauthService.issueCsrfToken();
        setCsrfCookie(req, res, csrfToken);
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('Content-Security-Policy', buildConsentCsp(validated.redirectUri));
        return res.status(401).type('html').send(
          renderConsentPage({
            clientName: validated.client.clientName,
            clientId: validated.client.clientId,
            redirectUri: validated.redirectUri,
            codeChallenge: validated.codeChallenge,
            codeChallengeMethod: 'S256',
            state,
            scope: validated.scope,
            resource: validated.resource || '',
            csrfToken,
            requirePin: true,
            errorMessage: 'PIN incorreto. Tente novamente.'
          })
        );
      }

      const code = oauthService.createAuthorizationCode({
        clientId: validated.client.clientId,
        redirectUri: validated.redirectUri,
        codeChallenge: validated.codeChallenge,
        scope: validated.scope,
        resource: validated.resource
      });

      const callbackUrl = new URL(validated.redirectUri);
      callbackUrl.searchParams.set('code', code);
      if (state) callbackUrl.searchParams.set('state', state);

      res.setHeader('Cache-Control', 'no-store');
      return res.redirect(302, callbackUrl.toString());
    } catch (err) {
      if (err instanceof OAuthError) {
        return res.status(err.statusCode).json({
          error: err.oauthError,
          error_description: err.message
        });
      }
      return res.status(500).json({ error: 'server_error', error_description: (err as Error).message });
    }
  });

  // OAuth 2.1 Token Endpoint (authorization_code + refresh_token)
  router.post('/oauth/token', formParser, (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');

    try {
      const body = req.body || {};
      const grantType = body.grant_type;

      if (grantType === 'authorization_code') {
        const tokens = oauthService.exchangeAuthorizationCode({
          code: body.code,
          clientId: body.client_id,
          redirectUri: body.redirect_uri,
          codeVerifier: body.code_verifier
        });
        return res.status(200).json(tokens);
      }

      if (grantType === 'refresh_token') {
        const tokens = oauthService.exchangeRefreshToken({
          refreshToken: body.refresh_token,
          clientId: body.client_id
        });
        return res.status(200).json(tokens);
      }

      return res.status(400).json({
        error: 'unsupported_grant_type',
        error_description: 'Apenas authorization_code e refresh_token são suportados.'
      });
    } catch (err) {
      if (err instanceof OAuthError) {
        return res.status(err.statusCode).json({
          error: err.oauthError,
          error_description: err.message
        });
      }
      return res.status(500).json({ error: 'server_error', error_description: (err as Error).message });
    }
  });

  // RFC 7009 — Token Revocation
  router.post('/oauth/revoke', formParser, (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const token = req.body?.token;
    oauthService.revokeToken(typeof token === 'string' ? token : undefined);
    return res.status(200).json({ revoked: true });
  });

  return router;
};

export const mcpOAuthRouter = createMcpOAuthRouter();
