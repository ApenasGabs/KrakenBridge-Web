import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { BrowserLivePopup } from '../BrowserLivePopup';
import { mapClientPointToViewport } from '../browserLiveCoordinates';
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
  let sendInputSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    window.localStorage.clear();
    latestCallbacks = {};
    closeMock = vi.fn();
    createStreamSpy = vi
      .spyOn(api, 'createBrowserLiveEventSource')
      .mockImplementation((_opts, callbacks) => {
        latestCallbacks = callbacks;
        return { close: closeMock } as unknown as EventSource;
      });
    sendInputSpy = vi
      .spyOn(api, 'sendBrowserLiveInput')
      .mockResolvedValue({ ok: true, targetId: 'TARGET_PAGE_1', actionType: 'click' });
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

  it('mapeia corretamente coordenadas com letterbox em mapClientPointToViewport', () => {
    // Viewport mobile 375x812 exibida em container 400x200 (faixas pretas nas laterais)
    const center = mapClientPointToViewport({
      clientX: 200,
      clientY: 100,
      rect: { left: 0, top: 0, width: 400, height: 200 },
      naturalWidth: 375,
      naturalHeight: 812,
      deviceWidth: 375,
      deviceHeight: 812
    });
    expect(center).not.toBeNull();
    expect(center!.x).toBeGreaterThanOrEqual(187);
    expect(center!.x).toBeLessThanOrEqual(188);
    expect(center!.y).toBe(406);

    // Clique na área preta lateral (fora da imagem renderizada) retorna null
    const outside = mapClientPointToViewport({
      clientX: 10,
      clientY: 100,
      rect: { left: 0, top: 0, width: 400, height: 200 },
      naturalWidth: 375,
      naturalHeight: 812,
      deviceWidth: 375,
      deviceHeight: 812
    });
    expect(outside).toBeNull();
  });

  it('alterna ancoragem nos 4 cantos no desktop e inicia no topo com alternância Topo/Base no mobile', () => {
    // Desktop (default width >= 1024)
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1440 });
    const { unmount } = render(<BrowserLivePopup isOpen={true} onClose={vi.fn()} />);
    const popup = screen.getByTestId('browser-live-popup');
    expect(popup).toHaveAttribute('data-dock', 'bottom-left');

    fireEvent.click(screen.getByTestId('browser-live-dock-btn'));
    expect(popup).toHaveAttribute('data-dock', 'bottom-right');
    fireEvent.click(screen.getByTestId('browser-live-dock-btn'));
    expect(popup).toHaveAttribute('data-dock', 'top-right');
    fireEvent.click(screen.getByTestId('browser-live-dock-btn'));
    expect(popup).toHaveAttribute('data-dock', 'top-left');
    unmount();

    // Mobile (375px) inicia no topo e alterna para base
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 375 });
    render(<BrowserLivePopup isOpen={true} onClose={vi.fn()} />);
    const mobilePopup = screen.getByTestId('browser-live-popup');
    expect(mobilePopup).toHaveAttribute('data-dock', 'top');
    expect(mobilePopup.className).toContain('top-14');

    fireEvent.click(screen.getByTestId('browser-live-dock-btn'));
    expect(mobilePopup).toHaveAttribute('data-dock', 'bottom');
    expect(mobilePopup.className).toContain('bottom-16');

    // Restaurar largura desktop para os próximos testes
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1440 });
  });

  it('suporta Modo Interativo (clicar, digitar, teclas especiais e navegar) somente quando ativado', () => {
    render(<BrowserLivePopup isOpen={true} onClose={vi.fn()} />);

    act(() => {
      latestCallbacks.onSessions?.({
        available: true,
        browserlessConfigured: true,
        tabs: [
          {
            id: 'TARGET_PAGE_1',
            browserId: 'browser-1',
            title: 'App Live',
            url: 'https://apenasgabs.dev/',
            running: true,
            startedOn: 1000,
            timeAliveMs: 2000
          }
        ],
        activeTargetId: 'TARGET_PAGE_1',
        lastFrame: null,
        history: []
      });
      latestCallbacks.onStatus?.({
        state: 'streaming',
        activeTargetId: 'TARGET_PAGE_1',
        message: 'Transmitindo tela ao vivo',
        tabCount: 1
      });
      latestCallbacks.onFrame?.({
        targetId: 'TARGET_PAGE_1',
        url: 'https://apenasgabs.dev/',
        title: 'App Live',
        data: 'ZmFrZV9mcmFtZQ==',
        mimeType: 'image/jpeg',
        metadata: {
          deviceWidth: 800,
          deviceHeight: 400,
          pageScaleFactor: 1,
          scrollOffsetX: 0,
          scrollOffsetY: 0,
          timestamp: Date.now() / 1000
        },
        capturedAt: Date.now(),
        isLastSnapshot: false
      });
    });

    // Por padrão, modo controle está desligado e não envia clique
    expect(screen.queryByTestId('browser-live-control-bar')).not.toBeInTheDocument();
    const img = screen.getByTestId('browser-live-frame') as HTMLImageElement;
    vi.spyOn(img, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 400,
      height: 200,
      right: 400,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({})
    });
    Object.defineProperty(img, 'naturalWidth', { configurable: true, value: 800 });
    Object.defineProperty(img, 'naturalHeight', { configurable: true, value: 400 });

    fireEvent.click(img, { clientX: 200, clientY: 100 });
    expect(sendInputSpy).not.toHaveBeenCalled();

    // Ativar modo interativo
    fireEvent.click(screen.getByTestId('browser-live-interactive-btn'));
    expect(screen.getByTestId('browser-live-control-bar')).toBeInTheDocument();

    // Clique na imagem dispara click mapeado para 400x200 (centro de 800x400)
    fireEvent.click(img, { clientX: 200, clientY: 100 });
    expect(sendInputSpy).toHaveBeenCalledWith('TARGET_PAGE_1', {
      type: 'click',
      x: 400,
      y: 200,
      button: 'left'
    });
    expect(screen.getByTestId('browser-live-click-marker')).toBeInTheDocument();

    // Enviar texto pela barrinha
    fireEvent.change(screen.getByTestId('browser-live-text-input'), {
      target: { value: 'ola kraken' }
    });
    fireEvent.click(screen.getByTestId('browser-live-text-send-btn'));
    expect(sendInputSpy).toHaveBeenCalledWith('TARGET_PAGE_1', {
      type: 'text',
      text: 'ola kraken'
    });

    // Enviar tecla Enter, Voltar, Recarregar e Navegar
    fireEvent.click(screen.getByTestId('browser-live-key-enter'));
    expect(sendInputSpy).toHaveBeenCalledWith('TARGET_PAGE_1', { type: 'key', key: 'Enter' });

    fireEvent.click(screen.getByTestId('browser-live-back-btn'));
    expect(sendInputSpy).toHaveBeenCalledWith('TARGET_PAGE_1', { type: 'back' });

    fireEvent.click(screen.getByTestId('browser-live-reload-btn'));
    expect(sendInputSpy).toHaveBeenCalledWith('TARGET_PAGE_1', { type: 'reload' });

    fireEvent.change(screen.getByTestId('browser-live-url-input'), {
      target: { value: 'example.com/test' }
    });
    fireEvent.click(screen.getByTestId('browser-live-url-go-btn'));
    expect(sendInputSpy).toHaveBeenCalledWith('TARGET_PAGE_1', {
      type: 'navigate',
      url: 'https://example.com/test'
    });
  });
});
