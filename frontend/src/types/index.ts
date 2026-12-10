export interface ToolCall {
  step_index?: number;
  name: string;
  command?: string;
  action?: string;
  summary?: string;
  duration?: number;
  args?: Record<string, unknown>;
  parameters?: Record<string, unknown>;
  output?: string;
  state?: 'ACTIVE' | 'RUNNING' | 'DONE' | 'ERROR';
}

export interface TurnTokens {
  input_tokens?: number;
  output_tokens?: number;
  thinking_tokens?: number;
  total_tokens?: number;
}

export type ChatAttachmentKind = 'image' | 'file';

export interface ChatImageAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  path: string;
  url: string;
  kind?: ChatAttachmentKind;
}

export type ChatAttachment = ChatImageAttachment;

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  attachments?: ChatImageAttachment[];
  timestamp: string;
  agent?: string;
  model?: string;
  toolCalls?: ToolCall[];
  thinking?: string;
  tokens?: TurnTokens;
  isStreaming?: boolean;
}

export interface QueuedMessage {
  id: string;
  conversationId?: string | null;
  text: string;
  attachments?: ChatImageAttachment[];
  timestamp: string;
  model?: string;
  subproject?: string;
  status?: 'pending' | 'sending' | 'error';
  error?: string;
}

export interface ConversationSession {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  agent?: string;
  model?: string;
  subproject?: string;
  tags?: string[];
  agyConvId?: string;
  chatMode?: 'agent' | 'chat';
  accountEmail?: string;
  messages?: ChatMessage[];
  lastMessageSnippet?: string;
  isRunning?: boolean;
  userQueries?: string[];
  searchableText?: string;
  relevanceScore?: number;
  matchedSnippet?: string;
}

export interface AccountInfo {
  email: string;
  name?: string;
  picture?: string;
  expiry?: string;
  updatedAt?: string;
  isActive: boolean;
}

export interface GithubAuthStatus {
  authenticated: boolean;
  username?: string;
  hasToken?: boolean;
}

export interface VercelAuthStatus {
  authenticated: boolean;
  username?: string;
  email?: string;
  name?: string;
  hasToken?: boolean;
  error?: string;
}

export interface CloudflareAuthStatus {
  authenticated: boolean;
  authMethod?: 'oauth' | 'token' | 'none';
  accountId?: string;
  accountName?: string;
  email?: string;
  username?: string;
  tokenStatus?: string;
  hasToken?: boolean;
  isOAuth?: boolean;
  keyringEnabled?: boolean;
  keyringSupported?: boolean;
  keyringUnavailableReason?: string;
  configPath?: string;
  error?: string;
}

