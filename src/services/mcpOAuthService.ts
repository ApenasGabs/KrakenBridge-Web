import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface OAuthClientRecord {
  clientId: string;
  clientName: string;
  redirectUris: string[];
  grantTypes: string[];
  responseTypes: string[];
  tokenEndpointAuthMethod: string;
  createdAt: number;
}

export interface OAuthAuthCodeRecord {
  code: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
  scope: string;
  resource?: string;
  expiresAt: number;
  used: boolean;
}

export interface OAuthAccessTokenRecord {
  tokenHash: string;
  clientId: string;
  scope: string;
  resource?: string;
  familyId: string;
  expiresAt: number;
  createdAt: number;
}

export interface OAuthRefreshTokenRecord {
  tokenHash: string;
  clientId: string;
  scope: string;
  resource?: string;
  familyId: string;
  expiresAt: number;
  createdAt: number;
  rotatedAt?: number;
  revoked?: boolean;
}

interface PersistedOAuthStore {
  version: 1;
  clients: Record<string, OAuthClientRecord>;
  accessTokens: Record<string, OAuthAccessTokenRecord>;
  refreshTokens: Record<string, OAuthRefreshTokenRecord>;
  revokedFamilies: Record<string, number>;
}

export interface McpOAuthServiceOptions {
  storePath?: string;
  accessTokenTtlMs?: number;
  refreshTokenTtlMs?: number;
  authCodeTtlMs?: number;
  reuseGraceWindowMs?: number;
}

export interface RegisterClientInput {
  client_name?: string;
  redirect_uris?: unknown;
  grant_types?: unknown;
  response_types?: unknown;
  token_endpoint_auth_method?: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token: string;
  scope: string;
}

const DEFAULT_STORE_PATH = '/DATA/AppData/dev-workspace/mcp-oauth-store.json';
const DEFAULT_ACCESS_TOKEN_TTL_MS = 60 * 60 * 1000; // 1h
const DEFAULT_REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30d
const DEFAULT_AUTH_CODE_TTL_MS = 5 * 60 * 1000; // 5m
const DEFAULT_REUSE_GRACE_WINDOW_MS = 15 * 1000; // 15s
const MAX_CLIENTS = 100;
const CSRF_TTL_MS = 10 * 60 * 1000; // 10m

const sha256Hex = (value: string): string =>
  crypto.createHash('sha256').update(value, 'utf8').digest('hex');

const sha256Base64Url = (value: string): string =>
  crypto.createHash('sha256').update(value, 'utf8').digest('base64url');

const timingSafeStringEqual = (a: string, b: string): boolean => {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
};

export const isValidRedirectUri = (rawUri: string): boolean => {
  try {
    const parsed = new URL(rawUri);
    if (parsed.hash) return false;
    if (parsed.protocol === 'https:') {
      return Boolean(parsed.hostname);
    }
    if (parsed.protocol === 'http:') {
      return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]';
    }
    return false;
  } catch {
    return false;
  }
};

/**
 * Correspondência exata de redirect_uri conforme RFC 9700, permitindo apenas variação
 * de porta efêmera em callbacks nativos localhost / 127.0.0.1 (RFC 8252).
 */
export const matchesRegisteredRedirectUri = (requested: string, registeredList: string[]): boolean => {
  if (registeredList.includes(requested)) return true;

  let reqUrl: URL;
  try {
    reqUrl = new URL(requested);
  } catch {
    return false;
  }

  const isLoopback =
    reqUrl.protocol === 'http:' &&
    (reqUrl.hostname === 'localhost' || reqUrl.hostname === '127.0.0.1' || reqUrl.hostname === '[::1]');

  if (!isLoopback) return false;

  for (const reg of registeredList) {
    try {
      const regUrl = new URL(reg);
      if (
        regUrl.protocol === reqUrl.protocol &&
        regUrl.hostname === reqUrl.hostname &&
        regUrl.pathname === reqUrl.pathname &&
        regUrl.search === reqUrl.search
      ) {
        return true;
      }
    } catch {
      continue;
    }
  }

  return false;
};

export class OAuthError extends Error {
  public readonly oauthError: string;
  public readonly statusCode: number;

  constructor(oauthError: string, message: string, statusCode = 400) {
    super(message);
    this.name = 'OAuthError';
    this.oauthError = oauthError;
    this.statusCode = statusCode;
  }
}

export class McpOAuthService {
  private readonly storePath: string;
  private readonly accessTokenTtlMs: number;
  private readonly refreshTokenTtlMs: number;
  private readonly authCodeTtlMs: number;
  private readonly reuseGraceWindowMs: number;

