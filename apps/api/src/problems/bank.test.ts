import { LANGUAGE_IDS } from '@pairprep/shared';
import { describe, expect, it } from 'vitest';
import { PROBLEMS } from './bank';
import { SigningService } from '../common/signing.service';
import type { AppConfig } from '../config';
import { ProblemsService } from './problems.service';
import { starterCode } from './starter';

const service = new ProblemsService(
  new SigningService({ TOKEN_SECRET: 'unit-test-secret-0123456789' } as AppConfig),
);
const ROOM = 'AbCdEfGhIjKlMnOpQrSt_-';

describe('problem bank', () => {
  it('has between 10 and 15 problems with unique slugs', () => {
    expect(PROBLEMS.length).toBeGreaterThanOrEqual(10);
    expect(PROBLEMS.length).toBeLessThanOrEqual(15);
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

    it('keeps every test input under 1 MB', () => {
      for (const c of service.testCases(problem.slug)) {
        expect(c.input.length).toBeLessThan(1_000_000);
      }
    });

    it('has a statement, constraints and at least two hints', () => {
      expect(problem.statement.length).toBeGreaterThan(80);
      expect(problem.constraints.length).toBeGreaterThan(0);
      expect(problem.hints.length).toBeGreaterThanOrEqual(2);
    });

    it('has starter code for every language', () => {
      const starters = starterCode(problem);
      for (const id of LANGUAGE_IDS) expect(starters[id].length).toBeGreaterThan(20);
      expect(starters.javascript).toContain(`function ${problem.functionName}(`);
      expect(starters.typescript).toContain(`function ${problem.functionName}(`);
      expect(starters.python).toContain('def ');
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
