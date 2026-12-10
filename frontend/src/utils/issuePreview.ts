import type { CSSProperties } from 'react';

const HEX_COLOR_PATTERN = /^[0-9a-f]{6}$/i;

/**
 * Estilo de badge para labels do GitHub legível em qualquer tema DaisyUI.
 * Mistura a cor da label com `base-content` para garantir contraste tanto em temas
 * claros quanto escuros (auditoria UX #260).
 */
export const getLabelBadgeStyle = (color?: string | null): CSSProperties | undefined => {
  if (!color || !HEX_COLOR_PATTERN.test(color)) return undefined;
  return {
    backgroundColor: `color-mix(in oklab, #${color} 18%, transparent)`,
    borderColor: `color-mix(in oklab, #${color} 45%, transparent)`,
    color: `color-mix(in oklab, #${color} 45%, var(--color-base-content))`
  };
};

/**
 * Remove sintaxe Markdown crua de um trecho para exibição em previews de uma linha.
 */
export const stripMarkdown = (markdown: string): string =>
  markdown
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, '')
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, '')
    .replace(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/gm, '')
    .replace(/^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-*:?\s*$/gm, '')
    .replace(/\|/g, ' ')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,;:!?]|$)/g, '$1$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
