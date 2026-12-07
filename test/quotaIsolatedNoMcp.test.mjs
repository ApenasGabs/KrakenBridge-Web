import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kraken-quota-nomcp-'));
const activeTokenPath = path.join(tmpDir, 'active-antigravity-oauth-token');

process.env.DATA_DIR = tmpDir;
process.env.AGY_TOKEN_PATH = activeTokenPath;
process.env.QUOTA_REFRESH_INTERVAL_MS = '300000';

const makeFakeJwt = (email) => {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ email, name: 'Test User' })).toString('base64url');
  return `${header}.${payload}.sig`;
};

const activeTokenRaw = JSON.stringify({ id_token: makeFakeJwt('active@example.com'), access_token: 'tok-active' });
await fs.writeFile(activeTokenPath, activeTokenRaw, { encoding: 'utf8', mode: 0o600 });

const { accountService } = await import('../dist-server/services/accountService.js');
const { quotaService } = await import('../dist-server/services/quotaService.js');

describe('QuotaService Isolated HOME without MCPs (#246)', () => {
  after(async () => {
    quotaService.stopAutoRefresh();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  test('prepareQuotaHome cria HOME efêmero sem symlinks de MCP e com mcp_config.json vazio para conta salva', async () => {
    const savedTokenRaw = JSON.stringify({ id_token: makeFakeJwt('saved@example.com'), access_token: 'tok-saved' });
    await fs.mkdir(path.join(tmpDir, 'accounts'), { recursive: true });
    await fs.writeFile(
      path.join(tmpDir, 'accounts', 'saved_example.com.json'),
      JSON.stringify({
        email: 'saved@example.com',
        name: 'Saved User',
        picture: null,
        expiry: null,
        updatedAt: new Date().toISOString(),
        raw: savedTokenRaw,
      }),
      'utf8'
    );

    const quotaHome = await accountService.prepareQuotaHome('saved@example.com');
    try {
      assert.ok(quotaHome.startsWith(path.join(os.tmpdir(), 'kraken-quota-home-saved_example.com-')));

      // Garante que todos os pontos de configuração MCP estejam explicitamente vazios
      for (const relPath of [
        '.gemini/antigravity-cli/mcp_config.json',
        '.gemini/mcp_config.json',
        '.gemini/config/mcp_config.json',
      ]) {
        const content = await fs.readFile(path.join(quotaHome, relPath), 'utf8');
        assert.deepEqual(JSON.parse(content), { mcpServers: {} }, `${relPath} deve ter mcpServers vazio`);
      }

      // Garante que .gemini/config é um diretório real e NÃO um symlink para /root/.gemini/config
      const configStat = await fs.lstat(path.join(quotaHome, '.gemini', 'config'));
      assert.equal(configStat.isSymbolicLink(), false, '.gemini/config não pode ser symlink');
      assert.equal(configStat.isDirectory(), true);

      // Garante que o token copiado é o da conta específica e com permissão restrita 0600
      const tokenFile = path.join(quotaHome, '.gemini', 'antigravity-cli', 'antigravity-oauth-token');
      const writtenToken = await fs.readFile(tokenFile, 'utf8');
      assert.equal(writtenToken, savedTokenRaw);
      const tokenStat = await fs.stat(tokenFile);
      assert.equal(tokenStat.mode & 0o777, 0o600);
    } finally {
      await fs.rm(quotaHome, { recursive: true, force: true });
    }
  });

  test('prepareQuotaHome sem email usa token ativo e mantém MCPs desabilitados', async () => {
    const quotaHome = await accountService.prepareQuotaHome();
    try {
      assert.ok(quotaHome.startsWith(path.join(os.tmpdir(), 'kraken-quota-home-_active-')));

      const tokenFile = path.join(quotaHome, '.gemini', 'antigravity-cli', 'antigravity-oauth-token');
      const writtenToken = await fs.readFile(tokenFile, 'utf8');
      assert.equal(writtenToken, activeTokenRaw);

      const mcpCfg = JSON.parse(
        await fs.readFile(path.join(quotaHome, '.gemini', 'antigravity-cli', 'mcp_config.json'), 'utf8')
      );
      assert.deepEqual(mcpCfg, { mcpServers: {} });
    } finally {
      await fs.rm(quotaHome, { recursive: true, force: true });
    }
  });

  test('prepareQuotaHome para email desconhecido nunca faz fallback para /root nem copia token de outra conta', async () => {
    const quotaHome = await accountService.prepareQuotaHome('unknown-other@example.com');
    try {
      assert.ok(quotaHome.startsWith(path.join(os.tmpdir(), 'kraken-quota-home-unknown-other_example.com-')));
      assert.notEqual(quotaHome, '/root');

      const tokenFile = path.join(quotaHome, '.gemini', 'antigravity-cli', 'antigravity-oauth-token');
      const exists = await fs.access(tokenFile).then(() => true).catch(() => false);
      assert.equal(exists, false, 'Não deve copiar token da conta ativa para outro email desconhecido');
    } finally {
      await fs.rm(quotaHome, { recursive: true, force: true });
    }
  });

  test('fetchLiveQuotaFromGoogle e fetchLiveQuotaForAccount invocam executeAgyUsage com quotaHome efêmero e limpam no finally', async () => {
    const origExecute = quotaService.executeAgyUsage.bind(quotaService);
    const origGetActiveEmail = accountService.getActiveEmail.bind(accountService);

    const observedHomes = [];
    const fakeUsagePayload = JSON.stringify({
      status: 'SUCCESS',
      command: {
        name: 'usage',
        data: {
          groups: [
            {
              name: 'Gemini Models',
              buckets: [
                { id: '5h', name: 'Five Hour Limit Remaining', window: '5h', remaining_fraction: 0.9 },
                { id: 'weekly', name: 'Weekly Limit Remaining', window: 'weekly', remaining_fraction: 0.8 },
              ],
            },
          ],
        },
      },
    });

    accountService.getActiveEmail = async () => 'active@example.com';
    quotaService.executeAgyUsage = async (homeDir) => {
      observedHomes.push(homeDir);
      // Enquanto está em execução, o diretório isolado existe e tem mcpServers vazio
      const mcpCfg = JSON.parse(
        await fs.readFile(path.join(homeDir, '.gemini', 'antigravity-cli', 'mcp_config.json'), 'utf8')
      );
      assert.deepEqual(mcpCfg, { mcpServers: {} });
      return fakeUsagePayload;
    };

    try {
      const liveState = await quotaService.fetchLiveQuotaFromGoogle(true);
      assert.equal(liveState.gemini.fiveHourRemaining, 90);
      assert.equal(liveState.gemini.weeklyRemaining, 80);

      const groups = await quotaService.fetchLiveQuotaForAccount('saved@example.com', true);
      assert.equal(groups.length, 1);
      assert.equal(groups[0].buckets[0].remaining, 90);

      assert.equal(observedHomes.length, 2);
      assert.ok(observedHomes[0].startsWith(path.join(os.tmpdir(), 'kraken-quota-home-_active-')));
      assert.ok(observedHomes[1].startsWith(path.join(os.tmpdir(), 'kraken-quota-home-saved_example.com-')));

      // Após execução, ambos os diretórios temporários foram removidos no finally
      for (const h of observedHomes) {
        assert.notEqual(h, '/root', 'QuotaService nunca deve executar agy com HOME=/root');
        const stillExists = await fs.access(h).then(() => true).catch(() => false);
        assert.equal(stillExists, false, `Diretório efêmero ${h} deveria ter sido removido no finally`);
      }
    } finally {
      quotaService.executeAgyUsage = origExecute;
      accountService.getActiveEmail = origGetActiveEmail;
    }
  });
});
