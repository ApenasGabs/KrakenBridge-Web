import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';

export interface McpToolDefinition {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface JsonRpcRequest {
  jsonrpc: string;
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id?: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

const MAX_TOOL_SCHEMA_BYTES = 16_000;
const MAX_PROPERTY_SCHEMA_BYTES = 2_000;

/**
 * Compacta schemas JSON excessivamente grandes (>16KB) de downstreams MCP (ex.: unions Zod v4
 * em apply_batch / propose_batch / replace_project / create_plan) para evitar que clientes MCP
 * descartem silenciosamente a ferramenta por limite de tamanho/complexidade.
 * Mantém todas as propriedades de topo, `required` e a validação completa no servidor downstream.
 */
export const compactOversizedToolSchema = (tool: McpToolDefinition): McpToolDefinition => {
  if (!tool.inputSchema || typeof tool.inputSchema !== 'object') {
    return tool;
  }

  const serialized = JSON.stringify(tool.inputSchema);
  if (serialized.length <= MAX_TOOL_SCHEMA_BYTES) {
    return tool;
  }

  const rawSchema = tool.inputSchema as Record<string, unknown>;
  const rawProps = rawSchema.properties as Record<string, Record<string, unknown>> | undefined;
  if (!rawProps || typeof rawProps !== 'object') {
    return {
      ...tool,
      inputSchema: {
        type: 'object',
        additionalProperties: true
      }
    };
  }

  const compactedProps: Record<string, Record<string, unknown>> = {};
  for (const [key, propSchema] of Object.entries(rawProps)) {
    if (!propSchema || typeof propSchema !== 'object') {
      continue;
    }
    const propSize = JSON.stringify(propSchema).length;
    if (propSize <= MAX_PROPERTY_SCHEMA_BYTES) {
      compactedProps[key] = propSchema;
      continue;
    }

    const baseType =
      typeof propSchema.type === 'string'
        ? propSchema.type
        : Array.isArray(propSchema.anyOf) && propSchema.anyOf.some((item) => (item as Record<string, unknown>)?.type === 'array')
          ? 'array'
          : 'object';
    const existingDesc = typeof propSchema.description === 'string' ? propSchema.description.trim() : '';
    const suffix = 'Schema detalhado compactado pelo Kraken MCP Hub; consulte get_project_schema quando precisar da especificação completa.';
    const compacted: Record<string, unknown> = {
      type: baseType,
      description: existingDesc ? `${existingDesc} (${suffix})` : suffix
    };
    if (baseType === 'array') {
      compacted.items = { type: 'object', additionalProperties: true };
    } else if (baseType === 'object') {
      compacted.additionalProperties = true;
    }
    compactedProps[key] = compacted;
  }

  const nextSchema: Record<string, unknown> = {
    type: 'object',
    properties: compactedProps
  };
  if (Array.isArray(rawSchema.required)) {
    nextSchema.required = rawSchema.required;
  }
  if (typeof rawSchema.additionalProperties === 'boolean') {
    nextSchema.additionalProperties = rawSchema.additionalProperties;
  }

  return {
    ...tool,
    inputSchema: nextSchema
  };
};

export interface McpHubOptions {
  aiMemoryUrl?: string;
  aiMemoryToken?: string;
  anytypeCliPath?: string;
  anytypeBaseUrl?: string;
  anytypeHeaders?: string;
  vikunjaUrl?: string;
  vikunjaToken?: string;
  floorceryCommand?: string;
  floorceryArgs?: string[];
}

const resolveFloorceryConfig = (): { command: string; args: string[] } => {
  const envCmd = (process.env.FLOORCERY_MCP_COMMAND || '').trim();
  if (envCmd) {
    const rawArgs = (process.env.FLOORCERY_MCP_ARGS || '').trim();
    if (!rawArgs) return { command: envCmd, args: [] };
    try {
      const parsed = JSON.parse(rawArgs);
      if (Array.isArray(parsed)) {
        return { command: envCmd, args: parsed.map(String) };
      }
    } catch {
      return { command: envCmd, args: rawArgs.split(/\s+/).filter(Boolean) };
    }
  }

  try {
    const configPath = process.env.MCP_CONFIG_PATH || '/root/.gemini/config/mcp_config.json';
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      const floorceryServer = parsed.mcpServers?.floorcery;
      if (floorceryServer && floorceryServer.disabled !== true && floorceryServer.command) {
        return {
          command: String(floorceryServer.command).trim(),
          args: Array.isArray(floorceryServer.args) ? floorceryServer.args.map(String) : []
        };
      }
    }
  } catch (err) {
    console.warn('[McpHubService] Aviso: falha ao ler configuração do Floorcery em mcp_config.json:', (err as Error).message);
  }

