import { Router, type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs/promises';
import { spawn } from 'child_process';
import type { ModelsMap, ModelItem } from '../types/config.js';
import { BOOTSTRAP_AGY_MODELS } from '../config/models.js';
import { getLivingClaudeModels, invalidateClaudeModelsCache } from '../services/claudeModelsService.js';

export const configRouter = Router();

const WORKSPACE_DIR = process.env.WORKSPACE_DIR || '/workspace';
const CODE_SERVER_PORT = process.env.CODE_SERVER_PORT || '8089';

// Cache em memória para lista de modelos disponíveis e versão do agy
let cachedModels: ModelsMap | null = null;
let cachedAgyVersion: string | null = null;
let lastModelsCheck = 0;
let lastVersionCheck = 0;
let inflightAgyFetch: Promise<ModelItem[]> | null = null;

// Configuração geral
configRouter.get('/', (_req: Request, res: Response) => {
  res.json({
    appName: 'KrakenBridge Web',
    workspaceDir: WORKSPACE_DIR,
    codeServerPort: CODE_SERVER_PORT,
    supportedAgents: [
      { id: 'antigravity', name: 'Google Antigravity', cmd: 'agy' },
      { id: 'claude', name: 'Claude Code', cmd: 'claude' },
      { id: 'aider', name: 'Codex / Aider', cmd: 'aider' }
    ],
    effortLevels: [
      { id: 'low', name: 'Baixo (Rápido)' },
      { id: 'medium', name: 'Médio' },
      { id: 'high', name: 'Alto (Padrão)' },
      { id: 'xhigh', name: 'Extra Alto' },
      { id: 'max', name: 'Máximo' }
    ],
    modes: [
      { id: 'default', name: 'Execução Normal', description: 'Executa comandos e aplica edições diretamente' },
      { id: 'plan', name: 'Modo Planejamento', description: 'Gera plano detalhado antes de efetuar alterações' },
      { id: 'accept-edits', name: 'Aceitar Edições', description: 'Aplica modificações nos arquivos com aprovação ágil' }
    ]
  });
});

// Listagem de projetos / subpastas do workspace
configRouter.get('/projects', async (_req: Request, res: Response) => {
  try {
    const entries = await fs.readdir(WORKSPACE_DIR, { withFileTypes: true });
    const projects = entries
      .filter((e) => (e.isDirectory() || e.isSymbolicLink()) && !e.name.startsWith('.'))
      .map((e) => ({ name: e.name, path: path.join(WORKSPACE_DIR, e.name) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    res.json({ projects, count: projects.length });
  } catch (err) {
    res.json({ projects: [], count: 0, error: (err as Error).message });
  }
});

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
const MODELS_CACHE_FILE = path.join(DATA_DIR, 'models_cache.json');

interface ModelsDiskCache {
  agyVersion?: string | null;
  updatedAt?: string;
  models: ModelItem[];
}

export const getAgyVersion = async (): Promise<string | null> => {
  const now = Date.now();
  if (cachedAgyVersion && now - lastVersionCheck < 60000) {
    return cachedAgyVersion;
  }

  const version = await new Promise<string | null>((resolve) => {
    let settled = false;
    const finish = (val: string | null) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };
    const child = spawn('agy', ['--version'], { env: { ...process.env, HOME: '/root' } });
    let out = '';
    child.stdout.on('data', (d) => { out += d.toString(); });
    child.on('close', (code) => {
      const cleaned = out.trim().split('\n')[0]?.trim() || '';
      finish(code === 0 && cleaned ? cleaned : null);
    });
    child.on('error', () => finish(null));
    setTimeout(() => {
      try {
        if (!child.killed) child.kill();
      } catch (err) {
        console.debug('[KrakenBridge] Processo agy --version já encerrado:', (err as Error)?.message || err);
      }
      finish(null);
    }, 2000);
  });

  if (version) {
    cachedAgyVersion = version;
    lastVersionCheck = now;
  }
  return version;
};

const readDiskModelsCache = async (expectedVersion: string | null): Promise<ModelItem[] | null> => {
  try {
    const raw = await fs.readFile(MODELS_CACHE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as ModelsDiskCache | ModelItem[];
    if (Array.isArray(parsed)) {
      // Formato legado sem agyVersion: invalida se soubermos a versão atual do agy
      if (expectedVersion) return null;
      return parsed.length > 0 ? parsed : null;
    }
    if (parsed && Array.isArray(parsed.models) && parsed.models.length > 0) {
      if (expectedVersion && parsed.agyVersion !== expectedVersion) {
        console.log(`[KrakenBridge] Cache de modelos invalidado: agy mudou de "${parsed.agyVersion || 'desconhecida'}" para "${expectedVersion}".`);
        return null;
      }
      return parsed.models;
    }
  } catch (err) {
    console.debug('[KrakenBridge] Sem cache de modelos em disco:', (err as Error)?.message || err);
  }
  return null;
};

const fetchAgyModelsFromCli = async (agyVersion: string | null): Promise<ModelItem[]> => {
  if (inflightAgyFetch) return inflightAgyFetch;

  inflightAgyFetch = (async () => {
    const cliModels = await new Promise<ModelItem[]>((resolve) => {
      let settled = false;
      const finish = (val: ModelItem[]) => {
        if (!settled) {
          settled = true;
          resolve(val);
        }
      };

      const child = spawn('agy', ['models'], { env: { ...process.env, HOME: '/root' } });
      let output = '';
      child.stdout.on('data', (d) => { output += d.toString(); });
      child.stderr.on('data', (d) => { output += d.toString(); });
      child.on('close', async (code) => {
        if (code === 0 && !output.includes('Please sign in')) {
          const lines = output.split('\n');
          const list: ModelItem[] = [];
          for (const line of lines) {
            const parts = line.split('\t');
            if (parts.length >= 2 && parts[0].trim()) {
              list.push({ id: parts[0].trim(), name: parts[1].trim(), agent: 'antigravity' });
            }
          }
          if (list.length > 0) {
            try {
              await fs.mkdir(DATA_DIR, { recursive: true });
              const payload: ModelsDiskCache = {
                agyVersion,
                updatedAt: new Date().toISOString(),
                models: list
              };
              await fs.writeFile(MODELS_CACHE_FILE, JSON.stringify(payload, null, 2), 'utf8');
            } catch (err) {
              console.warn('[KrakenBridge] Falha ao gravar cache de modelos em disco:', (err as Error)?.message || err);
            }
            return finish(list);
          }
        }
        finish([]);
      });
      child.on('error', () => finish([]));
      setTimeout(() => {
        try {
          if (!child.killed) child.kill();
        } catch (err) {
          console.debug('[KrakenBridge] Processo agy models já encerrado:', (err as Error)?.message || err);
        }
        finish([]);
      }, 4000);
    });

    if (cliModels.length > 0) {
      return cliModels;
    }

    const diskModels = await readDiskModelsCache(agyVersion);
    if (diskModels && diskModels.length > 0) {
      return diskModels;
    }

    return BOOTSTRAP_AGY_MODELS;
  })();

  try {
    return await inflightAgyFetch;
  } finally {
    inflightAgyFetch = null;
  }
};

export const getLivingAgyModels = async (): Promise<ModelItem[]> => {
  const now = Date.now();
  const agyVersion = await getAgyVersion();

  if (
    cachedModels?.antigravity &&
    cachedModels.antigravity.length > 0 &&
    now - lastModelsCheck < 60000 &&
    (!agyVersion || cachedAgyVersion === agyVersion)
  ) {
    return cachedModels.antigravity;
  }

  const diskModels = await readDiskModelsCache(agyVersion);
  if (diskModels && diskModels.length > 0) {
    return diskModels;
  }

  return fetchAgyModelsFromCli(agyVersion);
}

export const invalidateModelsCache = async (clearDisk = true): Promise<void> => {
  cachedModels = null;
  lastModelsCheck = 0;
  await invalidateClaudeModelsCache({ clearDisk });
};

// Listagem dinâmica de modelos suportados por cada agente
configRouter.get('/models', async (req: Request, res: Response) => {
  const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true' || req.query.force === 'true';
  const now = Date.now();
  const agyVersion = await getAgyVersion();

  // Se o cache tiver menos de 60 segundos e a versão do agy não mudou, retorna direto
  if (
    !forceRefresh &&
    cachedModels &&
    now - lastModelsCheck < 60000 &&
    (!agyVersion || cachedAgyVersion === agyVersion)
  ) {
    return res.json(cachedModels);
  }

  const [agyModels, claudeModels] = await Promise.all([
    fetchAgyModelsFromCli(agyVersion),
    getLivingClaudeModels(forceRefresh)
  ]);

  cachedModels = {
    antigravity: agyModels.map(m => ({ ...m, agent: 'antigravity' })),
    claude: claudeModels.map(m => ({ ...m, agent: 'claude' })),
    aider: [
      { id: 'gpt-4o', name: 'OpenAI GPT-4o', agent: 'aider' },
      { id: 'o3-mini', name: 'OpenAI o3-mini', agent: 'aider' },
      { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6', agent: 'aider' },
      { id: 'deepseek-chat', name: 'DeepSeek V3', agent: 'aider' }
    ]
  };

  lastModelsCheck = now;
  res.json(cachedModels);
});
