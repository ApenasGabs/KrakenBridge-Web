import { Router, type Request, type Response } from 'express';
import { spawn, execSync } from 'child_process';
import readline from 'readline';
import { randomUUID } from 'crypto';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { historyService, buildHistoryFallbackPrompt } from '../services/historyService.js';
import { quotaService } from '../services/quotaService.js';
import { accountService } from '../services/accountService.js';
import { identityService } from '../services/identityService.js';
import { activeProcesses, activeSessions } from '../services/sessionState.js';
import { evolutionService } from '../services/evolutionService.js';
import { workspaceManager } from '../services/workspaceManager.js';
import { pushNotificationService } from '../services/pushNotificationService.js';
import { coucouPhoneLinkService } from '../services/coucouPhoneLinkService.js';
import { paperclipService } from '../services/paperclipService.js';
import { claudeAuthService } from '../services/claudeAuthService.js';
import { claudeGuardrailsService } from '../services/claudeGuardrailsService.js';
import { mcpService } from '../services/mcpService.js';
import { createClaudeStreamTranslator, isClaudeStreamLine } from '../services/claudeStreamAdapter.js';
import {
  promptRefinerService,
  RefineValidationError,
  RefineCancelledError,
  RefineProvidersExhaustedError
} from '../services/promptRefinerService.js';
import { extractAgentFailureReason } from '../utils/agentFailureReason.js';
import {
  DEFAULT_AGY_HIGH_MODEL,
  DEFAULT_CLAUDE_MODEL,
  resolveAgyModelFallback,
  resolveClaudeModelFallback
} from '../config/models.js';
import { getLivingAgyModels } from './config.js';
import { getLivingClaudeModels } from '../services/claudeModelsService.js';
import {
  sanitizeChatAttachments,
  buildPromptWithAttachments
} from '../services/imageMediaService.js';
import type { AgentDriver, AgentType, ToolCall, ChatRequestBody } from '../types/chat.js';
import type { ConversationSession } from '../types/session.js';

export const chatRouter = Router();
export { activeSessions };

const WORKSPACE_DIR = process.env.WORKSPACE_DIR || '/workspace';
/**
 * Recupera recursivamente todos os PIDs de processos-filhos e descendentes de um PID pai.
 */
