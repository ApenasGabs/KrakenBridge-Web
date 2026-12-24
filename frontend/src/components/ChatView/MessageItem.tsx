import React, { useState, useEffect, useMemo, Suspense, lazy, memo } from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Highlight, themes } from 'prism-react-renderer';
import { getPrismLanguage } from './ArtifactDrawer';
import type { ChatMessage, ToolCall } from '../../types';
import { 
  Terminal, 
  BrainCircuit, 
  Copy, 
  Check, 
  CheckCircle, 
  AlertTriangle, 
  Loader2,
  ChevronRight,
  ChevronDown,
  FileCode,
  FileSpreadsheet,
  FileText,
  Download,
  ExternalLink,
  Volume2,
  Square,
  ListOrdered,
  Gauge,
  Sparkles,
  ImageOff,
  ZoomIn
} from 'lucide-react';
import { parseFileOperation } from '../../utils/diffParser';
import { FileOperationCard } from './FileOperationCard';
import { SpinnerVerbs } from './SpinnerVerbs';
import { ImageLightboxModal } from './ImageLightboxModal';
import {
  isSafeDataImageUrl,
  resolveImageUrl,
  resolveAttachmentUrl,
  isImageAttachment,
  isSpreadsheetAttachment,
  formatImageBytes,
  getAttachmentExtension
} from '../../utils/mediaUtils';
import { 
  playSpeech, 
  subscribeSpeechState, 
  extractSectionsFromMarkdown, 
  getSpeechRate, 
  setSpeechRate,
  type SpeechState
} from '../../utils/speechUtils';
import { formatWaterLiters, useWaterMetrics } from '../../utils/waterConsumption';
import { extractUniqueColors, parseExactColor, splitTextWithColors } from '../../utils/colorParser';
import { ColorSwatchChip, MessageColorPalette } from './ColorSwatchChip';

// Carregamento dinâmico do MermaidBlock para não onerar o bundle inicial do chat
const MermaidBlock = lazy(() => 
  import('./MermaidBlock').then((mod) => ({ default: mod.MermaidBlock }))
);

interface MessageItemProps {
  message: ChatMessage;
  codeServerPort?: number;
  subproject?: string;
  onOpenFilePreview?: (filePath: string) => void;
}

const ChatMarkdownImage: React.FC<{
  src?: string;
  alt?: string;
  subproject?: string;
  onOpenLightbox: (src: string, alt?: string) => void;
}> = ({ src, alt, subproject, onOpenLightbox }) => {
  const [hasError, setHasError] = useState(false);
  const resolvedSrc = useMemo(
    () => (src ? resolveImageUrl(src, { subproject }) : ''),
    [src, subproject]
  );

  if (!resolvedSrc || hasError) {
    return (
      <span
        data-testid="message-image-fallback"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 my-1 rounded-lg bg-base-300/60 border border-base-300 text-xs text-base-content/70"
      >
        <ImageOff className="w-3.5 h-3.5 shrink-0 opacity-70" />
        <span className="truncate max-w-xs">{alt || src || 'Imagem indisponível'}</span>
      </span>
    );
  }

  return (
    <span className="block my-2 group relative w-fit max-w-full">
      <button
        type="button"
        onClick={() => onOpenLightbox(resolvedSrc, alt)}
        className="block relative rounded-xl overflow-hidden border border-base-300/80 bg-base-300/30 shadow-sm hover:border-primary/60 transition-all cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-primary/50"
        title="Clique para ampliar imagem"
        data-testid="message-image-trigger"
      >
        <img
          src={resolvedSrc}
          alt={alt || 'Imagem'}
          loading="lazy"
          onError={() => setHasError(true)}
          className="max-h-96 max-w-full w-auto h-auto object-contain block"
        />
        <span className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
          <ZoomIn className="w-3.5 h-3.5" />
        </span>
      </button>
      {alt && (
        <span className="block text-[11px] text-base-content/60 mt-1 truncate max-w-md">
          {alt}
        </span>
      )}
    </span>
  );
};

