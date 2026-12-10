import type {
  BrowserLiveFrame,
  BrowserLiveFrameMetadata,
  BrowserLiveHistoryEntry,
  BrowserLiveInputAction,
  BrowserLiveInputResult,
  BrowserLiveMouseButton,
  BrowserLiveSessionsResponse,
  BrowserLiveSpecialKey,
  BrowserLiveStatusPayload,
  BrowserLiveStreamEvent,
  BrowserLiveStreamOptions,
  BrowserLiveTab
} from '../types/browserLive.js';

interface RawBrowserlessEntry {
  id?: unknown;
  browserId?: unknown;
  title?: unknown;
  url?: unknown;
  type?: unknown;
  running?: unknown;
  startedOn?: unknown;
  timeAliveMs?: unknown;
}

interface CdpWebSocketLike {
  readonly readyState: number;
  send: (data: string) => void;
  close: () => void;
  addEventListener: (type: string, listener: (event: { data?: unknown }) => void) => void;
}

interface BrowserLiveServiceDeps {
  baseUrl?: string;
  token?: string;
  pollIntervalMs?: number;
  requestTimeoutMs?: number;
  fetchFn?: typeof fetch;
  createWebSocket?: (url: string) => CdpWebSocketLike;
}

interface StreamSubscriber {
  id: string;
  preferredTargetId: string | null;
  activeTargetId: string | null;
  quality: number;
  maxWidth: number;
  maxHeight: number;
  emit: (event: BrowserLiveStreamEvent) => void;
}

interface ActiveCdpConnection {
  targetId: string;
  ws: CdpWebSocketLike;
  seq: number;
  quality: number;
  maxWidth: number;
  maxHeight: number;
  closed: boolean;
}

const DEFAULT_BROWSERLESS_URL = 'http://192.168.31.5:9222';
const DEFAULT_BROWSERLESS_TOKEN = 'kraken_cdp_secret';
const DEFAULT_POLL_INTERVAL_MS = 1500;
const DEFAULT_REQUEST_TIMEOUT_MS = 3000;
const MAX_HISTORY_ITEMS = 12;
const TARGET_ID_PATTERN = /^[A-Za-z0-9_-]{4,128}$/;
const MAX_COORD = 10000;
const MAX_WHEEL_DELTA = 4000;
const MAX_INPUT_TEXT_LENGTH = 2000;
const MAX_NAVIGATE_URL_LENGTH = 2048;

interface SpecialKeyDefinition {
  key: string;
  code: string;
  keyCode: number;
  text?: string;
}

