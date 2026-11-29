import React, { useState, useEffect, useRef } from 'react';
import type { BackupDeployStatus, ProvisionBackupDeployResult } from '../../types';
import { api } from '../../services/api';
import {
  GitPullRequest,
  ExternalLink,
  Copy,
  Check,
  Rocket,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';

interface BackupDeployTabProps {
  backupStatus?: BackupDeployStatus;
  onRefreshStatus: () => void;
  onMessage: (msg: { text: string; type: 'success' | 'error' | 'info' } | null) => void;
}

const fallbackCopy = (text: string): boolean => {
  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-999999px';
    textArea.style.top = '-999999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    document.execCommand('copy');
    document.body.removeChild(textArea);
    return true;
  } catch {
    return false;
  }
};

export const BackupDeployTab: React.FC<BackupDeployTabProps> = ({
  backupStatus,
  onRefreshStatus,
  onMessage
}) => {
  const [loading, setLoading] = useState(false);

  // GitHub Backup Device Flow & Token
  const [ghUserCode, setGhUserCode] = useState('');
  const [ghVerifyUri, setGhVerifyUri] = useState('https://github.com/login/device');
  const [ghPolling, setGhPolling] = useState(false);
  const [ghPollIntervalSec, setGhPollIntervalSec] = useState(5);
  const [ghPatInput, setGhPatInput] = useState('');
  const [ghCopied, setGhCopied] = useState(false);

  // Vercel Backup Device Flow & Token
  const [vcUserCode, setVcUserCode] = useState('');
  const [vcVerifyUri, setVcVerifyUri] = useState('https://vercel.com/device');
  const [vcVerifyUriComplete, setVcVerifyUriComplete] = useState('');
  const [vcPolling, setVcPolling] = useState(false);
  const [vcPollIntervalSec, setVcPollIntervalSec] = useState(5);
  const [vcPatInput, setVcPatInput] = useState('');
  const [vcCopied, setVcCopied] = useState(false);

  // Provisionamento de Projeto
  const [sourceRepo, setSourceRepo] = useState('');
  const [projectName, setProjectName] = useState('');
  const [branch, setBranch] = useState('');
  const [installSyncWorkflow, setInstallSyncWorkflow] = useState(true);
  const [copyEnvFromPrimary, setCopyEnvFromPrimary] = useState(true);
  const [removePrimaryProject, setRemovePrimaryProject] = useState(false);
  const [provisioning, setProvisioning] = useState(false);
  const [provisionResult, setProvisionResult] = useState<ProvisionBackupDeployResult | null>(null);

  const onRefreshStatusRef = useRef(onRefreshStatus);
  const onMessageRef = useRef(onMessage);
  useEffect(() => {
    onRefreshStatusRef.current = onRefreshStatus;
    onMessageRef.current = onMessage;
  }, [onRefreshStatus, onMessage]);

  // Polling GitHub Backup (RFC 8628 adaptive backoff)
  useEffect(() => {
    if (!ghPolling) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let currentIntervalSec = Math.max(5, ghPollIntervalSec || 5);

    const scheduleNext = (sec: number) => {
      if (cancelled) return;
      timer = setTimeout(runPoll, sec * 1000 + 400);
    };

    const runPoll = async () => {
      if (cancelled) return;
      try {
        const poll = await api.pollBackupGithubDevice();
        if (cancelled) return;

        if (typeof poll.interval === 'number' && poll.interval > 0) {
          currentIntervalSec = Math.max(5, poll.interval);
        } else if (poll.status === 'slow_down') {
          currentIntervalSec += 5;
        }

        if (poll.status === 'success') {
          setGhPolling(false);
          setGhUserCode('');
          onMessageRef.current({
            text: `GitHub Backup conectado com sucesso como @${poll.username || 'backup'}!`,
            type: 'success'
          });
          onRefreshStatusRef.current();
          return;
        } else if (poll.status === 'expired' || poll.status === 'denied' || poll.status === 'error') {
          setGhPolling(false);
          onMessageRef.current({
            text: poll.error || 'Autenticação do GitHub Backup expirada ou recusada.',
            type: 'error'
          });
          return;
        }
      } catch {
        // Ignora falha transitória de rede
      }
      scheduleNext(currentIntervalSec);
    };

    scheduleNext(currentIntervalSec);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [ghPolling, ghPollIntervalSec]);

  // Polling Vercel Backup (RFC 8628 adaptive backoff)
  useEffect(() => {
    if (!vcPolling) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let currentIntervalSec = Math.max(5, vcPollIntervalSec || 5);

    const scheduleNext = (sec: number) => {
      if (cancelled) return;
      timer = setTimeout(runPoll, sec * 1000 + 400);
    };

    const runPoll = async () => {
      if (cancelled) return;
      try {
        const poll = await api.pollBackupVercelDevice();
        if (cancelled) return;

        if (typeof poll.interval === 'number' && poll.interval > 0) {
          currentIntervalSec = Math.max(5, poll.interval);
        } else if (poll.status === 'slow_down') {
          currentIntervalSec += 5;
        }

        if (poll.status === 'success') {
          setVcPolling(false);
          setVcUserCode('');
          onMessageRef.current({
            text: `Vercel Backup conectada com sucesso como @${poll.username || poll.email || 'backup'}!`,
            type: 'success'
          });
          onRefreshStatusRef.current();
          return;
        } else if (poll.status === 'expired' || poll.status === 'denied' || poll.status === 'error') {
          setVcPolling(false);
          onMessageRef.current({
            text: poll.error || 'Autenticação da Vercel Backup expirada ou recusada.',
            type: 'error'
          });
          return;
        }
      } catch {
        // Ignora falha transitória de rede
      }
      scheduleNext(currentIntervalSec);
    };

    scheduleNext(currentIntervalSec);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [vcPolling, vcPollIntervalSec]);

  const copyText = (text: string, setCopied: (v: boolean) => void) => {
    if (!text) return;
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleStartBackupGithubDevice = async () => {
    setLoading(true);
    onMessage(null);
    setGhUserCode('');
    try {
      const res = await api.startBackupGithubDeviceFlow();
      if (res.success && res.userCode) {
        setGhUserCode(res.userCode);
        setGhVerifyUri(res.verificationUri || 'https://github.com/login/device');
        setGhPollIntervalSec(Math.max(5, res.interval || 5));
        setGhPolling(true);
        onMessage({
          text: 'Código gerado para o GitHub Backup! Autorize no navegador com a conta secundária.',
          type: 'info'
        });
      } else {
        onMessage({ text: res.error || 'Falha ao iniciar Device Flow do GitHub Backup.', type: 'error' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao conectar GitHub Backup.';
      onMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveBackupGithubToken = async () => {
    if (!ghPatInput.trim()) return;
    setLoading(true);
    onMessage(null);
    try {
      const res = await api.saveBackupGithubToken(ghPatInput.trim());
      if (res.success) {
        onMessage({
          text: `GitHub Backup autenticado como @${res.username || 'backup'}!`,
          type: 'success'
        });
        setGhPatInput('');
        onRefreshStatus();
      } else {
        onMessage({ text: res.error || 'Token do GitHub Backup inválido.', type: 'error' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar token do GitHub Backup.';
      onMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleLogoutBackupGithub = async () => {
    if (!window.confirm('Deseja desconectar a conta GitHub Backup?')) return;
    setLoading(true);
    onMessage(null);
    try {
      await api.logoutBackupGithub();
      onMessage({ text: 'GitHub Backup desconectado.', type: 'info' });
      onRefreshStatus();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao desconectar GitHub Backup.';
      onMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleStartBackupVercelDevice = async () => {
    setLoading(true);
    onMessage(null);
    setVcUserCode('');
    try {
      const res = await api.startBackupVercelDeviceFlow();
      if (res.success && res.userCode) {
        setVcUserCode(res.userCode);
        setVcVerifyUri(res.verificationUri || 'https://vercel.com/device');
        setVcVerifyUriComplete(
          res.verificationUriComplete ||
            `https://vercel.com/oauth/device?user_code=${encodeURIComponent(res.userCode)}`
        );
        setVcPollIntervalSec(Math.max(5, res.interval || 5));
        setVcPolling(true);
        onMessage({
          text: 'Código gerado para a Vercel Backup! Autorize no navegador com a conta secundária.',
          type: 'info'
        });
      } else {
        onMessage({ text: res.error || 'Falha ao iniciar Device Flow da Vercel Backup.', type: 'error' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao conectar Vercel Backup.';
      onMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveBackupVercelToken = async () => {
    if (!vcPatInput.trim()) return;
    setLoading(true);
    onMessage(null);
    try {
      const res = await api.saveBackupVercelToken(vcPatInput.trim());
      if (res.success) {
        onMessage({
          text: `Vercel Backup autenticada como @${res.username || res.email || 'backup'}!`,
          type: 'success'
        });
        setVcPatInput('');
        onRefreshStatus();
      } else {
        onMessage({ text: res.error || 'Token da Vercel Backup inválido.', type: 'error' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar token da Vercel Backup.';
      onMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleLogoutBackupVercel = async () => {
    if (!window.confirm('Deseja desconectar a conta Vercel Backup?')) return;
    setLoading(true);
    onMessage(null);
    try {
      await api.logoutBackupVercel();
      onMessage({ text: 'Vercel Backup desconectada.', type: 'info' });
      onRefreshStatus();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao desconectar Vercel Backup.';
      onMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleProvisionProject = async (overrideRepo?: string) => {
    const targetRepo = (overrideRepo || sourceRepo).trim();
    if (!targetRepo) return;
    setProvisioning(true);
    setProvisionResult(null);
    onMessage(null);
    try {
      const res = await api.provisionBackupDeploy({
        sourceRepo: targetRepo,
        projectName: overrideRepo ? undefined : projectName.trim() || undefined,
        branch: overrideRepo ? undefined : branch.trim() || undefined,
        installSyncWorkflow,
        copyEnvFromPrimaryVercel: copyEnvFromPrimary,
        removePrimaryVercelProject: removePrimaryProject
      });
      if (res.success) {
        setProvisionResult(res);
        onMessage({
          text: `Projeto ${res.sourceRepo} configurado na Conta Backup (${res.forkRepo} -> ${res.productionUrl})!`,
          type: 'success'
        });
        onRefreshStatus();
      } else {
        onMessage({
          text: res.error || 'Falha ao provisionar projeto na Conta Backup.',
          type: 'error'
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro durante o provisionamento na Conta Backup.';
      onMessage({ text: msg, type: 'error' });
    } finally {
      setProvisioning(false);
    }
  };

  const ghConnected = !!backupStatus?.github?.authenticated;
  const vcConnected = !!backupStatus?.vercel?.authenticated;
  const isReady = ghConnected && vcConnected;

  return (
    <div className="space-y-4 text-xs" data-testid="backup-deploy-tab">
      {/* Banner Explicativo do Slot de Conta Backup */}
      <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/30 flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-base-content flex items-center gap-1.5 flex-wrap">
              <span>Conta Backup de Deploy (Fork + Vercel Mirror)</span>
              {isReady ? (
                <span className="badge badge-xs badge-success">Pronta para Deploy</span>
              ) : (
                <span className="badge badge-xs badge-warning">Configuração Pendente</span>
              )}
            </div>
            <p className="text-base-content/70 text-[11px] mt-1 leading-relaxed">
              Credenciais 100% isoladas da sua conta principal. Para serviços leves que não podem cair nem gastar a sua
              cota: a conta backup faz <strong>fork</strong> do seu repositório no GitHub, sincroniza a cada push via
              GitHub Actions e publica na <strong>Vercel Backup</strong> automaticamente.
            </p>
          </div>
        </div>
      </div>

      {/* GRID: 1. GitHub Backup + 2. Vercel Backup */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Card GitHub Backup */}
        <div className="p-3.5 rounded-xl bg-base-200/40 border border-base-300 space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GitPullRequest className="w-4 h-4 text-base-content" />
                <div>
                  <div className="font-semibold text-base-content flex items-center gap-1.5">
                    <span>GitHub Backup</span>
                    {ghConnected ? (
                      <span className="badge badge-xs badge-success">@{backupStatus?.github?.username}</span>
                    ) : (
                      <span className="badge badge-xs badge-ghost">Desconectado</span>
                    )}
                  </div>
                </div>
              </div>
              {ghConnected && (
                <button
                  data-testid="backup-gh-logout-btn"
                  onClick={handleLogoutBackupGithub}
                  disabled={loading}
                  className="btn btn-ghost btn-xs text-error hover:bg-error/10"
                >
                  Sair
                </button>
              )}
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-base-content/70">Conectar via Código (1 clique):</span>
              <button
                data-testid="backup-gh-device-btn"
                onClick={handleStartBackupGithubDevice}
                disabled={loading}
                className="btn btn-primary btn-xs gap-1"
              >
                <GitPullRequest className="w-3 h-3" />
                <span>Gerar Código</span>
              </button>
            </div>

            {ghUserCode && (
              <div className="p-2.5 bg-base-100 rounded-lg border border-primary/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-extrabold tracking-widest text-primary">
                    {ghUserCode}
                  </span>
                  <button
                    data-testid="backup-gh-copy-code-btn"
                    onClick={() => copyText(ghUserCode, setGhCopied)}
                    className="btn btn-ghost btn-xs gap-1"
                  >
                    {ghCopied ? <Check className="w-3 h-3 text-success" /> : <Copy className="w-3 h-3" />}
                    <span>{ghCopied ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>
                <a
                  href={ghVerifyUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary btn-xs w-full gap-1"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Abrir GitHub e Autorizar</span>
                </a>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-base-300/60 space-y-1.5">
            <span className="text-[10px] text-base-content/60 block">
              Ou cole um token PAT da conta GitHub Backup (<code className="font-mono">repo, workflow</code>):
            </span>
            <div className="flex items-center gap-1.5">
              <input
                data-testid="backup-gh-token-input"
                type="password"
                placeholder="ghp_..."
                value={ghPatInput}
                onChange={(e) => setGhPatInput(e.target.value)}
                className="input input-xs input-bordered flex-1 bg-base-100 font-mono text-xs"
              />
              <button
                data-testid="backup-gh-token-save-btn"
                onClick={handleSaveBackupGithubToken}
                disabled={loading || !ghPatInput.trim()}
                className="btn btn-secondary btn-xs"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>

        {/* Card Vercel Backup */}
        <div className="p-3.5 rounded-xl bg-base-200/40 border border-base-300 space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <svg className="w-4 h-4 fill-current text-base-content" viewBox="0 0 24 24">
                  <path d="M24 22.525H0l12-21.05 12 21.05z" />
                </svg>
                <div>
                  <div className="font-semibold text-base-content flex items-center gap-1.5">
                    <span>Vercel Backup</span>
                    {vcConnected ? (
                      <span className="badge badge-xs badge-success">
                        @{backupStatus?.vercel?.username || backupStatus?.vercel?.email}
                      </span>
                    ) : (
                      <span className="badge badge-xs badge-ghost">Desconectada</span>
                    )}
                  </div>
                </div>
              </div>
              {vcConnected && (
                <button
                  data-testid="backup-vc-logout-btn"
                  onClick={handleLogoutBackupVercel}
                  disabled={loading}
                  className="btn btn-ghost btn-xs text-error hover:bg-error/10"
                >
                  Sair
                </button>
              )}
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-base-content/70">Conectar via Código (1 clique):</span>
              <button
                data-testid="backup-vc-device-btn"
                onClick={handleStartBackupVercelDevice}
                disabled={loading}
                className="btn btn-primary btn-xs gap-1"
              >
                <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24">
                  <path d="M24 22.525H0l12-21.05 12 21.05z" />
                </svg>
                <span>Gerar Código</span>
              </button>
            </div>

            {vcUserCode && (
              <div className="p-2.5 bg-base-100 rounded-lg border border-primary/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-extrabold tracking-widest text-primary">
                    {vcUserCode}
                  </span>
                  <button
                    data-testid="backup-vc-copy-code-btn"
                    onClick={() => copyText(vcUserCode, setVcCopied)}
                    className="btn btn-ghost btn-xs gap-1"
                  >
                    {vcCopied ? <Check className="w-3 h-3 text-success" /> : <Copy className="w-3 h-3" />}
                    <span>{vcCopied ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>
                <a
                  href={vcVerifyUriComplete || vcVerifyUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary btn-xs w-full gap-1"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Abrir Vercel e Autorizar</span>
                </a>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-base-300/60 space-y-1.5">
            <span className="text-[10px] text-base-content/60 block">
              Ou cole um token de{' '}
              <a
                href="https://vercel.com/account/tokens"
                target="_blank"
                rel="noopener noreferrer"
                className="link link-primary"
              >
                vercel.com/account/tokens
              </a>{' '}
              da conta Backup:
            </span>
            <div className="flex items-center gap-1.5">
              <input
                data-testid="backup-vc-token-input"
                type="password"
                placeholder="Token Vercel Backup..."
                value={vcPatInput}
                onChange={(e) => setVcPatInput(e.target.value)}
                className="input input-xs input-bordered flex-1 bg-base-100 font-mono text-xs"
              />
              <button
                data-testid="backup-vc-token-save-btn"
                onClick={handleSaveBackupVercelToken}
                disabled={loading || !vcPatInput.trim()}
                className="btn btn-secondary btn-xs"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Painel de Provisionamento Automático: Fork + Sync + Deploy na Conta Backup */}
      <div className="p-4 rounded-xl bg-base-200/40 border border-base-300 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="font-bold text-base-content flex items-center gap-1.5">
              <Rocket className="w-4 h-4 text-primary" />
              <span>Provisionar Projeto na Conta Backup (Fork + Sync + Vercel)</span>
            </h4>
            <p className="text-base-content/60 text-[11px] mt-0.5">
              Cria o fork no GitHub Backup, configura o projeto na Vercel Backup e instala o workflow de sync contínuo.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="sm:col-span-2">
            <label className="label py-0.5">
              <span className="label-text text-[11px] font-medium">Repositório de Origem (GitHub Principal) *</span>
            </label>
            <input
              data-testid="backup-provision-repo-input"
              type="text"
              placeholder="Ex: ApenasGabs/compras-em-dois-estoque"
              value={sourceRepo}
              onChange={(e) => setSourceRepo(e.target.value)}
              className="input input-sm input-bordered w-full bg-base-100 font-mono text-xs"
            />
          </div>

          <div>
            <label className="label py-0.5">
              <span className="label-text text-[11px] font-medium">Nome na Vercel (Opcional)</span>
            </label>
            <input
              data-testid="backup-provision-project-input"
              type="text"
              placeholder="Auto (nome do repo)"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="input input-sm input-bordered w-full bg-base-100 font-mono text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
          <label className="cursor-pointer flex items-center gap-2 text-[11px]">
            <input
              data-testid="backup-provision-workflow-checkbox"
              type="checkbox"
              checked={installSyncWorkflow}
              onChange={(e) => setInstallSyncWorkflow(e.target.checked)}
              className="checkbox checkbox-xs checkbox-primary"
            />
            <span>Auto-Sync via GitHub Actions (a cada push)</span>
          </label>

          <label className="cursor-pointer flex items-center gap-2 text-[11px]">
            <input
              data-testid="backup-provision-copy-env-checkbox"
              type="checkbox"
              checked={copyEnvFromPrimary}
              onChange={(e) => setCopyEnvFromPrimary(e.target.checked)}
              className="checkbox checkbox-xs checkbox-primary"
            />
            <span>Copiar Envs da Vercel Principal</span>
          </label>

          <label className="cursor-pointer flex items-center gap-2 text-[11px] text-warning">
            <input
              data-testid="backup-provision-remove-primary-checkbox"
              type="checkbox"
              checked={removePrimaryProject}
              onChange={(e) => setRemovePrimaryProject(e.target.checked)}
              className="checkbox checkbox-xs checkbox-warning"
            />
            <span>Remover da Vercel Principal</span>
          </label>
        </div>

        <div className="flex items-center justify-between pt-1">
          <input
            data-testid="backup-provision-branch-input"
            type="text"
            placeholder="Branch padrão (opcional, ex: main)"
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
            className="input input-xs input-bordered w-44 bg-base-100 font-mono text-[11px]"
          />

          <button
            data-testid="backup-provision-submit-btn"
            onClick={() => handleProvisionProject()}
            disabled={provisioning || !isReady || !sourceRepo.trim()}
            className="btn btn-primary btn-sm gap-1.5"
          >
            {provisioning ? (
              <>
                <span className="loading loading-spinner loading-xs" />
                <span>Provisionando Fork & Vercel...</span>
              </>
            ) : (
              <>
                <Rocket className="w-3.5 h-3.5" />
                <span>Fazer Fork & Publicar na Conta Backup</span>
              </>
            )}
          </button>
        </div>

        {/* Relatório de etapas executadas */}
        {provisionResult && (
          <div className="mt-3 p-3 rounded-xl bg-base-100 border border-success/40 space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="font-semibold text-success flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>Provisionamento Concluído: {provisionResult.forkRepo}</span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={provisionResult.forkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-xs btn-outline gap-1"
                >
                  <span>Fork GitHub</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href={provisionResult.productionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-xs btn-primary gap-1"
                >
                  <span>Abrir na Vercel Backup</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            <div className="space-y-1 pt-1 border-t border-base-200 text-[11px]">
              {provisionResult.steps.map((st, idx) => (
                <div key={idx} className="flex items-start gap-1.5 text-base-content/80">
                  {st.status === 'success' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />
                  )}
                  <span>{st.detail}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Lista de Projetos Já Provisionados na Conta Backup */}
      {backupStatus?.deployedProjects && backupStatus.deployedProjects.length > 0 && (
        <div className="p-3.5 rounded-xl bg-base-200/30 border border-base-300 space-y-2">
          <div className="font-semibold text-base-content flex items-center justify-between">
            <span>Projetos Ativos na Conta Backup ({backupStatus.deployedProjects.length})</span>
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {backupStatus.deployedProjects.map((proj) => (
              <div
                key={proj.sourceRepo}
                className="p-2.5 rounded-lg bg-base-100 border border-base-300 flex items-center justify-between gap-2 flex-wrap"
              >
                <div>
                  <div className="font-mono font-semibold text-base-content flex items-center gap-1.5">
                    <span>{proj.sourceRepo}</span>
                    <span className="text-base-content/40">→</span>
                    <a
                      href={proj.forkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link link-primary"
                    >
                      {proj.forkRepo}
                    </a>
                  </div>
                  <div className="text-[10px] text-base-content/60 flex items-center gap-2 mt-0.5">
                    <span>Branch: {proj.branch}</span>
                    {proj.workflowInstalled && (
                      <span className="badge badge-xs badge-success">Auto-Sync CI Ativo</span>
                    )}
                    {proj.primaryVercelRemoved && (
                      <span className="badge badge-xs badge-info">Removido da Principal</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {proj.productionUrl && (
                    <a
                      href={proj.productionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-xs btn-ghost gap-1"
                    >
                      <span>Site</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    data-testid={`backup-resync-btn-${proj.vercelProjectName}`}
                    onClick={() => handleProvisionProject(proj.sourceRepo)}
                    disabled={provisioning || !isReady}
                    className="btn btn-xs btn-outline gap-1"
                    title="Re-sincronizar fork e deploy na Conta Backup"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Sincronizar</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