const CodeBlock: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => {
  const [copied, setCopied] = useState(false);
  const codeContent = String(children).replace(/\n$/, '');

  const copyCode = () => {
    navigator.clipboard.writeText(codeContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const match = /language-(\w+)/.exec(className || '');
  const language = match ? match[1] : '';

  if (language.toLowerCase() === 'mermaid') {
    return (
      <Suspense
        fallback={
          <div className="my-3 p-4 rounded-xl border border-base-300 bg-base-200/40 flex items-center justify-center gap-2 text-xs text-base-content/60 font-mono">
            <span className="loading loading-spinner loading-xs text-secondary"></span>
            <span>Carregando diagrama Mermaid...</span>
          </div>
        }
      >
        <MermaidBlock code={codeContent} />
      </Suspense>
    );
  }

  return (
    <div className="relative group my-3 rounded-lg overflow-hidden border border-base-300 bg-base-300/50">
      <div className="flex items-center justify-between px-3 py-1.5 bg-base-300/80 text-xs font-mono text-base-content/70">
        <span>{language || 'texto'}</span>
        <button
          onClick={copyCode}
          className="btn btn-ghost btn-xs flex items-center gap-1 hover:bg-base-200"
          title="Copiar código"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-success" />
              <span className="text-success">Copiado!</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copiar</span>
            </>
          )}
        </button>
      </div>
      <Highlight theme={themes.vsDark} code={codeContent} language={getPrismLanguage(language)}>
        {({ style, tokens, getLineProps, getTokenProps }) => (
          <pre style={style} className="p-3 m-0 overflow-x-auto text-xs font-mono leading-relaxed" data-testid="chat-code-block">
            {tokens.map((line, i) => (
              <div key={i} {...getLineProps({ line })}>
                {line.map((token, key) => (
                  <span key={key} {...getTokenProps({ token })} />
                ))}
              </div>
            ))}
          </pre>
        )}
      </Highlight>
    </div>
  );
};