const SPECIAL_KEY_DEFS: Record<BrowserLiveSpecialKey, SpecialKeyDefinition> = {
  Enter: { key: 'Enter', code: 'Enter', keyCode: 13, text: '\r' },
  Backspace: { key: 'Backspace', code: 'Backspace', keyCode: 8 },
  Tab: { key: 'Tab', code: 'Tab', keyCode: 9 },
  Escape: { key: 'Escape', code: 'Escape', keyCode: 27 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  Delete: { key: 'Delete', code: 'Delete', keyCode: 46 },
  Home: { key: 'Home', code: 'Home', keyCode: 36 },
  End: { key: 'End', code: 'End', keyCode: 35 },
  PageUp: { key: 'PageUp', code: 'PageUp', keyCode: 33 },
  PageDown: { key: 'PageDown', code: 'PageDown', keyCode: 34 },
  Space: { key: ' ', code: 'Space', keyCode: 32, text: ' ' }
};

const isValidCoordinate = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_COORD;

const parseMouseButton = (value: unknown): BrowserLiveMouseButton =>
  value === 'right' || value === 'middle' ? value : 'left';

const isSafeHttpNavigateUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_NAVIGATE_URL_LENGTH) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export const validateBrowserLiveInputAction = (raw: unknown): BrowserLiveInputAction | null => {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  const type = candidate.type;

  if (type === 'click' || type === 'dblclick') {
    if (!isValidCoordinate(candidate.x) || !isValidCoordinate(candidate.y)) return null;
    return {
      type,
      x: Math.round(candidate.x),
      y: Math.round(candidate.y),
      button: parseMouseButton(candidate.button)
    };
  }

  if (type === 'wheel') {
    if (!isValidCoordinate(candidate.x) || !isValidCoordinate(candidate.y)) return null;
    const rawDeltaX = typeof candidate.deltaX === 'number' ? candidate.deltaX : 0;
    const rawDeltaY = typeof candidate.deltaY === 'number' ? candidate.deltaY : 0;
    if (!Number.isFinite(rawDeltaX) || !Number.isFinite(rawDeltaY)) return null;
    return {
      type: 'wheel',
      x: Math.round(candidate.x),
      y: Math.round(candidate.y),
      deltaX: Math.max(-MAX_WHEEL_DELTA, Math.min(MAX_WHEEL_DELTA, Math.round(rawDeltaX))),
      deltaY: Math.max(-MAX_WHEEL_DELTA, Math.min(MAX_WHEEL_DELTA, Math.round(rawDeltaY)))
    };
  }

  if (type === 'text') {
    if (typeof candidate.text !== 'string') return null;
    if (candidate.text.length === 0 || candidate.text.length > MAX_INPUT_TEXT_LENGTH) return null;
    return { type: 'text', text: candidate.text };
  }

  if (type === 'key') {
    if (typeof candidate.key !== 'string') return null;
    if (!Object.prototype.hasOwnProperty.call(SPECIAL_KEY_DEFS, candidate.key)) return null;
    return { type: 'key', key: candidate.key as BrowserLiveSpecialKey };
  }

  if (type === 'navigate') {
    if (!isSafeHttpNavigateUrl(candidate.url)) return null;
    return { type: 'navigate', url: candidate.url.trim() };
  }

  if (type === 'back' || type === 'reload') {
    return { type };
  }

  return null;
};

const clamp = (value: number, min: number, max: number, fallback: number): number => {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
};

export const isValidTargetId = (value: unknown): value is string =>
  typeof value === 'string' && TARGET_ID_PATTERN.test(value);

const normalizeBaseUrl = (rawUrl: string): string => rawUrl.trim().replace(/\/+$/, '');

const toWebSocketBaseUrl = (httpBaseUrl: string): string => {
  if (httpBaseUrl.startsWith('https://')) {
    return `wss://${httpBaseUrl.slice('https://'.length)}`;
  }
  if (httpBaseUrl.startsWith('http://')) {
    return `ws://${httpBaseUrl.slice('http://'.length)}`;
  }
  return httpBaseUrl;
};

const isInternalNonRenderableUrl = (url: string): boolean => {
  const lowered = url.toLowerCase();
  return (
    lowered.startsWith('devtools://') ||
    lowered.startsWith('chrome-extension://') ||
    lowered.startsWith('chrome://')
  );
};

const isMeaningfulUrl = (url: string): boolean => {
  const trimmed = url.trim();
  return trimmed.length > 0 && trimmed !== 'about:blank' && !isInternalNonRenderableUrl(trimmed);
};

const parseTabsFromEntries = (entries: unknown): BrowserLiveTab[] => {
  if (!Array.isArray(entries)) return [];

  const deduped = new Map<string, BrowserLiveTab>();
  for (const item of entries) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as RawBrowserlessEntry;
    if (raw.type !== 'page') continue;
    if (!isValidTargetId(raw.id)) continue;

    const url = typeof raw.url === 'string' ? raw.url : 'about:blank';
    if (isInternalNonRenderableUrl(url)) continue;

    const tab: BrowserLiveTab = {
      id: raw.id,
      browserId: typeof raw.browserId === 'string' ? raw.browserId : null,
      title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : url,
      url,
      running: typeof raw.running === 'boolean' ? raw.running : true,
      startedOn: typeof raw.startedOn === 'number' && Number.isFinite(raw.startedOn) ? raw.startedOn : null,
      timeAliveMs: typeof raw.timeAliveMs === 'number' && Number.isFinite(raw.timeAliveMs) ? raw.timeAliveMs : null
    };
    deduped.set(tab.id, tab);
  }

  return Array.from(deduped.values()).sort((a, b) => {
    const aMeaningful = isMeaningfulUrl(a.url) ? 1 : 0;
    const bMeaningful = isMeaningfulUrl(b.url) ? 1 : 0;
    if (aMeaningful !== bMeaningful) return bMeaningful - aMeaningful;
    return (b.startedOn ?? 0) - (a.startedOn ?? 0);
  });
};

