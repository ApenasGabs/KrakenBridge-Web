import type { 
  AccountInfo, 
  AuthStatus, 
  ChatImageAttachment,
  ChatOptions, 
  CloudflareAuthStatus, 
  ConversationSession, 
  McpServer, 
  ModelsConfig, 
  ProjectWorkspace, 
  QuotaStats, 
  UsageSource,
  MultiAccountQuotaOverview,
  RouteByModelResponse,
  ToolCall, 
  TurnTokens,
  GithubIssueItem,
  GithubPullRequestItem,
  ProjectOverview,
  TelemetryStackStatus,
  OutOfBoxSetupConfig,
  ApplySetupPayload,
  MemoryStatus,
  MemorySearchResult,
  MemoryPage,
  MemoryHandoff,
  EvolutionStatus,
  RefinePromptPayload,
  RefinePromptResponse,
  PaperclipStateSnapshot,
  PaperclipTimelineEvent,
  BatchItemDecision,
  BatchDispatchResult,
  BrowserLiveFrame,
  BrowserLiveInputAction,
  BrowserLiveInputResult,
  BrowserLiveSessionsResponse,
  BrowserLiveStatusPayload
} from '../types';

export interface SSECallbacks {
  onSessionStart?: (data: { conversation_id: string; reqId: string; subproject?: string; tags?: string[] }) => void;
  onSyncSnapshot?: (data: { text: string; thinking: string; toolCalls: ToolCall[]; conversation_id: string }) => void;
  onConnectionDrop?: () => void;
  onTextDelta?: (delta: string) => void;
  onThinkingDelta?: (delta: string) => void;
  onToolUpdate?: (tool: ToolCall) => void;
  onUsage?: (usage: TurnTokens) => void;
  onAuthRequired?: (data: { authUrl: string; reqId: string }) => void;
  onError?: (err: string) => void;
  onDone?: (data: { code: number; conversation_id: string }) => void;
}

function getApiBase(): string {
  // Se a rota no navegador for /chat ou /chat/, usa /chat/api, senão /api
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/chat')) {
    return '/chat/api';
  }
  return '/api';
}

function getStoredPinToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('kraken_pin_token');
}

function authHeaders(custom: Record<string, string> = {}): Record<string, string> {
  const token = getStoredPinToken();
  const headers: Record<string, string> = { ...custom };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

function notifyRequirePin() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('kraken_pin_token');
    window.dispatchEvent(new CustomEvent('kraken:require-pin'));
  }
}

async function fetchWithAuth(url: string, init?: RequestInit): Promise<Response> {
  const headers = authHeaders((init?.headers as Record<string, string>) || {});
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    try {
      const clone = res.clone();
      const body = await clone.json();
      if (body?.requirePin) {
        notifyRequirePin();
      }
    } catch {}
  }
  return res;
}

