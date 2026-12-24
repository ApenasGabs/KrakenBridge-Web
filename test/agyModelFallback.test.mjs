import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  BOOTSTRAP_AGY_MODELS,
  CLAUDE_MODELS,
  DEFAULT_AGY_FAST_MODEL,
  DEFAULT_AGY_HIGH_MODEL,
  DEFAULT_CLAUDE_MODEL,
  resolveAgyModelFallback,
  resolveClaudeModelFallback
} from '../dist-server/config/models.js';
import { historyService } from '../dist-server/services/historyService.js';
import { extractAgentFailureReason } from '../dist-server/utils/agentFailureReason.js';

describe('Resiliência de Modelos AGY (APE-1447)', () => {
  it('BOOTSTRAP_AGY_MODELS não contém IDs removidos no agy 1.5.30', () => {
    const removedPattern = /gemini-3\.[0-9]|gemini-4-argon|gpt-oss/i;
    for (const item of BOOTSTRAP_AGY_MODELS) {
      assert.equal(
        removedPattern.test(item.id),
        false,
        `Modelo removido encontrado no bootstrap: ${item.id}`
      );
    }
  });

  it('resolveAgyModelFallback preserva modelo válido presente no catálogo', () => {
    const res = resolveAgyModelFallback('gemini-4-neon-medium', BOOTSTRAP_AGY_MODELS);
    assert.equal(res.model, 'gemini-4-neon-medium');
    assert.equal(res.fallbackFrom, undefined);
  });

  it('resolveAgyModelFallback usa DEFAULT_AGY_HIGH_MODEL quando modelo está vazio', () => {
    const res = resolveAgyModelFallback('', BOOTSTRAP_AGY_MODELS);
    assert.equal(res.model, DEFAULT_AGY_HIGH_MODEL);
    assert.equal(res.fallbackFrom, undefined);
  });

  it('resolveAgyModelFallback faz fallback de flash antigo para neon equivalente', () => {
    const low = resolveAgyModelFallback('gemini-3.8-flash-low', BOOTSTRAP_AGY_MODELS);
    assert.equal(low.model, DEFAULT_AGY_FAST_MODEL);
    assert.equal(low.fallbackFrom, 'gemini-3.8-flash-low');

    const high = resolveAgyModelFallback('gemini-3.8-flash-high', BOOTSTRAP_AGY_MODELS);
    assert.equal(high.model, 'gemini-4-neon-high');
    assert.equal(high.fallbackFrom, 'gemini-3.8-flash-high');
  });

  it('resolveAgyModelFallback faz fallback de gemini-4-argon e gemini-3.1-pro para hydrogen equivalente', () => {
    const argon = resolveAgyModelFallback('gemini-4-argon-medium', BOOTSTRAP_AGY_MODELS);
    assert.equal(argon.model, 'gemini-4-hydrogen-medium');
    assert.equal(argon.fallbackFrom, 'gemini-4-argon-medium');

    const pro = resolveAgyModelFallback('gemini-3.1-pro-high', BOOTSTRAP_AGY_MODELS);
    assert.equal(pro.model, 'gemini-4-hydrogen-high');
    assert.equal(pro.fallbackFrom, 'gemini-3.1-pro-high');
  });

  it('resolveAgyModelFallback faz fallback de claude-opus removido para claude-opus-5-5-high', () => {
    const res = resolveAgyModelFallback('claude-opus-5-5-xhigh', BOOTSTRAP_AGY_MODELS);
    assert.equal(res.model, 'claude-opus-5-5-high');
    assert.equal(res.fallbackFrom, 'claude-opus-5-5-xhigh');
  });

  it('extractAgentFailureReason formata erro claro para invalid model selection', () => {
    const msg = extractAgentFailureReason(1, ['error: invalid model selection']);
    assert.match(msg, /inválido ou não está mais disponível/i);
  });
});

describe('Resiliência de Modelos Claude Code (Issue #274)', () => {
  it('resolveClaudeModelFallback preserva modelo válido presente no catálogo', () => {
    const res = resolveClaudeModelFallback('claude-3-7-sonnet-20250219', CLAUDE_MODELS);
    assert.equal(res.model, 'claude-3-7-sonnet-20250219');
    assert.equal(res.fallbackFrom, undefined);
  });

  it('resolveClaudeModelFallback usa DEFAULT_CLAUDE_MODEL quando modelo está vazio', () => {
    const res = resolveClaudeModelFallback('', CLAUDE_MODELS);
    assert.equal(res.model, DEFAULT_CLAUDE_MODEL);
    assert.equal(res.fallbackFrom, undefined);
  });

  it('resolveClaudeModelFallback aceita IDs Claude recentes e aliases curtos do CLI', () => {
    assert.deepEqual(resolveClaudeModelFallback('claude-sonnet-4-6', CLAUDE_MODELS), {
      model: 'claude-sonnet-4-6'
    });
    assert.deepEqual(resolveClaudeModelFallback('sonnet', CLAUDE_MODELS), {
      model: 'sonnet'
    });
  });

  it('resolveClaudeModelFallback bloqueia modelo Gemini do AGY e aplica fallback seguro', () => {
    const res = resolveClaudeModelFallback('gemini-4-neon-medium', CLAUDE_MODELS);
    assert.equal(res.model, DEFAULT_CLAUDE_MODEL);
    assert.equal(res.fallbackFrom, 'gemini-4-neon-medium');
  });

  it('resolveClaudeModelFallback converte modelo Claude do AGY com sufixo de esforço para equivalente CLI', () => {
    const opus = resolveClaudeModelFallback('claude-opus-5-5-high', CLAUDE_MODELS);
    assert.equal(opus.model, 'claude-opus-5-5');
    assert.equal(opus.fallbackFrom, 'claude-opus-5-5-high');

    const sonnet = resolveClaudeModelFallback('claude-sonnet-5-5-high', CLAUDE_MODELS);
    assert.equal(sonnet.model, 'claude-sonnet-5-5');
    assert.equal(sonnet.fallbackFrom, 'claude-sonnet-5-5-high');
  });

  it('historyService.addMessage atualiza agent e model juntos ao trocar de motor na mesma conversa', async () => {
    const convId = `test-sync-model-${randomUUID()}`;
    try {
      await historyService.addMessage(
        convId,
        { id: randomUUID(), role: 'user', text: 'Turno 1 no AGY', timestamp: new Date().toISOString() },
        { agent: 'antigravity', model: 'gemini-4-neon-medium' }
      );

      await historyService.addMessage(
        convId,
        { id: randomUUID(), role: 'user', text: 'Turno 2 no Claude', timestamp: new Date().toISOString() },
        { agent: 'claude', model: 'claude-3-7-sonnet-20250219' }
      );

      const persisted = await historyService.get(convId);
      assert.ok(persisted, 'conversa deve existir após addMessage');
      assert.equal(persisted.agent, 'claude');
      assert.equal(persisted.model, 'claude-3-7-sonnet-20250219');
    } finally {
      await historyService.delete(convId);
    }
  });
});
