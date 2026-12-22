// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { mcpService } from '../../../../src/services/mcpService';

describe('McpService - SQLite MCP Provisioning (Issue #48)', () => {
  let testRoot: string;
  let configPath: string;
  let gabotDbPath: string;
  let aiMemoryDbPath: string;

  beforeEach(() => {
    testRoot = path.join(os.tmpdir(), `kraken-test-mcp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
    configPath = path.join(testRoot, 'mcp_config.json');
    gabotDbPath = path.join(testRoot, 'bot.db');
    aiMemoryDbPath = path.join(testRoot, 'memory.sqlite');

    fs.mkdirSync(testRoot, { recursive: true });

    process.env.MCP_CONFIG_PATH = configPath;
    process.env.GABOT_DB_PATH = gabotDbPath;
    process.env.AI_MEMORY_DB_PATH = aiMemoryDbPath;
  });

  afterEach(() => {
    try {
      if (fs.existsSync(testRoot)) {
        fs.rmSync(testRoot, { recursive: true, force: true });
      }
    } catch {}
    delete process.env.MCP_CONFIG_PATH;
    delete process.env.GABOT_DB_PATH;
    delete process.env.AI_MEMORY_DB_PATH;
  });

  it('não deve registrar servidores SQLite se os arquivos de banco não existirem', async () => {
    const res = await mcpService.ensureHomelabSqliteServers();
    expect(res.gabot).toBe(false);
    expect(res.aiMemory).toBe(false);

    const config = await mcpService.readConfig();
    expect(config.mcpServers?.['sqlite-gabot']).toBeUndefined();
    expect(config.mcpServers?.['sqlite-ai-memory']).toBeUndefined();
  });

  it('deve provisionar sqlite-gabot e sqlite-ai-memory automaticamente quando os bancos locais existirem', async () => {
    fs.writeFileSync(gabotDbPath, 'dummy-sqlite-data', 'utf8');
    fs.writeFileSync(aiMemoryDbPath, 'dummy-memory-data', 'utf8');

    const res = await mcpService.ensureHomelabSqliteServers();
    expect(res.gabot).toBe(true);
    expect(res.aiMemory).toBe(true);

    const config = await mcpService.readConfig();
    expect(config.mcpServers?.['sqlite-gabot']).toBeDefined();
    expect(config.mcpServers?.['sqlite-gabot'].command).toBe('npx');
    expect(config.mcpServers?.['sqlite-gabot'].args).toContain(gabotDbPath);

    expect(config.mcpServers?.['sqlite-ai-memory']).toBeDefined();
    expect(config.mcpServers?.['sqlite-ai-memory'].command).toBe('npx');
    expect(config.mcpServers?.['sqlite-ai-memory'].args).toContain(aiMemoryDbPath);
  });

  it('deve sincronizar o servidor MCP anytype em ~/.claude.json quando o CLI existir', async () => {
    const cliPath = path.join(testRoot, 'anytype-cli.mjs');
    const claudeJsonPath = path.join(testRoot, '.claude.json');
    fs.writeFileSync(cliPath, '#!/usr/bin/env node\n', 'utf8');

    process.env.ANYTYPE_MCP_CLI_PATH = cliPath;
    process.env.CLAUDE_USER_CONFIG_FILE = claudeJsonPath;
    process.env.ANYTYPE_API_BASE_URL = 'http://192.0.2.10:31009';

    try {
      const res = await mcpService.ensureAnytypeMcpServer();
      expect(res.cliExists).toBe(true);
      expect(res.claudeConfigUpdated).toBe(true);

      const claudeConfig = JSON.parse(fs.readFileSync(claudeJsonPath, 'utf8'));
      expect(claudeConfig.mcpServers?.anytype?.command).toBe('node');
      expect(claudeConfig.mcpServers?.anytype?.args).toEqual([cliPath]);
      expect(claudeConfig.mcpServers?.anytype?.env?.ANYTYPE_API_BASE_URL).toBe('http://192.0.2.10:31009');
    } finally {
      delete process.env.ANYTYPE_MCP_CLI_PATH;
      delete process.env.CLAUDE_USER_CONFIG_FILE;
      delete process.env.ANYTYPE_API_BASE_URL;
    }
  });

  it('deve marcar servidor stdio com status error quando o executável configurado não existir no container (#225)', async () => {
    const missingBin = path.join(testRoot, 'inexistente', 'bin', 'python');
    await mcpService.writeConfig({
      mcpServers: {
        'code-review-graph': {
          command: missingBin,
          args: ['-m', 'code_review_graph', 'serve'],
          disabled: false
        },
        'ai-memory': {
          url: 'http://192.168.31.5:49374/mcp?flavor=gemini',
          headers: { Authorization: 'Bearer tok' },
          disabled: false
        }
      }
    });

    const servers = await mcpService.list();
    const crg = servers.find((s) => s.name === 'code-review-graph');
    expect(crg).toBeDefined();
    expect(crg?.status).toBe('error');
    expect(crg?.error).toContain(missingBin);
  });

  it('deve provisionar code-review-graph em mcp_config.json e ~/.claude.json quando o executável existir (#225)', async () => {
    const fakePythonPath = path.join(testRoot, 'python');
    const claudeJsonPath = path.join(testRoot, '.claude.json');
    fs.writeFileSync(fakePythonPath, '#!/usr/bin/env python3\n', { encoding: 'utf8', mode: 0o755 });

    process.env.CODE_REVIEW_GRAPH_PYTHON_PATH = fakePythonPath;
    process.env.CLAUDE_USER_CONFIG_FILE = claudeJsonPath;

    try {
      const res = await mcpService.ensureCodeReviewGraphMcpServer();
      expect(res.executableExists).toBe(true);
      expect(res.mcpConfigUpdated).toBe(true);
      expect(res.claudeConfigUpdated).toBe(true);

      const mcpConfig = await mcpService.readConfig();
      expect(mcpConfig.mcpServers?.['code-review-graph']?.command).toBe(fakePythonPath);
      expect(mcpConfig.mcpServers?.['code-review-graph']?.args).toEqual(['-m', 'code_review_graph', 'serve']);

      const claudeConfig = JSON.parse(fs.readFileSync(claudeJsonPath, 'utf8'));
      expect(claudeConfig.mcpServers?.['code-review-graph']?.command).toBe(fakePythonPath);
      expect(claudeConfig.mcpServers?.['code-review-graph']?.args).toEqual(['-m', 'code_review_graph', 'serve']);

      const servers = await mcpService.list();
      const crg = servers.find((s) => s.name === 'code-review-graph');
      expect(crg?.status).toBe('enabled');
      expect(crg?.error).toBeUndefined();
    } finally {
      delete process.env.CODE_REVIEW_GRAPH_PYTHON_PATH;
      delete process.env.CLAUDE_USER_CONFIG_FILE;
    }
  });

  it('deve cadastrar servidor MCP remoto por URL em mcp_config.json e sincronizar em .claude.json (#272)', async () => {
    const claudeConfigPath = path.join(testRoot, '.claude.json');
    process.env.CLAUDE_USER_CONFIG_FILE = claudeConfigPath;

    try {
      const res = await mcpService.addRemoteServer({
        name: 'meu-mcp-remoto',
        url: 'https://mcp.example.com/sse',
        token: 'secret-token-123',
        headers: { 'X-Custom-Header': 'valor-teste' }
      });

      expect(res.success).toBe(true);
      expect(res.server.name).toBe('meu-mcp-remoto');
      expect(res.server.type).toBe('http');
      expect(res.server.status).toBe('enabled');
      expect(res.server.authStatus).toBe('authenticated');

      const config = await mcpService.readConfig();
      expect(config.mcpServers?.['meu-mcp-remoto']?.url).toBe('https://mcp.example.com/sse');
      expect(config.mcpServers?.['meu-mcp-remoto']?.serverUrl).toBe('https://mcp.example.com/sse');
      expect(config.mcpServers?.['meu-mcp-remoto']?.headers?.Authorization).toBe('Bearer secret-token-123');
      expect(config.mcpServers?.['meu-mcp-remoto']?.headers?.['X-Custom-Header']).toBe('valor-teste');

      const claudeConfig = JSON.parse(fs.readFileSync(claudeConfigPath, 'utf8'));
      expect(claudeConfig.mcpServers?.['meu-mcp-remoto']?.type).toBe('http');
      expect(claudeConfig.mcpServers?.['meu-mcp-remoto']?.url).toBe('https://mcp.example.com/sse');
      expect(claudeConfig.mcpServers?.['meu-mcp-remoto']?.headers?.Authorization).toBe('Bearer secret-token-123');
    } finally {
      delete process.env.CLAUDE_USER_CONFIG_FILE;
    }
  });

  it('deve rejeitar nome inválido, URL não-HTTP e servidor duplicado em addRemoteServer (#272)', async () => {
    await expect(
      mcpService.addRemoteServer({ name: 'nome invalido!', url: 'https://mcp.example.com' })
    ).rejects.toThrow(/Nome inválido/i);

    await expect(
      mcpService.addRemoteServer({ name: 'mcp-ruim', url: 'file:///etc/passwd' })
    ).rejects.toThrow(/protocolo http:\/\/ ou https:\/\//i);

    await mcpService.addRemoteServer({ name: 'mcp-dup', url: 'https://mcp.example.com/v1' });
    await expect(
      mcpService.addRemoteServer({ name: 'mcp-dup', url: 'https://mcp.example.com/v2' })
    ).rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/Já existe um servidor MCP/i) });

    await expect(
      mcpService.addRemoteServer({ name: 'constructor', url: 'https://mcp.example.com/v3' })
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      mcpService.addRemoteServer({
        name: 'mcp-crlf',
        url: 'https://mcp.example.com/v4',
        token: 'abc\r\nX-Injected: 1'
      })
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      mcpService.addRemoteServer({
        name: 'mcp-proto-hdr',
        url: 'https://mcp.example.com/v5',
        headers: { constructor: 'bad' }
      })
    ).rejects.toMatchObject({ statusCode: 400 });

    const caseAuth = await mcpService.addRemoteServer({
      name: 'mcp-lower-auth',
      url: 'https://mcp.example.com/v6',
      headers: { authorization: 'Bearer lower-token' }
    });
    expect(caseAuth.server.authStatus).toBe('authenticated');

    const tokenOverride = await mcpService.addRemoteServer({
      name: 'mcp-token-override',
      url: 'https://mcp.example.com/v7',
      headers: { authorization: 'Bearer old-token' },
      token: 'new-token'
    });
    expect(tokenOverride.server.authStatus).toBe('authenticated');
    const cfg = await mcpService.readConfig();
    expect(cfg.mcpServers?.['mcp-token-override']?.headers).toEqual({ Authorization: 'Bearer new-token' });
  });

  it('deve remover servidor MCP de mcp_config.json e .claude.json (#272)', async () => {
    const claudeConfigPath = path.join(testRoot, '.claude.json');
    process.env.CLAUDE_USER_CONFIG_FILE = claudeConfigPath;

    try {
      await mcpService.addRemoteServer({
        name: 'mcp-temporario',
        url: 'https://temp.example.com/mcp'
      });

      const removed = await mcpService.removeServer('mcp-temporario');
      expect(removed.success).toBe(true);

      const config = await mcpService.readConfig();
      expect(config.mcpServers?.['mcp-temporario']).toBeUndefined();

      const claudeConfig = JSON.parse(fs.readFileSync(claudeConfigPath, 'utf8'));
      expect(claudeConfig.mcpServers?.['mcp-temporario']).toBeUndefined();

      await expect(mcpService.removeServer('mcp-temporario')).rejects.toMatchObject({
        statusCode: 404,
        message: expect.stringMatching(/não encontrado/i)
      });

      await expect(mcpService.removeServer('constructor')).rejects.toMatchObject({
        statusCode: 400
      });
    } finally {
      delete process.env.CLAUDE_USER_CONFIG_FILE;
    }
  });
});
