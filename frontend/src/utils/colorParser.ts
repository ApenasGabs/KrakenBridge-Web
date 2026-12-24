export interface ParsedColor {
  /** Texto exato encontrado na mensagem (ex: "#0B0D11" ou "rgba(255, 255, 255, 0.10)") */
  raw: string;
  /** Valor CSS válido para aplicar em backgroundColor */
  cssColor: string;
  /** Chave normalizada para deduplicação case-insensitive */
  normalizedKey: string;
  /** Indica se a cor possui canal alfa translúcido (exibe fundo checkerboard) */
  hasAlpha: boolean;
}

export type TextColorSegment =
  | { type: 'text'; value: string }
  | { type: 'color'; color: ParsedColor };

const HEX_8_RE = /^#([0-9a-fA-F]{8})$/;
const HEX_6_RE = /^#([0-9a-fA-F]{6})$/;
const HEX_3_RE = /^#([0-9a-fA-F]{3})$/;

// Funções CSS de cor válidas: ramos separados para sintaxe clássica (vírgulas) vs CSS Color 4 (espaços + "/")
const RGB_LEGACY_RE =
  /^rgba?\(\s*(\d{1,3}(?:\.\d+)?%?)\s*,\s*(\d{1,3}(?:\.\d+)?%?)\s*,\s*(\d{1,3}(?:\.\d+)?%?)(?:\s*,\s*(\d*(?:\.\d+)?%?))?\s*\)$/i;
const RGB_MODERN_RE =
  /^rgba?\(\s*(\d{1,3}(?:\.\d+)?%?)\s+(\d{1,3}(?:\.\d+)?%?)\s+(\d{1,3}(?:\.\d+)?%?)(?:\s*\/\s*(\d*(?:\.\d+)?%?))?\s*\)$/i;

const HSL_LEGACY_RE =
  /^hsla?\(\s*(-?\d+(?:\.\d+)?(?:deg|rad|grad|turn)?)\s*,\s*(\d{1,3}(?:\.\d+)?%)\s*,\s*(\d{1,3}(?:\.\d+)?%)(?:\s*,\s*(\d*(?:\.\d+)?%?))?\s*\)$/i;
const HSL_MODERN_RE =
  /^hsla?\(\s*(-?\d+(?:\.\d+)?(?:deg|rad|grad|turn)?)\s+(\d{1,3}(?:\.\d+)?%)\s+(\d{1,3}(?:\.\d+)?%)(?:\s*\/\s*(\d*(?:\.\d+)?%?))?\s*\)$/i;

const OKLCH_FUNC_RE =
  /^oklch\(\s*(\d*(?:\.\d+)?%?)\s+(\d*(?:\.\d+)?%?)\s+(-?\d+(?:\.\d+)?(?:deg|rad|grad|turn)?)(?:\s*\/\s*(\d*(?:\.\d+)?%?))?\s*\)$/i;

// Regex combinada para localizar candidatos de cor em texto corrido, ignorando URLs
const COLOR_TOKEN_RE =
  /(https?:\/\/[^\s)<>]+)|(rgba?\([^)\n]{3,60}\)|hsla?\([^)\n]{3,60}\)|oklch\([^)\n]{3,60}\)|#[0-9a-fA-F]{3,8}\b)/gi;

const isValidRgbChannel = (token: string): boolean => {
  if (token.endsWith('%')) {
    const val = parseFloat(token.slice(0, -1));
    return Number.isFinite(val) && val >= 0 && val <= 100;
  }
  const val = parseFloat(token);
  return Number.isFinite(val) && val >= 0 && val <= 255;
};

const isValidPercent = (token: string): boolean => {
  if (!token.endsWith('%')) return false;
  const val = parseFloat(token.slice(0, -1));
  return Number.isFinite(val) && val >= 0 && val <= 100;
};

const isValidAlpha = (token: string | undefined): { valid: boolean; isTranslucent: boolean } => {
  if (token === undefined) {
    return { valid: true, isTranslucent: false };
  }
  if (token === '' || token === '.') {
    return { valid: false, isTranslucent: false };
  }
  if (token.endsWith('%')) {
    const val = parseFloat(token.slice(0, -1));
    if (!Number.isFinite(val) || val < 0 || val > 100) {
      return { valid: false, isTranslucent: false };
    }
    return { valid: true, isTranslucent: val < 100 };
  }
  const val = parseFloat(token);
  if (!Number.isFinite(val) || val < 0 || val > 1) {
    return { valid: false, isTranslucent: false };
  }
  return { valid: true, isTranslucent: val < 1 };
};