export const api = {
  getStoredPinToken,
  setPinToken(token: string) {
    localStorage.setItem('kraken_pin_token', token);
  },
  clearPinToken() {
    localStorage.removeItem('kraken_pin_token');
  },

  async getPinStatus(): Promise<{ required: boolean; authenticated?: boolean }> {
    const res = await fetchWithAuth(`${getApiBase()}/auth/pin/status`);
    return res.json();
  },

  async verifyPin(pin: string): Promise<{ success: boolean; token?: string; error?: string }> {
    const res = await fetch(`${getApiBase()}/auth/pin/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin })
    });
    return res.json();
  },

  async getConfig(): Promise<{ workspaceDir: string; codeServerPort: number }> {
    const res = await fetchWithAuth(`${getApiBase()}/config`);
    return res.json();
  },

  async getProjects(): Promise<{ projects: ProjectWorkspace[] }> {
    const res = await fetch(`${getApiBase()}/config/projects`, { headers: authHeaders() });
    return res.json();
  },

  async getModels(): Promise<ModelsConfig> {
    const res = await fetch(`${getApiBase()}/config/models`, { headers: authHeaders() });
    if (!res.ok) return {};
    return res.json();
  },

  async getQuotaStats(source?: UsageSource): Promise<QuotaStats> {
    const res = await fetch(`${getApiBase()}/quota${source ? `?source=${source}` : ''}`, { headers: authHeaders() });
    if (!res.ok) {
      throw new Error(`Erro ao buscar dados de cota (${res.status})`);
    }
    return res.json();
  },

  async refreshQuota(source?: UsageSource): Promise<{ ok: boolean; stats: QuotaStats }> {
    const res = await fetch(`${getApiBase()}/quota/refresh${source ? `?source=${source}` : ''}`, {
      method: 'POST',
      headers: authHeaders()
    });
    if (!res.ok) {
      throw new Error(`Erro ao consultar cota ao vivo (${res.status})`);
    }
    return res.json();
  },

  async getMultiAccountQuotaOverview(force = false): Promise<MultiAccountQuotaOverview> {
    const query = force ? '?force=true' : '';
    const res = await fetch(`${getApiBase()}/quota/accounts${query}`, { headers: authHeaders() });
    if (!res.ok) {
      throw new Error(`Erro ao buscar cotas multi-contas (${res.status})`);
    }
    return res.json();
  },

  async routeByModel(model: string, minQuotaThreshold = 5): Promise<RouteByModelResponse> {
    const res = await fetch(`${getApiBase()}/quota/route-by-model`, {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, minQuotaThreshold })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `Erro ao rotear por modelo (${res.status})`);
    }
    return res.json();
  },

  async syncQuota(data: {
    gemini?: { weeklyRemaining?: number; fiveHourRemaining?: number; weeklyHoursRemaining?: number; fiveHourMinutesRemaining?: number };
    claudeGpt?: { weeklyRemaining?: number; fiveHourRemaining?: number };
  }): Promise<{ ok: boolean; stats: QuotaStats }> {
    const res = await fetch(`${getApiBase()}/quota/sync`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data)
    });
    return res.json();
  },

  async getMcpServers(): Promise<McpServer[]> {
    const res = await fetch(`${getApiBase()}/mcp`, { headers: authHeaders() });
    if (!res.ok) return [];
    const data = await res.json();
    return data.servers || [];
  },

  async toggleMcpServer(name: string, enable: boolean): Promise<{ success: boolean; error?: string }> {
    const res = await fetch(`${getApiBase()}/mcp/toggle`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ name, enable })
    });
    return res.json();
  },

  async getMcpAuthUrl(name: string): Promise<{ authUrl?: string; instructions?: string; type?: string }> {
    const res = await fetch(`${getApiBase()}/mcp/auth-url?server=${encodeURIComponent(name)}`, {
      headers: authHeaders()
    });
    return res.json();
  },

  async exchangeMcpCode(name: string, code: string): Promise<{ success: boolean; message?: string; error?: string }> {
    const res = await fetch(`${getApiBase()}/mcp/exchange`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ server: name, code })
    });
    return res.json();
  },

  async addMcpServer(payload: {
    name: string;
    url: string;
    token?: string;
    headers?: Record<string, string>;
    description?: string;
  }): Promise<{ success: boolean; server?: McpServer; message?: string; error?: string }> {
    const res = await fetchWithAuth(`${getApiBase()}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({} as Record<string, unknown>));
    if (!res.ok) {
      return {
        success: false,
        error: String(data?.error || data?.message || `Erro HTTP ${res.status}`)
      };
    }
    return data as { success: boolean; server?: McpServer; message?: string; error?: string };
  },

  async removeMcpServer(name: string): Promise<{ success: boolean; message?: string; error?: string }> {
    const res = await fetchWithAuth(`${getApiBase()}/mcp/${encodeURIComponent(name)}`, {
      method: 'DELETE'
    });
    const data = await res.json().catch(() => ({} as Record<string, unknown>));
    if (!res.ok) {
      return {
        success: false,
        error: String(data?.error || data?.message || `Erro HTTP ${res.status}`)
      };
    }
    return data as { success: boolean; message?: string; error?: string };
  },

  async getAuthStatus(): Promise<AuthStatus> {
    const res = await fetch(`${getApiBase()}/auth/status`, { headers: authHeaders() });
    return res.json();
  },

  async getAccounts(): Promise<{ activeEmail: string | null; accounts: AccountInfo[] }> {
    const res = await fetch(`${getApiBase()}/auth/accounts`, { headers: authHeaders() });
    if (!res.ok) return { activeEmail: null, accounts: [] };
    return res.json();
  },

  async switchAccount(email: string): Promise<{ success: boolean; account?: AccountInfo; message?: string }> {
    const res = await fetch(`${getApiBase()}/auth/accounts/switch`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ email })
    });
    return res.json();
  },

  async removeAccount(email: string): Promise<{ success: boolean; wasActive?: boolean }> {
    const res = await fetch(`${getApiBase()}/auth/accounts/${encodeURIComponent(email)}`, {
      method: 'DELETE',
      headers: authHeaders()
    });
    return res.json();
  },

  async startAntigravityAuth(force?: boolean): Promise<{ authUrl?: string; message?: string; alreadyAuthenticated?: boolean; email?: string; error?: string }> {
    const res = await fetch(`${getApiBase()}/auth/antigravity/start`, { 
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ force: !!force })
    });
    const data = await res.json();
    if (!res.ok || data.status === 'error' || (data.error && !data.authUrl)) {
      throw new Error(data.error || data.message || 'Falha ao iniciar autenticação');
    }
    return data;
  },

  async submitAntigravityCode(code: string): Promise<{ success: boolean; message?: string; error?: string; email?: string; name?: string }> {
    const res = await fetch(`${getApiBase()}/auth/antigravity/submit-code`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ code })
    });
    const data = await res.json();
    if (!res.ok && !data.error && !data.message) {
      data.error = `Erro HTTP ${res.status}: ${res.statusText || 'Falha ao processar código'}`;
    }
    return data;
  },

  async startClaudeAuth(force?: boolean): Promise<{
    status: 'waiting_for_code' | 'already_authenticated' | 'error';
    alreadyAuthenticated?: boolean;
    authUrl?: string;
    email?: string;
    message?: string;
    error?: string;
  }> {
    const res = await fetch(`${getApiBase()}/auth/claude/start`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ force: !!force })
    });
    const data = await res.json();
    if (!res.ok || data.status === 'error' || (data.error && !data.authUrl)) {
      throw new Error(data.error || data.message || 'Falha ao iniciar autenticação Claude Code');
    }
    return data;
  },

  async submitClaudeCode(code: string): Promise<{
    success: boolean;
    status?: string;
    email?: string;
    name?: string;
    message?: string;
    error?: string;
  }> {
    const res = await fetch(`${getApiBase()}/auth/claude/submit-code`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ code })
    });
    const data = await res.json();
    if (!res.ok && !data.error && !data.message) {
      data.error = `Erro HTTP ${res.status}: ${res.statusText || 'Falha ao processar código do Claude'}`;
    }
    return data;
  },

  async getClaudeStatus(): Promise<{
    authenticated: boolean;
    email?: string | null;
    name?: string | null;
    authMethod?: string;
    hasToken?: boolean;
    hasKey?: boolean;
    loginExpiresAt?: string | null;
    error?: string;
  }> {
    const res = await fetch(`${getApiBase()}/auth/claude/status`, {
      headers: authHeaders()
    });
    return res.json();
  },

  async logoutClaude(): Promise<{ success: boolean; message?: string; error?: string }> {
    const res = await fetch(`${getApiBase()}/auth/claude/logout`, {
      method: 'POST',
      headers: authHeaders()
    });
    return res.json();
  },

  async getFileRaw(filePath: string, subproject?: string, conversationId?: string): Promise<{
    path: string;
    filename: string;
    extension: string;
    size: number;
    isMarkdown: boolean;
    content: string;
    source?: 'disk' | 'ai-memory' | 'history' | 'ai-memory-history';
    error?: string;
  }> {
    const params = new URLSearchParams({ path: filePath });
    if (subproject) params.set('subproject', subproject);
    if (conversationId) params.set('conversationId', conversationId);

    const res = await fetch(`${getApiBase()}/files/raw?${params.toString()}`, {
      headers: authHeaders()
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Erro ao carregar conteúdo do arquivo');
    }
    return data;
  },

  async saveFileRaw(filePath: string, content: string): Promise<{ ok: boolean; path: string; size: number; savedAt: string }> {
    const res = await fetch(`${getApiBase()}/files/raw`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ path: filePath, content })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Erro ao salvar o arquivo');
    }
    return data;
  },

  async saveApiKeys(keys: { geminiApiKey?: string; groqApiKey?: string; aistudioApiKey?: string }): Promise<{ success: boolean }> {
    const res = await fetch(`${getApiBase()}/auth/keys`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(keys)
    });
    return res.json();
  },

  async refinePrompt(payload: RefinePromptPayload, signal?: AbortSignal): Promise<RefinePromptResponse> {
    const res = await fetchWithAuth(`${getApiBase()}/chat/refine`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Falha ao refinar prompt (HTTP ${res.status})`);
    }
    return data as RefinePromptResponse;
  },

  async getGithubStatus(): Promise<{ authenticated: boolean; username?: string; hasToken?: boolean }> {
    const res = await fetch(`${getApiBase()}/auth/github/status`, { headers: authHeaders() });
    return res.json();
  },

  async startGithubDeviceFlow(): Promise<{ success: boolean; userCode?: string; verificationUri?: string; interval?: number; error?: string }> {
    const res = await fetch(`${getApiBase()}/auth/github/device/start`, {
      method: 'POST',
      headers: authHeaders()
    });
    return res.json();
  },

  async pollGithubDevice(): Promise<{ status: string; username?: string; interval?: number; error?: string }> {
    const res = await fetch(`${getApiBase()}/auth/github/device/poll`, { headers: authHeaders() });
    return res.json();
  },

  async saveGithubToken(token: string): Promise<{ success: boolean; username?: string; error?: string }> {
    const res = await fetch(`${getApiBase()}/auth/github/token`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ token })
    });
    return res.json();
  },

  async logoutGithub(): Promise<{ success: boolean; message?: string }> {
    const res = await fetch(`${getApiBase()}/auth/github/logout`, {
      method: 'POST',
      headers: authHeaders()
    });
    return res.json();
  },

  async getVercelStatus(): Promise<{ authenticated: boolean; username?: string; email?: string; name?: string; hasToken?: boolean; error?: string }> {
    const res = await fetch(`${getApiBase()}/auth/vercel/status`, { headers: authHeaders() });
    return res.json();
  },

  async startVercelDeviceFlow(): Promise<{ success: boolean; userCode?: string; verificationUri?: string; verificationUriComplete?: string; interval?: number; error?: string }> {
    const res = await fetch(`${getApiBase()}/auth/vercel/device/start`, {
      method: 'POST',
      headers: authHeaders()
    });
    return res.json();
  },

  async pollVercelDevice(): Promise<{ status: string; username?: string; email?: string; error?: string }> {
    const res = await fetch(`${getApiBase()}/auth/vercel/device/poll`, { headers: authHeaders() });
    return res.json();
  },

  async saveVercelToken(token: string): Promise<{ success: boolean; username?: string; email?: string; error?: string }> {
    const res = await fetch(`${getApiBase()}/auth/vercel/token`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ token })
    });
    return res.json();
  },

  async logoutVercel(): Promise<{ success: boolean; message?: string }> {
    const res = await fetch(`${getApiBase()}/auth/vercel/logout`, {
      method: 'POST',
      headers: authHeaders()
    });
    return res.json();
  },

  async getBackupDeployStatus(verify = false): Promise<import('../types').BackupDeployStatus> {
    const res = await fetch(`${getApiBase()}/auth/backup-deploy/status${verify ? '?verify=true' : ''}`, {
      headers: authHeaders()
    });
    return res.json();
  },

  async startBackupGithubDeviceFlow(): Promise<{
    success: boolean;
    userCode?: string;
    verificationUri?: string;
    interval?: number;
    error?: string;
  }> {
    const res = await fetch(`${getApiBase()}/auth/backup-deploy/github/device/start`, {
      method: 'POST',
      headers: authHeaders()
    });
    return res.json();
  },

  async pollBackupGithubDevice(): Promise<{ status: string; username?: string; interval?: number; error?: string }> {
    const res = await fetch(`${getApiBase()}/auth/backup-deploy/github/device/poll`, {
      headers: authHeaders()
    });
    return res.json();
  },

  async saveBackupGithubToken(token: string): Promise<{
    success: boolean;
    username?: string;
    name?: string;
    email?: string;
    error?: string;
  }> {
    const res = await fetch(`${getApiBase()}/auth/backup-deploy/github/token`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ token })
    });
    return res.json();
  },

  async logoutBackupGithub(): Promise<{ success: boolean; message?: string }> {
    const res = await fetch(`${getApiBase()}/auth/backup-deploy/github/logout`, {
      method: 'POST',
      headers: authHeaders()
    });
    return res.json();
  },

  async startBackupVercelDeviceFlow(): Promise<{
    success: boolean;
    userCode?: string;
    verificationUri?: string;
    verificationUriComplete?: string;
    interval?: number;
    error?: string;
  }> {
    const res = await fetch(`${getApiBase()}/auth/backup-deploy/vercel/device/start`, {
      method: 'POST',
      headers: authHeaders()
    });
    return res.json();
  },

  async pollBackupVercelDevice(): Promise<{
    status: string;
    username?: string;
    email?: string;
    interval?: number;
    error?: string;
  }> {
    const res = await fetch(`${getApiBase()}/auth/backup-deploy/vercel/device/poll`, {
      headers: authHeaders()
    });
    return res.json();
  },

  async saveBackupVercelToken(token: string, teamId?: string): Promise<{
    success: boolean;
    username?: string;
    email?: string;
    teamId?: string;
    error?: string;
  }> {
    const res = await fetch(`${getApiBase()}/auth/backup-deploy/vercel/token`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ token, teamId })
    });
    return res.json();
  },

  async logoutBackupVercel(): Promise<{ success: boolean; message?: string }> {
    const res = await fetch(`${getApiBase()}/auth/backup-deploy/vercel/logout`, {
      method: 'POST',
      headers: authHeaders()
    });
    return res.json();
  },

  async provisionBackupDeploy(
    payload: import('../types').ProvisionBackupDeployInput
  ): Promise<import('../types').ProvisionBackupDeployResult> {
    const res = await fetch(`${getApiBase()}/auth/backup-deploy/provision`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload)
    });
    return res.json();
  },

  async getCloudflareStatus(): Promise<CloudflareAuthStatus> {
    const res = await fetch(`${getApiBase()}/auth/cloudflare/status`, { headers: authHeaders() });
    return res.json();
  },

  async saveCloudflareToken(token: string, accountId?: string): Promise<{ success: boolean; accountId?: string; accountName?: string; email?: string; username?: string; error?: string }> {
    const res = await fetch(`${getApiBase()}/auth/cloudflare/token`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ token, accountId })
    });
    return res.json();
  },

  async logoutCloudflare(): Promise<{ success: boolean; message?: string }> {
    const res = await fetch(`${getApiBase()}/auth/cloudflare/logout`, {
      method: 'POST',
      headers: authHeaders()
    });
    return res.json();
  },

  async startCloudflareDeviceFlow(useKeyring = false): Promise<{
    success: boolean;
    userCode?: string;
    verificationUri?: string;
    verificationUriComplete?: string;
    expiresIn?: number;
    interval?: number;
    error?: string;
  }> {
    const res = await fetch(`${getApiBase()}/auth/cloudflare/device/start`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ useKeyring })
    });
    return res.json();
  },

  async pollCloudflareDeviceFlow(): Promise<{
    status: 'pending' | 'success' | 'expired' | 'denied' | 'error' | 'no_session';
    email?: string;
    accountName?: string;
    accountId?: string;
    error?: string;
  }> {
    const res = await fetch(`${getApiBase()}/auth/cloudflare/device/poll`, {
      headers: authHeaders()
    });
    return res.json();
  },

  async switchCloudflareMode(mode: 'oauth' | 'token'): Promise<{ success: boolean; message?: string }> {
    const res = await fetch(`${getApiBase()}/auth/cloudflare/mode`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ mode })
    });
    return res.json();
  },

  async setCloudflareKeyring(enabled: boolean): Promise<{ success: boolean; keyringEnabled?: boolean }> {
    const res = await fetch(`${getApiBase()}/auth/cloudflare/keyring`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ enabled })
    });
    return res.json();
  },

  async getConversations(): Promise<ConversationSession[]> {
    const res = await fetchWithAuth(`${getApiBase()}/conversations`);
    const data = await res.json();
    return data.conversations || [];
  },

  async getConversation(id: string): Promise<ConversationSession | null> {
    const res = await fetch(`${getApiBase()}/conversations/${id}`, { headers: authHeaders() });
    if (!res.ok) return null;
    const data = await res.json();
    return data.session;
  },

  async createConversation(data: Partial<ConversationSession> = {}): Promise<ConversationSession> {
    const res = await fetch(`${getApiBase()}/conversations`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data)
    });
    return res.json();
  },

  async renameConversation(id: string, title: string): Promise<{ success: boolean }> {
    const res = await fetch(`${getApiBase()}/conversations/${id}`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ title })
    });
    return res.json();
  },

  async updateConversation(id: string, data: { title?: string; subproject?: string; tags?: string[] }): Promise<{ session: ConversationSession }> {
    const res = await fetch(`${getApiBase()}/conversations/${id}`, {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data)
    });
    return res.json();
  },

  async deleteConversation(id: string): Promise<{ success: boolean }> {
    const res = await fetch(`${getApiBase()}/conversations/${id}`, {
      method: 'DELETE',
      headers: authHeaders()
    });
    return res.json();
  },

  async submitInlineAuth(reqId: string, code: string): Promise<{ status: string }> {
    const res = await fetch(`${getApiBase()}/chat/submit-auth`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ reqId, code })
    });
    return res.json();
  },

  async stopChat(conversationId?: string): Promise<{ status: string; terminated: number }> {
    const res = await fetch(`${getApiBase()}/chat/stop`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ conversationId })
    });
    return res.json();
  },

  /**
   * Consulta status de execução de uma conversa no backend
   */
  async getChatStatus(conversationId: string): Promise<{ conversationId: string; isRunning: boolean; agent?: string; model?: string; startTime?: number }> {
    const res = await fetch(`${getApiBase()}/chat/status/${encodeURIComponent(conversationId)}`, {
      headers: authHeaders()
    });
    if (!res.ok) {
      return { conversationId, isRunning: false };
    }
    return res.json();
  },

  /**
   * Re-acopla a uma stream SSE ativa após queda de conexão ou reload
   */
  async streamReconnect(
    conversationId: string,
    callbacks: SSECallbacks,
    abortSignal?: AbortSignal
  ): Promise<void> {
    const response = await fetch(`${getApiBase()}/chat/stream/${encodeURIComponent(conversationId)}`, {
      method: 'GET',
      headers: authHeaders({
        'Accept': 'text/event-stream'
      }),
      signal: abortSignal
    });

    if (!response.ok) {
      callbacks.onError?.(`Erro HTTP ${response.status} ao tentar reconectar.`);
      return;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      callbacks.onError?.('ReadableStream não suportado neste navegador.');
      return;
    }

    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let receivedDone = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;

        const dataStr = trimmed.slice(5).trim();
        if (!dataStr) continue;

        try {
          const parsed = JSON.parse(dataStr);

          if (parsed.event === 'sync_snapshot') {
            callbacks.onSyncSnapshot?.({
              text: parsed.text || '',
              thinking: parsed.thinking || '',
              toolCalls: parsed.toolCalls || [],
              conversation_id: parsed.conversation_id || conversationId
            });
          } else if (parsed.event === 'step_update' && parsed.step_update) {
            const su = parsed.step_update;
            if (su.step_type === 'agent_response') {
              if (su.text_delta) callbacks.onTextDelta?.(su.text_delta);
              if (su.thinking_delta) callbacks.onThinkingDelta?.(su.thinking_delta);
            } else if (su.step_type === 'thinking') {
              if (su.thinking_delta || su.text_delta) callbacks.onThinkingDelta?.(su.thinking_delta || su.text_delta);
            } else if (su.step_type === 'tool') {
              const params = su.tool_info?.parameters || {};
              const command = params.CommandLine 
                || (params.toolAction ? `${params.toolAction}${params.toolSummary ? ': ' + params.toolSummary : ''}` : '')
                || params.AbsolutePath 
                || params.TargetFile 
                || '';

              callbacks.onToolUpdate?.({
                step_index: su.step_index,
                name: su.tool_name || 'tool',
                command: command,
                action: params.toolAction,
                summary: params.toolSummary,
                args: params,
                output: su.tool_info?.output,
                state: su.state,
                duration: su.duration_seconds
              });
            }
          } else if (parsed.event === 'raw') {
            if (parsed.text) callbacks.onTextDelta?.(parsed.text + '\n');
          } else if (parsed.event === 'done') {
            receivedDone = true;
            callbacks.onDone?.(parsed);
          } else if (parsed.event === 'error') {
            receivedDone = true;
            callbacks.onError?.(parsed.error);
          }
        } catch {}
      }
    }

    if (!receivedDone && !abortSignal?.aborted) {
      callbacks.onConnectionDrop?.();
    }
  },

  /**
   * Stream de Chat com suporte a SSE via Fetch ReadableStream
   */
  async uploadChatImage(file: File, conversationId?: string): Promise<ChatImageAttachment> {
    const dataBase64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Falha ao ler arquivo de imagem.'));
        }
      };
      reader.onerror = () => reject(new Error('Erro ao ler arquivo de imagem.'));
      reader.readAsDataURL(file);
    });

    const res = await fetchWithAuth(`${getApiBase()}/files/upload-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: file.name || 'imagem.png',
        mimeType: file.type || undefined,
        dataBase64,
        conversationId
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.attachment) {
      throw new Error(data?.error || `Falha no upload da imagem (HTTP ${res.status})`);
    }
    return data.attachment as ChatImageAttachment;
  },

  async uploadChatAttachment(file: File, conversationId?: string): Promise<ChatImageAttachment> {
    const dataBase64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Falha ao ler arquivo selecionado.'));
        }
      };
      reader.onerror = () => reject(new Error('Erro ao ler arquivo selecionado.'));
      reader.readAsDataURL(file);
    });

    const res = await fetchWithAuth(`${getApiBase()}/files/upload-attachment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: file.name || 'arquivo',
        mimeType: file.type || undefined,
        dataBase64,
        conversationId
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.attachment) {
      throw new Error(data?.error || `Falha no upload do arquivo (HTTP ${res.status})`);
    }
    return data.attachment as ChatImageAttachment;
  },

  async streamChat(
    payload: {
      prompt: string;
      attachments?: ChatImageAttachment[];
      conversationId?: string;
      options: ChatOptions;
      force?: boolean;
    },
    callbacks: SSECallbacks,
    abortSignal?: AbortSignal
  ): Promise<void> {
    const body = {
      prompt: payload.prompt,
      attachments: payload.attachments && payload.attachments.length > 0 ? payload.attachments : undefined,
      conversationId: payload.conversationId,
      agent: payload.options.agent,
      model: payload.options.model,
      effort: payload.options.effort,
      mode: payload.options.mode,
      sandbox: payload.options.sandbox,
      skipPermissions: payload.options.skipPermissions,
      disableSlashCommands: payload.options.disableSlashCommands,
      subproject: payload.options.subproject || undefined,
      chatMode: payload.options.chatMode || undefined,
      accountEmail: payload.options.accountEmail || undefined,
      force: payload.force ?? false
    };

    const response = await fetch(`${getApiBase()}/chat`, {
      method: 'POST',
      headers: authHeaders({
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream'
      }),
      body: JSON.stringify(body),
      signal: abortSignal
    });

    if (!response.ok) {
      if (response.status === 401) {
        notifyRequirePin();
      }
      const errText = await response.text();
      let parsedErr: any = null;
      try {
        parsedErr = JSON.parse(errText);
      } catch {}

      if (response.status === 503 && parsedErr?.isDraining) {
        callbacks.onError?.(parsedErr.error || 'O sistema está em processo de reinício/drenagem (Pod Drain). O envio de novas mensagens está temporariamente pausado.');
        return;
      }

      callbacks.onError?.(`Erro HTTP ${response.status}: ${parsedErr?.error || errText}`);
      return;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      callbacks.onError?.('ReadableStream não suportado neste navegador.');
      return;
    }

    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let receivedDone = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;

        const dataStr = trimmed.slice(5).trim();
        if (!dataStr) continue;

        try {
          const parsed = JSON.parse(dataStr);

          if (parsed.event === 'session_start') {
            callbacks.onSessionStart?.(parsed);
          } else if (parsed.event === 'auth_required') {
            callbacks.onAuthRequired?.(parsed);
          } else if (parsed.event === 'step_update' && parsed.step_update) {
            const su = parsed.step_update;
            if (su.step_type === 'agent_response') {
              if (su.text_delta) {
                callbacks.onTextDelta?.(su.text_delta);
              }
              if (su.thinking_delta) {
                callbacks.onThinkingDelta?.(su.thinking_delta);
              }
            } else if (su.step_type === 'thinking') {
              if (su.thinking_delta || su.text_delta) {
                callbacks.onThinkingDelta?.(su.thinking_delta || su.text_delta);
              }
            } else if (su.step_type === 'tool') {
              const params = su.tool_info?.parameters || {};
              const command = params.CommandLine 
                || (params.toolAction ? `${params.toolAction}${params.toolSummary ? ': ' + params.toolSummary : ''}` : '')
                || params.AbsolutePath 
                || params.TargetFile 
                || '';

              callbacks.onToolUpdate?.({
                step_index: su.step_index,
                name: su.tool_name || 'tool',
                command: command,
                action: params.toolAction,
                summary: params.toolSummary,
                args: params,
                output: su.tool_info?.output,
                state: su.state,
                duration: su.duration_seconds
              });
            }
          } else if (parsed.event === 'result') {
            if (parsed.result?.usage) {
              callbacks.onUsage?.(parsed.result.usage);
            }
          } else if (parsed.event === 'raw') {
            if (parsed.text) callbacks.onTextDelta?.(parsed.text + '\n');
          } else if (parsed.event === 'interrupted') {
            callbacks.onTextDelta?.('\n\n*(Interrompido por novo envio forçado)*');
            receivedDone = true;
            callbacks.onDone?.({ code: 130, conversation_id: payload.conversationId || '' });
          } else if (parsed.event === 'done') {
            receivedDone = true;
            callbacks.onDone?.(parsed);
          } else if (parsed.event === 'error') {
            receivedDone = true;
            callbacks.onError?.(parsed.error);
          }
        } catch {
          // ignore non-json payload in SSE stream
        }
      }
    }

    if (!receivedDone && !abortSignal?.aborted) {
      callbacks.onConnectionDrop?.();
    }
  },

  // Métodos do Dashboard What's Next & Central de Revisão de PRs
  async getGithubOverview(force = false): Promise<ProjectOverview> {
    const res = await fetch(`${getApiBase()}/projects/github/overview${force ? '?force=true' : ''}`, {
      headers: authHeaders()
    });
    if (!res.ok) {
      throw new Error(`Falha ao obter overview de projetos do GitHub (${res.status})`);
    }
    return res.json();
  },

  async getGithubIssues(force = false): Promise<{ issues: GithubIssueItem[]; count: number }> {
    const res = await fetch(`${getApiBase()}/projects/github/issues${force ? '?force=true' : ''}`, {
      headers: authHeaders()
    });
    if (!res.ok) {
      throw new Error(`Falha ao obter issues do GitHub (${res.status})`);
    }
    return res.json();
  },

  async getGithubPrs(force = false): Promise<{ prs: GithubPullRequestItem[]; count: number }> {
    const res = await fetch(`${getApiBase()}/projects/github/prs${force ? '?force=true' : ''}`, {
      headers: authHeaders()
    });
    if (!res.ok) {
      throw new Error(`Falha ao obter PRs do GitHub (${res.status})`);
    }
    const data = await res.json();
    const prsList = data.prs || data.pullRequests || [];
    return {
      prs: prsList,
      count: typeof data.count === 'number' ? data.count : prsList.length
    };
  },

  async actionGithubPr(
    repo: string, 
    prNumber: number, 
    action: 'approve' | 'merge' | 'close', 
    mergeMethod?: string
  ): Promise<{ success: boolean; message?: string; output?: string }> {
    const res = await fetch(`${getApiBase()}/projects/github/prs/action`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ repo, prNumber, action, mergeMethod })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || data.message || `Falha ao executar ação ${action} na PR #${prNumber}`);
    }
    return data;
  },

  async actionGithubIssue(
    repo: string,
    issueNumber: number,
    action: 'close' = 'close',
    stateReason?: 'completed' | 'not_planned'
  ): Promise<{ success: boolean; message?: string }> {
    const res = await fetch(`${getApiBase()}/projects/github/issues/action`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ repo, issueNumber, action, stateReason })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || data.message || `Falha ao executar ação na Issue #${issueNumber}`);
    }
    return data;
  },

  async closeGithubIssue(
    repo: string,
    issueNumber: number,
    stateReason?: 'completed' | 'not_planned'
  ): Promise<{ success: boolean; message?: string }> {
    return this.actionGithubIssue(repo, issueNumber, 'close', stateReason);
  },

  async reviewGithubPr(data: {
    repo: string;
    prNumber: number;
    prTitle?: string;
    prUrl?: string;
    branch?: string;
    comment: string;
  }): Promise<{ success: boolean; conversationId: string; isNewSession: boolean; subproject?: string; suggestedPrompt: string }> {
    const res = await fetch(`${getApiBase()}/projects/github/prs/review`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data)
    });
    const result = await res.json();
    if (!res.ok || !result.success) {
      throw new Error(result.error || `Falha ao enviar revisão para a PR #${data.prNumber}`);
    }
    return result;
  },

  async resolveGithubIssue(data: {
    repo: string;
    issueNumber: number;
    title: string;
    url?: string;
    body?: string;
    subproject?: string;
  }): Promise<{ success: boolean; conversationId: string; subproject: string; suggestedPrompt: string }> {
    const res = await fetch(`${getApiBase()}/projects/github/issues/resolve`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(data)
    });
    const result = await res.json();
    if (!res.ok || !result.success) {
      throw new Error(result.error || `Falha ao iniciar resolução da Issue #${data.issueNumber}`);
    }
    return result;
  },

  async dispatchBatchWhatsNext(items: BatchItemDecision[]): Promise<BatchDispatchResult> {
    const res = await fetch(`${getApiBase()}/projects/github/batch-dispatch`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ items })
    });
    const result = await res.json();
    if (!res.ok || !result.success) {
      throw new Error(result.error || 'Falha ao processar ações em lote do What\'s Next');
    }
    return result;
  },

  async getTelemetryStatus(): Promise<TelemetryStackStatus> {
    const res = await fetch(`${getApiBase()}/system/telemetry`, {
      headers: authHeaders()
    });
    if (!res.ok) {
      throw new Error(`Falha ao consultar telemetria (${res.status})`);
    }
    return res.json();
  },

  async provisionTelemetry(): Promise<{ success: boolean; message: string; enforcedCgroups?: string[] }> {
    const res = await fetch(`${getApiBase()}/system/telemetry/provision`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' })
    });
    return res.json();
  },

  async getSetupConfig(): Promise<OutOfBoxSetupConfig> {
    const res = await fetch(`${getApiBase()}/system/setup`, {
      headers: authHeaders()
    });
    if (!res.ok) {
      throw new Error(`Falha ao carregar configurações de setup (${res.status})`);
    }
    return res.json();
  },

  async applySetupConfig(payload: ApplySetupPayload): Promise<{
    success: boolean;
    config: OutOfBoxSetupConfig;
    provisionResult?: { success: boolean; message: string };
  }> {
    const res = await fetch(`${getApiBase()}/system/setup/apply`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload)
    });
    return res.json();
  },

  async startSetupChat(customNotes?: string): Promise<{
    success: boolean;
    conversationId: string;
    suggestedPrompt: string;
  }> {
    const res = await fetch(`${getApiBase()}/system/setup/start-chat`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ customNotes })
    });
    const result = await res.json();
    if (!res.ok || !result.success) {
      throw new Error(result.error || 'Falha ao iniciar chat de configuração');
    }
    return result;
  },

  async getMemoryStatus(): Promise<MemoryStatus> {
    const res = await fetchWithAuth(`${getApiBase()}/memory/status`);
    if (!res.ok) throw new Error('Falha ao obter status da memória');
    return res.json();
  },

  async getMemoryBriefing(workspace = 'default', project = 'scratch'): Promise<any> {
    const res = await fetchWithAuth(`${getApiBase()}/memory/briefing?workspace=${encodeURIComponent(workspace)}&project=${encodeURIComponent(project)}`);
    if (!res.ok) throw new Error('Falha ao obter briefing da memória');
    return res.json();
  },

  async searchMemory(query: string, limit = 20): Promise<MemorySearchResult[]> {
    const res = await fetchWithAuth(`${getApiBase()}/memory/search?q=${encodeURIComponent(query)}&limit=${limit}`);
    if (!res.ok) throw new Error('Falha na busca da memória');
    return res.json();
  },

  async getRecentMemoryPages(limit = 20): Promise<MemorySearchResult[]> {
    const res = await fetchWithAuth(`${getApiBase()}/memory/recent?limit=${limit}`);
    if (!res.ok) throw new Error('Falha ao listar páginas recentes da memória');
    return res.json();
  },

  async getMemoryPage(path: string): Promise<MemoryPage> {
    const res = await fetchWithAuth(`${getApiBase()}/memory/page?path=${encodeURIComponent(path)}`);
    if (!res.ok) throw new Error('Falha ao carregar página da memória');
    return res.json();
  },

  async saveMemoryPage(data: { path: string; body: string; tags?: string[]; pinned?: boolean }): Promise<any> {
    const res = await fetchWithAuth(`${getApiBase()}/memory/page`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error('Falha ao gravar página na memória');
    return res.json();
  },

  async getMemoryHandoffs(): Promise<MemoryHandoff[]> {
    const res = await fetchWithAuth(`${getApiBase()}/memory/handoffs`);
    if (!res.ok) throw new Error('Falha ao listar handoffs da memória');
    return res.json();
  },

  async getEvolutionStatus(): Promise<EvolutionStatus> {
    const res = await fetchWithAuth(`${getApiBase()}/system/evolution/status`);
    if (!res.ok) throw new Error('Falha ao obter status de auto-evolução');
    return res.json();
  },

  async checkHealth(): Promise<{ status: string; uptime?: number }> {
    const res = await fetch(`${getApiBase()}/health`);
    if (!res.ok) throw new Error('Serviço offline ou indisponível');
    return res.json();
  },

  // Notificações Web Push & PWA
  async getVapidPublicKey(): Promise<{ publicKey: string }> {
    const res = await fetchWithAuth(`${getApiBase()}/notifications/vapid-public-key`);
    if (!res.ok) throw new Error('Falha ao obter chave pública VAPID');
    return res.json();
  },

  async subscribePush(subscription: any): Promise<{ success: boolean; activeSubscriptions: number }> {
    const res = await fetchWithAuth(`${getApiBase()}/notifications/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription })
    });
    if (!res.ok) throw new Error('Falha ao registrar assinatura push');
    return res.json();
  },

  async unsubscribePush(endpoint: string): Promise<{ success: boolean }> {
    const res = await fetchWithAuth(`${getApiBase()}/notifications/unsubscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint })
    });
    if (!res.ok) throw new Error('Falha ao remover assinatura push');
    return res.json();
  },

  async sendTestPushNotification(payload?: { title?: string; body?: string }): Promise<{ success: boolean; sent: number }> {
    const res = await fetchWithAuth(`${getApiBase()}/notifications/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {})
    });
    if (!res.ok) throw new Error('Falha ao enviar notificação de teste');
    return res.json();
  },

  async getNotificationStatus(): Promise<{ configured: boolean; activeSubscriptions: number }> {
    const res = await fetchWithAuth(`${getApiBase()}/notifications/status`);
    if (!res.ok) throw new Error('Falha ao consultar status de notificações');
    return res.json();
  },

  async getCoucouStatus(): Promise<{
    success: boolean;
    running: boolean;
    port: number;
    host: string;
    fingerprint: string;
    token: string;
    pairingUri: string;
    qrCodeDataUrl: string;
    clientCount: number;
    deviceName: string;
    pairedAt: number | null;
  }> {
    const res = await fetchWithAuth(`${getApiBase()}/coucou/status`);
    if (!res.ok) throw new Error('Falha ao consultar status do Coucou Link');
    return res.json();
  },

  async resetCoucouToken(): Promise<{
    success: boolean;
    token: string;
    pairingUri: string;
    qrCodeDataUrl: string;
  }> {
    const res = await fetchWithAuth(`${getApiBase()}/coucou/reset-token`, {
      method: 'POST'
    });
    if (!res.ok) throw new Error('Falha ao resetar pareamento do Coucou');
    return res.json();
  },

  async sendCoucouDecision(fingerprint: string, decision: 'allow' | 'deny'): Promise<{ success: boolean; message: string }> {
    const res = await fetchWithAuth(`${getApiBase()}/coucou/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fingerprint, decision })
    });
    return res.json();
  },

  async getSystemVersion(): Promise<{
    success: boolean;
    currentVersion: string;
    latestVersion: string;
    hasUpdate: boolean;
    policy: 'auto' | 'pinned';
    pinnedVersion: string | null;
    releases: Array<{
      tag: string;
      name: string;
      changelog: string;
      publishedAt: string;
      isCurrent: boolean;
      isLatest: boolean;
    }>;
    lastCheckedAt: string;
  }> {
    const res = await fetchWithAuth(`${getApiBase()}/system/version`);
    if (!res.ok) throw new Error('Falha ao consultar versão do sistema');
    return res.json();
  },

  async setSystemVersionPolicy(policy: 'auto' | 'pinned', pinnedVersion?: string | null): Promise<{ success: boolean; policy: any }> {
    const res = await fetchWithAuth(`${getApiBase()}/system/version/policy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ policy, pinnedVersion })
    });
    if (!res.ok) throw new Error('Falha ao atualizar política de versão');
    return res.json();
  },

  async updateSystemVersion(targetTag?: string): Promise<{ success: boolean; message: string; targetVersion: string }> {
    const res = await fetchWithAuth(`${getApiBase()}/system/version/update`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetTag })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Falha ao atualizar sistema');
    }
    return res.json();
  },

  // ==========================================
  // Paperclip & Multi-Agent Realtime (Issue #141)
  // ==========================================

  async getPaperclipStatus(): Promise<PaperclipStateSnapshot> {
    const res = await fetchWithAuth(`${getApiBase()}/paperclip/status`);
    if (!res.ok) throw new Error('Falha ao obter status do Paperclip');
    return res.json();
  },

  async getPaperclipSummary(): Promise<{ summary: string }> {
    const res = await fetchWithAuth(`${getApiBase()}/paperclip/summary`);
    if (!res.ok) throw new Error('Falha ao obter resumo do Paperclip');
    return res.json();
  },

  async pollPaperclip(): Promise<{ success: boolean; snapshot: PaperclipStateSnapshot }> {
    const res = await fetchWithAuth(`${getApiBase()}/paperclip/poll`, {
      method: 'POST'
    });
    if (!res.ok) throw new Error('Falha ao acionar sincronização do Paperclip');
    return res.json();
  },

  async simulatePaperclipEvent(type: 'error' | 'blocked' | 'stall' | 'ci_failed'): Promise<{ success: boolean; event?: PaperclipTimelineEvent; error?: string }> {
    const res = await fetchWithAuth(`${getApiBase()}/paperclip/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type })
    });
    if (!res.ok) throw new Error('Falha ao simular evento no Paperclip');
    return res.json();
  },

  async sendPaperclipAction(action: string, agentId?: string, issueId?: string): Promise<{ success: boolean; result?: unknown; error?: string }> {
    const res = await fetchWithAuth(`${getApiBase()}/paperclip/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, agentId, issueId })
    });
    if (!res.ok) throw new Error('Falha ao executar ação no Paperclip');
    return res.json();
  },

  createPaperclipEventSource(
    onStatus: (data: PaperclipStateSnapshot) => void,
    onEvent: (event: PaperclipTimelineEvent) => void,
    onError?: (err: Event | unknown) => void
  ): EventSource {
    const token = getStoredPinToken();
    const url = `${getApiBase()}/paperclip/stream${token ? `?token=${encodeURIComponent(token)}` : ''}`;
    const es = new EventSource(url);

    es.addEventListener('status', (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        onStatus(data);
      } catch (err) {
        console.warn('[SSE] Erro ao deserializar status do Paperclip:', err);
      }
    });

    es.addEventListener('paperclip_event', (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        onEvent(data);
      } catch (err) {
        console.warn('[SSE] Erro ao deserializar evento da timeline:', err);
      }
    });

    es.onerror = (err) => {
      if (onError) onError(err);
    };

    return es;
  },

  async getBrowserLiveSessions(targetId?: string | null): Promise<BrowserLiveSessionsResponse> {
    const query = targetId ? `?targetId=${encodeURIComponent(targetId)}` : '';
    const res = await fetchWithAuth(`${getApiBase()}/browser-live/sessions${query}`);
    if (!res.ok) throw new Error('Falha ao consultar sessões do navegador ao vivo');
    return res.json();
  },

  createBrowserLiveEventSource(
    options: { targetId?: string | null; quality?: number; maxWidth?: number; maxHeight?: number },
    callbacks: {
      onSessions?: (data: BrowserLiveSessionsResponse) => void;
      onFrame?: (frame: BrowserLiveFrame) => void;
      onStatus?: (status: BrowserLiveStatusPayload) => void;
      onError?: (err: Event | unknown) => void;
    }
  ): EventSource {
    const params = new URLSearchParams();
    const token = getStoredPinToken();
    if (token) params.set('token', token);
    if (options.targetId) params.set('targetId', options.targetId);
    if (options.quality) params.set('quality', String(options.quality));
    if (options.maxWidth) params.set('maxWidth', String(options.maxWidth));
    if (options.maxHeight) params.set('maxHeight', String(options.maxHeight));

    const query = params.toString();
    const url = `${getApiBase()}/browser-live/stream${query ? `?${query}` : ''}`;
    const es = new EventSource(url);

    es.addEventListener('sessions', (e: MessageEvent) => {
      try {
        callbacks.onSessions?.(JSON.parse(e.data) as BrowserLiveSessionsResponse);
      } catch (err) {
        console.warn('[SSE] Erro ao deserializar sessões do BrowserLive:', err);
      }
    });

    es.addEventListener('frame', (e: MessageEvent) => {
      try {
        callbacks.onFrame?.(JSON.parse(e.data) as BrowserLiveFrame);
      } catch (err) {
        console.warn('[SSE] Erro ao deserializar frame do BrowserLive:', err);
      }
    });

    es.addEventListener('status', (e: MessageEvent) => {
      try {
        callbacks.onStatus?.(JSON.parse(e.data) as BrowserLiveStatusPayload);
      } catch (err) {
        console.warn('[SSE] Erro ao deserializar status do BrowserLive:', err);
      }
    });

    es.onerror = (err) => {
      callbacks.onError?.(err);
    };

    return es;
  },

  async sendBrowserLiveInput(
    targetId: string,
    action: BrowserLiveInputAction
  ): Promise<BrowserLiveInputResult> {
    const res = await fetchWithAuth(`${getApiBase()}/browser-live/input`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetId, action })
    });
    const data = (await res.json().catch(() => null)) as BrowserLiveInputResult | null;
    if (!res.ok) {
      return {
        ok: false,
        targetId,
        actionType: action.type,
        error: data?.error || `Erro HTTP ${res.status} ao enviar interação`
      };
    }
    return data ?? { ok: true, targetId, actionType: action.type };
  }
};

