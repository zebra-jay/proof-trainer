import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { startWebServer } from './server';

describe('startWebServer integration', () => {
  let server: Server | undefined;
  let home: string | undefined;
  const originalHome = process.env.HOME;
  const originalUserProfile = process.env.USERPROFILE;
  const originalApiKey = process.env.ANTHROPIC_API_KEY;

  afterEach(async () => {
    if (server?.listening) {
      await new Promise<void>((resolve, reject) => {
        server!.close((error) => error ? reject(error) : resolve());
      });
    }
    if (home) await rm(home, { recursive: true, force: true });
    if (originalHome === undefined) delete process.env.HOME;
    else process.env.HOME = originalHome;
    if (originalUserProfile === undefined) delete process.env.USERPROFILE;
    else process.env.USERPROFILE = originalUserProfile;
    if (originalApiKey === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = originalApiKey;
    server = undefined;
    home = undefined;
  });

  it('opens an isolated local database and serves the renderer and API', async () => {
    home = await mkdtemp(path.join(os.tmpdir(), 'proof-trainer-start-'));
    process.env.HOME = home;
    process.env.USERPROFILE = home;
    delete process.env.ANTHROPIC_API_KEY;

    server = startWebServer(0);
    if (!server.listening) await once(server, 'listening');
    const address = server.address() as AddressInfo;
    const baseUrl = 'http://127.0.0.1:' + address.port;

    const renderer = await fetch(baseUrl + '/');
    expect(renderer.status).toBe(200);
    expect(await renderer.text()).toContain('<div id="root"></div>');

    const settingsResponse = await fetch(baseUrl + '/api/getSettings', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '[]',
    });
    expect(settingsResponse.status).toBe(200);
    const payload = await settingsResponse.json() as { result: { apiKeySet: boolean } };
    expect(payload.result.apiKeySet).toBe(false);
  });
});
