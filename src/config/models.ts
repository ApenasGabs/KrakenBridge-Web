import type { ModelItem } from '../types/config.js';

export const DEFAULT_AGY_FAST_MODEL = 'gemini-4-neon-low';
export const DEFAULT_AGY_MODEL = 'gemini-4-hydrogen-medium';
export const DEFAULT_AGY_HIGH_MODEL = 'gemini-4-hydrogen-high';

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
