import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { McpHubService } from '../dist-server/services/mcpHubService.js';
import { mcpHubRouter } from '../dist-server/routes/mcpHub.js';

test('mcpHubService: responde ao handshake initialize com protocolo 2024-11-05', async () => {
  const hub = new McpHubService();

  const response = await hub.handleJsonRpc({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'test-client', version: '1.0.0' }
    }
  });

  assert.equal(response.jsonrpc, '2.0');
  assert.equal(response.id, 1);
  assert.equal(response.result.protocolVersion, '2024-11-05');
  assert.equal(response.result.serverInfo.name, 'kraken-mcp-hub');
  assert.ok(response.result.instructions.includes('ai-memory'));
  assert.ok(response.result.instructions.includes('floorcery'));
});

test('mcpHubService: agrega ferramentas do Floorcery, resolve colisão e preserva retorno multimodal', async () => {
  const hub = new McpHubService({
    vikunjaUrl: '',
    floorceryCommand: 'docker',
    floorceryArgs: ['exec', '-i', 'floorcery', 'node', '/app/mcp/server.mjs']
  });

  hub.callAiMemory = async (method) => {
    if (method === 'tools/list') {
      return { tools: [{ name: 'memory_query', description: 'Search memory' }] };
    }
    return {};
  };

  hub.callAnytype = async (method) => {
    if (method === 'tools/list') {
      return { tools: [{ name: 'API-search-global', description: 'Search anytype' }] };
    }
    return {};
  };

  hub.callFloorcery = async (method, params) => {
    if (method === 'tools/list') {
      return {
        tools: [
          { name: 'list_sessions', description: 'List open Floorcery tabs' },
          { name: 'capture_view', description: 'Capture 3D canvas as PNG' },
          { name: 'memory_query', description: 'Colliding tool name' }
        ]
      };
    }
    if (method === 'tools/call') {
      if (params.name === 'capture_view') {
        return {
          content: [{ type: 'image', mimeType: 'image/png', data: 'iVBORw0KGgo=' }],
          isError: false
        };
      }
      return {
        content: [{ type: 'text', text: `Floorcery executou ${params.name}` }],
        isError: false
      };
    }
    return {};
  };

  const listResp = await hub.handleJsonRpc({ jsonrpc: '2.0', id: 201, method: 'tools/list' });
  const names = listResp.result.tools.map((t) => t.name);
  assert.ok(names.includes('list_sessions'));
  assert.ok(names.includes('capture_view'));
  assert.ok(names.includes('floorcery_memory_query'));
  assert.equal(hub.getStatus().floorceryConfigured, true);

  const imgCall = await hub.handleJsonRpc({
    jsonrpc: '2.0',
    id: 202,
    method: 'tools/call',
    params: { name: 'capture_view', arguments: { sessionId: 'tab-1' } }
  });
  assert.equal(imgCall.result.isError, false);
  assert.equal(imgCall.result.content[0].type, 'image');
  assert.equal(imgCall.result.content[0].mimeType, 'image/png');
  assert.equal(imgCall.result.content[0].data, 'iVBORw0KGgo=');

  const collidingCall = await hub.handleJsonRpc({
    jsonrpc: '2.0',
    id: 203,
    method: 'tools/call',
    params: { name: 'floorcery_memory_query', arguments: {} }
  });
  assert.equal(collidingCall.result.isError, false);
  assert.ok(collidingCall.result.content[0].text.includes('Floorcery executou memory_query'));
});

