import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import type { 
  ProjectOverview, 
  GithubIssueItem, 
  GithubPullRequestItem,
  GithubRepoInfo,
  BatchActionType,
  BatchItemDecision,
  BatchDispatchResult
} from '../../types';
import { api } from '../../services/api';
import {
  Compass,
  GitPullRequest,
  ExternalLink,
  CheckCircle2,
  RefreshCw,
  Search,
  Filter,
  Bot,
  AlertCircle,
  GitMerge,
  Check,
  Clock,
  User,
  FolderGit2,
  ChevronDown,
  ChevronUp,
  MessageSquarePlus,
  Send,
  Sparkles,
  Tag,
  X,
  XCircle,
  SlidersHorizontal,
  Globe,
  ListChecks,
  Edit3,
  Wand2,
  SearchCheck
} from 'lucide-react';

import { BatchActionBar } from './BatchActionBar';
import { BatchDispatchModal } from './BatchDispatchModal';

import {
  type WhatsNextCache,
  loadLocalCache,
  saveLocalCache,
  isCacheStale,
  REFRESH_INTERVAL_MS
} from '../../utils/whatsNextCache';
import { getLabelBadgeStyle, stripMarkdown } from '../../utils/issuePreview';

interface WhatsNextViewProps {
  onResolveIssue: (data: { conversationId: string; subproject: string; suggestedPrompt: string }) => void;
  onReviewPr: (data: { conversationId: string; subproject?: string; suggestedPrompt: string }) => void;
  onOpenConversation: (conversationId: string) => void;
}

const ISSUE_BATCH_ACTIONS: Array<{
  action: BatchActionType;
  label: string;
  active: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { action: 'refine', label: 'Refinar', active: 'bg-secondary text-secondary-content', Icon: Wand2 },
  { action: 'reevaluate', label: 'Reavaliar', active: 'bg-accent text-accent-content', Icon: SearchCheck },
  { action: 'delegate_paperclip', label: 'Paperclip', active: 'bg-primary text-primary-content', Icon: Send },
  { action: 'close', label: 'Fechar', active: 'bg-error text-error-content', Icon: XCircle }
];

// Monta a decisão padrão de um item (PR => OK/Aprovar; Issue => Refinar, pois "aprovar" não se aplica)
const buildDefaultDecision = (
  item: GithubPullRequestItem | GithubIssueItem,
  itemType: 'pr' | 'issue'
): BatchItemDecision => ({
  itemKey: `${item.repository?.nameWithOwner}#${item.number}`,
  itemType,
  repo: item.repository?.nameWithOwner || '',
  number: item.number,
  title: item.title,
  url: item.url,
  branch: (item as GithubPullRequestItem).headRefName,
  action: itemType === 'issue' ? 'refine' : 'approve',
  notes: '',
  body: itemType === 'issue' ? (item as GithubIssueItem).body : undefined,
  linkedConversationId: (item as GithubPullRequestItem).linkedConversation?.id
});