function getAllDescendantPids(parentPid: number): number[] {
  const pids: number[] = [];
  try {
    const stdout = execSync(`pgrep -P ${parentPid}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const directChildren = stdout
      .split(/\r?\n/)
      .map(s => parseInt(s.trim(), 10))
      .filter(n => !isNaN(n) && n > 0);

    for (const childPid of directChildren) {
      pids.push(childPid);
      pids.push(...getAllDescendantPids(childPid));
    }
  } catch {
    // pgrep retorna 1 quando nenhum filho é encontrado (cenário normal)
  }
  return pids;
}

/**
 * Encerra de forma recursiva e garantida toda a árvore de processos (process tree kill).
 * Evita que servidores MCP e processos de background fiquem órfãos consumindo RAM.
 */
export function killProcessTree(pid: number, signal: NodeJS.Signals = 'SIGTERM'): void {
  try {
    const descendants = getAllDescendantPids(pid);
    for (const descPid of descendants.reverse()) {
      try {
        process.kill(descPid, signal);
      } catch {}
    }
    try {
      process.kill(pid, signal);
    } catch {}
  } catch (err) {
    console.warn(`[KrakenBridge] Aviso ao encerrar árvore de processos ${pid}:`, (err as Error).message);
  }
}


// Construtor flexível de argumentos para os drivers CLI dos agentes
export const AGENT_DRIVERS: Record<AgentType, AgentDriver> = {
  antigravity: {
    cmd: 'agy',
    buildArgs: ({ prompt, agyConvId, continueSession, model, effort, mode, sandbox, skipPermissions }) => {
      const args = ['-p', prompt, '--output-format', 'stream-json'];

      if (skipPermissions !== false) {
        args.push('--dangerously-skip-permissions');
      }

      // Validação dinâmica do modelo: aceita qualquer modelo oficial (Gemini 4 Hydrogen/Neon/Carbon, Claude, etc.)
      const isSanitaryModel = typeof model === 'string' && /^[a-zA-Z0-9_.-]+$/.test(model.trim());
      const safeModel = isSanitaryModel ? model.trim() : DEFAULT_AGY_HIGH_MODEL;
      args.push('--model', safeModel);

      // agy só aceita esforço válido (low, medium, high, xhigh, max)
      if (effort && effort !== 'default' && ['low', 'medium', 'high', 'xhigh', 'max'].includes(effort)) {
        args.push('--effort', effort);
      }

      // agy só aceita --mode accept-edits ou --mode plan
      if (mode && (mode === 'accept-edits' || mode === 'plan')) {
        args.push('--mode', mode);
      }

      if (sandbox) {
        args.push('--sandbox');
      }
      if (continueSession) {
        args.push('--continue');
      } else if (agyConvId) {
        args.push('--conversation', agyConvId);
      }

      return args;
    },
    buildEnv: (env) => ({ ...env, HOME: env.HOME || '/root' })
  },

  claude: {
    cmd: 'claude',
    buildArgs: ({ prompt, model, skipPermissions, claudeSessionId }) => {
      // stream-json (+ --verbose, exigido pelo CLI em modo -p) faz cada narração e
      // ferramenta chegar em tempo real; em modo texto só o resultado final aparecia (#184).
      const args = ['-p', prompt, '--output-format', 'stream-json', '--verbose'];
      // Issue #188: retoma a sessão nativa para preservar o histórico entre turnos
      if (claudeSessionId) {
        args.push('--resume', claudeSessionId);
      }
      if (skipPermissions !== false) {
        args.push('--dangerously-skip-permissions');
      }
      if (model) {
        args.push('--model', model);
      }
      // Cascata inteligente de fallback para Claude Code
      const requested = model || 'claude-3-7-sonnet-20250219';
      if (requested.includes('3-7') || requested.includes('opus') || requested.includes('5-5')) {
        args.push('--fallback-model', 'claude-3-5-sonnet-20241022,claude-3-5-haiku-20241022');
      } else if (requested.includes('3-5-sonnet')) {
        args.push('--fallback-model', 'claude-3-5-haiku-20241022');
      }
      return args;
    },
    buildEnv: (env) => {
      const e: Record<string, string | undefined> = {
        ...env,
        HOME: env.HOME || '/root',
        CLAUDE_CONFIG_DIR: env.CLAUDE_CONFIG_DIR || '/root/.claude',
        IS_SANDBOX: '1'
      };
      if (env.ANTHROPIC_API_KEY) e.ANTHROPIC_API_KEY = env.ANTHROPIC_API_KEY;
      if (env.CLAUDE_CODE_OAUTH_TOKEN) e.CLAUDE_CODE_OAUTH_TOKEN = env.CLAUDE_CODE_OAUTH_TOKEN;
      return e;
    }
  },

  aider: {
    cmd: 'aider',
    buildArgs: ({ prompt, model }) => {
      const args = ['--message', prompt, '--yes-always', '--no-auto-commits'];
      if (model) {
        args.push('--model', model);
      }
      return args;
    },
    buildEnv: (env) => ({ ...env, HOME: env.HOME || '/root', OPENAI_API_KEY: env.OPENAI_API_KEY })
  }
};

/**
 * Codifica o caminho do diretório de trabalho no formato de pasta utilizado pelo Claude Code CLI
 * em `~/.claude/projects/<sanitized-cwd>`.
 * Substitui qualquer caractere diferente de [a-zA-Z0-9-_] por '-'.
 * Issue #189
 */
export const encodeClaudeProjectPath = (dir: string): string => {
  const normalized = path.resolve(dir);
  return normalized.replace(/[^a-zA-Z0-9\-_]/g, '-');
};

/**
 * Retorna o caminho absoluto do arquivo de sessão `.jsonl` esperado para uma dada sessão do Claude Code.
 * Issue #189
 */
export const getClaudeSessionFilePath = (
  sessionId: string,
  workDir: string,
  configDir?: string
): string => {
  const baseDir = configDir || process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  const encodedCwd = encodeClaudeProjectPath(workDir);
  return path.join(baseDir, 'projects', encodedCwd, `${sessionId}.jsonl`);
};

/**
 * Migra/espelha o arquivo de sessão `.jsonl` do Claude Code de `previousCwd` para `targetWorkDir`
 * quando o `WorkspaceManager` alterna o diretório de trabalho (ex: workspace real ↔ workspace efêmero).
 * Permite manter o `--resume <sessionId>` nativo sem perder o contexto entre turnos (Issue #207).
 */
export const migrateClaudeSessionIfNeeded = (
  sessionId: string | null | undefined,
  previousCwd: string | null | undefined,
  targetWorkDir: string,
  configDir?: string
): boolean => {
  if (!sessionId || !previousCwd || !targetWorkDir) return false;
  if (!/^[a-zA-Z0-9._-]+$/.test(sessionId)) return false;

  const resolvedPrev = path.resolve(previousCwd);
  const resolvedTarget = path.resolve(targetWorkDir);
  if (resolvedPrev === resolvedTarget) return false;

  const srcFile = getClaudeSessionFilePath(sessionId, resolvedPrev, configDir);
  if (!fs.existsSync(srcFile)) return false;

  const dstFile = getClaudeSessionFilePath(sessionId, resolvedTarget, configDir);
  const tmpFile = `${dstFile}.tmp-${randomUUID().slice(0, 8)}`;

  try {
    fs.mkdirSync(path.dirname(dstFile), { recursive: true });
    fs.copyFileSync(srcFile, tmpFile);
    fs.renameSync(tmpFile, dstFile);
    return true;
  } catch (err) {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {}
    console.warn('[KrakenBridge] Falha ao migrar sessão Claude entre cwds:', (err as Error)?.message || err);
    return false;
  }
};

export interface ResolveNativeSessionOptions {
  checkDisk?: boolean;
  claudeConfigDir?: string;
}

/**
 * Resolve o ID da sessão nativa do agente ativo (Issue #188, Issue #189): `agyConvId` para o AGY,
 * `claudeSessionId` para o Claude Code. O Claude só retoma sessões criadas no mesmo cwd,
 * então um workspace efêmero diferente do original força uma sessão nova.
 * Quando `options.checkDisk` é true, valida também a presença física do arquivo .jsonl no disco.
 */
export const resolveNativeSessionId = (
  agent: AgentType,
  session: Pick<ConversationSession, 'agyConvId' | 'claudeSessionId' | 'claudeSessionCwd' | 'agent'> | null | undefined,
  workDir: string,
  options?: ResolveNativeSessionOptions
): string | null => {
  if (!session) return null;
  // Se houve troca de agente desde o último turno salvo, a sessão nativa do novo agente
  // não contém os turnos intermediários gerados pelo agente anterior.
  if (session.agent && session.agent !== agent) return null;
  if (agent === 'antigravity') return session.agyConvId || null;
  if (agent === 'claude') {
    if (!session.claudeSessionId) return null;
    if (session.claudeSessionCwd && path.resolve(session.claudeSessionCwd) !== path.resolve(workDir)) return null;
    if (options?.checkDisk) {
      const sessionFile = getClaudeSessionFilePath(session.claudeSessionId, workDir, options.claudeConfigDir);
      if (!fs.existsSync(sessionFile)) {
        return null;
      }
    }
    return session.claudeSessionId;
  }
  return null;
};

// Endpoint principal de Chat com SSE Streaming
chatRouter.post('/', async (req: Request, res: Response) => {
  const {
    prompt: rawPrompt = '',
    attachments: rawAttachments,
    conversationId: clientConvId,
    continueSession,
    agent = 'antigravity',
    model,
    effort,
    mode,
    sandbox,
    skipPermissions,
    disableSlashCommands,
    subproject,
    chatMode = 'agent',
    accountEmail,
    force = false
  } = (req.body || {}) as ChatRequestBody;

  const attachments = sanitizeChatAttachments(rawAttachments);
  const prompt = typeof rawPrompt === 'string' ? rawPrompt : '';

  if (!prompt.trim() && attachments.length === 0) {
    return res.status(400).json({ error: 'Prompt ou pelo menos uma imagem anexada é obrigatório.' });
  }

  // Bloqueio preventivo durante Pod Drain ou Auto-Reload
  const evoState = await evolutionService.getState();
  if (evoState.isDraining || evoState.status === 'draining' || evoState.status === 'reloading') {
    return res.status(503).json({
      error: 'O sistema está em processo de reinício/drenagem (Pod Drain). O envio de novas mensagens está temporariamente pausado.',
      isDraining: true,
      status: evoState.status,
      activeTasksCount: evoState.activeTasksCount,
      taskDescription: evoState.taskDescription
    });
  }

  if (clientConvId && activeSessions.has(clientConvId)) {
    const existing = activeSessions.get(clientConvId);
    const isAlreadyDead = existing?.child && (existing.child.killed || existing.child.exitCode !== null);

    if (force || isAlreadyDead) {
      console.log(`[KrakenBridge] ${force ? 'Forçando envio' : 'Limpando processo encerrado'} na conversa ${clientConvId}.`);
      if (existing) {
        try {
          existing.child.kill('SIGTERM');
          setTimeout(() => {
            try {
              if (!existing.child.killed && existing.child.exitCode === null) {
                existing.child.kill('SIGKILL');
              }
            } catch {}
          }, 200);
        } catch (e) {
          console.warn('[KrakenBridge] Erro ao encerrar processo anterior:', (e as Error).message);
        }
        activeSessions.delete(clientConvId);
        if (existing.reqId) activeProcesses.delete(existing.reqId);
        try {
          if (existing.res && !existing.res.writableEnded && !existing.res.destroyed) {
            existing.res.write(`data: ${JSON.stringify({ event: 'interrupted', message: 'Interrompido por envio forçado' })}\n\n`);
            existing.res.end();
          }
        } catch {}
      }
    } else {
      return res.status(409).json({
        error: 'Esta conversa já possui uma tarefa em execução. Aguarde a conclusão, use "Forçar Envio" ou clique em Parar.'
      });
    }
  }

  const existingSession = clientConvId ? await historyService.get(clientConvId) : null;
  const conversationId = clientConvId || randomUUID();
  const agyConvId = existingSession?.agyConvId || null;
  const activeChatMode = chatMode || existingSession?.mode || 'agent';
  const activeAccountEmail = accountEmail || null;
  const reqId = randomUUID();

  // Determinação inteligente do subprojeto / workspace
  let activeSubproject = subproject || existingSession?.subproject || '';
  if (!activeSubproject) {
    try {
      const availableProjects = await historyService.getAvailableProjects();
      const detected = historyService.detectProject(prompt, availableProjects);
      if (detected) {
        activeSubproject = detected;
        console.log(`[KrakenBridge] Subprojeto auto-detectado a partir do prompt: "${activeSubproject}"`);
      }
    } catch (e) {
      console.warn('[KrakenBridge] Falha ao auto-detectar subprojeto:', (e as Error).message);
    }
  }

  // Configuração resiliente do diretório de trabalho
  let workDir = WORKSPACE_DIR;
  if (activeSubproject === 'KrakenBridge-Web' || activeSubproject === 'app') {
    const workspaceKraken = path.join(WORKSPACE_DIR, 'KrakenBridge-Web');
    if (activeSubproject === 'KrakenBridge-Web' && fs.existsSync(workspaceKraken)) {
      workDir = workspaceKraken;
    } else {
      workDir = '/app';
    }
  } else if (activeSubproject) {
    if (path.isAbsolute(activeSubproject) && fs.existsSync(activeSubproject)) {
      workDir = activeSubproject;
    } else {
      const candidate = path.join(WORKSPACE_DIR, activeSubproject);
      if (fs.existsSync(candidate)) {
        workDir = candidate;
      } else {
        workDir = WORKSPACE_DIR;
      }
    }
  }

  // Garantia absoluta de que workDir existe para evitar erro ENOENT no spawn
  if (!fs.existsSync(workDir)) {
    workDir = fs.existsSync(WORKSPACE_DIR) ? WORKSPACE_DIR : '/app';
  }

  // Alocação inteligente e isolamento de workspace (Issue #59)
  const workspaceAlloc = await workspaceManager.acquireWorkspace(conversationId, workDir, {
    subproject: activeSubproject
  });
  const effectiveWorkDir = workspaceAlloc.workDir;
  if (workspaceAlloc.isEphemeral) {
    console.log(`[KrakenBridge] [Workspace Efêmero] Ativado para a conversa ${conversationId}: ${effectiveWorkDir} (base: ${workDir})`);
  }

  // Resolve e valida o modelo compatível com o motor antes de persistir no histórico
  let effectiveModel =
    model || (agent === 'claude' ? DEFAULT_CLAUDE_MODEL : agent === 'antigravity' ? DEFAULT_AGY_HIGH_MODEL : '');
  let modelFallbackNotice = '';
  if (agent === 'antigravity') {
    try {
      const livingModels = await getLivingAgyModels();
      const resolved = resolveAgyModelFallback(model, livingModels);
      effectiveModel = resolved.model;
      if (resolved.fallbackFrom) {
        console.warn(`[KrakenBridge] Modelo "${resolved.fallbackFrom}" indisponível no agy; usando fallback "${effectiveModel}".`);
        modelFallbackNotice = `> ⚠️ **Aviso de Modelo:** O modelo \`${resolved.fallbackFrom}\` não está mais disponível nesta versão do \`agy\`. Usando automaticamente \`${effectiveModel}\`.\n\n`;
      }
    } catch (err) {
      console.warn('[KrakenBridge] Falha ao validar modelo no catálogo vivo do agy:', (err as Error)?.message || err);
    }
  } else if (agent === 'claude') {
    try {
      const liveClaudeModels = await getLivingClaudeModels();
      const resolved = resolveClaudeModelFallback(model, liveClaudeModels);
      effectiveModel = resolved.model;
      if (resolved.fallbackFrom) {
        console.warn(`[KrakenBridge] Modelo "${resolved.fallbackFrom}" incompatível com Claude Code CLI; usando fallback "${effectiveModel}".`);
        modelFallbackNotice = `> ⚠️ **Aviso de Modelo:** O modelo \`${resolved.fallbackFrom}\` não é compatível com o **Claude Code CLI**. Usando automaticamente \`${effectiveModel}\`.\n\n`;
      }
    } catch (err) {
      console.warn('[KrakenBridge] Falha ao validar modelo no catálogo vivo do Claude:', (err as Error)?.message || err);
      const resolved = resolveClaudeModelFallback(model);
      effectiveModel = resolved.model;
      if (resolved.fallbackFrom) {
        modelFallbackNotice = `> ⚠️ **Aviso de Modelo:** O modelo \`${resolved.fallbackFrom}\` não é compatível com o **Claude Code CLI**. Usando automaticamente \`${effectiveModel}\`.\n\n`;
      }
    }
  }

  // Salvar mensagem do usuário no histórico com accountEmail e anexos de imagem
  await historyService.addMessage(conversationId, {
    id: randomUUID(),
    role: 'user',
    text: prompt,
    content: prompt,
    ...(attachments.length > 0 ? { attachments } : {}),
    timestamp: new Date().toISOString()
  }, { agent, model: effectiveModel, effort, mode, chatMode: activeChatMode, subproject: activeSubproject, agyConvId, accountEmail: activeAccountEmail });

  // Criar entrada inicial do assistente para permitir persistência contínua
  const assistantMsgId = randomUUID();
  await historyService.updateLastAssistantMessage(conversationId, {
    id: assistantMsgId,
    role: 'assistant',
    text: '',
    content: '',
    agent,
    model: effectiveModel,
    toolCalls: [],
    timestamp: new Date().toISOString()
  });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const activeTags = existingSession?.tags || [];

  const normalizedPrompt = prompt.trim().toLowerCase();
  const isPaperclipStatusCommand =
    normalizedPrompt === '/paperclip status' ||
    normalizedPrompt === '/paperclip' ||
    normalizedPrompt.startsWith('/paperclip status') ||
    normalizedPrompt === 'o que o paperclip está fazendo?' ||
    normalizedPrompt === 'o que o paper clip está fazendo?' ||
    normalizedPrompt === 'o que o paperclip esta fazendo?' ||
    normalizedPrompt === 'o que o paper clip esta fazendo?' ||
    normalizedPrompt === 'status do paperclip' ||
    normalizedPrompt === 'status do paper clip';

  if (isPaperclipStatusCommand) {
    const summary = paperclipService.getPaperclipSummary();
    res.write(`data: ${JSON.stringify({ 
      event: 'session_start', 
      conversation_id: conversationId, 
      reqId, 
      subproject: activeSubproject, 
      chatMode: activeChatMode, 
      tags: activeTags,
      isEphemeral: false,
      workDir: effectiveWorkDir
    })}\n\n`);

    res.write(`data: ${JSON.stringify({ text: summary })}\n\n`);

    await historyService.updateLastAssistantMessage(conversationId, {
      id: assistantMsgId,
      role: 'assistant',
      text: summary,
      content: summary,
      agent: 'kraken',
      model: 'paperclip-realtime',
      toolCalls: [],
      timestamp: new Date().toISOString()
    });

    res.write(`data: ${JSON.stringify({ event: 'done', code: 0, conversation_id: conversationId })}\n\n`);
    res.end();
    return;
  }

  // Diretiva de Identidade (Kraken) e Modo Operacional
  const systemDirective = await identityService.buildSystemDirective({
    conversationId,
    activeChatMode,
    subproject: activeSubproject,
    tags: activeTags
  });

  // Injeta a diretiva completa do sistema no primeiro turno da sessão nativa do agente ativo
  // ou quando não houver sessão compatível no cwd (ex: workspace efêmero, arquivo inexistente ou troca de agente).
  const isAgentSwitch = Boolean(existingSession?.agent && existingSession.agent !== agent);
  let sessionForResolution = existingSession;

  // Issue #207: se o cwd mudou (ex: workspace real <-> efêmero), migra o .jsonl da sessão
  // do Claude para o novo projeto codificado para manter o `--resume` nativo funcionando.
  if (
    agent === 'claude' &&
    !isAgentSwitch &&
    existingSession?.claudeSessionId &&
    existingSession?.claudeSessionCwd &&
    path.resolve(existingSession.claudeSessionCwd) !== path.resolve(effectiveWorkDir)
  ) {
    const migrated = migrateClaudeSessionIfNeeded(
      existingSession.claudeSessionId,
      existingSession.claudeSessionCwd,
      effectiveWorkDir
    );
    if (migrated) {
      sessionForResolution = { ...existingSession, claudeSessionCwd: effectiveWorkDir };
      await historyService.save({
        id: conversationId,
        claudeSessionCwd: effectiveWorkDir
      }).catch((err) => {
        console.warn('[KrakenBridge] Falha ao atualizar claudeSessionCwd após migração:', (err as Error)?.message || err);
      });
    }
  }

  const nativeSessionId = resolveNativeSessionId(agent, sessionForResolution, effectiveWorkDir, { checkDisk: true });
  const claudeSessionId = agent === 'claude' ? nativeSessionId : null;
  const effectiveAgyConvId = (agent === 'antigravity' && !isAgentSwitch) ? (nativeSessionId || null) : null;
  const hasNativeSession = Boolean(agent === 'antigravity' ? effectiveAgyConvId : claudeSessionId);
  const shouldInjectDirective = !hasNativeSession;

  // Fallback de histórico para troca de agente, cwd efêmero ou sessão nativa ausente (Issue #189)
  let historyFallbackBlock = '';
  if (!hasNativeSession && existingSession?.messages && existingSession.messages.length > 0) {
    historyFallbackBlock = buildHistoryFallbackPrompt(existingSession.messages);
  }

  const promptWithAttachments = buildPromptWithAttachments(prompt, attachments);
  let effectivePrompt = promptWithAttachments;
  if (shouldInjectDirective) {
    effectivePrompt = `${systemDirective}${historyFallbackBlock ? `${historyFallbackBlock}\n\n` : ''}${promptWithAttachments}`;
  } else if (historyFallbackBlock) {
    effectivePrompt = `${historyFallbackBlock}\n\n${promptWithAttachments}`;
  }

  const driver = AGENT_DRIVERS[agent] || AGENT_DRIVERS.antigravity;
  const args = driver.buildArgs({
    prompt: effectivePrompt,
    conversationId,
    agyConvId: effectiveAgyConvId,
    claudeSessionId,
    continueSession,
    model: effectiveModel,
    effort,
    mode,
    sandbox,
    skipPermissions,
    disableSlashCommands
  });

  // Prepara HOME isolado caso uma conta específica tenha sido selecionada
  const processEnv: NodeJS.ProcessEnv = { ...process.env };
  if (agent === 'antigravity' && activeAccountEmail) {
    try {
      const isolatedHome = await accountService.prepareAccountHome(activeAccountEmail);
      processEnv.HOME = isolatedHome;
      console.log(`[KrakenBridge] Executando Antigravity sob conta isolada: ${activeAccountEmail} (HOME: ${isolatedHome})`);
    } catch (err) {
      console.warn(`[KrakenBridge] Erro ao isolar conta ${activeAccountEmail}:`, (err as Error).message);
    }
  }

  console.log(`[KrakenBridge] Motor: ${agent} | Conta: ${activeAccountEmail || 'padrão'} | Conv: ${conversationId} | Cwd: ${effectiveWorkDir}${workspaceAlloc.isEphemeral ? ' (Efêmero)' : ''} | Prompt: "${prompt.slice(0, 50)}..."`);

  // Se já havia uma sessão ativa na mesma conversa, encerra a árvore anterior para evitar concorrência e vazamento de RAM
  if (activeSessions.has(conversationId)) {
    const prevSession = activeSessions.get(conversationId)!;
    prevSession.stopReason = 'forced_turn';
    console.log(`[KrakenBridge] [ProcessTree] Encerrando sessão anterior para ${conversationId} (PID: ${prevSession.child.pid}) por envio prioritário forçado`);
    try {
      if (prevSession.child.pid) {
        killProcessTree(prevSession.child.pid, 'SIGTERM');
      } else {
        prevSession.child.kill('SIGTERM');
      }
    } catch {}
    activeSessions.delete(conversationId);
    if (prevSession.reqId) activeProcesses.delete(prevSession.reqId);
  }

  if (agent === 'claude') {
    await claudeAuthService.ensurePersistentStorage().catch((err) => {
      console.warn('[KrakenBridge] Aviso ao assegurar persistência do Claude:', err?.message || err);
    });
    // Garante hooks de guardrail (narração + code review) antes de cada execução (#184)
    await claudeGuardrailsService.ensureProvisioned().catch((err) => {
      console.warn('[KrakenBridge] Aviso ao provisionar guardrails do Claude:', err?.message || err);
    });
    // Garante sincronização dos servidores MCP essenciais (Anytype + AI Memory) em ~/.claude.json e $CLAUDE_CONFIG_DIR/.claude.json (#200, #218)
    await mcpService.ensureClaudeCoreMcpServers().catch((err) => {
      console.warn('[KrakenBridge] Aviso ao provisionar MCPs essenciais para o Claude:', err?.message || err);
    });
  }

  const executionStartTime = Date.now();
  const clientIp = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || 'unknown';
  const userAgent = req.get('user-agent') || 'unknown';

  const child = spawn(driver.cmd, args, {
    cwd: effectiveWorkDir,
    env: driver.buildEnv(processEnv)
  });

  const sessionEntry: import('../types/chat.js').ActiveSession = {
    reqId,
    child,
    res,
    startTime: executionStartTime,
    agent,
    model: effectiveModel,
    conversationId,
    accumulatedText: '',
    thinkingText: '',
    toolCalls: [],
    stderrBuffer: [],
    clientIp,
    userAgent
  };

  activeProcesses.set(reqId, child);
  activeSessions.set(conversationId, sessionEntry);

  // Função para envio seguro de SSE (não quebra caso o cliente desconecte)
  const safeWrite = (chunk: string) => {
    try {
      const sess = activeSessions.get(conversationId);
      const targetRes = sess?.res || res;
      if (targetRes && !targetRes.writableEnded && !targetRes.destroyed) {
        targetRes.write(chunk);
      }
    } catch {
      // Conexão encerrada pelo cliente, ignorar
    }
  };

  // Enviar evento de início com os IDs, subprojeto resolvido, tags ativas e status do workspace
  safeWrite(`data: ${JSON.stringify({ 
    event: 'session_start', 
    conversation_id: conversationId, 
    reqId, 
    subproject: activeSubproject, 
    chatMode: activeChatMode, 
    tags: activeTags,
    isEphemeral: workspaceAlloc.isEphemeral,
    workDir: effectiveWorkDir
  })}\n\n`);

  // Disparo de notificação móvel de início de tarefa via Web Push
  pushNotificationService.notifyTaskStart({
    conversationId,
    agent,
    subproject: activeSubproject
  }).catch(() => {});

  // Notifica o aplicativo móvel via Coucou Phone Link TLS
  coucouPhoneLinkService.startSession(conversationId, agent, effectiveWorkDir);

  // Keep-alive heartbeat para conexões de longa duração
  const pingInterval = setInterval(() => {
    safeWrite(': ping\n\n');
  }, 15000);
  sessionEntry.pingInterval = pingInterval;

  let accumulatedText = modelFallbackNotice;
  let thinkingText = '';
  if (modelFallbackNotice) {
    sessionEntry.accumulatedText = accumulatedText;
    safeWrite(`data: ${JSON.stringify({ event: 'step_update', step_update: { step_type: 'agent_response', text_delta: modelFallbackNotice } })}\n\n`);
  }
  const toolCalls: ToolCall[] = [];
  let lastUsage: Record<string, any> | null = null;
  let saveTimeout: NodeJS.Timeout | null = null;
  let pendingSessionSave: Promise<unknown> | null = null;

  // Persistência contínua com debounce
  const scheduleSave = () => {
    sessionEntry.accumulatedText = accumulatedText;
    sessionEntry.thinkingText = thinkingText;
    sessionEntry.toolCalls = [...toolCalls];
    if (saveTimeout) return;
    saveTimeout = setTimeout(async () => {
      saveTimeout = null;
      try {
        await historyService.updateLastAssistantMessage(conversationId, {
          text: accumulatedText,
          content: accumulatedText,
          thinking: thinkingText,
          agent,
          model: effectiveModel,
          toolCalls
        });
      } catch (err) {
        console.warn('[KrakenBridge] Erro no auto-save do histórico:', (err as Error).message);
      }
    }, 400);
  };

  // Monitora stdout bruto para detectar solicitações de autenticação inline
  child.stdout.on('data', (data: Buffer) => {
    const text = data.toString();
    const match = text.match(/(https:\/\/accounts\.google\.com\/o\/oauth2\/auth[^\s\r\n]+)/);
    if (match) {
      safeWrite(`data: ${JSON.stringify({ event: 'auth_required', authUrl: match[1], reqId })}\n\n`);
    }
  });

  const rl = readline.createInterface({ input: child.stdout });

  type AgentStreamEvent = {
    event?: string;
    conversation_id?: string;
    session_id?: string;
    cwd?: string;
    step_update?: {
      step_type?: string;
      text_delta?: string;
      thinking_delta?: string;
      thinking?: string;
      usage?: Record<string, any>;
      tool_name?: string;
      step_index?: number;
      duration_seconds?: number;
      state?: string;
      tool_info?: {
        parameters?: Record<string, any>;
        output?: string;
      };
    };
    result?: {
      response?: string;
      usage?: Record<string, any>;
    };
  };

  // Issue #184: o Claude Code emite stream-json próprio; traduzimos para o schema do AGY
  // para que narração e ferramentas apareçam em tempo real na UI.
  const claudeTranslator = agent === 'claude' ? createClaudeStreamTranslator() : null;

  // Trata um evento já normalizado (schema do AGY)
  const handleAgentEvent = (parsed: AgentStreamEvent) => {
    try {
      if (parsed.event === 'guardrail_warning') {
        const message = String((parsed as Record<string, unknown>).message || 'violação de guardrail');
        console.warn(`[KrakenBridge][guardrail] conversa ${conversationId}:`, message);
        // Torna a violação visível ao usuário em tempo real e no histórico (#184)
        handleAgentEvent({ event: 'step_update', step_update: { step_type: 'agent_response', text_delta: `\n\n> ⚠️ **Kraken Guard:** ${message}\n\n` } });
      }

      // Salva ID interno do agy para continuações futuras
      if (parsed.event === 'init' && parsed.conversation_id) {
        historyService.save({ id: conversationId, agyConvId: parsed.conversation_id });
      }

      // Salva session_id nativo do Claude Code para `--resume` nos próximos turnos (Issue #188)
      if (parsed.event === 'claude_session' && parsed.session_id) {
        pendingSessionSave = historyService.save({
          id: conversationId,
          claudeSessionId: parsed.session_id,
          claudeSessionCwd: parsed.cwd || effectiveWorkDir
        }).catch((err) => {
          console.warn('[KrakenBridge] Falha ao persistir claudeSessionId:', (err as Error)?.message || err);
        });
        return;
      }

      // Coleta respostas para persistência no histórico
      if (parsed.event === 'step_update' && parsed.step_update) {
        const su = parsed.step_update;
        if (su.step_type === 'agent_response') {
          if (su.text_delta) {
            accumulatedText += su.text_delta;
          }
          if (su.thinking_delta) {
            thinkingText += su.thinking_delta;
          }
          if (su.thinking) {
            thinkingText = su.thinking;
          }
          scheduleSave();
        }
        if (su.usage) {
          lastUsage = su.usage;
        }
        if (su.step_type === 'tool') {
          const params = su.tool_info?.parameters || {};

          // Disparo de notificação móvel quando o agente mutar arquivos locais
          if (params.TargetFile && (su.tool_name === 'write_to_file' || su.tool_name === 'replace_file_content')) {
            pushNotificationService.notifyFileMutation({
              conversationId,
              agent,
              file: params.TargetFile,
              toolName: su.tool_name
            }).catch(() => {});
          }
          let cmd = params.CommandLine;
          if (!cmd) {
            if (params.TargetFile) {
              cmd = `${params.TargetFile}${params.Instruction ? ` (${params.Instruction})` : (params.Description ? ` (${params.Description})` : '')}`;
            } else if (params.AbsolutePath) {
              cmd = `${params.AbsolutePath}${params.StartLine ? ` [L${params.StartLine}-${params.EndLine || params.StartLine}]` : ''}`;
            } else if (params.ServerName && params.ToolName) {
              cmd = `${params.ServerName}:${params.ToolName}`;
            } else if (params.query) {
              cmd = params.query;
            } else if (params.Url) {
              cmd = params.Url;
            } else if (params.toolAction) {
              cmd = `${params.toolAction}${params.toolSummary ? `: ${params.toolSummary}` : ''}`;
            } else {
              cmd = '';
            }
          }
          const out = su.tool_info?.output || '';
          const stepIdx = su.step_index;
          const existingIdx = toolCalls.findIndex(t => t.step_index !== undefined && t.step_index === stepIdx);

          if (existingIdx >= 0) {
            toolCalls[existingIdx] = {
              ...toolCalls[existingIdx],
              name: su.tool_name || toolCalls[existingIdx].name,
              command: cmd || toolCalls[existingIdx].command,
              parameters: Object.keys(params).length > 0 ? params : toolCalls[existingIdx].parameters,
              output: out || toolCalls[existingIdx].output,
              duration: su.duration_seconds || toolCalls[existingIdx].duration,
              state: su.state
            };
          } else {
            toolCalls.push({
              step_index: stepIdx,
              name: su.tool_name || 'tool',
              command: cmd,
              parameters: params,
              output: out,
              duration: su.duration_seconds,
              state: su.state
            });
          }
          // Notifica os passos ao smartphone no aplicativo Coucou
          coucouPhoneLinkService.recordStep(conversationId, {
            tool: su.tool_name,
            file: params.TargetFile,
            command: cmd,
            state: su.state
          });
          scheduleSave();
        }
      } else if (parsed.event === 'result') {
        if (parsed.result?.response && (!accumulatedText || parsed.result.response.length > accumulatedText.length || accumulatedText.trim() === '')) {
          accumulatedText = parsed.result.response;
        }
        if (parsed.result?.usage) {
          lastUsage = parsed.result.usage;
        }
        scheduleSave();
      }

      safeWrite(`data: ${JSON.stringify(parsed)}\n\n`);
    } catch (err) {
      console.warn('[KrakenBridge] Falha ao processar evento do agente:', (err as Error)?.message || err);
    }
  };

  // Stream de eventos JSON emitidos pelo CLI do Agente
  rl.on('line', (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let raw: unknown;
    try {
      raw = JSON.parse(trimmed);
    } catch {
      raw = undefined;
    }
    if (!raw || typeof raw !== 'object') {
      // Linhas não-JSON (saída terminal direta do Aider)
      accumulatedText += trimmed + '\n';
      scheduleSave();
      safeWrite(`data: ${JSON.stringify({ event: 'raw', text: trimmed })}\n\n`);
      return;
    }
    if (claudeTranslator && isClaudeStreamLine(raw)) {
      for (const ev of claudeTranslator(raw)) {
        handleAgentEvent(ev as AgentStreamEvent);
      }
      return;
    }
    handleAgentEvent(raw as AgentStreamEvent);
  });

  // Repassar logs do stderr e armazenar buffer para diagnóstico de encerramentos reais (cota, auth, OOM)
  child.stderr.on('data', (data: Buffer) => {
    const text = data.toString();
    const session = activeSessions.get(conversationId);
    if (session) {
      if (!session.stderrBuffer) session.stderrBuffer = [];
      const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
      session.stderrBuffer.push(...lines);
      if (session.stderrBuffer.length > 60) {
        session.stderrBuffer = session.stderrBuffer.slice(-60);
      }
    }
    const match = text.match(/(https:\/\/accounts\.google\.com\/o\/oauth2\/auth[^\s\r\n]+)/);
    if (match) {
      safeWrite(`data: ${JSON.stringify({ event: 'auth_required', authUrl: match[1], reqId })}\n\n`);
    }
    if (/invalid model selection|model.*not found|unknown model|unsupported model|error:/i.test(text)) {
      console.error(`[KrakenBridge][${agent} stderr] ${text.trim()}`);
    }
    safeWrite(`data: ${JSON.stringify({ event: 'stderr', text })}\n\n`);
  });

  child.on('close', async (code: number | null) => {
    clearInterval(pingInterval);
    if (saveTimeout) {
      clearTimeout(saveTimeout);
      saveTimeout = null;
    }
    if (child.pid) {
      killProcessTree(child.pid, 'SIGTERM');
    }

    // Captura metadados da sessão antes de desalocar
    const session = activeSessions.get(conversationId);
    const stopReason = session?.stopReason;
    const stderrLines = session?.stderrBuffer ? [...session.stderrBuffer] : [];

    if (pendingSessionSave) {
      await pendingSessionSave;
    }

    // Sessão do Claude expirada/removida: descarta o ID para o próximo turno iniciar do zero (Issue #188)
    if (agent === 'claude' && claudeSessionId && code !== 0 && stderrLines.some(l => /no conversation found/i.test(l))) {
      await historyService.clearClaudeSession(conversationId).catch(() => {});
    }

    activeProcesses.delete(reqId);
    activeSessions.delete(conversationId);
    workspaceManager.releaseWorkspace(conversationId).catch((err) => {
      console.warn('[KrakenBridge] Erro ao liberar workspace no close:', err?.message || err);
    });

    // Recuperar quaisquer dados faltantes diretamente do transcript do agy
    if (agent === 'antigravity') {
      try {
        const fromTranscript = await historyService.getLatestAssistantFromTranscript(agyConvId || conversationId);
        if (fromTranscript) {
          if ((!accumulatedText || accumulatedText.trim() === '') && fromTranscript.text) {
            accumulatedText = fromTranscript.text;
          }
          if ((!thinkingText || thinkingText.trim() === '') && fromTranscript.thinking) {
            thinkingText = fromTranscript.thinking;
          }
          if (Array.isArray(fromTranscript.toolCalls) && fromTranscript.toolCalls.length > 0) {
            for (const tct of fromTranscript.toolCalls) {
              const localTc = toolCalls.find(l => l.name === tct.name && (!l.command || l.command === tct.command));
              if (localTc && !localTc.output && tct.output) {
                localTc.output = tct.output;
              }
            }
          }
        }
      } catch (e) {
        console.warn('[KrakenBridge] Aviso ao sincronizar transcript no close:', (e as Error).message);
      }
    }

    if (code !== 0 && code !== null) {
      console.error(`[KrakenBridge] Processo ${agent} (model=${effectiveModel}, conv=${conversationId}) encerrou com código ${code}. Stderr: ${stderrLines.join(' | ') || '(vazio)'}`);
    }

    // Se nenhum texto foi gerado, ou houve falha/interrupção, define o motivo real detalhado
    let failureDelta = '';
    if (!accumulatedText || accumulatedText.trim() === '' || (modelFallbackNotice && accumulatedText.trim() === modelFallbackNotice.trim())) {
      if (thinkingText && thinkingText.trim()) {
        failureDelta = thinkingText;
        accumulatedText += thinkingText;
      } else if ((code !== 0 && code !== null) || stopReason) {
        failureDelta = extractAgentFailureReason(code, stderrLines, stopReason);
        accumulatedText += failureDelta;
      }
    } else if (stopReason || (code !== 0 && code !== null)) {
      const reasonText = extractAgentFailureReason(code, stderrLines, stopReason);
      failureDelta = `\n\n*(${reasonText})*`;
      accumulatedText += failureDelta;
    }

    // Salvar estado final do assistente no histórico
    try {
      await historyService.updateLastAssistantMessage(conversationId, {
        text: accumulatedText,
        content: accumulatedText,
        thinking: thinkingText,
        agent,
        model: effectiveModel,
        toolCalls,
        tokens: lastUsage || undefined
      });
    } catch (err) {
      console.warn('[KrakenBridge] Erro ao finalizar gravação do histórico:', (err as Error).message);
    }

    // Salvar métricas de consumo de tokens para a cota horária e semanal
    if (lastUsage) {
      try {
        await quotaService.recordUsage({
          model: effectiveModel,
          agent: agent || 'antigravity',
          subproject: activeSubproject || 'Geral',
          conversationId,
          durationMs: Date.now() - executionStartTime,
          input_tokens: lastUsage.input_tokens,
          cached_input_tokens: lastUsage.cached_input_tokens ?? lastUsage.cache_read_input_tokens,
          output_tokens: lastUsage.output_tokens,
          thinking_tokens: lastUsage.thinking_tokens,
          total_tokens: lastUsage.total_tokens
        });
      } catch (err) {
        console.warn('[KrakenBridge] Falha ao registrar cota:', (err as Error).message);
      }
    }

    // Atualização dinâmica de tags contextuais ao término do turno
    try {
      const sess = await historyService.get(conversationId);
      if (sess && Array.isArray(sess.messages) && sess.messages.length > 0) {
        const dynamicTags = historyService.extractContextualTags({
          messages: sess.messages,
          subproject: activeSubproject,
          title: sess.title,
          toolCalls
        });
        if (dynamicTags && dynamicTags.length > 0) {
          const merged = Array.from(new Set([...(sess.tags || []), ...dynamicTags]));
          sess.tags = merged;
          await historyService.save(sess);
        }
      }
    } catch (tagErr) {
      console.warn('[KrakenBridge] Aviso ao atualizar tags contextuais:', (tagErr as Error).message);
    }

    // Disparo de notificação móvel de conclusão da tarefa
    pushNotificationService.notifyTaskComplete({
      conversationId,
      agent,
      success: code === 0,
      durationMs: Date.now() - executionStartTime
    }).catch(() => {});

    // Finaliza a sessão no Coucou Phone Link para o celular
    coucouPhoneLinkService.endSession(
      conversationId,
      code === 0 ? 'finished' : 'error',
      accumulatedText ? accumulatedText.slice(0, 150) : undefined
    );

    if (((code !== 0 && code !== null) || stopReason) && failureDelta) {
      safeWrite(`data: ${JSON.stringify({ event: 'step_update', step_update: { step_type: 'agent_response', text_delta: failureDelta } })}\n\n`);
    }

    if (agent === 'claude') {
      claudeAuthService.backupCredentials().catch(() => {});
    }

    safeWrite(`data: ${JSON.stringify({ event: 'done', code, stop_reason: stopReason, conversation_id: conversationId })}\n\n`);
    try {
      if (res && !res.writableEnded && !res.destroyed) {
        res.end();
      }
    } catch {}
  });

  child.on('error', async (err: Error) => {
    clearInterval(pingInterval);
    if (saveTimeout) {
      clearTimeout(saveTimeout);
      saveTimeout = null;
    }
    if (child.pid) {
      killProcessTree(child.pid, 'SIGTERM');
    }
    activeProcesses.delete(reqId);
    activeSessions.delete(conversationId);
    workspaceManager.releaseWorkspace(conversationId).catch((err) => {
      console.warn('[KrakenBridge] Erro ao liberar workspace no error:', err?.message || err);
    });

    try {
      await historyService.updateLastAssistantMessage(conversationId, {
        text: (accumulatedText ? accumulatedText + '\n\n' : '') + `⚠️ Erro de execução: ${err.message}`,
        content: (accumulatedText ? accumulatedText + '\n\n' : '') + `⚠️ Erro de execução: ${err.message}`,
        thinking: thinkingText,
        agent,
        model: effectiveModel,
        toolCalls
      });
    } catch {}

    coucouPhoneLinkService.endSession(conversationId, 'error', err.message);

    safeWrite(`data: ${JSON.stringify({ event: 'error', error: err.message })}\n\n`);
    try {
      if (res && !res.writableEnded && !res.destroyed) {
        res.end();
      }
    } catch {}
  });

  // Quando o cliente desconecta (fecha aba, muda de tela ou recarrega a página)
  // O processo segue rodando em segundo plano para completar sua tarefa e salvar no histórico.
  res.on('close', () => {
    clearInterval(pingInterval);
    const session = activeSessions.get(conversationId);
    if (session && session.res === res) {
      session.res = null;
    }
    console.log(`[KrakenBridge] SSE desconectado pelo cliente para conv: ${conversationId} (processo ${child.pid} segue em segundo plano até concluir)`);
  });
});

