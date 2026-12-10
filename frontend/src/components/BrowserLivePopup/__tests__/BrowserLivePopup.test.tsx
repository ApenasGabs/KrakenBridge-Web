import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { BrowserLivePopup } from '../BrowserLivePopup';
import { api } from '../../../services/api';
import type {
  BrowserLiveFrame,
  BrowserLiveSessionsResponse,
  BrowserLiveStatusPayload
} from '../../../types';

type StreamCallbacks = {
  onSessions?: (data: BrowserLiveSessionsResponse) => void;
  onFrame?: (frame: BrowserLiveFrame) => void;
  onStatus?: (status: BrowserLiveStatusPayload) => void;
  onError?: (err: Event | unknown) => void;
};

describe('BrowserLivePopup (Issue #254)', () => {
  let latestCallbacks: StreamCallbacks = {};
  let closeMock: ReturnType<typeof vi.fn>;
  let createStreamSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    latestCallbacks = {};
    closeMock = vi.fn();
    createStreamSpy = vi
      .spyOn(api, 'createBrowserLiveEventSource')
      .mockImplementation((_opts, callbacks) => {
        latestCallbacks = callbacks;
        return { close: closeMock } as unknown as EventSource;
      });
  });

  it('não renderiza nada nem abre SSE quando isOpen=false', () => {
    const { container } = render(<BrowserLivePopup isOpen={false} onClose={vi.fn()} />);
    expect(container.firstChild).toBeNull();
    expect(createStreamSpy).not.toHaveBeenCalled();
  });

  it('exibe estado de aguardo inicial e fecha o EventSource no unmount', () => {
    const { unmount } = render(<BrowserLivePopup isOpen={true} onClose={vi.fn()} />);

    expect(createStreamSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('browser-live-popup')).toBeInTheDocument();
    expect(screen.getByTestId('browser-live-empty')).toBeInTheDocument();

    unmount();
    expect(closeMock).toHaveBeenCalledTimes(1);
  });

  it('renderiza frame JPEG ao vivo, URL, dimensões da viewport e seletor de abas', () => {
    const onTabCountChange = vi.fn();
    render(
      <BrowserLivePopup
        isOpen={true}
        onClose={vi.fn()}
        onTabCountChange={onTabCountChange}
      />
    );

    act(() => {
      latestCallbacks.onSessions?.({
        available: true,
        browserlessConfigured: true,
        tabs: [
          {
            id: 'TARGET_PAGE_1',
            browserId: 'browser-1',
            title: 'Kraken Preview',
            url: 'https://kraken.apenasgabs.dev/chat',
            running: true,
            startedOn: 2000,
            timeAliveMs: 3000
          },
          {
            id: 'TARGET_PAGE_2',
            browserId: 'browser-1',
            title: 'Docs',
            url: 'https://example.com/docs',
            running: true,
            startedOn: 1500,
            timeAliveMs: 1000
          }
        ],
        activeTargetId: 'TARGET_PAGE_1',
        lastFrame: null,
        history: [
          {
            targetId: 'TARGET_PAGE_1',
            url: 'https://kraken.apenasgabs.dev/chat',
            title: 'Kraken Preview',
            seenAt: Date.now()
          }
        ]
      });

      latestCallbacks.onStatus?.({
        state: 'streaming',
        activeTargetId: 'TARGET_PAGE_1',
        message: 'Transmitindo tela ao vivo',
        tabCount: 2
      });

      latestCallbacks.onFrame?.({
        targetId: 'TARGET_PAGE_1',
        url: 'https://kraken.apenasgabs.dev/chat',
        title: 'Kraken Preview',
        data: 'ZmFrZV9mcmFtZQ==',
        mimeType: 'image/jpeg',
        metadata: {
          deviceWidth: 1440,
          deviceHeight: 900,
          pageScaleFactor: 1,
          scrollOffsetX: 0,
          scrollOffsetY: 0,
          timestamp: Date.now() / 1000
        },
        capturedAt: Date.now(),
        isLastSnapshot: false
      });
    });

    expect(onTabCountChange).toHaveBeenCalledWith(2);
    expect(screen.getByTestId('browser-live-status-badge')).toHaveTextContent('AO VIVO');
    expect(screen.getByTestId('browser-live-url')).toHaveTextContent('https://kraken.apenasgabs.dev/chat');
    expect(screen.getByTestId('browser-live-viewport')).toHaveTextContent('1440×900');

    const img = screen.getByTestId('browser-live-frame') as HTMLImageElement;
    expect(img.src).toBe('data:image/jpeg;base64,ZmFrZV9mcmFtZQ==');

    // Trocar de aba reconecta o EventSource apontando para TARGET_PAGE_2
    expect(screen.getByTestId('browser-live-tabs')).toBeInTheDocument();
    expect(screen.getByTestId('browser-live-tab-auto')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('browser-live-tab-1'));
    expect(createStreamSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ targetId: 'TARGET_PAGE_2' }),
      expect.any(Object)
    );

    // Abrir histórico
    fireEvent.click(screen.getByTestId('browser-live-history-toggle'));
    expect(screen.getByTestId('browser-live-history-list')).toBeInTheDocument();
  });

  it('congela na última captura quando a sessão encerra e suporta minimizar/restaurar/fechar', () => {
    const onClose = vi.fn();
    render(<BrowserLivePopup isOpen={true} onClose={onClose} />);

    act(() => {
      latestCallbacks.onFrame?.({
        targetId: 'TARGET_OLD',
        url: 'https://example.com',
        title: 'Example',
        data: 'bGFzdF9zbmFwc2hvdA==',
        mimeType: 'image/jpeg',
        metadata: {
          deviceWidth: 375,
          deviceHeight: 812,
          pageScaleFactor: 2,
          scrollOffsetX: 0,
          scrollOffsetY: 0,
          timestamp: Date.now() / 1000
        },
        capturedAt: Date.now(),
        isLastSnapshot: true
      });
      latestCallbacks.onStatus?.({
        state: 'idle',
        activeTargetId: null,
        message: 'Nenhuma aba aberta agora — exibindo última captura.',
        tabCount: 0
      });
    });

    expect(screen.getByTestId('browser-live-snapshot-overlay')).toHaveTextContent('Última captura');
    expect(screen.getByTestId('browser-live-viewport')).toHaveTextContent('375×812');

    // Minimizar
    fireEvent.click(screen.getByTestId('browser-live-minimize-btn'));
    expect(screen.getByTestId('browser-live-minimized')).toBeInTheDocument();
    expect(screen.getByTestId('browser-live-minimized-label-btn')).toBeInTheDocument();
    expect(screen.getByTestId('browser-live-minimized-close-btn')).toBeInTheDocument();

    // Restaurar
    fireEvent.click(screen.getByTestId('browser-live-restore-btn'));
    expect(screen.getByTestId('browser-live-popup')).toBeInTheDocument();

    // Fechar
    fireEvent.click(screen.getByTestId('browser-live-close-btn'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