  return { command: '', args: [] };
};

const resolveVikunjaConfig = (): { url: string; token: string } => {
  let url = (process.env.VIKUNJA_MCP_URL || '').trim();
  let token = (process.env.VIKUNJA_MCP_TOKEN || process.env.VIKUNJA_API_TOKEN || '').trim();

  if (!url || !token) {
    try {
      const configPath = process.env.MCP_CONFIG_PATH || '/root/.gemini/config/mcp_config.json';
      if (fs.existsSync(configPath)) {
        const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        const vikunjaServer = parsed.mcpServers?.vikunja;
        if (vikunjaServer) {
          if (!url) {
            url = (vikunjaServer.url || vikunjaServer.serverUrl || '').trim();
          }
          if (!token && vikunjaServer.headers?.Authorization) {
            token = String(vikunjaServer.headers.Authorization).replace(/^Bearer\s+/i, '').trim();
          }
        }
      }
    } catch (err) {
      console.warn('[McpHubService] Aviso: falha ao ler configuração do Vikunja em mcp_config.json:', (err as Error).message);
    }
  }

  return { url, token };
};

const resolveAiMemoryToken = (): string => {
  if (process.env.AI_MEMORY_TOKEN) return process.env.AI_MEMORY_TOKEN.trim();
  if (process.env.AI_MEMORY_AUTH_TOKEN) return process.env.AI_MEMORY_AUTH_TOKEN.trim();
  const tokenFile = process.env.AI_MEMORY_TOKEN_FILE || '/DATA/AppData/ai-memory/auth-tokens/default';
  try {
    if (fs.existsSync(tokenFile)) {
      return fs.readFileSync(tokenFile, 'utf8').trim();
    }
  } catch {}
  return '';
};

const resolveAnytypeHeaders = (): string => {
  if (process.env.OPENAPI_MCP_HEADERS) return process.env.OPENAPI_MCP_HEADERS.trim();
  if (process.env.ANYTYPE_API_KEY) {
    return JSON.stringify({
      Authorization: `Bearer ${process.env.ANYTYPE_API_KEY.trim()}`,
      'Anytype-Version': '2025-11-08'
    });
  }
  try {
    const configPath = process.env.MCP_CONFIG_PATH || '/root/.gemini/config/mcp_config.json';
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      const anytypeEnv = parsed.mcpServers?.anytype?.env;
      if (anytypeEnv?.OPENAPI_MCP_HEADERS) {
        return anytypeEnv.OPENAPI_MCP_HEADERS;
      }
    }
  } catch {}
  return '';
};

export class McpHubService {
  private aiMemoryUrl: string;
  private aiMemoryToken: string;
  private anytypeCliPath: string;
  private anytypeBaseUrl: string;
  private anytypeHeaders: string;
  private vikunjaUrl: string;
  private vikunjaToken: string;
  private floorceryCommand: string;
  private floorceryArgs: string[];

  private anytypeProcess: ChildProcess | null = null;
  private anytypeInitPromise: Promise<ChildProcess> | null = null;
  private anytypePendingRequests = new Map<
    string | number,
    {
      resolve: (value: unknown) => void;
      reject: (reason?: unknown) => void;
      timeout: NodeJS.Timeout;
    }
  >();
  private anytypeStdoutBuffer = '';
  private anytypeNextId = 1;
  private anytypeReady = false;