export interface ClaudeAuthStatus {
  authenticated: boolean;
  email?: string | null;
  name?: string | null;
  authMethod?: string;
  hasToken?: boolean;
  hasKey?: boolean;
  loginExpiresAt?: string | null;
  configDirectory?: string;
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
  github: GithubAuthStatus & { name?: string; email?: string; updatedAt?: string; error?: string };
  vercel: VercelAuthStatus & { userId?: string; teamId?: string; updatedAt?: string };
  ready: boolean;
  deployedProjects: BackupDeployedProjectRecord[];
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

export interface ProvisionBackupDeployResult {
  success: boolean;
  error?: string;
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
  steps: Array<{
    step: string;
    status: 'success' | 'skipped' | 'warning';
    detail: string;
  }>;
}

export interface AuthStatus {
  authenticated: boolean;
  email?: string;
  name?: string;
  picture?: string;
  hasApiKey: boolean;
  isKeyValid: boolean;
  type?: string;
  claude?: ClaudeAuthStatus;
  github?: GithubAuthStatus;
  vercel?: VercelAuthStatus;
  cloudflare?: CloudflareAuthStatus;
  backupDeploy?: BackupDeployStatus;
}

export type UpdateStage =
  | 'idle'
  | 'draining'
  | 'fetching'
  | 'checking_out'
  | 'building_backend'
  | 'building_frontend'
  | 'restarting'
  | 'resumed'
  | 'error';

export interface EvolutionProgress {
  stage: UpdateStage;
  message: string;
  stepNumber: number;
  totalSteps: number;
  percent: number;
  targetTag?: string;
  error?: string;
}

export interface EvolutionStatus {
  active: boolean;
  status: 'idle' | 'draining' | 'reloading' | 'resumed';
  isDraining: boolean;
  activeTasksCount: number;
  conversationId?: string | null;
  taskDescription?: string;
  rebuildFrontend?: boolean;
  triggeredAt?: string;
  pid?: number;
  activeTasksWhenTriggered?: number;
  drainedAt?: string;
  resumedAt?: string;
  resumedPid?: number;
  progress?: EvolutionProgress;
  stepMessage?: string;
}

export interface ModelOption {
  id: string;
  name: string;
  agent?: 'antigravity' | 'claude' | 'aider' | string;
}

export interface ModelsConfig {
  antigravity?: ModelOption[];
  claude?: ModelOption[];
  aider?: ModelOption[];
  models?: string[];
}

export interface ChatOptions {
  agent: string;
  model: string;
  effort: string;
  mode: string;
  sandbox: boolean;
  skipPermissions: boolean;
  disableSlashCommands: boolean;
  subproject: string;
  chatMode?: 'agent' | 'chat';
  accountEmail?: string;
  showQuotaBubble?: boolean;
  autoRouteByModelQuota?: boolean;
}

export interface AccountModelQuotaSummary {
  remaining: number;
  weeklyRemaining: number;
  fiveHourRemaining: number;
  resetAt: number | null;
  isAvailable: boolean;
  message?: string | null;
}

export type QuotaEngine = 'agy' | 'claude';
export type QuotaCacheStatus = 'ok' | 'stale' | 'error' | 'rate_limited';

export interface AccountQuotaProfile {
  engine?: QuotaEngine;
  email: string;
  name: string;
  picture: string | null;
  isActive: boolean;
  planTier?: string | null;
  cacheStatus?: QuotaCacheStatus;
  errorMessage?: string | null;
  groups: QuotaGroup[];
  modelSummary: {
    gemini: AccountModelQuotaSummary;
    claudeGpt: AccountModelQuotaSummary;
    geminiArgon: AccountModelQuotaSummary;
  };
  lastUpdated: string;
}

export interface QuotaCacheMeta {
  lastRefreshedAt: string | null;
  nextRefreshAt: string | null;
  refreshIntervalMs: number;
  isRefreshing: boolean;
}

export interface MultiAccountQuotaOverview {
  activeEmail: string | null;
  accounts: AccountQuotaProfile[];
  cacheMeta?: QuotaCacheMeta;
  bestAccountsByFamily: {
    gemini: { email: string; remaining: number; name: string } | null;
    claudeGpt: { email: string; remaining: number; name: string } | null;
    geminiArgon: { email: string; remaining: number; name: string } | null;
  };
  modelQuotaMap: Record<string, {
    family: 'gemini' | 'claudeGpt' | 'geminiArgon';
    currentAccountRemaining: number;
    bestPoolRemaining: number;
    bestAccountEmail: string | null;
    bestAccountName: string | null;
    isBlocked: boolean;
  }>;
}

export interface RouteByModelResponse {
  success: boolean;
  model: string;
  family: 'gemini' | 'claudeGpt' | 'geminiArgon';
  switched: boolean;
  previousEmail: string | null;
  currentEmail: string;
  accountName: string;
  remainingQuota: number;
  isBlocked: boolean;
  message: string;
}

export interface ProjectWorkspace {
  name: string;
  path: string;
  isGit: boolean;
}

export interface SessionUsage {
  sessionInputTokens: number;
  sessionOutputTokens: number;
  sessionThinkingTokens: number;
  sessionTotalTokens: number;
  lastTurnTokens: number;
}

export interface QuotaLimitItem {
  remaining: number;
  message?: string | null;
  resetAt?: number | null;
}

export interface QuotaBucket {
  id?: string;
  name: string;
  description?: string;
  window?: 'weekly' | '5h' | string;
  remaining: number;
  message?: string | null;
  resetAt?: number | null;
}

export interface QuotaGroup {
  name: string;
  description?: string;
  buckets: QuotaBucket[];
}

export interface QuotaModelGroup {
  title: string;
  weekly: QuotaLimitItem;
  fiveHour: QuotaLimitItem;
}

export interface QuotaWindowStats {
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  count: number;
  limit?: number;
  percent?: number;
  estimatedCostUsd?: number;
}

export interface DailyIntensityPoint {
  day: string;
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  turnsCount: number;
  intensity: 0 | 1 | 2 | 3 | 4;
  estimatedCostUsd?: number;
}

export interface StatsAggregates {
  totalTokensAllTime: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalThinkingTokens: number;
  totalRecordedTurns: number;
  totalAgentTimeMs: number;
  firstEventAt: string | null;
  activeDays: number;
  estimatedCostUsd?: number;
  unpricedTurnsCount?: number;
  unpricedTokens?: number;
}

export interface ModelBreakdownEntry {
  totalTokens: number;
  count: number;
  inputTokens?: number;
  cachedInputTokens?: number;
  outputTokens?: number;
  thinkingTokens?: number;
  estimatedCostUsd?: number | null;
  isPriced?: boolean;
  canonicalModel?: string | null;
}

export interface WorkspaceBreakdownEntry {
  totalTokens: number;
  count: number;
  estimatedCostUsd?: number;
  unpricedTurnsCount?: number;
}

export type UsageSource = 'all' | 'kraken' | 'paperclip';
export type ModelSource = 'reported' | 'configured' | 'unknown';

export interface QuotaStats {
  source?: string;
  usageSource?: UsageSource;
  paperclipUsage?: { available: boolean; stale: boolean } | null;
  lastOfficialSync?: string;
  lastFetchedAt?: string;
  gemini: QuotaModelGroup;
  claudeGpt: QuotaModelGroup;
  groups?: QuotaGroup[];
  aggregates?: StatsAggregates;
  dailyPoints?: DailyIntensityPoint[];
  bestDay?: { day: string; totalTokens: number } | null;
  activeDays?: number;
  recentDaily?: DailyIntensityPoint[];
  workspaceBreakdown?: Record<string, WorkspaceBreakdownEntry>;
  tokens?: {
    hourly: QuotaWindowStats;
    daily: QuotaWindowStats;
    weekly: QuotaWindowStats;
    modelBreakdown: Record<string, ModelBreakdownEntry>;
    workspaceBreakdown?: Record<string, WorkspaceBreakdownEntry>;
    recentTurns: Array<{
      id: string;
      timestamp: string;
      agent: string;
      source?: 'kraken' | 'paperclip';
      model: string;
      modelSource?: ModelSource;
      subproject?: string;
      durationMs?: number;
      input_tokens: number;
      cached_input_tokens?: number;
      output_tokens: number;
      thinking_tokens: number;
      total_tokens: number;
      estimatedCostUsd?: number | null;
      isPriced?: boolean;
      canonicalModel?: string | null;
    }>;
    totalRecordedTurns: number;
    dailyPoints?: DailyIntensityPoint[];
    bestDay?: { day: string; totalTokens: number } | null;
    aggregates?: StatsAggregates;
  };
}

export interface McpServer {
  name: string;
  type: string;
  status: 'enabled' | 'disabled' | 'error';
  commandOrUrl?: string;
  authStatus?: 'authenticated' | 'unauthenticated' | 'none';
  error?: string;
}

export interface SlashCommand {
  command: string;
  title: string;
  description: string;
  category: 'workflow' | 'mode' | 'system';
}

export interface GithubRepoInfo {
  name: string;
  path: string;
  remoteUrl: string;
  ownerRepo: string;
  subproject: string;
}

export interface GithubIssueItem {
  number: number;
  title: string;
  body: string;
  url: string;
  labels: Array<{ name: string; color: string; description?: string }>;
  author: { login: string; name?: string };
  createdAt: string;
  updatedAt?: string;
  repository: { name: string; nameWithOwner: string };
  subproject?: string;
  isLocalWorkspace?: boolean;
}

export interface GithubPullRequestItem {
  number: number;
  title: string;
  body: string;
  url: string;
  headRefName?: string;
  baseRefName?: string;
  isDraft: boolean;
  labels: Array<{ name: string; color: string; description?: string }>;
  author: { login: string; name?: string };
  createdAt: string;
  updatedAt?: string;
  repository: { name: string; nameWithOwner: string };
  subproject?: string;
  isLocalWorkspace?: boolean;
  linkedConversation?: {
    id: string;
    title: string;
    subproject?: string;
  } | null;
}

export interface ProjectOverview {
  authenticatedUser: string;
  repositories: GithubRepoInfo[];
  issuesCount: number;
  prsCount: number;
  lastUpdated: number;
  fromCache?: boolean;
  isStale?: boolean;
}

export interface ContainerCgroupStat {
  id: string;
  name: string;
  status: string;
  cpuPercent: number;
  memUsageBytes: number;
  memLimitBytes: number;
  memUsageFormatted: string;
  memLimitFormatted: string;
  memPercent: number;
  hasExplicitLimit: boolean;
  preDegradationAlert: boolean;
  alertSeverity: 'ok' | 'warning' | 'critical';
  alertReason?: string;
}

export interface TelemetryServiceInfo {
  id: 'cadvisor' | 'victoriametrics' | 'grafana' | 'uptime-kuma';
  name: string;
  containerName: string;
  running: boolean;
  status: string;
  port: number;
  url: string;
  memUsageMb: number;
  memLimitMb: number;
}

export interface TelemetryStackStatus {
  enabled: boolean;
  autoProvision: boolean;
  telemetryDir: string;
  dockerAvailable: boolean;
  containerdSocketHealthy: boolean;
  activeSeriesCount: number;
  totalStackMemMb: number;
  stackMemTargetMb: number;
  services: TelemetryServiceInfo[];
  containers: ContainerCgroupStat[];
  preDegradationAlerts: Array<{
    container: string;
    severity: 'warning' | 'critical';
    message: string;
    memPercent: number;
  }>;
  urls: {
    grafana: string;
    uptimeKuma: string;
    victoriaMetrics: string;
    cadvisor: string;
  };
  gapsResolved: {
    containerdSocketMounted: boolean;
    grafanaAlertRulesProvisioned: boolean;
    cgroupsPersisted: boolean;
    realisticStackLimits: boolean;
    casaosDualAppRegistered: boolean;
  };
  lastCheckedAt: string;
}

export type RefineProvider = 'groq' | 'aistudio' | 'agy';

export interface RefinePromptPayload {
  draft: string;
  chatMode?: 'agent' | 'chat';
  project?: string;
  recentMessages?: string[];
  sessionId?: string;
}

export interface RefinePromptResponse {
  refined: string;
  provider: RefineProvider;
  model?: string;
  latencyMs: number;
  skills: string[];
  maskedSecretsCount?: number;
}

export interface OutOfBoxSetupConfig {
  workspacePath: string;
  codeServerPort: number;
  krakenPinConfigured: boolean;
  hasGeminiKey: boolean;
  hasAnthropicKey: boolean;
  hasOpenaiKey: boolean;
  hasGroqKey?: boolean;
  hasAistudioKey?: boolean;
  groqModel?: string;
  refineProviders?: {
    groq: boolean;
    aistudio: boolean;
    agy: boolean;
  };
  hasGithubToken: boolean;
  hasVercelToken: boolean;
  hasCloudflareToken?: boolean;
  autoProvisionTelemetry: boolean;
  telemetryDir: string;
  grafanaPort: number;
  uptimeKumaPort: number;
  victoriaMetricsPort: number;
  cadvisorPort: number;
  defaultContainerMemLimit: string;
  defaultContainerCpuLimit: string;
  protectedContainers: string[];
  setupCompleted: boolean;
  updatedAt?: string;
}

export interface ApplySetupPayload {
  workspacePath?: string;
  krakenPin?: string;
  geminiApiKey?: string;
  anthropicApiKey?: string;
  openaiApiKey?: string;
  groqApiKey?: string;
  aistudioApiKey?: string;
  groqModel?: string;
  githubToken?: string;
  vercelToken?: string;
  cloudflareToken?: string;
  cloudflareAccountId?: string;
  autoProvisionTelemetry?: boolean;
  grafanaPort?: number;
  uptimeKumaPort?: number;
  victoriaMetricsPort?: number;
  cadvisorPort?: number;
  defaultContainerMemLimit?: string;
  defaultContainerCpuLimit?: string;
  protectedContainers?: string[];
  provisionNow?: boolean;
}

export interface MemoryStatus {
  online: boolean;
  serverUrl: string;
  webUrl: string;
  dataDir: string;
  authenticated: boolean;
  version?: string;
  stats?: {
    pagesLatest?: number;
    pagesAllVersions?: number;
    sessions?: number;
    observations?: number;
  };
  error?: string;
}

export interface MemorySearchResult {
  title: string;
  path: string;
  snippet?: string;
  score?: number;
  updatedAt?: string;
}

export interface MemoryPage {
  path: string;
  title: string;
  content: string;
  updatedAt?: string;
}

export interface MemoryHandoff {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  authorAgent?: string;
  targetAgent?: string;
  summary: string;
}

// ==========================================
// Paperclip & Multi-Agent Realtime Types (Issue #141)
// ==========================================

export type AgentStatus = 'idle' | 'running' | 'error' | 'paused' | 'offline' | string;

export interface PaperclipAgentTokenUsage {
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  totalTokens: number;
  unpricedTokens: number;
}

export interface PaperclipAgent {
  id: string;
  companyId: string;
  name: string;
  role: string;
  title?: string;
  status: AgentStatus;
  lifecycleState?: string;
  reportsTo?: string | null;
  adapterType?: string;
  model?: string;
  lastHeartbeatAt?: string;
  currentRunId?: string;
  currentIssueId?: string;
  currentIssueIdentifier?: string;
  currentIssueTitle?: string;
  runDurationMs?: number;
  lastError?: string;
  lastErrorDetails?: string;
  icon?: string | null;
  estimatedCostUsd?: number | null;
  reportedCostUsd?: number;
  tokenUsage?: PaperclipAgentTokenUsage;
}

export type IssueStatus = 'todo' | 'in_progress' | 'blocked' | 'in_review' | 'done' | string;
export type IssuePriority = 'low' | 'medium' | 'high' | 'critical' | string;

export interface PaperclipIssue {
  id: string;
  identifier: string;
  title: string;
  description?: string;
  status: IssueStatus;
  priority: IssuePriority;
  projectId?: string;
  projectName?: string;
  parentId?: string | null;
  assigneeAgentId?: string | null;
  assigneeAgentName?: string | null;
  executionRunId?: string | null;
  activeRecoveryAction?: {
    kind: string;
    nextAction?: string;
    wakePolicy?: {
      type: string;
      reason: string;
      preservesSourceAssignee?: boolean;
    };
  } | null;
  blocks?: Array<{
    id: string;
    identifier: string;
    title: string;
    status: string;
    priority: string;
  }>;
  blockedBy?: Array<{
    id: string;
    identifier: string;
    title: string;
    status: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface PaperclipRun {
  id: string;
  companyId: string;
  agentId: string;
  issueId?: string;
  scopeKind?: string;
  status: 'queued' | 'running' | 'succeeded' | 'failed' | string;
  startedAt: string;
  finishedAt?: string | null;
  durationMs?: number;
  error?: string | null;
  exitCode?: number | null;
  stderr?: string;
  execution?: {
    phase: string;
    cause: string;
    attempt: number;
    maxAttempts: number;
    lastConfirmedActivityAt?: string;
  };
  retryExhaustedReason?: string | null;
  estimatedCostUsd?: number | null;
}

export interface PaperclipModelCostBreakdown {
  model: string;
  canonicalModel: string | null;
  isPriced: boolean;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  eventCount: number;
  estimatedCostUsd: number | null;
}

export interface PaperclipCostSummary {
  totalEstimatedCostUsd: number;
  totalReportedCostUsd: number;
  totalInputTokens: number;
  totalCachedInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  unpricedTokens: number;
  unpricedEventsCount: number;
  totalEventsCount: number;
  budgetMonthlyUsd?: number;
  modelBreakdown: PaperclipModelCostBreakdown[];
}

export interface PaperclipProjectProgress {
  projectId: string;
  projectName: string;
  totalIssues: number;
  completedIssues: number;
  inProgressIssues: number;
  blockedIssues: number;
  todoIssues: number;
  percentage: number;
}

export type PrSlaStatus = 'pending_human' | 'delegated_sentinel' | 'approved' | 'closed' | 'merged';

export interface PrSlaInfo {
  firstSeenAt: number;
  slaExpiresAt: number;
  status: PrSlaStatus;
  timeRemainingMs: number;
  isExpired: boolean;
  delegatedToSentinel: boolean;
  paperclipIssueId?: string;
  paperclipIssueIdentifier?: string;
}

export interface EnrichedPullRequest {
  number: number;
  title: string;
  url: string;
  repo: string;
  headRefName?: string;
  author?: string;
  bodySummary?: string;
  issueIdentifier?: string;
  ciStatus: 'SUCCESS' | 'FAILURE' | 'PENDING' | 'UNKNOWN';
  ciWorkflowName?: string;
  ciDetailsUrl?: string;
  updatedAt?: string;
  sla?: PrSlaInfo;
}

export type PaperclipEventType =
  | 'agent.status_changed'
  | 'run.started'
  | 'run.finished'
  | 'run.failed'
  | 'issue.status_changed'
  | 'issue.blocked'
  | 'pr.opened'
  | 'pr.merged'
  | 'ci.failed'
  | 'stall.detected';

export interface PaperclipTimelineEvent {
  id: string;
  type: PaperclipEventType;
  timestamp: string;
  title: string;
  description: string;
  severity: 'info' | 'warning' | 'error' | 'success';
  agentName?: string;
  issueIdentifier?: string;
  issueUrl?: string;
  prUrl?: string;
  runId?: string;
  metadata?: Record<string, unknown>;
}

export interface DetectedStall {
  id: string;
  issueId: string;
  issueIdentifier: string;
  issueTitle: string;
  agentId: string;
  agentName: string;
  issueStatus: IssueStatus;
  lastActivityAt: string;
  inactiveMinutes: number;
  reason: string;
  recoverySuggestion?: string;
  detectedAt: string;
}

export interface PaperclipStateSnapshot {
  connected: boolean;
  lastPollAt: string;
  lastError?: string;
  companyId: string;
  paperclipUrl: string;
  paperclipPublicUrl?: string;
  agents: PaperclipAgent[];
  issues: PaperclipIssue[];
  activeRuns: PaperclipRun[];
  recentRuns: PaperclipRun[];
  projectsProgress: PaperclipProjectProgress[];
  openPrs: EnrichedPullRequest[];
  stalls: DetectedStall[];
  timeline: PaperclipTimelineEvent[];
  costSummary?: PaperclipCostSummary;
}

export interface LocalSubagent {
  id: string;
  name: string;
  type: 'research' | 'code-reviewer' | 'image-generator' | 'swarm-worker' | string;
  role?: string;
  status?: 'idle' | 'working' | 'thinking' | 'done' | 'error';
  action?: string;
  currentTask?: string;
  progress?: number;
  activeTool?: string;
  updatedAt?: string;
}

// ============================================================================
// Tipos para Ações em Lote do What's Next (Batch Triage & Delegation)
// ============================================================================

export type BatchActionType =
  | 'approve'
  | 'request_changes'
  | 'merge'
  | 'close'
  | 'refine'
  | 'reevaluate'
  | 'delegate_paperclip';

export interface BatchItemDecision {
  itemKey: string; // Ex: `${repo}#${number}`
  itemType: 'pr' | 'issue';
  repo: string;
  number: number;
  title: string;
  url?: string;
  branch?: string;
  action: BatchActionType;
  notes?: string;
  body?: string;
  targetAgent?: 'auto' | 'forge' | 'sentinel' | 'pai_kraken';
  linkedConversationId?: string;
}

export interface BatchDispatchItemResult {
  itemKey: string;
  action: string;
  success: boolean;
  message?: string;
  conversationId?: string;
  subproject?: string;
}

export interface BatchDispatchResult {
  success: boolean;
  total: number;
  successful: number;
  failed: number;
  results: BatchDispatchItemResult[];
}

export interface BrowserLiveTab {
  id: string;
  browserId: string | null;
  title: string;
  url: string;
  running: boolean;
  startedOn: number | null;
  timeAliveMs: number | null;
}

export interface BrowserLiveFrameMetadata {
  deviceWidth: number;
  deviceHeight: number;
  pageScaleFactor: number;
  scrollOffsetX: number;
  scrollOffsetY: number;
  timestamp: number;
}

export interface BrowserLiveFrame {
  targetId: string;
  url: string;
  title: string;
  data: string;
  mimeType: 'image/jpeg';
  metadata: BrowserLiveFrameMetadata;
  capturedAt: number;
  isLastSnapshot?: boolean;
}

export interface BrowserLiveHistoryEntry {
  targetId: string;
  url: string;
  title: string;
  seenAt: number;
}

export interface BrowserLiveSessionsResponse {
  available: boolean;
  browserlessConfigured: boolean;
  tabs: BrowserLiveTab[];
  activeTargetId: string | null;
  lastFrame: BrowserLiveFrame | null;
  history: BrowserLiveHistoryEntry[];
  error?: string;
}

export type BrowserLiveStreamState =
  | 'connecting'
  | 'streaming'
  | 'idle'
  | 'unavailable'
  | 'error';

export interface BrowserLiveStatusPayload {
  state: BrowserLiveStreamState;
  activeTargetId: string | null;
  message: string;
  tabCount: number;
}

export type BrowserLiveMouseButton = 'left' | 'right' | 'middle';

export type BrowserLiveSpecialKey =
  | 'Enter'
  | 'Backspace'
  | 'Tab'
  | 'Escape'
  | 'ArrowUp'
  | 'ArrowDown'
  | 'ArrowLeft'
  | 'ArrowRight'
  | 'Delete'
  | 'Home'
  | 'End'
  | 'PageUp'
  | 'PageDown'
  | 'Space';

export type BrowserLiveInputAction =
  | { type: 'click'; x: number; y: number; button?: BrowserLiveMouseButton }
  | { type: 'dblclick'; x: number; y: number; button?: BrowserLiveMouseButton }
  | { type: 'wheel'; x: number; y: number; deltaX: number; deltaY: number }
  | { type: 'text'; text: string }
  | { type: 'key'; key: BrowserLiveSpecialKey }
  | { type: 'navigate'; url: string }
  | { type: 'back' }
  | { type: 'reload' };

export interface BrowserLiveInputResult {
  ok: boolean;
  targetId: string;
  actionType: BrowserLiveInputAction['type'];
  error?: string;
}

export type BrowserLiveMobileDock = 'top' | 'bottom';

export type BrowserLiveDesktopDock =
  | 'bottom-left'
  | 'bottom-right'
  | 'top-left'
  | 'top-right';







