import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import express from 'express';

const tmpDir = path.join(os.tmpdir(), 'backup-deploy-test-' + randomUUID());
await fs.mkdir(tmpDir, { recursive: true });
process.env.DATA_DIR = tmpDir;

const {
  BackupDeployService,
  buildBackupSyncWorkflowYaml
} = await import('../dist-server/services/backupDeployService.js');
const { authRouter } = await import('../dist-server/routes/auth.js');

test('buildBackupSyncWorkflowYaml deve gerar workflow GitHub Actions válido para sync de fork e deploy Vercel Backup', () => {
  const yaml = buildBackupSyncWorkflowYaml(
    'ApenasGabs/compras-em-dois-estoque',
    'backup-acc/compras-em-dois-estoque',
    'main'
  );
  assert.match(yaml, /if: github\.repository == 'ApenasGabs\/compras-em-dois-estoque'/);
  assert.match(yaml, /repos\/backup-acc\/compras-em-dois-estoque\/merge-upstream/);
  assert.match(yaml, /BACKUP_VERCEL_TOKEN/);
  assert.match(yaml, /vercel@latest deploy --prebuilt --prod/);
});

test('BackupDeployService deve autenticar GitHub Backup e Vercel Backup isoladamente e orquestrar provisionProject', async () => {
  const storageFile = path.join(tmpDir, `backup-${randomUUID()}.json`);
  const service = new BackupDeployService(storageFile);

  const originalFetch = globalThis.fetch;
  try {
    // Mock de APIs do GitHub e da Vercel
    globalThis.fetch = async (url, init = {}) => {
      const u = String(url);
      const method = (init.method || 'GET').toUpperCase();

      if (u === 'https://api.github.com/user') {
        return new Response(
          JSON.stringify({ login: 'gabs-backup', name: 'Gabs Backup', email: 'backup@example.com' }),
          { status: 200 }
        );
      }

      if (u === 'https://api.vercel.com/v2/user') {
        return new Response(
          JSON.stringify({
            user: {
              id: 'usr_backup_123',
              username: 'gabs-backup-vc',
              email: 'backup@example.com',
              name: 'Gabs Backup VC',
              defaultTeamId: 'team_backup_999'
            }
          }),
          { status: 200 }
        );
      }

      if (u === 'https://api.github.com/repos/ApenasGabs/meu-app-leve') {
        return new Response(JSON.stringify({ default_branch: 'main', private: false }), { status: 200 });
      }

      if (u === 'https://api.github.com/repos/gabs-backup/meu-app-leve' && method === 'GET') {
        return new Response(JSON.stringify({ id: 554433, full_name: 'gabs-backup/meu-app-leve' }), {
          status: 200
        });
      }

      if (u === 'https://api.github.com/repos/gabs-backup/meu-app-leve/merge-upstream' && method === 'POST') {
        return new Response(JSON.stringify({ message: 'Successfully fetched and fast-forwarded' }), {
          status: 200
        });
      }

      if (u.startsWith('https://api.vercel.com/v9/projects/meu-app-leve') && method === 'GET') {
        return new Response(JSON.stringify({ error: { code: 'not_found' } }), { status: 404 });
      }

      if (u.startsWith('https://api.vercel.com/v10/projects') && !u.includes('/env') && method === 'POST') {
        return new Response(JSON.stringify({ id: 'prj_backup_abc', name: 'meu-app-leve' }), {
          status: 200
        });
      }

      if (u.includes('/env') && method === 'POST') {
        return new Response(JSON.stringify({ created: [] }), { status: 200 });
      }

      if (u.startsWith('https://api.vercel.com/v13/deployments') && method === 'POST') {
        return new Response(
          JSON.stringify({
            url: 'meu-app-leve-backup.vercel.app',
            alias: ['meu-app-leve.vercel.app']
          }),
          { status: 200 }
        );
      }

      return new Response(JSON.stringify({}), { status: 200 });
    };

    // 1. Status inicial desconectado
    const initial = await service.getStatus();
    assert.equal(initial.ready, false);
    assert.equal(initial.github.authenticated, false);
    assert.equal(initial.vercel.authenticated, false);

    // 2. Salvar token GitHub Backup
    const ghSaved = await service.saveGithubToken('ghp_mock_backup_token_123');
    assert.equal(ghSaved.success, true);
    assert.equal(ghSaved.username, 'gabs-backup');

    // 3. Salvar token Vercel Backup
    const vcSaved = await service.saveVercelToken('vc_mock_backup_token_456');
    assert.equal(vcSaved.success, true);
    assert.equal(vcSaved.username, 'gabs-backup-vc');
    assert.equal(vcSaved.teamId, 'team_backup_999');

    // 4. Status agora deve estar pronto (ready = true)
    const readyStatus = await service.getStatus();
    assert.equal(readyStatus.ready, true);
    assert.equal(readyStatus.github.username, 'gabs-backup');
    assert.equal(readyStatus.vercel.username, 'gabs-backup-vc');

    // 5. Provisionar um projeto (com installSyncWorkflow=false e copyEnvFromPrimaryVercel=false para teste isolado)
    const provision = await service.provisionProject({
      sourceRepo: 'ApenasGabs/meu-app-leve',
      installSyncWorkflow: false,
      copyEnvFromPrimaryVercel: false,
      envVars: { VITE_API_URL: 'https://api.example.com' }
    });

    assert.equal(provision.success, true);
    assert.equal(provision.sourceRepo, 'ApenasGabs/meu-app-leve');
    assert.equal(provision.forkRepo, 'gabs-backup/meu-app-leve');
    assert.equal(provision.vercelProjectId, 'prj_backup_abc');
    assert.equal(provision.productionUrl, 'https://meu-app-leve.vercel.app');
    assert.equal(provision.envVarsCopied, 1);

    // 6. Deve ter registrado o projeto na lista deployedProjects
    const afterProvision = await service.getStatus();
    assert.equal(afterProvision.deployedProjects.length, 1);
    assert.equal(afterProvision.deployedProjects[0].forkRepo, 'gabs-backup/meu-app-leve');

    // 7. Logout isolado
    await service.logoutGithub();
    await service.logoutVercel();
    const afterLogout = await service.getStatus();
    assert.equal(afterLogout.ready, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('authRouter: endpoints /api/auth/backup-deploy/* devem responder corretamente', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRouter);

  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api/auth`;

  try {
    const statusRes = await fetch(`${baseUrl}/backup-deploy/status`);
    assert.equal(statusRes.status, 200);
    const statusData = await statusRes.json();
    assert.ok(typeof statusData.ready === 'boolean');
    assert.ok(Array.isArray(statusData.deployedProjects));

    const emptyGhTokenRes = await fetch(`${baseUrl}/backup-deploy/github/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    assert.equal(emptyGhTokenRes.status, 400);

    const emptyVcTokenRes = await fetch(`${baseUrl}/backup-deploy/vercel/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    assert.equal(emptyVcTokenRes.status, 400);
  } finally {
    server.close();
  }
});

test('BackupDeployService.pollGithubToken deve aplicar throttling RFC 8628 e recuperar de slow_down sem loop infinito (Issue #237)', async () => {
  const storageFile = path.join(tmpDir, `backup-slowdown-${randomUUID()}.json`);
  const service = new BackupDeployService(storageFile);

  const originalFetch = globalThis.fetch;
  const originalDateNow = Date.now;
  let fakeNow = 1_700_000_000_000;
  let oauthCalls = 0;

  try {
    Date.now = () => fakeNow;

    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u === 'https://github.com/login/device/code') {
        return new Response(
          JSON.stringify({
            device_code: 'dev_code_237',
            user_code: 'ABCD-1234',
            verification_uri: 'https://github.com/login/device',
            interval: 5,
            expires_in: 900
          }),
          { status: 200 }
        );
      }

      if (u === 'https://github.com/login/oauth/access_token') {
        oauthCalls += 1;
        if (oauthCalls === 1) {
          return new Response(
            JSON.stringify({ error: 'slow_down', interval: 10 }),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify({ access_token: 'gho_recovered_after_slowdown' }),
          { status: 200 }
        );
      }

      if (u === 'https://api.github.com/user') {
        return new Response(
          JSON.stringify({ login: 'gabs-backup-237', name: 'Gabs 237' }),
          { status: 200 }
        );
      }

      return new Response(JSON.stringify({}), { status: 200 });
    };

    const started = await service.startGithubDeviceFlow();
    assert.equal(started.userCode, 'ABCD-1234');
    assert.equal(started.interval, 5);

    // 1º poll bate no GitHub e recebe slow_down com novo interval = 10s
    const firstPoll = await service.pollGithubToken();
    assert.equal(firstPoll.status, 'slow_down');
    assert.equal(firstPoll.interval, 10);
    assert.equal(oauthCalls, 1);

    // 2º poll após apenas 5s (antes dos 10.5s exigidos) deve ser bloqueado localmente pelo throttle
    fakeNow += 5000;
    const throttledPoll = await service.pollGithubToken();
    assert.equal(throttledPoll.status, 'pending');
    assert.equal(throttledPoll.interval, 10);
    assert.equal(oauthCalls, 1, 'Não deve chamar a API do GitHub durante a janela de throttle');

    // 3º poll após completar a janela de 10.6s bate no GitHub e resgata o access_token com sucesso
    fakeNow += 5600;
    const finalPoll = await service.pollGithubToken();
    assert.equal(finalPoll.status, 'success');
    assert.equal(finalPoll.username, 'gabs-backup-237');
    assert.equal(oauthCalls, 2);
  } finally {
    globalThis.fetch = originalFetch;
    Date.now = originalDateNow;
  }
});
