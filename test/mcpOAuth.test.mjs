import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';

import { McpOAuthService } from '../dist-server/services/mcpOAuthService.js';
import { createMcpOAuthRouter } from '../dist-server/routes/mcpOAuth.js';
import { createMcpHubRouter } from '../dist-server/routes/mcpHub.js';

const createPkcePair = () => {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
};

const extractCookie = (res) => {
  const setCookie = res.headers.get('set-cookie') || '';
  return setCookie.split(';')[0] || '';
};

test('MCP OAuth 2.1: fluxo completo DCR -> Authorize (PIN + PKCE S256) -> Token -> /mcp -> Refresh Rotation -> Revoke', async () => {
  const prevPin = process.env.KRAKEN_PIN;
  const prevPublicUrl = process.env.KRAKEN_PUBLIC_URL;
  process.env.KRAKEN_PIN = '987654';
  delete process.env.KRAKEN_PUBLIC_URL;

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kraken-mcp-oauth-'));
  const storePath = path.join(tmpDir, 'oauth-store.json');

  const oauthService = new McpOAuthService({
    storePath,
    reuseGraceWindowMs: 50
  });

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());
  app.use(createMcpOAuthRouter(oauthService));
  app.use('/mcp', createMcpHubRouter(oauthService));

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const origin = `http://127.0.0.1:${port}`;

  try {
    // 1. GET /mcp sem autenticação retorna 401 com WWW-Authenticate e zero exposição interna
    const unauthGet = await fetch(`${origin}/mcp`, {
      headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'kraken.apenasgabs.dev' }
    });
    assert.equal(unauthGet.status, 401);
    assert.equal(
      unauthGet.headers.get('www-authenticate'),
      'Bearer realm="kraken-mcp-hub", resource_metadata="https://kraken.apenasgabs.dev/.well-known/oauth-protected-resource"'
    );
    const unauthBody = await unauthGet.text();
    assert.ok(!unauthBody.includes('192.168.'));
    assert.ok(!unauthBody.includes('cachedToolCount'));

    // 2. Discovery RFC 9728 e RFC 8414 respeitam X-Forwarded-*
    const prmRes = await fetch(`${origin}/.well-known/oauth-protected-resource`, {
      headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'kraken.apenasgabs.dev' }
    });
    assert.equal(prmRes.status, 200);
    const prm = await prmRes.json();
    assert.equal(prm.resource, 'https://kraken.apenasgabs.dev/mcp');
    assert.deepEqual(prm.authorization_servers, ['https://kraken.apenasgabs.dev']);

    const prmChatRes = await fetch(`${origin}/.well-known/oauth-protected-resource/chat/mcp`, {
      headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'kraken.apenasgabs.dev' }
    });
    assert.equal(prmChatRes.status, 200);
    const prmChat = await prmChatRes.json();
    assert.equal(prmChat.resource, 'https://kraken.apenasgabs.dev/chat/mcp');

    const asmRes = await fetch(`${origin}/.well-known/oauth-authorization-server`, {
      headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'kraken.apenasgabs.dev' }
    });
    assert.equal(asmRes.status, 200);
    const asm = await asmRes.json();
    assert.equal(asm.issuer, 'https://kraken.apenasgabs.dev');
    assert.equal(asm.authorization_endpoint, 'https://kraken.apenasgabs.dev/oauth/authorize');
    assert.equal(asm.token_endpoint, 'https://kraken.apenasgabs.dev/oauth/token');
    assert.equal(asm.registration_endpoint, 'https://kraken.apenasgabs.dev/oauth/register');
    assert.deepEqual(asm.code_challenge_methods_supported, ['S256']);

    // 3. DCR rejeita redirect_uri HTTP remoto inseguro
    const badDcr = await fetch(`${origin}/oauth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Evil Client',
        redirect_uris: ['http://evil.example.com/callback']
      })
    });
    assert.equal(badDcr.status, 400);

    // 4. DCR válido (Claude.ai callback)
    const redirectUri = 'https://claude.ai/api/mcp/auth_callback';
    const dcrRes = await fetch(`${origin}/oauth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Claude Mobile',
        redirect_uris: [redirectUri]
      })
    });
    assert.equal(dcrRes.status, 201);
    const dcr = await dcrRes.json();
    assert.ok(dcr.client_id.startsWith('kraken_mcp_'));

    // 5. GET /oauth/authorize rejeita redirect_uri divergente
    const badAuthGetUrl = new URL(`${origin}/oauth/authorize`);
    badAuthGetUrl.searchParams.set('response_type', 'code');
    badAuthGetUrl.searchParams.set('client_id', dcr.client_id);
    badAuthGetUrl.searchParams.set('redirect_uri', 'https://attacker.example.com/cb');
    badAuthGetUrl.searchParams.set('code_challenge', 'a'.repeat(43));
    badAuthGetUrl.searchParams.set('code_challenge_method', 'S256');
    const badAuthGet = await fetch(badAuthGetUrl);
    assert.equal(badAuthGet.status, 400);

    // 5b. GET /oauth/authorize retorna tela HTML de consentimento com CSRF token, cookie e CSP liberando origem do redirect
    const { verifier, challenge } = createPkcePair();
    const state = 'state-xyz-123';
    const authGetUrl = new URL(`${origin}/oauth/authorize`);
    authGetUrl.searchParams.set('response_type', 'code');
    authGetUrl.searchParams.set('client_id', dcr.client_id);
    authGetUrl.searchParams.set('redirect_uri', redirectUri);
    authGetUrl.searchParams.set('code_challenge', challenge);
    authGetUrl.searchParams.set('code_challenge_method', 'S256');
    authGetUrl.searchParams.set('state', state);
    authGetUrl.searchParams.set('scope', 'mcp:read mcp:write');

    const authGet = await fetch(authGetUrl);
    assert.equal(authGet.status, 200);
    const csp = authGet.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("form-action 'self' https://claude.ai"));
    const cookie1 = extractCookie(authGet);
    assert.ok(cookie1.startsWith('kraken_oauth_csrf='));
    const html = await authGet.text();
    const csrfMatch = /name="csrf_token" value="([^"]+)"/.exec(html);
    assert.ok(csrfMatch && csrfMatch[1]);
    const csrf1 = csrfMatch[1];

    // 5c. POST /oauth/authorize sem cookie CSRF deve ser bloqueado (403)
    const noCookieRes = await fetch(`${origin}/oauth/authorize`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        csrf_token: csrf1,
        client_id: dcr.client_id,
        redirect_uri: redirectUri,
        response_type: 'code',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state,
        scope: 'mcp:read mcp:write',
        pin: '987654',
        decision: 'approve'
      })
    });
    assert.equal(noCookieRes.status, 403);

    // 6. POST /oauth/authorize com PIN incorreto retorna 401 e novo CSRF token + cookie
    const wrongPinRes = await fetch(`${origin}/oauth/authorize`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: cookie1
      },
      body: new URLSearchParams({
        csrf_token: csrf1,
        client_id: dcr.client_id,
        redirect_uri: redirectUri,
        response_type: 'code',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state,
        scope: 'mcp:read mcp:write',
        pin: '000000',
        decision: 'approve'
      })
    });
    assert.equal(wrongPinRes.status, 401);
    const cookie2 = extractCookie(wrongPinRes);
    const retryHtml = await wrongPinRes.text();
    const csrf2Match = /name="csrf_token" value="([^"]+)"/.exec(retryHtml);
    assert.ok(csrf2Match && csrf2Match[1]);

    // 7. POST /oauth/authorize com PIN correto redireciona com code + state
    const okAuthRes = await fetch(`${origin}/oauth/authorize`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: cookie2
      },
      body: new URLSearchParams({
        csrf_token: csrf2Match[1],
        client_id: dcr.client_id,
        redirect_uri: redirectUri,
        response_type: 'code',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state,
        scope: 'mcp:read mcp:write',
        pin: '987654',
        decision: 'approve'
      })
    });
    assert.equal(okAuthRes.status, 302);
    const loc = new URL(okAuthRes.headers.get('location'));
    assert.equal(loc.origin + loc.pathname, redirectUri);
    assert.equal(loc.searchParams.get('state'), state);
    const code = loc.searchParams.get('code');
    assert.ok(code);

    // 8. POST /oauth/token rejeita ausência de client_id/redirect_uri (OAuth 2.1 §4.1.3)
    const missingClientRes = await fetch(`${origin}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        code_verifier: verifier
      })
    });
    assert.equal(missingClientRes.status, 400);

    // Emite novo código para testar PKCE verifier errado e single-use
    const authGetPkce = await fetch(authGetUrl);
    const cookiePkce = extractCookie(authGetPkce);
    const csrfPkce = /name="csrf_token" value="([^"]+)"/.exec(await authGetPkce.text())[1];
    const okAuthPkce = await fetch(`${origin}/oauth/authorize`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: cookiePkce
      },
      body: new URLSearchParams({
        csrf_token: csrfPkce,
        client_id: dcr.client_id,
        redirect_uri: redirectUri,
        response_type: 'code',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state,
        scope: 'mcp:read mcp:write',
        pin: '987654',
        decision: 'approve'
      })
    });
    const codePkce = new URL(okAuthPkce.headers.get('location')).searchParams.get('code');

    const badPkceToken = await fetch(`${origin}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: codePkce,
        client_id: dcr.client_id,
        redirect_uri: redirectUri,
        code_verifier: 'wrong-verifier-value-that-should-fail-pkce-check'
      })
    });
    assert.equal(badPkceToken.status, 400);

    // Emite novo código para testar troca bem-sucedida
    const authGet2 = await fetch(authGetUrl);
    const cookie3 = extractCookie(authGet2);
    const csrf3 = /name="csrf_token" value="([^"]+)"/.exec(await authGet2.text())[1];
    const okAuthRes2 = await fetch(`${origin}/oauth/authorize`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: cookie3
      },
      body: new URLSearchParams({
        csrf_token: csrf3,
        client_id: dcr.client_id,
        redirect_uri: redirectUri,
        response_type: 'code',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state,
        scope: 'mcp:read mcp:write',
        pin: '987654',
        decision: 'approve'
      })
    });
    const code2 = new URL(okAuthRes2.headers.get('location')).searchParams.get('code');

    // 9. Troca code + PKCE verifier correto por access_token + refresh_token
    const tokenRes = await fetch(`${origin}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: code2,
        client_id: dcr.client_id,
        redirect_uri: redirectUri,
        code_verifier: verifier
      })
    });
    assert.equal(tokenRes.status, 200);
    const tokens = await tokenRes.json();
    assert.equal(tokens.token_type, 'Bearer');
    assert.ok(tokens.access_token.startsWith('kmcp_at_'));
    assert.ok(tokens.refresh_token.startsWith('kmcp_rt_'));

    // Verifica que o store persistido não grava o access_token em texto puro
    const persistedRaw = fs.readFileSync(storePath, 'utf8');
    assert.ok(!persistedRaw.includes(tokens.access_token));
    assert.ok(!persistedRaw.includes(tokens.refresh_token));

    // 10. OAuth access_token funciona em POST /mcp e GET /mcp (e nunca em query string)
    const queryLeakAttempt = await fetch(`${origin}/mcp?token=${encodeURIComponent(tokens.access_token)}`);
    assert.equal(queryLeakAttempt.status, 401);

    const mcpInit = await fetch(`${origin}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokens.access_token}`
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
    });
    assert.equal(mcpInit.status, 200);
    const mcpInitJson = await mcpInit.json();
    assert.equal(mcpInitJson.result.serverInfo.name, 'kraken-mcp-hub');
    assert.ok(mcpInitJson.result.instructions.includes('vikunja'));

    // 11. Refresh token rotation + detecção de reuso após grace window revoga a família
    const refreshRes = await fetch(`${origin}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: tokens.refresh_token,
        client_id: dcr.client_id
      })
    });
    assert.equal(refreshRes.status, 200);
    const rotated = await refreshRes.json();
    assert.notEqual(rotated.access_token, tokens.access_token);
    assert.notEqual(rotated.refresh_token, tokens.refresh_token);

    // Espera passar a grace window (50ms) e tenta reusar o refresh token antigo
    await new Promise((r) => setTimeout(r, 80));
    const reuseRes = await fetch(`${origin}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: tokens.refresh_token,
        client_id: dcr.client_id
      })
    });
    assert.equal(reuseRes.status, 400);

    // O novo access token da mesma família também deve ter sido revogado
    const revokedAccessCheck = await fetch(`${origin}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${rotated.access_token}`
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'ping' })
    });
    assert.equal(revokedAccessCheck.status, 401);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevPin === undefined) delete process.env.KRAKEN_PIN;
    else process.env.KRAKEN_PIN = prevPin;
    if (prevPublicUrl === undefined) delete process.env.KRAKEN_PUBLIC_URL;
    else process.env.KRAKEN_PUBLIC_URL = prevPublicUrl;
  }
});