export class BrowserLiveService {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly pollIntervalMs: number;
  private readonly requestTimeoutMs: number;
  private readonly fetchFn: typeof fetch;
  private readonly createWebSocket: (url: string) => CdpWebSocketLike;

  private readonly subscribers = new Map<string, StreamSubscriber>();
  private readonly cdpConnections = new Map<string, ActiveCdpConnection>();
  private readonly history: BrowserLiveHistoryEntry[] = [];
  private latestTabs: BrowserLiveTab[] = [];
  private lastFrame: BrowserLiveFrame | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private pollInFlight = false;
  private subscriberSeq = 0;

  constructor(deps: BrowserLiveServiceDeps = {}) {
    const rawBase = deps.baseUrl ?? process.env.BROWSERLESS_URL ?? DEFAULT_BROWSERLESS_URL;
    this.baseUrl = normalizeBaseUrl(rawBase);
    this.token = (deps.token ?? process.env.BROWSERLESS_TOKEN ?? DEFAULT_BROWSERLESS_TOKEN).trim();
    this.pollIntervalMs = deps.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    this.requestTimeoutMs = deps.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
    this.fetchFn = deps.fetchFn ?? fetch;
    this.createWebSocket =
      deps.createWebSocket ?? ((url: string) => new WebSocket(url) as unknown as CdpWebSocketLike);
  }

  private buildAuthenticatedUrl(pathname: string, ws = false): string {
    const root = ws ? toWebSocketBaseUrl(this.baseUrl) : this.baseUrl;
    const query = this.token ? `?token=${encodeURIComponent(this.token)}` : '';
    return `${root}${pathname}${query}`;
  }

  private recordHistory(tabs: BrowserLiveTab[]): void {
    const now = Date.now();
    for (const tab of tabs) {
      if (!isMeaningfulUrl(tab.url)) continue;
      const top = this.history[0];
      if (top && top.url === tab.url && top.targetId === tab.id) {
        top.title = tab.title;
        continue;
      }
      const existingIndex = this.history.findIndex(
        (entry) => entry.url === tab.url && entry.targetId === tab.id
      );
      if (existingIndex >= 0) {
        this.history.splice(existingIndex, 1);
      }
      this.history.unshift({
        targetId: tab.id,
        url: tab.url,
        title: tab.title,
        seenAt: now
      });
      if (this.history.length > MAX_HISTORY_ITEMS) {
        this.history.length = MAX_HISTORY_ITEMS;
      }
    }
  }