  private store: PersistedOAuthStore;
  private authCodes = new Map<string, OAuthAuthCodeRecord>();
  private csrfTokens = new Map<string, number>();

  constructor(options?: McpOAuthServiceOptions) {
    this.storePath = options?.storePath || process.env.MCP_OAUTH_STORE_PATH || DEFAULT_STORE_PATH;
    this.accessTokenTtlMs = options?.accessTokenTtlMs ?? DEFAULT_ACCESS_TOKEN_TTL_MS;
    this.refreshTokenTtlMs = options?.refreshTokenTtlMs ?? DEFAULT_REFRESH_TOKEN_TTL_MS;
    this.authCodeTtlMs = options?.authCodeTtlMs ?? DEFAULT_AUTH_CODE_TTL_MS;
    this.reuseGraceWindowMs = options?.reuseGraceWindowMs ?? DEFAULT_REUSE_GRACE_WINDOW_MS;
    this.store = this.loadStore();
  }

  private emptyStore(): PersistedOAuthStore {
    return {
      version: 1,
      clients: {},
      accessTokens: {},
      refreshTokens: {},
      revokedFamilies: {}
    };
  }

  private loadStore(): PersistedOAuthStore {
    try {
      if (fs.existsSync(this.storePath)) {
        const raw = fs.readFileSync(this.storePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<PersistedOAuthStore>;
        return {
          version: 1,
          clients: parsed.clients && typeof parsed.clients === 'object' ? parsed.clients : {},
          accessTokens: parsed.accessTokens && typeof parsed.accessTokens === 'object' ? parsed.accessTokens : {},
          refreshTokens: parsed.refreshTokens && typeof parsed.refreshTokens === 'object' ? parsed.refreshTokens : {},
          revokedFamilies:
            parsed.revokedFamilies && typeof parsed.revokedFamilies === 'object' ? parsed.revokedFamilies : {}
        };
      }
    } catch (err) {
      console.warn('[McpOAuthService] Falha ao carregar store OAuth, iniciando vazio:', (err as Error).message);
    }
    return this.emptyStore();
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [hash, rec] of Object.entries(this.store.accessTokens)) {
      if (rec.expiresAt <= now) {
        delete this.store.accessTokens[hash];
      }
    }
    for (const [hash, rec] of Object.entries(this.store.refreshTokens)) {
      if (rec.expiresAt <= now) {
        delete this.store.refreshTokens[hash];
      }
    }
    for (const [familyId, expiresAt] of Object.entries(this.store.revokedFamilies)) {
      if (expiresAt <= now) {
        delete this.store.revokedFamilies[familyId];
      }
    }
    for (const [code, rec] of this.authCodes.entries()) {
      if (rec.expiresAt <= now || rec.used) {
        this.authCodes.delete(code);
      }
    }
    for (const [token, expiresAt] of this.csrfTokens.entries()) {
      if (expiresAt <= now) {
        this.csrfTokens.delete(token);
      }
    }
  }

