const SAFE_DATA_IMAGE_REGEX = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i;
const IMAGE_EXTENSION_REGEX = /\.(?:png|jpe?g|webp|gif|svg|avif|bmp|ico)(?:[?#].*)?$/i;

export const isSafeDataImageUrl = (url: string): boolean => {
  if (!url || typeof url !== 'string') return false;
  return SAFE_DATA_IMAGE_REGEX.test(url.trim());
};

export const isLocalImageSource = (src: string): boolean => {
  if (!src || typeof src !== 'string') return false;
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (/^https?:\/\//i.test(trimmed) || /^data:/i.test(trimmed) || /^blob:/i.test(trimmed)) {
    return false;
  }
  if (trimmed.startsWith('/api/files/media') || trimmed.startsWith('/chat/api/files/media')) {
    return false;
  }
  return (
    trimmed.startsWith('file:') ||
    trimmed.startsWith('/workspace/') ||
    trimmed.startsWith('/app/') ||
    trimmed.startsWith('/DATA/') ||
    trimmed.startsWith('/root/.gemini/') ||
    trimmed.startsWith('/tmp/') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../') ||
    IMAGE_EXTENSION_REGEX.test(trimmed)
  );
};

export interface ResolveImageUrlOptions {
  subproject?: string;
  apiBase?: string;
  token?: string | null;
  documentPath?: string | null;
  baseDir?: string | null;
}

const stripUrlHashAndQuery = (value: string): string => {
  const hashIdx = value.indexOf('#');
  const withoutHash = hashIdx >= 0 ? value.slice(0, hashIdx) : value;
  const queryIdx = withoutHash.indexOf('?');
  return queryIdx >= 0 ? withoutHash.slice(0, queryIdx) : withoutHash;
};

const getDocumentDirname = (filePath: string): string => {
  let clean = stripUrlHashAndQuery(filePath.trim()).replace(/\\/g, '/');
  if (clean.startsWith('file://')) {
    clean = clean.slice(7);
  } else if (clean.startsWith('file:')) {
    clean = clean.slice(5);
  }
  const lastSlash = clean.lastIndexOf('/');
  if (lastSlash < 0) return '';
  if (lastSlash === 0) return '/';
  return clean.slice(0, lastSlash);
};

const resolveRelativeImagePath = (baseDir: string, relativePath: string): string | null => {
  const trimmedBase = baseDir.trim().replace(/\\/g, '/');
  const isAbsoluteBase = trimmedBase.startsWith('/');
  const normalizedBase = trimmedBase.replace(/\/+$/, '');

  const stack: string[] = [];
  if (normalizedBase && normalizedBase !== '/') {
    for (const seg of normalizedBase.split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') {
        if (stack.length > 0) {
          stack.pop();
        } else if (!isAbsoluteBase) {
          return null;
        }
      } else {
        stack.push(seg);
      }
    }
  }

  const cleanRel = stripUrlHashAndQuery(relativePath.trim()).replace(/\\/g, '/');
  for (const seg of cleanRel.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (stack.length === 0) {
        return null;
      }
      stack.pop();
    } else {
      stack.push(seg);
    }
  }

  if (stack.length === 0) return null;
  return isAbsoluteBase ? `/${stack.join('/')}` : stack.join('/');
};

