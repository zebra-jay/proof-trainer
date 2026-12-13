import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { request as httpRequest } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Api } from '../shared/api';
import { createWebServer } from './server';
import type { Server } from 'node:http';

describe('local web host', () => {
  let root: string;
  let server: Server;
  let baseUrl: string;
  const today = async () => ({ problemCount: 0 });

  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'proof-trainer-web-'));
    await mkdir(root, { recursive: true });
    await writeFile(path.join(root, 'index.html'), '<main>Proof Trainer</main>');
    const api = { today } as unknown as Api;
    server = createWebServer({ api, rendererDir: root });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await rm(root, { recursive: true, force: true });
  });

  it('serves the renderer entry point', async () => {
    const response = await fetch(baseUrl);
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('Proof Trainer');
  });

  it('dispatches only explicitly allowed API methods', async () => {
    const response = await fetch(`${baseUrl}/api/today`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '[]',
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ result: { problemCount: 0 } });
  });

  it('rejects desktop-only file-picker operations', async () => {
    const response = await fetch(`${baseUrl}/api/pickPdf`, { method: 'POST', body: '[]' });
    expect(response.status).toBe(501);
  });

  it('rejects a hostile Host header', async () => {
    const address = server.address() as AddressInfo;
    const status = await new Promise<number>((resolve, reject) => {
      const request = httpRequest({
        hostname: '127.0.0.1', port: address.port, path: '/', method: 'GET',
        headers: { host: 'attacker.example' }, setHost: false,
      }, (response) => {
        response.resume();
        response.on('end', () => resolve(response.statusCode ?? 0));
      });
      request.on('error', reject);
      request.end();
    });
    expect(status).toBe(403);
  });

  it('rejects cross-origin requests', async () => {
    const response = await fetch(`${baseUrl}/api/today`, {
      method: 'POST',
      headers: { origin: 'http://attacker.example', 'content-type': 'application/json' },
      body: '[]',
    });
    expect(response.status).toBe(403);
  });

  it('rejects malformed API arguments', async () => {
    const response = await fetch(`${baseUrl}/api/today`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    expect(response.status).toBe(400);
  });
});
