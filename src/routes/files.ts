import express, { Router, Request, Response } from 'express';
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import { 
  getAllowedDirectories, 
  isPathAllowed,
  cleanRawPath,
  resolveCandidatePaths,
  extractMemoryPagePath,
  findMemoryPageInWiki,
  findContentInConversationHistory
} from '../services/filesService.js';
import { aiMemoryService } from '../services/aiMemoryService.js';
import {
  saveUploadedImage,
  saveUploadedAttachment,
  ImageUploadError,
  getMediaMimeType,
  getAttachmentMimeType,
  getUploadsDirectory,
  MAX_MEDIA_READ_BYTES,
  MAX_FILE_UPLOAD_BYTES
} from '../services/imageMediaService.js';

export const filesRouter = Router();
export { getAllowedDirectories, isPathAllowed };

filesRouter.get('/raw', async (req: Request, res: Response) => {
  const rawPath = String(req.query.path || '').trim();
  const subproject = typeof req.query.subproject === 'string' ? req.query.subproject.trim() : undefined;
  const conversationId = typeof req.query.conversationId === 'string' ? req.query.conversationId.trim() : undefined;

  if (!rawPath) {
    return res.status(400).json({ error: 'Parâmetro path é obrigatório.' });
  }

  const cleanPath = cleanRawPath(rawPath);

  // 1. Estratégia Principal: Busca determinística nos caminhos candidatos no disco físico
  const candidates = resolveCandidatePaths(cleanPath, subproject);
  let checkedCandidate = cleanPath;

  for (const candidate of candidates) {
    if (!isPathAllowed(candidate)) continue;
    checkedCandidate = candidate;

    try {
      if (fsSync.existsSync(candidate)) {
        const stat = await fs.stat(candidate);
        if (stat.isDirectory()) {
          return res.status(400).json({ error: 'O caminho solicitado é um diretório, não um arquivo.', path: candidate });
        }

        // Limite de segurança de 10MB para visualização in-app
        if (stat.size > 10 * 1024 * 1024) {
          return res.status(413).json({ error: 'Arquivo muito grande para visualização in-app (> 10MB).', path: candidate });
        }

        const content = await fs.readFile(candidate, 'utf8');
        const filename = path.basename(candidate);
        const extension = path.extname(candidate).replace('.', '').toLowerCase();
        const isMarkdown = ['md', 'markdown', 'mdown', 'mkdn'].includes(extension);

        return res.json({
          path: candidate,
          filename,
          extension,
          size: stat.size,
          isMarkdown,
          content,
          source: 'disk'
        });
      }
    } catch {
      // Ignora e tenta o próximo candidato
    }
  }

  // 2. Estratégia Secundária: Fallback para páginas do AI Memory (MCP + wiki em disco)
  const memoryPagePath = extractMemoryPagePath(rawPath) || (cleanPath.endsWith('.md') && !cleanPath.includes('/') ? cleanPath : null);
  if (memoryPagePath) {
    // 2.1 Tentar via serviço oficial do AI Memory (MCP Tool memory_read_page)
    try {
      const memoryPage = await aiMemoryService.readPage(memoryPagePath);
      if (memoryPage && memoryPage.content) {
        return res.json({
          path: `ai-memory:${memoryPage.path}`,
          filename: path.basename(memoryPage.path),
          extension: 'md',
          size: Buffer.byteLength(memoryPage.content, 'utf8'),
          isMarkdown: true,
          content: memoryPage.content,
          source: 'ai-memory'
        });
      }
    } catch {
      // Falha do MCP tratada silenciosamente para acionar a busca direta na wiki
    }

    // 2.2 Tentar busca direta no diretório wiki do AI Memory em disco
    try {
      const wikiResult = await findMemoryPageInWiki(memoryPagePath);
      if (wikiResult) {
        return res.json({
          path: `ai-memory:${wikiResult.path}`,
          filename: path.basename(wikiResult.path),
          extension: 'md',
          size: Buffer.byteLength(wikiResult.content, 'utf8'),
          isMarkdown: true,
          content: wikiResult.content,
          source: 'ai-memory'
        });
      }
    } catch {
      // Ignora e avança para a recuperação por histórico
    }
  }

  // 3. Estratégia Terciária: Recuperação resiliente no Histórico da Sessão Ativa
  if (conversationId) {
    try {
      const historyResult = await findContentInConversationHistory(conversationId, cleanPath, memoryPagePath);
      if (historyResult) {
        const extension = path.extname(historyResult.filename).replace('.', '').toLowerCase() || 'md';
        const isMarkdown = ['md', 'markdown', 'mdown', 'mkdn'].includes(extension);
        return res.json({
          path: historyResult.path || cleanPath,
          filename: historyResult.filename,
          extension,
          size: Buffer.byteLength(historyResult.content, 'utf8'),
          isMarkdown,
          content: historyResult.content,
          source: historyResult.source
        });
      }
    } catch {
      // Se a leitura do histórico falhar, prossegue para o 404 descritivo
    }
  }

  return res.status(404).json({
    error: 'Arquivo não encontrado nos diretórios autorizados, AI Memory ou histórico da conversa.',
    path: checkedCandidate || cleanPath
  });
});