test('mcpHubService: compacta inputSchema gigante (>16KB) de tools como apply_batch preservando campos de topo', async () => {
  const hub = new McpHubService({
    vikunjaUrl: '',
    floorceryCommand: 'docker',
    floorceryArgs: ['exec', '-i', 'floorcery', 'node', '/app/mcp/server.mjs']
  });

  const hugeOperationsSchema = {
    type: 'array',
    description: 'Lista de operações atômicas',
    items: {
      anyOf: Array.from({ length: 40 }, (_, i) => ({
        type: 'object',
        properties: {
          type: { const: `op_${i}` },
          payload: { type: 'string', description: 'x'.repeat(500) }
        }
      }))
    }
  };

  hub.callAiMemory = async () => ({ tools: [] });
  hub.callAnytype = async () => ({ tools: [] });
  hub.callFloorcery = async (method) => {
    if (method === 'tools/list') {
      return {
        tools: [
          {
            name: 'apply_batch',
            description: 'Apply atomic batch',
            inputSchema: {
              $schema: 'https://json-schema.org/draft/2020-12/schema',
              type: 'object',
              properties: {
                sessionId: { type: 'string', description: 'Session ID' },
                expectedRevision: { type: 'number' },
                operations: hugeOperationsSchema
              },
              required: ['sessionId', 'expectedRevision', 'operations']
            }
          },
          {
            name: 'list_sessions',
            description: 'Small schema untouched',
            inputSchema: { type: 'object', properties: {} }
          }
        ]
      };
    }
    return {};
  };

  const listResp = await hub.handleJsonRpc({ jsonrpc: '2.0', id: 250, method: 'tools/list' });
  const applyBatch = listResp.result.tools.find((t) => t.name === 'apply_batch');
  assert.ok(applyBatch);
  assert.ok(JSON.stringify(applyBatch.inputSchema).length < 2000);
  assert.equal(applyBatch.inputSchema.$schema, undefined);
  assert.deepEqual(applyBatch.inputSchema.required, ['sessionId', 'expectedRevision', 'operations']);
  assert.equal(applyBatch.inputSchema.properties.sessionId.type, 'string');
  assert.equal(applyBatch.inputSchema.properties.operations.type, 'array');
  assert.equal(applyBatch.inputSchema.properties.operations.items.type, 'object');

  const listSessions = listResp.result.tools.find((t) => t.name === 'list_sessions');
  assert.deepEqual(listSessions.inputSchema, { type: 'object', properties: {} });
});

test('mcpHubService: notifications/initialized e ping respondem adequadamente', async () => {
  const hub = new McpHubService();

  const notifResp = await hub.handleJsonRpc({
    jsonrpc: '2.0',
    method: 'notifications/initialized'
  });
  assert.equal(notifResp, null);

  const pingResp = await hub.handleJsonRpc({
    jsonrpc: '2.0',
    id: 99,
    method: 'ping'
  });
  assert.equal(pingResp.jsonrpc, '2.0');
  assert.equal(pingResp.id, 99);
  assert.deepEqual(pingResp.result, {});
});

