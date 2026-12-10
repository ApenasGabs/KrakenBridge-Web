import React, { useState, useEffect, useCallback, useRef } from 'react';
import type { QuotaStats, QuotaGroup, MultiAccountQuotaOverview } from '../../types';
import { api } from '../../services/api';
import { 
  Info, 
  X, 
  Minimize2, 
  Maximize2, 
  RotateCw, 
  SlidersHorizontal, 
  Check, 
  ChevronDown, 
  ChevronUp,
  Droplets,
  Users
} from 'lucide-react';
import { formatWaterLiters, useWaterMetrics } from '../../utils/waterConsumption';
import { useViewport } from '../../hooks/useViewport';

interface QuotaBubbleProps {
  isVisible: boolean;
  onClose: () => void;
  lastTurnTokens?: number;
  onStatsChange?: (stats: QuotaStats) => void;
}

// Anel circular SVG estilizado exatamente como o indicador oficial do Antigravity
const QuotaGauge: React.FC<{ percent: number; size?: number; strokeWidth?: number }> = ({
  percent,
  size = 28,
  strokeWidth = 3.5
}) => {
  const safePercent = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (safePercent / 100) * circumference;

  return (
    <svg width={size} height={size} className="transform -rotate-90 shrink-0">
      {/* Trilha de fundo escura */}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke="#262b32"
        strokeWidth={strokeWidth}
        fill="transparent"
      />
      {/* Arco de progresso verde Antigravity */}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke="#22c55e"
        strokeWidth={strokeWidth}
        strokeDasharray={circumference}
        strokeDashoffset={strokeDashoffset}
        strokeLinecap="round"
        fill="transparent"
        className="transition-all duration-500 ease-out"
      />
    </svg>
  );
};

