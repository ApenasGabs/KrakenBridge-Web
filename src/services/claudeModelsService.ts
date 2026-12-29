import path from 'path';
import fs from 'fs/promises';
import type { ModelItem } from '../types/config.js';
import { BOOTSTRAP_CLAUDE_MODELS } from '../config/models.js';
import { claudeAuthService } from './claudeAuthService.js';

export const ANTHROPIC_MODELS_API_URL = 'https://api.anthropic.com/v1/models';
export const ANTHROPIC_API_VERSION = '2023-06-01';
export const ANTHROPIC_OAUTH_BETA = 'oauth-2025-04-20';

const MODELS_PAGE_LIMIT = 100;
const MAX_MODEL_PAGES = 10;
const FETCH_TIMEOUT_MS = 5000;
const MEMORY_CACHE_TTL_MS = 60_000;

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
const CLAUDE_MODELS_CACHE_FILE = path.join(DATA_DIR, 'claude_models_cache.json');

interface AnthropicModelEntry {
  id?: string;
  display_name?: string;
  type?: string;
}

interface AnthropicModelsResponse {
  data?: AnthropicModelEntry[];
  has_more?: boolean;
  last_id?: string | null;
}

interface ClaudeModelsDiskCache {
  updatedAt: string;
  source: 'oauth' | 'api_key';
  models: ModelItem[];
}

export interface ClaudeModelsFetcherDeps {
  fetchImpl?: typeof fetch;
  getOAuthToken?: () => Promise<string | null>;
  getApiKey?: () => string | null;
  cacheFile?: string;
  timeoutMs?: number;
  shouldPersistDisk?: () => boolean;
}

export interface InvalidateClaudeCacheOptions {
  clearDisk?: boolean;
  cacheFile?: string;
}

let cachedClaudeModels: ModelItem[] | null = null;
let lastClaudeModelsCheck = 0;
let inflightClaudeFetch: Promise<ModelItem[]> | null = null;
let cacheGeneration = 0;

/**
 * Invalida o cache em memória, incrementa a geração para evitar que fetches em voo
 * envenenem o cache recém-invalidado e opcionalmente remove o cache em disco.
 */
export const invalidateClaudeModelsCache = async (
  options: InvalidateClaudeCacheOptions = {}
): Promise<void> => {
  cacheGeneration += 1;
  cachedClaudeModels = null;
  lastClaudeModelsCheck = 0;
  inflightClaudeFetch = null;

  if (options.clearDisk) {
    const targetFile = options.cacheFile || CLAUDE_MODELS_CACHE_FILE;
    try {
      await fs.rm(targetFile, { force: true });
    } catch (err) {
      console.debug('[KrakenBridge] Falha ao remover cache de modelos Claude em disco:', (err as Error)?.message || err);
    }
  }
};

const readDiskClaudeModelsCache = async (cacheFile: string): Promise<ModelItem[] | null> => {
  try {
    const raw = await fs.readFile(cacheFile, 'utf8');
    const parsed = JSON.parse(raw) as ClaudeModelsDiskCache | ModelItem[];
    const list = Array.isArray(parsed) ? parsed : parsed?.models;
    if (Array.isArray(list) && list.length > 0) {
      return list
        .filter((m): m is ModelItem => typeof m?.id === 'string' && m.id.trim().length > 0)
        .map((m) => ({
          id: m.id.trim(),
          name: (m.name || m.id).trim(),
          agent: 'claude'
        }));
    }
  } catch (err) {
    console.debug('[KrakenBridge] Sem cache de modelos Claude em disco:', (err as Error)?.message || err);
  }
  return null;
};

const writeDiskClaudeModelsCache = async (
  cacheFile: string,
  models: ModelItem[],
  source: 'oauth' | 'api_key'
): Promise<void> => {
  try {
    await fs.mkdir(path.dirname(cacheFile), { recursive: true });
    const payload: ClaudeModelsDiskCache = {
      updatedAt: new Date().toISOString(),
      source,
      models
    };
    await fs.writeFile(cacheFile, JSON.stringify(payload, null, 2), 'utf8');
  } catch (err) {
    console.warn('[KrakenBridge] Falha ao gravar cache de modelos Claude em disco:', (err as Error)?.message || err);
  }
};