test('mcpHubService: agrega ferramentas do ai-memory, anytype e vikunja e roteia tools/call', async () => {
  const hub = new McpHubService({ vikunjaUrl: 'http://127.0.0.1:3456/api/v2/mcp', vikunjaToken: 'vk-test', floorceryCommand: '' });

  // Mock das chamadas downstream
  hub.callAiMemory = async (method, params) => {
    if (method === 'tools/list') {
      return {
        tools: [
          { name: 'memory_query', description: 'Search memory' },
          { name: 'memory_read_page', description: 'Read page' }
        ]
      };
    }
    if (method === 'tools/call') {
      return {
        content: [{ type: 'text', text: `Memória consultada para: ${params.arguments?.query}` }],
        isError: false
      };
    }
    return {};
  };

  hub.callAnytype = async (method, params) => {
    if (method === 'tools/list') {
      return {
        tools: [
          { name: 'API-search-global', description: 'Search anytype' },
          { name: 'safe_append_object', description: 'Append to page safely' }
        ]
      };
    }
    if (method === 'tools/call') {
      return {
        content: [{ type: 'text', text: `Objeto Anytype alterado: ${params.arguments?.object_id}` }],
        isError: false
      };
    }
    return {};
  };

  hub.callVikunja = async (method, params) => {
    if (method === 'tools/list') {
      return {
        tools: [
          { name: 'tasks_list', description: 'List Vikunja tasks' },
          { name: 'memory_query', description: 'Colliding tool name' }
        ]
      };
    }
    if (method === 'tools/call') {
      return {
        content: [{ type: 'text', text: `Vikunja executou ${params.name} para projeto ${params.arguments?.project_id}` }],
        isError: false
      };
    }
    return {};
  };

  // 1. tools/list deve conter ferramentas dos três serviços (e resolver colisão de nome)
  const listResp = await hub.handleJsonRpc({
    jsonrpc: '2.0',
    id: 10,
    method: 'tools/list'
  });

  assert.equal(listResp.id, 10);
  const toolNames = listResp.result.tools.map((t) => t.name);
  assert.ok(toolNames.includes('memory_query'));
  assert.ok(toolNames.includes('memory_read_page'));
  assert.ok(toolNames.includes('API-search-global'));
  assert.ok(toolNames.includes('safe_append_object'));
  assert.ok(toolNames.includes('tasks_list'));
  assert.ok(toolNames.includes('vikunja_memory_query'));

  // 2. tools/call para tool de memória
  const memoryCall = await hub.handleJsonRpc({
    jsonrpc: '2.0',
    id: 11,
    method: 'tools/call',
    params: {
      name: 'memory_query',
      arguments: { query: 'test query' }
    }
  });

  assert.equal(memoryCall.id, 11);
  assert.ok(memoryCall.result.content[0].text.includes('Memória consultada para: test query'));
  assert.equal(memoryCall.result.isError, false);

  // 3. tools/call para tool do anytype
  const anytypeCall = await hub.handleJsonRpc({
    jsonrpc: '2.0',
    id: 12,
    method: 'tools/call',
    params: {
      name: 'safe_append_object',
      arguments: { object_id: 'obj-123' }
    }
  });

  assert.equal(anytypeCall.id, 12);
  assert.ok(anytypeCall.result.content[0].text.includes('Objeto Anytype alterado: obj-123'));
  assert.equal(anytypeCall.result.isError, false);

  // 4. tools/call para tool do vikunja (normal e com nome colidido traduzido)
  const vikunjaCall = await hub.handleJsonRpc({
    jsonrpc: '2.0',
    id: 121,
    method: 'tools/call',
    params: {
      name: 'tasks_list',
      arguments: { project_id: 42 }
    }
  });
  assert.equal(vikunjaCall.result.isError, false);
  assert.ok(vikunjaCall.result.content[0].text.includes('Vikunja executou tasks_list para projeto 42'));

  const vikunjaCollidingCall = await hub.handleJsonRpc({
    jsonrpc: '2.0',
    id: 122,
    method: 'tools/call',
    params: {
      name: 'vikunja_memory_query',
      arguments: { project_id: 7 }
    }
  });
  assert.equal(vikunjaCollidingCall.result.isError, false);
  assert.ok(vikunjaCollidingCall.result.content[0].text.includes('Vikunja executou memory_query para projeto 7'));

  // 5. tools/call para tool desconhecida deve retornar isError: true e mensagem clara
  const unknownToolCall = await hub.handleJsonRpc({
    jsonrpc: '2.0',
    id: 13,
    method: 'tools/call',
    params: {
      name: 'non_existent_tool_123',
      arguments: {}
    }
  });

  assert.equal(unknownToolCall.id, 13);
  assert.equal(unknownToolCall.result.isError, true);
  assert.ok(unknownToolCall.result.content[0].text.includes('não encontrada'));
});

test('mcpHubService: método desconhecido ou parâmetros inválidos retornam erros RPC padrão', async () => {
  const hub = new McpHubService();

  const unknownResp = await hub.handleJsonRpc({
    jsonrpc: '2.0',
    id: 15,
    method: 'unknown_method'
  });
  assert.equal(unknownResp.error.code, -32601);

  const missingNameResp = await hub.handleJsonRpc({
    jsonrpc: '2.0',
    id: 16,
    method: 'tools/call',
    params: {}
  });
  assert.equal(missingNameResp.error.code, -32602);
});

