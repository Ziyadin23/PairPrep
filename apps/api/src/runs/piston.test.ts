import { LIMITS } from '@pairprep/shared';
import { describe, expect, it } from 'vitest';
import { buildPistonRequest, mapPistonResponse, type PistonStage } from './piston';

const stage = (over: Partial<PistonStage>): PistonStage => ({
  stdout: '',
  stderr: '',
  code: 0,
  signal: null,
  status: null,
  memory: 5_000_000,
  wall_time: 30,
  ...over,
});

const response = (run: Partial<PistonStage>, compile?: Partial<PistonStage>) => ({
  language: 'python',
  version: '3.12.0',
  run: stage(run),
  ...(compile ? { compile: stage(compile) } : {}),
});

describe('buildPistonRequest', () => {
  it('applies the PairPrep limits and the right runtime name', () => {
    const req = buildPistonRequest({ language: 'cpp', code: 'int main(){}' });
    expect(req).toMatchObject({
      language: 'c++',
      version: '*',
      files: [{ name: 'main.cpp', content: 'int main(){}' }],
      run_timeout: 5000,
      run_cpu_time: 5000,
      run_memory_limit: LIMITS.runMemoryBytes,
    });
  });
});

describe('mapPistonResponse', () => {
  it('maps a clean run', () => {
    const r = mapPistonResponse(response({ stdout: 'hi\n', wall_time: 42.4 }));
    expect(r).toEqual({
      status: 'OK',
      stdout: 'hi\n',
      stderr: '',
      exitCode: 0,
      signal: null,
      durationMs: 42,
      truncated: false,
    });
  });

  it('maps a wall-clock timeout (infinite loop)', () => {
    const r = mapPistonResponse(
      response({ status: 'TO', signal: 'SIGKILL', code: null, wall_time: 5101 }),
    );
    expect(r.status).toBe('TIMEOUT');
  });

  it('maps an output overflow and strips sandbox noise', () => {
    const r = mapPistonResponse(
      response({
        status: 'OL',
        signal: 'SIGKILL',
        code: null,
        stdout: 'x'.repeat(100),
        stderr: 'Sandbox keeper received fatal signal 6\n',
      }),
    );
    expect(r.status).toBe('OUTPUT_LIMIT');
    expect(r.truncated).toBe(true);
    expect(r.stderr).toBe('');
  });

  it('enforces the output cap even if the runner returns more', () => {
    const r = mapPistonResponse(response({ stdout: 'y'.repeat(LIMITS.outputMaxBytes * 2) }));
    expect(new TextEncoder().encode(r.stdout).length).toBe(LIMITS.outputMaxBytes);
    expect(r.truncated).toBe(true);
  });

  it('maps an out-of-memory kill', () => {
    const r = mapPistonResponse(response({ code: 137, memory: 268_432_000, status: 'RE' }));
    expect(r.status).toBe('MEMORY_LIMIT');
  });

  it('maps a non-zero exit as a runtime error', () => {
    const r = mapPistonResponse(response({ code: 1, status: 'RE', stderr: 'ValueError: boom' }));
    expect(r.status).toBe('RUNTIME_ERROR');
    expect(r.stderr).toContain('boom');
  });

  it('maps a failed compile', () => {
    const r = mapPistonResponse({
      language: 'c++',
      version: '10.2.0',
      compile: stage({ code: 1, stderr: 'error: expected ;' }),
    });
    expect(r.status).toBe('COMPILE_ERROR');
    expect(r.stderr).toContain('expected');
  });

  it('maps an internal sandbox error', () => {
    expect(mapPistonResponse(response({ status: 'XX', code: null })).status).toBe('INTERNAL_ERROR');
  });
});

describe('TypeScript', () => {
  it('is sent to the Node runtime as JavaScript', () => {
    expect(buildPistonRequest({ language: 'typescript', code: '' })).toMatchObject({
      language: 'javascript',
      files: [{ name: 'main.js' }],
    });
  });
});
