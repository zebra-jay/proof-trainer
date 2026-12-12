export type LlmBlock =
  | { type: 'text'; text: string }
  | { type: 'document'; source: { type: 'base64'; media_type: 'application/pdf'; data: string } };

export interface LlmRequest {
  system: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string | LlmBlock[] }>;
  maxTokens: number;
}
export type LlmFn = (req: LlmRequest) => Promise<string>;

export interface LlmConfig {
  apiKey: string | null;
  model: string;
}

export class LlmError extends Error {}

/** Minimal Anthropic Messages API client. The key is read on every call so Settings changes take effect at once. */
export function claudeClient(getConfig: () => LlmConfig, fetchFn: typeof fetch = fetch): LlmFn {
  return async (req) => {
    const { apiKey, model } = getConfig();
    if (!apiKey) throw new LlmError('No API key set. Add one in Settings.');
    let res: Response;
    try {
      const base = (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, '');
      res = await fetchFn(`${base}/v1/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model, max_tokens: req.maxTokens, system: req.system, messages: req.messages }),
      });
    } catch (e) {
      throw new LlmError(`Network error: ${(e as Error).message}`);
    }
    const body: any = await res.json().catch(() => null);
    if (!res.ok) throw new LlmError(`API error ${res.status}: ${body?.error?.message ?? res.statusText}`);
    const text = (body?.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
    if (!text) throw new LlmError('The API returned an empty reply.');
    return text;
  };
}
