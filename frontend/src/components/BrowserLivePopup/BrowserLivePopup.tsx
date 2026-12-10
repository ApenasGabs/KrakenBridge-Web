import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Monitor,
  X,
  Minimize2,
  Maximize2,
  ExternalLink,
  Globe,
  History,
  WifiOff,
  Radio,
  ChevronDown,
  ChevronUp,
  GripHorizontal,
  Camera,
  MousePointerClick,
  ArrowLeft,
  RotateCw,
  ArrowUpToLine,
  ArrowDownToLine,
  CornerDownLeft,
  Send,
  LayoutGrid
} from 'lucide-react';
import { api } from '../../services/api';
import { useViewport } from '../../hooks/useViewport';
import { mapClientPointToViewport } from './browserLiveCoordinates';
import type {
  BrowserLiveDesktopDock,
  BrowserLiveFrame,
  BrowserLiveHistoryEntry,
  BrowserLiveInputAction,
  BrowserLiveMobileDock,
  BrowserLiveSpecialKey,
  BrowserLiveStatusPayload,
  BrowserLiveTab
} from '../../types';

export interface BrowserLivePopupProps {
  isOpen: boolean;
  onClose: () => void;
  onTabCountChange?: (count: number) => void;
}

interface ClickMarker {
  id: number;
  percentX: number;
  percentY: number;
}

const MOBILE_DOCK_STORAGE_KEY = 'kraken_browser_live_mobile_dock';
const DESKTOP_DOCK_STORAGE_KEY = 'kraken_browser_live_desktop_dock';
const DESKTOP_DOCK_ORDER: BrowserLiveDesktopDock[] = [
  'bottom-left',
  'bottom-right',
  'top-right',
  'top-left'
];
const DESKTOP_DOCK_LABELS: Record<BrowserLiveDesktopDock, string> = {
  'bottom-left': 'Inferior esquerdo',
  'bottom-right': 'Inferior direito',
  'top-right': 'Superior direito',
  'top-left': 'Superior esquerdo'
};

const SPECIAL_KEY_MAP: Record<string, BrowserLiveSpecialKey> = {
  Enter: 'Enter',
  Backspace: 'Backspace',
  Tab: 'Tab',
  Escape: 'Escape',
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
  Delete: 'Delete',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ' ': 'Space'
};

const loadMobileDock = (): BrowserLiveMobileDock => {
  if (typeof window === 'undefined') return 'top';
  const saved = window.localStorage.getItem(MOBILE_DOCK_STORAGE_KEY);
  return saved === 'bottom' ? 'bottom' : 'top';
};

const loadDesktopDock = (): BrowserLiveDesktopDock => {
  if (typeof window === 'undefined') return 'bottom-left';
  const saved = window.localStorage.getItem(DESKTOP_DOCK_STORAGE_KEY);
  return DESKTOP_DOCK_ORDER.includes(saved as BrowserLiveDesktopDock)
    ? (saved as BrowserLiveDesktopDock)
    : 'bottom-left';
};

const isSafeHttpUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const normalizeNavigableUrl = (rawInput: string): string | null => {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return isSafeHttpUrl(candidate) ? candidate : null;
};

const formatTime = (timestamp: number): string => {
  try {
    return new Date(timestamp).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  } catch {
    return '';
  }
};

const formatCompactUrl = (rawUrl: string): string => {
  if (!rawUrl || rawUrl === 'about:blank') return 'about:blank';
  try {
    const parsed = new URL(rawUrl);
    const path = parsed.pathname === '/' ? '' : parsed.pathname;
    return `${parsed.host}${path}`;
  } catch {
    return rawUrl;
  }
};

const getDesktopDockPositionClass = (dock: BrowserLiveDesktopDock): string => {
  switch (dock) {
    case 'bottom-right':
      return 'bottom-4 right-4';
    case 'top-right':
      return 'top-16 right-4';
    case 'top-left':
      return 'top-16 left-4';
    case 'bottom-left':
    default:
      return 'bottom-4 left-4';
  }
};