  private floorceryProcess: ChildProcess | null = null;
  private floorceryInitPromise: Promise<ChildProcess> | null = null;
  private floorceryPendingRequests = new Map<
    string | number,
    {
      resolve: (value: unknown) => void;
      reject: (reason?: unknown) => void;
      timeout: NodeJS.Timeout;
    }
  >();
  private floorceryStdoutBuffer = '';
  private floorceryNextId = 1;
  private floorceryReady = false;

  private cachedTools: McpToolDefinition[] | null = null;
  private cacheExpiresAt = 0;
  private toolSourceMap = new Map<string, 'ai-memory' | 'anytype' | 'vikunja' | 'floorcery'>();
  private toolRemoteNameMap = new Map<string, string>();

  constructor(options?: McpHubOptions) {
    const vikunjaResolved = resolveVikunjaConfig();
    const floorceryResolved = resolveFloorceryConfig();
    this.aiMemoryUrl =
      options?.aiMemoryUrl ||
      process.env.AI_MEMORY_MCP_URL ||
      'http://192.168.31.5:49374/mcp';
    this.aiMemoryToken =
      options?.aiMemoryToken ||
      resolveAiMemoryToken();
    this.anytypeCliPath =
      options?.anytypeCliPath ||
      process.env.ANYTYPE_MCP_CLI_PATH ||
      '/workspace/anytype-mcp/bin/cli.mjs';
    this.anytypeBaseUrl =
      options?.anytypeBaseUrl ||
      process.env.ANYTYPE_API_BASE_URL ||
      'http://192.168.31.5:31009';
    this.anytypeHeaders =
      options?.anytypeHeaders ||
      resolveAnytypeHeaders();
    this.vikunjaUrl = options?.vikunjaUrl !== undefined ? options.vikunjaUrl : vikunjaResolved.url;
    this.vikunjaToken = options?.vikunjaToken !== undefined ? options.vikunjaToken : vikunjaResolved.token;
    this.floorceryCommand = options?.floorceryCommand !== undefined ? options.floorceryCommand : floorceryResolved.command;
    this.floorceryArgs = options?.floorceryArgs !== undefined ? options.floorceryArgs : floorceryResolved.args;
  }

  public updateConfig(options: McpHubOptions): void {
    if (options.aiMemoryUrl) this.aiMemoryUrl = options.aiMemoryUrl;
    if (options.aiMemoryToken) this.aiMemoryToken = options.aiMemoryToken;
    if (options.anytypeCliPath) this.anytypeCliPath = options.anytypeCliPath;
    if (options.anytypeBaseUrl) this.anytypeBaseUrl = options.anytypeBaseUrl;
    if (options.anytypeHeaders) this.anytypeHeaders = options.anytypeHeaders;
    if (options.vikunjaUrl !== undefined) this.vikunjaUrl = options.vikunjaUrl;
    if (options.vikunjaToken !== undefined) this.vikunjaToken = options.vikunjaToken;
    if (options.floorceryCommand !== undefined) this.floorceryCommand = options.floorceryCommand;
    if (options.floorceryArgs !== undefined) this.floorceryArgs = options.floorceryArgs;
    this.invalidateCache();
    this.stopAnytypeProcess();
    this.stopFloorceryProcess();
  }

  public invalidateCache(): void {
    this.cachedTools = null;
    this.cacheExpiresAt = 0;
    this.toolSourceMap.clear();
    this.toolRemoteNameMap.clear();
  }

