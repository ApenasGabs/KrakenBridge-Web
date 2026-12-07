import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import type { JwtPayload, AccountInfo, SavedAccount } from '../types/account.js';

function getDataDir(): string {
  return process.env.DATA_DIR || path.resolve('data');
}

function getAccountsDir(): string {
  return path.join(getDataDir(), 'accounts');
}
const getTokenPath = (): string => process.env.AGY_TOKEN_PATH || '/root/.gemini/antigravity-cli/antigravity-oauth-token';

function sanitizeEmail(email?: string | null): string {
  return (email || 'unknown').toLowerCase().replace(/[^a-z0-9._-]/g, '_');
}

export function parseJwtPayload(tokenStr?: string | null): JwtPayload | null {
  if (!tokenStr) return null;
  try {
    const parts = tokenStr.split('.');
    if (parts.length >= 2) {
      const payloadBase64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const json = Buffer.from(payloadBase64, 'base64').toString('utf8');
      return JSON.parse(json) as JwtPayload;
    }
  } catch (e) {}
  return null;
}

export interface StoredAccountRecord {
  email: string;
  name: string;
  picture: string | null;
  expiry: string | null;
  updatedAt: string;
  raw: string;
}

class AccountService {
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;
    try {
      await fs.mkdir(getAccountsDir(), { recursive: true });
      await this.discoverAndImportTokens();
    } catch (e) {
      console.warn('[AccountService] Erro ao inicializar diretório de contas:', (e as Error).message);
    }
    this.initialized = true;
  }

  /**
   * Importa automaticamente o token ativo atual e backups .bak_* existentes se houverem
   */
  async discoverAndImportTokens(): Promise<void> {
    try {
      const tokenPath = getTokenPath();
      // 1. Verificar token principal
      const existsActive = await fs.access(tokenPath).then(() => true).catch(() => false);
      if (existsActive) {
        const raw = await fs.readFile(tokenPath, 'utf8');
        await this.saveTokenData(raw, true);
      }

      // 2. Verificar backups no diretório pai do token
      const parentDir = path.dirname(tokenPath);
      const parentFiles = await fs.readdir(parentDir).catch(() => []);
      for (const file of parentFiles) {
        if (file.startsWith('antigravity-oauth-token.bak_')) {
          const filePath = path.join(parentDir, file);
          try {
            const rawBak = await fs.readFile(filePath, 'utf8');
            await this.saveTokenData(rawBak, false);
          } catch (e) {}
        }
      }
    } catch (e) {
      console.warn('[AccountService] Erro ao sincronizar tokens existentes:', (e as Error).message);
    }
  }

  extractAccountInfo(rawJson: unknown): (AccountInfo & { data?: unknown }) | null {
    try {
      const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
      if (!parsed || typeof parsed !== 'object') return null;

      let email: string | null = null;
      let name: string | null = null;
      let picture: string | null = null;

      const rec = parsed as Record<string, unknown>;

      if (typeof rec.id_token === 'string') {
        const payload = parseJwtPayload(rec.id_token);
        if (payload) {
          email = payload.email || null;
          name = payload.name || null;
          picture = payload.picture || null;
        }
      }

      const rawStr = typeof rawJson === 'string' ? rawJson : JSON.stringify(rawJson);
      if (!email) {
        const mEmail = rawStr.match(/"email"\s*:\s*"([^"]+)"/);
        if (mEmail) email = mEmail[1];
      }
      if (!name) {
        const mName = rawStr.match(/"name"\s*:\s*"([^"]+)"/);
        if (mName) name = mName[1];
      }
      if (!picture) {
        const mPic = rawStr.match(/"picture"\s*:\s*"([^"]+)"/);
        if (mPic) picture = mPic[1];
      }

      const tokenObj = rec.token as Record<string, unknown> | undefined;
      const expiry = (tokenObj?.expiry as string) || null;
      const hasToken = !!(tokenObj?.access_token || tokenObj?.refresh_token);

      return {
        email: email ? email.toLowerCase() : null,
        name: name || (email ? email.split('@')[0] : 'Usuário'),
        picture: picture || null,
        expiry,
        hasToken,
        data: parsed
      };
    } catch {
      return null;
    }
  }

  /**
   * Salva os dados de uma conta no store de múltiplas contas
   */
  async saveTokenData(rawJson: unknown, setActive = false): Promise<StoredAccountRecord | null> {
    await fs.mkdir(getAccountsDir(), { recursive: true });
    const info = this.extractAccountInfo(rawJson);
    if (!info || !info.email || !info.hasToken) return null;

    const fileName = `${sanitizeEmail(info.email)}.json`;
    const filePath = path.join(getAccountsDir(), fileName);

    const record: StoredAccountRecord = {
      email: info.email,
      name: info.name || 'Usuário',
      picture: info.picture || null,
      expiry: info.expiry || null,
      updatedAt: new Date().toISOString(),
      raw: typeof rawJson === 'string' ? rawJson : JSON.stringify(rawJson, null, 2)
    };

    await fs.writeFile(filePath, JSON.stringify(record, null, 2), 'utf8');

    if (setActive) {
      await this.writeToActiveTokenFile(record.raw);
    }

    return record;
  }

  async writeToActiveTokenFile(rawTokenJson: string): Promise<void> {
    try {
      const tokenPath = getTokenPath();
      const parentDir = path.dirname(tokenPath);
      await fs.mkdir(parentDir, { recursive: true });
      await fs.writeFile(tokenPath, rawTokenJson, { encoding: 'utf8', mode: 0o600 });
    } catch (e) {
      console.error('[AccountService] Falha ao escrever em TOKEN_PATH:', (e as Error).message);
    }
  }

  /**
   * Identifica qual email está atualmente ativo no arquivo de token configurado
   */
  async getActiveEmail(): Promise<string | null> {
    try {
      const raw = await fs.readFile(getTokenPath(), 'utf8');
      const info = this.extractAccountInfo(raw);
      return info?.email || null;
    } catch {
      return null;
    }
  }

  /**
   * Retorna lista de todas as contas conectadas
   */
  async listAccounts(): Promise<{ activeEmail: string | null; accounts: SavedAccount[] }> {
    await this.init();
    const activeEmail = await this.getActiveEmail();
    const accounts: SavedAccount[] = [];

    try {
      const files = await fs.readdir(getAccountsDir());
      for (const file of files) {
        if (!file.endsWith('.json')) continue;
        try {
          const content = await fs.readFile(path.join(getAccountsDir(), file), 'utf8');
          const parsed = JSON.parse(content) as StoredAccountRecord;
          accounts.push({
            email: parsed.email,
            name: parsed.name,
            picture: parsed.picture,
            expiry: parsed.expiry,
            updatedAt: parsed.updatedAt,
            isActive: activeEmail ? parsed.email?.toLowerCase() === activeEmail.toLowerCase() : false
          });
        } catch (e) {}
      }
    } catch (e) {
      console.warn('[AccountService] Erro ao listar contas:', (e as Error).message);
    }

    return {
      activeEmail,
      accounts: accounts.sort((a, b) => (b.isActive ? 1 : 0) - (a.isActive ? 1 : 0))
    };
  }

  /**
   * Alterna a conta ativa com 1 clique
   */
  async switchAccount(email: string): Promise<{ success: boolean; email: string; name: string; picture: string | null }> {
    await this.init();
    if (!email) throw new Error('Email da conta não informado.');

    const targetFile = path.join(getAccountsDir(), `${sanitizeEmail(email)}.json`);
    const exists = await fs.access(targetFile).then(() => true).catch(() => false);
    if (!exists) {
      throw new Error(`Conta ${email} não encontrada no armazenamento local.`);
    }

    const content = await fs.readFile(targetFile, 'utf8');
    const record = JSON.parse(content) as StoredAccountRecord;

    await this.writeToActiveTokenFile(record.raw);

    return {
      success: true,
      email: record.email,
      name: record.name,
      picture: record.picture
    };
  }

  /**
   * Remove uma conta do armazenamento
   */
  async removeAccount(email: string): Promise<{ success: boolean; wasActive: boolean }> {
    await this.init();
    if (!email) throw new Error('Email da conta não informado.');

    const targetFile = path.join(getAccountsDir(), `${sanitizeEmail(email)}.json`);
    try {
      await fs.unlink(targetFile);
    } catch (e) {}

    const activeEmail = await this.getActiveEmail();
    const wasActive = !!(activeEmail && activeEmail.toLowerCase() === email.toLowerCase());

    return {
      success: true,
      wasActive
    };
  }

  /**
   * Prepara um diretório de HOME isolado para executar o agy sob uma conta específica
   */
  async prepareAccountHome(email?: string | null): Promise<string> {
    if (!email) return process.env.HOME || '/root';

    await this.init();
    const targetFile = path.join(getAccountsDir(), `${sanitizeEmail(email)}.json`);
    const exists = await fs.access(targetFile).then(() => true).catch(() => false);
    if (!exists) {
      console.warn(`[AccountService] Conta ${email} não encontrada para isolamento, usando HOME padrão.`);
      return process.env.HOME || '/root';
    }

    try {
      const content = await fs.readFile(targetFile, 'utf8');
      const record = JSON.parse(content) as StoredAccountRecord;
      const safeDirName = sanitizeEmail(email);
      const accountHome = path.join(getDataDir(), 'account_homes', safeDirName);
      const geminiDir = path.join(accountHome, '.gemini');
      const cliDir = path.join(geminiDir, 'antigravity-cli');

      await fs.mkdir(cliDir, { recursive: true });

      // Garante que o config e skills sejam linkados ou copiados
      const sourceConfig = path.join('/root', '.gemini', 'config');
      const targetConfig = path.join(geminiDir, 'config');
      try {
        await fs.access(targetConfig);
      } catch {
        try {
          await fs.symlink(sourceConfig, targetConfig, 'junction').catch(async () => {});
        } catch {}
      }

      // Escreve o token específico desta conta
      // Garante que .config, .gitconfig e .ssh estejam acess?veis na conta isolada
      for (const item of ['.config', '.gitconfig', '.ssh']) {
        const src = path.join('/root', item);
        const dest = path.join(accountHome, item);
        try {
          await fs.access(dest);
        } catch {
          try {
            await fs.symlink(src, dest, 'junction').catch(async () => {});
          } catch {}
        }
      }

      // Escreve o token específico desta conta
      const isolatedTokenPath = path.join(cliDir, 'antigravity-oauth-token');
      await fs.writeFile(isolatedTokenPath, record.raw, { encoding: 'utf8', mode: 0o600 });

      return accountHome;
    } catch (e) {
      console.error(`[AccountService] Falha ao preparar HOME para ${email}:`, (e as Error).message);
      return process.env.HOME || '/root';
    }
  }

  /**
   * Prepara um diretório HOME mínimo, efêmero e isolado (sem servidores MCP, hooks ou symlinks de config)
   * exclusivamente para consultar cotas via `agy usage --json`.
   * O chamador é responsável por remover o diretório retornado no `finally`.
   */
  async prepareQuotaHome(email?: string | null): Promise<string> {
    const safeDirName = email ? sanitizeEmail(email) : '_active';
    const quotaHome = await fs.mkdtemp(path.join(os.tmpdir(), `kraken-quota-home-${safeDirName}-`));
    try {
      await fs.chmod(quotaHome, 0o700);
      const geminiDir = path.join(quotaHome, '.gemini');
      const cliDir = path.join(geminiDir, 'antigravity-cli');
      const configDir = path.join(geminiDir, 'config');

      await fs.mkdir(cliDir, { recursive: true, mode: 0o700 });
      await fs.mkdir(configDir, { recursive: true, mode: 0o700 });

      const emptyMcpConfig = '{"mcpServers":{}}\n';
      const emptySettings = '{}\n';

      await Promise.all([
        fs.writeFile(path.join(cliDir, 'mcp_config.json'), emptyMcpConfig, 'utf8'),
        fs.writeFile(path.join(geminiDir, 'mcp_config.json'), emptyMcpConfig, 'utf8'),
        fs.writeFile(path.join(configDir, 'mcp_config.json'), emptyMcpConfig, 'utf8'),
        fs.writeFile(path.join(cliDir, 'settings.json'), emptySettings, 'utf8'),
        fs.writeFile(path.join(geminiDir, 'settings.json'), emptySettings, 'utf8'),
      ]);

      let tokenRaw: string | null = null;
      try {
        if (email) {
          await this.init();
          const targetFile = path.join(getAccountsDir(), `${sanitizeEmail(email)}.json`);
          const savedContent = await fs.readFile(targetFile, 'utf8').catch(() => null);
          if (savedContent) {
            const record = JSON.parse(savedContent) as StoredAccountRecord;
            if (record?.raw) {
              tokenRaw = record.raw;
            }
          } else {
            const activeEmail = await this.getActiveEmail().catch(() => null);
            if (activeEmail && activeEmail.toLowerCase() === email.toLowerCase()) {
              tokenRaw = await fs.readFile(getTokenPath(), 'utf8').catch(() => null);
            }
          }
        } else {
          tokenRaw = await fs.readFile(getTokenPath(), 'utf8').catch(() => null);
        }
      } catch (e) {
        console.warn(`[AccountService] Falha ao ler token para quotaHome (${safeDirName}):`, (e as Error).message);
      }

      const isolatedTokenPath = path.join(cliDir, 'antigravity-oauth-token');
      if (tokenRaw) {
        await fs.writeFile(isolatedTokenPath, tokenRaw, { encoding: 'utf8', mode: 0o600 });
      }

      return quotaHome;
    } catch (err) {
      try {
        await fs.rm(quotaHome, { recursive: true, force: true });
      } catch (rmErr) {
        console.warn(`[AccountService] Falha ao limpar quotaHome parcial (${safeDirName}):`, (rmErr as Error).message);
      }
      throw err;
    }
  }
}

export const accountService = new AccountService();
