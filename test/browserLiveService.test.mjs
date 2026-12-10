import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BrowserLiveService,
  isValidTargetId,
  validateBrowserLiveInputAction
} from '../dist-server/services/browserLiveService.js';

class FakeCdpWebSocket {
  constructor(url) {
    this.url = url;
    this.readyState = 0; // CONNECTING
    this.sent = [];
    this.listeners = new Map();
    this.closed = false;
  }

  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(listener);
  }

  emit(type, payload = {}) {
    const set = this.listeners.get(type);
    if (!set) return;
    for (const listener of set) {
      listener(payload);
    }
  }

  open() {
    this.readyState = 1; // OPEN
    this.emit('open', {});
  }

  receiveJson(obj) {
    this.emit('message', { data: JSON.stringify(obj) });
  }

  send(raw) {
    this.sent.push(JSON.parse(raw));
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.readyState = 3; // CLOSED
    this.emit('close', {});
  }
}

const createJsonResponse = (data, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => data
});

test('isValidTargetId valida IDs CDP e bloqueia path traversal/injeção', () => {
  assert.equal(isValidTargetId('B96C217375C923F363823BE6E61BBFDC'), true);
  assert.equal(isValidTargetId('page_target-1234'), true);
  assert.equal(isValidTargetId('../etc/passwd'), false);
  assert.equal(isValidTargetId('abc'), false);
  assert.equal(isValidTargetId('id?token=leak'), false);
  assert.equal(isValidTargetId(null), false);
});

test('getSessionsSnapshot filtra abas válidas, prioriza URLs reais e omite segredos/URLs internas', async () => {
  const service = new BrowserLiveService({
    baseUrl: 'http://192.168.31.5:9222',
    token: 'super_secret_token',
    fetchFn: async () =>
      createJsonResponse([
        {
          id: 'browser-root-1',
          type: 'browser',
          url: 'http://0.0.0.0:3000/'
        },
        {
          id: 'BLANK111111111111',
          type: 'page',
          title: 'about:blank',
          url: 'about:blank',
          startedOn: 2000,
          webSocketDebuggerUrl: 'ws://0.0.0.0:3000/devtools/page/BLANK111111111111',
          killURL: 'http://0.0.0.0:3000/kill/secret'
        },
        {
          id: 'DEVTOOLS111111111',
          type: 'page',
          title: 'DevTools',
          url: 'devtools://devtools/bundled/inspector.html',
          startedOn: 3000
        },
        {
          id: 'PAGE_REAL_123456',
          browserId: 'browser-root-1',
          type: 'page',
          title: 'Kraken Dashboard',
          url: 'https://kraken.apenasgabs.dev/',
          startedOn: 1500,
          timeAliveMs: 4200,
          webSocketDebuggerUrl: 'ws://0.0.0.0:3000/devtools/page/PAGE_REAL_123456',
          killURL: 'http://0.0.0.0:3000/kill/browser-root-1'
        }
      ])
  });

  const snapshot = await service.getSessionsSnapshot();
  assert.equal(snapshot.available, true);
  assert.equal(snapshot.tabs.length, 2);
  assert.equal(snapshot.tabs[0].id, 'PAGE_REAL_123456');
  assert.equal(snapshot.tabs[1].id, 'BLANK111111111111');
  assert.equal(snapshot.activeTargetId, 'PAGE_REAL_123456');
  assert.equal(snapshot.history.length, 1);
  assert.equal(snapshot.history[0].url, 'https://kraken.apenasgabs.dev/');

  const serialized = JSON.stringify(snapshot);
  assert.equal(serialized.includes('super_secret_token'), false);
  assert.equal(serialized.includes('webSocketDebuggerUrl'), false);
  assert.equal(serialized.includes('killURL'), false);

  service.dispose();
});

test('getSessionsSnapshot usa fallback /json/list quando /sessions falha', async () => {
  const requestedUrls = [];
  const service = new BrowserLiveService({
    baseUrl: 'http://192.168.31.5:9222',
    token: 'tok123',
    fetchFn: async (url) => {
      requestedUrls.push(String(url));
      if (String(url).includes('/sessions')) {
        return createJsonResponse({ error: 'not found' }, 404);
      }
      return createJsonResponse([
        {
          id: 'FALLBACK_PAGE_01',
          type: 'page',
          title: 'Fallback Page',
          url: 'https://example.com/'
        }
      ]);
    }
  });

  const snapshot = await service.getSessionsSnapshot();
  assert.equal(snapshot.available, true);
  assert.equal(snapshot.tabs.length, 1);
  assert.equal(snapshot.tabs[0].id, 'FALLBACK_PAGE_01');
  assert.equal(requestedUrls.length, 2);
  assert.match(requestedUrls[0], /\/sessions\?token=tok123$/);
  assert.match(requestedUrls[1], /\/json\/list\?token=tok123$/);

  service.dispose();
});

