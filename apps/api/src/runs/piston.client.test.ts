import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../config';
import { PistonClient } from './piston.client';

const client = new PistonClient({ PISTON_URL: 'http://piston.invalid' } as AppConfig);

afterEach(() => vi.restoreAllMocks());

describe('PistonClient with TypeScript', () => {
  it('strips types and sends modern JavaScript', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          language: 'javascript',
          version: '20',
          run: { stdout: '', stderr: '', code: 0, signal: null },
        }),
      ),
    );
    await client.execute({
      language: 'typescript',
      code: 'const seen = new Map<string, number>();\nfor (const [k, v] of seen) console.log(k, v);',
    });
    const body = JSON.parse(fetchMock.mock.calls[0]![1]!.body as string);
    expect(body.language).toBe('javascript');
    expect(body.files[0].content).toContain('for (const [k, v] of seen)');
    expect(body.files[0].content).not.toContain('<string, number>');
  });

  it('reports syntax errors as a compile error without calling Piston', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    const result = await client.execute({ language: 'typescript', code: 'const x: = 1;' });
    expect(result.status).toBe('COMPILE_ERROR');
    expect(result.stderr).toMatch(/^main\.ts:1:\d+: /);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('PistonClient errors', () => {
  it('says so when the code and input together are too large for Piston', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    const result = await client.execute({
      language: 'python',
      // Within our own 64 KB limit, but every newline takes two bytes in JSON.
      code: '\n'.repeat(60 * 1024),
    });
    expect(result.status).toBe('INTERNAL_ERROR');
    expect(result.stderr).toMatch(/too large/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('says when a language runtime is not installed yet', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ message: 'go-* runtime is unknown' }), { status: 400 }),
    );
    const result = await client.execute({ language: 'go', code: 'package main\nfunc main() {}' });
    expect(result.status).toBe('INTERNAL_ERROR');
    expect(result.stderr).toMatch(/not installed in the code runner yet/);
  });
});