// Consulta status da conversa (se há tarefa ativa/gerando no momento)
chatRouter.get('/status/:conversationId', (req: Request, res: Response) => {
  const conversationId = String(req.params.conversationId);
  const session = activeSessions.get(conversationId);
  const isRunning = !!session && (!session.child || (!session.child.killed && session.child.exitCode === null));
  res.json({
    conversationId,
    isRunning,
    agent: session?.agent,
    model: session?.model,
    startTime: session?.startTime
  });
});

// Re-acoplamento SSE resiliente para clientes que desconectaram temporariamente ou recarregaram
chatRouter.get('/stream/:conversationId', (req: Request, res: Response) => {
  const conversationId = String(req.params.conversationId);
  const session = activeSessions.get(conversationId);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const isRunning = !!session && (!session.child || (!session.child.killed && session.child.exitCode === null));
  if (!isRunning || !session) {
    res.write(`data: ${JSON.stringify({ event: 'done', conversation_id: conversationId, isRunning: false })}\n\n`);
    res.end();
    return;
  }

  // Substitui o socket de streaming ativo pelo novo socket SSE
  session.res = res;

  // Envia snapshot de sincronização com todo o estado acumulado em memória
  res.write(`data: ${JSON.stringify({
    event: 'sync_snapshot',
    conversation_id: conversationId,
    reqId: session.reqId,
    agent: session.agent,
    model: session.model,
    text: session.accumulatedText || '',
    thinking: session.thinkingText || '',
    toolCalls: session.toolCalls || [],
    isRunning: true
  })}\n\n`);

  res.on('close', () => {
    if (session.res === res) {
      session.res = null;
    }
  });
});

