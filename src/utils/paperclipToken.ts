import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const TOKEN_FILE = 'paperclip_token';
const DEFAULT_PAPERCLIP_URL = 'http://192.168.31.5:3101';
const DEFAULT_COMPANY_ID = '4034eb89-a640-48d2-8b4d-f2bb0f10a119';
let warned = false;

/** Token lido a cada chamada: permite trocar a credencial sem reiniciar o servidor. */
export const getPaperclipApiToken = (): string => {
  const fromEnv = process.env.PAPERCLIP_API_TOKEN?.trim();
  if (fromEnv) return fromEnv;
  try {
    const fromFile = fs.readFileSync(path.join(process.env.DATA_DIR || path.resolve('data'), TOKEN_FILE), 'utf8').trim();
    if (fromFile) {
      warned = false;
      return fromFile;
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.warn('[Paperclip] Falha ao ler o arquivo de token:', (err as Error).message);
    }
  }
  if (!warned) {
    warned = true;
    console.warn('[Paperclip] Token ausente: defina PAPERCLIP_API_TOKEN ou o arquivo paperclip_token em DATA_DIR.');
  }
  return '';
};

const safeEqual = (a: string, b: string): boolean => {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Valida se um Bearer token pertence ao operador Paperclip configurado ou a um agente ativo da empresa.
 */
export const verifyPaperclipAgentToken = async (
  token: string,
  options: { paperclipUrl?: string; companyId?: string; configuredToken?: string } = {}
): Promise<boolean> => {
  if (typeof token !== 'string') return false;
  const trimmed = token.trim();
  if (!trimmed) return false;

  const configured = options.configuredToken !== undefined ? options.configuredToken : getPaperclipApiToken();
  if (configured && safeEqual(trimmed, configured)) {
    return true;
  }

  const baseUrl = (options.paperclipUrl || process.env.PAPERCLIP_URL || DEFAULT_PAPERCLIP_URL).replace(/\/+$/, '');
  const expectedCompanyId = options.companyId || process.env.PAPERCLIP_COMPANY_ID || DEFAULT_COMPANY_ID;

  try {
    const res = await fetch(`${baseUrl}/api/agents/me`, {
      headers: {
        'Authorization': `Bearer ${trimmed}`,
        'Accept': 'application/json'
      },
      signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) return false;
    const data = (await res.json().catch(() => null)) as { id?: string; companyId?: string; status?: string } | null;
    if (!data || !data.id) return false;
    if (expectedCompanyId && data.companyId !== expectedCompanyId) return false;
    if (data.status === 'terminated') return false;
    return true;
  } catch {
    return false;
  }
}