test('subscribe faz fan-out CDP com 1 conexão por target, envia ACK, cacheia último frame e fecha ao desconectar', async () => {
  const createdSockets = [];
  let activeTabs = [
    {
      id: 'LIVE_PAGE_999999',
      type: 'page',
      title: 'Example Domain',
      url: 'https://example.com/',
      startedOn: 1000
    }
  ];

  const service = new BrowserLiveService({
    baseUrl: 'http://192.168.31.5:9222',
    token: 'secret',
    pollIntervalMs: 60000,
    fetchFn: async () => createJsonResponse(activeTabs),
    createWebSocket: (url) => {
      const sock = new FakeCdpWebSocket(url);
      createdSockets.push(sock);
      return sock;
    }
  });

  const eventsA = [];
  const eventsB = [];

  const unsubA = service.subscribe({ maxWidth: 800, maxHeight: 600, quality: 60 }, (ev) =>
    eventsA.push(ev)
  );
  await new Promise((r) => setTimeout(r, 20));

  const unsubB = service.subscribe({ maxWidth: 960, maxHeight: 640, quality: 65 }, (ev) =>
    eventsB.push(ev)
  );
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(service.getSubscriberCount(), 2);
  assert.equal(createdSockets.length, 1, 'Deve compartilhar 1 único WebSocket CDP para o mesmo target');
  assert.equal(
    createdSockets[0].url,
    'ws://192.168.31.5:9222/devtools/page/LIVE_PAGE_999999?token=secret'
  );

  // Abrir socket e verificar Page.startScreencast
  createdSockets[0].open();
  assert.equal(createdSockets[0].sent[0].method, 'Page.startScreencast');

  // Simular chegada de frame CDP
  createdSockets[0].receiveJson({
    method: 'Page.screencastFrame',
    params: {
      data: 'ZmFrZV9qcGVnX2J5dGVz',
      sessionId: 42,
      metadata: {
        deviceWidth: 1440,
        deviceHeight: 900,
        pageScaleFactor: 1,
        scrollOffsetX: 0,
        scrollOffsetY: 120,
        timestamp: 1700000000
      }
    }
  });

  // Confirmar ACK enviado de volta ao Chrome
  const ackMsg = createdSockets[0].sent.find((m) => m.method === 'Page.screencastFrameAck');
  assert.ok(ackMsg);
  assert.equal(ackMsg.params.sessionId, 42);

  // Ambos os subscribers receberam o frame
  const framesA = eventsA.filter((e) => e.type === 'frame');
  const framesB = eventsB.filter((e) => e.type === 'frame');
  assert.equal(framesA.length, 1);
  assert.equal(framesB.length, 1);
  assert.equal(framesA[0].data.data, 'ZmFrZV9qcGVnX2J5dGVz');
  assert.equal(framesA[0].data.metadata.deviceWidth, 1440);

  // Desconectar apenas A mantém socket aberto para B
  unsubA();
  assert.equal(service.getActiveCdpConnectionCount(), 1);
  assert.equal(createdSockets[0].closed, false);

  // Desconectar B encerra o socket CDP e envia Page.stopScreencast
  unsubB();
  assert.equal(service.getSubscriberCount(), 0);
  assert.equal(service.getActiveCdpConnectionCount(), 0);
  assert.equal(createdSockets[0].closed, true);
  assert.ok(createdSockets[0].sent.some((m) => m.method === 'Page.stopScreencast'));

  // Novo subscriber sem abas abertas recebe o último frame como snapshot
  activeTabs = [];
  const eventsC = [];
  const unsubC = service.subscribe({}, (ev) => eventsC.push(ev));
  await new Promise((r) => setTimeout(r, 20));
  const snapshotFrames = eventsC.filter((e) => e.type === 'frame');
  assert.equal(snapshotFrames.length, 1);
  assert.equal(snapshotFrames[0].data.isLastSnapshot, true);
  assert.equal(snapshotFrames[0].data.data, 'ZmFrZV9qcGVnX2J5dGVz');

  unsubC();
  service.dispose();
});