// Envio de stdin / código diretamente para processo de chat ativo
chatRouter.post('/submit-auth', (req: Request, res: Response) => {
  let { reqId, code } = req.body || {};
  if (!reqId || !code) return res.status(400).json({ error: 'reqId e code são obrigatórios' });
  if (String(code).includes('code=')) {
    const m = String(code).match(/[?&]code=([^&]+)/);
    if (m) code = decodeURIComponent(m[1]);
  }
  const proc = activeProcesses.get(reqId);
  if (!proc || !proc.stdin) return res.status(404).json({ error: 'Processo não encontrado ou já finalizado' });
  proc.stdin.write(String(code).trim() + '\n');
  res.json({ status: 'submitted' });
});

// Interromper geração ativa (específica de uma conversa ou todas)
chatRouter.post('/stop', (req: Request, res: Response) => {
  const { conversationId, reason = 'user_stop' } = req.body || {};
  const clientIp = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || 'unknown';
  const userAgent = req.get('user-agent') || 'unknown';
  let count = 0;

  console.log(`[ChatRouter] [STOP] Requisição de interrupção recebida: conversationId=${conversationId || 'ALL'}, IP=${clientIp}, UserAgent=${userAgent}, Motivo=${reason}`);

  const terminateSession = (session: import('../types/chat.js').ActiveSession, convId: string) => {
    session.stopReason = reason;
    if (session.pingInterval) {
      clearInterval(session.pingInterval);
    }
    try {
      const pid = session.child.pid;
      if (pid) {
        console.log(`[ChatRouter] [STOP] Finalizando processo PID=${pid} para conversa ${convId}`);
        killProcessTree(pid, 'SIGTERM');
        setTimeout(() => {
          try {
            if (!session.child.killed && session.child.exitCode === null) {
              killProcessTree(pid, 'SIGKILL');
            }
          } catch {}
        }, 350);
      } else {
        session.child.kill('SIGTERM');
      }
      count++;
    } catch (e) {
      console.error(`[ChatRouter] [STOP] Erro ao finalizar processo da conversa ${convId}:`, e);
    }
    try {
      if (session.res && !session.res.writableEnded && !session.res.destroyed) {
        const stopMsg = extractAgentFailureReason(130, [], reason);
        session.res.write(`data: ${JSON.stringify({ event: 'agent_response', text_delta: `\n\n*(${stopMsg})*` })}\n\n`);
        session.res.write(`data: ${JSON.stringify({ event: 'done', code: 130, interrupted: true, stop_reason: reason, conversation_id: convId })}\n\n`);
        session.res.end();
      }
    } catch {}
    workspaceManager.releaseWorkspace(convId).catch(() => {});
  };

  if (conversationId && activeSessions.has(conversationId)) {
    const session = activeSessions.get(conversationId)!;
    terminateSession(session, conversationId);
    activeSessions.delete(conversationId);
    if (session.reqId) activeProcesses.delete(session.reqId);
  } else {
    for (const [convId, session] of activeSessions.entries()) {
      terminateSession(session, convId);
    }
    for (const [id, proc] of activeProcesses.entries()) {
      try {
        proc.kill('SIGTERM');
        count++;
      } catch (e) {
        console.error(`Erro ao finalizar processo ${id}:`, e);
      }
    }
    activeProcesses.clear();
    activeSessions.clear();
  }

  res.json({ status: 'stopped', terminated: count });
});

