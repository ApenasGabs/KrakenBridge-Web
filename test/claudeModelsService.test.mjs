import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import {
  ANTHROPIC_API_VERSION,
  ANTHROPIC_OAUTH_BETA,
  fetchClaudeModelsFromApi
} from '../dist-server/services/claudeModelsService.js';
import {
  BOOTSTRAP_CLAUDE_MODELS,
  DEFAULT_CLAUDE_MODEL,
  resolveClaudeModelFallback
} from '../dist-server/config/models.js';

const createTempCacheFile = () =>
  path.join(os.tmpdir(), `kraken-claude-models-${randomUUID()}.json`);

const jsonResponse = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  });

describe('Descoberta dinâmica de modelos Claude (Issue #286)', () => {
  it('busca modelos paginados via OAuth com header anthropic-beta e grava cache em disco', async () => {
    const cacheFile = createTempCacheFile();
    const calls = [];

    const mockFetch = async (url, init) => {
      calls.push({ url: String(url), headers: init?.headers || {} });
      if (calls.length === 1) {
        return jsonResponse({
          data: [
            { id: 'claude-sonnet-5-6', display_name: 'Claude Sonnet 5.6' },
            { id: 'claude-opus-5-6', display_name: 'Claude Opus 5.6' }
          ],
          has_more: true,
          last_id: 'claude-opus-5-6'
        });
      }
      return jsonResponse({
        data: [
          { id: 'claude-opus-5-6', display_name: 'Claude Opus 5.6' },
          { id: 'claude-fable-5-2', display_name: 'Claude Fable 5.2' },
          { id: 'claude-haiku-5-5', display_name: 'Claude Haiku 5.5' }
        ],
        has_more: false,
        last_id: 'claude-haiku-5-5'
      });
    };

    try {
      const models = await fetchClaudeModelsFromApi({
        fetchImpl: mockFetch,
        getOAuthToken: async () => 'sk-ant-oat01-test-token-1234567890',
        getApiKey: () => null,
        cacheFile
      });

      assert.equal(calls.length, 2);
      assert.match(calls[0].url, /\/v1\/models\?limit=100$/);
      assert.match(calls[1].url, /after_id=claude-opus-5-6/);
      assert.equal(calls[0].headers['Authorization'], 'Bearer sk-ant-oat01-test-token-1234567890');
      assert.equal(calls[0].headers['anthropic-version'], ANTHROPIC_API_VERSION);
      assert.equal(calls[0].headers['anthropic-beta'], ANTHROPIC_OAUTH_BETA);

      assert.deepEqual(
        models.map((m) => m.id),
        ['claude-sonnet-5-6', 'claude-opus-5-6', 'claude-fable-5-2', 'claude-haiku-5-5']
      );
      assert.ok(models.every((m) => m.agent === 'claude'));

      const persisted = JSON.parse(await fs.readFile(cacheFile, 'utf8'));
      assert.equal(persisted.source, 'oauth');
      assert.equal(persisted.models.length, 4);
    } finally {
      await fs.rm(cacheFile, { force: true });
    }
  });

  it('faz fallback automático de OAuth (401) para ANTHROPIC_API_KEY (x-api-key)', async () => {
    const cacheFile = createTempCacheFile();
    const calls = [];

    const mockFetch = async (url, init) => {
      const headers = init?.headers || {};
      calls.push({ url: String(url), headers });
      if (headers['Authorization']) {
        return jsonResponse({ error: { type: 'authentication_error' } }, 401);
      }
      return jsonResponse({
        data: [
          { id: 'claude-sonnet-5-6', display_name: 'Claude Sonnet 5.6' },
          { id: 'claude-opus-4-8', display_name: 'Claude Opus 4.8' }
        ],
        has_more: false
      });
    };

    try {
      const models = await fetchClaudeModelsFromApi({
        fetchImpl: mockFetch,
        getOAuthToken: async () => 'sk-ant-oat01-expired-token-1234567890',
        getApiKey: () => 'sk-ant-api03-valid-key-1234567890',
        cacheFile
      });

      assert.equal(calls.length, 2);
      assert.equal(calls[1].headers['x-api-key'], 'sk-ant-api03-valid-key-1234567890');
      assert.equal(calls[1].headers['anthropic-beta'], undefined);
      assert.deepEqual(
        models.map((m) => m.id),
        ['claude-sonnet-5-6', 'claude-opus-4-8']
      );

      const persisted = JSON.parse(await fs.readFile(cacheFile, 'utf8'));
      assert.equal(persisted.source, 'api_key');
    } finally {
      await fs.rm(cacheFile, { force: true });
    }
  });

  it('usa cache em disco quando a API falha ou está indisponível', async () => {
    const cacheFile = createTempCacheFile();
    await fs.writeFile(
      cacheFile,
      JSON.stringify({
        updatedAt: new Date().toISOString(),
        source: 'oauth',
        models: [
          { id: 'claude-fable-5-2', name: 'Claude Fable 5.2', agent: 'claude' },
          { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6', agent: 'claude' }
        ]
      }),
      'utf8'
    );

    try {
      const models = await fetchClaudeModelsFromApi({
        fetchImpl: async () => {
          throw new Error('ECONNREFUSED');
        },
        getOAuthToken: async () => 'sk-ant-oat01-test-token-1234567890',
        getApiKey: () => null,
        cacheFile
      });

      assert.deepEqual(
        models.map((m) => m.id),
        ['claude-fable-5-2', 'claude-sonnet-5-6']
      );
    } finally {
      await fs.rm(cacheFile, { force: true });
    }
  });

  it('cai para BOOTSTRAP_CLAUDE_MODELS quando não há credenciais nem cache em disco', async () => {
    const cacheFile = createTempCacheFile();
    const models = await fetchClaudeModelsFromApi({
      fetchImpl: async () => {
        throw new Error('should not be called');
      },
      getOAuthToken: async () => null,
      getApiKey: () => null,
      cacheFile
    });

    assert.equal(models.length, BOOTSTRAP_CLAUDE_MODELS.length);
    assert.equal(models[0].id, DEFAULT_CLAUDE_MODEL);
    assert.ok(models.every((m) => m.agent === 'claude'));
  });

  it('resolveClaudeModelFallback preserva modelos vivos retornados pela API', () => {
    const liveCatalog = [
      { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6', agent: 'claude' },
      { id: 'claude-fable-5-2', name: 'Claude Fable 5.2', agent: 'claude' }
    ];

    assert.deepEqual(resolveClaudeModelFallback('claude-fable-5-2', liveCatalog), {
      model: 'claude-fable-5-2'
    });
    assert.deepEqual(resolveClaudeModelFallback('', liveCatalog), {
      model: 'claude-sonnet-5-6'
    });
    assert.deepEqual(resolveClaudeModelFallback('gemini-4-neon-medium', liveCatalog), {
      model: 'claude-sonnet-5-6',
      fallbackFrom: 'gemini-4-neon-medium'
    });
  });
});