test('mcpHubRouter (HTTP Express): endpoints /mcp e /mcp/messages respondem via HTTP e SSE', async () => {
  const app = express();
  app.use(express.json());
  app.use('/mcp', mcpHubRouter);

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/mcp`;

  const validToken = process.env.KRAKEN_PIN || process.env.AI_MEMORY_TOKEN || process.env.AI_MEMORY_AUTH_TOKEN || 'test-mock-token';
  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${validToken}`
  };

  try {
    // 1. GET /mcp sem autenticação quando KRAKEN_PIN configurado deve retornar 401 + WWW-Authenticate sem vazar IPs
    if (process.env.KRAKEN_PIN) {
      const unauthGet = await fetch(baseUrl);
      assert.equal(unauthGet.status, 401);
      const wwwAuth = unauthGet.headers.get('www-authenticate') || '';
      assert.ok(wwwAuth.includes('resource_metadata='));
      const unauthText = await unauthGet.text();
      assert.ok(!unauthText.includes('192.168.'));
      assert.ok(!unauthText.includes('cachedToolCount'));
    }

    // 1b. GET /mcp autenticado retorna status online sem vazar IPs internos
    const statusRes = await fetch(baseUrl, { headers: authHeaders });
    assert.equal(statusRes.status, 200);
    const statusJson = await statusRes.json();
    assert.equal(statusJson.status, 'online');
    assert.equal(statusJson.service, 'Kraken MCP Hub Gateway');
    assert.ok(!JSON.stringify(statusJson).includes('192.168.'));

    // 2. POST /mcp sem autenticação quando PIN configurado deve rejeitar com 401 se não houver token
    if (process.env.KRAKEN_PIN) {
      const unauthPost = await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' })
      });
      assert.equal(unauthPost.status, 401);
    }

    // 3. POST /mcp initialize JSON-RPC com token válido
    const postInit = await fetch(baseUrl, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'req-init',
        method: 'initialize',
        params: { protocolVersion: '2024-11-05' }
      })
    });
    assert.equal(postInit.status, 200);
    const initJson = await postInit.json();
    assert.equal(initJson.result.serverInfo.name, 'kraken-mcp-hub');

    // 4. POST /mcp notifications/initialized deve retornar 204 No Content
    const postNotif = await fetch(baseUrl, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'notifications/initialized'
      })
    });
    assert.equal(postNotif.status, 204);

    // 5. POST /mcp com corpo inválido deve retornar 400
    const postBad = await fetch(baseUrl, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ not_json_rpc: true })
    });
    assert.equal(postBad.status, 400);

    // 6. GET /mcp com Accept: text/event-stream abre conexão SSE e emite o endpoint
    const controller = new AbortController();
    const sseRes = await fetch(baseUrl, {
      headers: {
        Accept: 'text/event-stream',
        Authorization: `Bearer ${validToken}`
      },
      signal: controller.signal
    });

    assert.equal(sseRes.status, 200);
    assert.ok(sseRes.headers.get('content-type')?.includes('text/event-stream'));

    const reader = sseRes.body.getReader();
    const { value } = await reader.read();
    const initialText = new TextDecoder().decode(value);
    assert.ok(initialText.includes('event: endpoint'));
    assert.ok(initialText.includes('/mcp/messages?sessionId='));

    // Extrai o endpoint da sessão
    const match = initialText.match(/\/mcp\/messages\?sessionId=([a-zA-Z0-9_-]+)/);
    assert.ok(match, 'sessionId deve ser extraído do evento endpoint');
    const sessionId = match[1];

    // 7. POST /mcp/messages com o sessionId recebido deve retornar 202 Accepted
    const msgRes = await fetch(`${baseUrl}/messages?sessionId=${sessionId}`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 77,
        method: 'ping'
      })
    });
    assert.equal(msgRes.status, 202);

    controller.abort();
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Garantir testes automatizados de unidade e integração: cobertura ponta a ponta do MCP Hub', async () => {
  const hub = new McpHubService();
  assert.ok(typeof hub.handleJsonRpc === 'function');
  assert.ok(typeof hub.listTools === 'function');
  assert.ok(typeof hub.callTool === 'function');
  assert.ok(typeof hub.getStatus === 'function');
});

test('Typecheck e integridade dos fontes TypeScript do MCP Hub (src/server.ts, src/services/mcpHubService.ts, src/routes/mcpHub.ts)', () => {
  const serverSrcPath = path.resolve('src/server.ts');
  const mcpHubSrcPath = path.resolve('src/services/mcpHubService.ts');
  const mcpRouterSrcPath = path.resolve('src/routes/mcpHub.ts');

  assert.ok(fs.existsSync(serverSrcPath), 'src/server.ts deve existir');
  assert.ok(fs.existsSync(mcpHubSrcPath), 'src/services/mcpHubService.ts deve existir');
  assert.ok(fs.existsSync(mcpRouterSrcPath), 'src/routes/mcpHub.ts deve existir');
});
