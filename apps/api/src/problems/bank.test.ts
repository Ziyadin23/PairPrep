import { LANGUAGE_IDS, LIMITS, utf8Length } from '@pairprep/shared';
import { describe, expect, it } from 'vitest';
import { PROBLEMS } from './bank';
import { SigningService } from '../common/signing.service';
import type { AppConfig } from '../config';
import { PISTON_MAX_REQUEST_BYTES } from '../runs/piston';
import { ProblemsService } from './problems.service';
import { starterCode } from './starter';

const service = new ProblemsService(
  new SigningService({ TOKEN_SECRET: 'unit-test-secret-0123456789' } as AppConfig),
);
const ROOM = 'AbCdEfGhIjKlMnOpQrSt_-';

describe('problem bank', () => {
  it('has between 10 and 20 problems with unique slugs', () => {
    expect(PROBLEMS.length).toBeGreaterThanOrEqual(10);
    expect(PROBLEMS.length).toBeLessThanOrEqual(20);
    expect(new Set(PROBLEMS.map((p) => p.slug)).size).toBe(PROBLEMS.length);
  });

  describe.each(PROBLEMS.map((p) => [p.slug, p] as const))('%s', (_slug, problem) => {
    const reference = problem.reference as (...args: unknown[]) => unknown;

    it('has hand-written examples that match the reference solution', () => {
      expect(problem.examples.length).toBeGreaterThanOrEqual(2);
      for (const example of problem.examples) {
        expect(reference(...structuredClone(example.args))).toEqual(example.output);
      }
    });

    it('has enough hidden cases, each matching the parameter list', () => {
      const hidden = problem.hidden();
      expect(hidden.length).toBeGreaterThanOrEqual(5);
      for (const args of hidden) expect(args).toHaveLength(problem.params.length);
    });

    it('generates the same hidden cases every time', () => {
      expect(JSON.stringify(problem.hidden())).toBe(JSON.stringify(problem.hidden()));
    });

    it('keeps every test input within what the runner accepts, with room for the code', () => {
      for (const c of service.testCases(problem.slug)) {
        expect(utf8Length(JSON.stringify(c.input))).toBeLessThan(
          PISTON_MAX_REQUEST_BYTES - 36 * 1024,
        );
      }
    });

    it('keeps every expected output under the 64 KB cap', () => {
      for (const c of service.testCases(problem.slug)) {
        // Check both compact JSON and Python's default spaced json.dumps output.
        const compactBytes = utf8Length(c.expected) + 1;
        const spacedBytes = utf8Length(c.expected.replace(/,/g, ', ').replace(/:/g, ': ')) + 1;
        expect(compactBytes).toBeLessThanOrEqual(LIMITS.outputMaxBytes);
        expect(spacedBytes).toBeLessThanOrEqual(LIMITS.outputMaxBytes);
      }
    });

    it('uses parameter and function names safe across all supported languages', () => {
      const reserved = new Set([
        // Python keywords & common builtins
        'from',
        'import',
        'def',
        'class',
        'in',
        'is',
        'lambda',
        'pass',
        'global',
        'nonlocal',
        'yield',
        'map',
        'list',
        'dict',
        'set',
        'str',
        'int',
        'min',
        'max',
        'len',
        'id',
        // JS/TS, Java, C++, Go keywords
        'new',
        'delete',
        'default',
        'switch',
        'case',
        'package',
        'func',
        'chan',
        'defer',
        'go',
        'range',
        'select',
        'type',
        'var',
        'requires',
        'template',
        'namespace',
        'operator',
        'public',
        'private',
        'static',
        'final',
      ]);
      expect(reserved.has(problem.functionName)).toBe(false);
      for (const param of problem.params) {
        expect(reserved.has(param.name)).toBe(false);
      }
    });

    it('has a statement, constraints and at least two hints', () => {
      expect(problem.statement.length).toBeGreaterThan(80);
      expect(problem.constraints.length).toBeGreaterThan(0);
      expect(problem.hints.length).toBeGreaterThanOrEqual(2);
    });

    it('has typed starter code for every language', () => {
      const starters = starterCode(problem);
      for (const id of LANGUAGE_IDS) expect(starters[id].length).toBeGreaterThan(20);
      expect(starters.javascript).toContain(`function ${problem.functionName}(`);
      expect(starters.typescript).toContain(`function ${problem.functionName}(`);
      expect(starters.python).toContain('def ');
      expect(starters.java).toContain(`${problem.functionName}(`);
      expect(starters.cpp).toContain(`${problem.functionName}(`);
      expect(starters.go).toContain(`func ${problem.functionName}(`);
    });
  });
});

describe('ProblemsService', () => {
  it('lists problems without statements or tests', () => {
    const list = service.list();
    expect(list[0]).toEqual({
      slug: 'pair-with-target-sum',
      title: 'Pair With Target Sum',
      difficulty: 'easy',
      tags: ['arrays', 'hashing'],
    });
  });

  it('hides hints unless asked', () => {
    const plain = service.get('bracket-balance', { hintsForRoom: null });
    expect(plain.hints).toBeUndefined();
    expect(plain.signedHints).toBeUndefined();
    expect(service.get('bracket-balance', { hintsForRoom: ROOM }).hints?.length).toBeGreaterThan(0);
  });

  it('signs each hint for the host room', () => {
    const detail = service.get('bracket-balance', { hintsForRoom: ROOM });
    expect(detail.signedHints).toHaveLength(detail.hints!.length);
    expect(JSON.parse(detail.signedHints![1]!.payload)).toEqual({
      v: 1,
      type: 'hint',
      rid: ROOM,
      slug: 'bracket-balance',
      index: 1,
      text: detail.hints![1],
    });
  });

  it('never includes hidden test data in the problem detail', () => {
    const detail = JSON.stringify(service.get('pair-with-target-sum', { hintsForRoom: ROOM }));
    const hidden = service.testCases('pair-with-target-sum').filter((c) => c.hidden);
    for (const c of hidden) expect(detail).not.toContain(c.input.trim().slice(0, 40));
  });

  it('puts example cases before hidden ones', () => {
    const cases = service.testCases('edit-steps');
    expect(cases.slice(0, 3).every((c) => !c.hidden)).toBe(true);
    expect(cases.slice(3).every((c) => c.hidden)).toBe(true);
    expect(cases[0]).toEqual({ input: '"kitten"\n"sitting"\n', expected: '3', hidden: false });
  });
});
