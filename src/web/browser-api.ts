import { API_METHODS, type Api } from '../shared/api';

const DESKTOP_ONLY = new Set<keyof Api>(['pickPdf', 'previewImport', 'commitImport']);

interface ApiResponse {
  result?: unknown;
  error?: string;
}

/** Adapt the renderer's existing preload-shaped API to the loopback JSON host. */
export function createBrowserApi(fetcher: typeof fetch = fetch): Api {
  const methods = Object.fromEntries(API_METHODS.map((method) => [
    method,
    async (...args: unknown[]) => {
      if (DESKTOP_ONLY.has(method)) {
        throw new Error('This operation needs the desktop PDF picker. In the web version, use the JSON problem-pack import instead.');
      }
      const response = await fetcher(`/api/${encodeURIComponent(method)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(args),
      });
      const payload = await response.json() as ApiResponse;
      if (!response.ok) throw new Error(payload.error || `Request failed (${response.status}).`);
      return payload.result;
    },
  ]));
  return methods as unknown as Api;
}

// The web-only Vite build loads this module before the React entry point.
// Electron continues to receive window.api from its existing secure preload.
const browserWindow = (globalThis as typeof globalThis & { window?: { api: Api } }).window;
if (browserWindow) browserWindow.api = createBrowserApi();
