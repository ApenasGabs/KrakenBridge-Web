import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Check, Palette, ChevronDown, ChevronUp } from 'lucide-react';
import type { ParsedColor } from '../../utils/colorParser';

// Padrão checkerboard baseado em tokens semânticos do tema (funciona em temas claro e escuro)
const CHECKERBOARD_STYLE: React.CSSProperties = {
  backgroundImage:
    'linear-gradient(45deg, color-mix(in oklch, currentColor 20%, transparent) 25%, transparent 25%), linear-gradient(-45deg, color-mix(in oklch, currentColor 20%, transparent) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, color-mix(in oklch, currentColor 20%, transparent) 75%), linear-gradient(-45deg, transparent 75%, color-mix(in oklch, currentColor 20%, transparent) 75%)',
  backgroundSize: '8px 8px',
  backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0',
  backgroundColor: 'var(--color-base-100)',
};

interface ColorSwatchChipProps {
  color: ParsedColor;
  variant?: 'inline-code' | 'inline-text' | 'palette';
  isUserBubble?: boolean;
}

export const ColorSwatchChip: React.FC<ColorSwatchChipProps> = ({
  color,
  variant = 'inline-code',
  isUserBubble = false,
}) => {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const scheduleCopiedReset = useCallback(() => {
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    setCopied(true);
    copyTimerRef.current = setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 1600);
  }, []);

  const handleCopy = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!navigator?.clipboard?.writeText) {
        return;
      }
      navigator.clipboard
        .writeText(color.raw)
        .then(() => {
          scheduleCopiedReset();
        })
        .catch((err) => {
          console.warn('Falha ao copiar cor para a área de transferência:', err);
        });
    },
    [color.raw, scheduleCopiedReset]
  );

  const baseClasses = isUserBubble
    ? 'bg-base-100/20 hover:bg-base-100/30 border-primary-content/30 text-primary-content'
    : variant === 'palette'
      ? 'bg-base-100/80 hover:bg-base-100 border-base-300 text-base-content hover:border-primary/50'
      : variant === 'inline-code'
        ? 'bg-base-300/75 hover:bg-base-300 border-base-content/15 text-base-content hover:border-primary/50'
        : 'bg-base-300/45 hover:bg-base-300/80 border-base-content/15 text-base-content hover:border-primary/50';

  const sizeClasses =
    variant === 'palette'
      ? 'px-2 py-1 text-xs gap-1.5 rounded-lg'
      : 'px-1.5 py-0.5 text-xs gap-1.5 rounded mx-0.5 align-baseline';

  const swatchSize = variant === 'palette' ? 'w-4 h-4 rounded-sm' : 'w-3.5 h-3.5 rounded-xs';

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? `Copiado: ${color.raw}` : `Cor ${color.raw} — clique para copiar`}
      aria-label={copied ? `Cor ${color.raw} copiada` : `Cor ${color.raw}, clique para copiar`}
      data-testid="color-swatch-chip"
      data-color={color.raw}
      className={`inline-flex items-center font-mono font-semibold border transition-colors cursor-pointer leading-tight ${sizeClasses} ${baseClasses}`}
    >
      <span
        className={`relative inline-block shrink-0 overflow-hidden ring-1 ring-inset ring-base-content/30 ${swatchSize}`}
        style={color.hasAlpha ? CHECKERBOARD_STYLE : undefined}
        aria-hidden="true"
        data-testid="color-swatch-preview"
        data-has-alpha={color.hasAlpha ? 'true' : 'false'}
      >
        <span
          className="absolute inset-0 block"
          style={{ backgroundColor: color.cssColor }}
        />
      </span>
      <span className="truncate max-w-48">{color.raw}</span>
      {copied && (
        <Check
          className={`w-3 h-3 shrink-0 ${isUserBubble ? 'text-primary-content' : 'text-success'}`}
          aria-hidden="true"
        />
      )}
    </button>
  );
};

interface MessageColorPaletteProps {
  colors: ParsedColor[];
  isUserBubble?: boolean;
}

const DEFAULT_VISIBLE_LIMIT = 12;

export const MessageColorPalette: React.FC<MessageColorPaletteProps> = ({
  colors,
  isUserBubble = false,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (colors.length < 2) {
    return null;
  }

  const hasOverflow = colors.length > DEFAULT_VISIBLE_LIMIT;
  const visibleColors = expanded ? colors : colors.slice(0, DEFAULT_VISIBLE_LIMIT);

  return (
    <div
      data-testid="message-color-palette"
      className={`mt-3 pt-2.5 border-t ${
        isUserBubble ? 'border-primary-content/20' : 'border-base-300/60'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div
          className={`flex items-center gap-1.5 text-xs font-medium ${
            isUserBubble ? 'text-primary-content/85' : 'text-base-content/65'
          }`}
        >
          <Palette className="w-3.5 h-3.5 shrink-0 opacity-80" />
          <span>Paleta da mensagem ({colors.length} cores)</span>
        </div>

        {hasOverflow && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            data-testid="message-color-palette-toggle"
            className={`inline-flex items-center gap-1 text-xs font-medium hover:underline cursor-pointer ${
              isUserBubble ? 'text-primary-content/90' : 'text-primary'
            }`}
          >
            {expanded ? (
              <>
                <span>Mostrar menos</span>
                <ChevronUp className="w-3 h-3" />
              </>
            ) : (
              <>
                <span>Ver todas (+{colors.length - DEFAULT_VISIBLE_LIMIT})</span>
                <ChevronDown className="w-3 h-3" />
              </>
            )}
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {visibleColors.map((color) => (
          <ColorSwatchChip
            key={color.normalizedKey}
            color={color}
            variant="palette"
            isUserBubble={isUserBubble}
          />
        ))}
      </div>
    </div>
  );
};
