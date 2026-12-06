import { useState, useEffect } from 'react';
import type { AccountInfo, AuthStatus } from '../../types';
import { api } from '../../services/api';
import { 
  KeyRound, 
  CheckCircle2, 
  AlertCircle, 
  ExternalLink, 
  Copy, 
  Check, 
  Terminal, 
  X, 
  Code,
  Users,
  UserCheck,
  PlusCircle,
  Trash2,
  RefreshCw,
  GitPullRequest,
  ShieldCheck
} from 'lucide-react';
import { BackupDeployTab } from './BackupDeployTab';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  status: AuthStatus | null;
  onRefreshStatus: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  status,
  onRefreshStatus
}) => {
  const [activeTab, setActiveTab] = useState<'accounts' | 'google' | 'claude' | 'github' | 'vercel' | 'backup' | 'cloudflare' | 'apikey' | 'ide'>('accounts');
  const [accounts, setAccounts] = useState<AccountInfo[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [switchingEmail, setSwitchingEmail] = useState<string | null>(null);
  const [deletingEmail, setDeletingEmail] = useState<string | null>(null);

  const [authUrl, setAuthUrl] = useState('');
  const [authCode, setAuthCode] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Estados do Claude Code
  const [claudeAuthUrl, setClaudeAuthUrl] = useState('');
  const [claudeAuthCode, setClaudeAuthCode] = useState('');
  const [claudeCopiedUrl, setClaudeCopiedUrl] = useState(false);
  const [claudeTokenInput, setClaudeTokenInput] = useState('');

  // Estados do GitHub
  const [ghUserCode, setGhUserCode] = useState('');
  const [ghVerifyUri, setGhVerifyUri] = useState('https://github.com/login/device');
  const [ghPolling, setGhPolling] = useState(false);
  const [ghPatInput, setGhPatInput] = useState('');
  const [ghCopiedCode, setGhCopiedCode] = useState(false);

  // Estados da Vercel
  const [vcUserCode, setVcUserCode] = useState('');
  const [vcVerifyUri, setVcVerifyUri] = useState('https://vercel.com/device');
  const [vcVerifyUriComplete, setVcVerifyUriComplete] = useState('');
  const [vcPolling, setVcPolling] = useState(false);
  const [vcPatInput, setVcPatInput] = useState('');
  const [vcCopiedCode, setVcCopiedCode] = useState(false);

  // Estados da Cloudflare / Wrangler
  const [cfUserCode, setCfUserCode] = useState('');
  const [cfVerifyUri, setCfVerifyUri] = useState('https://dash.cloudflare.com/oauth2/device');
  const [cfVerifyUriComplete, setCfVerifyUriComplete] = useState('');
  const [cfPolling, setCfPolling] = useState(false);
  const [cfUseKeyring, setCfUseKeyring] = useState(false);
  const [cfCopiedCode, setCfCopiedCode] = useState(false);
  const [cfTokenInput, setCfTokenInput] = useState('');
  const [cfAccountIdInput, setCfAccountIdInput] = useState('');
  const [cfShowTokenForm, setCfShowTokenForm] = useState(false);

  const loadAccountsList = async () => {
    setLoadingAccounts(true);
    try {
      const data = await api.getAccounts();
      setAccounts(data.accounts || []);
    } catch {
      // Ignora erro silencioso
    } finally {
      setLoadingAccounts(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadAccountsList();
    }
  }, [isOpen]);

  // Polling automático enquanto ghPolling estiver ativo (com backoff RFC 8628 para slow_down)
  useEffect(() => {
    if (!ghPolling) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let currentIntervalSec = 5;

    const scheduleNext = (sec: number) => {
      if (cancelled) return;
      timer = setTimeout(runPoll, sec * 1000 + 400);
    };

    const runPoll = async () => {
      if (cancelled) return;
      try {
        const poll = await api.pollGithubDevice();
        if (cancelled) return;

        if (typeof poll.interval === 'number' && poll.interval > 0) {
          currentIntervalSec = Math.max(5, poll.interval);
        } else if (poll.status === 'slow_down') {
          currentIntervalSec += 5;
        }

        if (poll.status === 'success') {
          setGhPolling(false);
          setMessage({
            text: `GitHub CLI conectado com sucesso para @${poll.username || 'seu usuário'}!`,
            type: 'success'
          });
          onRefreshStatus();
          return;
        } else if (poll.status === 'expired' || poll.status === 'denied' || poll.status === 'error') {
          setGhPolling(false);
          setMessage({ text: poll.error || 'Autenticação expirada ou recusada.', type: 'error' });
          return;
        }
      } catch {
        // Ignora erros temporários no polling
      }
      scheduleNext(currentIntervalSec);
    };

    scheduleNext(currentIntervalSec);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [ghPolling, onRefreshStatus]);

  // Polling automático enquanto vcPolling estiver ativo
  useEffect(() => {
    if (!vcPolling) return;
    const interval = setInterval(async () => {
      try {
        const poll = await api.pollVercelDevice();
        if (poll.status === 'success') {
          setVcPolling(false);
          setMessage({
            text: `Vercel CLI conectada com sucesso para @${poll.username || poll.email || 'sua conta'}!`,
            type: 'success'
          });
          onRefreshStatus();
        } else if (poll.status === 'expired' || poll.status === 'denied' || poll.status === 'error') {
          setVcPolling(false);
          setMessage({ text: poll.error || 'Autenticação expirada ou recusada na Vercel.', type: 'error' });
        }
      } catch {
        // Ignora erros temporários no polling
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [vcPolling, onRefreshStatus]);

  // Polling automático enquanto cfPolling estiver ativo
  useEffect(() => {
    if (!cfPolling) return;
    const interval = setInterval(async () => {
      try {
        const poll = await api.pollCloudflareDeviceFlow();
        if (poll.status === 'success') {
          setCfPolling(false);
          setMessage({
            text: `Cloudflare Wrangler CLI autenticado via OAuth com sucesso para ${poll.email || poll.accountName || 'sua conta'}!`,
            type: 'success'
          });
          onRefreshStatus();
        } else if (poll.status === 'expired' || poll.status === 'denied' || poll.status === 'error') {
          setCfPolling(false);
          setMessage({ text: poll.error || 'Autenticação OAuth expirada ou recusada na Cloudflare.', type: 'error' });
        }
      } catch {
        // Ignora erros temporários no polling
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [cfPolling, onRefreshStatus]);

  const handleSwitchAccount = async (email: string) => {
    setSwitchingEmail(email);
    setMessage(null);
    try {
      const res = await api.switchAccount(email);
      if (res.success) {
        setMessage({ text: `Conta alternada com sucesso para ${email}!`, type: 'success' });
        await loadAccountsList();
        onRefreshStatus();
      } else {
        setMessage({ text: res.message || 'Falha ao alternar conta.', type: 'error' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao alternar conta.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setSwitchingEmail(null);
    }
  };

  const handleRemoveAccount = async (email: string) => {
    if (!window.confirm(`Tem certeza que deseja desconectar e remover a conta ${email}?`)) return;
    setDeletingEmail(email);
    setMessage(null);
    try {
      const res = await api.removeAccount(email);
      if (res.success) {
        setMessage({ text: `Conta ${email} removida do dispositivo.`, type: 'info' });
        await loadAccountsList();
        onRefreshStatus();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao remover conta.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setDeletingEmail(null);
    }
  };

  const handleStartGoogleAuth = async (force = false) => {
    setLoading(true);
    setMessage(null);
    try {
      const res = await api.startAntigravityAuth(force);
      if (res.alreadyAuthenticated && !force) {
        setMessage({ 
          text: res.message || `Conta já conectada (${res.email || status?.email || 'Google Antigravity'})!`, 
          type: 'success' 
        });
        onRefreshStatus();
      } else if (res.authUrl) {
        setAuthUrl(res.authUrl);
        setActiveTab('google');
        setMessage({ text: 'Link de autenticação gerado! Abra o link abaixo, copie o código do Google e cole aqui.', type: 'info' });
      } else {
        setMessage({ text: res.message || 'Comando de autenticação iniciado.', type: 'info' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao iniciar autenticação Google.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const fallbackCopy = (text: string) => {
    try {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      textArea.style.position = "fixed";
      textArea.style.left = "-999999px";
      textArea.style.top = "-999999px";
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

  const copyUrl = () => {
    if (!authUrl) return;
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(authUrl).catch(() => {
        fallbackCopy(authUrl);
      });
    } else {
      fallbackCopy(authUrl);
    }
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handleSubmitGoogleCode = async () => {
    let cleanCode = authCode.trim();
    // Remove aspas acidentais no início ou final
    cleanCode = cleanCode.replace(/^['"]|['"]$/g, '').trim();

    // Se o usuário colou a URL inteira retornada pelo Google
    if (cleanCode.includes('code=')) {
      const match = cleanCode.match(/[?&]code=([^&]+)/);
      if (match) {
        cleanCode = decodeURIComponent(match[1]);
      }
    }

    if (!cleanCode) return;
    setLoading(true);
    setMessage(null);
    try {
      const res = await api.submitAntigravityCode(cleanCode);
      if (res.success) {
        setMessage({ text: res.message || 'Nova conta conectada e ativada com sucesso via Google OAuth!', type: 'success' });
        setAuthUrl('');
        setAuthCode('');
        await loadAccountsList();
        onRefreshStatus();
        setActiveTab('accounts');
      } else {
        const errorMsg = res.error || res.message || 'Código não aceito pelo Google OAuth.';
        setMessage({ text: errorMsg, type: 'error' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar código de autorização.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveApiKey = async () => {
    if (!apiKeyInput.trim()) return;
    setLoading(true);
    setMessage(null);
    try {
      const res = await api.saveApiKeys({ geminiApiKey: apiKeyInput.trim() });
      if (res.success) {
        setMessage({ text: 'API Key salva com sucesso!', type: 'success' });
        setApiKeyInput('');
        onRefreshStatus();
      } else {
        setMessage({ text: 'Erro ao salvar API Key.', type: 'error' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha na requisição.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  // Handlers do Claude Code
  const handleStartClaudeAuth = async (force = false) => {
    setLoading(true);
    setMessage(null);
    try {
      const res = await api.startClaudeAuth(force);
      if (res.alreadyAuthenticated && !force) {
        setMessage({
          text: res.message || `Claude Code já conectado (${res.email || status?.claude?.email || 'Autenticado'})!`,
          type: 'success'
        });
        onRefreshStatus();
      } else if (res.authUrl) {
        setClaudeAuthUrl(res.authUrl);
        setActiveTab('claude');
        setMessage({
          text: 'Link de autenticação gerado! Abra o link abaixo, copie o código do Claude e cole aqui.',
          type: 'info'
        });
      } else {
        setMessage({ text: res.message || 'Comando de autenticação iniciado.', type: 'info' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao iniciar autenticação Claude Code.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const copyClaudeUrl = () => {
    if (!claudeAuthUrl) return;
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(claudeAuthUrl).catch(() => {
        fallbackCopy(claudeAuthUrl);
      });
    } else {
      fallbackCopy(claudeAuthUrl);
    }
    setClaudeCopiedUrl(true);
    setTimeout(() => setClaudeCopiedUrl(false), 2000);
  };

  const handleSubmitClaudeCode = async () => {
    let cleanCode = claudeAuthCode.trim();
    cleanCode = cleanCode.replace(/^['"]|['"]$/g, '').trim();

    if (cleanCode.includes('code=')) {
      const match = cleanCode.match(/[?&]code=([^&]+)/);
      if (match) {
        cleanCode = decodeURIComponent(match[1]);
      }
    }

    if (!cleanCode) return;
    setLoading(true);
    setMessage(null);
    try {
      const res = await api.submitClaudeCode(cleanCode);
      if (res.success) {
        setMessage({
          text: res.message || 'Claude Code conectado e ativado com sucesso via OAuth!',
          type: 'success'
        });
        setClaudeAuthUrl('');
        setClaudeAuthCode('');
        onRefreshStatus();
      } else {
        const errorMsg = res.error || res.message || 'Código não aceito pelo Claude Code.';
        setMessage({ text: errorMsg, type: 'error' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar código de autorização.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleLogoutClaude = async () => {
    if (!window.confirm('Deseja realmente desconectar o Claude Code?')) return;
    setLoading(true);
    setMessage(null);
    try {
      await api.logoutClaude();
      setMessage({ text: 'Claude Code desconectado com sucesso.', type: 'info' });
      setClaudeAuthUrl('');
      setClaudeAuthCode('');
      onRefreshStatus();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao desconectar Claude Code.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveClaudeToken = async () => {
    if (!claudeTokenInput.trim()) return;
    setLoading(true);
    setMessage(null);
    try {
      const res = await api.submitClaudeCode(claudeTokenInput.trim());
      if (res.success) {
        setMessage({
          text: res.message || 'Credencial do Claude Code configurada com sucesso!',
          type: 'success'
        });
        setClaudeTokenInput('');
        onRefreshStatus();
      } else {
        setMessage({ text: res.error || 'Erro ao validar token/chave do Claude.', type: 'error' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar credencial do Claude.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  // Iniciar Device Code Flow do GitHub
  const handleStartGithubDevice = async () => {
    setLoading(true);
    setMessage(null);
    setGhUserCode('');
    try {
      const res = await api.startGithubDeviceFlow();
      if (res.success && res.userCode) {
        setGhUserCode(res.userCode);
        setGhVerifyUri(res.verificationUri || 'https://github.com/login/device');
        setGhPolling(true);
        setMessage({
          text: `Código gerado! Acesse ${res.verificationUri || 'github.com/login/device'} e digite o código abaixo.`,
          type: 'info'
        });
      } else {
        setMessage({ text: res.error || 'Falha ao iniciar login com GitHub.', type: 'error' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao conectar ao GitHub.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };


  // Salvar Token PAT do GitHub
  const handleSaveGithubToken = async () => {
    if (!ghPatInput.trim()) return;
    setLoading(true);
    setMessage(null);
    try {
      const res = await api.saveGithubToken(ghPatInput.trim());
      if (res.success) {
        setMessage({
          text: `GitHub autenticado como @${res.username || 'usuário'} com sucesso!`,
          type: 'success'
        });
        setGhPatInput('');
        onRefreshStatus();
      } else {
        setMessage({ text: res.error || 'Erro ao validar token do GitHub.', type: 'error' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar token do GitHub.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  // Desconectar GitHub
  const handleLogoutGithub = async () => {
    if (!window.confirm('Deseja realmente desconectar a conta do GitHub CLI?')) return;
    setLoading(true);
    setMessage(null);
    try {
      await api.logoutGithub();
      setMessage({ text: 'GitHub CLI desconectado.', type: 'info' });
      onRefreshStatus();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao desconectar GitHub.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const copyGithubCode = () => {
    if (!ghUserCode) return;
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(ghUserCode).catch(() => fallbackCopy(ghUserCode));
    } else {
      fallbackCopy(ghUserCode);
    }
    setGhCopiedCode(true);
    setTimeout(() => setGhCopiedCode(false), 2000);
  };

  // Iniciar Device Code Flow da Vercel
  const handleStartVercelDevice = async () => {
    setLoading(true);
    setMessage(null);
    setVcUserCode('');
    try {
      const res = await api.startVercelDeviceFlow();
      if (res.success && res.userCode) {
        setVcUserCode(res.userCode);
        setVcVerifyUri(res.verificationUri || 'https://vercel.com/device');
        setVcVerifyUriComplete(
          res.verificationUriComplete ||
            `https://vercel.com/oauth/device?user_code=${encodeURIComponent(res.userCode)}`
        );
        setVcPolling(true);
        setMessage({
          text: `Código gerado! Acesse a Vercel e autorize a conexão.`,
          type: 'info'
        });
      } else {
        setMessage({ text: res.error || 'Falha ao iniciar login com Vercel.', type: 'error' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao conectar à Vercel.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  // Salvar Token PAT da Vercel
  const handleSaveVercelToken = async () => {
    if (!vcPatInput.trim()) return;
    setLoading(true);
    setMessage(null);
    try {
      const res = await api.saveVercelToken(vcPatInput.trim());
      if (res.success) {
        setMessage({
          text: `Vercel autenticada como @${res.username || res.email || 'usuário'} com sucesso!`,
          type: 'success'
        });
        setVcPatInput('');
        onRefreshStatus();
      } else {
        setMessage({ text: res.error || 'Erro ao validar token da Vercel.', type: 'error' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar token da Vercel.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  // Desconectar Vercel
  const handleLogoutVercel = async () => {
    if (!window.confirm('Deseja realmente desconectar a conta da Vercel CLI?')) return;
    setLoading(true);
    setMessage(null);
    try {
      await api.logoutVercel();
      setMessage({ text: 'Vercel CLI desconectada.', type: 'info' });
      onRefreshStatus();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao desconectar Vercel.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  // Iniciar Device Code Flow da Cloudflare / Wrangler
  const cfKeyringSupported = status?.cloudflare?.keyringSupported !== false;
  const cfKeyringUnavailableReason = status?.cloudflare?.keyringUnavailableReason;

  const handleStartCloudflareDevice = async () => {
    setLoading(true);
    setMessage(null);
    setCfUserCode('');
    try {
      const res = await api.startCloudflareDeviceFlow(cfKeyringSupported ? cfUseKeyring : false);
      if (res.success && res.userCode) {
        setCfUserCode(res.userCode);
        setCfVerifyUri(res.verificationUri || 'https://dash.cloudflare.com/oauth2/device');
        setCfVerifyUriComplete(
          res.verificationUriComplete ||
            `https://dash.cloudflare.com/oauth2/device?user_code=${encodeURIComponent(res.userCode)}`
        );
        setCfPolling(true);
        setMessage({
          text: `Código gerado! Acesse a Cloudflare e aprove a conexão do Wrangler.`,
          type: 'info'
        });
      } else {
        setMessage({ text: res.error || 'Falha ao iniciar autenticação OAuth da Cloudflare.', type: 'error' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao conectar à Cloudflare via OAuth.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const copyCloudflareCode = () => {
    if (!cfUserCode) return;
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(cfUserCode).catch(() => fallbackCopy(cfUserCode));
    } else {
      fallbackCopy(cfUserCode);
    }
    setCfCopiedCode(true);
    setTimeout(() => setCfCopiedCode(false), 2000);
  };

  // Alternar para modo OAuth limpando tokens de ambiente
  const handleSwitchToOAuth = async () => {
    setLoading(true);
    setMessage(null);
    try {
      const res = await api.switchCloudflareMode('oauth');
      if (res.success) {
        setMessage({ text: res.message || 'Modo OAuth ativado no Wrangler!', type: 'success' });
        onRefreshStatus();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao alternar para modo OAuth.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  // Salvar API Token da Cloudflare
  const handleSaveCloudflareToken = async () => {
    if (!cfTokenInput.trim()) return;
    setLoading(true);
    setMessage(null);
    try {
      const res = await api.saveCloudflareToken(cfTokenInput.trim(), cfAccountIdInput.trim() || undefined);
      if (res.success) {
        setMessage({
          text: `Cloudflare autenticada com sucesso! Conta: ${res.accountName || res.accountId || res.username || 'Padrão'}`,
          type: 'success'
        });
        setCfTokenInput('');
        setCfAccountIdInput('');
        onRefreshStatus();
      } else {
        setMessage({ text: res.error || 'Erro ao validar token da Cloudflare.', type: 'error' });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar token da Cloudflare.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  // Desconectar Cloudflare
  const handleLogoutCloudflare = async () => {
    if (!window.confirm('Deseja realmente desconectar a conta da Cloudflare / Wrangler CLI?')) return;
    setLoading(true);
    setMessage(null);
    try {
      await api.logoutCloudflare();
      setMessage({ text: 'Cloudflare / Wrangler CLI desconectada.', type: 'info' });
      onRefreshStatus();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao desconectar Cloudflare.';
      setMessage({ text: msg, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const copyVercelCode = () => {
    if (!vcUserCode) return;
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(vcUserCode).catch(() => fallbackCopy(vcUserCode));
    } else {
      fallbackCopy(vcUserCode);
    }
    setVcCopiedCode(true);
    setTimeout(() => setVcCopiedCode(false), 2000);
  };

  if (!isOpen) return null;

  return (
    <div className="modal modal-open z-50" data-testid="auth-modal">
      <div className="modal-box w-11/12 max-w-xl p-4 sm:p-6 bg-base-100 border border-base-300 shadow-2xl rounded-2xl">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between pb-3 border-b border-base-200">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-primary" />
            <h3 className="font-bold text-base text-base-content">
              Gerenciador de Contas & Autenticação
            </h3>
          </div>
          <button data-testid="auth-modal-close" onClick={onClose} className="btn btn-sm btn-ghost btn-circle">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status Atual */}
        <div className="my-3 p-3 rounded-xl bg-base-200/60 border border-base-300 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2.5">
            {status?.authenticated || status?.isKeyValid ? (
              <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-warning shrink-0" />
            )}
            <div>
              <div className="font-semibold text-base-content flex items-center gap-1.5">
                <span>{status?.authenticated ? 'Conta Ativa:' : status?.isKeyValid ? 'Gemini API Key Ativa' : 'Não Autenticado'}</span>
                {status?.authenticated && (
                  <span className="badge badge-xs badge-success font-normal">Online</span>
                )}
              </div>
              {status?.email && (
                <p className="text-base-content/70 font-mono text-[11px] mt-0.5">{status.email}</p>
              )}
            </div>
          </div>
          <button 
            onClick={() => { onRefreshStatus(); loadAccountsList(); }} 
            className="btn btn-ghost btn-xs text-base-content/70 hover:text-base-content gap-1"
            title="Atualizar status"
          >
            <RefreshCw className="w-3 h-3" />
            <span className="hidden sm:inline">Verificar</span>
          </button>
        </div>

        {/* Feedback de mensagem */}
        {message && (
          <div className={`alert text-xs py-2 mb-3 ${
            message.type === 'success' ? 'alert-success text-success-content' :
            message.type === 'error' ? 'alert-error text-error-content' : 'alert-info text-info-content'
          }`}>
            <span>{message.text}</span>
          </div>
        )}

        {/* Abas do Modal */}
        <div className="tabs tabs-boxed bg-base-200/80 p-0.5 mb-4 text-xs flex overflow-x-auto whitespace-nowrap">
          <button
            data-testid="auth-tab-accounts"
            onClick={() => setActiveTab('accounts')}
            className={`tab tab-sm flex-1 min-w-[100px] gap-1.5 ${activeTab === 'accounts' ? 'tab-active font-medium' : ''}`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Contas Salvas</span>
            {accounts.length > 0 && (
              <span className="badge badge-xs badge-primary font-mono">{accounts.length}</span>
            )}
          </button>
          <button
            data-testid="auth-tab-google"
            onClick={() => setActiveTab('google')}
            className={`tab tab-sm flex-1 min-w-[100px] gap-1.5 ${activeTab === 'google' ? 'tab-active font-medium' : ''}`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Google</span>
          </button>
          <button
            data-testid="auth-tab-claude"
            onClick={() => setActiveTab('claude')}
            className={`tab tab-sm flex-1 min-w-[110px] gap-1.5 ${activeTab === 'claude' ? 'tab-active font-medium' : ''}`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Claude Code</span>
            {status?.claude?.authenticated && (
              <span className="badge badge-xs badge-success">OK</span>
            )}
          </button>
          <button
            data-testid="auth-tab-github"
            onClick={() => setActiveTab('github')}
            className={`tab tab-sm flex-1 min-w-[100px] gap-1.5 ${activeTab === 'github' ? 'tab-active font-medium' : ''}`}
          >
            <GitPullRequest className="w-3.5 h-3.5" />
            <span>GitHub</span>
            {status?.github?.authenticated && (
              <span className="badge badge-xs badge-success">OK</span>
            )}
          </button>
          <button
            data-testid="auth-tab-vercel"
            onClick={() => setActiveTab('vercel')}
            className={`tab tab-sm flex-1 min-w-[100px] gap-1.5 ${activeTab === 'vercel' ? 'tab-active font-medium' : ''}`}
          >
            <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
              <path d="M24 22.525H0l12-21.05 12 21.05z" />
            </svg>
            <span>Vercel</span>
            {status?.vercel?.authenticated && (
              <span className="badge badge-xs badge-success">OK</span>
            )}
          </button>
          <button
            data-testid="auth-tab-backup"
            onClick={() => setActiveTab('backup')}
            className={`tab tab-sm flex-1 min-w-[125px] gap-1.5 ${activeTab === 'backup' ? 'tab-active font-medium' : ''}`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Conta Backup</span>
            {status?.backupDeploy?.ready && (
              <span className="badge badge-xs badge-success">OK</span>
            )}
          </button>
          <button
            data-testid="auth-tab-cloudflare"
            onClick={() => setActiveTab('cloudflare')}
            className={`tab tab-sm flex-1 min-w-[100px] gap-1.5 ${activeTab === 'cloudflare' ? 'tab-active font-medium' : ''}`}
          >
            <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
              <path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z" />
            </svg>
            <span>Cloudflare</span>
            {status?.cloudflare?.authenticated && (
              <span className="badge badge-xs badge-success">OK</span>
            )}
          </button>
          <button
            data-testid="auth-tab-apikey"
            onClick={() => setActiveTab('apikey')}
            className={`tab tab-sm flex-1 min-w-[80px] ${activeTab === 'apikey' ? 'tab-active font-medium' : ''}`}
          >
            API Key
          </button>
          <button
            data-testid="auth-tab-ide"
            onClick={() => setActiveTab('ide')}
            className={`tab tab-sm flex-1 min-w-[80px] ${activeTab === 'ide' ? 'tab-active font-medium' : ''}`}
          >
            Dicas IDE
          </button>
        </div>

        {/* Aba 1: Lista de Contas (Multi-Account Switch com 1 clique) */}
        {activeTab === 'accounts' && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between text-base-content/70">
              <span>Alternar contas Google com 1 toque:</span>
              <button
                onClick={() => handleStartGoogleAuth(true)}
                disabled={loading}
                className="btn btn-primary btn-xs gap-1"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Adicionar Conta
              </button>
            </div>

            {loadingAccounts ? (
              <div className="flex justify-center py-6">
                <span className="loading loading-spinner loading-md text-primary" />
              </div>
            ) : accounts.length === 0 ? (
              <div className="p-6 text-center rounded-xl bg-base-200/40 border border-dashed border-base-300">
                <Users className="w-8 h-8 text-base-content/30 mx-auto mb-2" />
                <p className="font-semibold text-base-content/70">Nenhuma conta salva ainda</p>
                <p className="text-base-content/50 text-[11px] mt-1 mb-3">Conecte sua primeira conta Google para alternar com 1 clique.</p>
                <button
                  onClick={() => handleStartGoogleAuth(true)}
                  disabled={loading}
                  className="btn btn-primary btn-sm gap-1"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  Conectar Conta Google
                </button>
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {accounts.map((acc) => {
                  const isCurrent = acc.isActive || (status?.email && acc.email.toLowerCase() === status.email.toLowerCase());
                  const isSwitching = switchingEmail === acc.email;
                  const isDeleting = deletingEmail === acc.email;

                  return (
                    <div
                      key={acc.email}
                      onClick={() => !isCurrent && !isSwitching && !isDeleting && handleSwitchAccount(acc.email)}
                      className={`p-3 sm:p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                        isCurrent 
                          ? 'bg-primary/10 border-primary/40 shadow-sm cursor-default' 
                          : 'bg-base-200/40 border-base-300 hover:bg-base-200/80 hover:border-primary/50 cursor-pointer active:scale-[0.99]'
                      }`}
                      title={!isCurrent ? `Toque para alternar para ${acc.email}` : undefined}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {acc.picture ? (
                          <img 
                            src={acc.picture} 
                            alt={acc.name || acc.email} 
                            className="w-9 h-9 rounded-full border border-base-300 shrink-0 object-cover" 
                          />
                        ) : (
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${
                            isCurrent ? 'bg-primary text-primary-content' : 'bg-base-300 text-base-content/70'
                          }`}>
                            {(acc.name || acc.email)[0].toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-base-content truncate flex items-center gap-1.5">
                            <span>{acc.name || acc.email.split('@')[0]}</span>
                            {isCurrent && (
                              <span className="badge badge-xs badge-primary font-mono text-[10px]">Ativa</span>
                            )}
                          </div>
                          <div className="text-[11px] text-base-content/60 font-mono truncate">
                            {acc.email}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isCurrent ? (
                          <div className="flex items-center gap-1 text-success font-medium text-xs px-2.5 py-1.5 bg-success/10 rounded-lg">
                            <UserCheck className="w-4 h-4" />
                            <span className="hidden sm:inline">Em Uso</span>
                          </div>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSwitchAccount(acc.email);
                            }}
                            disabled={isSwitching || isDeleting}
                            className="btn btn-outline btn-primary btn-sm px-3 gap-1 font-medium min-h-[36px]"
                            title="Tornar esta conta a ativa no Antigravity CLI"
                          >
                            {isSwitching ? (
                              <span className="loading loading-spinner loading-xs" />
                            ) : (
                              'Alternar'
                            )}
                          </button>
                        )}

                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveAccount(acc.email);
                          }}
                          disabled={isSwitching || isDeleting}
                          className="btn btn-ghost btn-sm text-error/70 hover:text-error hover:bg-error/10 btn-square min-h-[36px] min-w-[36px]"
                          title="Remover conta"
                        >
                          {isDeleting ? <span className="loading loading-spinner loading-xs" /> : <Trash2 className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Aba 2: Conectar Nova Conta Google OAuth */}
        {activeTab === 'google' && (
          <div className="space-y-4 text-xs">
            <p className="text-base-content/70">
              Conecte uma conta Google para utilizar a cota oficial Cloud Code com o binário nativo <code className="bg-base-200 px-1 py-0.5 rounded font-mono">agy</code>.
            </p>

            {!authUrl ? (
              <button
                onClick={() => handleStartGoogleAuth(true)}
                disabled={loading}
                className="btn btn-primary btn-sm w-full gap-2"
              >
                {loading ? <span className="loading loading-spinner loading-xs" /> : <Terminal className="w-4 h-4" />}
                Iniciar Login via Google OAuth
              </button>
            ) : (
              <div className="space-y-3 bg-base-200/50 p-3 rounded-xl border border-base-300">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-primary">1. Acesse o link de autorização:</span>
                  <button onClick={copyUrl} className="btn btn-ghost btn-xs gap-1">
                    {copiedUrl ? <Check className="w-3 h-3 text-success" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedUrl ? 'Copiado' : 'Copiar URL'}</span>
                  </button>
                </div>
                <div className="p-2 bg-base-100 rounded border border-base-300 font-mono text-[10px] break-all max-h-16 overflow-y-auto">
                  {authUrl}
                </div>
                <a
                  href={authUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-outline btn-xs w-full gap-1"
                >
                  <ExternalLink className="w-3 h-3" />
                  Abrir link no navegador
                </a>

                <div className="pt-2">
                  <label className="font-semibold text-base-content block mb-1">
                    2. Cole o código ou redirecionamento obtido:
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Cole aqui o código 4/0A..."
                      value={authCode}
                      onChange={(e) => setAuthCode(e.target.value)}
                      className="input input-sm input-bordered flex-1 bg-base-100 font-mono text-xs"
                    />
                    <button
                      onClick={handleSubmitGoogleCode}
                      disabled={loading || !authCode.trim()}
                      className="btn btn-primary btn-sm"
                    >
                      {loading ? <span className="loading loading-spinner loading-xs" /> : 'Confirmar'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Aba Claude Code: OAuth & CLI */}
        {activeTab === 'claude' && (
          <div className="space-y-4 text-xs">
            {/* Status atual do Claude Code */}
            <div className="p-3 rounded-xl bg-base-200/50 border border-base-300 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Terminal className="w-5 h-5 text-base-content" />
                <div>
                  <div className="font-semibold text-base-content flex items-center gap-1.5">
                    <span>Claude Code CLI ({status?.claude?.authenticated ? (status.claude.email || 'Conectado') : 'Não conectado'})</span>
                    {status?.claude?.authenticated ? (
                      <span className="badge badge-xs badge-success">Conectado</span>
                    ) : (
                      <span className="badge badge-xs badge-ghost">Pendente</span>
                    )}
                  </div>
                  <p className="text-base-content/60 text-[11px] mt-0.5">
                    {status?.claude?.authenticated
                      ? `Método: ${status.claude.authMethod || 'OAuth'} | Binário nativo claude pronto para chat`
                      : 'Conecte sua conta Claude (Pro/Team/Max) ou configure sua chave Anthropic'}
                  </p>
                </div>
              </div>

              {status?.claude?.authenticated && (
                <button
                  onClick={handleLogoutClaude}
                  disabled={loading}
                  className="btn btn-ghost btn-xs text-error hover:bg-error/10 gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Desconectar</span>
                </button>
              )}
            </div>

            <p className="text-base-content/70">
              Faça login no Claude Code da mesma forma que no Google: gere o link oficial, autorize na sua conta Anthropic e cole o código de autorização gerado.
            </p>

            {!claudeAuthUrl ? (
              <div className="space-y-3">
                <button
                  data-testid="claude-start-oauth-btn"
                  onClick={() => handleStartClaudeAuth(true)}
                  disabled={loading}
                  className="btn btn-primary btn-sm w-full gap-2"
                >
                  {loading ? <span className="loading loading-spinner loading-xs" /> : <Terminal className="w-4 h-4" />}
                  Iniciar Login Claude Code (OAuth)
                </button>

                <div className="divider text-[10px] my-2 text-base-content/40">OU CONFIGURE VIA TOKEN / API KEY</div>

                <div className="space-y-2 bg-base-200/40 p-3 rounded-xl border border-base-300">
                  <label className="font-semibold text-base-content block text-[11px]">
                    Cole um Setup Token (sk-ant-oat01-...) ou Anthropic API Key (sk-ant-api03-...):
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      placeholder="sk-ant-..."
                      value={claudeTokenInput}
                      onChange={(e) => setClaudeTokenInput(e.target.value)}
                      className="input input-sm input-bordered flex-1 bg-base-100 font-mono text-xs"
                    />
                    <button
                      onClick={handleSaveClaudeToken}
                      disabled={loading || !claudeTokenInput.trim()}
                      className="btn btn-outline btn-sm"
                    >
                      Salvar
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 bg-base-200/50 p-3 rounded-xl border border-base-300">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-primary">1. Acesse o link de autorização do Claude:</span>
                  <button onClick={copyClaudeUrl} className="btn btn-ghost btn-xs gap-1">
                    {claudeCopiedUrl ? <Check className="w-3 h-3 text-success" /> : <Copy className="w-3 h-3" />}
                    <span>{claudeCopiedUrl ? 'Copiado' : 'Copiar URL'}</span>
                  </button>
                </div>
                <div className="p-2 bg-base-100 rounded border border-base-300 font-mono text-[10px] break-all max-h-16 overflow-y-auto">
                  {claudeAuthUrl}
                </div>
                <a
                  href={claudeAuthUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-outline btn-xs w-full gap-1"
                >
                  <ExternalLink className="w-3 h-3" />
                  Abrir link no navegador
                </a>

                <div className="pt-2">
                  <label className="font-semibold text-base-content block mb-1">
                    2. Cole o código de autorização obtido:
                  </label>
                  <div className="flex gap-2">
                    <input
                      data-testid="claude-auth-code-input"
                      type="text"
                      placeholder="Cole aqui o código de autorização..."
                      value={claudeAuthCode}
                      onChange={(e) => setClaudeAuthCode(e.target.value)}
                      className="input input-sm input-bordered flex-1 bg-base-100 font-mono text-xs"
                    />
                    <button
                      data-testid="claude-submit-code-btn"
                      onClick={handleSubmitClaudeCode}
                      disabled={loading || !claudeAuthCode.trim()}
                      className="btn btn-primary btn-sm"
                    >
                      {loading ? <span className="loading loading-spinner loading-xs" /> : 'Confirmar'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Aba GitHub: Device Flow & PAT */}
        {activeTab === 'github' && (
          <div className="space-y-4 text-xs">
            {/* Status atual do GitHub */}
            <div className="p-3 rounded-xl bg-base-200/50 border border-base-300 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <GitPullRequest className="w-5 h-5 text-base-content" />
                <div>
                  <div className="font-semibold text-base-content flex items-center gap-1.5">
                    <span>GitHub CLI ({status?.github?.authenticated ? `@${status.github.username}` : 'Não conectado'})</span>
                    {status?.github?.authenticated ? (
                      <span className="badge badge-xs badge-success">Conectado</span>
                    ) : (
                      <span className="badge badge-xs badge-ghost">Pendente</span>
                    )}
                  </div>
                  <p className="text-base-content/60 text-[11px] mt-0.5">
                    Permite ao Kraken e ao Antigravity criar commits, PRs e gerenciar repositórios via CLI.
                  </p>
                </div>
              </div>
              {status?.github?.authenticated && (
                <button
                  onClick={handleLogoutGithub}
                  disabled={loading}
                  className="btn btn-ghost btn-xs text-error hover:bg-error/10"
                >
                  Desconectar
                </button>
              )}
            </div>

            {/* Opção 1: Device Code (Fluxo 1 clique sem senha nem token manual) */}
            <div className="p-4 rounded-xl bg-base-200/30 border border-base-300 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-semibold text-base-content flex items-center gap-1.5">
                    <span>Opção 1: Conectar via Código (Recomendado)</span>
                    <span className="badge badge-xs badge-primary">Fácil</span>
                  </h4>
                  <p className="text-base-content/60 text-[11px] mt-0.5">
                    Gere um código de 8 dígitos, confirme no navegador e pronto!
                  </p>
                </div>
                {!ghUserCode && (
                  <button
                    onClick={handleStartGithubDevice}
                    disabled={loading}
                    className="btn btn-primary btn-xs gap-1.5"
                  >
                    <GitPullRequest className="w-3.5 h-3.5" />
                    {loading ? <span className="loading loading-spinner loading-xs" /> : 'Iniciar Conexão'}
                  </button>
                )}
              </div>

              {ghUserCode && (
                <div className="mt-3 p-3 bg-base-100 rounded-lg border border-primary/30 space-y-3 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-base-content/70">Código de Autorização:</span>
                    {ghPolling && (
                      <span className="flex items-center gap-1.5 text-[11px] text-info">
                        <span className="loading loading-spinner loading-xs" />
                        Aguardando autorização no GitHub...
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between bg-base-200/80 px-4 py-2.5 rounded-lg border border-base-300">
                    <span className="font-mono text-base font-extrabold tracking-widest text-primary">
                      {ghUserCode}
                    </span>
                    <button
                      onClick={copyGithubCode}
                      className="btn btn-ghost btn-xs gap-1 text-base-content/70"
                    >
                      {ghCopiedCode ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{ghCopiedCode ? 'Copiado!' : 'Copiar'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <a
                      href={ghVerifyUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary btn-sm gap-1.5 w-full justify-center"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Abrir {ghVerifyUri.replace('https://', '')} e Colar Código
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* Opção 2: Personal Access Token (PAT) */}
            <div className="p-4 rounded-xl bg-base-200/30 border border-base-300 space-y-2.5">
              <h4 className="font-semibold text-base-content">
                Opção 2: Personal Access Token (PAT)
              </h4>
              <p className="text-base-content/60 text-[11px]">
                Se preferir usar um token próprio, cole um token com permissões <code className="bg-base-200 px-1 py-0.5 rounded font-mono">repo</code> e <code className="bg-base-200 px-1 py-0.5 rounded font-mono">workflow</code>:
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  placeholder="ghp_... ou gho_..."
                  value={ghPatInput}
                  onChange={(e) => setGhPatInput(e.target.value)}
                  className="input input-sm input-bordered flex-1 bg-base-100 font-mono text-xs"
                />
                <button
                  onClick={handleSaveGithubToken}
                  disabled={loading || !ghPatInput.trim()}
                  className="btn btn-secondary btn-sm"
                >
                  {loading ? <span className="loading loading-spinner loading-xs" /> : 'Salvar Token'}
                </button>
              </div>
            </div>

            {/* Atalho para o Slot de Conta Backup */}
            <div className="p-3 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                <span className="text-[11px] text-base-content/80">
                  Quer configurar a <strong>Conta Backup (GitHub Fork + Vercel Mirror)</strong>?
                </span>
              </div>
              <button
                data-testid="gh-open-backup-tab-btn"
                onClick={() => setActiveTab('backup')}
                className="btn btn-primary btn-xs shrink-0"
              >
                Abrir Conta Backup
              </button>
            </div>
          </div>
        )}

        {/* Aba Vercel: Device Flow & PAT */}
        {activeTab === 'vercel' && (
          <div className="space-y-4 text-xs">
            {/* Status atual da Vercel */}
            <div className="p-3 rounded-xl bg-base-200/50 border border-base-300 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-base-300/60 text-base-content">
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M24 22.525H0l12-21.05 12 21.05z" />
                  </svg>
                </div>
                <div>
                  <div className="font-semibold text-base-content flex items-center gap-1.5">
                    <span>
                      Vercel CLI (
                      {status?.vercel?.authenticated
                        ? `@${status.vercel.username || status.vercel.email}`
                        : 'Não conectado'}
                      )
                    </span>
                    {status?.vercel?.authenticated ? (
                      <span className="badge badge-xs badge-success">Conectado</span>
                    ) : (
                      <span className="badge badge-xs badge-ghost">Pendente</span>
                    )}
                  </div>
                  <p className="text-base-content/60 text-[11px] mt-0.5">
                    Permite ao Kraken e ao Antigravity criar deploys, gerenciar projetos e variáveis na Vercel via CLI.
                  </p>
                </div>
              </div>
              {status?.vercel?.authenticated && (
                <button
                  onClick={handleLogoutVercel}
                  disabled={loading}
                  className="btn btn-ghost btn-xs text-error hover:bg-error/10"
                >
                  Desconectar
                </button>
              )}
            </div>

            {/* Opção 1: Device Code (Fluxo 1 clique sem senha nem token manual) */}
            <div className="p-4 rounded-xl bg-base-200/30 border border-base-300 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-semibold text-base-content flex items-center gap-1.5">
                    <span>Opção 1: Conectar via Código (Recomendado)</span>
                    <span className="badge badge-xs badge-primary">Fácil</span>
                  </h4>
                  <p className="text-base-content/60 text-[11px] mt-0.5">
                    Gere um código de 8 dígitos, confirme no navegador e pronto!
                  </p>
                </div>
                {!vcUserCode && (
                  <button
                    onClick={handleStartVercelDevice}
                    disabled={loading}
                    className="btn btn-primary btn-xs gap-1.5"
                  >
                    <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                      <path d="M24 22.525H0l12-21.05 12 21.05z" />
                    </svg>
                    {loading ? <span className="loading loading-spinner loading-xs" /> : 'Iniciar Conexão'}
                  </button>
                )}
              </div>

              {vcUserCode && (
                <div className="mt-3 p-3 bg-base-100 rounded-lg border border-primary/30 space-y-3 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-base-content/70">Código de Autorização:</span>
                    {vcPolling && (
                      <span className="flex items-center gap-1.5 text-[11px] text-info">
                        <span className="loading loading-spinner loading-xs" />
                        Aguardando autorização na Vercel...
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between bg-base-200/80 px-4 py-2.5 rounded-lg border border-base-300">
                    <span className="font-mono text-base font-extrabold tracking-widest text-primary">
                      {vcUserCode}
                    </span>
                    <button
                      onClick={copyVercelCode}
                      className="btn btn-ghost btn-xs gap-1 text-base-content/70"
                    >
                      {vcCopiedCode ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{vcCopiedCode ? 'Copiado!' : 'Copiar'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <a
                      href={vcVerifyUriComplete || vcVerifyUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary btn-sm gap-1.5 w-full justify-center"
                    >
                      <ExternalLink className="w-4 h-4" />
                      Abrir Vercel e Autorizar Conexão
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* Opção 2: Personal Access Token (PAT) */}
            <div className="p-4 rounded-xl bg-base-200/30 border border-base-300 space-y-2.5">
              <h4 className="font-semibold text-base-content">
                Opção 2: Personal Access Token (PAT)
              </h4>
              <p className="text-base-content/60 text-[11px]">
                Se preferir usar um token próprio, gere um em{' '}
                <a
                  href="https://vercel.com/account/tokens"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link link-primary inline-flex items-center gap-0.5"
                >
                  vercel.com/account/tokens <ExternalLink className="w-3 h-3 inline" />
                </a>{' '}
                e cole abaixo:
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  placeholder="Cole seu token da Vercel aqui..."
                  value={vcPatInput}
                  onChange={(e) => setVcPatInput(e.target.value)}
                  className="input input-sm input-bordered flex-1 bg-base-100 font-mono text-xs"
                />
                <button
                  onClick={handleSaveVercelToken}
                  disabled={loading || !vcPatInput.trim()}
                  className="btn btn-secondary btn-sm"
                >
                  {loading ? <span className="loading loading-spinner loading-xs" /> : 'Salvar Token'}
                </button>
              </div>
            </div>

            {/* Atalho para o Slot de Conta Backup */}
            <div className="p-3 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
                <span className="text-[11px] text-base-content/80">
                  Precisa publicar via <strong>Conta Backup (Fork + Vercel Mirror)</strong> sem gastar da sua cota?
                </span>
              </div>
              <button
                data-testid="gh-open-backup-tab-btn"
                onClick={() => setActiveTab('backup')}
                className="btn btn-primary btn-xs shrink-0"
              >
                Abrir Conta Backup
              </button>
            </div>
          </div>
        )}

        {/* Aba Conta Backup: GitHub Backup + Vercel Backup + Orquestrador de Fork/Deploy */}
        {activeTab === 'backup' && (
          <BackupDeployTab
            backupStatus={status?.backupDeploy}
            onRefreshStatus={onRefreshStatus}
            onMessage={setMessage}
          />
        )}

        {/* Aba Cloudflare & Wrangler CLI */}
        {activeTab === 'cloudflare' && (
          <div className="space-y-4 text-xs">
            {/* Status atual da Cloudflare */}
            <div className="p-3 rounded-xl bg-base-200/50 border border-base-300 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 rounded-lg bg-base-300/60 text-base-content">
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z" />
                  </svg>
                </div>
                <div>
                  <div className="font-semibold text-base-content flex items-center gap-1.5 flex-wrap">
                    <span>
                      Cloudflare / Wrangler CLI (
                      {status?.cloudflare?.authenticated
                        ? `${status.cloudflare.accountName || status.cloudflare.username || 'Ativo'}`
                        : 'Não conectado'}
                      )
                    </span>
                    {status?.cloudflare?.authenticated ? (
                      <>
                        <span className="badge badge-xs badge-success">Conectado</span>
                        <span className="badge badge-xs badge-primary">
                          {status.cloudflare.isOAuth || status.cloudflare.authMethod === 'oauth'
                            ? 'OAuth 2.0'
                            : 'API Token'}
                        </span>
                        {status.cloudflare.keyringEnabled && (
                          <span className="badge badge-xs badge-info">Keyring</span>
                        )}
                      </>
                    ) : (
                      <span className="badge badge-xs badge-ghost">Pendente</span>
                    )}
                  </div>
                  <p className="text-base-content/60 text-[11px] mt-0.5">
                    Permite ao Kraken e ao Antigravity gerenciar deploys no Cloudflare Workers, Pages, D1, KV, R2, DNS e túneis via Wrangler CLI.
                  </p>
                  {status?.cloudflare?.authenticated && (
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] text-base-content/70">
                      {status.cloudflare.email && (
                        <div>
                          Email: <span className="text-base-content font-medium">{status.cloudflare.email}</span>
                        </div>
                      )}
                      {status.cloudflare.accountId && (
                        <div>
                          Account ID: <span className="text-primary font-semibold">{status.cloudflare.accountId}</span>
                        </div>
                      )}
                      {status.cloudflare.configPath && (
                        <div>
                          Storage: <span className="text-base-content/60">{status.cloudflare.configPath}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {status?.cloudflare?.authenticated && !status.cloudflare.isOAuth && status.cloudflare.authMethod !== 'oauth' && (
                  <button
                    onClick={handleSwitchToOAuth}
                    disabled={loading}
                    className="btn btn-outline btn-xs gap-1"
                    title="Remover API Token e alternar para autenticação OAuth nativa do Wrangler"
                  >
                    Usar OAuth
                  </button>
                )}
                {status?.cloudflare?.authenticated && (
                  <button
                    onClick={handleLogoutCloudflare}
                    disabled={loading}
                    className="btn btn-ghost btn-xs text-error hover:bg-error/10"
                  >
                    Desconectar
                  </button>
                )}
              </div>
            </div>

            {/* Opção 1: Autenticação OAuth (Recomendado) via Device Flow */}
            <div className="p-4 rounded-xl bg-base-200/30 border border-base-300 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-semibold text-base-content flex items-center gap-1.5">
                    <span>Opção 1: Autenticação OAuth Oficial (Wrangler CLI)</span>
                    <span className="badge badge-xs badge-primary">Recomendado</span>
                  </h4>
                  <p className="text-base-content/60 text-[11px] mt-0.5">
                    Conecte sua conta via OAuth (Device Flow RFC 8628). Ideal para máquinas remotas, containers Docker e servidores headless sem servidor de callback local.
                  </p>
                </div>
              </div>

              {!cfPolling ? (
                <div className="space-y-2.5">
                  <div className="space-y-1.5">
                    <label
                      className={`label p-0 gap-2 justify-start ${
                        cfKeyringSupported ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                      }`}
                    >
                      <input
                        type="checkbox"
                        data-testid="cloudflare-use-keyring-checkbox"
                        checked={cfKeyringSupported && cfUseKeyring}
                        disabled={!cfKeyringSupported}
                        onChange={(e) => setCfUseKeyring(e.target.checked)}
                        className="checkbox checkbox-xs checkbox-primary"
                      />
                      <span className="label-text text-[11px] text-base-content/70">
                        Armazenar credenciais no Keyring seguro do SO (<code className="font-mono text-[10px]">--use-keyring</code>)
                      </span>
                    </label>
                    {!cfKeyringSupported && (
                      <div
                        role="alert"
                        data-testid="cloudflare-keyring-unavailable-alert"
                        className="alert alert-warning py-2 px-3 text-[11px] leading-snug rounded-lg"
                      >
                        <div>
                          <span className="font-semibold">Keyring do SO indisponível neste ambiente:</span>{' '}
                          {cfKeyringUnavailableReason || 'secret-tool ou sessão D-Bus não detectados.'}{' '}
                          Usando fallback seguro em arquivo (<code className="font-mono text-[10px]">0600</code>) no volume persistente com{' '}
                          <code className="font-mono text-[10px]">--no-use-keyring</code>.
                        </div>
                      </div>
                    )}
                  </div>
                  <div>
                    <button
                      onClick={handleStartCloudflareDevice}
                      disabled={loading}
                      className="btn btn-primary btn-sm gap-1.5"
                    >
                      {loading ? <span className="loading loading-spinner loading-xs" /> : 'Conectar Cloudflare via OAuth'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-lg bg-base-100 border border-primary/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-primary text-xs flex items-center gap-1.5">
                      <span className="loading loading-spinner loading-xs" />
                      Aguardando autorização da Cloudflare...
                    </span>
                    <button
                      onClick={() => setCfPolling(false)}
                      className="btn btn-ghost btn-xs text-base-content/60"
                    >
                      Cancelar
                    </button>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] text-base-content/70">
                      1. Copie o seu código de dispositivo:
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="px-3 py-1.5 rounded-lg bg-base-200 font-mono text-sm font-bold tracking-wider text-base-content select-all">
                        {cfUserCode || '...'}
                      </div>
                      <button
                        onClick={copyCloudflareCode}
                        className="btn btn-sm btn-ghost gap-1"
                      >
                        {cfCopiedCode ? 'Copiado!' : 'Copiar'}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] text-base-content/70">
                      2. Acesse a página de aprovação da Cloudflare:
                    </div>
                    <a
                      href={cfVerifyUriComplete || cfVerifyUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary btn-sm gap-1 inline-flex"
                    >
                      <span>Abrir dash.cloudflare.com/oauth2/device</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}

              {/* Guia de Comandos no Terminal (Ambientes Remotos & Docker) */}
              <div className="p-2.5 rounded-lg bg-base-100/60 border border-base-300/80 space-y-1.5 font-mono text-[10px]">
                <div className="font-sans font-semibold text-[11px] text-base-content/80 flex items-center justify-between">
                  <span>💡 Comandos para Uso no Terminal / Docker:</span>
                </div>
                <div className="space-y-1 text-base-content/70">
                  <div>
                    <span className="text-primary font-bold">Ambientes Remotos / SSH:</span>{' '}
                    <code className="bg-base-200 px-1 py-0.5 rounded">wrangler login --device</code>
                  </div>
                  <div>
                    <span className="text-primary font-bold">Container com Callback:</span>{' '}
                    <code className="bg-base-200 px-1 py-0.5 rounded">wrangler login</code> (porta <code className="text-secondary font-bold">8976</code> mapeada)
                  </div>
                  <div>
                    <span className="text-primary font-bold">Keyring Seguro do SO:</span>{' '}
                    <code className="bg-base-200 px-1 py-0.5 rounded">wrangler login --use-keyring</code>
                  </div>
                </div>
              </div>
            </div>

            {/* Opção 2: Personal API Token (Alternativo) */}
            <div className="p-4 rounded-xl bg-base-200/30 border border-base-300 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-semibold text-base-content">
                    Opção 2: Cloudflare API Token (Alternativo)
                  </h4>
                  <p className="text-base-content/60 text-[11px]">
                    Caso prefira um token com permissões personalizadas em vez do login OAuth.
                  </p>
                </div>
                <button
                  onClick={() => setCfShowTokenForm(!cfShowTokenForm)}
                  className="btn btn-ghost btn-xs text-primary"
                >
                  {cfShowTokenForm ? 'Ocultar' : 'Configurar Token'}
                </button>
              </div>

              {cfShowTokenForm && (
                <div className="space-y-2 pt-2 border-t border-base-300/50">
                  <p className="text-base-content/60 text-[11px]">
                    Gere um token de API em{' '}
                    <a
                      href="https://dash.cloudflare.com/profile/api-tokens"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link link-primary inline-flex items-center gap-0.5"
                    >
                      dash.cloudflare.com/profile/api-tokens <ExternalLink className="w-3 h-3 inline" />
                    </a>{' '}
                    (recomendado template <em>Edit Cloudflare Workers</em>):
                  </p>

                  <div className="form-control">
                    <label className="label py-1">
                      <span className="label-text text-[11px] font-medium text-base-content/70">API Token Cloudflare *</span>
                    </label>
                    <input
                      type="password"
                      placeholder="Cole seu Cloudflare API Token aqui..."
                      value={cfTokenInput}
                      onChange={(e) => setCfTokenInput(e.target.value)}
                      className="input input-sm input-bordered w-full bg-base-100 font-mono text-xs"
                    />
                  </div>

                  <div className="form-control">
                    <label className="label py-1">
                      <span className="label-text text-[11px] font-medium text-base-content/70">Account ID (Opcional)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="ID da Conta Cloudflare (deixe em branco para auto-detectar)..."
                      value={cfAccountIdInput}
                      onChange={(e) => setCfAccountIdInput(e.target.value)}
                      className="input input-sm input-bordered w-full bg-base-100 font-mono text-xs"
                    />
                  </div>

                  <div className="pt-1 flex justify-end">
                    <button
                      onClick={handleSaveCloudflareToken}
                      disabled={loading || !cfTokenInput.trim()}
                      className="btn btn-secondary btn-sm gap-1.5"
                    >
                      {loading ? <span className="loading loading-spinner loading-xs" /> : 'Salvar Token Manual'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Aba 3: API Key */}
        {activeTab === 'apikey' && (
          <div className="space-y-3 text-xs">
            <p className="text-base-content/70">
              Configure sua chave direta do Google AI Studio (<code className="bg-base-200 px-1 py-0.5 rounded font-mono">GEMINI_API_KEY</code>).
            </p>
            <div className="form-control">
              <label className="label">
                <span className="label-text text-xs">Chave de API Gemini</span>
              </label>
              <input
                type="password"
                placeholder="AIzaSy..."
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                className="input input-sm input-bordered w-full font-mono text-xs"
              />
            </div>
            <button
              onClick={handleSaveApiKey}
              disabled={loading || !apiKeyInput.trim()}
              className="btn btn-primary btn-sm w-full"
            >
              {loading ? <span className="loading loading-spinner loading-xs" /> : 'Salvar Chave no Servidor'}
            </button>
          </div>
        )}

        {/* Aba 4: Dicas IDE */}
        {activeTab === 'ide' && (
          <div className="space-y-3 text-xs text-base-content/80 leading-relaxed">
            <div className="flex items-center gap-1.5 font-semibold text-base-content">
              <Code className="w-4 h-4 text-primary" />
              <span>Erro de "Local Extension Host" no VS Code</span>
            </div>
            <p>
              Caso a extensão Antigravity mostre aviso que prefere rodar no <code className="bg-base-200 px-1 rounded font-mono">Local Extension Host</code>, force a execução no container adicionando em <code className="bg-base-200 px-1 rounded font-mono">settings.json</code>:
            </p>
            <pre className="p-2.5 bg-base-200 rounded font-mono text-[11px] overflow-x-auto text-primary">
{`"remote.extensionKind": {
  "google.antigravity": ["workspace"]
}`}
            </pre>
            <p className="text-[11px] text-base-content/60">
              Isso garante que a extensão acesse o binário <code className="font-mono">/usr/local/bin/agy</code> diretamente no container Linux.
            </p>
          </div>
        )}

        <div className="modal-action mt-5">
          <button onClick={onClose} className="btn btn-sm btn-ghost">
            Fechar
          </button>
        </div>
      </div>
      <div className="modal-backdrop bg-black/40" onClick={onClose} />
    </div>
  );
};