export const WhatsNextView: React.FC<WhatsNextViewProps> = ({
  onResolveIssue,
  onReviewPr,
  onOpenConversation
}) => {
  // Inicialização síncrona pelo cache local: visual imediato sem spinner bloqueante!
  const [cachedData] = useState<WhatsNextCache | null>(() => loadLocalCache());

  // Dados principais
  const [overview, setOverview] = useState<ProjectOverview | null>(cachedData?.overview || null);
  const [issues, setIssues] = useState<GithubIssueItem[]>(cachedData?.issues || []);
  const [prs, setPrs] = useState<GithubPullRequestItem[]>(cachedData?.prs || []);
  const [lastCacheTime, setLastCacheTime] = useState<number | null>(cachedData?.timestamp || null);

  // Estados de carregamento e erro
  const hasLocalData = !!(cachedData && ((cachedData.issues && cachedData.issues.length > 0) || (cachedData.prs && cachedData.prs.length > 0) || cachedData.overview));
  const [isLoading, setIsLoading] = useState(!hasLocalData);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Ref estável para saber se já temos dados carregados na tela
  const hasDataRef = useRef(hasLocalData);
  useEffect(() => {
    hasDataRef.current = issues.length > 0 || prs.length > 0 || !!overview;
  }, [issues.length, prs.length, overview]);

  // Navegação e Filtros
  const [activeSubTab, setActiveSubTab] = useState<'issues' | 'prs'>('issues');
  const [isFiltersOpen, setIsFiltersOpen] = useState<boolean>(false);
  const [selectedRepo, setSelectedRepo] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'local' | 'remote'>('all');
  const [authorFilter, setAuthorFilter] = useState<'all' | 'mine' | 'others'>('all');
  const [prStatusFilter, setPrStatusFilter] = useState<'all' | 'ready' | 'draft' | 'linked'>('all');
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'updated' | 'newest' | 'oldest' | 'number' | 'repo'>('updated');

  // Ações em Issues
  const [resolvingIssueNumber, setResolvingIssueNumber] = useState<number | null>(null);
  const [closingIssueKey, setClosingIssueKey] = useState<string | null>(null);
  const [confirmCloseIssueKey, setConfirmCloseIssueKey] = useState<string | null>(null);

  // Ações em PRs (usando prKey única: repo#number para evitar conflitos entre repositórios)
  const [actioningPrKey, setActioningPrKey] = useState<string | null>(null);
  const [confirmMergePrKey, setConfirmMergePrKey] = useState<string | null>(null);
  const [confirmClosePrKey, setConfirmClosePrKey] = useState<string | null>(null);
  const [expandedReviewPrKey, setExpandedReviewPrKey] = useState<string | null>(null);
  const [reviewComments, setReviewComments] = useState<Record<string, string>>({});
  const [submittingReviewPrKey, setSubmittingReviewPrKey] = useState<string | null>(null);

  // Feedback de ações
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Estados de Ação em Lote (Batch Triage & Delegation)
  const [isBatchMode, setIsBatchMode] = useState<boolean>(false);
  const [selectedItemKeys, setSelectedItemKeys] = useState<Set<string>>(new Set());
  const [batchDecisions, setBatchDecisions] = useState<Record<string, BatchItemDecision>>({});
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState<boolean>(false);
  const [isDispatching, setIsDispatching] = useState<boolean>(false);
  const [batchResult, setBatchResult] = useState<BatchDispatchResult | null>(null);

  // Carregar dados da visão
  const loadData = useCallback(async (force = false) => {
    if (force || hasDataRef.current) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      const [overviewData, issuesData, prsData] = await Promise.all([
        api.getGithubOverview(force),
        api.getGithubIssues(force),
        api.getGithubPrs(force)
      ]);

      const newIssues = issuesData?.issues || [];
      const newPrs = prsData?.prs || (prsData as any)?.pullRequests || [];

      if (overviewData) setOverview(overviewData);
      setIssues(newIssues);
      setPrs(newPrs);

      const now = Date.now();
      setLastCacheTime(now);

      saveLocalCache({
        overview: overviewData || null,
        issues: newIssues,
        prs: newPrs,
        timestamp: now
      });
    } catch (err) {
      console.error('Erro ao carregar dados do GitHub:', err);
      if (hasDataRef.current) {
        setActionFeedback({
          type: 'error',
          message: 'Não foi possível atualizar dados com o GitHub em segundo plano. Mantendo dados em cache.'
        });
      } else {
        setError((err as Error).message || 'Falha ao sincronizar com GitHub');
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const cache = loadLocalCache();
    const isStale = !cache || isCacheStale(cache.timestamp);

    // Se o cache local estiver ausente ou tiver mais de 5 minutos, sincroniza
    if (isStale) {
      loadData(false);
    }

    // Intervalo de revalidação periódica em segundo plano a cada 5 minutos
    const interval = setInterval(() => {
      loadData(false);
    }, REFRESH_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [loadData]);

  // Lista única de repositórios para o filtro
  const repoOptions = useMemo(() => {
    const repos = new Map<string, { label: string; isLocal: boolean }>();
    if (overview?.repositories) {
      overview.repositories.forEach((r: GithubRepoInfo) => {
        repos.set(r.ownerRepo, {
          label: `${r.ownerRepo} [Workspace]`,
          isLocal: true
        });
      });
    }
    issues.forEach(i => {
      const name = i.repository?.nameWithOwner;
      if (name && !repos.has(name)) {
        repos.set(name, {
          label: `${name}${i.isLocalWorkspace ? ' [Workspace]' : ''}`,
          isLocal: !!i.isLocalWorkspace
        });
      }
    });
    prs.forEach(p => {
      const name = p.repository?.nameWithOwner;
      if (name && !repos.has(name)) {
        repos.set(name, {
          label: `${name}${p.isLocalWorkspace ? ' [Workspace]' : ''}`,
          isLocal: !!p.isLocalWorkspace
        });
      }
    });
    return Array.from(repos.entries());
  }, [overview, issues, prs]);

  // Contadores de escopo
  const counts = useMemo(() => {
    const activeList = activeSubTab === 'issues' ? issues : prs;
    const local = activeList.filter(item => item.isLocalWorkspace).length;
    return {
      total: activeList.length,
      local,
      remote: activeList.length - local
    };
  }, [activeSubTab, issues, prs]);

  // Nuvem das etiquetas mais frequentes no resultado atual
  const availableLabels = useMemo(() => {
    const list = activeSubTab === 'issues' ? issues : prs;
    const labelCounts = new Map<string, { name: string; color: string; count: number }>();
    for (const item of list) {
      if (Array.isArray(item.labels)) {
        for (const l of item.labels) {
          if (!l.name) continue;
          const key = l.name.toLowerCase();
          const existing = labelCounts.get(key);
          if (existing) {
            existing.count += 1;
          } else {
            labelCounts.set(key, { name: l.name, color: l.color, count: 1 });
          }
        }
      }
    }
    return Array.from(labelCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [activeSubTab, issues, prs]);

  // Checa se algum filtro está ativo e conta quantos estão ativos
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedRepo !== 'all') count++;
    if (searchQuery.trim() !== '') count++;
    if (scopeFilter !== 'all') count++;
    if (authorFilter !== 'all') count++;
    if (prStatusFilter !== 'all') count++;
    if (selectedLabel !== null) count++;
    if (sortBy !== 'updated') count++;
    return count;
  }, [selectedRepo, searchQuery, scopeFilter, authorFilter, prStatusFilter, selectedLabel, sortBy]);

  const isAnyFilterActive = activeFilterCount > 0;

  // Limpar todos os filtros
  const handleClearFilters = useCallback(() => {
    setSelectedRepo('all');
    setSearchQuery('');
    setScopeFilter('all');
    setAuthorFilter('all');
    setPrStatusFilter('all');
    setSelectedLabel(null);
    setSortBy('updated');
  }, []);

  // Filtragem e Ordenação de Issues
  const filteredIssues = useMemo(() => {
    const currentLogin = overview?.authenticatedUser?.toLowerCase();

    const result = issues.filter(issue => {
      // 1. Repositório
      if (selectedRepo !== 'all' && 
          issue.repository?.nameWithOwner !== selectedRepo && 
          issue.subproject !== selectedRepo) {
        return false;
      }
      // 2. Escopo (Local vs Remoto)
      if (scopeFilter === 'local' && !issue.isLocalWorkspace) return false;
      if (scopeFilter === 'remote' && issue.isLocalWorkspace) return false;

      // 3. Autor
      const authorLogin = issue.author?.login?.toLowerCase() || '';
      if (authorFilter === 'mine' && currentLogin && authorLogin !== currentLogin) return false;
      if (authorFilter === 'others' && currentLogin && authorLogin === currentLogin) return false;

      // 4. Label
      if (selectedLabel) {
        const hasLabel = issue.labels?.some(l => l.name.toLowerCase() === selectedLabel.toLowerCase());
        if (!hasLabel) return false;
      }

      // 5. Busca textual
      const q = searchQuery.toLowerCase().trim();
      if (q) {
        const matchesQuery = 
          issue.title.toLowerCase().includes(q) ||
          issue.number.toString().includes(q) ||
          issue.repository?.nameWithOwner.toLowerCase().includes(q) ||
          (issue.author?.login && issue.author.login.toLowerCase().includes(q)) ||
          issue.labels?.some(l => l.name.toLowerCase().includes(q));
        if (!matchesQuery) return false;
      }

      return true;
    });

    // Ordenação
    result.sort((a, b) => {
      if (sortBy === 'newest') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      if (sortBy === 'oldest') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (sortBy === 'updated') return new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime();
      if (sortBy === 'number') return b.number - a.number;
      if (sortBy === 'repo') return (a.repository?.nameWithOwner || '').localeCompare(b.repository?.nameWithOwner || '');
      return 0;
    });

    return result;
  }, [issues, selectedRepo, scopeFilter, authorFilter, selectedLabel, searchQuery, sortBy, overview]);

  // Filtragem e Ordenação de PRs
  const filteredPrs = useMemo(() => {
    const currentLogin = overview?.authenticatedUser?.toLowerCase();

    const result = prs.filter(pr => {
      // 1. Repositório
      if (selectedRepo !== 'all' && 
          pr.repository?.nameWithOwner !== selectedRepo && 
          pr.subproject !== selectedRepo) {
        return false;
      }
      // 2. Escopo
      if (scopeFilter === 'local' && !pr.isLocalWorkspace) return false;
      if (scopeFilter === 'remote' && pr.isLocalWorkspace) return false;

      // 3. Autor
      const authorLogin = pr.author?.login?.toLowerCase() || '';
      if (authorFilter === 'mine' && currentLogin && authorLogin !== currentLogin) return false;
      if (authorFilter === 'others' && currentLogin && authorLogin === currentLogin) return false;

      // 4. Status de PR
      if (prStatusFilter === 'ready' && pr.isDraft) return false;
      if (prStatusFilter === 'draft' && !pr.isDraft) return false;
      if (prStatusFilter === 'linked' && !pr.linkedConversation) return false;

      // 5. Label
      if (selectedLabel) {
        const hasLabel = pr.labels?.some(l => l.name.toLowerCase() === selectedLabel.toLowerCase());
        if (!hasLabel) return false;
      }

      // 6. Busca textual
      const q = searchQuery.toLowerCase().trim();
      if (q) {
        const matchesQuery = 
          pr.title.toLowerCase().includes(q) ||
          pr.number.toString().includes(q) ||
          pr.repository?.nameWithOwner.toLowerCase().includes(q) ||
          (pr.headRefName && pr.headRefName.toLowerCase().includes(q)) ||
          (pr.author?.login && pr.author.login.toLowerCase().includes(q)) ||
          pr.labels?.some(l => l.name.toLowerCase().includes(q));
        if (!matchesQuery) return false;
      }

      return true;
    });

    // Ordenação
    result.sort((a, b) => {
      if (sortBy === 'newest') return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      if (sortBy === 'oldest') return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (sortBy === 'updated') return new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime();
      if (sortBy === 'number') return b.number - a.number;
      if (sortBy === 'repo') return (a.repository?.nameWithOwner || '').localeCompare(b.repository?.nameWithOwner || '');
      return 0;
    });

    return result;
  }, [prs, selectedRepo, scopeFilter, authorFilter, prStatusFilter, selectedLabel, searchQuery, sortBy, overview]);

  // Formatação de data amigável
  const formatDate = (dateString?: string) => {
    if (!dateString) return '';
    try {
      const date = new Date(dateString);
      const diffMs = Date.now() - date.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      if (diffDays === 0) return 'hoje';
      if (diffDays === 1) return 'ontem';
      if (diffDays < 30) return `há ${diffDays} dias`;
      return date.toLocaleDateString('pt-BR');
    } catch {
      return dateString;
    }
  };

  // Disparar Resolução de Issue
  const handleResolveIssue = async (issue: GithubIssueItem) => {
    setResolvingIssueNumber(issue.number);
    setActionFeedback(null);
    try {
      const res = await api.resolveGithubIssue({
        repo: issue.repository?.nameWithOwner || '',
        issueNumber: issue.number,
        title: issue.title,
        url: issue.url,
        body: issue.body,
        subproject: issue.subproject
      });

      if (res.success && res.conversationId) {
        setActionFeedback({
          type: 'success',
          message: `Sessão criada com sucesso para a Issue #${issue.number}! Iniciando no chat...`
        });
        onResolveIssue({
          conversationId: res.conversationId,
          subproject: res.subproject,
          suggestedPrompt: res.suggestedPrompt
        });
      }
    } catch (err) {
      console.error('Erro ao resolver issue:', err);
      setActionFeedback({
        type: 'error',
        message: (err as Error).message || 'Falha ao iniciar resolução da issue'
      });
    } finally {
      setResolvingIssueNumber(null);
    }
  };

  // Fechar Issue no GitHub
  const handleCloseIssue = async (issue: GithubIssueItem) => {
    const repo = issue.repository?.nameWithOwner;
    if (!repo) return;
    const issueKey = `${repo}#${issue.number}`;

    setClosingIssueKey(issueKey);
    setActionFeedback(null);
    try {
      const res = await api.closeGithubIssue(repo, issue.number);
      if (res.success) {
        setActionFeedback({
          type: 'success',
          message: `Issue #${issue.number} em ${repo} fechada com sucesso no GitHub!`
        });
        setConfirmCloseIssueKey(null);
        loadData(true);
      }
    } catch (err) {
      console.error('Erro ao fechar issue:', err);
      setActionFeedback({
        type: 'error',
        message: (err as Error).message || `Falha ao fechar Issue #${issue.number}`
      });
    } finally {
      setClosingIssueKey(null);
    }
  };

  // Disparar Ação no PR (Aprovar, Fazer Merge ou Fechar)
  const handlePrAction = async (pr: GithubPullRequestItem, action: 'approve' | 'merge' | 'close') => {
    const repo = pr.repository?.nameWithOwner;
    if (!repo) return;
    const prKey = `${repo}#${pr.number}`;

    setActioningPrKey(prKey);
    setActionFeedback(null);
    try {
      const res = await api.actionGithubPr(repo, pr.number, action, 'merge');
      if (res.success) {
        setActionFeedback({
          type: 'success',
          message: action === 'approve' 
            ? `PR #${pr.number} aprovada com sucesso no GitHub!` 
            : action === 'merge'
            ? `PR #${pr.number} mesclada com sucesso no GitHub!`
            : `PR #${pr.number} fechada com sucesso no GitHub!`
        });
        setConfirmMergePrKey(null);
        setConfirmClosePrKey(null);
        loadData(true);
      }
    } catch (err) {
      console.error(`Erro ao executar ${action} na PR:`, err);
      setActionFeedback({
        type: 'error',
        message: (err as Error).message || `Falha ao executar ação na PR #${pr.number}`
      });
    } finally {
      setActioningPrKey(null);
    }
  };

  // Submeter Revisão para Agente
  const handleSendReview = async (pr: GithubPullRequestItem) => {
    const repo = pr.repository?.nameWithOwner;
    if (!repo) return;
    const prKey = `${repo}#${pr.number}`;

    const comment = reviewComments[prKey]?.trim();
    if (!comment) return;

    setSubmittingReviewPrKey(prKey);
    setActionFeedback(null);

    try {
      const res = await api.reviewGithubPr({
        repo,
        prNumber: pr.number,
        prTitle: pr.title,
        prUrl: pr.url,
        branch: pr.headRefName,
        comment
      });

      if (res.success && res.conversationId) {
        setActionFeedback({
          type: 'success',
          message: res.isNewSession 
            ? `Nova sessão criada para revisar PR #${pr.number}! Abrindo chat...`
            : `Revisão direcionada para a conversa original da PR #${pr.number}!`
        });

        setReviewComments(prev => ({ ...prev, [prKey]: '' }));
        setExpandedReviewPrKey(null);

        onReviewPr({
          conversationId: res.conversationId,
          subproject: res.subproject,
          suggestedPrompt: res.suggestedPrompt
        });
      }
    } catch (err) {
      console.error('Erro ao enviar revisão:', err);
      setActionFeedback({
        type: 'error',
        message: (err as Error).message || 'Falha ao enviar revisão para o agente'
      });
    } finally {
      setSubmittingReviewPrKey(null);
    }
  };

  // Aprovar diretamente para o Kraken e abrir chat para merge/execução
  const handleApproveForKraken = async (pr: GithubPullRequestItem) => {
    const repo = pr.repository?.nameWithOwner;
    if (!repo) return;
    const prKey = `${repo}#${pr.number}`;

    setActioningPrKey(prKey);
    setActionFeedback(null);

    try {
      // 1. Tentar registrar aprovação ou comentário no GitHub
      await api.actionGithubPr(repo, pr.number, 'approve').catch(() => null);

      // 2. Despachar instrução de aprovação para o Kraken
      const res = await api.reviewGithubPr({
        repo,
        prNumber: pr.number,
        prTitle: pr.title,
        prUrl: pr.url,
        branch: pr.headRefName,
        comment: `O PR #${pr.number} está aprovado! Pode seguir com o merge e aplicar as alterações.`
      });

      if (res.success && res.conversationId) {
        setActionFeedback({
          type: 'success',
          message: `PR #${pr.number} aprovada para o Kraken! Abrindo sessão no chat para merge...`
        });

        onReviewPr({
          conversationId: res.conversationId,
          subproject: res.subproject,
          suggestedPrompt: res.suggestedPrompt
        });
      }
    } catch (err) {
      console.error('Erro ao aprovar para Kraken:', err);
      setActionFeedback({
        type: 'error',
        message: (err as Error).message || `Falha ao aprovar PR #${pr.number} para o Kraken`
      });
    } finally {
      setActioningPrKey(null);
    }
  };

  // =========================================================================
  // HANDLERS DE AÇÃO EM LOTE (BATCH TRIAGE & DELEGATION)                      
  // =========================================================================

  // Alternar modo de lote (mantém visual limpo quando desligado)
  const toggleBatchMode = useCallback(() => {
    setIsBatchMode(prev => {
      if (prev) {
        setSelectedItemKeys(new Set());
        setBatchDecisions({});
        setBatchResult(null);
      }
      return !prev;
    });
  }, []);

  // Selecionar ou desmarcar item (assume OK por padrão ao marcar)
  const handleToggleItemSelect = useCallback((
    item: GithubPullRequestItem | GithubIssueItem, 
    itemType: 'pr' | 'issue'
  ) => {
    const itemKey = `${item.repository?.nameWithOwner}#${item.number}`;
    setSelectedItemKeys(prev => {
      const next = new Set(prev);
      if (next.has(itemKey)) {
        next.delete(itemKey);
        setBatchDecisions(dec => {
          const updated = { ...dec };
          delete updated[itemKey];
          return updated;
        });
      } else {
        next.add(itemKey);
        setBatchDecisions(dec => ({
          ...dec,
          [itemKey]: buildDefaultDecision(item, itemType)
        }));
      }
      return next;
    });
  }, []);

  // Alterar ação de um item selecionado no lote
  const handleSetItemAction = useCallback((itemKey: string, action: BatchActionType) => {
    setBatchDecisions(prev => {
      if (!prev[itemKey]) return prev;
      return {
        ...prev,
        [itemKey]: {
          ...prev[itemKey],
          action
        }
      };
    });
  }, []);

  // Alterar as anotações do agente em um item
  const handleSetItemNotes = useCallback((itemKey: string, notes: string) => {
    setBatchDecisions(prev => {
      if (!prev[itemKey]) return prev;
      return {
        ...prev,
        [itemKey]: {
          ...prev[itemKey],
          notes
        }
      };
    });
  }, []);

  // Marcar todos os itens selecionados como OK / Aprovar
  const handleMarkAllAsOk = useCallback(() => {
    setBatchDecisions(prev => {
      const updated = { ...prev };
      for (const key of Object.keys(updated)) {
        if (updated[key].itemType !== 'pr') continue; // "OK" não se aplica a issues
        updated[key] = { ...updated[key], action: 'approve' };
      }
      return updated;
    });
  }, []);

  // Limpar toda a seleção
  const handleClearSelection = useCallback(() => {
    setSelectedItemKeys(new Set());
    setBatchDecisions({});
    setBatchResult(null);
  }, []);

  // Alternar seleção de todos os itens visíveis da aba atual
  const handleToggleSelectAllVisible = useCallback(() => {
    const currentItems = activeSubTab === 'prs' ? filteredPrs : filteredIssues;
    const currentKeys = currentItems.map(i => `${i.repository?.nameWithOwner}#${i.number}`);
    
    const allSelected = currentKeys.length > 0 && currentKeys.every(k => selectedItemKeys.has(k));
    
    if (allSelected) {
      setSelectedItemKeys(prev => {
        const next = new Set(prev);
        currentKeys.forEach(k => next.delete(k));
        return next;
      });
      setBatchDecisions(prev => {
        const next = { ...prev };
        currentKeys.forEach(k => delete next[k]);
        return next;
      });
    } else {
      setSelectedItemKeys(prev => {
        const next = new Set(prev);
        currentKeys.forEach(k => next.add(k));
        return next;
      });
      setBatchDecisions(prev => {
        const next = { ...prev };
        currentItems.forEach(item => {
          const itemKey = `${item.repository?.nameWithOwner}#${item.number}`;
          if (!next[itemKey]) {
            next[itemKey] = buildDefaultDecision(item, activeSubTab === 'prs' ? 'pr' : 'issue');
          }
        });
        return next;
      });
    }
  }, [activeSubTab, filteredPrs, filteredIssues, selectedItemKeys]);

  // Contagem dinâmica das ações selecionadas
  const batchCounts = useMemo(() => {
    const counts = { approve: 0, requestChanges: 0, merge: 0, close: 0, refine: 0, reevaluate: 0, delegate: 0 };
    Object.values(batchDecisions).forEach(d => {
      if (d.action === 'approve') counts.approve++;
      else if (d.action === 'request_changes') counts.requestChanges++;
      else if (d.action === 'merge') counts.merge++;
      else if (d.action === 'close') counts.close++;
      else if (d.action === 'refine') counts.refine++;
      else if (d.action === 'reevaluate') counts.reevaluate++;
      else if (d.action === 'delegate_paperclip') counts.delegate++;
    });
    return counts;
  }, [batchDecisions]);

  const hasUnfilledNotes = useMemo(() => {
    return Object.values(batchDecisions).some(d => d.action === 'request_changes' && !d.notes?.trim());
  }, [batchDecisions]);

  // Despachar lote para a API / Agente Triador
  const handleConfirmBatchDispatch = useCallback(async () => {
    const itemsToDispatch = Object.values(batchDecisions);
    if (itemsToDispatch.length === 0) return;

    setIsDispatching(true);
    try {
      const res = await api.dispatchBatchWhatsNext(itemsToDispatch);
      setBatchResult(res);
      setActionFeedback({
        type: res.failed === 0 ? 'success' : 'error',
        message: `Lote despachado: ${res.successful} sucesso(s), ${res.failed} falha(s).`
      });
      // Recarregar os dados
      loadData(true);
    } catch (err) {
      setActionFeedback({
        type: 'error',
        message: `Erro ao despachar lote: ${(err as Error).message}`
      });
    } finally {
      setIsDispatching(false);
    }
  }, [batchDecisions, loadData]);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-base-100">
      {/* Top Banner / Header do Dashboard */}
      <div className="p-3 sm:p-5 border-b border-base-300 bg-base-200/40 space-y-2.5 sm:space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold">
                <Compass className="w-4 h-4 text-primary" />
              </div>
              <h1 className="text-base sm:text-xl font-bold tracking-tight text-base-content">
                What's Next & Central de Revisão
              </h1>
            </div>
            <p className="hidden sm:block text-xs text-base-content/60">
              Backlog unificado de issues e fila de Pull Requests/MRs com resolução inteligente e auto-descoberta
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {overview?.authenticatedUser && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-base-200 border border-base-300 text-xs">
                <svg className="w-3.5 h-3.5 fill-current text-base-content/70 shrink-0" viewBox="0 0 24 24">
                  <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                </svg>
                <span className="text-base-content/60">GitHub:</span>
                <span className="font-semibold text-base-content">@{overview.authenticatedUser}</span>
              </div>
            )}

            {lastCacheTime && (
              <div 
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-base-200 border border-base-300 text-xs text-base-content/70"
                title={`Dados locais em cache. Sincronização automática a cada 5 min. Última: ${new Date(lastCacheTime).toLocaleTimeString('pt-BR')}`}
              >
                <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
                <span>
                  {isRefreshing
                    ? 'Sincronizando...'
                    : `Cache: ${new Date(lastCacheTime).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`}
                </span>
                <span className={`w-1.5 h-1.5 rounded-full ${isRefreshing ? 'bg-warning animate-pulse' : 'bg-success'}`}></span>
              </div>
            )}

            {/* Toggle Modo Lote (Visual Limpo quando inativo) */}
            <button
              onClick={toggleBatchMode}
              className={`btn btn-xs sm:btn-sm gap-1.5 transition-all ${
                isBatchMode
                  ? 'btn-primary shadow-xs'
                  : 'btn-outline border-base-300 text-base-content/70 hover:text-base-content hover:bg-base-200'
              }`}
              title={isBatchMode ? 'Desativar modo de seleção em lote' : 'Ativar modo de seleção em lote'}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>{isBatchMode ? 'Modo Lote Ativo' : 'Ação em Lote'}</span>
              {isBatchMode && selectedItemKeys.size > 0 && (
                <span className="badge badge-xs badge-neutral bg-black/20 text-white font-mono ml-0.5">
                  {selectedItemKeys.size}
                </span>
              )}
            </button>

            <button
              onClick={() => loadData(true)}
              disabled={isLoading || isRefreshing}
              className="btn btn-xs sm:btn-sm btn-outline gap-1.5 border-base-300 hover:bg-base-200"
              title="Sincronizar dados do GitHub agora"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Sincronizando...' : 'Sincronizar'}</span>
            </button>
          </div>
        </div>

        {/* Feedback Alert */}
        {actionFeedback && (
          <div className={`alert ${actionFeedback.type === 'success' ? 'alert-success' : 'alert-error'} text-xs py-2 px-3 shadow-sm`}>
            {actionFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionFeedback.message}</span>
            <button 
              onClick={() => setActionFeedback(null)} 
              className="btn btn-ghost btn-xs ml-auto"
            >
              ✕
            </button>
          </div>
        )}

        {/* Sub-Tabs: Issues vs PRs */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveSubTab('issues')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all ${
              activeSubTab === 'issues'
                ? 'bg-primary text-primary-content shadow-sm'
                : 'bg-base-200 text-base-content/70 hover:text-base-content hover:bg-base-300'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>What's Next (Issues)</span>
            <span className={`badge badge-sm font-mono ${
              activeSubTab === 'issues' ? 'badge-neutral bg-black/20 text-white border-0' : 'badge-ghost'
            }`}>
              {filteredIssues.length}
            </span>
          </button>

          <button
            onClick={() => setActiveSubTab('prs')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all ${
              activeSubTab === 'prs'
                ? 'bg-primary text-primary-content shadow-sm'
                : 'bg-base-200 text-base-content/70 hover:text-base-content hover:bg-base-300'
            }`}
          >
            <GitPullRequest className="w-3.5 h-3.5" />
            <span>Central de Revisão (PRs/MRs)</span>
            <span className={`badge badge-sm font-mono ${
              activeSubTab === 'prs' ? 'badge-neutral bg-black/20 text-white border-0' : 'badge-ghost'
            }`}>
              {filteredPrs.length}
            </span>
          </button>
        </div>

        {/* Barra de Seleção Rápida em Lote (Ativa apenas quando o modo de lote estiver ligado) */}
        {isBatchMode && (
          <div className="flex flex-wrap items-center justify-between p-2.5 px-3 rounded-xl bg-primary/10 border border-primary/20 text-xs gap-2 animate-in fade-in duration-150">
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 cursor-pointer font-medium text-base-content hover:opacity-90">
                <input 
                  type="checkbox" 
                  checked={
                    (activeSubTab === 'prs' ? filteredPrs.length : filteredIssues.length) > 0 &&
                    (activeSubTab === 'prs' ? filteredPrs : filteredIssues).every(
                      item => selectedItemKeys.has(`${item.repository?.nameWithOwner}#${item.number}`)
                    )
                  } 
                  onChange={handleToggleSelectAllVisible}
                  className="checkbox checkbox-primary checkbox-xs rounded"
                />
                <span>
                  Selecionar todos os {(activeSubTab === 'prs' ? filteredPrs.length : filteredIssues.length)} {activeSubTab === 'prs' ? 'PRs' : 'issues'} visíveis
                </span>
              </label>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-base-content/70 font-mono">
                {selectedItemKeys.size} item(ns) selecionado(s)
              </span>
              {selectedItemKeys.size > 0 && (
                <button
                  onClick={handleClearSelection}
                  className="btn btn-ghost btn-xs text-[11px] text-base-content/60 hover:text-error h-6 min-h-0"
                >
                  Limpar seleção
                </button>
              )}
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* GAVETA / ACCORDION DE FILTROS AVANÇADOS (RECOLHIDA NO MOBILE)            */}
        {/* ========================================================================= */}
        <div className="md:hidden flex items-center gap-2">
          <button
            type="button"
            data-testid="whatsnext-filters-toggle"
            onClick={() => setIsFiltersOpen(prev => !prev)}
            aria-expanded={isFiltersOpen}
            className="flex-1 flex items-center justify-between px-3 py-2 rounded-xl bg-base-100 border border-base-300 shadow-sm text-xs font-medium min-h-[44px] active:scale-[0.99] transition-all"
          >
            <span className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-primary shrink-0" />
              <span>Filtros & Busca</span>
              {activeFilterCount > 0 && (
                <span className="badge badge-xs badge-primary font-mono">
                  {activeFilterCount}
                </span>
              )}
            </span>
            <span className="flex items-center gap-2 text-[11px] text-base-content/60">
              <span>
                <strong className="text-base-content font-mono">{activeSubTab === 'issues' ? filteredIssues.length : filteredPrs.length}</strong>/{counts.total}
              </span>
              {isFiltersOpen ? (
                <ChevronUp className="w-4 h-4 text-base-content/70" />
              ) : (
                <ChevronDown className="w-4 h-4 text-base-content/70" />
              )}
            </span>
          </button>
          {isAnyFilterActive && (
            <button
              data-testid="whatsnext-limpar-todos-os-filtros"
              type="button"
              onClick={handleClearFilters}
              className="btn btn-ghost btn-sm min-h-[44px] text-error px-2.5 text-xs"
              title="Limpar todos os filtros"
              aria-label="Limpar todos os filtros"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div
          data-testid="whatsnext-filters-panel"
          className={`${isFiltersOpen ? 'block' : 'hidden md:block'} p-3 rounded-xl bg-base-100 border border-base-300 shadow-sm space-y-2.5 max-h-[50vh] overflow-y-auto md:max-h-none md:overflow-visible`}
        >
          {/* Linha 1 de Filtros: Escopo (Origem), Seletor de Repositório e Busca */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Seletor de Escopo: Todos / Workspace Local / GitHub Remoto */}
            <div className="inline-flex items-center bg-base-200 rounded-lg p-0.5 text-xs">
              <button
                onClick={() => setScopeFilter('all')}
                className={`px-2.5 py-1 rounded-md font-medium transition-all ${
                  scopeFilter === 'all'
                    ? 'bg-primary text-primary-content shadow-xs'
                    : 'text-base-content/70 hover:text-base-content'
                }`}
                title="Exibir todos os repositórios"
              >
                Todos ({counts.total})
              </button>
              <button
                onClick={() => setScopeFilter('local')}
                className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1 transition-all ${
                  scopeFilter === 'local'
                    ? 'bg-primary text-primary-content shadow-xs'
                    : 'text-base-content/70 hover:text-base-content'
                }`}
                title="Apenas projetos presentes na pasta /workspace ou /app"
              >
                <FolderGit2 className="w-3 h-3" />
                <span>Workspace ({counts.local})</span>
              </button>
              <button
                onClick={() => setScopeFilter('remote')}
                className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1 transition-all ${
                  scopeFilter === 'remote'
                    ? 'bg-primary text-primary-content shadow-xs'
                    : 'text-base-content/70 hover:text-base-content'
                }`}
                title="Projetos remotos no GitHub fora do workspace local"
              >
                <Globe className="w-3 h-3" />
                <span>Remotos ({counts.remote})</span>
              </button>
            </div>

            {/* Repositório e Busca */}
            <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
              <div className="relative">
                <Filter className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-base-content/40" />
                <select
                  data-testid="whatsnext-filtrar-por-projeto"
                  value={selectedRepo}
                  onChange={(e) => setSelectedRepo(e.target.value)}
                  aria-label="Filtrar por projeto"
                  className="select select-bordered select-xs max-lg:min-h-11 pl-8 pr-8 text-xs max-w-[210px] truncate"
                >
                  <option value="all">Todos os Projetos</option>
                  {repoOptions.map(([ownerRepo, info]) => (
                    <option key={ownerRepo} value={ownerRepo}>
                      {info.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-base-content/40" />
                <input
                  data-testid="whatsnext-buscar-issues-e-prs"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar título, label, # ou autor..."
                  aria-label="Buscar issues e PRs"
                  className="input input-bordered input-xs max-lg:min-h-11 pl-8 pr-8 text-xs w-full sm:w-56"
                />
                {searchQuery && (
                  <button 
                    data-testid="whatsnext-limpar-busca"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpar busca"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-base-content/70 hover:text-base-content text-xs"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Linha 2 de Filtros: Autor, Status (para PRs), Ordenação e Botão Limpar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-base-200 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {/* Filtro de Autor */}
              <div className="flex items-center gap-1 text-base-content/60">
                <User className="w-3.5 h-3.5" />
                <select
                  data-testid="whatsnext-filtrar-por-autor"
                  value={authorFilter}
                  onChange={(e) => setAuthorFilter(e.target.value as typeof authorFilter)}
                  aria-label="Filtrar por autor"
                  className="select select-ghost select-xs max-lg:min-h-11 text-xs font-normal pl-1 pr-8"
                >
                  <option value="all">Todos os autores</option>
                  <option value="mine">Criados por mim</option>
                  <option value="others">Criados por terceiros / bots</option>
                </select>
              </div>

              {/* Filtro de Status (específico para PRs) */}
              {activeSubTab === 'prs' && (
                <div className="flex items-center gap-1 text-base-content/60 border-l border-base-300 pl-2">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <select
                    data-testid="whatsnext-filtrar-por-status-do-pr"
                    value={prStatusFilter}
                    onChange={(e) => setPrStatusFilter(e.target.value as typeof prStatusFilter)}
                    aria-label="Filtrar por status do PR"
                    className="select select-ghost select-xs max-lg:min-h-11 text-xs font-normal pl-1 pr-8"
                  >
                    <option value="all">Todos os status</option>
                    <option value="ready">Prontos para revisão</option>
                    <option value="draft">Rascunhos (Draft)</option>
                    <option value="linked">Com sessão Kraken vinculada</option>
                  </select>
                </div>
              )}

              {/* Ordenação */}
              <div className="flex items-center gap-1 text-base-content/60 border-l border-base-300 pl-2">
                <Clock className="w-3.5 h-3.5" />
                <select
                  data-testid="whatsnext-ordenar-por"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  aria-label="Ordenar por"
                  className="select select-ghost select-xs max-lg:min-h-11 text-xs font-normal pl-1 pr-8"
                >
                  <option value="updated">Atualizadas recentemente (Padrão)</option>
                  <option value="newest">Mais recentes (Criação)</option>
                  <option value="oldest">Mais antigas</option>
                  <option value="number">Número (#ID)</option>
                  <option value="repo">Repositório (A-Z)</option>
                </select>
              </div>
            </div>

            {/* Contador de itens e Botão de Limpar Filtros */}
            <div className="flex items-center gap-2 ml-auto">
              <span className="text-[11px] text-base-content/50">
                Exibindo <strong className="text-base-content font-mono">{activeSubTab === 'issues' ? filteredIssues.length : filteredPrs.length}</strong> de <strong className="font-mono">{counts.total}</strong>
              </span>

              {isAnyFilterActive && (
                <button
                  onClick={handleClearFilters}
                  className="btn btn-ghost btn-xs text-error gap-1 hover:bg-error/10 h-6 min-h-0 text-[11px]"
                  title="Restaurar todos os filtros"
                >
                  <X className="w-3 h-3" />
                  <span>Limpar filtros</span>
                </button>
              )}
            </div>
          </div>

          {/* Linha 3: Nuvem de Etiquetas (Tags / Labels) Dinâmicas */}
          {availableLabels.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-base-200">
              <span className="text-[10px] text-base-content/50 uppercase font-semibold tracking-wider flex items-center gap-1 mr-1">
                <Tag className="w-3 h-3" />
                Labels:
              </span>

              {availableLabels.map((lbl) => {
                const isSelected = selectedLabel?.toLowerCase() === lbl.name.toLowerCase();
                return (
                  <button
                    key={lbl.name}
                    onClick={() => setSelectedLabel(isSelected ? null : lbl.name)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-all flex items-center gap-1 border ${
                      isSelected 
                        ? 'ring-2 ring-primary ring-offset-1 font-bold' 
                        : 'hover:opacity-80'
                    }`}
                    style={{
                      backgroundColor: lbl.color ? `#${lbl.color}22` : undefined,
                      borderColor: lbl.color ? `#${lbl.color}66` : undefined,
                      color: lbl.color ? `#${lbl.color}` : undefined
                    }}
                    title={`Filtrar por label "${lbl.name}"`}
                  >
                    <span>{lbl.name}</span>
                    <span className="text-[9px] opacity-70">({lbl.count})</span>
                    {isSelected && <X className="w-2.5 h-2.5 ml-0.5" />}
                  </button>
                );
              })}

              {selectedLabel && (
                <button
                  onClick={() => setSelectedLabel(null)}
                  className="text-[10px] text-primary hover:underline ml-1"
                >
                  (remover filtro de label)
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Conteúdo Principal com Scroll */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        {/* Loading state */}
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-base-content/60">
            <RefreshCw className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm font-medium">Buscando repositórios, issues e PRs no GitHub...</p>
          </div>
        )}

        {/* Erro global */}
        {!isLoading && error && (
          <div className="alert alert-error text-xs max-w-xl mx-auto shadow-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
            <button onClick={() => loadData(true)} className="btn btn-xs btn-outline">
              Tentar novamente
            </button>
          </div>
        )}

        {/* ========================================================================= */}
        {/* ABA 1: WHAT'S NEXT (ISSUES)                                               */}
        {/* ========================================================================= */}
        {!isLoading && !error && activeSubTab === 'issues' && (
          <>
            {filteredIssues.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center text-base-content/60">
                <div className="w-12 h-12 rounded-full bg-base-200 flex items-center justify-center mb-3">
                  <CheckCircle2 className="w-6 h-6 text-success" />
                </div>
                <h3 className="font-semibold text-base text-base-content">Nenhuma issue encontrada</h3>
                <p className="text-xs max-w-md mt-1 text-base-content/50">
                  {isAnyFilterActive 
                    ? 'Nenhum resultado corresponde aos filtros selecionados. Clique em "Limpar filtros" para ver todas as issues.'
                    : 'Tudo em dia! Não há issues abertas no momento.'}
                </p>
                {isAnyFilterActive && (
                  <button onClick={handleClearFilters} className="btn btn-sm btn-outline mt-4 gap-1.5 text-xs">
                    <X className="w-3.5 h-3.5" />
                    Limpar filtros
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {filteredIssues.map((issue) => {
                  const issueKey = `${issue.repository?.nameWithOwner}#${issue.number}`;
                  const isResolving = resolvingIssueNumber === issue.number;
                  const isClosing = closingIssueKey === issueKey;
                  const isIssueSelected = selectedItemKeys.has(issueKey);
                  const issueDecision = batchDecisions[issueKey];

                  return (
                    <div
                      key={issueKey}
                      className={`card border transition-all shadow-sm hover:shadow ${
                        isIssueSelected
                          ? 'bg-primary/5 border-primary/40 ring-1 ring-primary/30'
                          : 'bg-base-200/50 hover:bg-base-200 border-base-300'
                      }`}
                    >
                      <div className="card-body p-4 sm:p-5 space-y-3">
                        {/* Seleção e ação do card no Modo Lote */}
                        {isBatchMode && (
                          <div className="flex flex-wrap items-center justify-between pb-2.5 border-b border-base-300/70 gap-2">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isIssueSelected}
                                onChange={() => handleToggleItemSelect(issue, 'issue')}
                                className="checkbox checkbox-primary checkbox-sm rounded"
                                aria-label={`Selecionar issue #${issue.number} para o lote`}
                              />
                              <span className="text-xs font-semibold">
                                {isIssueSelected ? (
                                  <span className="text-primary font-bold">Selecionada para Lote</span>
                                ) : (
                                  <span className="text-base-content/70">Selecionar issue</span>
                                )}
                              </span>
                            </label>

                            {isIssueSelected && (
                              <div className="flex flex-wrap items-center gap-1 bg-base-100 p-1 rounded-lg border border-base-300/80 text-xs">
                                {ISSUE_BATCH_ACTIONS.map(({ action, label, active, Icon }) => (
                                  <button
                                    key={action}
                                    type="button"
                                    onClick={() => handleSetItemAction(issueKey, action)}
                                    aria-pressed={issueDecision?.action === action}
                                    className={`px-2 py-0.5 rounded-md font-medium text-xs flex items-center gap-1 transition-all ${
                                      issueDecision?.action === action
                                        ? `${active} font-bold shadow-xs`
                                        : 'text-base-content/60 hover:text-base-content'
                                    }`}
                                  >
                                    <Icon className="w-3 h-3" />
                                    <span>{label}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {isBatchMode && isIssueSelected && issueDecision && issueDecision.action !== 'close' && (
                          <div className="p-3 rounded-xl bg-base-100 border border-base-300 space-y-1.5 animate-in fade-in duration-150">
                            <span className="text-xs font-semibold text-base-content/80">
                              Direcionamento para o agente (opcional)
                            </span>
                            <textarea
                              rows={2}
                              value={issueDecision.notes || ''}
                              onChange={(e) => handleSetItemNotes(issueKey, e.target.value)}
                              placeholder={
                                issueDecision.action === 'delegate_paperclip'
                                  ? 'Contexto extra para o agente do Paperclip...'
                                  : issueDecision.action === 'refine'
                                    ? "Ex: 'foque em critérios de aceitação e quebre em tarefas menores'"
                                    : "Ex: 'verifique se já foi resolvida pela release atual'"
                              }
                              className="textarea textarea-bordered textarea-xs w-full text-xs font-sans"
                            />
                          </div>
                        )}

                        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                          {/* Detalhes da Issue */}
                          <div className="flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {/* Tag do Repositório */}
                              <span className="badge badge-sm badge-outline font-mono gap-1 text-[11px] py-1">
                                <FolderGit2 className="w-3 h-3" />
                                {issue.repository?.nameWithOwner}
                              </span>

                              {/* Distinção Workspace Local vs Remoto */}
                              {issue.isLocalWorkspace ? (
                                <span className="badge badge-sm badge-primary badge-outline text-[10px]">
                                  workspace: {issue.subproject}
                                </span>
                              ) : (
                                <span className="badge badge-sm badge-ghost text-[10px] text-base-content/60">
                                  GitHub remoto
                                </span>
                              )}

                              <span className="text-xs text-base-content/50 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {formatDate(issue.createdAt)}
                              </span>

                              {issue.author?.login && (
                                <span className="text-xs text-base-content/50 flex items-center gap-1">
                                  <User className="w-3 h-3" />
                                  @{issue.author.login}
                                </span>
                              )}
                            </div>

                            {/* Título & Link */}
                            <div className="flex items-start gap-2">
                              <h2 className="text-base sm:text-lg font-bold text-base-content leading-snug">
                                <span className="text-primary font-mono mr-1.5">#{issue.number}</span>
                                {issue.title}
                              </h2>
                              <a
                                href={issue.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-base-content/40 hover:text-primary transition-colors mt-1"
                                title="Abrir no GitHub"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </a>
                            </div>

                            {/* Labels clicáveis para filtro rápido */}
                            {issue.labels && issue.labels.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-0.5">
                                {issue.labels.map((lbl) => (
                                  <button
                                    data-testid="whatsnext-issue-label"
                                    key={lbl.name}
                                    onClick={() => setSelectedLabel(selectedLabel === lbl.name ? null : lbl.name)}
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-medium border border-base-300/80 cursor-pointer hover:opacity-80 transition-all ${
                                      selectedLabel === lbl.name ? 'ring-2 ring-primary ring-offset-1 font-bold' : ''
                                    }`}
                                    style={getLabelBadgeStyle(lbl.color)}
                                    title={`Filtrar por "${lbl.name}"`}
                                  >
                                    {lbl.name}
                                  </button>
                                ))}
                              </div>
                            )}

                            {/* Trecho do corpo */}
                            {issue.body && (
                              <p className="text-xs text-base-content/70 line-clamp-2 pt-1 font-sans">
                                {stripMarkdown(issue.body)}
                              </p>
                            )}
                          </div>

                          {/* Botões de Ação: Resolver com Kraken e Fechar Issue */}
                          <div className="shrink-0 self-start md:self-center flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => handleResolveIssue(issue)}
                              disabled={isResolving || isClosing}
                              className="btn btn-sm btn-primary gap-1.5 shadow-sm text-xs w-full sm:w-auto"
                            >
                              {isResolving ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Sparkles className="w-3.5 h-3.5 text-primary-content" />
                              )}
                              <span>Resolver com Kraken</span>
                            </button>

                            {confirmCloseIssueKey === issueKey ? (
                              <div className="flex items-center gap-1.5 bg-error/10 border border-error/30 rounded-lg px-2 py-1">
                                <span className="text-[11px] font-medium text-error">Fechar issue?</span>
                                <button
                                  onClick={() => handleCloseIssue(issue)}
                                  disabled={isClosing}
                                  className="btn btn-xs btn-error gap-1 text-xs"
                                >
                                  {isClosing ? <RefreshCw className="w-3 h-3 animate-spin" /> : <XCircle className="w-3 h-3" />}
                                  Sim, fechar
                                </button>
                                <button
                                  onClick={() => setConfirmCloseIssueKey(null)}
                                  className="btn btn-ghost btn-xs text-xs"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setConfirmCloseIssueKey(issueKey)}
                                disabled={isResolving || isClosing}
                                className="btn btn-sm btn-ghost text-error/80 hover:text-error hover:bg-error/10 gap-1.5 text-xs w-full sm:w-auto"
                                title="Encerrar / Fechar esta Issue no GitHub"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Fechar Issue</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ========================================================================= */}
        {/* ABA 2: CENTRAL DE REVISÃO (PULL REQUESTS / MRS)                            */}
        {/* ========================================================================= */}
        {!isLoading && !error && activeSubTab === 'prs' && (
          <>
            {filteredPrs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center text-base-content/60">
                <div className="w-12 h-12 rounded-full bg-base-200 flex items-center justify-center mb-3">
                  <CheckCircle2 className="w-6 h-6 text-success" />
                </div>
                <h3 className="font-semibold text-base text-base-content">Nenhuma Pull Request / MR encontrada</h3>
                <p className="text-xs max-w-md mt-1 text-base-content/50">
                  {isAnyFilterActive 
                    ? 'Nenhuma PR corresponde aos filtros atuais. Clique em "Limpar filtros" para ver todas as PRs.'
                    : 'Todas as Pull Requests foram revisadas e integradas!'}
                </p>
                {isAnyFilterActive && (
                  <button onClick={handleClearFilters} className="btn btn-sm btn-outline mt-4 gap-1.5 text-xs">
                    <X className="w-3.5 h-3.5" />
                    Limpar filtros
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {filteredPrs.map((pr) => {
                  const prKey = `${pr.repository?.nameWithOwner}#${pr.number}`;
                  const isActioning = actioningPrKey === prKey;
                  const isReviewOpen = expandedReviewPrKey === prKey;
                  const isSubmittingReview = submittingReviewPrKey === prKey;
                  const hasLinkedConversation = !!pr.linkedConversation;
                  const isSelected = selectedItemKeys.has(prKey);
                  const decision = batchDecisions[prKey];

                  return (
                    <div
                      key={prKey}
                      className={`card border transition-all shadow-sm ${
                        isSelected 
                          ? 'bg-primary/5 border-primary/40 ring-1 ring-primary/30' 
                          : 'bg-base-200/50 hover:bg-base-200 border-base-300'
                      }`}
                    >
                      <div className="card-body p-4 sm:p-5 space-y-3">
                        {/* Barra de Seleção e Micro-Decisão do Card no Modo Lote */}
                        {isBatchMode && (
                          <div className="flex flex-wrap items-center justify-between pb-2.5 border-b border-base-300/70 gap-2">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleItemSelect(pr, 'pr')}
                                className="checkbox checkbox-primary checkbox-sm rounded"
                              />
                              <span className="text-xs font-semibold text-base-content">
                                {isSelected ? (
                                  <span className="text-primary font-bold">Selecionado para Lote</span>
                                ) : (
                                  <span className="text-base-content/70">Selecionar item</span>
                                )}
                              </span>
                            </label>

                            {isSelected && (
                              <div className="flex items-center gap-1 bg-base-100 p-1 rounded-lg border border-base-300/80 text-xs">
                                <button
                                  type="button"
                                  onClick={() => handleSetItemAction(prKey, 'approve')}
                                  className={`px-2 py-0.5 rounded-md font-medium text-xs flex items-center gap-1 transition-all ${
                                    decision?.action === 'approve'
                                      ? 'bg-success text-success-content font-bold shadow-xs'
                                      : 'text-base-content/60 hover:text-base-content'
                                  }`}
                                >
                                  <Check className="w-3 h-3" />
                                  <span>OK</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSetItemAction(prKey, 'request_changes')}
                                  className={`px-2 py-0.5 rounded-md font-medium text-xs flex items-center gap-1 transition-all ${
                                    decision?.action === 'request_changes'
                                      ? 'bg-warning text-warning-content font-bold shadow-xs'
                                      : 'text-base-content/60 hover:text-base-content'
                                  }`}
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>Ajustar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSetItemAction(prKey, 'merge')}
                                  className={`px-2 py-0.5 rounded-md font-medium text-xs flex items-center gap-1 transition-all ${
                                    decision?.action === 'merge'
                                      ? 'bg-info text-info-content font-bold shadow-xs'
                                      : 'text-base-content/60 hover:text-base-content'
                                  }`}
                                >
                                  <GitMerge className="w-3 h-3" />
                                  <span>Merge</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Bloco de Anotações Contextuais para o Agente Triador */}
                        {isBatchMode && isSelected && decision?.action === 'request_changes' && (
                          <div className="p-3 rounded-xl bg-base-100 border border-warning/30 space-y-1.5 animate-in fade-in duration-150">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-warning flex items-center gap-1.5">
                                <Edit3 className="w-3.5 h-3.5" />
                                Anotação para o Agente Triador
                              </span>
                              <span className="text-[10px] text-base-content/50">
                                (ex: "ajuste item pipipopopo")
                              </span>
                            </div>
                            <textarea
                              rows={2}
                              value={decision?.notes || ''}
                              onChange={(e) => handleSetItemNotes(prKey, e.target.value)}
                              placeholder="Descreva o que o agente deve ajustar neste item (ex: 'ajuste item pipipopopo no header e adicione validação')..."
                              className="textarea textarea-bordered textarea-xs w-full text-xs font-sans focus:textarea-warning"
                            />
                          </div>
                        )}

                        {/* Header do Card */}
                        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                          <div className="space-y-1.5 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="badge badge-sm badge-outline font-mono gap-1 text-[11px] py-1">
                                <FolderGit2 className="w-3 h-3" />
                                {pr.repository?.nameWithOwner}
                              </span>

                              {/* Distinção Workspace Local vs Remoto */}
                              {pr.isLocalWorkspace ? (
                                <span className="badge badge-sm badge-primary badge-outline text-[10px]">
                                  workspace: {pr.subproject}
                                </span>
                              ) : (
                                <span className="badge badge-sm badge-ghost text-[10px] text-base-content/60">
                                  GitHub remoto
                                </span>
                              )}

                              {pr.isDraft && (
                                <span className="badge badge-sm badge-warning badge-outline text-[10px]">
                                  Rascunho (Draft)
                                </span>
                              )}

                              <span className="text-xs text-base-content/50 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {formatDate(pr.createdAt)}
                              </span>

                              {pr.author?.login && (
                                <span className="text-xs text-base-content/50 flex items-center gap-1">
                                  <User className="w-3 h-3" />
                                  @{pr.author.login}
                                </span>
                              )}
                            </div>

                            {/* Título & Link */}
                            <div className="flex items-start gap-2">
                              <h2 className="text-base sm:text-lg font-bold text-base-content leading-snug">
                                <span className="text-secondary font-mono mr-1.5">#{pr.number}</span>
                                {pr.title}
                              </h2>
                              <a
                                href={pr.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-base-content/40 hover:text-primary transition-colors mt-1"
                                title="Abrir Pull Request no GitHub"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </a>
                            </div>

                            {/* Branch info */}
                            {pr.headRefName && (
                              <div className="flex items-center gap-1.5 text-xs font-mono text-base-content/70">
                                <GitPullRequest className="w-3.5 h-3.5 text-base-content/40" />
                                <span className="px-1.5 py-0.5 rounded bg-base-300 text-[11px]">
                                  {pr.headRefName}
                                </span>
                                <span>→</span>
                                <span className="px-1.5 py-0.5 rounded bg-base-300 text-[11px]">
                                  {pr.baseRefName || 'main'}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Indicador de Sessão Vinculada do Kraken */}
                          <div className="shrink-0">
                            {hasLinkedConversation ? (
                              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-success/10 border border-success/30 text-success text-xs">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <div className="flex flex-col">
                                  <span className="text-[10px] uppercase font-semibold tracking-wider text-success/80">
                                    Sessão Kraken Vinculada
                                  </span>
                                  <button
                                    onClick={() => onOpenConversation(pr.linkedConversation!.id)}
                                    className="font-medium hover:underline text-left text-xs truncate max-w-[200px]"
                                    title={pr.linkedConversation!.title}
                                  >
                                    {pr.linkedConversation!.title}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-base-300/40 text-base-content/50 text-[11px]">
                                <Bot className="w-3.5 h-3.5" />
                                <span>Sem sessão prévia (criará nova)</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Labels da PR com clique para filtrar */}
                        {pr.labels && pr.labels.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {pr.labels.map((lbl) => (
                              <button
                                data-testid="whatsnext-pr-label"
                                key={lbl.name}
                                onClick={() => setSelectedLabel(selectedLabel === lbl.name ? null : lbl.name)}
                                className={`px-2 py-0.5 rounded-full text-[10px] font-medium border border-base-300/80 cursor-pointer hover:opacity-80 transition-all ${
                                  selectedLabel === lbl.name ? 'ring-2 ring-primary ring-offset-1 font-bold' : ''
                                }`}
                                style={getLabelBadgeStyle(lbl.color)}
                                title={`Filtrar por "${lbl.name}"`}
                              >
                                {lbl.name}
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Barra de Ações: Marcar como OK vs Mandar Revisar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-base-300/70">
                          {/* Ações de Aprovação & Merge */}
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => handlePrAction(pr, 'approve')}
                              disabled={isActioning}
                              className="btn btn-xs sm:btn-sm btn-outline btn-success gap-1 text-xs"
                              title="Aprovar Pull Request no GitHub (ou registrar validação oficial se for PR próprio)"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Aprovar no GitHub</span>
                            </button>

                            <button
                              onClick={() => handleApproveForKraken(pr)}
                              disabled={isActioning}
                              className="btn btn-xs sm:btn-sm btn-primary gap-1.5 text-xs shadow-xs"
                              title="Aprovar diretamente para o Kraken e abrir chat para merge e implementação"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-primary-content" />
                              <span>Aprovar para Kraken</span>
                            </button>

                            {confirmMergePrKey === prKey ? (
                              <div className="flex items-center gap-1.5 bg-warning/10 border border-warning/30 rounded-lg px-2 py-1">
                                <span className="text-[11px] font-medium text-warning">Confirmar merge?</span>
                                <button
                                  onClick={() => handlePrAction(pr, 'merge')}
                                  disabled={isActioning}
                                  className="btn btn-xs btn-warning gap-1"
                                >
                                  {isActioning ? <RefreshCw className="w-3 h-3 animate-spin" /> : <GitMerge className="w-3 h-3" />}
                                  Sim, mesclar
                                </button>
                                <button
                                  onClick={() => setConfirmMergePrKey(null)}
                                  className="btn btn-ghost btn-xs text-xs"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <button
                                data-testid="pr-merge-button"
                                onClick={() => setConfirmMergePrKey(prKey)}
                                disabled={isActioning}
                                className="btn btn-xs sm:btn-sm btn-outline gap-1 text-xs"
                                title="Fazer Merge Commit da PR"
                              >
                                <GitMerge className="w-3.5 h-3.5" />
                                <span>Mesclar</span>
                              </button>
                            )}

                            {confirmClosePrKey === prKey ? (
                              <div className="flex items-center gap-1.5 bg-error/10 border border-error/30 rounded-lg px-2 py-1">
                                <span className="text-[11px] font-medium text-error">Fechar PR?</span>
                                <button
                                  onClick={() => handlePrAction(pr, 'close')}
                                  disabled={isActioning}
                                  className="btn btn-xs btn-error gap-1 text-xs"
                                >
                                  {isActioning ? <RefreshCw className="w-3 h-3 animate-spin" /> : <XCircle className="w-3 h-3" />}
                                  Sim, fechar
                                </button>
                                <button
                                  onClick={() => setConfirmClosePrKey(null)}
                                  className="btn btn-ghost btn-xs text-xs"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setConfirmClosePrKey(prKey)}
                                disabled={isActioning}
                                className="btn btn-xs sm:btn-sm btn-outline btn-error gap-1 text-xs hover:bg-error/10"
                                title="Encerrar / Fechar Pull Request no GitHub"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Fechar PR</span>
                              </button>
                            )}
                          </div>

                          {/* Botão para Mandar Revisar */}
                          <button
                            onClick={() => setExpandedReviewPrKey(isReviewOpen ? null : prKey)}
                            className={`btn btn-xs sm:btn-sm gap-1.5 text-xs transition-colors ${
                              isReviewOpen ? 'btn-primary' : 'btn-ghost text-primary hover:bg-primary/10'
                            }`}
                          >
                            <MessageSquarePlus className="w-3.5 h-3.5" />
                            <span>Mandar Revisar</span>
                            {isReviewOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </div>

                        {/* Caixa Expansível de Comentários de Revisão */}
                        {isReviewOpen && (
                          <div className="mt-3 p-3 sm:p-4 rounded-xl bg-base-100 border border-primary/20 space-y-3 animate-fadeIn">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-base-content flex items-center gap-1.5">
                                <Bot className="w-4 h-4 text-primary" />
                                Instruções de Revisão para o Kraken
                              </span>
                              <span className="text-[11px] text-base-content/50">
                                {hasLinkedConversation 
                                  ? 'Será enviado para a sessão original' 
                                  : 'Uma nova sessão focada nesta PR será aberta'}
                              </span>
                            </div>

                            <textarea
                              rows={3}
                              value={reviewComments[prKey] || ''}
                              onChange={(e) => setReviewComments(prev => ({ ...prev, [prKey]: e.target.value }))}
                              placeholder="Descreva o que precisa ser ajustado (ex: 'Altere o nome da variável X, adicione validação no backend para Y e crie um teste unitário...')"
                              className="textarea textarea-bordered w-full text-xs font-sans focus:textarea-primary"
                            />

                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => setExpandedReviewPrKey(null)}
                                className="btn btn-xs btn-ghost text-xs"
                              >
                                Cancelar
                              </button>
                              <button
                                onClick={() => handleSendReview(pr)}
                                disabled={!reviewComments[prKey]?.trim() || isSubmittingReview}
                                className="btn btn-xs sm:btn-sm btn-primary gap-1.5 text-xs shadow-sm"
                              >
                                {isSubmittingReview ? (
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Send className="w-3.5 h-3.5" />
                                )}
                                <span>Enviar Revisão para Agente</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Barra Flutuante de Ação em Lote */}
      {isBatchMode && selectedItemKeys.size > 0 && (
        <BatchActionBar
          totalSelected={selectedItemKeys.size}
          counts={batchCounts}
          hasUnfilledNotes={hasUnfilledNotes}
          isDispatching={isDispatching}
          onMarkAllAsOk={handleMarkAllAsOk}
          onClearSelection={handleClearSelection}
          onTriggerDispatch={() => setIsDispatchModalOpen(true)}
        />
      )}

      {/* Modal de Prévia e Confirmação de Despacho em Lote */}
      <BatchDispatchModal
        isOpen={isDispatchModalOpen}
        onClose={() => {
          setIsDispatchModalOpen(false);
          if (batchResult) {
            handleClearSelection();
          }
        }}
        items={Object.values(batchDecisions)}
        isDispatching={isDispatching}
        onConfirmDispatch={handleConfirmBatchDispatch}
        result={batchResult}
        onViewConversation={(convId) => {
          setIsDispatchModalOpen(false);
          onOpenConversation(convId);
        }}
      />
    </div>
  );
};

export default WhatsNextView;