export const resolveImageUrl = (src: string, options: ResolveImageUrlOptions = {}): string => {
  const trimmed = (src || '').trim();
  if (!trimmed) return '';

  const apiBase = options.apiBase || (
    typeof window !== 'undefined' && window.location.pathname.startsWith('/chat')
      ? '/chat/api'
      : '/api'
  );
  const token = options.token !== undefined
    ? options.token
    : (typeof window !== 'undefined' ? localStorage.getItem('kraken_pin_token') : null);
  const effectiveBaseDir =
    options.baseDir !== undefined && options.baseDir !== null
      ? options.baseDir
      : (options.documentPath ? getDocumentDirname(options.documentPath) : undefined);

  if (/^https?:\/\//i.test(trimmed) || /^blob:/i.test(trimmed)) {
    return trimmed;
  }

  if (isSafeDataImageUrl(trimmed)) {
    return trimmed;
  }

  if (/^data:/i.test(trimmed)) {
    // Bloqueia data URLs potencialmente perigosas (ex: data:image/svg+xml, data:text/html)
    return '';
  }

  // Já é uma URL da nossa própria rota de mídia -> normaliza prefixo e anexa token se necessário
  if (trimmed.startsWith('/api/files/media') || trimmed.startsWith('/chat/api/files/media')) {
    const queryIdx = trimmed.indexOf('?');
    const queryPart = queryIdx >= 0 ? trimmed.slice(queryIdx + 1) : '';
    const params = new URLSearchParams(queryPart);
    if (options.subproject && !params.has('subproject')) {
      params.set('subproject', options.subproject);
    }
    if (token && !params.has('token')) {
      params.set('token', token);
    }
    return `${apiBase}/files/media?${params.toString()}`;
  }

  if (isLocalImageSource(trimmed)) {
    let cleanPath = trimmed;
    if (cleanPath.startsWith('file://')) {
      cleanPath = cleanPath.slice(7);
    } else if (cleanPath.startsWith('file:')) {
      cleanPath = cleanPath.slice(5);
    } else if (
      effectiveBaseDir !== undefined &&
      !cleanPath.startsWith('/') &&
      !/^[a-zA-Z]:[\\/]/.test(cleanPath)
    ) {
      const resolvedRelative = resolveRelativeImagePath(effectiveBaseDir, cleanPath);
      if (!resolvedRelative) {
        return '';
      }
      cleanPath = resolvedRelative;
    }
    const params = new URLSearchParams();
    params.set('path', cleanPath);
    if (options.subproject) {
      params.set('subproject', options.subproject);
    }
    if (token) {
      params.set('token', token);
    }
    return `${apiBase}/files/media?${params.toString()}`;
  }

  return trimmed;
};

export const formatImageBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const SPREADSHEET_EXT_SET = new Set(['xlsx', 'xls', 'ods', 'csv', 'tsv']);

export const getAttachmentExtension = (name?: string): string => {
  const clean = (name || '').trim().toLowerCase();
  const lastDot = clean.lastIndexOf('.');
  if (lastDot < 0 || lastDot === clean.length - 1) return '';
  return clean.slice(lastDot + 1);
};

export const isImageAttachment = (att: { kind?: string; mimeType?: string; name?: string }): boolean => {
  if (att.kind === 'file') return false;
  if (att.kind === 'image') return true;
  if (typeof att.mimeType === 'string' && att.mimeType.toLowerCase().startsWith('image/')) {
    return true;
  }
  const ext = getAttachmentExtension(att.name);
  return ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext);
};

export const isSpreadsheetAttachment = (att: { mimeType?: string; name?: string }): boolean => {
  const ext = getAttachmentExtension(att.name);
  if (SPREADSHEET_EXT_SET.has(ext)) return true;
  const mime = (att.mimeType || '').toLowerCase();
  return (
    mime.includes('spreadsheet') ||
    mime.includes('ms-excel') ||
    mime === 'text/csv' ||
    mime === 'text/tab-separated-values'
  );
};

export const resolveAttachmentUrl = (src: string, options: ResolveImageUrlOptions = {}): string => {
  const trimmed = (src || '').trim();
  if (!trimmed) return '';

  const apiBase = options.apiBase || (
    typeof window !== 'undefined' && window.location.pathname.startsWith('/chat')
      ? '/chat/api'
      : '/api'
  );
  const token = options.token !== undefined
    ? options.token
    : (typeof window !== 'undefined' ? localStorage.getItem('kraken_pin_token') : null);

  if (trimmed.startsWith('/api/files/attachment') || trimmed.startsWith('/chat/api/files/attachment')) {
    const queryIdx = trimmed.indexOf('?');
    const queryPart = queryIdx >= 0 ? trimmed.slice(queryIdx + 1) : '';
    const params = new URLSearchParams(queryPart);
    if (token && !params.has('token')) {
      params.set('token', token);
    }
    return `${apiBase}/files/attachment?${params.toString()}`;
  }

  const params = new URLSearchParams();
  params.set('path', trimmed);
  if (token) {
    params.set('token', token);
  }
  return `${apiBase}/files/attachment?${params.toString()}`;
};
