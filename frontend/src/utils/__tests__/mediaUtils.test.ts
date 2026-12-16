import { describe, it, expect } from 'vitest';
import { isSafeDataImageUrl, isLocalImageSource, resolveImageUrl, formatImageBytes } from '../mediaUtils';

describe('mediaUtils (Issue #210)', () => {
  it('libera apenas data URLs de imagem raster seguras e bloqueia SVG/HTML', () => {
    expect(isSafeDataImageUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isSafeDataImageUrl('data:image/jpeg;base64,/9j/4AAQ')).toBe(true);
    expect(isSafeDataImageUrl('data:image/webp;base64,UklGRg==')).toBe(true);
    expect(isSafeDataImageUrl('data:image/gif;base64,R0lGODlh')).toBe(true);

    expect(isSafeDataImageUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isSafeDataImageUrl('data:text/html;base64,PHNjcmlwdD4=')).toBe(false);
  });

  it('identifica caminhos locais de imagem e ignora URLs externas', () => {
    expect(isLocalImageSource('/workspace/app/screenshot.png')).toBe(true);
    expect(isLocalImageSource('file:///root/.gemini/antigravity-cli/brain/abc/img.webp')).toBe(true);
    expect(isLocalImageSource('./assets/logo.png')).toBe(true);
    expect(isLocalImageSource('https://example.com/photo.jpg')).toBe(false);
    expect(isLocalImageSource('/api/files/media?path=%2Fworkspace%2Fa.png')).toBe(false);
  });

  it('reescreve caminhos locais e file:// para /api/files/media preservando subproject e token', () => {
    const resolved = resolveImageUrl('file:///workspace/demo/tela.png', {
      apiBase: '/chat/api',
      subproject: 'demo',
      token: 'abc123'
    });

    expect(resolved).toBe(
      '/chat/api/files/media?path=%2Fworkspace%2Fdemo%2Ftela.png&subproject=demo&token=abc123'
    );
  });

  it('normaliza URLs de mídia já construídas e bloqueia data:image/svg+xml', () => {
    const normalized = resolveImageUrl('/api/files/media?path=%2Ftmp%2Fimg.png', {
      apiBase: '/chat/api',
      token: 'tok'
    });
    expect(normalized).toBe('/chat/api/files/media?path=%2Ftmp%2Fimg.png&token=tok');

    expect(resolveImageUrl('data:image/svg+xml;base64,PHN2Zz4=', { apiBase: '/api', token: null })).toBe('');
  });

  it('formata tamanho de arquivos corretamente', () => {
    expect(formatImageBytes(512)).toBe('512 B');
    expect(formatImageBytes(2048)).toBe('2.0 KB');
    expect(formatImageBytes(1.5 * 1024 * 1024)).toBe('1.5 MB');
  });

  it('resolve caminhos relativos (./, sem prefixo, ../) contra documentPath preservando subproject e token', () => {
    expect(
      resolveImageUrl('./assets/remote-desktop-dark.png', {
        apiBase: '/api',
        documentPath: 'docs/guide/README.md',
        subproject: 'KrakenBridge-Web',
        token: 'tok1'
      })
    ).toBe('/api/files/media?path=docs%2Fguide%2Fassets%2Fremote-desktop-dark.png&subproject=KrakenBridge-Web&token=tok1');

    expect(
      resolveImageUrl('assets/diagram.png', {
        apiBase: '/api',
        documentPath: 'docs/guide/README.md',
        token: null
      })
    ).toBe('/api/files/media?path=docs%2Fguide%2Fassets%2Fdiagram.png');

    expect(
      resolveImageUrl('../shared/logo.png', {
        apiBase: '/api',
        documentPath: 'docs/guide/README.md',
        token: null
      })
    ).toBe('/api/files/media?path=docs%2Fshared%2Flogo.png');

    expect(
      resolveImageUrl('./assets/img.png', {
        apiBase: '/api',
        documentPath: 'README.md',
        token: null
      })
    ).toBe('/api/files/media?path=assets%2Fimg.png');
  });

  it('resolve caminhos relativos contra documentPath absoluto ou baseDir e bloqueia path traversal acima da raiz', () => {
    expect(
      resolveImageUrl('../img.png', {
        apiBase: '/api',
        documentPath: '/workspace/KrakenBridge-Web/docs/guide/README.md',
        token: null
      })
    ).toBe('/api/files/media?path=%2Fworkspace%2FKrakenBridge-Web%2Fdocs%2Fimg.png');

    expect(
      resolveImageUrl('./screenshots/home.png', {
        apiBase: '/api',
        baseDir: '.ux-review',
        token: null
      })
    ).toBe('/api/files/media?path=.ux-review%2Fscreenshots%2Fhome.png');

    // Tentativa de escapar acima da raiz relativa ou absoluta retorna string vazia
    expect(
      resolveImageUrl('../../../etc/passwd.png', {
        apiBase: '/api',
        documentPath: 'docs/guide/README.md',
        token: null
      })
    ).toBe('');

    expect(
      resolveImageUrl('../../../etc/passwd.png', {
        apiBase: '/api',
        documentPath: '/docs/README.md',
        token: null
      })
    ).toBe('');
  });

  it('mantém compatibilidade com URLs externas, data:, file:// e caminhos absolutos quando documentPath é fornecido', () => {
    const opts = { apiBase: '/api', documentPath: 'docs/guide/README.md', subproject: 'demo', token: null };
    expect(resolveImageUrl('https://example.com/photo.jpg', opts)).toBe('https://example.com/photo.jpg');
    expect(resolveImageUrl('data:image/png;base64,iVBORw0KGgo=', opts)).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(resolveImageUrl('file:///workspace/demo/tela.png', opts)).toBe(
      '/api/files/media?path=%2Fworkspace%2Fdemo%2Ftela.png&subproject=demo'
    );
    expect(resolveImageUrl('/workspace/demo/tela.png', opts)).toBe(
      '/api/files/media?path=%2Fworkspace%2Fdemo%2Ftela.png&subproject=demo'
    );
  });
});