const fetchPaginatedModels = async (
  headers: Record<string, string>,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<{ ok: boolean; status: number; models: ModelItem[] }> => {
  const seen = new Set<string>();
  const models: ModelItem[] = [];
  let afterId: string | undefined;

  for (let page = 0; page < MAX_MODEL_PAGES; page++) {
    const url = new URL(ANTHROPIC_MODELS_API_URL);
    url.searchParams.set('limit', String(MODELS_PAGE_LIMIT));
    if (afterId) {
      url.searchParams.set('after_id', afterId);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let body: AnthropicModelsResponse;
    try {
      const res = await fetchImpl(url.toString(), {
        method: 'GET',
        headers,
        signal: controller.signal
      });

      if (!res.ok) {
        return { ok: false, status: res.status, models: [] };
      }

      body = (await res.json()) as AnthropicModelsResponse;
    } finally {
      clearTimeout(timer);
    }

    const entries = Array.isArray(body?.data) ? body.data : [];

    for (const entry of entries) {
      const id = typeof entry?.id === 'string' ? entry.id.trim() : '';
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const name = typeof entry.display_name === 'string' && entry.display_name.trim()
        ? entry.display_name.trim()
        : id;
      models.push({ id, name, agent: 'claude' });
    }

    if (!body?.has_more || !body?.last_id || body.last_id === afterId) {
      break;
    }
    afterId = body.last_id;
  }

  return { ok: true, status: 200, models };
};

/**
 * Consulta dinamicamente todos os modelos disponíveis na conta Claude
 * via API da Anthropic (`/v1/models`), suportando OAuth do Claude Code e `ANTHROPIC_API_KEY`,
 * com fallback para cache em disco e catálogo de bootstrap.
 */
export const fetchClaudeModelsFromApi = async (
  deps: ClaudeModelsFetcherDeps = {}
): Promise<ModelItem[]> => {
  const fetchImpl = deps.fetchImpl || fetch;
  const getOAuthToken = deps.getOAuthToken || (() => claudeAuthService.getOAuthAccessToken());
  const getApiKey = deps.getApiKey || (() => {
    const key = process.env.ANTHROPIC_API_KEY?.trim();
    return key && key.length > 10 ? key : null;
  });
  const cacheFile = deps.cacheFile || CLAUDE_MODELS_CACHE_FILE;
  const timeoutMs = deps.timeoutMs ?? FETCH_TIMEOUT_MS;
  const shouldPersistDisk = deps.shouldPersistDisk || (() => true);

  const attempts: Array<{ source: 'oauth' | 'api_key'; headers: Record<string, string> }> = [];

  try {
    const oauthToken = await getOAuthToken();
    if (oauthToken) {
      attempts.push({
        source: 'oauth',
        headers: {
          Authorization: `Bearer ${oauthToken}`,
          'anthropic-version': ANTHROPIC_API_VERSION,
          'anthropic-beta': ANTHROPIC_OAUTH_BETA
        }
      });
    }
  } catch (err) {
    console.debug('[KrakenBridge] Falha ao ler token OAuth do Claude:', (err as Error)?.message || err);
  }

  const apiKey = getApiKey();
  if (apiKey) {
    attempts.push({
      source: 'api_key',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': ANTHROPIC_API_VERSION
      }
    });
  }

  for (const attempt of attempts) {
    try {
      const result = await fetchPaginatedModels(attempt.headers, fetchImpl, timeoutMs);
      if (result.ok && result.models.length > 0) {
        if (shouldPersistDisk()) {
          await writeDiskClaudeModelsCache(cacheFile, result.models, attempt.source);
        }
        return result.models;
      }
      console.warn(
        `[KrakenBridge] API /v1/models do Claude (${attempt.source}) retornou status ${result.status} (${result.models.length} modelos).`
      );
    } catch (err) {
      console.warn(
        `[KrakenBridge] Erro ao consultar modelos Claude (${attempt.source}):`,
        (err as Error)?.message || err
      );
    }
  }

  const diskModels = await readDiskClaudeModelsCache(cacheFile);
  if (diskModels && diskModels.length > 0) {
    return diskModels;
  }

  return BOOTSTRAP_CLAUDE_MODELS.map((m) => ({ ...m, agent: 'claude' }));
};

/**
 * Retorna a lista viva de modelos do Claude com cache em memória (60s) e dedupe in-flight.
 */
export const getLivingClaudeModels = async (
  forceRefresh = false,
  deps?: ClaudeModelsFetcherDeps
): Promise<ModelItem[]> => {
  const now = Date.now();
  if (!forceRefresh && cachedClaudeModels && cachedClaudeModels.length > 0 && now - lastClaudeModelsCheck < MEMORY_CACHE_TTL_MS) {
    return cachedClaudeModels;
  }

  if (!forceRefresh && inflightClaudeFetch) {
    return inflightClaudeFetch;
  }

  const generation = cacheGeneration;
  const fetchPromise = fetchClaudeModelsFromApi({
    ...deps,
    shouldPersistDisk: () => generation === cacheGeneration
  });
  inflightClaudeFetch = fetchPromise;

  try {
    const models = await fetchPromise;
    if (generation === cacheGeneration) {
      cachedClaudeModels = models;
      lastClaudeModelsCheck = Date.now();
    }
    return models;
  } finally {
    if (inflightClaudeFetch === fetchPromise) {
      inflightClaudeFetch = null;
    }
  }
};