export const QuotaBubble: React.FC<QuotaBubbleProps> = ({
  isVisible,
  onClose,
  lastTurnTokens,
  onStatsChange
}) => {
  const { isDesktop } = useViewport();
  const [stats, setStats] = useState<QuotaStats | null>(null);
  const [showWaterMetrics] = useWaterMetrics();
  // Em viewports < 1024px (mobile/tablet) inicia recolhido para não obstruir a área principal.
  // No desktop o estado recolhido padrão fica no header (showQuotaBubble=false); ao abrir, exibe expandido.
  const [isExpanded, setIsExpanded] = useState<boolean>(
    () => typeof window === 'undefined' || window.innerWidth >= 1024
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [showConfig, setShowConfig] = useState<boolean>(false);
  const [showTokensDetail, setShowTokensDetail] = useState<boolean>(false);
  const [overview, setOverview] = useState<MultiAccountQuotaOverview | null>(null);
  const [showAccountsDetail, setShowAccountsDetail] = useState<boolean>(true);

  // Estados locais para calibração rápida
  const [geminiWeekly, setGeminiWeekly] = useState<number>(57);
  const [gemini5h, setGemini5h] = useState<number>(85);
  const [claudeWeekly, setClaudeWeekly] = useState<number>(100);
  const [claude5h, setClaude5h] = useState<number>(100);
  const [savingSync, setSavingSync] = useState<boolean>(false);
  const onStatsChangeRef = useRef(onStatsChange);

  useEffect(() => {
    onStatsChangeRef.current = onStatsChange;
  }, [onStatsChange]);

  const fetchStats = useCallback(async () => {
    try {
      setLoading(true);
      const [statsRes, overviewRes] = await Promise.allSettled([
        api.getQuotaStats(),
        api.getMultiAccountQuotaOverview(false)
      ]);
      if (statsRes.status === 'fulfilled') {
        const data = statsRes.value;
        setStats(data);
        onStatsChangeRef.current?.(data);
        if (data?.gemini) {
          setGeminiWeekly(data.gemini.weekly.remaining);
          setGemini5h(data.gemini.fiveHour.remaining);
        }
        if (data?.claudeGpt) {
          setClaudeWeekly(data.claudeGpt.weekly.remaining);
          setClaude5h(data.claudeGpt.fiveHour.remaining);
        }
      }
      if (overviewRes.status === 'fulfilled') {
        setOverview(overviewRes.value);
      }
    } catch (err) {
      console.warn('Erro ao carregar estatísticas de cota:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleLiveRefresh = async () => {
    try {
      setLoading(true);
      const [refreshRes, overviewRes] = await Promise.allSettled([
        api.refreshQuota(),
        api.getMultiAccountQuotaOverview(true)
      ]);
      if (refreshRes.status === 'fulfilled' && refreshRes.value?.stats) {
        const nextStats = refreshRes.value.stats;
        setStats(nextStats);
        onStatsChangeRef.current?.(nextStats);
        if (nextStats.gemini) {
          setGeminiWeekly(nextStats.gemini.weekly.remaining);
          setGemini5h(nextStats.gemini.fiveHour.remaining);
        }
        if (nextStats.claudeGpt) {
          setClaudeWeekly(nextStats.claudeGpt.weekly.remaining);
          setClaude5h(nextStats.claudeGpt.fiveHour.remaining);
        }
      }
      if (overviewRes.status === 'fulfilled') {
        setOverview(overviewRes.value);
      }
    } catch (err) {
      console.warn('Falha ao atualizar cota ao vivo:', err);
      await fetchStats();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isVisible) {
      fetchStats();
      const interval = setInterval(fetchStats, 30000);
      return () => clearInterval(interval);
    }
  }, [isVisible, fetchStats, lastTurnTokens]);

  const handleSaveSync = async () => {
    try {
      setSavingSync(true);
      const res = await api.syncQuota({
        gemini: {
          weeklyRemaining: geminiWeekly,
          fiveHourRemaining: gemini5h
        },
        claudeGpt: {
          weeklyRemaining: claudeWeekly,
          fiveHourRemaining: claude5h
        }
      });
      if (res?.stats) {
        setStats(res.stats);
        onStatsChangeRef.current?.(res.stats);
      }
      setShowConfig(false);
    } catch (err) {
      console.error('Falha ao sincronizar cota:', err);
    } finally {
      setSavingSync(false);
    }
  };

  if (!isVisible) return null;

  // Valores reais obtidos ou fallback idêntico aos dados reais da conta do usuário
  const geminiData = stats?.gemini || {
    title: 'Gemini Models',
    weekly: {
      remaining: 57,
      message: 'You have used some of your weekly limit, it will fully refresh in 1 day, 23 hours.'
    },
    fiveHour: {
      remaining: 85,
      message: 'You have used some of your 5-hour limit, it will fully refresh in 4 hours, 32 minutes.'
    }
  };

  const claudeGptData = stats?.claudeGpt || {
    title: 'Claude and GPT models',
    weekly: {
      remaining: 100,
      message: null
    },
    fiveHour: {
      remaining: 100,
      message: null
    }
  };

  // Grupos dinâmicos retornados pela API oficial (/usage) com fallback idêntico aos dados reais da conta
  const displayGroups: QuotaGroup[] = (stats?.groups && stats.groups.length > 0)
    ? stats.groups
    : [
        {
          name: geminiData.title || 'Gemini Models',
          description: 'Limites de cota para Gemini 3.8 Flash, 3.7 Flash, 3.1 Pro e variantes',
          buckets: [
            {
              name: 'Weekly Limit Remaining',
              remaining: geminiData.weekly.remaining,
              message: geminiData.weekly.message
            },
            {
              name: 'Five Hour Limit Remaining',
              remaining: geminiData.fiveHour.remaining,
              message: geminiData.fiveHour.message
            }
          ]
        },
        {
          name: claudeGptData.title || 'Claude and GPT models',
          description: 'Limites de cota para modelos Claude Sonnet/Opus e GPT-OSS',
          buckets: [
            {
              name: 'Weekly Limit Remaining',
              remaining: claudeGptData.weekly.remaining,
              message: claudeGptData.weekly.message
            },
            {
              name: 'Five Hour Limit Remaining',
              remaining: claudeGptData.fiveHour.remaining,
              message: claudeGptData.fiveHour.message
            }
          ]
        }
      ];

  // Modo Balão Minimizado (Pílula Flutuante — apenas Desktop >= 1024px)
  if (isDesktop && !isExpanded) {
    const firstGroup = displayGroups[0];
    const fiveHourBucket = firstGroup?.buckets.find(b => b.name.toLowerCase().includes('five') || b.name.toLowerCase().includes('5h')) || firstGroup?.buckets[0];
    const weeklyBucket = firstGroup?.buckets.find(b => b.name.toLowerCase().includes('week') || b.name.toLowerCase().includes('7d')) || firstGroup?.buckets[1];

    return (
      <div 
        data-testid="quota-bubble-minimized"
        onClick={() => setIsExpanded(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsExpanded(true);
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Expandir cotas Antigravity"
        className="fixed bottom-4 sm:bottom-6 right-3 sm:right-6 z-20 flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2 sm:py-2.5 rounded-full bg-base-100 border border-base-300 shadow-lg cursor-pointer hover:border-primary/50 hover:scale-105 transition-all text-xs font-sans group select-none max-w-[calc(100vw-1.5rem)]"
        title="Clique para expandir as cotas oficiais Antigravity"
      >
        {fiveHourBucket && (
          <span className="flex items-center gap-1.5 font-medium text-base-content/90">
            <QuotaGauge percent={fiveHourBucket.remaining} size={18} strokeWidth={3} />
            <span>Gemini 5h: <b className="text-base-content">{fiveHourBucket.remaining}%</b></span>
          </span>
        )}
        {fiveHourBucket && weeklyBucket && <span className="text-base-content/40">|</span>}
        {weeklyBucket && (
          <span className="flex items-center gap-1.5 font-medium text-base-content/70">
            <QuotaGauge percent={weeklyBucket.remaining} size={18} strokeWidth={3} />
            <span>7d: <b className="text-base-content">{weeklyBucket.remaining}%</b></span>
          </span>
        )}
        <Maximize2 className="w-3.5 h-3.5 text-base-content/60 group-hover:text-base-content transition-colors ml-0.5" />
        <button
          data-testid="quota-bubble-minimized-close"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className="min-h-8 min-w-8 p-1 flex items-center justify-center rounded-full text-base-content/70 hover:text-error hover:bg-base-200 transition-colors ml-0.5"
          title="Fechar balão"
          aria-label="Fechar balão"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  // Modo Balão Expandido (Desktop flutuante ou Sheet Modal em Mobile/Tablet < 1024px)
  const cardContent = (
    <div
      className={
        !isDesktop
          ? 'w-full max-w-md max-h-[80dvh] overflow-y-auto rounded-2xl bg-base-100 border border-base-300 shadow-lg p-4 text-xs font-sans text-base-content select-none animate-in fade-in slide-in-from-top-3 duration-200'
          : 'fixed bottom-4 sm:bottom-6 right-3 sm:right-6 left-3 sm:left-auto z-20 sm:w-96 max-w-full sm:max-w-[calc(100vw-2.5rem)] max-h-[85vh] overflow-y-auto rounded-2xl bg-base-100 border border-base-300 shadow-lg p-3.5 sm:p-4 text-xs font-sans text-base-content select-none animate-in fade-in slide-in-from-bottom-3 duration-200'
      }
      data-testid="quota-bubble"
      onClick={(e) => e.stopPropagation()}
    >
      
      {/* Barra de controle discreta no topo */}
      <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-base-300">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-success animate-pulse"></span>
          <span className="text-xs font-semibold tracking-wide text-base-content/90">
            Antigravity Quotas
          </span>
          {stats?.source === 'official_google' && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-success/15 text-success border border-success/30 font-medium">
              Google Oficial
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button 
            data-testid="quota-ajustar-calibrar-valores-manualmente"
            onClick={() => setShowConfig(!showConfig)}
            className={`min-h-11 min-w-11 lg:min-h-7 lg:min-w-7 p-2 lg:p-1 flex items-center justify-center rounded-md transition-colors ${showConfig ? 'bg-base-200 text-base-content' : 'text-base-content/70 hover:text-base-content hover:bg-base-200'}`}
            title="Ajustar / Calibrar valores manualmente"
            aria-label="Ajustar / Calibrar valores manualmente"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
          <button 
            data-testid="quota-consultar-cota-oficial-do-google-agora"
            onClick={handleLiveRefresh}
            className={`min-h-11 min-w-11 lg:min-h-7 lg:min-w-7 p-2 lg:p-1 flex items-center justify-center rounded-md text-base-content/70 hover:text-base-content hover:bg-base-200 transition-colors ${loading ? 'animate-spin' : ''}`}
            title="Consultar cota oficial do Google agora"
            aria-label="Consultar cota oficial do Google agora"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          {isDesktop && (
            <button 
              data-testid="quota-minimizar-balao"
              onClick={() => setIsExpanded(false)}
              className="min-h-11 min-w-11 lg:min-h-7 lg:min-w-7 p-2 lg:p-1 flex items-center justify-center rounded-md text-base-content/70 hover:text-base-content hover:bg-base-200 transition-colors"
              title="Minimizar balão"
              aria-label="Minimizar balão"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button 
            data-testid="quota-bubble-close"
            onClick={onClose}
            className="min-h-11 min-w-11 lg:min-h-7 lg:min-w-7 p-2 lg:p-1 flex items-center justify-center rounded-md text-base-content/70 hover:text-error hover:bg-base-200 transition-colors"
            title="Fechar balão"
            aria-label="Fechar balão"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Painel opcional de Calibração / Sincronização */}
      {showConfig && (
        <div className="mb-3.5 p-3 rounded-xl bg-base-200 border border-base-300 space-y-2.5 animate-in fade-in duration-150">
          <div className="text-[11px] font-semibold text-base-content/90 flex items-center justify-between">
            <span>Calibrar Valores da Conta</span>
            <span className="text-[10px] text-base-content/60">Espelhar com Antigravity</span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <label className="block text-base-content/70 text-[10px] mb-1">Gemini Semanal (%)</label>
              <input 
                data-testid="quota-gemini-semanal"
                type="number" 
                min="0" 
                max="100" 
                value={geminiWeekly}
                aria-label="Gemini Semanal (%)"
                onChange={(e) => setGeminiWeekly(Number(e.target.value))}
                className="w-full bg-base-200 border border-base-300 rounded px-2 py-1 text-base-content text-xs font-mono focus:outline-none focus:border-success"
              />
            </div>
            <div>
              <label className="block text-base-content/70 text-[10px] mb-1">Gemini 5 Horas (%)</label>
              <input 
                data-testid="quota-gemini-5-horas"
                type="number" 
                min="0" 
                max="100" 
                value={gemini5h}
                aria-label="Gemini 5 Horas (%)"
                onChange={(e) => setGemini5h(Number(e.target.value))}
                className="w-full bg-base-200 border border-base-300 rounded px-2 py-1 text-base-content text-xs font-mono focus:outline-none focus:border-success"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div>
              <label className="block text-base-content/70 text-[10px] mb-1">Claude/GPT Semanal (%)</label>
              <input 
                data-testid="quota-claude-gpt-semanal"
                type="number" 
                min="0" 
                max="100" 
                value={claudeWeekly}
                aria-label="Claude/GPT Semanal (%)"
                onChange={(e) => setClaudeWeekly(Number(e.target.value))}
                className="w-full bg-base-200 border border-base-300 rounded px-2 py-1 text-base-content text-xs font-mono focus:outline-none focus:border-success"
              />
            </div>
            <div>
              <label className="block text-base-content/70 text-[10px] mb-1">Claude/GPT 5 Horas (%)</label>
              <input 
                data-testid="quota-claude-gpt-5-horas"
                type="number" 
                min="0" 
                max="100" 
                value={claude5h}
                aria-label="Claude/GPT 5 Horas (%)"
                onChange={(e) => setClaude5h(Number(e.target.value))}
                className="w-full bg-base-200 border border-base-300 rounded px-2 py-1 text-base-content text-xs font-mono focus:outline-none focus:border-success"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button 
              data-testid="quota-config-cancel"
              onClick={() => setShowConfig(false)}
              className="px-2 py-1 text-[11px] rounded text-base-content/70 hover:text-base-content"
            >
              Cancelar
            </button>
            <button 
              data-testid="quota-config-save"
              onClick={handleSaveSync}
              disabled={savingSync}
              className="px-2.5 py-1 text-[11px] rounded bg-success hover:bg-success/90 text-success-content font-medium flex items-center gap-1"
            >
              <Check className="w-3 h-3" />
              Salvar
            </button>
          </div>
        </div>
      )}

      {/* Grupos Dinâmicos de Cota (Gemini Models, Claude and GPT models, Gemini 4 Argon, etc.) */}
      <div className="space-y-4 mb-4">
        {displayGroups.map((group, gIdx) => (
          <div key={group.name || gIdx}>
            {/* Título do Grupo com Ícone de Informação */}
            <div className="flex items-center gap-1.5 mb-2 px-0.5">
              <span className="text-[13px] font-medium text-base-content">
                {group.name}
              </span>
              {group.description && (
                <div 
                  className="tooltip tooltip-right text-base-content/60 hover:text-base-content/80 cursor-help"
                  data-tip={group.description}
                >
                  <Info className="w-3.5 h-3.5" />
                </div>
              )}
            </div>

            {/* Card Agrupado */}
            <div className="rounded-xl bg-base-200 border border-base-300 overflow-hidden shadow-sm">
              {group.buckets.map((bucket, bIdx) => (
                <React.Fragment key={bucket.name || bIdx}>
                  {bIdx > 0 && <div className="border-t border-base-300" />}
                  <div className="p-3.5 flex items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0 pr-2">
                      <div className="text-[13px] text-base-content font-normal leading-tight">
                        {bucket.name}
                      </div>
                      {bucket.message && (
                        <div className="text-[11px] text-base-content/70 leading-normal">
                          {bucket.message}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-[14px] font-semibold text-base-content font-sans">
                        {bucket.remaining}%
                      </span>
                      <QuotaGauge percent={bucket.remaining} size={28} strokeWidth={3.5} />
                    </div>
                  </div>
                </React.Fragment>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Contas Logadas (AGY + Claude Code) com Cache Auto-Atualizável */}
      {overview && overview.accounts.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-base-300" data-testid="quota-multi-account-section">
          <button
            data-testid="quota-toggle-accounts-detail"
            onClick={() => setShowAccountsDetail(!showAccountsDetail)}
            className="w-full flex items-center justify-between text-[11px] text-base-content/90 hover:text-base-content transition-colors py-0.5"
          >
            <span className="flex items-center gap-1.5 font-medium">
              <Users className="w-3.5 h-3.5 text-success shrink-0" />
              <span>Contas Logadas ({overview.accounts.length})</span>
            </span>
            {showAccountsDetail ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {showAccountsDetail && (
            <div className="mt-2 space-y-2 max-h-48 overflow-y-auto pr-1">
              {overview.accounts.map((acc) => {
                const isClaude = acc.engine === 'claude';
                const claudeBuckets = acc.groups?.[0]?.buckets || [];
                return (
                  <div
                    key={`${acc.engine || 'agy'}:${acc.email}`}
                    className="p-2 rounded-lg bg-base-200 border border-base-300 text-[11px] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wide shrink-0 ${
                            isClaude
                              ? 'bg-warning/15 text-warning border border-warning/30'
                              : 'bg-info/15 text-info border border-info/30'
                          }`}
                        >
                          {isClaude ? 'Claude' : 'AGY'}
                        </span>
                        <span className="truncate text-base-content font-medium" title={acc.email}>
                          {acc.email}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {acc.planTier && (
                          <span className="px-1.5 py-0.5 rounded bg-base-200 text-base-content/90 text-[9px] uppercase">
                            {acc.planTier}
                          </span>
                        )}
                        {acc.isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-success/15 text-success text-[9px] font-semibold">
                            Ativa
                          </span>
                        )}
                      </div>
                    </div>

                    {isClaude ? (
                      claudeBuckets.length > 0 ? (
                        <div className="flex items-center gap-3 text-[10px] text-base-content/70">
                          {claudeBuckets.map((b) => (
                            <span key={b.name}>
                              {b.window === '5h' ? '5h' : '7d'}: <b className="text-base-content">{b.remaining}%</b>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[10px] text-base-content/70 truncate">
                          {acc.groups?.[0]?.description || 'Autenticado'}
                        </div>
                      )
                    ) : (
                      <div className="flex items-center gap-3 text-[10px] text-base-content/70">
                        <span>Gemini: <b className="text-base-content">{acc.modelSummary.gemini.remaining}%</b></span>
                        <span>Claude/GPT: <b className="text-base-content">{acc.modelSummary.claudeGpt.remaining}%</b></span>
                        <span>Argon: <b className="text-base-content">{acc.modelSummary.geminiArgon.remaining}%</b></span>
                      </div>
                    )}
                  </div>
                );
              })}

              {overview.cacheMeta && (
                <div className="flex items-center justify-between text-[10px] text-base-content/60 px-0.5 pt-0.5">
                  <span>
                    Cache: {overview.cacheMeta.lastRefreshedAt
                      ? new Date(overview.cacheMeta.lastRefreshedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : 'inicializando'}
                  </span>
                  <span>
                    Auto-refresh: {Math.round(overview.cacheMeta.refreshIntervalMs / 60000)}m
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Detalhes de Tokens / Água consumidos (Opcional colapsável) */}
      {stats?.tokens && stats.tokens.recentTurns.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-base-300">
          <button 
            data-testid="quota-toggle-tokens-detail"
            onClick={() => setShowTokensDetail(!showTokensDetail)}
            className="w-full flex items-center justify-between text-[11px] text-base-content/70 hover:text-base-content transition-colors py-0.5"
          >
            <span className="flex items-center gap-1.5">
              {showWaterMetrics && <Droplets className="w-3.5 h-3.5 text-info shrink-0" />}
              <span>
                {showWaterMetrics
                  ? `Ver consumo de água por turnos (${stats.tokens.recentTurns.length})`
                  : `Ver consumo por turnos (${stats.tokens.recentTurns.length})`}
              </span>
            </span>
            {showTokensDetail ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {showTokensDetail && (
            <div className="mt-2 space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {stats.tokens.recentTurns.slice(0, 5).map((turn) => (
                <div key={turn.id} className="flex items-center justify-between text-[10px] bg-base-200 px-2 py-1 rounded border border-base-300">
                  <span className="truncate max-w-[170px] text-base-content/90 font-mono">{turn.model}</span>
                  <span className={`${showWaterMetrics ? 'text-info font-bold' : 'text-success font-medium'} font-mono`}>
                    {showWaterMetrics
                      ? `+${formatWaterLiters(turn.total_tokens, true)}`
                      : `+${turn.total_tokens.toLocaleString()} tok`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

    </div>
  );

  if (!isDesktop) {
    return (
      <div
        data-testid="quota-mobile-backdrop"
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-start justify-center p-3 pt-16 bg-black/50 backdrop-blur-xs"
      >
        {cardContent}
      </div>
    );
  }

  return cardContent;
};