test('validateBrowserLiveInputAction aceita ações válidas e bloqueia protocolos/coordenadas inseguros', () => {
  assert.deepEqual(validateBrowserLiveInputAction({ type: 'click', x: 120.4, y: 80.6 }), {
    type: 'click',
    x: 120,
    y: 81,
    button: 'left'
  });
  assert.deepEqual(validateBrowserLiveInputAction({ type: 'text', text: 'Olá Kraken!' }), {
    type: 'text',
    text: 'Olá Kraken!'
  });
  assert.deepEqual(validateBrowserLiveInputAction({ type: 'key', key: 'Enter' }), {
    type: 'key',
    key: 'Enter'
  });
  assert.deepEqual(validateBrowserLiveInputAction({ type: 'navigate', url: 'https://apenasgabs.dev' }), {
    type: 'navigate',
    url: 'https://apenasgabs.dev'
  });

  // Inválidos / bloqueios de segurança
  assert.equal(validateBrowserLiveInputAction({ type: 'click', x: -5, y: 10 }), null);
  assert.equal(validateBrowserLiveInputAction({ type: 'click', x: 99999, y: 10 }), null);
  assert.equal(validateBrowserLiveInputAction({ type: 'text', text: '' }), null);
  assert.equal(validateBrowserLiveInputAction({ type: 'key', key: 'F12' }), null);
  assert.equal(validateBrowserLiveInputAction({ type: 'navigate', url: 'javascript:alert(1)' }), null);
  assert.equal(validateBrowserLiveInputAction({ type: 'navigate', url: 'file:///etc/passwd' }), null);
  assert.equal(validateBrowserLiveInputAction({ type: 'navigate', url: 'chrome://settings' }), null);
});

test('dispatchInput envia comandos CDP para target ativo e recusa target desconectado', async () => {
  const createdSockets = [];
  const service = new BrowserLiveService({
    baseUrl: 'http://192.168.31.5:9222',
    token: 'secret',
    pollIntervalMs: 60000,
    fetchFn: async () =>
      createJsonResponse([
        {
          id: 'INTERACTIVE_TARGET_01',
          type: 'page',
          title: 'Interactive App',
          url: 'https://apenasgabs.dev/',
          startedOn: 1000
        }
      ]),
    createWebSocket: (url) => {
      const sock = new FakeCdpWebSocket(url);
      createdSockets.push(sock);
      return sock;
    }
  });

  // Sem conexão ativa deve recusar com ok: false
  const disconnectedRes = await service.dispatchInput('INTERACTIVE_TARGET_01', {
    type: 'click',
    x: 50,
    y: 50
  });
  assert.equal(disconnectedRes.ok, false);

  const unsub = service.subscribe({}, () => {});
  await new Promise((r) => setTimeout(r, 20));
  createdSockets[0].open();

  const clickRes = await service.dispatchInput('INTERACTIVE_TARGET_01', {
    type: 'click',
    x: 200,
    y: 300,
    button: 'left'
  });
  assert.equal(clickRes.ok, true);

  const wheelRes = await service.dispatchInput('INTERACTIVE_TARGET_01', {
    type: 'wheel',
    x: 200,
    y: 300,
    deltaX: 0,
    deltaY: 240
  });
  assert.equal(wheelRes.ok, true);

  const textRes = await service.dispatchInput('INTERACTIVE_TARGET_01', {
    type: 'text',
    text: 'teste@apenasgabs.dev'
  });
  assert.equal(textRes.ok, true);

  const keyRes = await service.dispatchInput('INTERACTIVE_TARGET_01', {
    type: 'key',
    key: 'Enter'
  });
  assert.equal(keyRes.ok, true);

  const navRes = await service.dispatchInput('INTERACTIVE_TARGET_01', {
    type: 'navigate',
    url: 'https://example.com/'
  });
  assert.equal(navRes.ok, true);

  const backRes = await service.dispatchInput('INTERACTIVE_TARGET_01', { type: 'back' });
  const reloadRes = await service.dispatchInput('INTERACTIVE_TARGET_01', { type: 'reload' });
  assert.equal(backRes.ok, true);
  assert.equal(reloadRes.ok, true);

  const sent = createdSockets[0].sent;
  assert.ok(sent.some((m) => m.method === 'Input.dispatchMouseEvent' && m.params.type === 'mousePressed' && m.params.x === 200 && m.params.y === 300));
  assert.ok(sent.some((m) => m.method === 'Input.dispatchMouseEvent' && m.params.type === 'mouseReleased'));
  assert.ok(sent.some((m) => m.method === 'Input.dispatchMouseEvent' && m.params.type === 'mouseWheel' && m.params.deltaY === 240));
  assert.ok(sent.some((m) => m.method === 'Input.insertText' && m.params.text === 'teste@apenasgabs.dev'));
  assert.ok(sent.some((m) => m.method === 'Input.dispatchKeyEvent' && m.params.type === 'keyDown' && m.params.windowsVirtualKeyCode === 13));
  assert.ok(sent.some((m) => m.method === 'Page.navigate' && m.params.url === 'https://example.com/'));
  assert.ok(sent.some((m) => m.method === 'Runtime.evaluate' && m.params.expression === 'window.history.back()'));
  assert.ok(sent.some((m) => m.method === 'Page.reload'));

  unsub();
  service.dispose();
});
