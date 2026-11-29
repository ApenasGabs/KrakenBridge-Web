import fs from 'fs/promises';
import path from 'path';
import { spawn } from 'child_process';

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
const DEFAULT_STORAGE_FILE = path.join(DATA_DIR, 'backup_deploy_account.json');
const PRIMARY_GH_HOSTS_FILE = path.join(process.env.GH_CONFIG_DIR || '/root/.config/gh', 'hosts.yml');
const PRIMARY_VERCEL_AUTH_FILE = path.join(
  process.env.VERCEL_CONFIG_DIR || '/root/.config/com.vercel.cli',
  'auth.json'
);
const PRIMARY_VERCEL_CONFIG_FILE = path.join(
  process.env.VERCEL_CONFIG_DIR || '/root/.config/com.vercel.cli',
  'config.json'
);

const GITHUB_CLIENT_ID = '178c6fc778ccc68e1d6a';
const VERCEL_CLIENT_ID = 'cl_HYyOPBNtFMfHhaUn9L4QPfTZz6TP47bp';

export interface BackupGithubAccountStatus {
  authenticated: boolean;
  username?: string;
  name?: string;
  email?: string;
  hasToken?: boolean;
  updatedAt?: string;
  error?: string;
}

export interface BackupVercelAccountStatus {
  authenticated: boolean;
  username?: string;
  email?: string;
  name?: string;
  userId?: string;
  teamId?: string;
  hasToken?: boolean;
  updatedAt?: string;
  error?: string;
}

export interface BackupDeployedProjectRecord {
  sourceRepo: string;
  forkRepo: string;
  forkUrl: string;
  branch: string;
  vercelProjectId: string;
  vercelProjectName: string;
  vercelOrgId: string;
  productionUrl?: string;
  workflowInstalled: boolean;
  primaryVercelRemoved?: boolean;
  envVarsCopied?: number;
  lastSyncedAt: string;
}

export interface BackupDeployStatus {
  github: BackupGithubAccountStatus;
  vercel: BackupVercelAccountStatus;
  ready: boolean;
  deployedProjects: BackupDeployedProjectRecord[];
}

interface StoredBackupData {
  github?: {
    token: string;
    username: string;
    name?: string;
    email?: string;
    updatedAt: string;
  };
  vercel?: {
    token: string;
    username: string;
    email?: string;
    name?: string;
    userId?: string;
    teamId?: string;
    updatedAt: string;
  };
  deployedProjects?: BackupDeployedProjectRecord[];
}

interface GithubPendingSession {
  device_code: string;
  user_code: string;
  verification_uri: string;
  interval: number;
  expires_at: number;
  next_poll_at?: number;
  in_flight?: boolean;
}

interface VercelPendingSession {
  device_code: string;
  user_code: string;
  verification_uri: string;
  verification_uri_complete: string;
  interval: number;
  expires_at: number;
  next_poll_at?: number;
  in_flight?: boolean;
}

export interface ProvisionBackupDeployInput {
  sourceRepo: string;
  projectName?: string;
  branch?: string;
  installSyncWorkflow?: boolean;
  copyEnvFromPrimaryVercel?: boolean;
  primaryVercelProjectName?: string;
  removePrimaryVercelProject?: boolean;
  envVars?: Record<string, string>;
}

export interface ProvisionBackupDeployStep {
  step: string;
  status: 'success' | 'skipped' | 'warning';
  detail: string;
}

export interface ProvisionBackupDeployResult {
  success: boolean;
  sourceRepo: string;
  forkRepo: string;
  forkUrl: string;
  branch: string;
  vercelProjectId: string;
  vercelProjectName: string;
  vercelOrgId: string;
  productionUrl: string;
  workflowInstalled: boolean;
  primaryVercelRemoved: boolean;
  envVarsCopied: number;
  steps: ProvisionBackupDeployStep[];
}

export const buildBackupSyncWorkflowYaml = (
  sourceRepo: string,
  forkRepo: string,
  defaultBranch: string
): string => `name: Sync Fork & Deploy to Backup Vercel

on:
  push:
    branches:
      - ${defaultBranch}
  workflow_dispatch:

concurrency:
  group: backup-deploy-\${{ github.ref }}
  cancel-in-progress: true

jobs:
  sync-and-deploy-backup:
    if: github.repository == '${sourceRepo}'
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Source Repository
        uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Sync Backup GitHub Fork (${forkRepo})
        env:
          BACKUP_GH_TOKEN: \${{ secrets.BACKUP_GH_TOKEN }}
        run: |
          if [ -z "$BACKUP_GH_TOKEN" ]; then
            echo "::warning::Secret BACKUP_GH_TOKEN ausente."
            exit 0
          fi
          curl -sf -X POST \\
            -H "Accept: application/vnd.github+json" \\
            -H "Authorization: Bearer $BACKUP_GH_TOKEN" \\
            "https://api.github.com/repos/${forkRepo}/merge-upstream" \\
            -d '{"branch":"${defaultBranch}"}' || \\
          (
            git config user.name "Backup Deploy Bot"
            git config user.email "backup-bot@users.noreply.github.com"
            git push --force "https://x-access-token:\${BACKUP_GH_TOKEN}@github.com/${forkRepo}.git" "HEAD:refs/heads/${defaultBranch}"
          )

      - name: Deploy to Backup Vercel Account
        env:
          VERCEL_TOKEN: \${{ secrets.BACKUP_VERCEL_TOKEN }}
          VERCEL_ORG_ID: \${{ secrets.BACKUP_VERCEL_ORG_ID }}
          VERCEL_PROJECT_ID: \${{ secrets.BACKUP_VERCEL_PROJECT_ID }}
        run: |
          if [ -z "$VERCEL_TOKEN" ] || [ -z "$VERCEL_ORG_ID" ] || [ -z "$VERCEL_PROJECT_ID" ]; then
            echo "Secrets da Vercel Backup nao configurados; confiando apenas no webhook Git do fork."
            exit 0
          fi
          npx --yes vercel@latest pull --yes --environment=production --token="$VERCEL_TOKEN"
          npx --yes vercel@latest build --prod --token="$VERCEL_TOKEN"
          npx --yes vercel@latest deploy --prebuilt --prod --yes --token="$VERCEL_TOKEN"
`;

