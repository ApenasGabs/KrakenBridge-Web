import type { ModelItem } from '../types/config.js';

export const DEFAULT_AGY_FAST_MODEL = 'gemini-4-neon-low';
export const DEFAULT_AGY_MODEL = 'gemini-4-hydrogen-medium';
export const DEFAULT_AGY_HIGH_MODEL = 'gemini-4-hydrogen-high';
export const DEFAULT_CLAUDE_MODEL = 'claude-sonnet-5-6';

export const BOOTSTRAP_CLAUDE_MODELS: ModelItem[] = [
  { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6', agent: 'claude' },
  { id: 'claude-opus-5-6', name: 'Claude Opus 5.6', agent: 'claude' },
  { id: 'claude-fable-5-2', name: 'Claude Fable 5.2', agent: 'claude' },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', agent: 'claude' },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', agent: 'claude' },
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', agent: 'claude' },
  { id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6', agent: 'claude' },
  { id: 'claude-opus-4-6', name: 'Claude Opus 4.6', agent: 'claude' },
  { id: 'claude-haiku-4-5-20251001', name: 'Claude Haiku 4.5', agent: 'claude' }
];

export const CLAUDE_MODELS: ModelItem[] = BOOTSTRAP_CLAUDE_MODELS;

export const BOOTSTRAP_AGY_MODELS: ModelItem[] = [
  { id: 'gemini-4-hydrogen-high', name: 'Gemini 4 Hydrogen (High)', agent: 'antigravity' },
  { id: 'gemini-4-hydrogen-xhigh', name: 'Gemini 4 Hydrogen (XHigh)', agent: 'antigravity' },
  { id: 'gemini-4-hydrogen-medium', name: 'Gemini 4 Hydrogen (Medium)', agent: 'antigravity' },
  { id: 'gemini-4-hydrogen-low', name: 'Gemini 4 Hydrogen (Low)', agent: 'antigravity' },
  { id: 'gemini-4-neon-high', name: 'Gemini 4 Neon (High)', agent: 'antigravity' },
  { id: 'gemini-4-neon-xhigh', name: 'Gemini 4 Neon (XHigh)', agent: 'antigravity' },
  { id: 'gemini-4-neon-medium', name: 'Gemini 4 Neon (Medium)', agent: 'antigravity' },
  { id: 'gemini-4-neon-low', name: 'Gemini 4 Neon (Low)', agent: 'antigravity' },
  { id: 'gemini-4-carbon-high', name: 'Gemini 4 Carbon (High)', agent: 'antigravity' },
  { id: 'gemini-4-carbon-medium', name: 'Gemini 4 Carbon (Medium)', agent: 'antigravity' },
  { id: 'gemini-4-carbon-low', name: 'Gemini 4 Carbon (Low)', agent: 'antigravity' },
  { id: 'gemini-pro-orchestrator', name: 'Gemini Pro Orchestrator', agent: 'antigravity' },
  { id: 'gemini-pro-orchestrator-neon', name: 'Gemini Pro Orchestrator (Neon)', agent: 'antigravity' },
  { id: 'gemini-pro-orchestrator-argon', name: 'Gemini Pro Orchestrator (Argon)', agent: 'antigravity' },
  { id: 'claude-opus-5-5-high', name: 'Claude Opus 5.5 (High)', agent: 'antigravity' },
  { id: 'claude-sonnet-5-5-high', name: 'Claude Sonnet 5.5 (High)', agent: 'antigravity' }
];

export interface ResolvedAgyModel {
  model: string;
  fallbackFrom?: string;
}

const EFFORT_SUFFIXES = ['xhigh', 'high', 'medium', 'low'] as const;

const extractEffortSuffix = (modelId: string): string => {
  const lower = modelId.toLowerCase();
  for (const suffix of EFFORT_SUFFIXES) {
    if (lower.endsWith(`-${suffix}`)) return suffix;
  }
  return 'high';
};

/**
 * Valida o modelo solicitado contra a lista viva do agy.
 * Se o ID não existir mais (ex.: removido em atualização do CLI), escolhe um
 * modelo equivalente da mesma família/esforço e sinaliza `fallbackFrom`.
 */
export const resolveAgyModelFallback = (
  requestedModel: string | undefined,
  availableModels: ModelItem[]
): ResolvedAgyModel => {
  const trimmed = typeof requestedModel === 'string' ? requestedModel.trim() : '';
  const catalog = availableModels.length > 0 ? availableModels : BOOTSTRAP_AGY_MODELS;

  if (!trimmed) {
    const hasDefault = catalog.some((m) => m.id === DEFAULT_AGY_HIGH_MODEL);
    return { model: hasDefault ? DEFAULT_AGY_HIGH_MODEL : catalog[0].id };
  }

  if (catalog.some((m) => m.id === trimmed)) {
    return { model: trimmed };
  }

  const lower = trimmed.toLowerCase();
  const effort = extractEffortSuffix(lower);

  const pickFirstMatch = (candidates: string[]): string | undefined =>
    candidates.find((id) => catalog.some((m) => m.id === id));

  let resolvedId: string | undefined;

  if (lower.includes('claude-opus')) {
    resolvedId =
      pickFirstMatch([
        `claude-opus-5-5-${effort}`,
        'claude-opus-5-5-high',
        'claude-opus-5-5-medium'
      ]) || catalog.find((m) => m.id.startsWith('claude-opus'))?.id;
  } else if (lower.includes('claude')) {
    resolvedId =
      pickFirstMatch([
        `claude-sonnet-5-5-${effort}`,
        'claude-sonnet-5-5-high',
        'claude-sonnet-5-5-medium'
      ]) || catalog.find((m) => m.id.startsWith('claude-'))?.id;
  } else if (lower.includes('orchestrator')) {
    resolvedId =
      pickFirstMatch([
        'gemini-pro-orchestrator',
        'gemini-pro-orchestrator-neon',
        'gemini-pro-orchestrator-argon'
      ]) || catalog.find((m) => m.id.includes('orchestrator'))?.id;
  } else if (lower.includes('flash') || lower.includes('neon')) {
    resolvedId = pickFirstMatch([
      `gemini-4-neon-${effort}`,
      `gemini-4-hydrogen-${effort}`,
      `gemini-4-carbon-${effort}`,
      DEFAULT_AGY_FAST_MODEL,
      DEFAULT_AGY_HIGH_MODEL
    ]);
  } else {
    resolvedId = pickFirstMatch([
      `gemini-4-hydrogen-${effort}`,
      `gemini-4-neon-${effort}`,
      `gemini-4-carbon-${effort}`,
      DEFAULT_AGY_HIGH_MODEL,
      DEFAULT_AGY_MODEL,
      DEFAULT_AGY_FAST_MODEL
    ]);
  }

  return {
    model: resolvedId || catalog[0].id,
    fallbackFrom: trimmed
  };
};

const CLAUDE_SHORT_ALIASES = new Set(['sonnet', 'opus', 'haiku']);
const AGY_EFFORT_SUFFIX_RE = /-(xhigh|high|medium|low)$/i;

/**
 * Valida o modelo solicitado para o driver Claude Code CLI.
 * Evita que modelos exclusivos do AGY (ex.: gemini-4-neon-medium ou sufixos de esforço AGY)
 * sejam repassados ao CLI `claude`, causando `[claude-code:unrecognized_model]`.
 */
export const resolveClaudeModelFallback = (
  requestedModel: string | undefined,
  availableModels: ModelItem[] = CLAUDE_MODELS
): ResolvedAgyModel => {
  const trimmed = typeof requestedModel === 'string' ? requestedModel.trim() : '';
  const catalog = availableModels.length > 0 ? availableModels : CLAUDE_MODELS;
  const defaultModel = catalog.some((m) => m.id === DEFAULT_CLAUDE_MODEL)
    ? DEFAULT_CLAUDE_MODEL
    : catalog[0].id;

  if (!trimmed) {
    return { model: defaultModel };
  }

  if (catalog.some((m) => m.id === trimmed)) {
    return { model: trimmed };
  }

  const lower = trimmed.toLowerCase();

  if (CLAUDE_SHORT_ALIASES.has(lower)) {
    return { model: trimmed };
  }

  // Modelos Claude do AGY carregam sufixo de esforço (-low/-medium/-high/-xhigh) que o Claude CLI não aceita
  if (lower.startsWith('claude-') && AGY_EFFORT_SUFFIX_RE.test(lower)) {
    const stripped = trimmed.replace(AGY_EFFORT_SUFFIX_RE, '');
    if (catalog.some((m) => m.id === stripped)) {
      return { model: stripped, fallbackFrom: trimmed };
    }
    if (lower.includes('opus')) {
      const opusMatch = catalog.find((m) => m.id.includes('opus'))?.id || defaultModel;
      return { model: opusMatch, fallbackFrom: trimmed };
    }
    if (lower.includes('haiku')) {
      const haikuMatch = catalog.find((m) => m.id.includes('haiku'))?.id || defaultModel;
      return { model: haikuMatch, fallbackFrom: trimmed };
    }
    return { model: defaultModel, fallbackFrom: trimmed };
  }

  // Aceita outros IDs válidos da família Claude (ex.: claude-sonnet-4-6, claude-opus-4-6, etc.)
  if (lower.startsWith('claude-')) {
    return { model: trimmed };
  }

  // Modelos de outros provedores/motores (ex.: gemini-4-neon-medium, gpt-4o) caem em fallback seguro
  return {
    model: defaultModel,
    fallbackFrom: trimmed
  };
};
