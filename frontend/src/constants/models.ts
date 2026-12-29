import type { ChatOptions, ConversationSession, ModelOption } from '../types';

export const DEFAULT_AGY_MODEL = 'gemini-4-hydrogen-high';
export const DEFAULT_CLAUDE_MODEL = 'claude-sonnet-5-6';

export const DEFAULT_MODEL_OPTIONS: ModelOption[] = [
  // Google Antigravity (AGY)
  { id: 'gemini-4-hydrogen-high', name: 'Gemini 4 Hydrogen (High)', agent: 'antigravity' },
  { id: 'gemini-4-hydrogen-medium', name: 'Gemini 4 Hydrogen (Medium)', agent: 'antigravity' },
  { id: 'gemini-4-hydrogen-low', name: 'Gemini 4 Hydrogen (Low)', agent: 'antigravity' },
  { id: 'gemini-4-neon-high', name: 'Gemini 4 Neon (High)', agent: 'antigravity' },
  { id: 'gemini-4-neon-medium', name: 'Gemini 4 Neon (Medium)', agent: 'antigravity' },
  { id: 'gemini-4-neon-low', name: 'Gemini 4 Neon (Low)', agent: 'antigravity' },
  { id: 'gemini-4-carbon-high', name: 'Gemini 4 Carbon (High)', agent: 'antigravity' },
  { id: 'gemini-4-carbon-medium', name: 'Gemini 4 Carbon (Medium)', agent: 'antigravity' },
  { id: 'claude-opus-5-5-high', name: 'Claude Opus 5.5 High', agent: 'antigravity' },
  { id: 'claude-sonnet-5-5-high', name: 'Claude Sonnet 5.5 High', agent: 'antigravity' },
  // Claude Code CLI (bootstrap fallback antes do fetch dinâmico de /api/config/models)
  { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6', agent: 'claude' },
  { id: 'claude-opus-5-6', name: 'Claude Opus 5.6', agent: 'claude' },
  { id: 'claude-fable-5-2', name: 'Claude Fable 5.2', agent: 'claude' },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', agent: 'claude' },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', agent: 'claude' },
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', agent: 'claude' }
];

const AGY_EFFORT_SUFFIX_RE = /-(xhigh|high|medium|low)$/i;
const CLAUDE_SHORT_ALIASES = new Set(['sonnet', 'opus', 'haiku']);

export const isAgyOnlyModelId = (modelId: string): boolean => {
  const lower = modelId.trim().toLowerCase();
  if (!lower) return false;
  return lower.startsWith('gemini-') || (lower.startsWith('claude-') && AGY_EFFORT_SUFFIX_RE.test(lower));
};

export const isClaudeCodeModelId = (modelId: string): boolean => {
  const lower = modelId.trim().toLowerCase();
  if (!lower) return false;
  if (CLAUDE_SHORT_ALIASES.has(lower)) return true;
  if (lower.startsWith('claude-') && !AGY_EFFORT_SUFFIX_RE.test(lower)) return true;
  return false;
};

const normalizeCatalog = (availableModels: (string | ModelOption)[]): ModelOption[] => {
  if (!availableModels || availableModels.length === 0) {
    return DEFAULT_MODEL_OPTIONS;
  }
  return availableModels.map((m) => {
    if (typeof m === 'string') {
      return {
        id: m,
        name: m,
        agent: isClaudeCodeModelId(m) ? 'claude' : 'antigravity'
      };
    }
    return {
      ...m,
      name: m.name || m.id,
      agent: m.agent || (isClaudeCodeModelId(m.id) ? 'claude' : 'antigravity')
    };
  });
};

/**
 * Resolve o motor (`agent`) compatível com um determinado `modelId`,
 * consultando primeiro o catálogo carregado e, como fallback, heurísticas de ID.
 */
export const resolveAgentForModel = (
  modelId: string | undefined,
  availableModels: (string | ModelOption)[] = DEFAULT_MODEL_OPTIONS,
  preferredAgent?: string
): string => {
  const trimmed = typeof modelId === 'string' ? modelId.trim() : '';
  if (!trimmed) {
    return preferredAgent || 'antigravity';
  }

  const catalog = normalizeCatalog(availableModels);

  if (preferredAgent) {
    const exactWithPreferred = catalog.find((m) => m.id === trimmed && m.agent === preferredAgent);
    if (exactWithPreferred?.agent) {
      return exactWithPreferred.agent;
    }
  }

  const exactById = catalog.find((m) => m.id === trimmed);
  if (exactById?.agent) {
    return exactById.agent;
  }

  if (isAgyOnlyModelId(trimmed)) {
    return 'antigravity';
  }
  if (isClaudeCodeModelId(trimmed)) {
    return 'claude';
  }

  return preferredAgent || 'antigravity';
};

/**
 * Restaura as opções de chat ao selecionar uma conversa garantindo que `agent` e `model`
 * permaneçam sempre sincronizados e compatíveis entre si.
 */
export const resolveConversationOptions = (
  session: Pick<ConversationSession, 'agent' | 'model' | 'subproject' | 'chatMode' | 'accountEmail'>,
  prev: ChatOptions,
  availableModels: (string | ModelOption)[] = DEFAULT_MODEL_OPTIONS
): ChatOptions => {
  const catalog = normalizeCatalog(availableModels);
  const sessionModel = typeof session.model === 'string' ? session.model.trim() : '';
  const sessionAgent = typeof session.agent === 'string' ? session.agent.trim() : '';

  let nextModel: string;
  let nextAgent: string;

  if (sessionModel) {
    nextModel = sessionModel;
    nextAgent = resolveAgentForModel(sessionModel, catalog, sessionAgent || undefined);
  } else {
    nextAgent = sessionAgent || prev.agent || 'antigravity';
    const prevModelAgent = resolveAgentForModel(prev.model, catalog, nextAgent);
    if (prev.model && prevModelAgent === nextAgent) {
      nextModel = prev.model;
    } else {
      const firstForAgent = catalog.find((m) => m.agent === nextAgent);
      nextModel = firstForAgent?.id || (nextAgent === 'claude' ? DEFAULT_CLAUDE_MODEL : DEFAULT_AGY_MODEL);
    }
  }

  return {
    ...prev,
    agent: nextAgent,
    model: nextModel,
    subproject: session.subproject || '',
    chatMode: session.chatMode || prev.chatMode || 'agent',
    accountEmail: session.accountEmail || undefined
  };
};