export class BackupDeployService {
  private storageFile: string;
  private ghPendingSession: GithubPendingSession | null = null;
  private vcPendingSession: VercelPendingSession | null = null;

  constructor(storageFile = DEFAULT_STORAGE_FILE) {
    this.storageFile = storageFile;
  }

  private async readStorage(): Promise<StoredBackupData> {
    try {
      const raw = await fs.readFile(this.storageFile, 'utf8');
      return JSON.parse(raw) as StoredBackupData;
    } catch {
      return {};
    }
  }

  private async writeStorage(data: StoredBackupData): Promise<void> {
    await fs.mkdir(path.dirname(this.storageFile), { recursive: true });
    await fs.writeFile(this.storageFile, JSON.stringify(data, null, 2), 'utf8');
  }

  /**
   * Obtém o status consolidado da Conta Backup (GitHub + Vercel + projetos provisionados)
   */
  async getStatus(verifyRemote = false): Promise<BackupDeployStatus> {
    const stored = await this.readStorage();

    const ghStatus: BackupGithubAccountStatus = stored.github?.token
      ? {
          authenticated: true,
          username: stored.github.username,
          name: stored.github.name,
          email: stored.github.email,
          hasToken: true,
          updatedAt: stored.github.updatedAt
        }
      : { authenticated: false };

    const vcStatus: BackupVercelAccountStatus = stored.vercel?.token
      ? {
          authenticated: true,
          username: stored.vercel.username,
          email: stored.vercel.email,
          name: stored.vercel.name,
          userId: stored.vercel.userId,
          teamId: stored.vercel.teamId,
          hasToken: true,
          updatedAt: stored.vercel.updatedAt
        }
      : { authenticated: false };

    if (verifyRemote && stored.github?.token) {
      try {
        const res = await fetch('https://api.github.com/user', {
          headers: {
            Authorization: `Bearer ${stored.github.token}`,
            'User-Agent': 'KrakenBridge-Web'
          }
        });
        if (!res.ok) {
          ghStatus.authenticated = false;
          ghStatus.error = 'Token do GitHub Backup expirado ou revogado.';
        }
      } catch (err) {
        ghStatus.error = (err as Error).message;
      }
    }

    if (verifyRemote && stored.vercel?.token) {
      try {
        const res = await fetch('https://api.vercel.com/v2/user', {
          headers: {
            Authorization: `Bearer ${stored.vercel.token}`,
            'User-Agent': 'KrakenBridge-Web'
          }
        });
        if (!res.ok) {
          vcStatus.authenticated = false;
          vcStatus.error = 'Token da Vercel Backup expirado ou revogado.';
        }
      } catch (err) {
        vcStatus.error = (err as Error).message;
      }
    }

    return {
      github: ghStatus,
      vercel: vcStatus,
      ready: ghStatus.authenticated && vcStatus.authenticated,
      deployedProjects: stored.deployedProjects || []
    };
  }

  // ==========================================================
  // GITHUB BACKUP AUTH (Device Flow & PAT) — Isolado do gh CLI
  // ==========================================================