/**
 * Salva (sobrescreve) um arquivo existente editado pelo visualizador in-app (CodeMirror / Monaco).
 * Regras de segurança: protegido pelo PIN global, somente diretórios autorizados,
 * somente arquivos já existentes (não cria arquivos novos), limite de 10MB e escrita atômica.
 */
filesRouter.put('/raw', express.json({ limit: '10mb' }), async (req: Request, res: Response) => {
  const rawPath = String(req.body?.path || '').trim();
  const content = req.body?.content;
  if (!rawPath || typeof content !== 'string') {
    return res.status(400).json({ error: 'Campos path (string) e content (string) são obrigatórios.' });
  }

  let cleanPath = rawPath.split('#')[0].trim().replace(/^file:\/\/\/?/, '');
  if (!cleanPath.match(/^[a-zA-Z]:/) && !cleanPath.startsWith('/') && !cleanPath.startsWith('\\')) {
    cleanPath = '/' + cleanPath;
  }
  const resolved = path.resolve(cleanPath);

  if (!isPathAllowed(resolved)) {
    return res.status(403).json({
      error: 'Acesso negado: o caminho solicitado está fora dos diretórios autorizados do Kraken.',
      path: resolved
    });
  }

  try {
    if (!fsSync.existsSync(resolved)) {
      return res.status(404).json({ error: 'Arquivo não encontrado (a edição in-app não cria arquivos novos).', path: resolved });
    }
    const stat = await fs.stat(resolved);
    if (!stat.isFile()) {
      return res.status(400).json({ error: 'O caminho solicitado não é um arquivo regular.', path: resolved });
    }
    if (Buffer.byteLength(content, 'utf8') > 10 * 1024 * 1024) {
      return res.status(413).json({ error: 'Conteúdo muito grande para salvar in-app (> 10MB).', path: resolved });
    }

    const tmpPath = `${resolved}.kraken-tmp-${process.pid}-${Date.now()}`;
    await fs.writeFile(tmpPath, content, { encoding: 'utf8', mode: stat.mode });
    await fs.rename(tmpPath, resolved);
    const newStat = await fs.stat(resolved);

    return res.json({ ok: true, path: resolved, size: newStat.size, savedAt: new Date().toISOString() });
  } catch (err) {
    return res.status(500).json({ error: (err as Error).message, path: resolved });
  }
});

/**
 * Faz upload seguro de imagem enviada pelo usuário no chat (PNG, JPEG, WebP, GIF até 10MB).
 * Valida MIME declarado + assinatura binária (magic bytes) antes de persistir em disco.
 */
filesRouter.post('/upload-image', express.json({ limit: '16mb' }), async (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as {
      filename?: string;
      mimeType?: string;
      dataBase64?: string;
      conversationId?: string;
    };

    const attachment = await saveUploadedImage({
      filename: body.filename,
      mimeType: body.mimeType,
      dataBase64: body.dataBase64 || '',
      conversationId: body.conversationId
    });

    return res.status(201).json({ ok: true, attachment });
  } catch (err) {
    if (err instanceof ImageUploadError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return res.status(500).json({ error: (err as Error).message || 'Falha ao salvar imagem.' });
  }
});

/**
 * Upload genérico de anexos do chat (planilhas, documentos, dados e imagens).
 * Mantém /upload-image intacto para retrocompatibilidade.
 */