const ToolItem: React.FC<{ tool: ToolCall; codeServerPort?: number; onOpenFilePreview?: (filePath: string) => void }> = ({ tool, codeServerPort, onOpenFilePreview }) => {
  const [showOutput, setShowOutput] = useState(false);
  const [copied, setCopied] = useState(false);

  const fileOp = parseFileOperation(tool);
  if (fileOp) {
    return <FileOperationCard data={fileOp} codeServerPort={codeServerPort} toolState={tool.state} onOpenFilePreview={onOpenFilePreview} />;
  }

  const isRunning = tool.state === 'ACTIVE' || tool.state === 'RUNNING';
  const isDone = tool.state === 'DONE';
  const isError = tool.state === 'ERROR';

  const copyOutput = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (tool.output) {
      navigator.clipboard.writeText(tool.output);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const commandOrDetail = tool.command 
    || (tool.args?.CommandLine as string) 
    || (tool.args?.AbsolutePath as string) 
    || (tool.args?.TargetFile as string);

  return (
    <div className="rounded-lg bg-base-300/30 border border-base-300/60 overflow-hidden font-mono text-[11px] transition-all">
      <div 
        onClick={() => tool.output && setShowOutput(!showOutput)}
        className={`flex items-center justify-between p-2 select-none ${tool.output ? 'cursor-pointer hover:bg-base-300/50' : ''}`}
      >
        <div className="flex items-center gap-2 min-w-0 pr-2">
          {tool.output ? (
            <span className="text-base-content/40">
              {showOutput ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </span>
          ) : (
            <Terminal className="w-3.5 h-3.5 text-primary/70 shrink-0" />
          )}
          <span className="font-semibold text-primary shrink-0">{tool.name}</span>
          {(tool.summary || tool.action) && (
            <span className="text-base-content/70 truncate text-[10px]">
              • {tool.summary || tool.action}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 text-base-content/60">
          {isRunning && (
            <span className="flex items-center gap-1 text-warning text-[10px]">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>executando</span>
            </span>
          )}
          {isDone && <CheckCircle className="w-3.5 h-3.5 text-success" />}
          {isError && <AlertTriangle className="w-3.5 h-3.5 text-error" />}
          {tool.duration !== undefined && (
            <span className="text-[10px] text-base-content/50">
              {tool.duration.toFixed(1)}s
            </span>
          )}
        </div>
      </div>

      {/* Linha do comando executado */}
      {commandOrDetail && (
        <div className="bg-base-100/80 px-2.5 py-1.5 border-t border-base-300/40 text-[11px] text-base-content/90 overflow-x-auto flex items-center justify-between gap-2">
          <div className="truncate font-mono">
            <span className="text-primary font-bold mr-1">$</span>
            <span>{commandOrDetail}</span>
          </div>
          {tool.output && (
            <button 
              onClick={(e) => { e.stopPropagation(); setShowOutput(!showOutput); }}
              className="text-[10px] text-primary hover:underline shrink-0 font-sans"
            >
              {showOutput ? 'Ocultar saída' : 'Ver saída'}
            </button>
          )}
        </div>
      )}

      {/* Saída / Output expandida */}
      {showOutput && tool.output && (
        <div className="relative bg-[#0d1117] text-neutral-200 p-2.5 border-t border-base-300/50 text-[10px] max-h-56 overflow-y-auto whitespace-pre-wrap font-mono leading-relaxed">
          <div className="sticky top-0 right-0 flex justify-end pb-1">
            <button
              onClick={copyOutput}
              className="px-1.5 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-[9px] flex items-center gap-1 transition-colors"
            >
              {copied ? <Check className="w-2.5 h-2.5 text-success" /> : <Copy className="w-2.5 h-2.5" />}
              {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>
          <code>{tool.output}</code>
        </div>
      )}
    </div>
  );
};

// Converte strings filhas em fragmentos contendo chips visuais para cores detectadas
function renderChildrenWithColorSwatches(
  children: React.ReactNode,
  isUserBubble: boolean
): React.ReactNode {
  return React.Children.map(children, (child, childIdx) => {
    if (typeof child !== 'string') {
      return child;
    }
    const segments = splitTextWithColors(child);
    if (segments.length === 1 && segments[0].type === 'text') {
      return child;
    }
    return (
      <React.Fragment key={childIdx}>
        {segments.map((segment, segIdx) =>
          segment.type === 'color' ? (
            <ColorSwatchChip
              key={`${segment.color.normalizedKey}-${segIdx}`}
              color={segment.color}
              variant="inline-text"
              isUserBubble={isUserBubble}
            />
          ) : (
            <React.Fragment key={segIdx}>{segment.value}</React.Fragment>
          )
        )}
      </React.Fragment>
    );
  });
}

// Componente estável para blocos de código markdown, prevenindo unmount acidental de nós filhos (ex: MermaidBlock)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const createMarkdownCode = (isUserBubble: boolean): React.FC<any> => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const MarkdownCodeRenderer: React.FC<any> = ({ className, children, ...props }) => {
    const childString = String(children);
    const hasLanguage = /language-(\w+)/.test(className || '');
    const isMultiline = childString.includes('\n');
    const isInline = !hasLanguage && !isMultiline;

    if (isInline) {
      const parsedColor = parseExactColor(childString);
      if (parsedColor) {
        return (
          <ColorSwatchChip
            color={parsedColor}
            variant="inline-code"
            isUserBubble={isUserBubble}
          />
        );
      }
      return (
        <code className="bg-base-300/70 text-primary px-1.5 py-0.5 rounded text-[12px] font-mono mx-0.5 align-baseline inline-block font-semibold" {...props}>
          {children}
        </code>
      );
    }
    return <CodeBlock className={className}>{children}</CodeBlock>;
  };
  return MarkdownCodeRenderer;
};

const MarkdownCodeAssistant = createMarkdownCode(false);
const MarkdownCodeUser = createMarkdownCode(true);

const MessageItemComponent: React.FC<MessageItemProps> = ({ message, codeServerPort, subproject, onOpenFilePreview }) => {
  const isUser = message.role === 'user';
  const [showWaterMetrics] = useWaterMetrics();
  const [speechState, setSpeechState] = useState<SpeechState>({
    activeMessageId: null,
    activeSectionId: null,
    rate: getSpeechRate(),
  });
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; alt?: string } | null>(null);

  useEffect(() => {
    return subscribeSpeechState((_activeId, state) => {
      setSpeechState(state);
    });
  }, []);

  const sections = useMemo(() => {
    return extractSectionsFromMarkdown(message.text || '');
  }, [message.text]);

  const hasMultipleSections = sections.length > 1;
  const finalSection = useMemo(() => {
    return sections.find((s) => s.isFinal) || (sections.length > 0 ? sections[sections.length - 1] : null);
  }, [sections]);

  const isPlayingThisMessage = speechState.activeMessageId === message.id;

  const handleToggleSpeech = (targetSectionId = 'all', targetText?: string) => {
    const textToSpeak = targetText || message.text;
    if (!textToSpeak) return;
    playSpeech(message.id, textToSpeak, targetSectionId, { rate: speechState.rate });
  };

  const handleRateChange = (newRate: number) => {
    setSpeechRate(newRate);
    if (isPlayingThisMessage) {
      const activeSec = sections.find((s) => s.id === speechState.activeSectionId);
      const textToResume = activeSec ? activeSec.text : message.text;
      playSpeech(message.id, textToResume, speechState.activeSectionId || 'all', { rate: newRate });
    }
  };

  const handleCopyMessage = () => {
    if (!message.text) return;
    navigator.clipboard.writeText(message.text);
    setCopiedMessage(true);
    setTimeout(() => setCopiedMessage(false), 2000);
  };

  const uniqueColors = useMemo(() => {
    return extractUniqueColors(message.text || '');
  }, [message.text]);

  const markdownComponents = useMemo(() => ({
    code: isUser ? MarkdownCodeUser : MarkdownCodeAssistant,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    p({ children, ...props }: any) {
      return <p {...props}>{renderChildrenWithColorSwatches(children, isUser)}</p>;
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    li({ children, ...props }: any) {
      return <li {...props}>{renderChildrenWithColorSwatches(children, isUser)}</li>;
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    td({ children, ...props }: any) {
      return <td {...props}>{renderChildrenWithColorSwatches(children, isUser)}</td>;
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    th({ children, ...props }: any) {
      return <th {...props}>{renderChildrenWithColorSwatches(children, isUser)}</th>;
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    strong({ children, ...props }: any) {
      return <strong {...props}>{renderChildrenWithColorSwatches(children, isUser)}</strong>;
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    em({ children, ...props }: any) {
      return <em {...props}>{renderChildrenWithColorSwatches(children, isUser)}</em>;
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    blockquote({ children, ...props }: any) {
      return <blockquote {...props}>{renderChildrenWithColorSwatches(children, isUser)}</blockquote>;
    },
    img({ src, alt }: { src?: string; alt?: string }) {
      return (
        <ChatMarkdownImage
          src={src}
          alt={alt}
          subproject={subproject}
          onOpenLightbox={(resolvedSrc, caption) => setLightboxImage({ src: resolvedSrc, alt: caption })}
        />
      );
    },
    // Intercepta links markdown para permitir abrir no visualizador in-app (ArtifactDrawer) ou na IDE
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    a({ href, children, ...props }: any) {
      if (!href) {
        return <span {...props}>{children}</span>;
      }

      const isFileLink = (
        href.startsWith('file:') ||
        href.startsWith('/workspace/') ||
        href.startsWith('/app/') ||
        href.startsWith('./') ||
        href.startsWith('../') ||
        /\.(tsx?|jsx?|json|ya?ml|css|scss|html?|md|py|sh|sql|go|rs|env|toml|dockerfile)(#.*)?$/i.test(href)
      );

      if (isFileLink) {
        let cleanPath = href.trim();
        if (cleanPath.startsWith('file://')) {
          cleanPath = cleanPath.slice(7);
        } else if (cleanPath.startsWith('file:')) {
          cleanPath = cleanPath.slice(5);
        }
        if (cleanPath.startsWith('./')) {
          cleanPath = cleanPath.slice(2);
        }
        return (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (onOpenFilePreview) {
                onOpenFilePreview(cleanPath);
              } else {
                const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
                const [targetPath, anchor] = cleanPath.split('#');
                const lineMatch = anchor?.match(/L?(\d+)/i);
                const lineSuffix = lineMatch ? `:${lineMatch[1]}` : '';
                const ideUrl = `http://${hostname}:${codeServerPort || 8089}/?file=${encodeURIComponent(targetPath)}${lineSuffix}`;
                window.open(ideUrl, '_blank', 'noopener,noreferrer');
              }
            }}
            className="inline-flex items-center gap-1 text-primary font-mono text-[11px] hover:underline bg-primary/10 px-1.5 py-0.5 rounded border border-primary/20 align-baseline mx-0.5 cursor-pointer text-left"
            title={`Visualizar arquivo in-app: ${cleanPath}`}
            data-testid="message-file-link"
            {...props}
          >
            <FileCode className="w-3 h-3 shrink-0" />
            <span>{children}</span>
            <ExternalLink className="w-2.5 h-2.5 opacity-60 shrink-0" />
          </button>
        );
      }

      return (
        <a 
          href={href} 
          target="_blank" 
          rel="noopener noreferrer" 
          className="text-primary hover:underline inline-flex items-center gap-0.5" 
          onClick={(e) => {
            // Previne navegação da aba atual caso seja rota relativa genérica
            if (!href.startsWith('http://') && !href.startsWith('https://') && !href.startsWith('mailto:')) {
              e.preventDefault();
            }
          }}
          {...props}
        >
          {children}
        </a>
      );
    }
  }), [codeServerPort, subproject, onOpenFilePreview, isUser]);

  return (
    <div className={`chat ${isUser ? 'chat-end' : 'chat-start'} mb-4 animate-in fade-in duration-150`}>
      {/* Header do balão */}
      <div className="chat-header text-xs text-base-content/60 mb-1 flex items-center gap-2">
        <span className="font-semibold text-base-content/90">
          {isUser ? 'Você' : (message.agent ? `${message.agent.toUpperCase()} Agent` : 'Antigravity Agent')}
        </span>
        {message.model && (
          <span className="badge badge-ghost badge-xs font-mono">{message.model}</span>
        )}
        <time className="text-[10px]">
          {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </time>
      </div>

      {/* Conteúdo da mensagem */}
      <div className={`chat-bubble max-w-[calc(100%-0.5rem)] sm:max-w-2xl min-w-0 text-left ${isUser ? 'chat-bubble-primary' : 'bg-base-200 text-base-content border border-base-300/80 shadow-sm'}`}>
        
        {/* Acordeão de Raciocínio (Thinking) */}
        {message.thinking && (
          <div className="collapse collapse-arrow bg-base-200/50 border border-base-300 rounded-lg mb-3">
            <input type="checkbox" />
            <div className="collapse-title text-xs font-medium flex items-center gap-2 py-2 min-h-0 text-base-content/70">
              <BrainCircuit className="w-3.5 h-3.5 text-accent" />
              <span>Raciocínio Interno (Thinking)</span>
            </div>
            <div className="collapse-content text-xs font-mono text-base-content/80 whitespace-pre-wrap pt-0 pb-2">
              {message.thinking}
            </div>
          </div>
        )}

        {/* Acordeão de Chamada de Ferramentas (Tools) */}
        {message.toolCalls && message.toolCalls.length > 0 && (
          <div className="collapse collapse-arrow bg-base-200/50 border border-base-300 rounded-lg mb-3">
            <input type="checkbox" defaultChecked={message.isStreaming} />
            <div className="collapse-title text-xs font-medium flex items-center gap-2 py-2 min-h-0 text-base-content/70">
              <Terminal className="w-3.5 h-3.5 text-info" />
              <span>Execuções de Ferramentas ({message.toolCalls.length})</span>
            </div>
            <div className="collapse-content text-xs space-y-2 pt-0 pb-3">
              {message.toolCalls.map((tool: ToolCall, idx: number) => (
                <ToolItem key={tool.step_index ?? idx} tool={tool} codeServerPort={codeServerPort} onOpenFilePreview={onOpenFilePreview} />
              ))}
            </div>
          </div>
        )}

        {/* Anexos na mensagem (imagens, planilhas e documentos enviados pelo usuário) */}
        {message.attachments && message.attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2.5" data-testid="message-attachments-grid">
            {message.attachments.map((att) => {
              if (isImageAttachment(att)) {
                const resolvedUrl = resolveImageUrl(att.url || att.path, { subproject });
                return (
                  <button
                    key={att.id || att.path}
                    type="button"
                    onClick={() => setLightboxImage({ src: resolvedUrl, alt: att.name })}
                    className="group relative min-w-[80px] min-h-[56px] flex items-center justify-center rounded-xl overflow-hidden border border-base-300/70 bg-base-100/20 shadow-sm hover:ring-2 hover:ring-primary/50 transition-all cursor-zoom-in"
                    title={`Ampliar ${att.name}`}
                    data-testid="message-attachment-thumb"
                  >
                    <img
                      src={resolvedUrl}
                      alt={att.name}
                      loading="lazy"
                      className="max-h-44 max-w-[220px] object-cover block"
                    />
                    <span className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 text-[10px] bg-black/60 text-white truncate text-left">
                      {att.name}
                    </span>
                  </button>
                );
              }

              const downloadUrl = resolveAttachmentUrl(att.url || att.path);
              const isSheet = isSpreadsheetAttachment(att);
              const extLabel = (getAttachmentExtension(att.name) || 'ARQ').toUpperCase();
              return (
                <a
                  key={att.id || att.path}
                  href={downloadUrl}
                  download={att.name}
                  className={`group flex items-center gap-2.5 px-3 py-2 rounded-xl border max-w-full min-w-0 transition-colors ${
                    isUser
                      ? 'bg-base-100/15 hover:bg-base-100/25 border-primary-content/25 text-primary-content'
                      : 'bg-base-200/80 hover:bg-base-300/70 border-base-300 text-base-content'
                  }`}
                  title={`Baixar ${att.name} (${formatImageBytes(att.size)})`}
                  data-testid="message-attachment-file"
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isUser
                        ? 'bg-base-100/20 text-primary-content'
                        : isSheet
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-primary/15 text-primary'
                    }`}
                  >
                    {isSheet ? (
                      <FileSpreadsheet className="w-4 h-4" />
                    ) : (
                      <FileText className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium truncate max-w-[180px] sm:max-w-[240px]">
                      {att.name}
                    </div>
                    <div className="text-[10px] opacity-75 truncate">
                      {extLabel} · {formatImageBytes(att.size)}
                    </div>
                  </div>
                  <Download className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover:opacity-100" />
                </a>
              );
            })}
          </div>
        )}

        {/* Conteúdo Principal em Markdown */}
        <div className={`text-sm prose prose-sm max-w-none min-w-0 break-words [overflow-wrap:anywhere] leading-relaxed ${isUser ? 'prose-user text-primary-content' : 'text-base-content'}`}>
          {message.isStreaming && !isUser && !message.text ? (
            <SpinnerVerbs
              startTime={message.timestamp}
              toolCalls={message.toolCalls}
              thinking={message.thinking}
            />
          ) : (message.text || !isUser) ? (
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              urlTransform={(url) =>
                url.startsWith('file:') || isSafeDataImageUrl(url) ? url : defaultUrlTransform(url)
              }
              components={markdownComponents}
            >
              {message.text || (!message.isStreaming && !isUser ? (message.thinking ? '*(Resposta concluída no acordeão de raciocínio acima)*' : '*(Sem resposta de texto emitida)*') : '')}
            </ReactMarkdown>
          ) : null}

          {message.isStreaming && message.text && (
            <span className="inline-block w-2 h-4 ml-1 bg-primary animate-pulse align-middle" />
          )}

          {uniqueColors.length >= 2 && (
            <MessageColorPalette colors={uniqueColors} isUserBubble={isUser} />
          )}
        </div>

        {/* Barra de Ações da Mensagem do Assistente (Ouvir resposta / TTS, Seções, Velocidade e Copiar) */}
        {!isUser && !message.isStreaming && message.text && (
          <div className="mt-2.5 pt-2 border-t border-base-300/40 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Botão de Resposta Final / Conclusão (quando a mensagem possui múltiplas seções) */}
              {hasMultipleSections && finalSection && (
                <button
                  type="button"
                  onClick={() => handleToggleSpeech(finalSection.id, finalSection.text)}
                  className={`btn btn-xs rounded-md transition-all flex items-center gap-1.5 ${
                    isPlayingThisMessage && speechState.activeSectionId === finalSection.id
                      ? 'btn-secondary text-secondary-content shadow-sm'
                      : 'btn-ghost text-secondary hover:bg-secondary/15 font-medium'
                  }`}
                  title={
                    isPlayingThisMessage && speechState.activeSectionId === finalSection.id
                      ? 'Parar leitura da resposta final'
                      : `Ouvir apenas a resposta final (${finalSection.title})`
                  }
                  aria-label="Ouvir resposta final"
                  data-testid={`tts-final-btn-${message.id}`}
                >
                  {isPlayingThisMessage && speechState.activeSectionId === finalSection.id ? (
                    <>
                      <Square className="w-3 h-3 fill-current" />
                      <span className="text-[11px] font-medium">Parar final</span>
                      <span className="flex items-end gap-0.5 h-3 ml-0.5" aria-hidden="true">
                        <span className="w-0.5 h-1.5 bg-current animate-pulse rounded-full" />
                        <span className="w-0.5 h-3 bg-current animate-pulse rounded-full" style={{ animationDelay: '150ms' }} />
                        <span className="w-0.5 h-2 bg-current animate-pulse rounded-full" style={{ animationDelay: '300ms' }} />
                      </span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3 h-3 text-secondary" />
                      <span className="text-[11px]">Resposta Final</span>
                    </>
                  )}
                </button>
              )}

              {/* Botão Principal: Ler Tudo / Ouvir resposta */}
              <button
                type="button"
                onClick={() => handleToggleSpeech('all', message.text)}
                className={`btn btn-xs rounded-md transition-all flex items-center gap-1.5 ${
                  isPlayingThisMessage && speechState.activeSectionId === 'all'
                    ? 'btn-secondary text-secondary-content shadow-sm'
                    : 'btn-ghost text-base-content/70 hover:text-base-content hover:bg-base-300/60'
                }`}
                title={
                  isPlayingThisMessage && speechState.activeSectionId === 'all'
                    ? 'Parar leitura completa'
                    : hasMultipleSections
                    ? 'Ouvir mensagem completa'
                    : 'Ouvir resposta (Modo Leitura por Voz)'
                }
                aria-label={
                  isPlayingThisMessage && speechState.activeSectionId === 'all'
                    ? 'Parar leitura'
                    : 'Ouvir resposta'
                }
                data-testid={`tts-btn-${message.id}`}
              >
                {isPlayingThisMessage && speechState.activeSectionId === 'all' ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    <span className="text-[11px] font-medium">Parar tudo</span>
                    <span className="flex items-end gap-0.5 h-3 ml-0.5" aria-hidden="true">
                      <span className="w-0.5 h-1.5 bg-current animate-pulse rounded-full" />
                      <span className="w-0.5 h-3 bg-current animate-pulse rounded-full" style={{ animationDelay: '150ms' }} />
                      <span className="w-0.5 h-2 bg-current animate-pulse rounded-full" style={{ animationDelay: '300ms' }} />
                    </span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-secondary" />
                    <span className="text-[11px]">{hasMultipleSections ? 'Ler Tudo' : 'Ouvir resposta'}</span>
                  </>
                )}
              </button>

              {/* Menu de Escolha de Seções */}
              {hasMultipleSections && (
                <div className="dropdown dropdown-top">
                  <button
                    tabIndex={0}
                    role="button"
                    className="btn btn-ghost btn-xs text-base-content/60 hover:text-base-content hover:bg-base-300/60 flex items-center gap-1 rounded-md"
                    title="Escolher seção específica para ouvir"
                    aria-label="Menu de seções"
                    data-testid={`tts-sections-dropdown-${message.id}`}
                  >
                    <ListOrdered className="w-3 h-3" />
                    <span className="text-[11px]">Seções ({sections.length})</span>
                    <ChevronDown className="w-2.5 h-2.5 opacity-60" />
                  </button>
                  <ul
                    tabIndex={0}
                    className="dropdown-content menu menu-xs z-30 p-1.5 shadow-lg bg-base-200 border border-base-300 rounded-box w-64 max-h-60 overflow-y-auto mb-1"
                  >
                    <li className="menu-title px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-base-content/50">
                      Escolha uma seção para ouvir:
                    </li>
                    {sections.map((sec, idx) => {
                      const isSecPlaying = isPlayingThisMessage && speechState.activeSectionId === sec.id;
                      return (
                        <li key={sec.id}>
                          <button
                            type="button"
                            onClick={() => handleToggleSpeech(sec.id, sec.text)}
                            className={`flex items-center justify-between text-[11px] py-1.5 px-2 rounded-md ${
                              isSecPlaying ? 'active font-semibold' : ''
                            }`}
                            data-testid={`tts-sec-btn-${sec.id}`}
                          >
                            <div className="flex items-center gap-1.5 truncate">
                              {isSecPlaying ? (
                                <Square className="w-3 h-3 text-secondary fill-current shrink-0" />
                              ) : (
                                <Volume2 className="w-3 h-3 text-secondary shrink-0" />
                              )}
                              <span className="truncate">
                                {idx + 1}. {sec.title}
                              </span>
                            </div>
                            {sec.isFinal && (
                              <span className="badge badge-secondary badge-xs shrink-0 text-[9px]">Final</span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* Seletor de Velocidade da Fala */}
              <div className="dropdown dropdown-top">
                <button
                  tabIndex={0}
                  role="button"
                  className="btn btn-ghost btn-xs text-base-content/60 hover:text-base-content hover:bg-base-300/60 font-mono text-[11px] px-1.5 rounded-md flex items-center gap-0.5"
                  title="Alterar velocidade da fala"
                  aria-label="Velocidade da fala"
                  data-testid={`tts-speed-btn-${message.id}`}
                >
                  <Gauge className="w-3 h-3 opacity-70" />
                  <span>{speechState.rate}x</span>
                </button>
                <ul
                  tabIndex={0}
                  className="dropdown-content menu menu-xs z-30 p-1 shadow-lg bg-base-200 border border-base-300 rounded-box w-28 mb-1"
                >
                  <li className="menu-title px-2 py-0.5 text-[9px] uppercase font-bold text-base-content/50">
                    Velocidade
                  </li>
                  {[0.75, 1.0, 1.25, 1.5, 1.75, 2.0].map((r) => (
                    <li key={r}>
                      <button
                        type="button"
                        onClick={() => handleRateChange(r)}
                        className={`text-[11px] py-1 px-2 font-mono flex items-center justify-between ${
                          speechState.rate === r ? 'active font-bold text-primary' : ''
                        }`}
                        data-testid={`tts-speed-option-${r}`}
                      >
                        <span>{r}x</span>
                        {r === 1.0 && <span className="text-[9px] opacity-60">Padrão</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Botão Copiar */}
              <button
                type="button"
                onClick={handleCopyMessage}
                className="btn btn-ghost btn-xs text-base-content/60 hover:text-base-content hover:bg-base-300/60 flex items-center gap-1 rounded-md"
                title="Copiar texto da resposta"
                aria-label="Copiar texto da resposta"
                data-testid={`copy-msg-btn-${message.id}`}
              >
                {copiedMessage ? (
                  <>
                    <Check className="w-3 h-3 text-success" />
                    <span className="text-[11px] text-success">Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span className="text-[11px]">Copiar</span>
                  </>
                )}
              </button>
            </div>

            {/* Contagem total resumida de tokens no canto direito da barra de ações */}
            {message.tokens && (
              <div className="text-[10px] text-base-content/50 flex items-center gap-2 font-mono ml-auto">
                {message.tokens.total_tokens !== undefined && (
                  <span className={`font-semibold ${showWaterMetrics ? 'text-info font-bold' : 'text-primary'}`}>
                    {showWaterMetrics
                      ? formatWaterLiters(message.tokens.total_tokens, true)
                      : `${message.tokens.total_tokens.toLocaleString()} tok`}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Rodapé detalhado de tokens quando a barra de ações não é exibida (ex: mensagens do usuário ou em streaming) */}
        {message.tokens && (!message.text || message.isStreaming || isUser) && (
          <div className="mt-2 pt-1 border-t border-base-300/40 text-[10px] text-base-content/50 flex items-center gap-3 font-mono">
            {message.tokens.input_tokens !== undefined && (
              <span>In: {showWaterMetrics ? formatWaterLiters(message.tokens.input_tokens, true) : message.tokens.input_tokens.toLocaleString()}</span>
            )}
            {message.tokens.output_tokens !== undefined && (
              <span>Out: {showWaterMetrics ? formatWaterLiters(message.tokens.output_tokens, true) : message.tokens.output_tokens.toLocaleString()}</span>
            )}
            {message.tokens.thinking_tokens !== undefined && (
              <span>Thinking: {showWaterMetrics ? formatWaterLiters(message.tokens.thinking_tokens, true) : message.tokens.thinking_tokens.toLocaleString()}</span>
            )}
            {message.tokens.total_tokens !== undefined && (
              <span className={`font-semibold ${showWaterMetrics ? 'text-info font-bold' : 'text-primary'}`}>
                Total: {showWaterMetrics ? formatWaterLiters(message.tokens.total_tokens, true) : `${message.tokens.total_tokens.toLocaleString()} tok`}
              </span>
            )}
          </div>
        )}

      </div>
      {lightboxImage && (
        <ImageLightboxModal
          src={lightboxImage.src}
          alt={lightboxImage.alt}
          onClose={() => setLightboxImage(null)}
        />
      )}
    </div>
  );
};

export const MessageItem = memo(MessageItemComponent);
