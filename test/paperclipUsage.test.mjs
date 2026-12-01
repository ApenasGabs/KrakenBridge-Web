process.env.NODE_ENV = 'test';

import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kraken-paperclip-usage-'));
process.env.DATA_DIR = tmpDir;

const { saoPauloDayKey, saoPauloDayStart } = await import('../dist-server/utils/saoPauloDay.js');
const { PaperclipUsageService, PAPERCLIP_USAGE_DAYS } = await import('../dist-server/services/paperclipUsageService.js');
const { quotaService } = await import('../dist-server/services/quotaService.js');
quotaService.fetchLiveQuotaFromGoogle = async () => {};

const row = { model: 'gemini-4-hydrogen-high', eventCount: 2, inputTokens: 1_000_000, cachedInputTokens: 0, outputTokens: 100_000 };
const run = {
  id: 'r1', agentId: 'a1', startedAt: new Date(Date.now() - 1000).toISOString(),
  finishedAt: new Date().toISOString(), inputTokens: 10, outputTokens: 5, usageJson: null
};
const agents = [{ id: 'a1', name: 'Kraken Sentinel', adapterConfig: { model: 'gemini-4-hydrogen-high' } }];

const makeFetcher = (calls = []) => async (url) => {
  calls.push(url);
  if (url.startsWith('heartbeat-runs')) return [run, { ...run, id: 'r2', inputTokens: 0, outputTokens: 0 }];
  if (url === 'agents') return agents;
  const params = new URLSearchParams(url.split('?')[1]);
  const isToday = saoPauloDayKey(params.get('to')) === saoPauloDayKey(Date.now());
  return isToday ? [row] : [];
};

