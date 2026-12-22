import React, { useState, useEffect, useCallback, useRef } from 'react';
import type { McpServer } from '../../types';
import { api } from '../../services/api';
import {
  Boxes,
  X,
  RotateCw,
  Globe,
  Terminal,
  CheckCircle,
  PowerOff,
  Sparkles,
  ExternalLink,
  Key,
  AlertCircle,
  Check,
  ShieldCheck,
  Plus,
  Trash2,
  Eye,
  EyeOff
} from 'lucide-react';

interface McpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface CustomHeaderRow {
  key: string;
  value: string;
}

export const McpModal: React.FC<McpModalProps> = ({ isOpen, onClose }) => {
  const [servers, setServers] = useState<McpServer[]>([]);
  const [loading, setLoading] = useState(false);
  const [toggling, setToggling] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  // Estados do Formulário de Adicionar MCP por URL
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newToken, setNewToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [customHeaders, setCustomHeaders] = useState<CustomHeaderRow[]>([]);
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);

  // Estados de Autenticação OAuth / PIN / Token
  const [authServer, setAuthServer] = useState<McpServer | null>(null);
  const [authData, setAuthData] = useState<{ authUrl?: string; instructions?: string; type?: string } | null>(null);
  const [authInput, setAuthInput] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);

  const addCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const authCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (addCloseTimerRef.current) {
      clearTimeout(addCloseTimerRef.current);
      addCloseTimerRef.current = null;
    }
    if (authCloseTimerRef.current) {
      clearTimeout(authCloseTimerRef.current);
      authCloseTimerRef.current = null;
    }
  }, []);

  const fetchServers = useCallback(async () => {
    try {
      setLoading(true);
      const list = await api.getMcpServers();
      setServers(list);
    } catch (err) {
      console.warn('Erro ao carregar servidores MCP:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const resetAddForm = useCallback(() => {
    setNewName('');
    setNewUrl('');
    setNewToken('');
    setShowToken(false);
    setCustomHeaders([]);
    setAddError(null);
    setAddSuccess(null);
  }, []);

  const handleCloseAuth = useCallback(() => {
    if (authCloseTimerRef.current) {
      clearTimeout(authCloseTimerRef.current);
      authCloseTimerRef.current = null;
    }
    setAuthServer(null);
    setAuthData(null);
    setAuthInput('');
    setAuthError(null);
    setAuthSuccess(null);
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchServers();
    } else {
      clearTimers();
      setShowAddForm(false);
      resetAddForm();
      handleCloseAuth();
      setConfirmRemove(null);
      setListError(null);
    }
  }, [isOpen, fetchServers, clearTimers, resetAddForm, handleCloseAuth]);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  const handleToggle = async (server: McpServer) => {
    const nextState = server.status === 'disabled';
    try {
      setToggling(server.name);
      await api.toggleMcpServer(server.name, nextState);
      await fetchServers();
    } catch (err) {
      console.error('Falha ao alternar MCP:', err);
    } finally {
      setToggling(null);
    }
  };

  const handleToggleAddForm = () => {
    if (addCloseTimerRef.current) {
      clearTimeout(addCloseTimerRef.current);
      addCloseTimerRef.current = null;
    }
    setShowAddForm((prev) => {
      const next = !prev;
      if (next) {
        handleCloseAuth();
        setAddError(null);
        setAddSuccess(null);
      } else {
        resetAddForm();
      }
      return next;
    });
  };

  const handleAddHeaderRow = () => {
    setCustomHeaders((prev) => [...prev, { key: '', value: '' }]);
  };

  const handleUpdateHeaderRow = (index: number, field: 'key' | 'value', val: string) => {
    setCustomHeaders((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: val } : row)));
  };

  const handleRemoveHeaderRow = (index: number) => {
    setCustomHeaders((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmitAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    const trimmedUrl = newUrl.trim();
    if (!trimmedName) {
      setAddError('Informe um nome identificador para o servidor MCP.');
      return;
    }
    if (!trimmedUrl) {
      setAddError('Informe a URL do servidor MCP (http:// ou https://).');
      return;
    }

    const headersObj: Record<string, string> = {};
    for (const row of customHeaders) {
      const k = row.key.trim();
      const v = row.value.trim();
      if ((k && !v) || (!k && v)) {
        setAddError('Preencha o nome e o valor de todos os headers customizados ou remova as linhas incompletas.');
        return;
      }
      if (k && v) {
        headersObj[k] = v;
      }
    }

    setAddSubmitting(true);
    setAddError(null);
    setAddSuccess(null);

    try {
      const res = await api.addMcpServer({
        name: trimmedName,
        url: trimmedUrl,
        ...(newToken.trim() ? { token: newToken.trim() } : {}),
        ...(Object.keys(headersObj).length > 0 ? { headers: headersObj } : {})
      });
      if (res.success) {
        setAddSuccess(res.message || `Servidor MCP "${trimmedName}" adicionado com sucesso!`);
        await fetchServers();
        addCloseTimerRef.current = setTimeout(() => {
          resetAddForm();
          setShowAddForm(false);
          addCloseTimerRef.current = null;
        }, 900);
      } else {
        setAddError(res.error || 'Não foi possível adicionar o servidor MCP.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro de comunicação ao adicionar servidor MCP';
      setAddError(msg);
    } finally {
      setAddSubmitting(false);
    }
  };

  const handleRemoveServer = async (name: string) => {
    setRemoving(name);
    setListError(null);
    try {
      const res = await api.removeMcpServer(name);
      if (res.success) {
        setConfirmRemove(null);
        await fetchServers();
      } else {
        setListError(res.error || `Falha ao remover o servidor "${name}".`);
      }
    } catch (err: unknown) {
      setListError(err instanceof Error ? err.message : 'Erro ao remover servidor MCP');
    } finally {
      setRemoving(null);
    }
  };

  const handleOpenAuth = async (server: McpServer) => {
    setShowAddForm(false);
    setAuthServer(server);
    setAuthInput('');
    setAuthError(null);
    setAuthSuccess(null);
    try {
      const data = await api.getMcpAuthUrl(server.name);
      setAuthData(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao buscar URL de autenticação';
      setAuthError(msg);
    }
  };

  const handleSubmitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authServer || !authInput.trim()) return;

    setAuthSubmitting(true);
    setAuthError(null);
    setAuthSuccess(null);

    try {
      const res = await api.exchangeMcpCode(authServer.name, authInput.trim());
      if (res.success) {
        setAuthSuccess(res.message || 'Servidor autenticado com sucesso!');
        await fetchServers();
        authCloseTimerRef.current = setTimeout(() => {
          handleCloseAuth();
          authCloseTimerRef.current = null;
        }, 1200);
      } else {
        setAuthError(res.error || 'Falha ao validar autenticação com o servidor.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro de comunicação ao salvar token';
      setAuthError(msg);
    } finally {
      setAuthSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal modal-open z-50" data-testid="mcp-modal">
      <div className="modal-box w-11/12 max-w-2xl bg-base-100 border border-base-300 shadow-2xl p-4 sm:p-6 animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header do Modal */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-base-300">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-primary/10 text-primary shrink-0">
              <Boxes className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base flex flex-wrap items-center gap-2">
                <span className="truncate">Servidores MCP (Model Context Protocol)</span>
                <span className="badge badge-primary badge-sm font-mono">{servers.length}</span>
              </h3>
              <p className="text-xs text-base-content/60">
                Ferramentas externas integradas aos agentes (banco de dados, estoque, APIs)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="mcp-add-btn"
              onClick={handleToggleAddForm}
              className={`btn btn-xs gap-1 ${showAddForm ? 'btn-ghost' : 'btn-primary'}`}
              title="Adicionar novo servidor MCP por URL"
            >
              {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{showAddForm ? 'Fechar' : 'Adicionar URL'}</span>
            </button>
            <button
              type="button"
              data-testid="mcp-refresh-btn"
              onClick={fetchServers}
              className={`btn btn-ghost btn-xs btn-circle ${loading ? 'animate-spin' : ''}`}
              title="Recarregar servidores MCP"
              aria-label="Recarregar servidores MCP"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="mcp-modal-close"
              onClick={onClose}
              className="btn btn-ghost btn-xs btn-circle text-base-content/70 hover:text-error"
              title="Fechar modal de servidores MCP"
              aria-label="Fechar modal de servidores MCP"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Formulário Inline para Adicionar Servidor MCP por URL */}
        {showAddForm && (
          <div
            data-testid="mcp-add-form"
            className="my-4 p-4 rounded-2xl bg-base-200/90 border border-primary/40 shadow-inner space-y-3 animate-in fade-in slide-in-from-top-2 duration-150"
          >
            <div className="flex items-center justify-between pb-2 border-b border-base-300">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-primary/10 text-primary">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-xs text-base-content">
                    Adicionar servidor MCP por URL
                  </h4>
                  <p className="text-[11px] text-base-content/60">
                    Conecte um servidor MCP remoto (Streamable HTTP / SSE) direto pelo menu.
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="mcp-add-form-close"
                onClick={handleToggleAddForm}
                className="btn btn-ghost btn-xs btn-circle text-base-content/50 hover:text-base-content"
                title="Fechar formulário"
                aria-label="Fechar formulário de adicionar MCP"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {addError && (
              <div data-testid="mcp-add-error" className="alert alert-error text-xs py-2 px-3 flex items-center gap-2 rounded-xl">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{addError}</span>
              </div>
            )}

            {addSuccess && (
              <div data-testid="mcp-add-success" className="alert alert-success text-xs py-2 px-3 flex items-center gap-2 rounded-xl">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{addSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSubmitAdd} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="mcp-add-name" className="block text-[11px] font-semibold text-base-content/70 mb-1">
                    Nome do servidor *
                  </label>
                  <input
                    id="mcp-add-name"
                    data-testid="mcp-add-name"
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="ex: meu-mcp"
                    className="input input-sm input-bordered w-full font-mono text-xs bg-base-100"
                    autoFocus
                  />
                  <span className="text-[10px] text-base-content/50 mt-0.5 block">
                    Letras, números, hífen, ponto ou sublinhado.
                  </span>
                </div>

                <div>
                  <label htmlFor="mcp-add-url" className="block text-[11px] font-semibold text-base-content/70 mb-1">
                    URL do servidor MCP *
                  </label>
                  <input
                    id="mcp-add-url"
                    data-testid="mcp-add-url"
                    type="url"
                    value={newUrl}
                    onChange={(e) => setNewUrl(e.target.value)}
                    placeholder="https://exemplo.com/mcp"
                    className="input input-sm input-bordered w-full font-mono text-xs bg-base-100"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="mcp-add-token" className="block text-[11px] font-semibold text-base-content/70 mb-1">
                  Bearer Token (opcional)
                </label>
                <div className="relative flex items-center">
                  <input
                    id="mcp-add-token"
                    data-testid="mcp-add-token"
                    type={showToken ? 'text' : 'password'}
                    value={newToken}
                    onChange={(e) => setNewToken(e.target.value)}
                    placeholder="Opcional: enviado em Authorization: Bearer ..."
                    className="input input-sm input-bordered w-full font-mono text-xs bg-base-100 pr-9"
                  />
                  <button
                    type="button"
                    data-testid="mcp-add-token-toggle"
                    onClick={() => setShowToken((prev) => !prev)}
                    className="btn btn-ghost btn-xs btn-circle absolute right-1 text-base-content/60"
                    title={showToken ? 'Ocultar token' : 'Mostrar token'}
                    aria-label={showToken ? 'Ocultar token' : 'Mostrar token'}
                  >
                    {showToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Headers HTTP Customizados */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-base-content/70">
                    Headers HTTP customizados (opcional)
                  </span>
                  <button
                    type="button"
                    data-testid="mcp-add-header-row"
                    onClick={handleAddHeaderRow}
                    className="btn btn-ghost btn-xs gap-1 text-[11px] text-primary"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Adicionar header</span>
                  </button>
                </div>

                {customHeaders.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      data-testid={`mcp-add-header-key-${idx}`}
                      aria-label={`Nome do header customizado ${idx + 1}`}
                      type="text"
                      value={row.key}
                      onChange={(e) => handleUpdateHeaderRow(idx, 'key', e.target.value)}
                      placeholder="Header (ex: X-API-Key)"
                      className="input input-xs input-bordered flex-1 font-mono bg-base-100"
                    />
                    <input
                      data-testid={`mcp-add-header-value-${idx}`}
                      aria-label={`Valor do header customizado ${idx + 1}`}
                      type="text"
                      value={row.value}
                      onChange={(e) => handleUpdateHeaderRow(idx, 'value', e.target.value)}
                      placeholder="Valor"
                      className="input input-xs input-bordered flex-1 font-mono bg-base-100"
                    />
                    <button
                      type="button"
                      data-testid={`mcp-add-header-remove-${idx}`}
                      onClick={() => handleRemoveHeaderRow(idx)}
                      className="btn btn-ghost btn-xs btn-circle text-base-content/50 hover:text-error"
                      title="Remover header"
                      aria-label={`Remover header customizado ${idx + 1}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  data-testid="mcp-add-cancel"
                  onClick={handleToggleAddForm}
                  className="btn btn-xs btn-ghost"
                  disabled={addSubmitting}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  data-testid="mcp-add-submit"
                  className="btn btn-xs btn-primary gap-1 font-semibold"
                  disabled={addSubmitting || !newName.trim() || !newUrl.trim()}
                >
                  {addSubmitting ? (
                    <RotateCw className="w-3 h-3 animate-spin" />
                  ) : (
                    <Plus className="w-3 h-3" />
                  )}
                  <span>Salvar MCP</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {listError && (
          <div data-testid="mcp-list-error" className="mt-3 alert alert-error text-xs py-2 px-3 flex items-center justify-between gap-2 rounded-xl">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{listError}</span>
            </div>
            <button
              type="button"
              data-testid="mcp-list-error-dismiss"
              onClick={() => setListError(null)}
              className="btn btn-ghost btn-xs btn-circle"
              title="Dispensar erro"
              aria-label="Dispensar mensagem de erro"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Modal / Card Inline de Autenticação Manual via PIN / Token */}
        {authServer && (
          <div className="my-4 p-4 rounded-2xl bg-base-200/90 border border-primary/40 shadow-inner space-y-3 animate-in fade-in slide-in-from-top-2 duration-150">
            <div className="flex items-center justify-between pb-2 border-b border-base-300">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-warning/10 text-warning">
                  <Key className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-xs text-base-content flex items-center gap-1.5">
                    Autenticar MCP: <span className="font-mono text-primary">{authServer.name}</span>
                  </h4>
                  <p className="text-[11px] text-base-content/60">
                    Vincule suas credenciais para evitar o erro Unauthorized no servidor remoto.
                  </p>
                </div>
              </div>
              <button onClick={handleCloseAuth} className="btn btn-ghost btn-xs btn-circle text-base-content/50 hover:text-base-content">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {authError && (
              <div className="alert alert-error text-xs py-2 px-3 flex items-center gap-2 rounded-xl">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            {authSuccess && (
              <div className="alert alert-success text-xs py-2 px-3 flex items-center gap-2 rounded-xl">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{authSuccess}</span>
              </div>
            )}

            <div className="space-y-2 text-xs">
              <p className="text-base-content/80 text-[11px] leading-relaxed">
                {authData?.instructions || 'Gere o token de acesso no painel do provedor ou informe o código de autorização.'}
              </p>

              {authData?.authUrl && (
                <div className="pt-1">
                  <a
                    href={authData.authUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-sm btn-outline btn-primary gap-1.5 text-xs normal-case w-full sm:w-auto"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>1. Abrir Painel de Tokens / Login em Nova Aba</span>
                  </a>
                </div>
              )}

              <form onSubmit={handleSubmitAuth} className="space-y-3 pt-2">
                <div>
                  <label className="block text-[11px] font-semibold text-base-content/70 mb-1">
                    2. Cole o PIN, Token (ex: sbp_...) ou a URL completa redirecionada:
                  </label>
                  <input
                    type="text"
                    value={authInput}
                    onChange={(e) => setAuthInput(e.target.value)}
                    placeholder="Cole aqui o token de acesso ou o código da barra de endereços..."
                    className="input input-sm input-bordered w-full font-mono text-xs bg-base-100"
                    autoFocus
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCloseAuth}
                    className="btn btn-xs btn-ghost"
                    disabled={authSubmitting}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="btn btn-xs btn-primary gap-1 font-semibold"
                    disabled={authSubmitting || !authInput.trim()}
                  >
                    {authSubmitting ? (
                      <RotateCw className="w-3 h-3 animate-spin" />
                    ) : (
                      <Check className="w-3 h-3" />
                    )}
                    <span>Salvar e Conectar</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Lista de Servidores MCP */}
        <div className="py-4 space-y-3 max-h-96 overflow-y-auto">
          {servers.length === 0 ? (
            <div className="text-center py-8 text-base-content/50 text-xs">
              {loading ? 'Carregando servidores MCP...' : 'Nenhum servidor MCP configurado no momento.'}
            </div>
          ) : (
            servers.map((server) => {
              const isEnabled = server.status === 'enabled';
              const isError = server.status === 'error';
              const isHttp = server.type === 'http' || !!(server.commandOrUrl && server.commandOrUrl.startsWith('http'));
              const isAuth = server.authStatus === 'authenticated';
              const needsAuth = server.authStatus === 'unauthenticated' || (!isAuth && (server.name.toLowerCase() === 'supabase' || isHttp));

              return (
                <div
                  key={server.name}
                  className={`p-3.5 rounded-xl border transition-all ${
                    isError
                      ? 'bg-error/5 border-error/40 hover:border-error/60'
                      : isEnabled 
                        ? 'bg-base-200/50 border-base-300 hover:border-primary/40' 
                        : 'bg-base-200/20 border-base-300/40 opacity-60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className={`p-1.5 rounded-lg shrink-0 ${isError ? 'bg-error/10 text-error' : isHttp ? 'bg-info/10 text-info' : 'bg-secondary/10 text-secondary'}`}>
                        {isError ? <AlertCircle className="w-4 h-4" /> : isHttp ? <Globe className="w-4 h-4" /> : <Terminal className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-xs flex flex-wrap items-center gap-1.5 text-base-content">
                          <span className="truncate">{server.name}</span>
                          <span className="badge badge-xs badge-outline font-mono">
                            {server.type}
                          </span>
                          {isError && (
                            <span className="badge badge-xs badge-error gap-1 text-[10px]">
                              <AlertCircle className="w-2.5 h-2.5" /> Erro
                            </span>
                          )}
                          {isAuth && (
                            <span className="badge badge-xs badge-success gap-1 text-[10px]">
                              <Key className="w-2.5 h-2.5" /> Conectado
                            </span>
                          )}
                          {needsAuth && (
                            <span className="badge badge-xs badge-warning gap-1 text-[10px]">
                              Requer Token / Login
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Botão de Autenticação / Troca de Token */}
                      {(isHttp || needsAuth || isAuth) && (
                        <button
                          type="button"
                          onClick={() => handleOpenAuth(server)}
                          className={`btn btn-xs gap-1 text-[11px] font-medium ${
                            isAuth 
                              ? 'btn-ghost text-base-content/60 hover:text-base-content' 
                              : 'btn-warning btn-outline'
                          }`}
                          title="Configurar chave de acesso / token deste servidor MCP"
                        >
                          <Key className="w-3 h-3" />
                          <span>{isAuth ? 'Trocar Token' : 'Autenticar'}</span>
                        </button>
                      )}

                      {confirmRemove === server.name ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            data-testid={`mcp-remove-confirm-${server.name}`}
                            onClick={() => handleRemoveServer(server.name)}
                            disabled={removing === server.name}
                            className="btn btn-xs btn-error text-[11px]"
                          >
                            {removing === server.name ? <RotateCw className="w-3 h-3 animate-spin" /> : 'Confirmar'}
                          </button>
                          <button
                            type="button"
                            data-testid={`mcp-remove-cancel-${server.name}`}
                            onClick={() => setConfirmRemove(null)}
                            disabled={removing === server.name}
                            className="btn btn-xs btn-ghost text-[11px]"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          data-testid={`mcp-remove-${server.name}`}
                          onClick={() => setConfirmRemove(server.name)}
                          className="btn btn-ghost btn-xs btn-circle text-base-content/50 hover:text-error"
                          title={`Remover servidor MCP ${server.name}`}
                          aria-label={`Remover servidor MCP ${server.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <span className={`text-[11px] font-medium flex items-center gap-1 ${isError ? 'text-error' : isEnabled ? 'text-success' : 'text-base-content/40'}`}>
                        {isError ? <AlertCircle className="w-3 h-3" /> : isEnabled ? <CheckCircle className="w-3 h-3" /> : <PowerOff className="w-3 h-3" />}
                        {isError ? 'Erro' : isEnabled ? 'Ativo' : 'Desativado'}
                      </span>
                      <input
                        data-testid={`mcp-toggle-${server.name}`}
                        type="checkbox"
                        checked={isEnabled || isError}
                        disabled={toggling === server.name}
                        onChange={() => handleToggle(server)}
                        className="toggle toggle-primary toggle-sm"
                        title={isEnabled || isError ? "Desabilitar servidor" : "Habilitar servidor"}
                      />
                    </div>
                  </div>

                  {/* Alerta de Erro do Servidor (ex: executável ausente) */}
                  {server.error && (
                    <div
                      data-testid={`mcp-server-error-${server.name}`}
                      className="mb-2 px-2.5 py-1.5 rounded-lg bg-error/10 border border-error/30 text-error text-[11px] flex items-center gap-1.5"
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{server.error}</span>
                    </div>
                  )}

                  {/* Comando ou URL */}
                  {server.commandOrUrl && (
                    <div className="bg-base-100 p-2 rounded-lg font-mono text-[11px] text-base-content/80 overflow-x-auto flex items-center justify-between gap-2 border border-base-300/60">
                      <span className="truncate">{server.commandOrUrl}</span>
                      {server.commandOrUrl.startsWith('http') && (
                        <a
                          href={server.commandOrUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary hover:underline shrink-0"
                          title="Abrir URL"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Rodapé Informativo */}
        <div className="pt-3 border-t border-base-300 flex items-center justify-between text-xs text-base-content/60">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            <span>Ferramentas expostas automaticamente via CLI e Language Server</span>
          </div>
          <button onClick={onClose} className="btn btn-sm btn-ghost">
            Fechar
          </button>
        </div>

      </div>
    </div>
  );
};
