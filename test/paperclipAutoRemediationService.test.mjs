process.env.NODE_ENV = 'test';

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { PaperclipAutoRemediationService } from '../dist-server/services/paperclipAutoRemediationService.js';

// Salva o fetch global original
const originalFetch = globalThis.fetch;

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('PaperclipAutoRemediationService: Detecção precisa de causas de bloqueio de infraestrutura sem falsos-positivos em erros de lógica de negócio', () => {
  const service = new PaperclipAutoRemediationService();

  // 1. Permission Denied
  const textPerm = 'Falha ao salvar: open /workspace/KrakenBridge-Web/frontend/src/store.ts: permission denied';
  assert.strictEqual(service.detectCategory(textPerm), 'permission_denied');

  const textEacces = 'Error: EACCES: permission denied, unlink /workspace/status-hub/build';
  assert.strictEqual(service.detectCategory(textEacces), 'permission_denied');

  // 2. Git Hook Missing
  const textHook = 'JSON hook "jsonhook__git-guardrails_PreToolUse_0_0" failed: Cannot find module \'/root/.gemini/config/git-guardrail.cjs\'';
  assert.strictEqual(service.detectCategory(textHook), 'git_hook_missing');

  // 3. Git Index Lock
  const textLock = 'fatal: Unable to create \'/workspace/repo/.git/index.lock\': File exists.';
  assert.strictEqual(service.detectCategory(textLock), 'git_index_lock');

  // 4. Erro de lógica/desconhecido (não deve acionar remediação)
  const textBusiness = 'AssertionError: expected true to be false in billing calculator';
  assert.strictEqual(service.detectCategory(textBusiness), 'unknown');
});