describe('Consumo do Paperclip no painel geral (#226)', () => {
  after(async () => {
    quotaService.stopAutoRefresh();
    await fs.rm(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });

  test('agrupa dias em America/Sao_Paulo', () => {
    assert.equal(saoPauloDayKey('2026-11-25T01:30:00Z'), '2026-11-24');
    assert.equal(saoPauloDayKey('invalida'), '');
    assert.equal(new Date(saoPauloDayStart('2026-11-25')).toISOString(), '2026-11-25T03:00:00.000Z');
  });

  test('consulta cada dia uma vez e deduplica chamadas simultâneas', async () => {
    const calls = [];
    const service = new PaperclipUsageService(makeFetcher(calls));
    const [a, b] = await Promise.all([service.getSnapshot(), service.getSnapshot()]);
    assert.equal(a, b);
    assert.equal(calls.filter((c) => c.startsWith('costs/')).length, PAPERCLIP_USAGE_DAYS + 3);
    assert.equal(a.items.length, 1);
    assert.equal(a.recentTurns.length, 1, 'runs sem uso ficam fora');
    assert.equal(a.recentTurns[0].agent, 'Kraken Sentinel');
  });

  test('filtra por origem sem contar em dobro', async () => {
    await quotaService.recordUsage({ model: 'gemini-4-hydrogen-high', input_tokens: 100, output_tokens: 50, total_tokens: 150 });
    const external = await new PaperclipUsageService(makeFetcher()).getSnapshot();
    const [all, kraken, paperclip] = await Promise.all(
      ['all', 'kraken', 'paperclip'].map((source) => quotaService.getStats({ source, external }))
    );
    assert.equal(kraken.aggregates.totalTokensAllTime, 150);
    assert.equal(paperclip.aggregates.totalTokensAllTime, 1_100_000);
    assert.equal(all.aggregates.totalTokensAllTime, 1_100_150);
    assert.equal(all.aggregates.totalRecordedTurns, 3);
    assert.equal(all.tokens.hourly.totalTokens, 1_100_150);
    assert.equal(all.tokens.weekly.totalTokens, 1_100_150);
    assert.equal(paperclip.aggregates.estimatedCostUsd, 2.25);
    assert.equal(paperclip.dailyPoints.at(-1).turnsCount, 2);
    assert.deepEqual(all.tokens.recentTurns.map((t) => t.source).sort(), ['kraken', 'paperclip']);
    assert.equal(kraken.paperclipUsage, null);
  });

  test('totais, custo, períodos, modelos, workspaces e heatmap respeitam o filtro', async () => {
    const external = await new PaperclipUsageService(makeFetcher()).getSnapshot();
    const kraken = await quotaService.getStats({ source: 'kraken', external });
    const paperclip = await quotaService.getStats({ source: 'paperclip', external });
    for (const [stats, tokens, count] of [[kraken, 150, 1], [paperclip, 1_100_000, 2]]) {
      assert.equal(stats.aggregates.totalTokensAllTime, tokens);
      for (const period of ['hourly', 'daily', 'weekly']) {
        assert.equal(stats.tokens[period].totalTokens, tokens);
        assert.equal(stats.tokens[period].estimatedCostUsd, stats.aggregates.estimatedCostUsd);
      }
      const model = stats.tokens.modelBreakdown['gemini-4-hydrogen-high'];
      assert.equal(model.totalTokens, tokens);
      assert.equal(model.count, count);
      const heatmapPoint = stats.dailyPoints.at(-1);
      assert.equal(heatmapPoint.totalTokens, tokens);
      assert.equal(heatmapPoint.turnsCount, count);
    }
    assert.deepEqual(Object.keys(kraken.workspaceBreakdown), ['Geral']);
    assert.deepEqual(Object.keys(paperclip.workspaceBreakdown), ['Paperclip (agentes)']);
  });

  test('execuções do Paperclip aparecem na lista com agente, modelo e horário', async () => {
    const external = await new PaperclipUsageService(makeFetcher()).getSnapshot();
    const { tokens } = await quotaService.getStats({ source: 'paperclip', external });
    assert.equal(tokens.recentTurns.length, 1);
    const [turn] = tokens.recentTurns;
    assert.equal(turn.agent, 'Kraken Sentinel');
    assert.equal(turn.model, 'gemini-4-hydrogen-high');
    assert.equal(turn.modelSource, 'configured');
    assert.equal(turn.timestamp, run.startedAt);
  });

  test('falha do Paperclip é sinalizada e mantém o consumo do Kraken', async () => {
    const external = await new PaperclipUsageService(async () => { throw new Error('offline'); }).getSnapshot();
    const stats = await quotaService.getStats({ source: 'all', external });
    assert.deepEqual(stats.paperclipUsage, { available: false, stale: false });
    assert.equal(stats.aggregates.totalTokensAllTime, 150);
  });

  test('falha após um dado bom preserva o último valor como stale', async () => {
    let offline = false;
    const ok = makeFetcher();
    const service = new PaperclipUsageService(async (url) => {
      if (offline) throw new Error('offline');
      return ok(url);
    });
    await service.getSnapshot();
    offline = true;
    service.fetchedAt = 0;
    const snapshot = await service.getSnapshot();
    assert.equal(snapshot.available, true);
    assert.equal(snapshot.stale, true);
    assert.equal(snapshot.items.length, 1);
  });

  test('identifica origem do modelo (reported, configured, unknown) nas execuções do Paperclip (#232)', async () => {
    const now = Date.now();
    const baseRun = {
      agentId: 'a1',
      startedAt: new Date(now - 2000).toISOString(),
      finishedAt: new Date(now).toISOString(),
      inputTokens: 100,
      outputTokens: 50
    };
    const customAgents = [
      { id: 'a1', name: 'Kraken Sentinel', adapterConfig: { model: 'gemini-4-hydrogen-high' } },
      { id: 'a2', name: 'Sem Modelo', adapterConfig: {} }
    ];
    const fetcher = async (url) => {
      if (url.startsWith('heartbeat-runs')) {
        return [
          { ...baseRun, id: 'r-reported', usageJson: { model: 'gemini-4-hydrogen-medium' } },
          { ...baseRun, id: 'r-configured', usageJson: { model: 'unknown' } },
          { ...baseRun, id: 'r-unknown', agentId: 'a2', usageJson: null }
        ];
      }
      if (url === 'agents') return customAgents;
      return [];
    };

    const external = await new PaperclipUsageService(fetcher).getSnapshot();
    const byId = new Map(external.recentTurns.map((t) => [t.id, t]));
    assert.equal(byId.get('paperclip-r-reported').model, 'gemini-4-hydrogen-medium');
    assert.equal(byId.get('paperclip-r-reported').modelSource, 'reported');
    assert.equal(byId.get('paperclip-r-configured').model, 'gemini-4-hydrogen-high');
    assert.equal(byId.get('paperclip-r-configured').modelSource, 'configured');
    assert.equal(byId.get('paperclip-r-unknown').model, 'desconhecido');
    assert.equal(byId.get('paperclip-r-unknown').modelSource, 'unknown');
  });

  test('Tempo Trabalhado soma runs do Paperclip (com/sem tokens e em andamento) e respeita o filtro (#232)', async () => {
    const now = Date.now();
    const fortyDaysAgo = now - 40 * 24 * 60 * 60 * 1000;
    const fetcher = async (url) => {
      if (url.startsWith('heartbeat-runs')) {
        return [
          {
            id: 't1',
            agentId: 'a1',
            status: 'succeeded',
            startedAt: new Date(now - 60_000).toISOString(),
            finishedAt: new Date(now).toISOString(),
            inputTokens: 10,
            outputTokens: 5
          },
          {
            id: 't2',
            agentId: 'a1',
            status: 'failed',
            startedAt: new Date(now - 30_000).toISOString(),
            finishedAt: new Date(now).toISOString(),
            inputTokens: 0,
            outputTokens: 0
          },
          {
            id: 't3',
            agentId: 'a1',
            status: 'running',
            startedAt: new Date(now - 15_000).toISOString(),
            finishedAt: null,
            inputTokens: 0,
            outputTokens: 0
          },
          {
            id: 't4-failed-unfinished',
            agentId: 'a1',
            status: 'failed',
            startedAt: new Date(now - 50_000).toISOString(),
            finishedAt: null,
            inputTokens: 0,
            outputTokens: 0
          },
          {
            id: 't5-old',
            agentId: 'a1',
            status: 'succeeded',
            startedAt: new Date(fortyDaysAgo).toISOString(),
            finishedAt: new Date(fortyDaysAgo + 120_000).toISOString(),
            inputTokens: 10,
            outputTokens: 5
          }
        ];
      }
      if (url === 'agents') return agents;
      return [];
    };

    const beforeKraken = await quotaService.getStats({ source: 'kraken' });
    const prevTimeMs = beforeKraken.aggregates.totalAgentTimeMs;

    await quotaService.recordUsage({
      model: 'gemini-4-hydrogen-high',
      input_tokens: 10,
      output_tokens: 5,
      total_tokens: 15,
      durationMs: 20_000
    });

    const external = await new PaperclipUsageService(fetcher).getSnapshot();
    assert.ok(external.totalAgentTimeMs >= 104_000 && external.totalAgentTimeMs <= 115_000);

    const [all, kraken, paperclip] = await Promise.all(
      ['all', 'kraken', 'paperclip'].map((source) => quotaService.getStats({ source, external }))
    );
    assert.equal(kraken.aggregates.totalAgentTimeMs, prevTimeMs + 20_000);
    assert.equal(paperclip.aggregates.totalAgentTimeMs, external.totalAgentTimeMs);
    assert.equal(all.aggregates.totalAgentTimeMs, kraken.aggregates.totalAgentTimeMs + external.totalAgentTimeMs);
  });
});
