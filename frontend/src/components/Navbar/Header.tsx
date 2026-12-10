import type { AuthStatus, SessionUsage } from '../../types';
import ThemeSelector from '../ThemeSelector/ThemeSelector';
import { 
  Bot, 
  Code2, 
  Menu, 
  SlidersHorizontal, 
  Coins, 
  KeyRound, 
  CheckCircle2, 
  AlertCircle,
  Boxes,
  Activity,
  MoreVertical,
  Palette,
  Compass,
  Database,
  Bell,
  Sparkles,
  GitBranch,
  Droplets,
  Building2,
  ExternalLink,
  Monitor
} from 'lucide-react';
import { formatWaterLiters, useWaterMetrics } from '../../utils/waterConsumption';
import { useViewport } from '../../hooks/useViewport';

interface HeaderProps {
  activeTab: 'status' | 'whatsnext' | 'chat' | 'ide' | 'memory' | 'office';
  onTabChange: (tab: 'status' | 'whatsnext' | 'chat' | 'ide' | 'memory' | 'office') => void;
  onToggleSidebar: () => void;
  isOptionsOpen: boolean;
  onToggleOptions: () => void;
  authStatus: AuthStatus | null;
  onOpenAuth: () => void;
  sessionUsage: SessionUsage;
  currentModel: string;
  onToggleQuota?: () => void;
  quotaFiveHourPercent?: number | null;
  onOpenMcp?: () => void;
  mcpCount?: number;
  onOpenNotifications?: () => void;
  onOpenUpdate?: () => void;
  hasUpdate?: boolean;
  systemVersion?: string;
  codeServerPort?: number;
  workspaceDir?: string;
  isBrowserLiveOpen?: boolean;
  browserLiveCount?: number;
  onToggleBrowserLive?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  onToggleSidebar,
  isOptionsOpen,
  onToggleOptions,
  authStatus,
  onOpenAuth,
  sessionUsage,
  currentModel,
  onToggleQuota,
  quotaFiveHourPercent,
  onOpenMcp,
  mcpCount,
  onOpenNotifications,
  onOpenUpdate,
  hasUpdate,
  systemVersion,
  codeServerPort = 8089,
  workspaceDir = '/workspace',
  isBrowserLiveOpen = false,
  browserLiveCount = 0,
  onToggleBrowserLive
}) => {
  const [showWaterMetrics] = useWaterMetrics();
  const { isMobile, isDesktop } = useViewport();
  const isAuthOk = authStatus?.authenticated || authStatus?.isKeyValid;
  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
  const ideUrl = `http://${hostname}:${codeServerPort}/?folder=${encodeURIComponent(workspaceDir)}`;

  return (
    <header className="navbar bg-base-100 border-b border-base-300 px-1 sm:px-3 min-h-14 gap-0.5 sm:gap-2 z-20">
      {/* Lado Esquerdo: Toggle Sidebar + Marca */}
      <div className="flex items-center gap-0.5 sm:gap-2 shrink-0 min-w-0">
        <button
          data-testid="header-alternar-historico-de-conversas"
          onClick={onToggleSidebar}
          className="btn btn-ghost btn-sm btn-square max-lg:min-h-11 max-lg:min-w-11 shrink-0"
          title="Alternar histórico"
          aria-label="Alternar histórico de conversas"
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <img
            src="./kraken-symbol.png"
            alt="Kraken Logo"
            className="w-7 h-7 rounded-lg object-contain shadow-sm"
          />
          <div className="hidden 2xl:block">
            <h1 className="text-sm font-bold tracking-tight text-base-content leading-none">
              KrakenBridge
            </h1>
            <span className="text-[10px] text-base-content/50 font-medium">
              Multi-Agent Studio
            </span>
          </div>
        </div>

        {/* Tabs Centrais (Tablet & Desktop >= 768px; no Mobile < 768px a navegação fica na BottomNav) */}
        {!isMobile && (
          <div className="hidden md:inline-flex items-center bg-base-200/80 rounded-lg p-0.5 ml-0.5 sm:ml-2 shrink-0">
          <button
            data-testid="tab-status"
            aria-label="Status"
            aria-current={activeTab === 'status' ? 'page' : undefined}
            onClick={() => onTabChange('status')}
            className={`max-lg:min-h-11 max-lg:min-w-11 px-1 sm:px-2 lg:px-2.5 py-1 text-xs rounded-md flex items-center justify-center gap-1 sm:gap-1.5 font-medium transition-all ${
              activeTab === 'status' 
                ? 'bg-primary text-primary-content shadow-sm' 
                : 'text-base-content/70 hover:text-base-content'
            }`}
            title="Status Operacional, Métricas de IA e Malha de Agentes"
          >
            <Activity className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden lg:inline">Status</span>
          </button>

          <button
            data-testid="tab-office"
            aria-label="Office"
            aria-current={activeTab === 'office' ? 'page' : undefined}
            onClick={() => onTabChange('office')}
            className={`max-lg:min-h-11 max-lg:min-w-11 px-1 sm:px-2 lg:px-2.5 py-1 text-xs rounded-md flex items-center justify-center gap-1 sm:gap-1.5 font-medium transition-all ${
              activeTab === 'office' 
                ? 'bg-primary text-primary-content shadow-sm' 
                : 'text-base-content/70 hover:text-base-content'
            }`}
            title="Escritório Multi-Agente 2D (The Floor • PixiJS)"
          >
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden lg:inline">Office</span>
          </button>

          <button
            data-testid="tab-whatsnext"
            aria-label="What's Next"
            aria-current={activeTab === 'whatsnext' ? 'page' : undefined}
            onClick={() => onTabChange('whatsnext')}
            className={`max-lg:min-h-11 max-lg:min-w-11 px-1 sm:px-2 lg:px-2.5 py-1 text-xs rounded-md flex items-center justify-center gap-1 sm:gap-1.5 font-medium transition-all ${
              activeTab === 'whatsnext' 
                ? 'bg-primary text-primary-content shadow-sm' 
                : 'text-base-content/70 hover:text-base-content'
            }`}
            title="What's Next (Backlog de Issues) e Central de Revisão de PRs"
          >
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline">What's Next</span>
          </button>

          <button
            data-testid="tab-chat"
            aria-label="Chat"
            aria-current={activeTab === 'chat' ? 'page' : undefined}
            onClick={() => onTabChange('chat')}
            className={`max-lg:min-h-11 max-lg:min-w-11 px-1 sm:px-2 lg:px-2.5 py-1 text-xs rounded-md flex items-center justify-center gap-1 sm:gap-1.5 font-medium transition-all ${
              activeTab === 'chat' 
                ? 'bg-primary text-primary-content shadow-sm' 
                : 'text-base-content/70 hover:text-base-content'
            }`}
          >
            <Bot className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden lg:inline">Chat</span>
          </button>

          <button
            data-testid="tab-ide"
            aria-label="IDE"
            aria-current={activeTab === 'ide' ? 'page' : undefined}
            onClick={() => onTabChange('ide')}
            className={`max-lg:min-h-11 max-lg:min-w-11 px-1 sm:px-2 lg:px-2.5 py-1 text-xs rounded-md flex items-center justify-center gap-1 sm:gap-1.5 font-medium transition-all ${
              activeTab === 'ide' 
                ? 'bg-primary text-primary-content shadow-sm' 
                : 'text-base-content/70 hover:text-base-content'
            }`}
          >
            <Code2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden lg:inline">IDE</span>
          </button>

          <button
            data-testid="tab-memory"
            aria-label="Memória"
            aria-current={activeTab === 'memory' ? 'page' : undefined}
            onClick={() => onTabChange('memory')}
            className={`max-lg:min-h-11 max-lg:min-w-11 px-1 sm:px-2 lg:px-2.5 py-1 text-xs rounded-md flex items-center justify-center gap-1 sm:gap-1.5 font-medium transition-all ${
              activeTab === 'memory' 
                ? 'bg-primary text-primary-content shadow-sm' 
                : 'text-base-content/70 hover:text-base-content'
            }`}
            title="Memória de Longo Prazo, Wiki em Git e Handoffs (ai-memory)"
          >
            <Database className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden lg:inline">Memória</span>
          </button>
        </div>
        )}
      </div>

      <div className="flex-1 min-w-0" />

      {/* Lado Direito Desktop (>= 1024px): Tokens + MCPs + Opções + Auth + Temas */}
      {isDesktop ? (
      <div className="hidden lg:flex items-center gap-1 lg:gap-1.5 shrink-0">
        {/* Painel de Tokens / Água Desktop */}
        <button
          type="button"
          data-testid="header-quota-btn"
          onClick={onToggleQuota}
          aria-label="Abrir painel de cotas e consumo"
          className="hidden xl:flex items-center gap-1.5 px-2 py-1 rounded-md bg-base-200 hover:bg-base-300 border border-base-300 text-xs shrink-0 cursor-pointer transition-colors"
          title={showWaterMetrics ? "Consumo de água estimado na sessão ativa (Clique para abrir balão de cotas)" : "Consumo de tokens na sessão ativa (Clique para abrir balão de cotas)"}
        >
          {showWaterMetrics ? (
            <Droplets className="w-3.5 h-3.5 text-info" />
          ) : (
            <Coins className="w-3.5 h-3.5 text-warning" />
          )}
          <span className={`font-mono font-medium ${showWaterMetrics ? 'text-info font-bold' : ''}`}>
            {showWaterMetrics
              ? formatWaterLiters(sessionUsage.sessionTotalTokens, true)
              : `${sessionUsage.sessionTotalTokens.toLocaleString()} tokens`}
          </span>
          <span className="hidden 2xl:inline text-base-content/40">|</span>
          <span className="hidden 2xl:inline text-[11px] text-base-content/60 truncate max-w-[80px] font-mono">
            {currentModel}
          </span>
        </button>

        {/* Painel de Tokens / Água Compacto */}
        <button
          type="button"
          data-testid="header-quota-btn-compact"
          onClick={onToggleQuota}
          aria-label="Abrir painel de cotas e consumo"
          className="flex xl:hidden items-center gap-1 px-2 py-1 rounded-md bg-base-200 hover:bg-base-300 border border-base-300 text-xs shrink-0 cursor-pointer transition-colors"
          title={showWaterMetrics ? "Consumo de água estimado na sessão ativa (Clique para abrir balão de cotas)" : "Consumo de tokens na sessão ativa (Clique para abrir balão de cotas)"}
        >
          {showWaterMetrics ? (
            <Droplets className="w-3.5 h-3.5 text-info" />
          ) : (
            <Coins className="w-3.5 h-3.5 text-warning" />
          )}
          <span className={`font-mono font-medium text-[11px] ${showWaterMetrics ? 'text-info font-bold' : ''}`}>
            {showWaterMetrics
              ? formatWaterLiters(sessionUsage.sessionTotalTokens, true)
              : sessionUsage.sessionTotalTokens.toLocaleString()}
          </span>
        </button>

        {/* Botão de Notificações / PWA */}
        <button
          data-testid="header-notifications-btn"
          onClick={onOpenNotifications}
          className="!hidden xl:!inline-flex btn btn-sm btn-ghost w-auto px-2 gap-1 text-xs text-base-content/70 hover:text-primary transition-colors"
          title="Configurar Notificações Móveis e PWA (Web Push)"
        >
          <Bell className="w-3.5 h-3.5 text-warning" />
          <span className="hidden 2xl:inline">Push</span>
        </button>

        {/* Botão de Versão & Atualizações */}
        <button
          data-testid="header-version-btn"
          onClick={onOpenUpdate}
          className={`!hidden xl:!inline-flex btn btn-sm btn-ghost w-auto px-2 gap-1 text-xs font-mono transition-colors ${
            hasUpdate 
              ? 'text-primary bg-primary/10 border border-primary/30 animate-pulse' 
              : 'text-base-content/70 hover:text-primary'
          }`}
          title={hasUpdate ? "Nova versão do Kraken disponível! Clique para atualizar." : `Versão do Kraken (${systemVersion || 'v1.11.0'})`}
        >
          {hasUpdate ? (
            <>
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              <span className="hidden 2xl:inline font-semibold">Update</span>
            </>
          ) : (
            <>
              <GitBranch className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">{systemVersion || 'v1.11.0'}</span>
            </>
          )}
        </button>

        {/* Botão de Visualização ao Vivo do Navegador (Browserless CDP) */}
        {onToggleBrowserLive && (
          <button
            data-testid="header-browser-live-btn"
            onClick={onToggleBrowserLive}
            className={`!hidden lg:!inline-flex btn btn-sm w-auto px-2 gap-1 text-xs transition-colors ${
              isBrowserLiveOpen
                ? 'btn-primary/15 text-primary bg-primary/10 border border-primary/30'
                : browserLiveCount > 0
                  ? 'btn-ghost text-error hover:bg-error/10 border border-error/30'
                  : 'btn-ghost text-base-content/70 hover:text-primary'
            }`}
            title={
              browserLiveCount > 0
                ? `Navegador ao vivo (${browserLiveCount} aba${browserLiveCount > 1 ? 's' : ''} ativa${browserLiveCount > 1 ? 's' : ''})`
                : 'Abrir visualização ao vivo do navegador do Kraken'
            }
          >
            <Monitor className={`w-3.5 h-3.5 ${browserLiveCount > 0 ? 'text-error' : 'text-info'}`} />
            <span className="hidden 2xl:inline">Browser</span>
            {browserLiveCount > 0 && (
              <span className="badge badge-xs badge-error font-mono gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                {browserLiveCount}
              </span>
            )}
          </button>
        )}

        {/* Botão de Servidores MCP */}
        <button
          data-testid="header-mcp-btn"
          onClick={onOpenMcp}
          className="!hidden lg:!inline-flex btn btn-sm btn-ghost w-auto px-2 gap-1 text-xs text-base-content/70 hover:text-primary transition-colors"
          title="Visualizar servidores MCP (Model Context Protocol)"
        >
          <Boxes className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden 2xl:inline">MCPs</span>
          {mcpCount !== undefined && mcpCount > 0 && (
            <span className="badge badge-xs badge-primary font-mono">{mcpCount}</span>
          )}
        </button>

        {/* Botão de Opções do CLI */}
        <button
          data-testid="header-options-btn"
          onClick={onToggleOptions}
          className={`!hidden lg:!inline-flex btn btn-sm btn-ghost w-auto px-2 gap-1 text-xs ${
            isOptionsOpen ? 'bg-base-200 text-primary' : 'text-base-content/70'
          }`}
          title="Parâmetros avançados do CLI"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="hidden 2xl:inline">Opções</span>
        </button>

        {/* Menu Suspenso de Ações Secundárias para Desktop estreito (1024px - 1279px) */}
        <div className="dropdown dropdown-end xl:!hidden">
          <div 
            tabIndex={0} 
            role="button"
            className="btn btn-ghost btn-xs btn-square h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer"
            title="Mais opções do Kraken"
            aria-label="Mais opções do Kraken"
          >
            <MoreVertical className="w-4 h-4" />
          </div>
          <ul 
            tabIndex={0} 
            className="dropdown-content menu z-50 p-2 shadow-2xl bg-base-100/98 backdrop-blur-md rounded-2xl w-56 border border-base-300 text-xs space-y-1 mt-2"
          >
            <li>
              <button 
                onClick={() => { onOpenMcp?.(); (document.activeElement as HTMLElement)?.blur(); }} 
                className="flex items-center justify-between py-2"
              >
                <span className="flex items-center gap-2">
                  <Boxes className="w-4 h-4 text-emerald-400" />
                  Servidores MCP
                </span>
                {mcpCount !== undefined && mcpCount > 0 && (
                  <span className="badge badge-xs badge-primary font-mono">{mcpCount}</span>
                )}
              </button>
            </li>
            <li>
              <button 
                onClick={() => { onOpenNotifications?.(); (document.activeElement as HTMLElement)?.blur(); }} 
                className="flex items-center gap-2 py-2"
              >
                <Bell className="w-4 h-4 text-warning" />
                Notificações & PWA
              </button>
            </li>
            <li>
              <button 
                onClick={() => { onOpenUpdate?.(); (document.activeElement as HTMLElement)?.blur(); }} 
                className="flex items-center justify-between py-2"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className={`w-4 h-4 ${hasUpdate ? 'text-primary animate-pulse' : 'text-base-content/60'}`} />
                  Versão & Updates
                </span>
                <span className={`badge badge-xs font-mono ${hasUpdate ? 'badge-primary' : 'badge-ghost'}`}>
                  {hasUpdate ? 'Update' : (systemVersion || 'v1.11.0')}
                </span>
              </button>
            </li>
            <li>
              <button 
                onClick={() => { onToggleOptions(); (document.activeElement as HTMLElement)?.blur(); }} 
                className="flex items-center gap-2 py-2"
              >
                <SlidersHorizontal className="w-4 h-4 text-primary" />
                Parâmetros do Agente
              </button>
            </li>
            <li>
              <button 
                onClick={() => { onToggleQuota?.(); (document.activeElement as HTMLElement)?.blur(); }} 
                className="flex items-center gap-2 py-2"
              >
                <Coins className="w-3.5 h-3.5 text-warning" />
                Painel de Cotas
              </button>
            </li>
          </ul>
        </div>

        {/* Botão de Autenticação / Contas */}
        <button
          data-testid="header-auth-btn"
          onClick={onOpenAuth}
          className={`btn btn-sm w-auto px-2 sm:px-2.5 gap-1.5 text-xs max-w-[180px] ${
            isAuthOk 
              ? 'btn-ghost text-success hover:bg-success/10' 
              : 'btn-outline btn-warning'
          }`}
          title="Gerenciar Contas Conectadas e Autenticação Google"
        >
          {authStatus?.picture ? (
            <img src={authStatus.picture} alt="" className="w-4 h-4 rounded-full inline shrink-0" />
          ) : (
            <KeyRound className="w-3.5 h-3.5 shrink-0" />
          )}
          {isAuthOk ? (
            <span className="hidden 2xl:inline-flex items-center gap-1 truncate font-mono text-[11px]">
              <CheckCircle2 className="w-3 h-3 inline text-success shrink-0" />
              <span className="truncate">{authStatus?.email ? authStatus.email.split('@')[0] : 'Conectado'}</span>
            </span>
          ) : (
            <span className="hidden 2xl:inline-flex items-center gap-1">
              <AlertCircle className="w-3 h-3 inline text-warning shrink-0" />
              Conectar
            </span>
          )}
        </button>

        {/* Seletor de Tema Desktop */}
        <div className="border-l border-base-300 pl-1 shrink-0">
          <ThemeSelector drawerId="theme-drawer" />
        </div>
      </div>
      ) : (
      /* Lado Direito Mobile & Tablet (< 1024px): Chip Cotas/Tokens + Tema + Auth + Menu Dropdown [...] */
      <div className="flex lg:hidden items-center gap-1 shrink-0">
        {onToggleBrowserLive && browserLiveCount > 0 && (
          <button
            data-testid="header-browser-live-chip-mobile"
            onClick={onToggleBrowserLive}
            aria-label="Abrir navegador ao vivo"
            className="btn btn-xs h-11 min-h-11 px-1.5 gap-1 rounded-lg border border-error/40 bg-error/10 text-error font-mono text-[11px]"
            title={`Navegador ao vivo (${browserLiveCount} aba${browserLiveCount > 1 ? 's' : ''})`}
          >
            <Monitor className="w-3.5 h-3.5 shrink-0" />
            <span className="w-1.5 h-1.5 rounded-full bg-error animate-pulse shrink-0" />
            <span>{browserLiveCount}</span>
          </button>
        )}

        {/* Chip Compacto de Cotas & Tokens / Água (evita sobreposição do balão no chat mobile) */}
        <button 
          data-testid={isMobile ? 'header-quota-chip-mobile' : 'header-quota-btn'}
          onClick={onToggleQuota}
          aria-label="Abrir painel de cotas e consumo"
          className="btn btn-ghost btn-xs px-1.5 sm:px-2 h-11 min-h-11 min-w-11 gap-1 font-mono text-[11px] rounded-lg border border-base-300/70 bg-base-200/70"
          title={showWaterMetrics ? "Ver cotas e telemetria de consumo hídrico" : "Ver cotas Antigravity e telemetria de tokens"}
        >
          {isMobile && quotaFiveHourPercent !== null && quotaFiveHourPercent !== undefined && (
            <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span>{quotaFiveHourPercent}%</span>
              <span className="text-base-content/30">|</span>
            </span>
          )}
          {showWaterMetrics ? (
            <Droplets className="w-3.5 h-3.5 text-info shrink-0" />
          ) : (
            <Coins className="w-3.5 h-3.5 text-warning shrink-0" />
          )}
          <span className={showWaterMetrics ? 'text-info font-bold' : ''}>
            {showWaterMetrics
              ? formatWaterLiters(sessionUsage.sessionTotalTokens, true)
              : (sessionUsage.sessionTotalTokens > 999 ? `${Math.round(sessionUsage.sessionTotalTokens / 1000)}k` : sessionUsage.sessionTotalTokens)}
          </span>
        </button>

        {/* Seletor de Tema compacto */}
        <ThemeSelector drawerId="theme-drawer-mobile" compact />

        {/* Botão de Conta / Auth Direto */}
        <button
          data-testid={isMobile ? 'header-auth-btn-mobile' : 'header-auth-btn'}
          onClick={onOpenAuth}
          aria-label="Gerenciar contas e autenticação"
          className={`btn btn-ghost btn-xs btn-square h-11 w-11 min-h-11 rounded-lg border transition-all ${
            isAuthOk 
              ? 'bg-success/10 border-success/30 text-success' 
              : 'border-warning/50 text-warning bg-warning/10'
          }`}
          title="Gerenciar Contas e Autenticação"
        >
          {authStatus?.picture ? (
            <img src={authStatus.picture} alt="" className="w-4 h-4 rounded-full shrink-0" />
          ) : (
            <KeyRound className="w-3.5 h-3.5 shrink-0" />
          )}
        </button>

        {/* Menu Suspenso de Mais Opções para Mobile */}
        <div className="dropdown dropdown-end">
          <div 
            tabIndex={0} 
            role="button"
            className="btn btn-ghost btn-xs btn-square h-11 w-11 min-h-11 rounded-lg flex items-center justify-center cursor-pointer"
            title="Mais opções"
            aria-label="Mais opções"
          >
            <MoreVertical className="w-4 h-4" />
          </div>
          <ul 
            tabIndex={0} 
            className="dropdown-content menu z-50 p-2 shadow-2xl bg-base-100/98 backdrop-blur-md rounded-2xl w-56 border border-base-300 text-xs space-y-1 mt-2"
          >
            <li>
              <button 
                onClick={() => { onOpenAuth(); (document.activeElement as HTMLElement)?.blur(); }} 
                className="flex items-center justify-between py-2.5 font-medium text-primary"
              >
                <span className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-warning" />
                  Trocar de Conta / Auth
                </span>
                {isAuthOk ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-warning" />
                )}
              </button>
            </li>
            {onToggleBrowserLive && (
              <li>
                <button
                  data-testid="header-browser-live-btn-mobile"
                  onClick={() => { onToggleBrowserLive(); (document.activeElement as HTMLElement)?.blur(); }}
                  className="flex items-center justify-between py-2"
                >
                  <span className="flex items-center gap-2">
                    <Monitor className={`w-4 h-4 ${browserLiveCount > 0 ? 'text-error' : 'text-info'}`} />
                    Navegador ao Vivo
                  </span>
                  {browserLiveCount > 0 && (
                    <span className="badge badge-xs badge-error font-mono">{browserLiveCount}</span>
                  )}
                </button>
              </li>
            )}
            <li>
              <button 
                onClick={() => { onOpenMcp?.(); (document.activeElement as HTMLElement)?.blur(); }} 
                className="flex items-center justify-between py-2"
              >
                <span className="flex items-center gap-2">
                  <Boxes className="w-4 h-4 text-emerald-400" />
                  Servidores MCP
                </span>
                {mcpCount !== undefined && mcpCount > 0 && (
                  <span className="badge badge-xs badge-primary font-mono">{mcpCount}</span>
                )}
              </button>
            </li>
            <li>
              <button 
                data-testid="header-notifications-btn-mobile"
                onClick={() => { onOpenNotifications?.(); (document.activeElement as HTMLElement)?.blur(); }} 
                className="flex items-center gap-2 py-2"
              >
                <Bell className="w-4 h-4 text-warning" />
                Notificações & PWA
              </button>
            </li>
            <li>
              <button 
                data-testid="header-version-btn-mobile"
                onClick={() => { onOpenUpdate?.(); (document.activeElement as HTMLElement)?.blur(); }} 
                className="flex items-center justify-between py-2"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className={`w-4 h-4 ${hasUpdate ? 'text-primary animate-pulse' : 'text-base-content/60'}`} />
                  Versão & Updates
                </span>
                <span className={`badge badge-xs font-mono ${hasUpdate ? 'badge-primary' : 'badge-ghost'}`}>
                  {hasUpdate ? 'Update' : (systemVersion || 'v1.11.0')}
                </span>
              </button>
            </li>
            <li>
              <button 
                onClick={() => { onToggleOptions(); (document.activeElement as HTMLElement)?.blur(); }} 
                className="flex items-center gap-2 py-2"
              >
                <SlidersHorizontal className="w-4 h-4 text-primary" />
                Parâmetros do Agente
              </button>
            </li>
            <li>
              <button 
                onClick={() => { onToggleQuota?.(); (document.activeElement as HTMLElement)?.blur(); }} 
                className="flex items-center gap-2 py-2"
              >
                <Coins className="w-3.5 h-3.5 text-warning" />
                Painel de Cotas
              </button>
            </li>
            <li>
              <label
                htmlFor="theme-drawer-mobile"
                onClick={() => (document.activeElement as HTMLElement)?.blur()}
                className="flex items-center gap-2 py-2 cursor-pointer"
              >
                <Palette className="w-4 h-4 text-secondary" />
                <span>Temas da Interface</span>
              </label>
            </li>
            {isMobile && (
              <li>
                <a
                  href={ideUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => (document.activeElement as HTMLElement)?.blur()}
                  className="flex items-center gap-2 py-2 text-primary"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Abrir VS Code em nova aba</span>
                </a>
              </li>
            )}
          </ul>
        </div>
      </div>
      )}
    </header>
  );
};