  private persistStore(): void {
    this.pruneExpired();
    try {
      const dir = path.dirname(this.storePath);
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      const tmpPath = `${this.storePath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.store, null, 2) + '\n', { mode: 0o600 });
      fs.renameSync(tmpPath, this.storePath);
    } catch (err) {
      console.warn('[McpOAuthService] Aviso: não foi possível persistir store OAuth:', (err as Error).message);
    }
  }

  public issueCsrfToken(): string {
    this.pruneExpired();
    const token = crypto.randomBytes(24).toString('base64url');
    this.csrfTokens.set(token, Date.now() + CSRF_TTL_MS);
    return token;
  }

  public consumeCsrfToken(token?: string): boolean {
    if (!token) return false;
    const expiresAt = this.csrfTokens.get(token);
    this.csrfTokens.delete(token);
    if (!expiresAt) return false;
    return expiresAt > Date.now();
  }

  public verifyPin(submittedPin?: string): boolean {
    const configuredPin = (process.env.KRAKEN_PIN || '').trim();
    if (!configuredPin) return true;
    const candidate = (submittedPin || '').trim();
    if (!candidate) return false;
    return timingSafeStringEqual(candidate, configuredPin);
  }

  public registerClient(input: RegisterClientInput): OAuthClientRecord {
    const rawRedirects = Array.isArray(input.redirect_uris) ? input.redirect_uris : [];
    const redirectUris = rawRedirects
      .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
      .map((u) => u.trim());

    if (redirectUris.length === 0) {
      throw new OAuthError('invalid_redirect_uri', 'Pelo menos um redirect_uri válido é obrigatório.');
    }

    for (const uri of redirectUris) {
      if (!isValidRedirectUri(uri)) {
        throw new OAuthError(
          'invalid_redirect_uri',
          'redirect_uri inválido. Use HTTPS ou callback loopback (http://localhost / http://127.0.0.1).'
        );
      }
    }

    const clientKeys = Object.keys(this.store.clients);
    if (clientKeys.length >= MAX_CLIENTS) {
      // Remove o cliente mais antigo para evitar crescimento irrestrito
      const oldest = clientKeys
        .map((id) => this.store.clients[id])
        .sort((a, b) => a.createdAt - b.createdAt)[0];
      if (oldest) {
        delete this.store.clients[oldest.clientId];
      }
    }

    const clientName =
      typeof input.client_name === 'string' && input.client_name.trim()
        ? input.client_name.trim().slice(0, 120)
        : 'MCP OAuth Client';

    const clientId = `kraken_mcp_${crypto.randomBytes(16).toString('hex')}`;
    const record: OAuthClientRecord = {
      clientId,
      clientName,
      redirectUris,
      grantTypes: ['authorization_code', 'refresh_token'],
      responseTypes: ['code'],
      tokenEndpointAuthMethod: 'none',
      createdAt: Date.now()
    };

    this.store.clients[clientId] = record;
    this.persistStore();
    return record;
  }

  public getClient(clientId: string): OAuthClientRecord | null {
    return this.store.clients[clientId] || null;
  }

  public validateAuthorizeRequest(params: {
    clientId?: string;
    redirectUri?: string;
    responseType?: string;
    codeChallenge?: string;
    codeChallengeMethod?: string;
    scope?: string;
    resource?: string;
  }): {
    client: OAuthClientRecord;
    redirectUri: string;
    codeChallenge: string;
    scope: string;
    resource?: string;
  } {
    if (!params.clientId) {
      throw new OAuthError('invalid_request', 'Parâmetro client_id ausente.');
    }

    const client = this.getClient(params.clientId);
    if (!client) {
      throw new OAuthError('invalid_client', 'client_id desconhecido ou não registrado.');
    }

    const redirectUri = params.redirectUri || (client.redirectUris.length === 1 ? client.redirectUris[0] : '');
    if (!redirectUri || !matchesRegisteredRedirectUri(redirectUri, client.redirectUris)) {
      throw new OAuthError('invalid_redirect_uri', 'redirect_uri não corresponde ao registrado para este cliente.');
    }

    if (params.responseType !== 'code') {
      throw new OAuthError('unsupported_response_type', 'Apenas response_type=code é suportado (OAuth 2.1).');
    }

    if (!params.codeChallenge || params.codeChallenge.length < 43 || params.codeChallenge.length > 128) {
      throw new OAuthError('invalid_request', 'PKCE code_challenge obrigatório (S256).');
    }

    if (params.codeChallengeMethod !== 'S256') {
      throw new OAuthError('invalid_request', 'Apenas code_challenge_method=S256 é suportado (OAuth 2.1).');
    }

    const scope = (params.scope || 'mcp:read mcp:write').trim();

    return {
      client,
      redirectUri,
      codeChallenge: params.codeChallenge,
      scope,
      resource: params.resource?.trim() || undefined
    };
  }

  public createAuthorizationCode(input: {
    clientId: string;
    redirectUri: string;
    codeChallenge: string;
    scope: string;
    resource?: string;
  }): string {
    this.pruneExpired();
    const code = crypto.randomBytes(32).toString('base64url');
    this.authCodes.set(code, {
      code,
      clientId: input.clientId,
      redirectUri: input.redirectUri,
      codeChallenge: input.codeChallenge,
      codeChallengeMethod: 'S256',
      scope: input.scope,
      resource: input.resource,
      expiresAt: Date.now() + this.authCodeTtlMs,
      used: false
    });
    return code;
  }

  private issueTokenPair(input: {
    clientId: string;
    scope: string;
    resource?: string;
    familyId?: string;
  }): TokenResponse {
    const now = Date.now();
    const familyId = input.familyId || crypto.randomUUID();
    const accessToken = `kmcp_at_${crypto.randomBytes(32).toString('base64url')}`;
    const refreshToken = `kmcp_rt_${crypto.randomBytes(32).toString('base64url')}`;

    const accessHash = sha256Hex(accessToken);
    const refreshHash = sha256Hex(refreshToken);

    this.store.accessTokens[accessHash] = {
      tokenHash: accessHash,
      clientId: input.clientId,
      scope: input.scope,
      resource: input.resource,
      familyId,
      expiresAt: now + this.accessTokenTtlMs,
      createdAt: now
    };

    this.store.refreshTokens[refreshHash] = {
      tokenHash: refreshHash,
      clientId: input.clientId,
      scope: input.scope,
      resource: input.resource,
      familyId,
      expiresAt: now + this.refreshTokenTtlMs,
      createdAt: now
    };

    this.persistStore();

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: Math.floor(this.accessTokenTtlMs / 1000),
      refresh_token: refreshToken,
      scope: input.scope
    };
  }

  private revokeFamily(familyId: string): void {
    for (const [hash, rec] of Object.entries(this.store.accessTokens)) {
      if (rec.familyId === familyId) {
        delete this.store.accessTokens[hash];
      }
    }
    for (const rec of Object.values(this.store.refreshTokens)) {
      if (rec.familyId === familyId) {
        rec.revoked = true;
      }
    }
    this.store.revokedFamilies[familyId] = Date.now() + this.refreshTokenTtlMs;
    this.persistStore();
  }

  public exchangeAuthorizationCode(input: {
    code?: string;
    clientId?: string;
    redirectUri?: string;
    codeVerifier?: string;
  }): TokenResponse {
    if (!input.code || !input.codeVerifier) {
      throw new OAuthError('invalid_request', 'Parâmetros code e code_verifier são obrigatórios.');
    }

    const record = this.authCodes.get(input.code);
    if (!record) {
      throw new OAuthError('invalid_grant', 'Código de autorização inválido ou expirado.');
    }

    // Single-use: remove/marca imediatamente antes de qualquer validação adicional
    this.authCodes.delete(input.code);

    if (record.used || record.expiresAt <= Date.now()) {
      throw new OAuthError('invalid_grant', 'Código de autorização já utilizado ou expirado.');
    }

    if (!input.clientId || input.clientId !== record.clientId) {
      throw new OAuthError('invalid_grant', 'client_id ausente ou não corresponde ao código emitido.');
    }

    if (!input.redirectUri || input.redirectUri !== record.redirectUri) {
      throw new OAuthError('invalid_grant', 'redirect_uri ausente ou não corresponde ao código emitido.');
    }

    const computedChallenge = sha256Base64Url(input.codeVerifier);
    if (!timingSafeStringEqual(computedChallenge, record.codeChallenge)) {
      throw new OAuthError('invalid_grant', 'Falha na verificação PKCE (code_verifier inválido).');
    }

    return this.issueTokenPair({
      clientId: record.clientId,
      scope: record.scope,
      resource: record.resource
    });
  }

  public exchangeRefreshToken(input: {
    refreshToken?: string;
    clientId?: string;
  }): TokenResponse {
    if (!input.refreshToken) {
      throw new OAuthError('invalid_request', 'Parâmetro refresh_token é obrigatório.');
    }

    const hash = sha256Hex(input.refreshToken);
    const record = this.store.refreshTokens[hash];
    const now = Date.now();

    if (!record || record.expiresAt <= now) {
      throw new OAuthError('invalid_grant', 'refresh_token inválido ou expirado.');
    }

    if (input.clientId && input.clientId !== record.clientId) {
      throw new OAuthError('invalid_grant', 'client_id não corresponde ao refresh_token.');
    }

    if (record.revoked || this.store.revokedFamilies[record.familyId]) {
      this.revokeFamily(record.familyId);
      throw new OAuthError('invalid_grant', 'refresh_token revogado.');
    }

    // Detecção de reuso com grace window (15s) para evitar falso-positivo em retries de rede
    if (record.rotatedAt) {
      if (now - record.rotatedAt > this.reuseGraceWindowMs) {
        this.revokeFamily(record.familyId);
      }
      throw new OAuthError('invalid_grant', 'refresh_token já foi rotacionado.');
    }

    record.rotatedAt = now;
    return this.issueTokenPair({
      clientId: record.clientId,
      scope: record.scope,
      resource: record.resource,
      familyId: record.familyId
    });
  }

  public verifyAccessToken(token?: string): OAuthAccessTokenRecord | null {
    if (!token || !token.startsWith('kmcp_at_')) return null;
    const hash = sha256Hex(token);
    const record = this.store.accessTokens[hash];
    if (!record) return null;
    if (record.expiresAt <= Date.now() || this.store.revokedFamilies[record.familyId]) {
      delete this.store.accessTokens[hash];
      return null;
    }
    return record;
  }

  public revokeToken(token?: string): boolean {
    if (!token) return false;
    const hash = sha256Hex(token);
    const accessRec = this.store.accessTokens[hash];
    if (accessRec) {
      delete this.store.accessTokens[hash];
      this.persistStore();
      return true;
    }
    const refreshRec = this.store.refreshTokens[hash];
    if (refreshRec) {
      this.revokeFamily(refreshRec.familyId);
      return true;
    }
    return false;
  }
}

export const mcpOAuthService = new McpOAuthService();