/**
 * Determina se um hex de 3 dígitos (#RGB) é seguro como cor (evitando falsos positivos como #123, #276, #404).
 * Aceita se contiver pelo menos uma letra hexadecimal (a-f) ou se os 3 dígitos forem idênticos (#000, #333, #999).
 */
const isSafeThreeDigitHex = (digits: string): boolean => {
  if (/[a-fA-F]/.test(digits)) {
    return true;
  }
  return digits[0] === digits[1] && digits[1] === digits[2];
};

const normalizeFuncKey = (raw: string): string =>
  raw
    .trim()
    .toLowerCase()
    .replace(/\s*,\s*/g, ',')
    .replace(/\s*\/\s*/g, '/')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s+/g, ' ');

/**
 * Faz o parse de uma string que deve representar exatamente uma cor CSS válida.
 * Retorna null se não for uma cor válida ou se for um potencial falso positivo (ex: issue #12619, #2266, #123).
 */
export const parseExactColor = (input: string): ParsedColor | null => {
  const raw = input.trim();
  if (!raw) return null;

  // Hex 8 dígitos: #RRGGBBAA
  const hex8 = HEX_8_RE.exec(raw);
  if (hex8) {
    const digits = hex8[1];
    const alphaByte = digits.slice(6, 8).toLowerCase();
    return {
      raw,
      cssColor: raw,
      normalizedKey: `#${digits.toLowerCase()}`,
      hasAlpha: alphaByte !== 'ff',
    };
  }

  // Hex 6 dígitos: #RRGGBB
  const hex6 = HEX_6_RE.exec(raw);
  if (hex6) {
    const digits = hex6[1];
    return {
      raw,
      cssColor: raw,
      normalizedKey: `#${digits.toLowerCase()}`,
      hasAlpha: false,
    };
  }

  // Hex 3 dígitos: #RGB (com proteção contra números de issue/HTTP)
  const hex3 = HEX_3_RE.exec(raw);
  if (hex3) {
    const digits = hex3[1];
    if (!isSafeThreeDigitHex(digits)) {
      return null;
    }
    const expanded = digits
      .toLowerCase()
      .split('')
      .map((c) => c + c)
      .join('');
    return {
      raw,
      cssColor: raw,
      normalizedKey: `#${expanded}`,
      hasAlpha: false,
    };
  }

  // rgb(...) / rgba(...)
  const rgbMatch = RGB_LEGACY_RE.exec(raw) || RGB_MODERN_RE.exec(raw);
  if (rgbMatch) {
    const [, r, g, b, a] = rgbMatch;
    const alphaInfo = isValidAlpha(a);
    if (isValidRgbChannel(r) && isValidRgbChannel(g) && isValidRgbChannel(b) && alphaInfo.valid) {
      return {
        raw,
        cssColor: raw,
        normalizedKey: normalizeFuncKey(raw),
        hasAlpha: alphaInfo.isTranslucent,
      };
    }
    return null;
  }

  // hsl(...) / hsla(...)
  const hslMatch = HSL_LEGACY_RE.exec(raw) || HSL_MODERN_RE.exec(raw);
  if (hslMatch) {
    const [, , s, l, a] = hslMatch;
    const alphaInfo = isValidAlpha(a);
    if (isValidPercent(s) && isValidPercent(l) && alphaInfo.valid) {
      return {
        raw,
        cssColor: raw,
        normalizedKey: normalizeFuncKey(raw),
        hasAlpha: alphaInfo.isTranslucent,
      };
    }
    return null;
  }

  // oklch(...)
  const oklchMatch = OKLCH_FUNC_RE.exec(raw);
  if (oklchMatch) {
    const [, l, c, , a] = oklchMatch;
    const lVal = l.endsWith('%') ? parseFloat(l.slice(0, -1)) : parseFloat(l);
    const lMax = l.endsWith('%') ? 100 : 1;
    const cVal = c.endsWith('%') ? parseFloat(c.slice(0, -1)) : parseFloat(c);
    const alphaInfo = isValidAlpha(a);
    if (
      Number.isFinite(lVal) &&
      lVal >= 0 &&
      lVal <= lMax &&
      Number.isFinite(cVal) &&
      cVal >= 0 &&
      alphaInfo.valid
    ) {
      return {
        raw,
        cssColor: raw,
        normalizedKey: normalizeFuncKey(raw),
        hasAlpha: alphaInfo.isTranslucent,
      };
    }
    return null;
  }

  return null;
};

