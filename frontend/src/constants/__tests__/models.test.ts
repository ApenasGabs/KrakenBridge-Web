import { describe, it, expect } from 'vitest';
import {
  DEFAULT_AGY_MODEL,
  DEFAULT_CLAUDE_MODEL,
  DEFAULT_MODEL_OPTIONS,
  resolveAgentForModel,
  resolveConversationOptions
} from '../models';
import type { ChatOptions } from '../../types';

const baseOptions: ChatOptions = {
  agent: 'antigravity',
  model: DEFAULT_AGY_MODEL,
  effort: 'default',
  mode: 'default',
  chatMode: 'agent',
  sandbox: false,
  skipPermissions: true,
  disableSlashCommands: false,
  subproject: ''
};

describe('Sincronização de agent e model ao trocar de conversa (Issue #274)', () => {
  it('restaura agent="antigravity" ao sair de um chat Claude Code para um chat AGY', () => {
    const prevClaude: ChatOptions = {
      ...baseOptions,
      agent: 'claude',
      model: 'claude-3-7-sonnet-20250219'
    };

    const next = resolveConversationOptions(
      {
        agent: 'antigravity',
        model: 'gemini-4-neon-medium',
        subproject: 'KrakenBridge-Web',
        chatMode: 'agent'
      },
      prevClaude,
      DEFAULT_MODEL_OPTIONS
    );

    expect(next.agent).toBe('antigravity');
    expect(next.model).toBe('gemini-4-neon-medium');
  });

  it('restaura agent="claude" ao sair de um chat AGY para um chat Claude Code', () => {
    const prevAgy: ChatOptions = {
      ...baseOptions,
      agent: 'antigravity',
      model: 'gemini-4-neon-medium'
    };

    const next = resolveConversationOptions(
      {
        agent: 'claude',
        model: 'claude-opus-5-5',
        subproject: '',
        chatMode: 'agent'
      },
      prevAgy,
      DEFAULT_MODEL_OPTIONS
    );

    expect(next.agent).toBe('claude');
    expect(next.model).toBe('claude-opus-5-5');
  });

  it('infere o agent correto a partir do modelo quando a sessão antiga não tem agent salvo', () => {
    const prevClaude: ChatOptions = {
      ...baseOptions,
      agent: 'claude',
      model: 'claude-3-7-sonnet-20250219'
    };

    const nextAgy = resolveConversationOptions(
      { model: 'gemini-4-neon-medium' },
      prevClaude,
      DEFAULT_MODEL_OPTIONS
    );
    expect(nextAgy.agent).toBe('antigravity');
    expect(nextAgy.model).toBe('gemini-4-neon-medium');

    const nextClaude = resolveConversationOptions(
      { model: 'claude-sonnet-5-5' },
      nextAgy,
      DEFAULT_MODEL_OPTIONS
    );
    expect(nextClaude.agent).toBe('claude');
    expect(nextClaude.model).toBe('claude-sonnet-5-5');
  });

  it('auto-corrige sessão previamente corrompida (agent="claude" com modelo Gemini)', () => {
    const next = resolveConversationOptions(
      {
        agent: 'claude',
        model: 'gemini-4-neon-medium'
      },
      baseOptions,
      DEFAULT_MODEL_OPTIONS
    );

    expect(next.agent).toBe('antigravity');
    expect(next.model).toBe('gemini-4-neon-medium');
  });

  it('ajusta o modelo para um compatível quando a sessão tem apenas agent e model vazio', () => {
    const prevAgy: ChatOptions = {
      ...baseOptions,
      agent: 'antigravity',
      model: 'gemini-4-neon-medium'
    };

    const next = resolveConversationOptions(
      {
        agent: 'claude',
        model: ''
      },
      prevAgy,
      DEFAULT_MODEL_OPTIONS
    );

    expect(next.agent).toBe('claude');
    expect(next.model).toBe(DEFAULT_CLAUDE_MODEL);
  });

  it('resolveAgentForModel diferencia Claude via AGY (sufixo de esforço) de Claude Code CLI', () => {
    expect(resolveAgentForModel('claude-opus-5-5-high', DEFAULT_MODEL_OPTIONS, 'claude')).toBe('antigravity');
    expect(resolveAgentForModel('claude-opus-5-5', DEFAULT_MODEL_OPTIONS, 'antigravity')).toBe('claude');
    expect(resolveAgentForModel('claude-sonnet-4-6', DEFAULT_MODEL_OPTIONS, 'antigravity')).toBe('claude');
    expect(resolveAgentForModel('gemini-4-neon-medium', DEFAULT_MODEL_OPTIONS, 'claude')).toBe('antigravity');
  });
});
