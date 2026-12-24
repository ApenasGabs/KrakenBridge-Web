import { describe, it, expect } from 'vitest';
import { parseExactColor, splitTextWithColors, extractUniqueColors } from '../colorParser';

describe('colorParser', () => {
  describe('parseExactColor', () => {
    it('reconhece hex de 6 e 8 dígitos corretamente', () => {
      const hex6 = parseExactColor('#0B0D11');
      expect(hex6).toEqual({
        raw: '#0B0D11',
        cssColor: '#0B0D11',
        normalizedKey: '#0b0d11',
        hasAlpha: false,
      });

      const hex8Translucent = parseExactColor('#3B82F680');
      expect(hex8Translucent?.hasAlpha).toBe(true);
      expect(hex8Translucent?.normalizedKey).toBe('#3b82f680');

      const hex8Opaque = parseExactColor('#3B82F6FF');
      expect(hex8Opaque?.hasAlpha).toBe(false);
    });

    it('reconhece hex de 3 dígitos seguros e rejeita números de issue/HTTP', () => {
      expect(parseExactColor('#fff')?.normalizedKey).toBe('#ffffff');
      expect(parseExactColor('#000')?.normalizedKey).toBe('#000000');
      expect(parseExactColor('#333')?.normalizedKey).toBe('#333333');
      expect(parseExactColor('#f0a')?.normalizedKey).toBe('#ff00aa');

      // Falsos positivos comuns em chats de engenharia
      expect(parseExactColor('#123')).toBeNull();
      expect(parseExactColor('#276')).toBeNull();
      expect(parseExactColor('#404')).toBeNull();
      expect(parseExactColor('#2266')).toBeNull();
      expect(parseExactColor('#2421')).toBeNull();
      expect(parseExactColor('#12619')).toBeNull();
      expect(parseExactColor('#1234567')).toBeNull();
    });

    it('reconhece funções CSS rgb, rgba, hsl, hsla e oklch', () => {
      const rgb = parseExactColor('rgb(59, 130, 246)');
      expect(rgb).not.toBeNull();
      expect(rgb?.hasAlpha).toBe(false);

      const rgba = parseExactColor('rgba(255, 255, 255, 0.10)');
      expect(rgba).not.toBeNull();
      expect(rgba?.hasAlpha).toBe(true);

      const rgbModern = parseExactColor('rgb(59 130 246 / 50%)');
      expect(rgbModern).not.toBeNull();
      expect(rgbModern?.hasAlpha).toBe(true);

      const hsl = parseExactColor('hsl(217, 91%, 60%)');
      expect(hsl).not.toBeNull();
      expect(hsl?.hasAlpha).toBe(false);

      const hsla = parseExactColor('hsla(217, 91%, 60%, 0.4)');
      expect(hsla).not.toBeNull();
      expect(hsla?.hasAlpha).toBe(true);

      const oklch = parseExactColor('oklch(0.65 0.2 250 / 0.8)');
      expect(oklch).not.toBeNull();
      expect(oklch?.hasAlpha).toBe(true);
    });

    it('rejeita funções CSS com valores inválidos, intervalos ou separadores misturados', () => {
      expect(parseExactColor('rgb(300, 0, 0)')).toBeNull();
      expect(parseExactColor('rgba(255,255,255,0.05–0.07)')).toBeNull();
      expect(parseExactColor('rgba(255, 255, 255, 1.5)')).toBeNull();
      expect(parseExactColor('hsl(210, 120%, 50%)')).toBeNull();
      expect(parseExactColor('oklch(1.5 0.2 250)')).toBeNull();
      // Sintaxe mista inválida (vírgula + espaço + barra)
      expect(parseExactColor('rgb(255, 0 0 / 0.5)')).toBeNull();
      expect(parseExactColor('rgb(255 0 0, 0.5)')).toBeNull();
      expect(parseExactColor('hsl(210, 50% 50% / 0.5)')).toBeNull();
    });
  });

  describe('splitTextWithColors', () => {
    it('separa múltiplas cores em texto corrido mantendo o texto original', () => {
      const segments = splitTextWithColors(
        'Dark: fundo #0B0D11, acento #3B82F6 e vidro rgba(255,255,255,0.10).'
      );
      const colors = segments.filter((s) => s.type === 'color').map((s) => s.color.raw);
      expect(colors).toEqual(['#0B0D11', '#3B82F6', 'rgba(255,255,255,0.10)']);
    });

    it('ignora URLs com âncoras hex, caminhos de branch, identificadores com hífen e números de issue', () => {
      const segments = splitTextWithColors(
        'Veja https://example.com/#ff00aa, branch feat/#abc123, token #123456-foo e as issues #12619, #2266 e #276.'
      );
      const colors = segments.filter((s) => s.type === 'color');
      expect(colors).toHaveLength(0);
    });
  });

  describe('extractUniqueColors', () => {
    it('deduplica cores equivalentes (hex e rgb com espaçamento distinto) e ignora Mermaid fechado ou aberto', () => {
      const md = [
        'Fundo `#0B0D11`, texto `#FFFFFF`, `#fff`, `#0b0d11`, `rgb(59, 130, 246)` e `rgb(59,130,246)`.',
        'Veja [docs](https://example.com/#ff00aa).',
        '```mermaid',
        'graph TD',
        '  style A fill:#123456',
        '```',
        'Acento `oklch(0.65 0.2 250)`.',
        '```mermaid',
        'graph LR',
        '  style B fill:#654321',
      ].join('\n');

      const colors = extractUniqueColors(md);
      expect(colors.map((c) => c.raw)).toEqual([
        '#0B0D11',
        '#FFFFFF',
        'rgb(59, 130, 246)',
        'oklch(0.65 0.2 250)',
      ]);
    });
  });
});