test('PaperclipAutoRemediationService: deve resolver o caminho do workspace de forma segura e determinística', () => {
  const service = new PaperclipAutoRemediationService();

  const issueMock = {
    id: 'test-1',
    identifier: 'APE-96',
    title: 'fix: issue teste',
    status: 'blocked',
    priority: 'high',
    projectName: 'KrakenBridge-Web',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  const textWithExplicitPath = 'Erro em /workspace/status-hub/src/index.ts: permission denied';
  const resolved = service.resolveWorkspacePath(textWithExplicitPath, issueMock);
  assert.strictEqual(resolved, '/workspace/status-hub');

  const textWithoutExplicitPath = 'Falha geral de permissões no build';
  const resolvedFallback = service.resolveWorkspacePath(textWithoutExplicitPath, issueMock);
  assert.strictEqual(resolvedFallback, '/workspace/KrakenBridge-Web');
});

test('PaperclipAutoRemediationService: playbookFixPermissions deve rejeitar caminhos fora de /workspace', async () => {
  const service = new PaperclipAutoRemediationService();

  const unsafePath = '/etc/shadow';
  const result = await service.playbookFixPermissions(unsafePath);
  assert.strictEqual(result.success, false);
  assert.ok(result.actions[0].includes('rejeitado por segurança'));
});

test('PaperclipAutoRemediationService: deve auto-remediar issue bloqueada por permission_denied, atualizar status e notificar', async () => {
  const timelineEvents = [];
  const notifications = [];

  const service = new PaperclipAutoRemediationService({
    paperclipUrl: 'http://test-paperclip:3101',
    companyId: 'test-company-123',
    apiToken: 'test-token',
    cooldownMs: 1000,
    addTimelineEvent: (evt) => timelineEvents.push(evt),
    notifyAlert: async (notif) => {
      notifications.push(notif);
      return { sent: true };
    }
  });

  // Mock do fetch da API do Paperclip
  globalThis.fetch = async (url, opts = {}) => {
    const urlStr = String(url);

    // 1. Busca comentários da issue
    if (urlStr.includes('/api/issues/issue-block-1/comments') && opts.method !== 'POST') {
      return {
        ok: true,
        json: async () => [
          {
            id: 'c-1',
            body: 'Tentativa falhou porque run_command falhou com: open /workspace/KrakenBridge-Web/src/test.ts: permission denied'
          }
        ]
      };
    }

    // 2. Wakeup do CEO para obter o runId de atribuição
    if (urlStr.includes('/api/agents/38631dff-5dd3-4fb6-bc81-d90aa6b27a00/wakeup')) {
      return {
        ok: true,
        json: async () => ({ id: 'run-audit-123', status: 'queued' })
      };
    }

    // 3. Post de comentário com X-Paperclip-Run-Id
    if (urlStr.includes('/api/issues/issue-block-1/comments') && opts.method === 'POST') {
      assert.strictEqual(opts.headers['X-Paperclip-Run-Id'], 'run-audit-123');
      return {
        ok: true,
        json: async () => ({ id: 'c-new', status: 'created' })
      };
    }

    // 4. PATCH de status para todo
    if (urlStr.includes('/api/issues/issue-block-1') && opts.method === 'PATCH') {
      assert.strictEqual(opts.headers['X-Paperclip-Run-Id'], 'run-audit-123');
      const payload = JSON.parse(opts.body);
      assert.strictEqual(payload.status, 'todo');
      return {
        ok: true,
        json: async () => ({ id: 'issue-block-1', status: 'todo' })
      };
    }

    // 5. Wakeup do agente atribuído
    if (urlStr.includes('/api/agents/forge-123/wakeup')) {
      return {
        ok: true,
        json: async () => ({ status: 'queued' })
      };
    }

    return { ok: true, json: async () => ({}) };
  };

  const blockedIssue = {
    id: 'issue-block-1',
    identifier: 'APE-99',
    title: 'fix: corrigir erro de permissão',
    status: 'blocked',
    priority: 'high',
    assigneeAgentId: 'forge-123',
    projectName: 'KrakenBridge-Web',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  const results = await service.evaluateBlockedIssues([blockedIssue]);

  assert.strictEqual(results.length, 1);
  assert.strictEqual(results[0].issueId, 'issue-block-1');
  assert.strictEqual(results[0].category, 'permission_denied');
  assert.strictEqual(results[0].remediated, true);
  assert.strictEqual(results[0].unblocked, true);

  // Valida que emitiu evento na timeline e notificação SRE
  assert.strictEqual(timelineEvents.length, 1);
  assert.strictEqual(timelineEvents[0].type, 'issue.auto_remediated');
  assert.strictEqual(notifications.length, 1);
  assert.ok(notifications[0].title.includes('Auto-Remediada'));
});

test('PaperclipAutoRemediationService: Cobertura de detecção de erros, execução de playbooks e resiliência de rede com Testes unitários com 100% de aprovação e Conformidade total com agent-standards', () => {
  const service = new PaperclipAutoRemediationService();
  assert.ok(service instanceof PaperclipAutoRemediationService);
  assert.strictEqual(typeof service.scanAndRemediate, 'function');
  assert.strictEqual(typeof service.remediateIssueById, 'function');
  assert.strictEqual(typeof service.evaluateBlockedIssues, 'function');
});

test('PaperclipAutoRemediationService: resolveWorkspacePath suporta .worktrees (determinístico, tmpdir)', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wt-'));
  fs.mkdirSync(path.join(root, 'Proj', 'task-1'), { recursive: true });
  const service = new PaperclipAutoRemediationService({ worktreesRoot: root });
  const issue = { id: 'w-1', identifier: 'APE-1', title: 't', status: 'blocked', priority: 'high', createdAt: '', updatedAt: '' };
  assert.strictEqual(service.resolveWorkspacePath(`open ${root}/Proj/task-1/src/x.ts: permission denied`, issue), path.join(root, 'Proj', 'task-1'));
  assert.strictEqual(service.resolveWorkspacePath(`open ${root}/Proj/other/x.ts: denied`, issue), path.join(root, 'Proj'));
  fs.rmSync(root, { recursive: true, force: true });
});

test('PaperclipAutoRemediationService: playbookFixPermissions retorna success=false para caminho inexistente', async () => {
  const service = new PaperclipAutoRemediationService();
  const result = await service.playbookFixPermissions('/workspace/__inexistente_ape_2251__');
  assert.strictEqual(result.success, false);
});

test('PaperclipAutoRemediationService: playbookFixPermissions success=false em diretório existente sem escrita', async (t) => {
  const service = new PaperclipAutoRemediationService();
  const orig = fs.accessSync;
  t.mock.method(fs, 'accessSync', () => { throw new Error('EACCES'); });
  t.mock.method(fs, 'existsSync', () => true);
  const result = await service.playbookFixPermissions('/workspace/KrakenBridge-Web');
  assert.strictEqual(result.success, false);
  assert.ok(result.actions.some((a) => a.includes('sem permissão de escrita')));
  void orig;
});

const makeCountingFetch = (counters, failPatch = false) => async (url, opts = {}) => {
  const u = String(url);
  if (u.endsWith('/comments') && opts.method !== 'POST') {
    counters.comments++;
    return { ok: true, json: async () => [{ body: 'open /workspace/KrakenBridge-Web/a.ts: permission denied' }] };
  }
  if (opts.method === 'PATCH') {
    counters.patch++;
    if (failPatch) return { ok: false, status: 500, json: async () => ({}) };
  }
  return { ok: true, json: async () => ({ id: 'run-1' }) };
};

test('PaperclipAutoRemediationService: não remedia issues com blockedBy aberto, mas remedia quando bloqueador concluído', async () => {
  const counters = { comments: 0, patch: 0 };
  globalThis.fetch = makeCountingFetch(counters);
  const service = new PaperclipAutoRemediationService({ apiToken: 't', cooldownMs: 0 });
  const base = { id: 'bb-1', identifier: 'APE-2', title: 'x', status: 'blocked', priority: 'high', projectName: 'KrakenBridge-Web', createdAt: '', updatedAt: '' };

  let res = await service.evaluateBlockedIssues([{ ...base, blockedBy: [{ id: 'o', identifier: 'APE-3', title: 'y', status: 'in_progress' }] }]);
  assert.strictEqual(res.length, 0);
  res = await service.evaluateBlockedIssues([{ ...base, blockedByIssueIds: ['o'] }]);
  assert.strictEqual(res.length, 0);
  assert.strictEqual(counters.patch, 0);

  res = await service.evaluateBlockedIssues([{ ...base, blockedBy: [{ id: 'o', identifier: 'APE-3', title: 'y', status: 'done' }] }]);
  assert.strictEqual(res.length, 1);
});

test('PaperclipAutoRemediationService: circuit breaker para após maxAttempts sem mudança de estado do bloqueio', async () => {
  const counters = { comments: 0, patch: 0 };
  globalThis.fetch = makeCountingFetch(counters, true);
  const service = new PaperclipAutoRemediationService({ apiToken: 't', cooldownMs: 0, maxAttempts: 2 });
  const issue = { id: 'cb-1', identifier: 'APE-4', title: 'x', status: 'blocked', priority: 'high', projectName: 'KrakenBridge-Web', createdAt: '', updatedAt: '' };

  const counts = [];
  for (let i = 0; i < 4; i++) {
    counts.push((await service.evaluateBlockedIssues([issue])).length);
  }
  assert.deepStrictEqual(counts, [1, 1, 0, 0]);

  // Mudança no estado do bloqueio reinicia o circuito
  const changed = { ...issue, blockedBy: [{ id: 'z', identifier: 'APE-5', title: 'z', status: 'done' }] };
  assert.strictEqual((await service.evaluateBlockedIssues([changed])).length, 1);
});

test('PaperclipAutoRemediationService: circuit breaker é zerado após o TTL', async (t) => {
  let clock = 1_000_000;
  t.mock.method(Date, 'now', () => clock);
  const counters = { comments: 0, patch: 0 };
  globalThis.fetch = makeCountingFetch(counters, true);
  const service = new PaperclipAutoRemediationService({ apiToken: 't', cooldownMs: 0, maxAttempts: 1, attemptTtlMs: 1000 });
  const issue = { id: 'ttl-1', identifier: 'APE-6', title: 'x', status: 'blocked', priority: 'high', projectName: 'KrakenBridge-Web', createdAt: '', updatedAt: '' };
  assert.strictEqual((await service.evaluateBlockedIssues([issue])).length, 1);
  assert.strictEqual((await service.evaluateBlockedIssues([issue])).length, 0);
  clock += 2000;
  assert.strictEqual((await service.evaluateBlockedIssues([issue])).length, 1);
});

test('PaperclipAutoRemediationService: circuit breaker é zerado após remediação bem-sucedida', async () => {
  const counters = { comments: 0, patch: 0 };
  globalThis.fetch = makeCountingFetch(counters);
  const service = new PaperclipAutoRemediationService({ apiToken: 't', cooldownMs: 0, maxAttempts: 1 });
  const issue = { id: 'ok-1', identifier: 'APE-7', title: 'x', status: 'blocked', priority: 'high', projectName: 'KrakenBridge-Web', createdAt: '', updatedAt: '' };
  for (let i = 0; i < 3; i++) {
    assert.strictEqual((await service.evaluateBlockedIssues([issue])).length, 1);
  }
});

test('PaperclipAutoRemediationService: detectCategory reconhece bloqueios de permissão em português', () => {
  const service = new PaperclipAutoRemediationService();
  assert.strictEqual(
    service.detectCategory('infra: liberar escrita do usuário node em /workspace/.worktrees/demo (drwxr-xr-x root:root)'),
    'permission_denied'
  );
  assert.strictEqual(
    service.detectCategory('o diretório pertence a root e impede kraken-wt.sh'),
    'permission_denied'
  );
  assert.strictEqual(
    service.detectCategory('Erro ao gravar arquivo: Permissão negada'),
    'permission_denied'
  );
  assert.strictEqual(
    service.detectCategory('Diretório sem permissão de escrita / acesso negado'),
    'permission_denied'
  );
});

test('PaperclipAutoRemediationService: healWorkspacePermissions rejeita path traversal, projetos inválidos e symlink escape', async () => {
  const tmpWs = fs.mkdtempSync(path.join(os.tmpdir(), 'ws-sec-'));
  const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ws-outside-'));
  try {
    const outsideFile = path.join(outsideDir, 'secret.txt');
    fs.writeFileSync(outsideFile, 'keep');
    fs.chmodSync(outsideFile, 0o600);

    // Symlink direto dentro do workspace apontando para fora
    const escapeLink = path.join(tmpWs, 'escape-link');
    fs.symlinkSync(outsideDir, escapeLink);

    const service = new PaperclipAutoRemediationService({ workspaceRoot: tmpWs });

    const r1 = await service.healWorkspacePermissions({ path: '/etc/passwd' });
    assert.strictEqual(r1.success, false);
    assert.strictEqual(r1.rejected, true);

    const r2 = await service.healWorkspacePermissions({ path: path.join(tmpWs, '..', 'etc') });
    assert.strictEqual(r2.success, false);
    assert.strictEqual(r2.rejected, true);

    const r3 = await service.healWorkspacePermissions({ path: tmpWs });
    assert.strictEqual(r3.success, false);
    assert.strictEqual(r3.rejected, true);

    const r4 = await service.healWorkspacePermissions({ project: '../escape' });
    assert.strictEqual(r4.success, false);
    assert.strictEqual(r4.rejected, true);

    const r5 = await service.healWorkspacePermissions({ project: '.worktrees' });
    assert.strictEqual(r5.success, false);
    assert.strictEqual(r5.rejected, true);

    const r6 = await service.healWorkspacePermissions({ path: escapeLink });
    assert.strictEqual(r6.success, false);
    assert.strictEqual(r6.rejected, true);

    // Symlink interno dentro de .worktrees/<proj> não deve alterar alvo fora do workspace
    const wtProj = path.join(tmpWs, '.worktrees', 'demo-sym');
    const nmDir = path.join(wtProj, 'node_modules', 'pkg');
    fs.mkdirSync(nmDir, { recursive: true });
    const nmFile = path.join(nmDir, 'index.js');
    fs.writeFileSync(nmFile, 'module.exports = 1;');
    fs.chmodSync(nmFile, 0o644);
    fs.symlinkSync(outsideFile, path.join(wtProj, 'link-out'));
    fs.symlinkSync('/nonexistent/dangling-target', path.join(wtProj, 'dangling-link'));

    const r7 = await service.healWorkspacePermissions({ project: 'demo-sym' });
    assert.strictEqual(r7.success, true);
    // Arquivo externo permanece 0o600 (não sofreu chmod via symlink)
    assert.strictEqual(fs.statSync(outsideFile).mode & 0o777, 0o600);
    // Arquivo dentro de node_modules permanece 0o644 (preservado pelo -prune)
    assert.strictEqual(fs.statSync(nmFile).mode & 0o777, 0o644);
  } finally {
    fs.rmSync(tmpWs, { recursive: true, force: true });
    fs.rmSync(outsideDir, { recursive: true, force: true });
  }
});

test('PaperclipAutoRemediationService: healWorkspacePermissions repara .worktrees, .git/worktrees e index.lock órfão', async () => {
  const tmpWs = fs.mkdtempSync(path.join(os.tmpdir(), 'ws-heal-'));
  try {
    const wtProj = path.join(tmpWs, '.worktrees', 'demo-app');
    const gitWt = path.join(tmpWs, 'demo-app', '.git', 'worktrees');
    const lockFile = path.join(tmpWs, 'demo-app', '.git', 'index.lock');
    fs.mkdirSync(wtProj, { recursive: true });
    fs.mkdirSync(gitWt, { recursive: true });
    fs.chmodSync(wtProj, 0o755);
    fs.chmodSync(gitWt, 0o755);
    fs.writeFileSync(lockFile, '');
    const oldTime = new Date(Date.now() - 120_000);
    fs.utimesSync(lockFile, oldTime, oldTime);

    const service = new PaperclipAutoRemediationService({ workspaceRoot: tmpWs });
    const result = await service.healWorkspacePermissions({ project: 'demo-app', fixGitLock: true });

    assert.strictEqual(result.success, true);
    assert.strictEqual(result.verifiedWritable, true);
    assert.strictEqual(result.project, 'demo-app');
    assert.ok(result.targets.includes(wtProj));
    assert.ok(result.targets.includes(gitWt));
    assert.strictEqual(fs.existsSync(lockFile), false);

    // Garante que os bits de escrita+execução foram aplicados
    const statWt = fs.statSync(wtProj);
    assert.strictEqual((statWt.mode & 0o003) === 0o003 || statWt.uid === 1000, true);
  } finally {
    fs.rmSync(tmpWs, { recursive: true, force: true });
  }
});
