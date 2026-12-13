import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { mkdirSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { openDb, Store } from '../main/db';
import { claudeClient } from '../main/llm';
import { DEFAULTS, Trainer } from '../main/trainer';
import { API_METHODS, type Api } from '../shared/api';

const MAX_BODY_BYTES = 1024 * 1024;
const DESKTOP_ONLY_METHODS = new Set<keyof Api>(['pickPdf', 'previewImport', 'commitImport']);
const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
};

function isLoopback(host: string): boolean {
  const hostname = host.replace(/^\[|\]$/g, '').toLowerCase();
  return hostname === '127.0.0.1' || hostname === '::1' || hostname === 'localhost';
}

function sendJson(res: ServerResponse, status: number, value: unknown): void {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(body);
}

async function readJson(req: IncomingMessage): Promise<unknown[]> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += data.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('Request body is too large.'), { status: 413 });
    chunks.push(data);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 });
  }
  if (!Array.isArray(parsed)) throw Object.assign(new Error('API arguments must be a JSON array.'), { status: 400 });
  return parsed;
}

function safeFilePath(root: string, pathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const candidate = path.resolve(root, relative);
  return candidate === root || candidate.startsWith(root + path.sep) ? candidate : null;
}

export interface WebServerOptions {
  api: Pick<Api, keyof Api>;
  rendererDir: string;
}

export function createWebServer(options: WebServerOptions): Server {
  const rendererRoot = path.resolve(options.rendererDir);
  const allowedMethods = new Set<string>(API_METHODS.filter((name) => !DESKTOP_ONLY_METHODS.has(name)));

  return createServer(async (req, res) => {
    const hostHeader = req.headers.host ?? '';
    const requestHost = hostHeader.startsWith('[') ? hostHeader.slice(1, hostHeader.indexOf(']')) : hostHeader.split(':')[0];
    if (!isLoopback(requestHost)) return sendJson(res, 403, { error: 'This server only accepts local connections.' });

    const origin = req.headers.origin;
    if (origin) {
      try {
        const originUrl = new URL(origin);
        if (!isLoopback(originUrl.hostname) || originUrl.host !== hostHeader) {
          return sendJson(res, 403, { error: 'Cross-origin requests are not allowed.' });
        }
      } catch {
        return sendJson(res, 403, { error: 'Invalid request origin.' });
      }
    }

    const url = new URL(req.url ?? '/', `http://${hostHeader}`);
    if (url.pathname.startsWith('/api/')) {
      if (req.method !== 'POST') return sendJson(res, 405, { error: 'Use POST for API calls.' });
      const method = decodeURIComponent(url.pathname.slice('/api/'.length));
      if (!allowedMethods.has(method)) {
        const desktopOnly = DESKTOP_ONLY_METHODS.has(method as keyof Api);
        return sendJson(res, desktopOnly ? 501 : 404, {
          error: desktopOnly ? 'This operation needs a browser file-upload flow and is not available in the local web host yet.' : 'Unknown API method.',
        });
      }
      try {
        const args = await readJson(req);
        if (method === 'saveSettings') {
          const patch = args[0] as { apiKey?: unknown } | undefined;
          if (patch?.apiKey) {
            return sendJson(res, 400, { error: 'For the local web version, set ANTHROPIC_API_KEY in your environment; API keys are not stored in plaintext.' });
          }
        }
        const fn = (options.api as Record<string, (...values: unknown[]) => Promise<unknown>>)[method];
        const result = await fn.apply(options.api, args);
        return sendJson(res, 200, { result });
      } catch (error) {
        const status = Number((error as { status?: number }).status) || 400;
        return sendJson(res, status, { error: error instanceof Error ? error.message : 'Request failed.' });
      }
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'Method not allowed.' });
    const filePath = safeFilePath(rendererRoot, url.pathname);
    if (!filePath) return sendJson(res, 400, { error: 'Invalid file path.' });
    try {
      const fileStat = await stat(filePath);
      if (!fileStat.isFile()) throw new Error('Not a file');
      const body = await readFile(filePath);
      res.writeHead(200, {
        'content-type': MIME_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream',
        'content-length': body.length,
        'x-content-type-options': 'nosniff',
        'cache-control': path.basename(filePath) === 'index.html' ? 'no-cache' : 'public, max-age=3600',
      });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch {
      try {
        const index = await readFile(path.join(rendererRoot, 'index.html'));
        res.writeHead(200, { 'content-type': MIME_TYPES['.html'], 'content-length': index.length, 'cache-control': 'no-cache' });
        res.end(req.method === 'HEAD' ? undefined : index);
      } catch {
        sendJson(res, 404, { error: 'Renderer build not found. Build the renderer before starting the web host.' });
      }
    }
  });
}

/** Start a single-user web host on loopback; the Electron application remains an independent entry point. */
export function startWebServer(port = Number(process.env.PORT ?? 4179)): Server {
  const dataDir = path.join(os.homedir(), '.proof-trainer');
  mkdirSync(dataDir, { recursive: true });
  const store = new Store(openDb(path.join(dataDir, 'proof-trainer.db')));
  const hasApiKey = () => Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  const llm = claudeClient(() => ({
    apiKey: process.env.ANTHROPIC_API_KEY?.trim() || null,
    model: store.getSetting('model') ?? DEFAULTS.model,
  }));
  const trainer = new Trainer({ store, llm, hasApiKey });
  const server = createWebServer({
    api: trainer as unknown as Api,
    rendererDir: path.resolve(__dirname, '../renderer'),
  });
  server.listen(port, '127.0.0.1', () => {
    process.stdout.write(`Proof Trainer web app: http://127.0.0.1:${port}\n`);
  });
  return server;
}

if (require.main === module) startWebServer();