filesRouter.post('/upload-attachment', express.json({ limit: '30mb' }), async (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as {
      filename?: string;
      mimeType?: string;
      dataBase64?: string;
      conversationId?: string;
    };

    const attachment = await saveUploadedAttachment({
      filename: body.filename,
      mimeType: body.mimeType,
      dataBase64: body.dataBase64 || '',
      conversationId: body.conversationId
    });

    return res.status(201).json({ ok: true, attachment });
  } catch (err) {
    if (err instanceof ImageUploadError) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return res.status(500).json({ error: (err as Error).message || 'Falha ao salvar arquivo anexo.' });
  }
});

/**
 * Download seguro de arquivos anexados no chat.
 * Restrito estritamente ao diretório de uploads (getUploadsDirectory) e extensões permitidas.
 */
filesRouter.get('/attachment', async (req: Request, res: Response) => {
  const rawPath = String(req.query.path || '').trim();
  if (!rawPath) {
    return res.status(400).json({ error: 'Parâmetro path é obrigatório.' });
  }

  const cleanPath = cleanRawPath(rawPath);
  if (!cleanPath || cleanPath.includes('\0') || hasTraversalSegment(cleanPath)) {
    return res.status(403).json({
      error: 'Acesso negado: caminho inválido ou tentativa de path traversal detectada.',
      path: cleanPath
    });
  }

  const uploadsRoot = getUploadsDirectory();
  const realUploadsRoot = fsSync.existsSync(uploadsRoot)
    ? await fs.realpath(uploadsRoot)
    : path.resolve(uploadsRoot);

  const candidatePath = path.resolve(cleanPath);
  if (candidatePath !== realUploadsRoot && !candidatePath.startsWith(`${realUploadsRoot}${path.sep}`)) {
    // Também verifica contra uploadsRoot antes de realpath (ex: symlinks de /tmp no macOS/Linux)
    const resolvedUploadsRoot = path.resolve(uploadsRoot);
    if (candidatePath !== resolvedUploadsRoot && !candidatePath.startsWith(`${resolvedUploadsRoot}${path.sep}`)) {
      return res.status(403).json({
        error: 'Acesso negado: somente arquivos dentro do diretório de uploads do chat podem ser baixados.',
        path: cleanPath
      });
    }
  }

  try {
    if (!fsSync.existsSync(candidatePath)) {
      return res.status(404).json({ error: 'Arquivo anexo não encontrado.', path: cleanPath });
    }

    const realPath = await fs.realpath(candidatePath);
    if (realPath !== realUploadsRoot && !realPath.startsWith(`${realUploadsRoot}${path.sep}`)) {
      return res.status(403).json({
        error: 'Acesso negado: o arquivo aponta para fora do diretório de uploads do chat.',
        path: cleanPath
      });
    }

    const stat = await fs.stat(realPath);
    if (!stat.isFile()) {
      return res.status(404).json({ error: 'Arquivo anexo não encontrado.', path: cleanPath });
    }

    const candidateInfo = getAttachmentMimeType(candidatePath);
    const realInfo = getAttachmentMimeType(realPath);
    const detected = candidateInfo && realInfo ? realInfo : null;
    if (!detected) {
      return res.status(415).json({ error: 'Tipo de arquivo não suportado para download de anexo.', path: cleanPath });
    }

    if (stat.size > MAX_FILE_UPLOAD_BYTES) {
      return res.status(413).json({ error: 'Arquivo muito grande para download (> 20MB).', path: realPath });
    }

    const fileBuffer = await fs.readFile(realPath);
    const downloadName = path.basename(realPath).replace(/["\r\n\\]/g, '_');
    res.setHeader('Content-Type', detected.mimeType);
    res.setHeader('Content-Length', String(fileBuffer.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.send(fileBuffer);
  } catch {
    return res.status(404).json({ error: 'Arquivo anexo não encontrado.', path: cleanPath });
  }
});

const hasTraversalSegment = (inputPath: string): boolean => {
  return inputPath.replace(/\\/g, '/').split('/').includes('..');
};

const isExplicitAbsolutePath = (inputPath: string): boolean => {
  return (
    inputPath.startsWith('/') ||
    inputPath.startsWith('\\') ||
    /^[a-zA-Z]:/.test(inputPath)
  );
};

const resolveMediaCandidatePaths = (cleanPath: string, subproject?: string): string[] => {
  const workspaceBase = path.resolve(process.env.WORKSPACE_DIR || '/workspace');
  const candidates: string[] = [];

  if (isExplicitAbsolutePath(cleanPath)) {
    const resolvedAbs = path.resolve(cleanPath);
    candidates.push(resolvedAbs);

    if (
      subproject &&
      (resolvedAbs === workspaceBase || resolvedAbs.startsWith(`${workspaceBase}${path.sep}`))
    ) {
      const subRel = resolvedAbs.slice(workspaceBase.length).replace(/^[/\\]+/, '');
      if (subRel && !subRel.startsWith(`${subproject}/`) && subRel !== subproject) {
        candidates.push(path.resolve(workspaceBase, subproject, subRel));
      }
    }
    return Array.from(new Set(candidates));
  }

  if (subproject) {
    candidates.push(path.resolve(workspaceBase, subproject, cleanPath));
  }
  candidates.push(path.resolve(workspaceBase, cleanPath));
  candidates.push(path.resolve('/app', cleanPath));
  candidates.push(path.resolve(process.cwd(), cleanPath));
  candidates.push(path.resolve('/root/.gemini/antigravity-cli/brain', cleanPath));

  return Array.from(new Set(candidates));
};

/**
 * Serve imagens binárias de forma segura (uploads do usuário, screenshots e imagens geradas pelo agente).
 * Restrito aos diretórios autorizados via isPathAllowed() e somente extensões de imagem.
 */
filesRouter.get('/media', async (req: Request, res: Response) => {
  const rawPath = String(req.query.path || '').trim();
  const subproject = typeof req.query.subproject === 'string' ? req.query.subproject.trim() : undefined;

  if (!rawPath) {
    return res.status(400).json({ error: 'Parâmetro path é obrigatório.' });
  }

  const cleanPath = cleanRawPath(rawPath);
  if (
    !cleanPath ||
    cleanPath.includes('\0') ||
    hasTraversalSegment(cleanPath) ||
    (subproject && (subproject.includes('\0') || hasTraversalSegment(subproject) || isExplicitAbsolutePath(subproject)))
  ) {
    return res.status(403).json({
      error: 'Acesso negado: caminho inválido ou tentativa de path traversal detectada.',
      path: cleanPath
    });
  }

  if (isExplicitAbsolutePath(cleanPath)) {
    if ((process.platform !== 'win32' && /^[a-zA-Z]:/.test(cleanPath)) || !isPathAllowed(path.resolve(cleanPath))) {
      return res.status(403).json({
        error: 'Acesso negado: o caminho solicitado está fora dos diretórios autorizados do Kraken.',
        path: cleanPath
      });
    }
  }

  const candidates = resolveMediaCandidatePaths(cleanPath, subproject);
  let hasAnyAllowedCandidate = false;

  for (const candidate of candidates) {
    if (!isPathAllowed(candidate)) continue;
    hasAnyAllowedCandidate = true;

    try {
      if (!fsSync.existsSync(candidate)) continue;

      const realPath = await fs.realpath(candidate);
      if (!isPathAllowed(realPath)) {
        return res.status(403).json({
          error: 'Acesso negado: o caminho solicitado aponta para fora dos diretórios autorizados do Kraken.',
          path: cleanPath
        });
      }

      const stat = await fs.stat(realPath);
      if (!stat.isFile()) continue;

      const candidateMime = getMediaMimeType(candidate);
      const realMime = getMediaMimeType(realPath);
      const mimeType = candidateMime && realMime ? realMime : null;
      if (!mimeType) {
        return res.status(415).json({ error: 'Tipo de arquivo não suportado para visualização de mídia.', path: candidate });
      }

      if (stat.size > MAX_MEDIA_READ_BYTES) {
        return res.status(413).json({ error: 'Imagem muito grande para exibição inline (> 20MB).', path: realPath });
      }

      const fileBuffer = await fs.readFile(realPath);
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Length', String(fileBuffer.length));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      if (mimeType === 'image/svg+xml') {
        res.setHeader('Content-Security-Policy', 'sandbox');
      }
      return res.send(fileBuffer);
    } catch {
      // Tenta próximo candidato
    }
  }

  if (!hasAnyAllowedCandidate) {
    return res.status(403).json({
      error: 'Acesso negado: o caminho solicitado está fora dos diretórios autorizados do Kraken.',
      path: cleanPath
    });
  }

  return res.status(404).json({
    error: 'Imagem não encontrada nos diretórios autorizados.',
    path: cleanPath
  });
});
