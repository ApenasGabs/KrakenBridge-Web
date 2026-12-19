import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'kraken-token-'));
process.env.DATA_DIR = dir;
delete process.env.PAPERCLIP_API_TOKEN;
const { getPaperclipApiToken, verifyPaperclipAgentToken } = await import('../dist-server/utils/paperclipToken.js');
after(() => fs.rm(dir, { recursive: true, force: true }));

test('token ausente gera aviso claro no log, uma vez', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  assert.equal(getPaperclipApiToken(), '');
  assert.equal(getPaperclipApiToken(), '');
  assert.equal(warn.mock.callCount(), 1);
});

test('token lido do arquivo privado em DATA_DIR a cada chamada, sem reiniciar o servidor', async () => {
  await fs.writeFile(path.join(dir, 'paperclip_token'), 'primeiro\n');
  assert.equal(getPaperclipApiToken(), 'primeiro');
  await fs.writeFile(path.join(dir, 'paperclip_token'), 'segundo\n');
  assert.equal(getPaperclipApiToken(), 'segundo');
});

test('PAPERCLIP_API_TOKEN tem precedência', () => {
  process.env.PAPERCLIP_API_TOKEN = 'do-ambiente';
  assert.equal(getPaperclipApiToken(), 'do-ambiente');
  delete process.env.PAPERCLIP_API_TOKEN;
});

test('nenhum token do Paperclip fixo no código', async () => {
  const files = await fs.readdir('src', { recursive: true });
  for (const file of files.filter((f) => f.endsWith('.ts') || f.endsWith('.cjs'))) {
    assert.doesNotMatch(await fs.readFile(path.join('src', file), 'utf8'), /pcp_[0-9a-f]{20,}/, file);
  }
});

test('verifyPaperclipAgentToken valida token configurado, token de agente via /api/agents/me e rejeita inválidos', async () => {
  const origFetch = globalThis.fetch;
  try {
    // Token vazio -> false
    assert.equal(await verifyPaperclipAgentToken('', { configuredToken: 'secret-op' }), false);

    // Token do operador -> true sem precisar de rede
    assert.equal(await verifyPaperclipAgentToken('secret-op', { configuredToken: 'secret-op' }), true);

    // Token de agente válido da mesma empresa -> true
    globalThis.fetch = async (url, opts) => {
      assert.equal(String(url), 'http://mock-paperclip/api/agents/me');
      assert.equal(opts.headers.Authorization, 'Bearer agent-ok');
      return { ok: true, json: async () => ({ id: 'ag-1', companyId: 'comp-1', status: 'idle' }) };
    };
    assert.equal(
      await verifyPaperclipAgentToken('agent-ok', { paperclipUrl: 'http://mock-paperclip', companyId: 'comp-1', configuredToken: 'other' }),
      true
    );

    // Token de outra empresa -> false
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ id: 'ag-2', companyId: 'comp-other', status: 'idle' }) });
    assert.equal(
      await verifyPaperclipAgentToken('agent-other', { paperclipUrl: 'http://mock-paperclip', companyId: 'comp-1', configuredToken: 'other' }),
      false
    );

    // Token rejeitado (401) -> false
    globalThis.fetch = async () => ({ ok: false, status: 401, json: async () => ({}) });
    assert.equal(
      await verifyPaperclipAgentToken('agent-bad', { paperclipUrl: 'http://mock-paperclip', companyId: 'comp-1', configuredToken: 'other' }),
      false
    );

    // Agente terminated -> false
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ id: 'ag-3', companyId: 'comp-1', status: 'terminated' }) });
    assert.equal(
      await verifyPaperclipAgentToken('agent-term', { paperclipUrl: 'http://mock-paperclip', companyId: 'comp-1', configuredToken: 'other' }),
      false
    );

    // Resposta sem id -> false
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ companyId: 'comp-1', status: 'idle' }) });
    assert.equal(
      await verifyPaperclipAgentToken('agent-noid', { paperclipUrl: 'http://mock-paperclip', companyId: 'comp-1', configuredToken: 'other' }),
      false
    );

    // Erro de rede / timeout -> false
    globalThis.fetch = async () => { throw new Error('network timeout'); };
    assert.equal(
      await verifyPaperclipAgentToken('agent-err', { paperclipUrl: 'http://mock-paperclip', companyId: 'comp-1', configuredToken: 'other' }),
      false
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});