  async startGithubDeviceFlow(): Promise<{
    userCode: string;
    verificationUri: string;
    interval: number;
  }> {
    const response = await fetch('https://github.com/login/device/code', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        client_id: GITHUB_CLIENT_ID,
        scope: 'repo,read:org,workflow,user:email'
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Falha ao solicitar código do GitHub Backup: ${errText}`);
    }

    const data = (await response.json()) as {
      device_code: string;
      user_code: string;
      verification_uri?: string;
      expires_in?: number;
      interval?: number;
    };

    const interval = data.interval || 5;
    this.ghPendingSession = {
      device_code: data.device_code,
      user_code: data.user_code,
      verification_uri: data.verification_uri || 'https://github.com/login/device',
      interval,
      expires_at: Date.now() + (data.expires_in || 900) * 1000,
      next_poll_at: 0,
      in_flight: false
    };

    return {
      userCode: data.user_code,
      verificationUri: this.ghPendingSession.verification_uri,
      interval: this.ghPendingSession.interval
    };
  }

  async pollGithubToken(): Promise<{
    status: 'pending' | 'slow_down' | 'expired' | 'denied' | 'error' | 'success' | 'no_session';
    username?: string;
    interval?: number;
    error?: string;
  }> {
    if (!this.ghPendingSession) {
      return { status: 'no_session', error: 'Nenhuma sessão de autenticação do GitHub Backup ativa.' };
    }

    if (Date.now() > this.ghPendingSession.expires_at) {
      this.ghPendingSession = null;
      return { status: 'expired', error: 'Código expirado. Inicie novamente.' };
    }

    // RFC 8628 Seção 3.5: Protege contra chamadas concorrentes ou antes da janela mínima exigida pelo GitHub
    if (
      this.ghPendingSession.in_flight ||
      (this.ghPendingSession.next_poll_at && Date.now() < this.ghPendingSession.next_poll_at)
    ) {
      return { status: 'pending', interval: this.ghPendingSession.interval };
    }

    const session = this.ghPendingSession;
    session.in_flight = true;

    try {
      const response = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          client_id: GITHUB_CLIENT_ID,
          device_code: session.device_code,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code'
        })
      });

      const data = (await response.json()) as {
        error?: string;
        error_description?: string;
        access_token?: string;
        interval?: number;
      };

      if (data.error) {
        if (data.error === 'authorization_pending') {
          if (typeof data.interval === 'number' && data.interval > 0) {
            session.interval = data.interval;
          }
          session.next_poll_at = Date.now() + session.interval * 1000 + 300;
          return { status: 'pending', interval: session.interval };
        }
        if (data.error === 'slow_down') {
          const nextInterval =
            typeof data.interval === 'number' && data.interval > session.interval
              ? data.interval
              : session.interval + 5;
          session.interval = nextInterval;
          session.next_poll_at = Date.now() + nextInterval * 1000 + 500;
          return { status: 'slow_down', interval: nextInterval };
        }
        if (data.error === 'expired_token') {
          this.ghPendingSession = null;
          return { status: 'expired', error: 'Código expirado no GitHub.' };
        }
        if (data.error === 'access_denied') {
          this.ghPendingSession = null;
          return { status: 'denied', error: 'Autorização recusada no GitHub.' };
        }
        return { status: 'error', error: data.error_description || data.error };
      }

      if (data.access_token) {
        this.ghPendingSession = null;
        const saved = await this.saveGithubToken(data.access_token);
        return { status: 'success', username: saved.username };
      }

      session.next_poll_at = Date.now() + session.interval * 1000 + 300;
      return { status: 'pending', interval: session.interval };
    } catch (err) {
      return { status: 'error', error: (err as Error).message };
    } finally {
      session.in_flight = false;
    }
  }

  async saveGithubToken(token: string): Promise<{
    success: boolean;
    username: string;
    name?: string;
    email?: string;
  }> {
    const cleanToken = token.trim();
    if (!cleanToken) throw new Error('Token do GitHub Backup não informado.');

    const userRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${cleanToken}`,
        'User-Agent': 'KrakenBridge-Web'
      }
    });

    if (!userRes.ok) {
      throw new Error('Token do GitHub Backup inválido ou não autorizado.');
    }

    const userData = (await userRes.json()) as {
      login?: string;
      name?: string;
      email?: string;
    };
    const username = userData.login || 'backup-user';

    const stored = await this.readStorage();
    stored.github = {
      token: cleanToken,
      username,
      name: userData.name || username,
      email: userData.email || `${username}@users.noreply.github.com`,
      updatedAt: new Date().toISOString()
    };
    await this.writeStorage(stored);

    return {
      success: true,
      username,
      name: stored.github.name,
      email: stored.github.email
    };
  }

  async logoutGithub(): Promise<{ success: boolean }> {
    const stored = await this.readStorage();
    delete stored.github;
    await this.writeStorage(stored);
    return { success: true };
  }

  // ============================================================
  // VERCEL BACKUP AUTH (Device Flow & Token) — Isolado da CLI
  // ============================================================

  async startVercelDeviceFlow(): Promise<{
    userCode: string;
    verificationUri: string;
    verificationUriComplete: string;
    interval: number;
  }> {
    const response = await fetch('https://api.vercel.com/login/oauth/device-authorization', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'KrakenBridge-Web'
      },
      body: new URLSearchParams({
        client_id: VERCEL_CLIENT_ID,
        scope: 'openid offline_access'
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Falha ao solicitar código da Vercel Backup: ${errText}`);
    }

    const data = (await response.json()) as {
      device_code: string;
      user_code: string;
      verification_uri?: string;
      verification_uri_complete?: string;
      expires_in?: number;
      interval?: number;
    };

    this.vcPendingSession = {
      device_code: data.device_code,
      user_code: data.user_code,
      verification_uri: data.verification_uri || 'https://vercel.com/device',
      verification_uri_complete:
        data.verification_uri_complete ||
        `https://vercel.com/oauth/device?user_code=${encodeURIComponent(data.user_code)}`,
      interval: data.interval || 5,
      expires_at: Date.now() + (data.expires_in || 600) * 1000,
      next_poll_at: 0,
      in_flight: false
    };

    return {
      userCode: this.vcPendingSession.user_code,
      verificationUri: this.vcPendingSession.verification_uri,
      verificationUriComplete: this.vcPendingSession.verification_uri_complete,
      interval: this.vcPendingSession.interval
    };
  }

  async pollVercelToken(): Promise<{
    status: 'pending' | 'slow_down' | 'expired' | 'denied' | 'error' | 'success' | 'no_session';
    username?: string;
    email?: string;
    interval?: number;
    error?: string;
  }> {
    if (!this.vcPendingSession) {
      return { status: 'no_session', error: 'Nenhuma sessão de autenticação da Vercel Backup ativa.' };
    }

    if (Date.now() > this.vcPendingSession.expires_at) {
      this.vcPendingSession = null;
      return { status: 'expired', error: 'Código expirado. Inicie novamente.' };
    }

    if (
      this.vcPendingSession.in_flight ||
      (this.vcPendingSession.next_poll_at && Date.now() < this.vcPendingSession.next_poll_at)
    ) {
      return { status: 'pending', interval: this.vcPendingSession.interval };
    }

    const session = this.vcPendingSession;
    session.in_flight = true;

    try {
      const response = await fetch('https://api.vercel.com/login/oauth/token', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'KrakenBridge-Web'
        },
        body: new URLSearchParams({
          client_id: VERCEL_CLIENT_ID,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
          device_code: session.device_code
        })
      });

      const data = (await response.json()) as {
        error?: string;
        error_description?: string;
        access_token?: string;
        interval?: number;
      };

      if (data.error) {
        if (data.error === 'authorization_pending') {
          if (typeof data.interval === 'number' && data.interval > 0) {
            session.interval = data.interval;
          }
          session.next_poll_at = Date.now() + session.interval * 1000 + 300;
          return { status: 'pending', interval: session.interval };
        }
        if (data.error === 'slow_down') {
          const nextInterval =
            typeof data.interval === 'number' && data.interval > session.interval
              ? data.interval
              : session.interval + 5;
          session.interval = nextInterval;
          session.next_poll_at = Date.now() + nextInterval * 1000 + 500;
          return { status: 'slow_down', interval: nextInterval };
        }
        if (data.error === 'expired_token') {
          this.vcPendingSession = null;
          return { status: 'expired', error: 'Código expirado na Vercel.' };
        }
        if (data.error === 'access_denied') {
          this.vcPendingSession = null;
          return { status: 'denied', error: 'Autorização recusada na Vercel.' };
        }
        return { status: 'error', error: data.error_description || data.error };
      }

      if (data.access_token) {
        this.vcPendingSession = null;
        const saved = await this.saveVercelToken(data.access_token);
        return { status: 'success', username: saved.username, email: saved.email };
      }

      session.next_poll_at = Date.now() + session.interval * 1000 + 300;
      return { status: 'pending', interval: session.interval };
    } catch (err) {
      return { status: 'error', error: (err as Error).message };
    } finally {
      session.in_flight = false;
    }
  }

  async saveVercelToken(
    token: string,
    explicitTeamId?: string
  ): Promise<{
    success: boolean;
    username: string;
    email?: string;
    name?: string;
    userId?: string;
    teamId?: string;
  }> {
    const cleanToken = token.trim();
    if (!cleanToken) throw new Error('Token da Vercel Backup não informado.');

    const userRes = await fetch('https://api.vercel.com/v2/user', {
      headers: {
        Authorization: `Bearer ${cleanToken}`,
        'User-Agent': 'KrakenBridge-Web'
      }
    });

    if (!userRes.ok) {
      throw new Error('Token da Vercel Backup inválido ou não autorizado.');
    }

    const userData = (await userRes.json()) as {
      user?: {
        id: string;
        username: string;
        email: string;
        name?: string;
        defaultTeamId?: string;
      };
    };

    if (!userData.user) {
      throw new Error('Resposta inválida ao consultar usuário da Vercel Backup.');
    }

    let teamId = explicitTeamId?.trim() || userData.user.defaultTeamId || undefined;
    if (!teamId) {
      try {
        const teamsRes = await fetch('https://api.vercel.com/v2/teams?limit=10', {
          headers: {
            Authorization: `Bearer ${cleanToken}`,
            'User-Agent': 'KrakenBridge-Web'
          }
        });
        if (teamsRes.ok) {
          const teamsData = (await teamsRes.json()) as { teams?: Array<{ id: string }> };
          if (teamsData.teams && teamsData.teams.length > 0) {
            teamId = teamsData.teams[0].id;
          }
        }
      } catch {
        // Ignora falha opcional de listagem de teams
      }
    }

    const stored = await this.readStorage();
    stored.vercel = {
      token: cleanToken,
      username: userData.user.username || userData.user.email,
      email: userData.user.email,
      name: userData.user.name,
      userId: userData.user.id,
      teamId,
      updatedAt: new Date().toISOString()
    };
    await this.writeStorage(stored);

    return {
      success: true,
      username: stored.vercel.username,
      email: stored.vercel.email,
      name: stored.vercel.name,
      userId: stored.vercel.userId,
      teamId: stored.vercel.teamId
    };
  }

  async logoutVercel(): Promise<{ success: boolean }> {
    const stored = await this.readStorage();
    delete stored.vercel;
    await this.writeStorage(stored);
    return { success: true };
  }

  // =========================================================================
  // HELPERS DE LEITURA DAS CREDENCIAIS PRINCIPAIS (PARA WORKFLOW / MIGRAÇÃO)
  // =========================================================================

  private async getPrimaryGithubCredentials(): Promise<{ username?: string; token?: string }> {
    try {
      const content = await fs.readFile(PRIMARY_GH_HOSTS_FILE, 'utf8');
      const userMatch = content.match(/user:\s*([^\r\n]+)/);
      const tokenMatch = content.match(/oauth_token:\s*([^\r\n]+)/);
      return {
        username: userMatch ? userMatch[1].trim() : undefined,
        token: tokenMatch ? tokenMatch[1].trim() : process.env.GITHUB_TOKEN
      };
    } catch {
      return { token: process.env.GITHUB_TOKEN };
    }
  }

  private async getPrimaryVercelCredentials(): Promise<{ token?: string; teamId?: string }> {
    try {
      const authRaw = await fs.readFile(PRIMARY_VERCEL_AUTH_FILE, 'utf8');
      const auth = JSON.parse(authRaw) as { token?: string };
      let teamId: string | undefined;
      try {
        const cfgRaw = await fs.readFile(PRIMARY_VERCEL_CONFIG_FILE, 'utf8');
        const cfg = JSON.parse(cfgRaw) as { currentTeam?: string };
        teamId = cfg.currentTeam;
      } catch {
        // Sem teamId na config
      }
      return { token: auth.token, teamId };
    } catch {
      return { token: process.env.VERCEL_TOKEN };
    }
  }

  private async setGithubRepoSecretViaCli(
    repoFullName: string,
    secretName: string,
    secretValue: string,
    primaryGhToken?: string
  ): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const env = { ...process.env };
      if (primaryGhToken) {
        env.GH_TOKEN = primaryGhToken;
      }
      const child = spawn('gh', ['secret', 'set', secretName, '--repo', repoFullName], {
        env,
        stdio: ['pipe', 'pipe', 'pipe']
      });
      let stderr = '';
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
      });
      child.on('error', (err) => reject(err));
      child.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(stderr.trim() || `gh secret set ${secretName} falhou com código ${code}`));
      });
      child.stdin.write(secretValue);
      child.stdin.end();
    });
  }

  // =========================================================================
  // ORQUESTRADOR: FORK + SYNC + PROVISIONAMENTO VERCEL BACKUP + WORKFLOW CI
  // =========================================================================

  async provisionProject(input: ProvisionBackupDeployInput): Promise<ProvisionBackupDeployResult> {
    const stored = await this.readStorage();
    if (!stored.github?.token || !stored.github?.username) {
      throw new Error('A conta GitHub Backup não está conectada. Conecte-a primeiro.');
    }
    if (!stored.vercel?.token) {
      throw new Error('A conta Vercel Backup não está conectada. Conecte-a primeiro.');
    }

    const backupGhToken = stored.github.token;
    const backupGhUser = stored.github.username;
    const backupVcToken = stored.vercel.token;
    const backupVcTeamId = stored.vercel.teamId;
    const backupVcUserId = stored.vercel.userId;

    const primaryGh = await this.getPrimaryGithubCredentials();
    const rawRepo = (input.sourceRepo || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '');
    if (!rawRepo) {
      throw new Error('Informe o repositório de origem (ex: ApenasGabs/nome-do-repo).');
    }

    const [sourceOwner, sourceRepoName] = rawRepo.includes('/')
      ? rawRepo.split('/')
      : [primaryGh.username || 'ApenasGabs', rawRepo];

    const sourceRepoFull = `${sourceOwner}/${sourceRepoName}`;
    const forkRepoFull = `${backupGhUser}/${sourceRepoName}`;
    const vercelProjectName = (input.projectName?.trim() || sourceRepoName)
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-');

    const steps: ProvisionBackupDeployStep[] = [];

    // 1. Inspecionar repositório de origem
    const sourceRepoRes = await fetch(`https://api.github.com/repos/${sourceRepoFull}`, {
      headers: {
        Authorization: `Bearer ${primaryGh.token || backupGhToken}`,
        'User-Agent': 'KrakenBridge-Web'
      }
    });

    if (!sourceRepoRes.ok) {
      throw new Error(`Repositório de origem '${sourceRepoFull}' não encontrado ou sem permissão de leitura.`);
    }

    const sourceRepoData = (await sourceRepoRes.json()) as {
      default_branch?: string;
      private?: boolean;
    };
    const defaultBranch = input.branch?.trim() || sourceRepoData.default_branch || 'main';
    steps.push({
      step: 'source_repo_checked',
      status: 'success',
      detail: `Repositório origem ${sourceRepoFull} validado (branch padrão: ${defaultBranch}).`
    });

    // 2. Criar ou validar o Fork na conta GitHub Backup
    let forkExists = false;
    let forkRepoId: number | undefined;
    const checkForkRes = await fetch(`https://api.github.com/repos/${forkRepoFull}`, {
      headers: {
        Authorization: `Bearer ${backupGhToken}`,
        'User-Agent': 'KrakenBridge-Web'
      }
    });

    if (checkForkRes.ok) {
      forkExists = true;
      const forkData = (await checkForkRes.json()) as { id?: number };
      forkRepoId = forkData.id;
      steps.push({
        step: 'fork_ensured',
        status: 'success',
        detail: `Fork já existente em ${forkRepoFull}.`
      });
    } else {
      const createForkRes = await fetch(`https://api.github.com/repos/${sourceRepoFull}/forks`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${backupGhToken}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'KrakenBridge-Web'
        },
        body: JSON.stringify({ default_branch_only: false })
      });

      if (!createForkRes.ok) {
        const errBody = await createForkRes.text();
        throw new Error(`Falha ao criar fork de ${sourceRepoFull} para @${backupGhUser}: ${errBody}`);
      }

      const createdForkData = (await createForkRes.json()) as { id?: number };
      forkRepoId = createdForkData.id;

      // Aguarda o GitHub finalizar o provisionamento assíncrono do fork (até ~10s)
      for (let attempt = 0; attempt < 5; attempt++) {
        await new Promise((r) => setTimeout(r, 2000));
        const pollFork = await fetch(`https://api.github.com/repos/${forkRepoFull}`, {
          headers: {
            Authorization: `Bearer ${backupGhToken}`,
            'User-Agent': 'KrakenBridge-Web'
          }
        });
        if (pollFork.ok) {
          forkExists = true;
          break;
        }
      }

      steps.push({
        step: 'fork_ensured',
        status: 'success',
        detail: `Fork criado com sucesso em https://github.com/${forkRepoFull}.`
      });
    }

    // 3. Sincronizar o Fork com o Upstream (merge-upstream)
    if (forkExists) {
      const syncRes = await fetch(`https://api.github.com/repos/${forkRepoFull}/merge-upstream`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${backupGhToken}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'KrakenBridge-Web'
        },
        body: JSON.stringify({ branch: defaultBranch })
      });

      if (syncRes.ok) {
        steps.push({
          step: 'fork_synced',
          status: 'success',
          detail: `Fork ${forkRepoFull} sincronizado com ${sourceRepoFull}@${defaultBranch}.`
        });
      } else {
        steps.push({
          step: 'fork_synced',
          status: 'warning',
          detail: `Merge-upstream retornou status ${syncRes.status} (o fork já pode estar atualizado).`
        });
      }
    }

    // 4. Criar ou localizar o Projeto na Vercel Backup
    const vcTeamQuery = backupVcTeamId ? `?teamId=${encodeURIComponent(backupVcTeamId)}` : '';
    let vercelProjectId = '';
    let linkedToGit = false;

    const existingProjRes = await fetch(
      `https://api.vercel.com/v9/projects/${encodeURIComponent(vercelProjectName)}${vcTeamQuery}`,
      {
        headers: {
          Authorization: `Bearer ${backupVcToken}`,
          'User-Agent': 'KrakenBridge-Web'
        }
      }
    );

    if (existingProjRes.ok) {
      const existingProj = (await existingProjRes.json()) as {
        id: string;
        link?: { repo?: string };
      };
      vercelProjectId = existingProj.id;
      linkedToGit = !!existingProj.link?.repo;
      steps.push({
        step: 'vercel_project_ensured',
        status: 'success',
        detail: `Projeto '${vercelProjectName}' já existe na Vercel Backup (ID: ${vercelProjectId}).`
      });
    } else {
      // Tenta primeiro criar vinculado ao repositório GitHub do fork
      const createLinkedRes = await fetch(`https://api.vercel.com/v10/projects${vcTeamQuery}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${backupVcToken}`,
          'Content-Type': 'application/json',
          'User-Agent': 'KrakenBridge-Web'
        },
        body: JSON.stringify({
          name: vercelProjectName,
          gitRepository: {
            type: 'github',
            repo: forkRepoFull
          }
        })
      });

      if (createLinkedRes.ok) {
        const createdProj = (await createLinkedRes.json()) as { id: string };
        vercelProjectId = createdProj.id;
        linkedToGit = true;
        steps.push({
          step: 'vercel_project_ensured',
          status: 'success',
          detail: `Projeto '${vercelProjectName}' criado na Vercel Backup e vinculado ao fork ${forkRepoFull}.`
        });
      } else {
        // Fallback: cria o projeto sem vínculo Git direto (será publicado via GitHub Actions + Vercel CLI)
        const createUnlinkedRes = await fetch(`https://api.vercel.com/v10/projects${vcTeamQuery}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${backupVcToken}`,
            'Content-Type': 'application/json',
            'User-Agent': 'KrakenBridge-Web'
          },
          body: JSON.stringify({ name: vercelProjectName })
        });

        if (!createUnlinkedRes.ok) {
          const errText = await createUnlinkedRes.text();
          throw new Error(`Falha ao criar projeto '${vercelProjectName}' na Vercel Backup: ${errText}`);
        }

        const createdProj = (await createUnlinkedRes.json()) as { id: string };
        vercelProjectId = createdProj.id;
        steps.push({
          step: 'vercel_project_ensured',
          status: 'warning',
          detail: `Projeto '${vercelProjectName}' criado na Vercel Backup (ID: ${vercelProjectId}). Como a integração GitHub App da Vercel Backup não estava pré-instalada no fork, o deploy será feito automaticamente pelo workflow GitHub Actions.`
        });
      }
    }

    // 5. Copiar variáveis de ambiente da Vercel Principal (opcional) + variáveis informadas
    const mergedEnvs: Record<string, string> = { ...(input.envVars || {}) };
    if (input.copyEnvFromPrimaryVercel !== false) {
      const primaryVc = await this.getPrimaryVercelCredentials();
      const primaryProjName = input.primaryVercelProjectName?.trim() || vercelProjectName;
      if (primaryVc.token) {
        try {
          const pTeamQuery = primaryVc.teamId
            ? `?teamId=${encodeURIComponent(primaryVc.teamId)}&decrypt=true`
            : '?decrypt=true';
          const envRes = await fetch(
            `https://api.vercel.com/v9/projects/${encodeURIComponent(primaryProjName)}/env${pTeamQuery}`,
            {
              headers: {
                Authorization: `Bearer ${primaryVc.token}`,
                'User-Agent': 'KrakenBridge-Web'
              }
            }
          );
          if (envRes.ok) {
            const envData = (await envRes.json()) as {
              envs?: Array<{ key: string; value?: string; type?: string }>;
            };
            for (const item of envData.envs || []) {
              if (item.key && item.value && item.type !== 'system' && !(item.key in mergedEnvs)) {
                mergedEnvs[item.key] = item.value;
              }
            }
          }
        } catch {
          // Ignora caso o projeto não exista na Vercel principal
        }
      }
    }

    let envVarsCopied = 0;
    const envEntries = Object.entries(mergedEnvs);
    if (envEntries.length > 0) {
      const upsertQuery = backupVcTeamId
        ? `?teamId=${encodeURIComponent(backupVcTeamId)}&upsert=true`
        : '?upsert=true';
      const upsertRes = await fetch(
        `https://api.vercel.com/v10/projects/${encodeURIComponent(vercelProjectId)}/env${upsertQuery}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${backupVcToken}`,
            'Content-Type': 'application/json',
            'User-Agent': 'KrakenBridge-Web'
          },
          body: JSON.stringify(
            envEntries.map(([key, value]) => ({
              key,
              value: String(value),
              type: 'encrypted',
              target: ['production', 'preview', 'development']
            }))
          )
        }
      );

      if (upsertRes.ok) {
        envVarsCopied = envEntries.length;
        steps.push({
          step: 'env_vars_synced',
          status: 'success',
          detail: `${envVarsCopied} variável(is) de ambiente sincronizada(s) para a Vercel Backup.`
        });
      } else {
        steps.push({
          step: 'env_vars_synced',
          status: 'warning',
          detail: `Não foi possível sincronizar todas as variáveis de ambiente (HTTP ${upsertRes.status}).`
        });
      }
    }

    // 6. Disparar deploy imediato via Git na Vercel Backup (se o GitHub App estiver conectado)
    let productionUrl = `https://${vercelProjectName}.vercel.app`;
    if (linkedToGit && forkRepoId) {
      try {
        const deployRes = await fetch(`https://api.vercel.com/v13/deployments${vcTeamQuery}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${backupVcToken}`,
            'Content-Type': 'application/json',
            'User-Agent': 'KrakenBridge-Web'
          },
          body: JSON.stringify({
            name: vercelProjectName,
            project: vercelProjectId,
            target: 'production',
            gitSource: {
              type: 'github',
              repoId: forkRepoId,
              ref: defaultBranch
            }
          })
        });
        if (deployRes.ok) {
          const deployData = (await deployRes.json()) as { url?: string; alias?: string[] };
          if (deployData.alias && deployData.alias.length > 0) {
            productionUrl = `https://${deployData.alias[0]}`;
          } else if (deployData.url) {
            productionUrl = `https://${deployData.url}`;
          }
          steps.push({
            step: 'initial_vercel_deploy',
            status: 'success',
            detail: `Deploy de produção disparado na Vercel Backup (${productionUrl}).`
          });
        }
      } catch {
        // Caso o webhook ou GitHub Actions assuma o deploy
      }
    }

    // 7. Configurar Secrets e Workflow de Sync + Deploy no repositório principal
    const vercelOrgId = backupVcTeamId || backupVcUserId || '';
    let workflowInstalled = false;

    if (input.installSyncWorkflow !== false && primaryGh.token) {
      try {
        await this.setGithubRepoSecretViaCli(sourceRepoFull, 'BACKUP_GH_TOKEN', backupGhToken, primaryGh.token);
        await this.setGithubRepoSecretViaCli(sourceRepoFull, 'BACKUP_VERCEL_TOKEN', backupVcToken, primaryGh.token);
        if (vercelOrgId) {
          await this.setGithubRepoSecretViaCli(sourceRepoFull, 'BACKUP_VERCEL_ORG_ID', vercelOrgId, primaryGh.token);
        }
        await this.setGithubRepoSecretViaCli(
          sourceRepoFull,
          'BACKUP_VERCEL_PROJECT_ID',
          vercelProjectId,
          primaryGh.token
        );

        const workflowPath = '.github/workflows/sync-backup-deploy.yml';
        const workflowYaml = buildBackupSyncWorkflowYaml(sourceRepoFull, forkRepoFull, defaultBranch);
        const encodedContent = Buffer.from(workflowYaml, 'utf8').toString('base64');

        // Verifica se o arquivo já existe para pegar o sha
        let existingSha: string | undefined;
        const getFileRes = await fetch(
          `https://api.github.com/repos/${sourceRepoFull}/contents/${workflowPath}?ref=${encodeURIComponent(defaultBranch)}`,
          {
            headers: {
              Authorization: `Bearer ${primaryGh.token}`,
              'User-Agent': 'KrakenBridge-Web'
            }
          }
        );
        if (getFileRes.ok) {
          const fileData = (await getFileRes.json()) as { sha?: string };
          existingSha = fileData.sha;
        }

        const putFileRes = await fetch(
          `https://api.github.com/repos/${sourceRepoFull}/contents/${workflowPath}`,
          {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${primaryGh.token}`,
              Accept: 'application/vnd.github+json',
              'Content-Type': 'application/json',
              'User-Agent': 'KrakenBridge-Web'
            },
            body: JSON.stringify({
              message: 'ci(deploy): configure automated fork sync and backup Vercel deploy',
              content: encodedContent,
              branch: defaultBranch,
              ...(existingSha ? { sha: existingSha } : {})
            })
          }
        );

        if (putFileRes.ok) {
          workflowInstalled = true;
          steps.push({
            step: 'workflow_installed',
            status: 'success',
            detail: `Secrets e workflow '${workflowPath}' instalados em ${sourceRepoFull}@${defaultBranch} (todo push na ${defaultBranch} atualizará o fork e a Vercel Backup automaticamente).`
          });
        } else {
          const errTxt = await putFileRes.text();
          steps.push({
            step: 'workflow_installed',
            status: 'warning',
            detail: `Secrets configurados, mas não foi possível commitar o workflow automaticamente (${putFileRes.status}: ${errTxt.slice(0, 120)}).`
          });
        }
      } catch (err) {
        steps.push({
          step: 'workflow_installed',
          status: 'warning',
          detail: `Aviso ao instalar workflow automático: ${(err as Error).message}`
        });
      }
    } else if (input.installSyncWorkflow === false) {
      steps.push({
        step: 'workflow_installed',
        status: 'skipped',
        detail: 'Instalação do workflow GitHub Actions desativada pelo usuário.'
      });
    }

    // 8. Opcional: Remover o projeto da Vercel Principal para não gastar cota
    let primaryVercelRemoved = false;
    if (input.removePrimaryVercelProject) {
      const primaryVc = await this.getPrimaryVercelCredentials();
      const targetPrimaryName = input.primaryVercelProjectName?.trim() || vercelProjectName;
      if (primaryVc.token) {
        const pTeamQuery = primaryVc.teamId ? `?teamId=${encodeURIComponent(primaryVc.teamId)}` : '';
        const delRes = await fetch(
          `https://api.vercel.com/v9/projects/${encodeURIComponent(targetPrimaryName)}${pTeamQuery}`,
          {
            method: 'DELETE',
            headers: {
              Authorization: `Bearer ${primaryVc.token}`,
              'User-Agent': 'KrakenBridge-Web'
            }
          }
        );
        if (delRes.ok || delRes.status === 204) {
          primaryVercelRemoved = true;
          steps.push({
            step: 'primary_vercel_removed',
            status: 'success',
            detail: `Projeto '${targetPrimaryName}' removido da sua Vercel Principal para zerar consumo de cota.`
          });
        } else {
          steps.push({
            step: 'primary_vercel_removed',
            status: 'warning',
            detail: `Não foi possível remover '${targetPrimaryName}' da Vercel Principal (HTTP ${delRes.status}).`
          });
        }
      }
    }

    // 9. Salvar registro do projeto provisionado
    const record: BackupDeployedProjectRecord = {
      sourceRepo: sourceRepoFull,
      forkRepo: forkRepoFull,
      forkUrl: `https://github.com/${forkRepoFull}`,
      branch: defaultBranch,
      vercelProjectId,
      vercelProjectName,
      vercelOrgId,
      productionUrl,
      workflowInstalled,
      primaryVercelRemoved,
      envVarsCopied,
      lastSyncedAt: new Date().toISOString()
    };

    const currentList = stored.deployedProjects || [];
    const existingIdx = currentList.findIndex(
      (item) => item.sourceRepo.toLowerCase() === sourceRepoFull.toLowerCase()
    );
    if (existingIdx >= 0) {
      currentList[existingIdx] = record;
    } else {
      currentList.unshift(record);
    }
    stored.deployedProjects = currentList;
    await this.writeStorage(stored);

    return {
      success: true,
      sourceRepo: sourceRepoFull,
      forkRepo: forkRepoFull,
      forkUrl: record.forkUrl,
      branch: defaultBranch,
      vercelProjectId,
      vercelProjectName,
      vercelOrgId,
      productionUrl,
      workflowInstalled,
      primaryVercelRemoved,
      envVarsCopied,
      steps
    };
  }
}

export const backupDeployService = new BackupDeployService();
