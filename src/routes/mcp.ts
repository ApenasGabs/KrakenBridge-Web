import { Router, type Request, type Response } from 'express';
import { mcpService, McpValidationError } from '../services/mcpService.js';

export const mcpRouter = Router();

// GET /api/mcp - Retorna lista de servidores MCP configurados
mcpRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const servers = await mcpService.list();
    res.json({ servers });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// POST /api/mcp - Cadastra um novo servidor MCP remoto por URL
mcpRouter.post('/', async (req: Request, res: Response) => {
  try {
    const { name, url, token, headers, description } = req.body || {};
    const result = await mcpService.addRemoteServer({ name, url, token, headers, description });
    res.status(201).json(result);
  } catch (err) {
    if (err instanceof McpValidationError) {
      return res.status(err.statusCode).json({ success: false, error: err.message });
    }
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// DELETE /api/mcp/:server - Remove um servidor MCP configurado
mcpRouter.delete('/:server', async (req: Request, res: Response) => {
  try {
    const serverName = req.params.server as string;
    const result = await mcpService.removeServer(serverName);
    res.json(result);
  } catch (err) {
    if (err instanceof McpValidationError) {
      return res.status(err.statusCode).json({ success: false, error: err.message });
    }
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// POST /api/mcp/toggle - Habilita ou desabilita um servidor MCP
mcpRouter.post('/toggle', async (req: Request, res: Response) => {
  try {
    const { name, enable } = req.body || {};
    if (!name) {
      return res.status(400).json({ error: 'Parâmetro name é obrigatório' });
    }
    const result = await mcpService.toggle(String(name), !!enable);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// GET /api/mcp/auth-url ou /api/mcp/:server/auth-url - Gera dados para login/token
mcpRouter.get(['/auth-url', '/:server/auth-url'], async (req: Request, res: Response) => {
  try {
    const serverName = (req.params.server || req.query.server || req.query.name) as string | undefined;
    if (!serverName) {
      return res.status(400).json({ error: 'Parâmetro server é obrigatório' });
    }
    const data = await mcpService.getAuthUrl(serverName);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// POST /api/mcp/exchange ou /api/mcp/:server/exchange - Troca de PIN/Código/Token
mcpRouter.post(['/exchange', '/:server/exchange'], async (req: Request, res: Response) => {
  try {
    const serverName = (req.params.server || req.body?.server || req.body?.name) as string | undefined;
    const rawInput = req.body?.code || req.body?.token || req.body?.rawInput || req.body?.url;
    if (!serverName) {
      return res.status(400).json({ error: 'Parâmetro server é obrigatório' });
    }
    if (!rawInput) {
      return res.status(400).json({ error: 'Código ou token de autenticação é obrigatório' });
    }
    const result = await mcpService.exchangeCode(serverName, rawInput);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});