/**
 * Verifica se o caractere imediatamente antes de um '#' ou função CSS invalida o match
 * (ex: âncoras de caminho /page#fff, identificadores foo#000, slugs feat/#123abc).
 */
const hasInvalidLeadingChar = (text: string, index: number, isHex: boolean): boolean => {
  if (index <= 0) return false;
  const prev = text[index - 1];
  if (isHex) {
    return /[0-9a-zA-Z_/=&?-]/.test(prev);
  }
  return /[0-9a-zA-Z_-]/.test(prev);
};

/**
 * Verifica se o caractere imediatamente após um hex invalida o match (ex: #abcdefg, #123456-foo).
 */
const hasInvalidTrailingChar = (text: string, endIndex: number, isHex: boolean): boolean => {
  if (endIndex >= text.length) return false;
  const next = text[endIndex];
  if (isHex) {
    if (/[0-9a-zA-Z_]/.test(next)) {
      return true;
    }
    if (next === '-' && /[0-9a-zA-Z]/.test(text[endIndex + 1] ?? '')) {
      return true;
    }
  }
  return false;
};

/**
 * Quebra uma string de texto puro em segmentos de texto e cores detectadas.
 */
export const splitTextWithColors = (text: string): TextColorSegment[] => {
  if (!text) return [];
  if (!text.includes('#') && !/(?:rgb|hsl|oklch)\(/i.test(text)) {
    return [{ type: 'text', value: text }];
  }

  const segments: TextColorSegment[] = [];
  let lastIndex = 0;

  COLOR_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = COLOR_TOKEN_RE.exec(text)) !== null) {
    const [fullMatch, urlMatch, colorCandidate] = match;
    const matchIndex = match.index;

    // Ignora URLs inteiras (ex: https://example.com/#fff000)
    if (urlMatch || !colorCandidate) {
      continue;
    }

    const isHex = colorCandidate.startsWith('#');
    if (
      hasInvalidLeadingChar(text, matchIndex, isHex) ||
      hasInvalidTrailingChar(text, matchIndex + fullMatch.length, isHex)
    ) {
      continue;
    }

    const parsed = parseExactColor(colorCandidate);
    if (!parsed) {
      continue;
    }

    if (matchIndex > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, matchIndex) });
    }
    segments.push({ type: 'color', color: parsed });
    lastIndex = matchIndex + fullMatch.length;
  }

  if (lastIndex === 0) {
    return [{ type: 'text', value: text }];
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return segments;
};

/**
 * Remove blocos fenced mermaid (inclusive abertos durante streaming)
 * e URLs dentro de links markdown [label](url) antes de extrair a paleta única da mensagem.
 */
const stripIgnoredMarkdownForPalette = (markdown: string): string => {
  let cleaned = markdown.replace(/```mermaid[\s\S]*?(?:```|$)/gi, ' ');
  cleaned = cleaned.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  return cleaned;
};

/**
 * Extrai todas as cores únicas mencionadas em uma mensagem Markdown, na ordem de aparição.
 */
export const extractUniqueColors = (markdown: string): ParsedColor[] => {
  if (!markdown) return [];
  if (!markdown.includes('#') && !/(?:rgb|hsl|oklch)\(/i.test(markdown)) {
    return [];
  }

  const cleaned = stripIgnoredMarkdownForPalette(markdown);
  const seen = new Set<string>();
  const unique: ParsedColor[] = [];

  for (const segment of splitTextWithColors(cleaned)) {
    if (segment.type === 'color' && !seen.has(segment.color.normalizedKey)) {
      seen.add(segment.color.normalizedKey);
      unique.push(segment.color);
    }
  }

  return unique;
};
