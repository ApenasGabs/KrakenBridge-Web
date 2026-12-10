import { describe, it, expect } from 'vitest';
import { getLabelBadgeStyle, stripMarkdown } from '../issuePreview';

describe('issuePreview - stripMarkdown', () => {
  it('remove cabeçalhos, ênfase, links e código', () => {
    const md = '## Contexto\nCorrigir **bloqueios** da `ux-audit` em [#260](https://github.com/x/y/issues/260).';
    expect(stripMarkdown(md)).toBe('Contexto Corrigir bloqueios da ux-audit em #260.');
  });

  it('remove listas, checkboxes, citações, comentários HTML e blocos de código', () => {
    const md = '<!-- template -->\n> Nota\n- [ ] item A\n* item B\n1. item C\n```ts\nconst a = 1;\n```';
    expect(stripMarkdown(md)).toBe('Nota item A item B item C');
  });

  it('remove separadores de tabelas', () => {
    const md = '| Coluna | Valor |\n|---|---|\n| a | b |';
    expect(stripMarkdown(md)).toBe('Coluna Valor a b');
  });

  it('preserva identificadores com underscore', () => {
    expect(stripMarkdown('usar snake_case_var aqui')).toBe('usar snake_case_var aqui');
  });
});

describe('issuePreview - getLabelBadgeStyle', () => {
  it('retorna undefined para cores ausentes ou inválidas', () => {
    expect(getLabelBadgeStyle(undefined)).toBeUndefined();
    expect(getLabelBadgeStyle('')).toBeUndefined();
    expect(getLabelBadgeStyle('red')).toBeUndefined();
  });

  it('mistura a cor da label com base-content para contraste em qualquer tema', () => {
    const style = getLabelBadgeStyle('0e8a16');
    expect(style?.color).toBe('color-mix(in oklab, #0e8a16 45%, var(--color-base-content))');
    expect(style?.backgroundColor).toBe('color-mix(in oklab, #0e8a16 18%, transparent)');
  });
});