// Status dos provedores configurados para refinamento sob demanda
chatRouter.get('/refine/providers', (_req: Request, res: Response) => {
  res.json(promptRefinerService.getProvidersAvailability());
});

// Pré-refinamento sob demanda de rascunho de prompt (Groq -> AI Studio -> agy)
chatRouter.post('/refine', async (req: Request, res: Response) => {
  const evoState = await evolutionService.getState();
  if (evoState.isDraining || evoState.status === 'draining' || evoState.status === 'reloading') {
    return res.status(503).json({
      error: 'Refinamento indisponível temporariamente durante Pod Drain / atualização.',
      isDraining: true
    });
  }

  const { draft, chatMode, project, recentMessages, sessionId } = req.body || {};
  const authSeed = (req.headers['authorization'] || req.ip || 'anon').toString().slice(-24);
  const sessionKey = typeof sessionId === 'string' && sessionId.trim()
    ? `${authSeed}:${sessionId.trim().slice(0, 64)}`
    : authSeed;

  const reqAbort = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      reqAbort.abort(new Error('client_disconnected'));
    }
  });

  try {
    const result = await promptRefinerService.refinePrompt({
      draft,
      chatMode: chatMode === 'chat' ? 'chat' : 'agent',
      project: typeof project === 'string' ? project : undefined,
      recentMessages: Array.isArray(recentMessages) ? recentMessages : undefined,
      sessionKey,
      signal: reqAbort.signal
    });

    if (res.headersSent || res.writableEnded) return;
    return res.json({
      refined: result.refined,
      provider: result.provider,
      model: result.model,
      latencyMs: result.latencyMs,
      skills: result.skills,
      maskedSecretsCount: result.maskedSecretsCount
    });
  } catch (err) {
    if (res.headersSent || res.writableEnded) return;
    if (err instanceof RefineValidationError) {
      return res.status(400).json({ error: err.message });
    }
    if (err instanceof RefineCancelledError) {
      return res.status(499).json({ error: err.message, cancelled: true });
    }
    if (err instanceof RefineProvidersExhaustedError) {
      return res.status(502).json({ error: err.message, attempts: err.attempts });
    }
    return res.status(500).json({ error: (err as Error).message || 'Falha ao refinar prompt.' });
  }
});
