import { describe, expect, it, vi } from 'vitest';
import { createBrowserApi } from './browser-api';

describe('browser API bridge', () => {
  it('sends typed API calls to the matching local JSON endpoint', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ result: { problemCount: 7 } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })) as unknown as typeof fetch;
    const api = createBrowserApi(fetcher);

    await expect(api.today()).resolves.toEqual({ problemCount: 7 });
    expect(fetcher).toHaveBeenCalledWith('/api/today', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '[]',
    });
  });

  it('surfaces API errors from the local host', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ error: 'Unknown attempt.' }), {
      status: 404,
      headers: { 'content-type': 'application/json' },
    })) as unknown as typeof fetch;
    const api = createBrowserApi(fetcher);

    await expect(api.sendMessage('attempt-1', 'hello')).rejects.toThrow('Unknown attempt.');
  });

  it('explains desktop-only operations without making a network request', async () => {
    const fetcher = vi.fn() as unknown as typeof fetch;
    const api = createBrowserApi(fetcher);

    await expect(api.pickPdf()).rejects.toThrow('desktop PDF picker');
    expect(fetcher).not.toHaveBeenCalled();
  });
});