export const BrowserLivePopup: React.FC<BrowserLivePopupProps> = ({
  isOpen,
  onClose,
  onTabCountChange
}) => {
  const { isMobile } = useViewport();
  const [isMinimized, setIsMinimized] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [isInteractive, setIsInteractive] = useState(false);
  const [mobileDock, setMobileDock] = useState<BrowserLiveMobileDock>(loadMobileDock);
  const [desktopDock, setDesktopDock] = useState<BrowserLiveDesktopDock>(loadDesktopDock);

  const [tabs, setTabs] = useState<BrowserLiveTab[]>([]);
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [activeTargetId, setActiveTargetId] = useState<string | null>(null);
  const [frame, setFrame] = useState<BrowserLiveFrame | null>(null);
  const [history, setHistory] = useState<BrowserLiveHistoryEntry[]>([]);
  const [status, setStatus] = useState<BrowserLiveStatusPayload>({
    state: 'connecting',
    activeTargetId: null,
    message: 'Conectando ao monitor do navegador...',
    tabCount: 0
  });

  const [urlDraft, setUrlDraft] = useState('');
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const [textDraft, setTextDraft] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [clickMarker, setClickMarker] = useState<ClickMarker | null>(null);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const lastWheelAtRef = useRef<number>(0);
  const clickMarkerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Posição arrastável no desktop (offset relativo ao canto ancorado)
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({
    dragging: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0
  });

  const onTabCountChangeRef = useRef(onTabCountChange);
  useEffect(() => {
    onTabCountChangeRef.current = onTabCountChange;
  }, [onTabCountChange]);

  useEffect(() => {
    return () => {
      if (clickMarkerTimerRef.current) {
        clearTimeout(clickMarkerTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const es = api.createBrowserLiveEventSource(
      {
        targetId: selectedTargetId,
        quality: isExpanded ? 70 : 58,
        maxWidth: isExpanded ? 1200 : 880,
        maxHeight: isExpanded ? 800 : 580
      },
      {
        onSessions: (snapshot) => {
          setTabs(snapshot.tabs);
          setActiveTargetId(snapshot.activeTargetId);
          setHistory(snapshot.history || []);
          onTabCountChangeRef.current?.(snapshot.tabs.length);
          if (snapshot.tabs.length === 0 && snapshot.lastFrame) {
            setFrame((prev) => prev ?? { ...snapshot.lastFrame!, isLastSnapshot: true });
          }
        },
        onFrame: (nextFrame) => {
          setFrame(nextFrame);
        },
        onStatus: (nextStatus) => {
          setStatus(nextStatus);
          onTabCountChangeRef.current?.(nextStatus.tabCount);
        },
        onError: () => {
          setStatus((prev) => ({
            ...prev,
            state: 'error',
            message: 'Reconectando transmissão ao vivo...'
          }));
        }
      }
    );

    return () => {
      es.close();
    };
  }, [isOpen, selectedTargetId, isExpanded]);

  const activeTab = tabs.find((tab) => tab.id === activeTargetId) ?? tabs[0] ?? null;
  const currentUrl = activeTab?.url || frame?.url || '';
  const currentTitle = activeTab?.title || frame?.title || 'Navegador do Kraken';
  const isLive = status.state === 'streaming' && tabs.length > 0;
  const canControl = isInteractive && isLive && Boolean(activeTargetId);

  useEffect(() => {
    if (!isEditingUrl) {
      setUrlDraft(currentUrl);
    }
  }, [currentUrl, isEditingUrl]);

  const handleToggleDock = useCallback(() => {
    if (isMobile) {
      setMobileDock((prev) => {
        const next: BrowserLiveMobileDock = prev === 'top' ? 'bottom' : 'top';
        try {
          window.localStorage.setItem(MOBILE_DOCK_STORAGE_KEY, next);
        } catch {
          // Ignora indisponibilidade de storage
        }
        return next;
      });
      return;
    }

    setDesktopDock((prev) => {
      const idx = DESKTOP_DOCK_ORDER.indexOf(prev);
      const next = DESKTOP_DOCK_ORDER[(idx + 1) % DESKTOP_DOCK_ORDER.length];
      try {
        window.localStorage.setItem(DESKTOP_DOCK_STORAGE_KEY, next);
      } catch {
        // Ignora indisponibilidade de storage
      }
      return next;
    });
    setDragOffset({ x: 0, y: 0 });
  }, [isMobile]);

  const sendInputAction = useCallback(
    async (action: BrowserLiveInputAction) => {
      if (!activeTargetId || !isLive) return;
      setInputError(null);
      try {
        const result = await api.sendBrowserLiveInput(activeTargetId, action);
        if (!result.ok) {
          setInputError(result.error || 'Falha ao enviar interação.');
        }
      } catch (err) {
        setInputError(err instanceof Error ? err.message : 'Falha ao enviar interação.');
      }
    },
    [activeTargetId, isLive]
  );

  const showClickFeedback = useCallback((percentX: number, percentY: number) => {
    setClickMarker({ id: Date.now(), percentX, percentY });
    if (clickMarkerTimerRef.current) {
      clearTimeout(clickMarkerTimerRef.current);
    }
    clickMarkerTimerRef.current = setTimeout(() => {
      setClickMarker(null);
    }, 380);
  }, []);

  const mapPointerToViewport = useCallback(
    (clientX: number, clientY: number) => {
      const img = imgRef.current;
      if (!img || !frame) return null;
      const rect = img.getBoundingClientRect();
      const deviceWidth = frame.metadata.deviceWidth || img.naturalWidth || rect.width;
      const deviceHeight = frame.metadata.deviceHeight || img.naturalHeight || rect.height;
      const naturalWidth = img.naturalWidth || deviceWidth;
      const naturalHeight = img.naturalHeight || deviceHeight;

      return mapClientPointToViewport({
        clientX,
        clientY,
        rect,
        naturalWidth,
        naturalHeight,
        deviceWidth,
        deviceHeight
      });
    },
    [frame]
  );

  const handleStageClick = useCallback(
    (e: React.MouseEvent<HTMLImageElement>) => {
      if (!canControl) return;
      const mapped = mapPointerToViewport(e.clientX, e.clientY);
      if (!mapped) return;
      showClickFeedback(mapped.percentX, mapped.percentY);
      void sendInputAction({ type: 'click', x: mapped.x, y: mapped.y, button: 'left' });
    },
    [canControl, mapPointerToViewport, sendInputAction, showClickFeedback]
  );

  const handleStageDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLImageElement>) => {
      if (!canControl) return;
      const mapped = mapPointerToViewport(e.clientX, e.clientY);
      if (!mapped) return;
      showClickFeedback(mapped.percentX, mapped.percentY);
      void sendInputAction({ type: 'dblclick', x: mapped.x, y: mapped.y, button: 'left' });
    },
    [canControl, mapPointerToViewport, sendInputAction, showClickFeedback]
  );

  const handleStageWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (!canControl) return;
      const now = Date.now();
      if (now - lastWheelAtRef.current < 80) return;
      lastWheelAtRef.current = now;
      const mapped = mapPointerToViewport(e.clientX, e.clientY);
      if (!mapped) return;
      void sendInputAction({
        type: 'wheel',
        x: mapped.x,
        y: mapped.y,
        deltaX: Math.round(e.deltaX),
        deltaY: Math.round(e.deltaY)
      });
    },
    [canControl, mapPointerToViewport, sendInputAction]
  );

  const handleStageKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!canControl) return;
      const special = SPECIAL_KEY_MAP[e.key];
      if (special) {
        e.preventDefault();
        void sendInputAction({ type: 'key', key: special });
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        void sendInputAction({ type: 'text', text: e.key });
      }
    },
    [canControl, sendInputAction]
  );

  const handleNavigateSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!canControl) return;
      const normalized = normalizeNavigableUrl(urlDraft);
      if (!normalized) {
        setInputError('Digite uma URL válida (http:// ou https://).');
        return;
      }
      setIsEditingUrl(false);
      void sendInputAction({ type: 'navigate', url: normalized });
    },
    [canControl, sendInputAction, urlDraft]
  );

  const handleSendTextSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!canControl || !textDraft) return;
      const toSend = textDraft;
      setTextDraft('');
      void sendInputAction({ type: 'text', text: toSend });
    },
    [canControl, sendInputAction, textDraft]
  );

  const handleQuickScroll = useCallback(
    (deltaY: number) => {
      if (!canControl || !frame) return;
      const x = Math.round((frame.metadata.deviceWidth || 375) / 2);
      const y = Math.round((frame.metadata.deviceHeight || 667) / 2);
      void sendInputAction({ type: 'wheel', x, y, deltaX: 0, deltaY });
    },
    [canControl, frame, sendInputAction]
  );

  const handleHeaderPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (isMobile) return;
      const target = e.target as HTMLElement;
      if (target.closest('button')) return;

      dragStateRef.current = {
        dragging: true,
        startX: e.clientX,
        startY: e.clientY,
        originX: dragOffset.x,
        originY: dragOffset.y
      };

      const handlePointerMove = (moveEvent: PointerEvent) => {
        if (!dragStateRef.current.dragging) return;
        const dx = moveEvent.clientX - dragStateRef.current.startX;
        const dy = moveEvent.clientY - dragStateRef.current.startY;
        const limitX = Math.max(0, window.innerWidth - 360);
        const limitY = Math.max(0, window.innerHeight - 160);
        const minX = desktopDock.endsWith('right') ? -limitX : 0;
        const maxX = desktopDock.endsWith('right') ? 0 : limitX;
        const minY = desktopDock.startsWith('bottom') ? -limitY : 0;
        const maxY = desktopDock.startsWith('bottom') ? 0 : limitY;
        const nextX = Math.max(minX, Math.min(maxX, dragStateRef.current.originX + dx));
        const nextY = Math.max(minY, Math.min(maxY, dragStateRef.current.originY + dy));
        setDragOffset({ x: nextX, y: nextY });
      };

      const handlePointerUp = () => {
        dragStateRef.current.dragging = false;
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
    },
    [desktopDock, dragOffset.x, dragOffset.y, isMobile]
  );

  if (!isOpen) return null;

  const isSnapshotFallback = !isLive && frame !== null;
  const viewportLabel =
    frame?.metadata?.deviceWidth && frame?.metadata?.deviceHeight
      ? `${Math.round(frame.metadata.deviceWidth)}×${Math.round(frame.metadata.deviceHeight)}`
      : null;

  const positionStyle: React.CSSProperties | undefined = isMobile
    ? undefined
    : {
        transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`
      };

  const dockPositionClass = isMobile
    ? mobileDock === 'top'
      ? 'top-14 left-3'
      : 'bottom-16 left-3'
    : getDesktopDockPositionClass(desktopDock);

  // Modo minimizado (pílula discreta respeitando o dock escolhido)
  if (isMinimized) {
    return (
      <div
        data-testid="browser-live-minimized"
        data-dock={isMobile ? mobileDock : desktopDock}
        role="dialog"
        aria-label="Navegador ao vivo minimizado"
        style={positionStyle}
        className={`fixed z-40 shadow-lg border border-base-300 bg-base-100 rounded-full px-3 py-1.5 flex items-center gap-2 max-w-[calc(100vw-1.5rem)] ${dockPositionClass}`}
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${
            isLive
              ? 'bg-error animate-pulse'
              : status.state === 'unavailable'
                ? 'bg-warning'
                : 'bg-base-content/40'
          }`}
        />
        <Monitor className="w-3.5 h-3.5 text-primary shrink-0" />
        <button
          type="button"
          data-testid="browser-live-minimized-label-btn"
          onClick={() => setIsMinimized(false)}
          className="text-xs font-medium truncate max-w-[200px] text-left hover:text-primary transition-colors cursor-pointer"
          title="Restaurar janela do navegador ao vivo"
        >
          {isLive ? formatCompactUrl(currentUrl) : 'Navegador ao vivo'}
        </button>
        {tabs.length > 0 && (
          <span className="badge badge-xs badge-error font-mono">{tabs.length}</span>
        )}
        <button
          type="button"
          data-testid="browser-live-restore-btn"
          onClick={() => setIsMinimized(false)}
          className="btn btn-ghost btn-xs btn-circle"
          aria-label="Restaurar navegador ao vivo"
          title="Restaurar"
        >
          <Maximize2 className="w-3 h-3" />
        </button>
        <button
          type="button"
          data-testid="browser-live-minimized-close-btn"
          onClick={onClose}
          className="btn btn-ghost btn-xs btn-circle"
          aria-label="Fechar navegador ao vivo"
          title="Fechar"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    );
  }

  const containerSizeClass = isMobile
    ? isExpanded
      ? 'inset-x-2 top-14 bottom-16 w-auto'
      : mobileDock === 'top'
        ? 'inset-x-2 top-14 w-auto'
        : 'inset-x-2 bottom-16 w-auto'
    : `${getDesktopDockPositionClass(desktopDock)} ${
        isExpanded ? 'w-[min(820px,calc(100vw-2rem))]' : 'w-[min(460px,calc(100vw-2rem))]'
      }`;

  const dockButtonTitle = isMobile
    ? mobileDock === 'top'
      ? 'Mover telinha para a base'
      : 'Mover telinha para o topo'
    : `Ancoragem: ${DESKTOP_DOCK_LABELS[desktopDock]} (clique para trocar de canto)`;

  return (
    <div
      data-testid="browser-live-popup"
      data-dock={isMobile ? mobileDock : desktopDock}
      role="dialog"
      aria-label="Visualização ao vivo do navegador"
      style={positionStyle}
      className={`fixed z-40 card bg-base-100 border ${
        canControl ? 'border-primary' : 'border-base-300'
      } shadow-lg overflow-hidden flex flex-col ${containerSizeClass}`}
    >
      {/* Barra de título (arrastável no desktop) */}
      <div
        onPointerDown={handleHeaderPointerDown}
        className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 bg-base-200 border-b border-base-300 select-none ${
          isMobile ? '' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {!isMobile && <GripHorizontal className="w-3.5 h-3.5 text-base-content/40 shrink-0" />}
          <Monitor className="w-4 h-4 text-primary shrink-0" />
          <span className="text-xs font-semibold truncate">{currentTitle}</span>
          {isLive ? (
            <span
              data-testid="browser-live-status-badge"
              className="badge badge-xs badge-error gap-1 font-mono shrink-0"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
              AO VIVO
            </span>
          ) : status.state === 'unavailable' ? (
            <span
              data-testid="browser-live-status-badge"
              className="badge badge-xs badge-warning gap-1 shrink-0"
            >
              <WifiOff className="w-2.5 h-2.5" />
              Offline
            </span>
          ) : (
            <span
              data-testid="browser-live-status-badge"
              className="badge badge-xs badge-ghost gap-1 shrink-0"
            >
              Aguardando
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {/* Toggle Modo Interativo ("Assumir Controle") */}
          <button
            type="button"
            data-testid="browser-live-interactive-btn"
            onClick={() => setIsInteractive((prev) => !prev)}
            disabled={!isLive}
            className={`btn btn-xs gap-1 px-1.5 ${
              canControl ? 'btn-primary' : 'btn-ghost'
            }`}
            aria-pressed={canControl}
            aria-label={canControl ? 'Desativar controle interativo' : 'Assumir controle do navegador'}
            title={
              !isLive
                ? 'Disponível quando houver uma sessão ao vivo'
                : canControl
                  ? 'Controle ativo — clique para voltar ao modo somente leitura'
                  : 'Assumir controle (clicar, digitar e navegar na página)'
            }
          >
            <MousePointerClick className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline text-[11px]">
              {canControl ? 'Controlando' : 'Controlar'}
            </span>
          </button>

          {/* Alternar posição (Mobile: Topo/Base | Desktop: 4 cantos) */}
          <button
            type="button"
            data-testid="browser-live-dock-btn"
            onClick={handleToggleDock}
            className="btn btn-ghost btn-xs btn-square"
            aria-label={dockButtonTitle}
            title={dockButtonTitle}
          >
            {isMobile ? (
              mobileDock === 'top' ? (
                <ArrowDownToLine className="w-3.5 h-3.5" />
              ) : (
                <ArrowUpToLine className="w-3.5 h-3.5" />
              )
            ) : (
              <LayoutGrid className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            data-testid="browser-live-expand-btn"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="btn btn-ghost btn-xs btn-square"
            aria-label={isExpanded ? 'Compactar visualização' : 'Expandir visualização'}
            title={isExpanded ? 'Compactar' : 'Expandir'}
          >
            {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            data-testid="browser-live-minimize-btn"
            onClick={() => setIsMinimized(true)}
            className="btn btn-ghost btn-xs btn-square"
            aria-label="Minimizar janela"
            title="Minimizar para barra compacta"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="browser-live-close-btn"
            onClick={onClose}
            className="btn btn-ghost btn-xs btn-square hover:text-error"
            aria-label="Fechar janela"
            title="Fechar visualização ao vivo"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Seletor de abas quando houver múltiplas páginas abertas */}
      {tabs.length > 1 && (
        <div
          data-testid="browser-live-tabs"
          className="flex items-center gap-1 px-2.5 py-1 bg-base-200/50 border-b border-base-300 overflow-x-auto"
        >
          <button
            type="button"
            data-testid="browser-live-tab-auto"
            onClick={() => setSelectedTargetId(null)}
            className={`btn btn-xs shrink-0 ${
              selectedTargetId === null ? 'btn-primary' : 'btn-ghost'
            }`}
          >
            Auto
          </button>
          {tabs.map((tab, idx) => {
            const isSelected = activeTargetId === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`browser-live-tab-${idx}`}
                onClick={() => setSelectedTargetId(tab.id)}
                className={`btn btn-xs shrink-0 max-w-[160px] ${
                  isSelected ? 'btn-secondary' : 'btn-ghost'
                }`}
                title={`${tab.title} — ${tab.url}`}
              >
                <span className="truncate">
                  {idx + 1}. {formatCompactUrl(tab.url)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Barra de URL (read-only no modo visualização, navegável no modo controle) */}
      <div className="flex items-center gap-1.5 px-2.5 py-1 bg-base-100 border-b border-base-300 text-[11px]">
        {canControl ? (
          <>
            <button
              type="button"
              data-testid="browser-live-back-btn"
              onClick={() => void sendInputAction({ type: 'back' })}
              className="btn btn-ghost btn-xs btn-square shrink-0"
              aria-label="Voltar página"
              title="Voltar"
            >
              <ArrowLeft className="w-3 h-3" />
            </button>
            <button
              type="button"
              data-testid="browser-live-reload-btn"
              onClick={() => void sendInputAction({ type: 'reload' })}
              className="btn btn-ghost btn-xs btn-square shrink-0"
              aria-label="Recarregar página"
              title="Recarregar"
            >
              <RotateCw className="w-3 h-3" />
            </button>
            <form onSubmit={handleNavigateSubmit} className="flex items-center gap-1 flex-1 min-w-0">
              <input
                type="text"
                data-testid="browser-live-url-input"
                value={urlDraft}
                onFocus={() => setIsEditingUrl(true)}
                onBlur={() => setIsEditingUrl(false)}
                onChange={(e) => setUrlDraft(e.target.value)}
                placeholder="https://..."
                aria-label="Endereço URL do navegador"
                className="input input-xs input-bordered font-mono text-[11px] flex-1 min-w-0 h-6"
              />
              <button
                type="submit"
                data-testid="browser-live-url-go-btn"
                className="btn btn-primary btn-xs h-6 min-h-0 px-2"
                title="Ir para URL"
              >
                Ir
              </button>
            </form>
          </>
        ) : (
          <>
            <Globe className="w-3.5 h-3.5 text-base-content/50 shrink-0" />
            <span
              data-testid="browser-live-url"
              className="font-mono text-base-content/80 truncate flex-1"
              title={currentUrl || 'Nenhuma URL ativa'}
            >
              {currentUrl || 'Aguardando navegação do agente...'}
            </span>
          </>
        )}

        {viewportLabel && (
          <span
            data-testid="browser-live-viewport"
            className="badge badge-xs badge-outline font-mono shrink-0"
            title="Resolução da viewport sendo renderizada"
          >
            {viewportLabel}
          </span>
        )}
        {!canControl && currentUrl && isSafeHttpUrl(currentUrl) && (
          <a
            href={currentUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="browser-live-external-link"
            className="btn btn-ghost btn-xs btn-square shrink-0"
            aria-label="Abrir URL em nova aba"
            title="Abrir URL atual em nova aba"
          >
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>

      {/* Área de visualização (Screencast JPEG ao vivo ou último frame) */}
      <div
        data-testid="browser-live-stage"
        tabIndex={canControl ? 0 : -1}
        onWheel={handleStageWheel}
        onKeyDown={handleStageKeyDown}
        className={`relative bg-neutral/95 flex items-center justify-center overflow-hidden outline-none ${
          isMobile
            ? isExpanded
              ? 'flex-1 min-h-[240px]'
              : 'h-[175px]'
            : isExpanded
              ? 'h-[480px]'
              : 'h-[270px]'
        }`}
      >
        {frame ? (
          <>
            <img
              ref={imgRef}
              data-testid="browser-live-frame"
              src={`data:${frame.mimeType};base64,${frame.data}`}
              alt={`Tela ao vivo do navegador: ${currentTitle}`}
              onClick={handleStageClick}
              onDoubleClick={handleStageDoubleClick}
              className={`w-full h-full object-contain select-none ${
                canControl ? 'cursor-crosshair' : ''
              }`}
              draggable={false}
            />
            {clickMarker && (
              <span
                key={clickMarker.id}
                data-testid="browser-live-click-marker"
                style={{
                  left: `${clickMarker.percentX}%`,
                  top: `${clickMarker.percentY}%`
                }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full border-2 border-primary bg-primary/25 animate-ping"
              />
            )}
            {isSnapshotFallback && (
              <div
                data-testid="browser-live-snapshot-overlay"
                className="absolute top-2 left-2 badge badge-sm bg-base-100 border-base-300 text-base-content gap-1.5 shadow"
              >
                <Camera className="w-3 h-3 text-info" />
                <span>Última captura • {formatTime(frame.capturedAt)}</span>
              </div>
            )}
          </>
        ) : (
          <div
            data-testid="browser-live-empty"
            className="flex flex-col items-center justify-center text-center px-6 py-6 text-neutral-content/75 gap-1.5"
          >
            {status.state === 'unavailable' ? (
              <WifiOff className="w-7 h-7 text-warning/80" />
            ) : (
              <Radio className="w-7 h-7 text-primary/80 animate-pulse" />
            )}
            <p className="text-xs font-medium">{status.message}</p>
            <p className="text-[11px] opacity-70 max-w-xs">
              Assim que eu ou outro agente abrir uma página para testar, a tela aparecerá aqui em tempo real.
            </p>
          </div>
        )}
      </div>

      {/* Barra de Controle Interativo (digitação, teclas especiais e scroll rápido) */}
      {canControl && (
        <div
          data-testid="browser-live-control-bar"
          className="bg-base-200/80 border-t border-base-300 px-2.5 py-1.5 space-y-1"
        >
          <form onSubmit={handleSendTextSubmit} className="flex items-center gap-1">
            <input
              type="text"
              data-testid="browser-live-text-input"
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              placeholder="Digitar texto na página..."
              aria-label="Digitar texto no navegador remoto"
              className="input input-xs input-bordered flex-1 min-w-0 h-6 text-[11px]"
            />
            <button
              type="submit"
              data-testid="browser-live-text-send-btn"
              disabled={!textDraft}
              className="btn btn-primary btn-xs h-6 min-h-0 px-2 gap-1"
              title="Enviar texto"
            >
              <Send className="w-3 h-3" />
            </button>
          </form>

          <div className="flex items-center justify-between gap-1 flex-wrap">
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="browser-live-key-enter"
                onClick={() => void sendInputAction({ type: 'key', key: 'Enter' })}
                className="btn btn-ghost btn-xs h-6 min-h-0 px-1.5 font-mono text-[10px] gap-0.5"
                title="Enviar Enter"
              >
                <CornerDownLeft className="w-3 h-3" />
                Enter
              </button>
              <button
                type="button"
                data-testid="browser-live-key-backspace"
                onClick={() => void sendInputAction({ type: 'key', key: 'Backspace' })}
                className="btn btn-ghost btn-xs h-6 min-h-0 px-1.5 font-mono text-[10px]"
                title="Enviar Backspace"
              >
                ⌫
              </button>
              <button
                type="button"
                data-testid="browser-live-key-tab"
                onClick={() => void sendInputAction({ type: 'key', key: 'Tab' })}
                className="btn btn-ghost btn-xs h-6 min-h-0 px-1.5 font-mono text-[10px]"
                title="Enviar Tab"
              >
                Tab
              </button>
              <button
                type="button"
                data-testid="browser-live-key-escape"
                onClick={() => void sendInputAction({ type: 'key', key: 'Escape' })}
                className="btn btn-ghost btn-xs h-6 min-h-0 px-1.5 font-mono text-[10px]"
                title="Enviar Escape"
              >
                Esc
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                data-testid="browser-live-scroll-up"
                onClick={() => handleQuickScroll(-360)}
                className="btn btn-ghost btn-xs h-6 min-h-0 px-1.5 text-[10px]"
                aria-label="Rolar página para cima"
                title="Rolar para cima"
              >
                ▲
              </button>
              <button
                type="button"
                data-testid="browser-live-scroll-down"
                onClick={() => handleQuickScroll(360)}
                className="btn btn-ghost btn-xs h-6 min-h-0 px-1.5 text-[10px]"
                aria-label="Rolar página para baixo"
                title="Rolar para baixo"
              >
                ▼
              </button>
            </div>
          </div>

          {inputError && (
            <p data-testid="browser-live-input-error" className="text-[10px] text-error">
              {inputError}
            </p>
          )}
        </div>
      )}

      {/* Rodapé com status e histórico curto de URLs */}
      <div className="bg-base-200/70 border-t border-base-300 px-2.5 py-1">
        <div className="flex items-center justify-between gap-2 text-[11px] text-base-content/70">
          <span className="truncate">
            {canControl ? 'Clique na tela para interagir com a página' : status.message}
          </span>
          {history.length > 0 && (
            <button
              type="button"
              data-testid="browser-live-history-toggle"
              onClick={() => setShowHistory((prev) => !prev)}
              className="btn btn-ghost btn-xs gap-1 shrink-0 text-[11px] h-6 min-h-0"
            >
              <History className="w-3 h-3" />
              <span>Histórico ({history.length})</span>
              {showHistory ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          )}
        </div>

        {showHistory && history.length > 0 && (
          <ul
            data-testid="browser-live-history-list"
            className="mt-1.5 pt-1.5 border-t border-base-300/70 max-h-24 overflow-y-auto space-y-1 text-[11px]"
          >
            {history.map((entry) => (
              <li
                key={`${entry.targetId}-${entry.url}-${entry.seenAt}`}
                className="flex items-center justify-between gap-2 text-base-content/80"
              >
                <span className="font-mono truncate" title={entry.url}>
                  {formatCompactUrl(entry.url)}
                </span>
                <span className="text-[10px] opacity-60 shrink-0 font-mono">
                  {formatTime(entry.seenAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
