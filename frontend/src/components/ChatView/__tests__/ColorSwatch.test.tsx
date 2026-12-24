import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MessageItem } from '../MessageItem';
import type { ChatMessage } from '../../../types';

describe('MessageItem — Swatches inline e Paleta da Mensagem', () => {
  const writeTextMock = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.clearAllMocks();
    writeTextMock.mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renderiza swatch inline para código inline e texto corrido, marca alpha e copia ao clicar', async () => {
    const message: ChatMessage = {
      id: 'msg-colors-1',
      role: 'assistant',
      text: 'Dark: fundo `#0B0D11`, superfícies #14171F e borda `rgba(255, 255, 255, 0.10)`.',
      timestamp: '2026-12-24T03:30:00.000Z',
    };

    render(<MessageItem message={message} />);

    // 3 inline + 3 na paleta = 6 chips
    const chips = screen.getAllByTestId('color-swatch-chip');
    expect(chips).toHaveLength(6);

    const previews = screen.getAllByTestId('color-swatch-preview');
    expect(previews[0]).toHaveAttribute('data-has-alpha', 'false');
    expect(previews[2]).toHaveAttribute('data-has-alpha', 'true');

    const palette = screen.getByTestId('message-color-palette');
    expect(palette).toBeInTheDocument();
    expect(palette).toHaveTextContent('Paleta da mensagem (3 cores)');

    await act(async () => {
      fireEvent.click(chips[0]);
      await Promise.resolve();
    });

    expect(writeTextMock).toHaveBeenCalledWith('#0B0D11');
    expect(chips[0]).toHaveAttribute('aria-label', 'Cor #0B0D11 copiada');
  });

  it('renderiza swatches em headings, listas, tabelas, citações, tachado e mensagens do usuário', () => {
    const message: ChatMessage = {
      id: 'msg-markdown-elements',
      role: 'user',
      text: [
        '### Cabeçalho #112233',
        '- Lista com **#445566**',
        '> Citação com ~~#778899~~',
        '',
        '| Token | Cor |',
        '| --- | --- |',
        '| accent | #AABBCC |',
      ].join('\n'),
      timestamp: '2026-12-24T03:30:00.000Z',
    };

    render(<MessageItem message={message} />);

    // 4 inline + 4 na paleta = 8 chips
    const chips = screen.getAllByTestId('color-swatch-chip');
    expect(chips).toHaveLength(8);
    expect(screen.getByTestId('message-color-palette')).toHaveTextContent(
      'Paleta da mensagem (4 cores)'
    );
  });

  it('não exibe paleta quando a mensagem cita apenas 1 cor única', () => {
    const message: ChatMessage = {
      id: 'msg-colors-single',
      role: 'assistant',
      text: 'A cor principal é `#3B82F6` (repetida: #3b82f6).',
      timestamp: '2026-12-24T03:30:00.000Z',
    };

    render(<MessageItem message={message} />);

    expect(screen.getAllByTestId('color-swatch-chip')).toHaveLength(2);
    expect(screen.queryByTestId('message-color-palette')).not.toBeInTheDocument();
  });

  it('não gera falsos positivos para números de issue como #12619, #2266 e #276', () => {
    const message: ChatMessage = {
      id: 'msg-issues-only',
      role: 'assistant',
      text: 'Corrigimos as issues `#12619`, #2266 e #276 no repositório.',
      timestamp: '2026-12-24T03:30:00.000Z',
    };

    render(<MessageItem message={message} />);

    expect(screen.queryByTestId('color-swatch-chip')).not.toBeInTheDocument();
    expect(screen.queryByTestId('message-color-palette')).not.toBeInTheDocument();
  });

  it('permite expandir e recolher a paleta com aria-expanded quando há mais de 12 cores únicas', () => {
    const hexes = Array.from({ length: 15 }, (_, i) => {
      const hex = (0x102030 + i * 0x0a0b0c).toString(16).padStart(6, '0');
      return `#${hex.toUpperCase()}`;
    });

    const message: ChatMessage = {
      id: 'msg-many-colors',
      role: 'assistant',
      text: `Cores: ${hexes.map((h) => `\`${h}\``).join(', ')}`,
      timestamp: '2026-12-24T03:30:00.000Z',
    };

    render(<MessageItem message={message} />);

    const toggle = screen.getByTestId('message-color-palette-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent('Ver todas (+3)');

    // 15 inline + 12 visíveis na paleta = 27
    expect(screen.getAllByTestId('color-swatch-chip')).toHaveLength(27);

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveTextContent('Mostrar menos');
    // 15 inline + 15 na paleta = 30
    expect(screen.getAllByTestId('color-swatch-chip')).toHaveLength(30);
  });

  it('limpa o timer de feedback de cópia após 1600ms e no unmount sem vazar estado', async () => {
    vi.useFakeTimers();
    const message: ChatMessage = {
      id: 'msg-timer-cleanup',
      role: 'assistant',
      text: 'Cor `#3B82F6`.',
      timestamp: '2026-12-24T03:30:00.000Z',
    };

    const { unmount } = render(<MessageItem message={message} />);
    const chip = screen.getByTestId('color-swatch-chip');

    await act(async () => {
      fireEvent.click(chip);
      await Promise.resolve();
    });
    expect(chip).toHaveAttribute('aria-label', 'Cor #3B82F6 copiada');

    act(() => {
      vi.advanceTimersByTime(1600);
    });
    expect(chip).toHaveAttribute('aria-label', 'Cor #3B82F6, clique para copiar');

    // Novo clique seguido de unmount imediato não deve lançar erro ao avançar timers
    await act(async () => {
      fireEvent.click(chip);
      await Promise.resolve();
    });
    unmount();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
  });
});
