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
  Camera
} from 'lucide-react';
import { api } from '../../services/api';
import { useViewport } from '../../hooks/useViewport';
import type {
  BrowserLiveFrame,
  BrowserLiveHistoryEntry,
  BrowserLiveStatusPayload,
  BrowserLiveTab
} from '../../types';

export interface BrowserLivePopupProps {
  isOpen: boolean;
  onClose: () => void;
  onTabCountChange?: (count: number) => void;
}

const isSafeHttpUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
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

export const BrowserLivePopup: React.FC<BrowserLivePopupProps> = ({
  isOpen,
  onClose,
  onTabCountChange
}) => {
  const { isMobile } = useViewport();
  const [isMinimized, setIsMinimized] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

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

  // Posição arrastável no desktop (offset a partir do canto inferior esquerdo)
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
        const maxX = Math.max(0, window.innerWidth - 360);
        const maxUp = Math.max(0, window.innerHeight - 160);
        const nextX = Math.max(0, Math.min(maxX, dragStateRef.current.originX + dx));
        const nextY = Math.max(-maxUp, Math.min(0, dragStateRef.current.originY + dy));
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
    [dragOffset.x, dragOffset.y, isMobile]
  );

  if (!isOpen) return null;

  const activeTab = tabs.find((tab) => tab.id === activeTargetId) ?? tabs[0] ?? null;
  const currentUrl = activeTab?.url || frame?.url || '';
  const currentTitle = activeTab?.title || frame?.title || 'Navegador do Kraken';
  const isLive = status.state === 'streaming' && tabs.length > 0;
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

  // Modo minimizado (pílula discreta)
  if (isMinimized) {
    return (
      <div
        data-testid="browser-live-minimized"
        role="dialog"
        aria-label="Navegador ao vivo minimizado"
        style={positionStyle}
        className={`fixed z-40 shadow-lg border border-base-300 bg-base-100 rounded-full px-3 py-1.5 flex items-center gap-2 max-w-[calc(100vw-1.5rem)] ${
          isMobile ? 'bottom-16 left-3' : 'bottom-4 left-4'
        }`}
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
      ? 'inset-x-2 bottom-16 top-16 w-auto'
      : 'inset-x-2 bottom-16 w-auto'
    : isExpanded
      ? 'bottom-4 left-4 w-[min(820px,calc(100vw-2rem))]'
      : 'bottom-4 left-4 w-[min(460px,calc(100vw-2rem))]';

  return (
    <div
      data-testid="browser-live-popup"
      role="dialog"
      aria-label="Visualização ao vivo do navegador"
      style={positionStyle}
      className={`fixed z-40 card bg-base-100 border border-base-300 shadow-lg overflow-hidden flex flex-col ${containerSizeClass}`}
    >
      {/* Barra de título (arrastável no desktop) */}
      <div
        onPointerDown={handleHeaderPointerDown}
        className={`flex items-center justify-between gap-2 px-3 py-2 bg-base-200/90 border-b border-base-300 select-none ${
          isMobile ? '' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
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
          className="flex items-center gap-1 px-2.5 py-1.5 bg-base-200/50 border-b border-base-300 overflow-x-auto"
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

      {/* Barra de URL e dimensões da viewport */}
      <div className="flex items-center gap-2 px-3 py-1.5 bg-base-100 border-b border-base-300 text-[11px]">
        <Globe className="w-3.5 h-3.5 text-base-content/50 shrink-0" />
        <span
          data-testid="browser-live-url"
          className="font-mono text-base-content/80 truncate flex-1"
          title={currentUrl || 'Nenhuma URL ativa'}
        >
          {currentUrl || 'Aguardando navegação do agente...'}
        </span>
        {viewportLabel && (
          <span
            data-testid="browser-live-viewport"
            className="badge badge-xs badge-outline font-mono shrink-0"
            title="Resolução da viewport sendo renderizada"
          >
            {viewportLabel}
          </span>
        )}
        {currentUrl && isSafeHttpUrl(currentUrl) && (
          <a
            href={currentUrl}
            target="_blank"
            rel="noopener noreferrer"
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
        className={`relative bg-neutral/95 flex items-center justify-center overflow-hidden ${
          isMobile
            ? isExpanded
              ? 'flex-1 min-h-[260px]'
              : 'h-[230px]'
            : isExpanded
              ? 'h-[480px]'
              : 'h-[270px]'
        }`}
      >
        {frame ? (
          <>
            <img
              data-testid="browser-live-frame"
              src={`data:${frame.mimeType};base64,${frame.data}`}
              alt={`Tela ao vivo do navegador: ${currentTitle}`}
              className="w-full h-full object-contain select-none"
              draggable={false}
            />
            {isSnapshotFallback && (
              <div
                data-testid="browser-live-snapshot-overlay"
                className="absolute top-2 left-2 badge badge-sm bg-base-100/90 border-base-300 text-base-content gap-1.5 shadow"
              >
                <Camera className="w-3 h-3 text-info" />
                <span>Última captura • {formatTime(frame.capturedAt)}</span>
              </div>
            )}
          </>
        ) : (
          <div
            data-testid="browser-live-empty"
            className="flex flex-col items-center justify-center text-center px-6 py-8 text-neutral-content/75 gap-2"
          >
            {status.state === 'unavailable' ? (
              <WifiOff className="w-8 h-8 text-warning/80" />
            ) : (
              <Radio className="w-8 h-8 text-primary/80 animate-pulse" />
            )}
            <p className="text-xs font-medium">{status.message}</p>
            <p className="text-[11px] opacity-70 max-w-xs">
              Assim que eu ou outro agente abrir uma página para testar, a tela aparecerá aqui em tempo real.
            </p>
          </div>
        )}
      </div>

      {/* Rodapé com status e histórico curto de URLs */}
      <div className="bg-base-200/70 border-t border-base-300 px-3 py-1.5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-base-content/70">
          <span className="truncate">{status.message}</span>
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
            className="mt-1.5 pt-1.5 border-t border-base-300/70 max-h-28 overflow-y-auto space-y-1 text-[11px]"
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