  /**
   * Comunicação HTTP genérica com downstream MCP (Streamable HTTP JSON / SSE)
   */
  private async callHttpMcp(
    label: string,
    url: string,
    token: string,
    method: string,
    params?: Record<string, unknown>
  ): Promise<unknown> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream'
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          method,
          params: params || {}
        }),
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error(`${label} HTTP ${response.status}: ${response.statusText}`);
      }

      let json: JsonRpcResponse;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('text/event-stream')) {
        const text = await response.text();
        const lines = text.split('\n');
        let dataPayload = '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data:')) {
            dataPayload = trimmed.slice(5).trim();
            break;
          }
        }
        if (!dataPayload) {
          throw new Error(`${label} SSE response did not contain data payload`);
        }
        json = JSON.parse(dataPayload) as JsonRpcResponse;
      } else {
        json = (await response.json()) as JsonRpcResponse;
      }

      if (json.error) {
        throw new Error(`${label} RPC error: ${json.error.message}`);
      }

      return json.result;
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Comunicação HTTP com o downstream ai-memory
   */
  public async callAiMemory(method: string, params?: Record<string, unknown>): Promise<unknown> {
    return this.callHttpMcp('ai-memory', this.aiMemoryUrl, this.aiMemoryToken, method, params);
  }

  /**
   * Comunicação HTTP com o downstream Vikunja MCP
   */
  public async callVikunja(method: string, params?: Record<string, unknown>): Promise<unknown> {
    if (!this.vikunjaUrl) {
      throw new Error('Vikunja MCP URL não configurada.');
    }
    return this.callHttpMcp('vikunja', this.vikunjaUrl, this.vikunjaToken, method, params);
  }

  /**
   * Gerenciamento do processo child Anytype MCP via Stdio com single-flight (mutex)
   */
  private async ensureAnytypeProcess(): Promise<ChildProcess> {
    if (this.anytypeProcess && !this.anytypeProcess.killed && this.anytypeReady) {
      return this.anytypeProcess;
    }

    if (this.anytypeInitPromise) {
      return this.anytypeInitPromise;
    }

    this.anytypeInitPromise = this.startAnytypeProcess();
    try {
      return await this.anytypeInitPromise;
    } finally {
      this.anytypeInitPromise = null;
    }
  }

  private async startAnytypeProcess(): Promise<ChildProcess> {
    if (!fs.existsSync(this.anytypeCliPath)) {
      throw new Error(`Anytype MCP CLI não encontrado em: ${this.anytypeCliPath}`);
    }

    this.stopAnytypeProcess();

    const env = {
      ...process.env,
      ANYTYPE_API_BASE_URL: this.anytypeBaseUrl,
      OPENAPI_MCP_HEADERS: this.anytypeHeaders
    };

    const child = spawn('node', [this.anytypeCliPath], {
      env,
      stdio: ['pipe', 'pipe', 'pipe']
    });

    this.anytypeProcess = child;
    this.anytypeStdoutBuffer = '';
    this.anytypeReady = false;

    child.stdout?.on('data', (data: Buffer) => {
      this.handleAnytypeStdout(data.toString());
    });

    child.stderr?.on('data', (data: Buffer) => {
      // Ignora avisos operacionais do Anytype em stderr
      const text = data.toString().trim();
      if (text && !text.includes('deprecated')) {
        // debug logging se necessário
      }
    });

    child.on('close', () => {
      this.cleanupAnytypeProcess();
    });

    child.on('error', () => {
      this.cleanupAnytypeProcess();
    });

    // Inicializa o protocolo MCP com o child process
    await new Promise<void>((resolve, reject) => {
      const initId = this.anytypeNextId++;
      const timeout = setTimeout(() => {
        this.anytypePendingRequests.delete(initId);
        reject(new Error('Timeout ao inicializar Anytype MCP child process'));
      }, 10000);

      this.anytypePendingRequests.set(initId, {
        resolve: () => {
          this.anytypeReady = true;
          // Envia notificação initialized
          child.stdin?.write(
            JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n'
          );
          resolve();
        },
        reject: (err) => {
          reject(err);
        },
        timeout
      });

      child.stdin?.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: initId,
          method: 'initialize',
          params: {
            protocolVersion: '2024-11-05',
            capabilities: {},
            clientInfo: { name: 'kraken-mcp-hub', version: '1.0.0' }
          }
        }) + '\n'
      );
    });

    return child;
  }

  private handleAnytypeStdout(chunk: string): void {
    this.anytypeStdoutBuffer += chunk;
    const lines = this.anytypeStdoutBuffer.split('\n');
    this.anytypeStdoutBuffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      try {
        const msg = JSON.parse(trimmed) as JsonRpcResponse;
        if (msg.id !== undefined && msg.id !== null) {
          const pending = this.anytypePendingRequests.get(msg.id);
          if (pending) {
            clearTimeout(pending.timeout);
            this.anytypePendingRequests.delete(msg.id);

            if (msg.error) {
              pending.reject(new Error(msg.error.message || 'Erro RPC Anytype'));
            } else {
              pending.resolve(msg.result);
            }
          }
        }
      } catch {
        // Linha não-JSON (possível log) ignorada
      }
    }
  }

  private cleanupAnytypeProcess(): void {
    this.anytypeReady = false;
    this.anytypeProcess = null;
    this.anytypeInitPromise = null;
    for (const [, req] of this.anytypePendingRequests) {
      clearTimeout(req.timeout);
      req.reject(new Error('Processo Anytype MCP encerrado inesperadamente'));
    }
    this.anytypePendingRequests.clear();
  }

  public stopAnytypeProcess(): void {
    if (this.anytypeProcess) {
      try {
        this.anytypeProcess.kill();
      } catch {
        // noop
      }
    }
    this.cleanupAnytypeProcess();
  }

  /**
   * Comunicação Stdio com o downstream Anytype
   */
  public async callAnytype(method: string, params?: Record<string, unknown>): Promise<unknown> {
    const child = await this.ensureAnytypeProcess();

    return new Promise((resolve, reject) => {
      const id = this.anytypeNextId++;
      const timeout = setTimeout(() => {
        this.anytypePendingRequests.delete(id);
        reject(new Error(`Timeout na chamada Anytype MCP (${method})`));
      }, 30000);

      this.anytypePendingRequests.set(id, {
        resolve,
        reject,
        timeout
      });

      const payload = JSON.stringify({
        jsonrpc: '2.0',
        id,
        method,
        params: params || {}
      }) + '\n';

      child.stdin?.write(payload);
    });
  }

  /**
   * Gerenciamento do processo child Floorcery MCP via Stdio com single-flight (mutex)
   */
  private async ensureFloorceryProcess(): Promise<ChildProcess> {
    if (this.floorceryProcess && !this.floorceryProcess.killed && this.floorceryReady) {
      return this.floorceryProcess;
    }

    if (this.floorceryInitPromise) {
      return this.floorceryInitPromise;
    }

    this.floorceryInitPromise = this.startFloorceryProcess();
    try {
      return await this.floorceryInitPromise;
    } finally {
      this.floorceryInitPromise = null;
    }
  }

  private async startFloorceryProcess(): Promise<ChildProcess> {
    if (!this.floorceryCommand) {
      throw new Error('Floorcery MCP command não configurado.');
    }

    this.stopFloorceryProcess();

    const child = spawn(this.floorceryCommand, this.floorceryArgs, {
      env: process.env,
      stdio: ['pipe', 'pipe', 'pipe']
    });

    this.floorceryProcess = child;
    this.floorceryStdoutBuffer = '';
    this.floorceryReady = false;

    child.stdout?.on('data', (data: Buffer) => {
      this.handleFloorceryStdout(data.toString());
    });

    child.stderr?.on('data', () => {
      // Ignora logs operacionais em stderr
    });

    child.on('close', () => {
      this.cleanupFloorceryProcess();
    });

    child.on('error', () => {
      this.cleanupFloorceryProcess();
    });

    await new Promise<void>((resolve, reject) => {
      const initId = this.floorceryNextId++;
      const timeout = setTimeout(() => {
        this.floorceryPendingRequests.delete(initId);
        reject(new Error('Timeout ao inicializar Floorcery MCP child process'));
      }, 15000);

      this.floorceryPendingRequests.set(initId, {
        resolve: () => {
          this.floorceryReady = true;
          child.stdin?.write(
            JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n'
          );
          resolve();
        },
        reject: (err) => {
          reject(err);
        },
        timeout
      });

      child.stdin?.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: initId,
          method: 'initialize',
          params: {
            protocolVersion: '2024-11-05',
            capabilities: {},
            clientInfo: { name: 'kraken-mcp-hub', version: '1.1.0' }
          }
        }) + '\n'
      );
    });

    return child;
  }

  private handleFloorceryStdout(chunk: string): void {
    this.floorceryStdoutBuffer += chunk;
    const lines = this.floorceryStdoutBuffer.split('\n');
    this.floorceryStdoutBuffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      try {
        const msg = JSON.parse(trimmed) as JsonRpcResponse;
        if (msg.id !== undefined && msg.id !== null) {
          const pending = this.floorceryPendingRequests.get(msg.id);
          if (pending) {
            clearTimeout(pending.timeout);
            this.floorceryPendingRequests.delete(msg.id);

            if (msg.error) {
              pending.reject(new Error(msg.error.message || 'Erro RPC Floorcery'));
            } else {
              pending.resolve(msg.result);
            }
          }
        }
      } catch {
        // Linha não-JSON ignorada
      }
    }
  }

  private cleanupFloorceryProcess(): void {
    this.floorceryReady = false;
    this.floorceryProcess = null;
    this.floorceryInitPromise = null;
    for (const [, req] of this.floorceryPendingRequests) {
      clearTimeout(req.timeout);
      req.reject(new Error('Processo Floorcery MCP encerrado inesperadamente'));
    }
    this.floorceryPendingRequests.clear();
  }

  public stopFloorceryProcess(): void {
    if (this.floorceryProcess) {
      try {
        this.floorceryProcess.kill();
      } catch {
        // noop
      }
    }
    this.cleanupFloorceryProcess();
  }

  /**
   * Comunicação Stdio com o downstream Floorcery
   */
  public async callFloorcery(method: string, params?: Record<string, unknown>): Promise<unknown> {
    if (!this.floorceryCommand) {
      throw new Error('Floorcery MCP command não configurado.');
    }
    const child = await this.ensureFloorceryProcess();

    return new Promise((resolve, reject) => {
      const id = this.floorceryNextId++;
      const timeout = setTimeout(() => {
        this.floorceryPendingRequests.delete(id);
        reject(new Error(`Timeout na chamada Floorcery MCP (${method})`));
      }, 35000);

      this.floorceryPendingRequests.set(id, {
        resolve,
        reject,
        timeout
      });

      const payload = JSON.stringify({
        jsonrpc: '2.0',
        id,
        method,
        params: params || {}
      }) + '\n';

      child.stdin?.write(payload);
    });
  }

  /**
   * Catálogo de ferramentas unificado com agregação resiliente
   */
  public async listTools(): Promise<McpToolDefinition[]> {
    const now = Date.now();
    if (this.cachedTools && now < this.cacheExpiresAt) {
      return this.cachedTools;
    }

    const aggregatedTools: McpToolDefinition[] = [];
    this.toolSourceMap.clear();
    this.toolRemoteNameMap.clear();

    // 1. Busca ferramentas do ai-memory
    try {
      const memoryResult = (await this.callAiMemory('tools/list')) as { tools?: McpToolDefinition[] };
      if (Array.isArray(memoryResult?.tools)) {
        for (const tool of memoryResult.tools) {
          aggregatedTools.push(tool);
          this.toolSourceMap.set(tool.name, 'ai-memory');
          this.toolRemoteNameMap.set(tool.name, tool.name);
        }
      }
    } catch (err) {
      console.warn('[McpHubService] Aviso: Falha ao listar ferramentas do ai-memory:', (err as Error).message);
    }

    // 2. Busca ferramentas do Anytype
    try {
      const anytypeResult = (await this.callAnytype('tools/list')) as { tools?: McpToolDefinition[] };
      if (Array.isArray(anytypeResult?.tools)) {
        for (const tool of anytypeResult.tools) {
          aggregatedTools.push(tool);
          this.toolSourceMap.set(tool.name, 'anytype');
          this.toolRemoteNameMap.set(tool.name, tool.name);
        }
      }
    } catch (err) {
      console.warn('[McpHubService] Aviso: Falha ao listar ferramentas do Anytype:', (err as Error).message);
    }

    // 3. Busca ferramentas do Vikunja (se configurado)
    if (this.vikunjaUrl) {
      try {
        const vikunjaResult = (await this.callVikunja('tools/list')) as { tools?: McpToolDefinition[] };
        if (Array.isArray(vikunjaResult?.tools)) {
          for (const tool of vikunjaResult.tools) {
            const exposedName = this.toolSourceMap.has(tool.name) ? `vikunja_${tool.name}` : tool.name;
            aggregatedTools.push(exposedName === tool.name ? tool : { ...tool, name: exposedName });
            this.toolSourceMap.set(exposedName, 'vikunja');
            this.toolRemoteNameMap.set(exposedName, tool.name);
          }
        }
      } catch (err) {
        console.warn('[McpHubService] Aviso: Falha ao listar ferramentas do Vikunja:', (err as Error).message);
      }
    }

    // 4. Busca ferramentas do Floorcery (se configurado)
    if (this.floorceryCommand) {
      try {
        const floorceryResult = (await this.callFloorcery('tools/list')) as { tools?: McpToolDefinition[] };
        if (Array.isArray(floorceryResult?.tools)) {
          for (const tool of floorceryResult.tools) {
            const compacted = compactOversizedToolSchema(tool);
            const exposedName = this.toolSourceMap.has(compacted.name) ? `floorcery_${compacted.name}` : compacted.name;
            aggregatedTools.push(exposedName === compacted.name ? compacted : { ...compacted, name: exposedName });
            this.toolSourceMap.set(exposedName, 'floorcery');
            this.toolRemoteNameMap.set(exposedName, compacted.name);
          }
        }
      } catch (err) {
        console.warn('[McpHubService] Aviso: Falha ao listar ferramentas do Floorcery:', (err as Error).message);
      }
    }

    this.cachedTools = aggregatedTools;
    this.cacheExpiresAt = now + 45000; // Cache de 45 segundos

    return aggregatedTools;
  }

  /**
   * Execução de ferramenta com roteamento automático
   */
  public async callTool(
    name: string,
    args?: Record<string, unknown>
  ): Promise<{ content: Array<Record<string, unknown>>; isError?: boolean }> {
    let source = this.toolSourceMap.get(name);

    if (!source) {
      if (name.startsWith('memory_')) {
        source = 'ai-memory';
      } else if (name.startsWith('API-') || name.startsWith('safe_')) {
        source = 'anytype';
      } else {
        // Atualiza a lista para tentar encontrar (inclui Vikunja, Floorcery e eventuais ferramentas novas)
        await this.listTools();
        source = this.toolSourceMap.get(name);
      }
    }

    if (!source) {
      return {
        content: [{ type: 'text', text: `Ferramenta '${name}' não encontrada no catálogo do MCP Hub.` }],
        isError: true
      };
    }

    const remoteName = this.toolRemoteNameMap.get(name) || name;

    try {
      if (source === 'ai-memory') {
        const result = (await this.callAiMemory('tools/call', { name: remoteName, arguments: args || {} })) as {
          content?: Array<Record<string, unknown>>;
          isError?: boolean;
        };
        return {
          content: result?.content || [{ type: 'text', text: JSON.stringify(result) }],
          isError: !!result?.isError
        };
      } else if (source === 'vikunja') {
        const result = (await this.callVikunja('tools/call', { name: remoteName, arguments: args || {} })) as {
          content?: Array<Record<string, unknown>>;
          isError?: boolean;
        };
        return {
          content: result?.content || [{ type: 'text', text: JSON.stringify(result) }],
          isError: !!result?.isError
        };
      } else if (source === 'floorcery') {
        const result = (await this.callFloorcery('tools/call', { name: remoteName, arguments: args || {} })) as {
          content?: Array<Record<string, unknown>>;
          isError?: boolean;
        };
        return {
          content: result?.content || [{ type: 'text', text: JSON.stringify(result) }],
          isError: !!result?.isError
        };
      } else {
        const result = (await this.callAnytype('tools/call', { name: remoteName, arguments: args || {} })) as {
          content?: Array<Record<string, unknown>>;
          isError?: boolean;
        };
        return {
          content: result?.content || [{ type: 'text', text: JSON.stringify(result) }],
          isError: !!result?.isError
        };
      }
    } catch (err) {
      return {
        content: [{ type: 'text', text: `Erro na execução da ferramenta [${name}]: ${(err as Error).message}` }],
        isError: true
      };
    }
  }

  /**
   * Tratamento principal de mensagens JSON-RPC 2.0 (MCP Protocol)
   */
  public async handleJsonRpc(request: JsonRpcRequest): Promise<JsonRpcResponse | null> {
    const { id, method, params } = request;

    switch (method) {
      case 'initialize': {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2024-11-05',
            capabilities: {
              tools: {
                listChanged: false
              }
            },
            serverInfo: {
              name: 'kraken-mcp-hub',
              version: '1.1.0'
            },
            instructions:
              'Kraken Unified MCP Hub (ai-memory + anytype + vikunja + floorcery for Homelab). ' +
              'Memory tools (memory_*) handle persistent knowledge, decisions, and session context. ' +
              'Anytype tools (API-*, safe_*) handle note objects, tags, and spaces with automated safety backups. ' +
              'Vikunja tools (tasks_*, projects_*, buckets_*, labels_*) handle Kanban boards, projects, and team tasks. ' +
              'Floorcery tools (list_sessions, get_project, search_catalog, apply_batch, set_floor_plan, prepare_render, etc.) handle 2D/3D floor plans and interior design.'
          }
        };
      }

      case 'notifications/initialized': {
        // Notificação não requer retorno
        return null;
      }

      case 'ping': {
        return {
          jsonrpc: '2.0',
          id,
          result: {}
        };
      }

      case 'tools/list': {
        const tools = await this.listTools();
        return {
          jsonrpc: '2.0',
          id,
          result: {
            tools
          }
        };
      }

      case 'tools/call': {
        const toolName = (params?.name as string) || '';
        const toolArgs = (params?.arguments as Record<string, unknown>) || {};
        if (!toolName) {
          return {
            jsonrpc: '2.0',
            id,
            error: {
              code: -32602,
              message: "Parâmetro obrigatório 'name' ausente em tools/call"
            }
          };
        }

        const result = await this.callTool(toolName, toolArgs);
        return {
          jsonrpc: '2.0',
          id,
          result
        };
      }

      default: {
        return {
          jsonrpc: '2.0',
          id,
          error: {
            code: -32601,
            message: `Método não suportado: ${method}`
          }
        };
      }
    }
  }

  public getStatus(): {
    aiMemoryUrl: string;
    aiMemoryConfigured: boolean;
    anytypeBaseUrl: string;
    anytypeReady: boolean;
    vikunjaConfigured: boolean;
    floorceryConfigured: boolean;
    floorceryReady: boolean;
    cachedToolCount: number;
  } {
    return {
      aiMemoryUrl: this.aiMemoryUrl,
      aiMemoryConfigured: Boolean(this.aiMemoryUrl),
      anytypeBaseUrl: this.anytypeBaseUrl,
      anytypeReady: this.anytypeReady,
      vikunjaConfigured: Boolean(this.vikunjaUrl),
      floorceryConfigured: Boolean(this.floorceryCommand),
      floorceryReady: this.floorceryReady,
      cachedToolCount: this.cachedTools ? this.cachedTools.length : 0
    };
  }
}

export const mcpHubService = new McpHubService();