  private async fetchJsonWithTimeout(url: string): Promise<{ ok: boolean; status: number; data: unknown }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.requestTimeoutMs);
    try {
      const response = await this.fetchFn(url, { signal: controller.signal });
      if (!response.ok) {
        return { ok: false, status: response.status, data: null };
      }
      const data = await response.json();
      return { ok: true, status: response.status, data };
    } finally {
      clearTimeout(timer);
    }
  }

  public async getSessionsSnapshot(preferredTargetId?: string | null): Promise<BrowserLiveSessionsResponse> {
    if (!this.baseUrl) {
      return {
        available: false,
        browserlessConfigured: false,
        tabs: [],
        activeTargetId: null,
        lastFrame: this.lastFrame,
        history: [...this.history],
        error: 'BROWSERLESS_URL não configurado.'
      };
    }

    try {
      let res = await this.fetchJsonWithTimeout(this.buildAuthenticatedUrl('/sessions'));
      if (!res.ok) {
        res = await this.fetchJsonWithTimeout(this.buildAuthenticatedUrl('/json/list'));
      }
      if (!res.ok) {
        return {
          available: false,
          browserlessConfigured: true,
          tabs: [],
          activeTargetId: null,
          lastFrame: this.lastFrame,
          history: [...this.history],
          error: `Browserless respondeu HTTP ${res.status}.`
        };
      }

      const tabs = parseTabsFromEntries(res.data);
      this.latestTabs = tabs;
      this.recordHistory(tabs);

      const activeTargetId = this.resolveTargetId(tabs, preferredTargetId ?? null);

      return {
        available: true,
        browserlessConfigured: true,
        tabs,
        activeTargetId,
        lastFrame: this.lastFrame,
        history: [...this.history]
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Falha ao consultar o Browserless';
      return {
        available: false,
        browserlessConfigured: true,
        tabs: [],
        activeTargetId: null,
        lastFrame: this.lastFrame,
        history: [...this.history],
        error: message
      };
    }
  }

  private resolveTargetId(tabs: BrowserLiveTab[], preferredTargetId: string | null): string | null {
    if (tabs.length === 0) return null;
    if (preferredTargetId && tabs.some((tab) => tab.id === preferredTargetId)) {
      return preferredTargetId;
    }
    return tabs[0]?.id ?? null;
  }

  public subscribe(
    options: BrowserLiveStreamOptions,
    emit: (event: BrowserLiveStreamEvent) => void
  ): () => void {
    const id = `sub-${++this.subscriberSeq}`;
    const preferredTargetId = isValidTargetId(options.targetId) ? options.targetId : null;
    const subscriber: StreamSubscriber = {
      id,
      preferredTargetId,
      activeTargetId: null,
      quality: clamp(options.quality ?? 60, 30, 85, 60),
      maxWidth: clamp(options.maxWidth ?? 960, 320, 1280, 960),
      maxHeight: clamp(options.maxHeight ?? 640, 240, 900, 640),
      emit
    };

    this.subscribers.set(id, subscriber);

    emit({
      type: 'status',
      data: {
        state: 'connecting',
        activeTargetId: preferredTargetId,
        message: 'Conectando ao monitor do navegador...',
        tabCount: this.latestTabs.length
      }
    });

    if (this.lastFrame) {
      emit({
        type: 'frame',
        data: { ...this.lastFrame, isLastSnapshot: true }
      });
    }

    this.ensurePollingLoop();
    void this.syncSessionsAndConnections();

    return () => {
      this.subscribers.delete(id);
      this.cleanupUnusedCdpConnections();
      if (this.subscribers.size === 0) {
        this.stopPollingLoop();
      }
    };
  }

  public getSubscriberCount(): number {
    return this.subscribers.size;
  }

  public getActiveCdpConnectionCount(): number {
    return this.cdpConnections.size;
  }

  public async dispatchInput(
    targetId: string,
    action: BrowserLiveInputAction
  ): Promise<BrowserLiveInputResult> {
    if (!isValidTargetId(targetId)) {
      return {
        ok: false,
        targetId: String(targetId ?? ''),
        actionType: action.type,
        error: 'targetId inválido.'
      };
    }

    const conn = this.cdpConnections.get(targetId);
    if (!conn || conn.closed || conn.ws.readyState !== 1) {
      return {
        ok: false,
        targetId,
        actionType: action.type,
        error: 'Aba não está conectada ao stream ativo no momento.'
      };
    }

    switch (action.type) {
      case 'click': {
        const button = action.button ?? 'left';
        this.sendCdp(conn, 'Input.dispatchMouseEvent', {
          type: 'mouseMoved',
          x: action.x,
          y: action.y
        });
        this.sendCdp(conn, 'Input.dispatchMouseEvent', {
          type: 'mousePressed',
          x: action.x,
          y: action.y,
          button,
          clickCount: 1
        });
        this.sendCdp(conn, 'Input.dispatchMouseEvent', {
          type: 'mouseReleased',
          x: action.x,
          y: action.y,
          button,
          clickCount: 1
        });
        break;
      }
      case 'dblclick': {
        const button = action.button ?? 'left';
        this.sendCdp(conn, 'Input.dispatchMouseEvent', {
          type: 'mouseMoved',
          x: action.x,
          y: action.y
        });
        for (const clickCount of [1, 2]) {
          this.sendCdp(conn, 'Input.dispatchMouseEvent', {
            type: 'mousePressed',
            x: action.x,
            y: action.y,
            button,
            clickCount
          });
          this.sendCdp(conn, 'Input.dispatchMouseEvent', {
            type: 'mouseReleased',
            x: action.x,
            y: action.y,
            button,
            clickCount
          });
        }
        break;
      }
      case 'wheel': {
        this.sendCdp(conn, 'Input.dispatchMouseEvent', {
          type: 'mouseWheel',
          x: action.x,
          y: action.y,
          deltaX: action.deltaX,
          deltaY: action.deltaY
        });
        break;
      }
      case 'text': {
        this.sendCdp(conn, 'Input.insertText', { text: action.text });
        break;
      }
      case 'key': {
        const def = SPECIAL_KEY_DEFS[action.key];
        this.sendCdp(conn, 'Input.dispatchKeyEvent', {
          type: 'keyDown',
          key: def.key,
          code: def.code,
          windowsVirtualKeyCode: def.keyCode,
          nativeVirtualKeyCode: def.keyCode,
          ...(def.text ? { text: def.text, unmodifiedText: def.text } : {})
        });
        this.sendCdp(conn, 'Input.dispatchKeyEvent', {
          type: 'keyUp',
          key: def.key,
          code: def.code,
          windowsVirtualKeyCode: def.keyCode,
          nativeVirtualKeyCode: def.keyCode
        });
        break;
      }
      case 'navigate': {
        this.sendCdp(conn, 'Page.navigate', { url: action.url });
        break;
      }
      case 'back': {
        this.sendCdp(conn, 'Runtime.evaluate', {
          expression: 'window.history.back()'
        });
        break;
      }
      case 'reload': {
        this.sendCdp(conn, 'Page.reload', {});
        break;
      }
    }

    return {
      ok: true,
      targetId,
      actionType: action.type
    };
  }

  public dispose(): void {
    this.stopPollingLoop();
    this.subscribers.clear();
    for (const targetId of Array.from(this.cdpConnections.keys())) {
      this.closeCdpConnection(targetId);
    }
  }

  private ensurePollingLoop(): void {
    if (this.pollTimer !== null) return;
    this.pollTimer = setInterval(() => {
      void this.syncSessionsAndConnections();
    }, this.pollIntervalMs);
    if (typeof this.pollTimer.unref === 'function') {
      this.pollTimer.unref();
    }
  }

  private stopPollingLoop(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async syncSessionsAndConnections(): Promise<void> {
    if (this.pollInFlight || this.subscribers.size === 0) return;
    this.pollInFlight = true;
    try {
      const snapshot = await this.getSessionsSnapshot();
      const neededTargets = new Map<string, { quality: number; maxWidth: number; maxHeight: number }>();

      for (const sub of this.subscribers.values()) {
        const resolvedTarget = snapshot.available
          ? this.resolveTargetId(snapshot.tabs, sub.preferredTargetId)
          : null;
        const previousTarget = sub.activeTargetId;
        sub.activeTargetId = resolvedTarget;

        sub.emit({
          type: 'sessions',
          data: {
            ...snapshot,
            activeTargetId: resolvedTarget
          }
        });

        if (!snapshot.available) {
          this.emitStatus(sub, {
            state: 'unavailable',
            activeTargetId: null,
            message: snapshot.error || 'Browserless indisponível no momento.',
            tabCount: 0
          });
          continue;
        }

        if (!resolvedTarget) {
          this.emitStatus(sub, {
            state: 'idle',
            activeTargetId: null,
            message: this.lastFrame
              ? 'Nenhuma aba aberta agora — exibindo última captura.'
              : 'Aguardando o agente abrir uma página no navegador...',
            tabCount: 0
          });
          continue;
        }

        if (previousTarget !== resolvedTarget) {
          this.emitStatus(sub, {
            state: 'connecting',
            activeTargetId: resolvedTarget,
            message: 'Sincronizando transmissão ao vivo...',
            tabCount: snapshot.tabs.length
          });
        }

        const existingSpec = neededTargets.get(resolvedTarget);
        if (!existingSpec) {
          neededTargets.set(resolvedTarget, {
            quality: sub.quality,
            maxWidth: sub.maxWidth,
            maxHeight: sub.maxHeight
          });
        } else {
          existingSpec.quality = Math.max(existingSpec.quality, sub.quality);
          existingSpec.maxWidth = Math.max(existingSpec.maxWidth, sub.maxWidth);
          existingSpec.maxHeight = Math.max(existingSpec.maxHeight, sub.maxHeight);
        }
      }

      for (const [targetId, spec] of neededTargets.entries()) {
        this.ensureCdpConnection(targetId, spec.quality, spec.maxWidth, spec.maxHeight);
      }

      this.cleanupUnusedCdpConnections(neededTargets);
    } finally {
      this.pollInFlight = false;
    }
  }

  private emitStatus(sub: StreamSubscriber, payload: BrowserLiveStatusPayload): void {
    try {
      sub.emit({ type: 'status', data: payload });
    } catch {
      // Ignora erro de escrita em cliente já desconectado
    }
  }

  private ensureCdpConnection(
    targetId: string,
    quality: number,
    maxWidth: number,
    maxHeight: number
  ): void {
    const existing = this.cdpConnections.get(targetId);
    if (existing && !existing.closed && existing.ws.readyState <= 1) {
      return;
    }

    const wsUrl = this.buildAuthenticatedUrl(`/devtools/page/${encodeURIComponent(targetId)}`, true);
    let ws: CdpWebSocketLike;
    try {
      ws = this.createWebSocket(wsUrl);
    } catch {
      return;
    }

    const conn: ActiveCdpConnection = {
      targetId,
      ws,
      seq: 1,
      quality,
      maxWidth,
      maxHeight,
      closed: false
    };
    this.cdpConnections.set(targetId, conn);

    ws.addEventListener('open', () => {
      if (conn.closed) return;
      this.sendCdp(conn, 'Page.startScreencast', {
        format: 'jpeg',
        quality: conn.quality,
        maxWidth: conn.maxWidth,
        maxHeight: conn.maxHeight,
        everyNthFrame: 1
      });
      this.broadcastStatusForTarget(targetId, {
        state: 'streaming',
        activeTargetId: targetId,
        message: 'Transmitindo tela ao vivo',
        tabCount: this.latestTabs.length
      });
    });

    ws.addEventListener('message', (event) => {
      if (conn.closed) return;
      this.handleCdpMessage(conn, event.data);
    });

    ws.addEventListener('close', () => {
      conn.closed = true;
      if (this.cdpConnections.get(targetId) === conn) {
        this.cdpConnections.delete(targetId);
      }
      if (this.subscribers.size > 0) {
        void this.syncSessionsAndConnections();
      }
    });

    ws.addEventListener('error', () => {
      conn.closed = true;
      if (this.cdpConnections.get(targetId) === conn) {
        this.cdpConnections.delete(targetId);
      }
    });
  }

  private sendCdp(conn: ActiveCdpConnection, method: string, params: Record<string, unknown> = {}): void {
    if (conn.closed || conn.ws.readyState !== 1) return;
    try {
      conn.ws.send(JSON.stringify({ id: conn.seq++, method, params }));
    } catch {
      // Ignora erro de envio em socket fechando
    }
  }

  private handleCdpMessage(conn: ActiveCdpConnection, rawData: unknown): void {
    if (typeof rawData !== 'string') return;
    let parsed: {
      method?: string;
      params?: {
        data?: string;
        sessionId?: number;
        metadata?: Partial<BrowserLiveFrameMetadata>;
      };
    };

    try {
      parsed = JSON.parse(rawData);
    } catch {
      return;
    }

    if (parsed.method !== 'Page.screencastFrame' || !parsed.params?.data) {
      return;
    }

    if (typeof parsed.params.sessionId === 'number') {
      this.sendCdp(conn, 'Page.screencastFrameAck', {
        sessionId: parsed.params.sessionId
      });
    }

    const tabMeta = this.latestTabs.find((tab) => tab.id === conn.targetId);
    const rawMeta = parsed.params.metadata ?? {};
    const frame: BrowserLiveFrame = {
      targetId: conn.targetId,
      url: tabMeta?.url ?? '',
      title: tabMeta?.title ?? 'Navegador ao vivo',
      data: parsed.params.data,
      mimeType: 'image/jpeg',
      metadata: {
        deviceWidth: typeof rawMeta.deviceWidth === 'number' ? rawMeta.deviceWidth : conn.maxWidth,
        deviceHeight: typeof rawMeta.deviceHeight === 'number' ? rawMeta.deviceHeight : conn.maxHeight,
        pageScaleFactor: typeof rawMeta.pageScaleFactor === 'number' ? rawMeta.pageScaleFactor : 1,
        scrollOffsetX: typeof rawMeta.scrollOffsetX === 'number' ? rawMeta.scrollOffsetX : 0,
        scrollOffsetY: typeof rawMeta.scrollOffsetY === 'number' ? rawMeta.scrollOffsetY : 0,
        timestamp: typeof rawMeta.timestamp === 'number' ? rawMeta.timestamp : Date.now() / 1000
      },
      capturedAt: Date.now(),
      isLastSnapshot: false
    };

    this.lastFrame = frame;

    for (const sub of this.subscribers.values()) {
      if (sub.activeTargetId !== conn.targetId) continue;
      try {
        sub.emit({ type: 'frame', data: frame });
      } catch {
        // Ignora erro de emissão
      }
    }
  }

  private broadcastStatusForTarget(targetId: string, payload: BrowserLiveStatusPayload): void {
    for (const sub of this.subscribers.values()) {
      if (sub.activeTargetId !== targetId) continue;
      this.emitStatus(sub, payload);
    }
  }

  private cleanupUnusedCdpConnections(activeTargets?: Map<string, unknown>): void {
    const inUse = new Set<string>();
    if (activeTargets) {
      for (const targetId of activeTargets.keys()) {
        inUse.add(targetId);
      }
    } else {
      for (const sub of this.subscribers.values()) {
        if (sub.activeTargetId) {
          inUse.add(sub.activeTargetId);
        }
      }
    }

    for (const targetId of Array.from(this.cdpConnections.keys())) {
      if (!inUse.has(targetId)) {
        this.closeCdpConnection(targetId);
      }
    }
  }

  private closeCdpConnection(targetId: string): void {
    const conn = this.cdpConnections.get(targetId);
    if (!conn) return;
    this.cdpConnections.delete(targetId);
    if (!conn.closed && conn.ws.readyState === 1) {
      this.sendCdp(conn, 'Page.stopScreencast');
    }
    conn.closed = true;
    try {
      conn.ws.close();
    } catch {
      // Ignora erro ao encerrar socket
    }
  }
}

export const browserLiveService = new BrowserLiveService();
