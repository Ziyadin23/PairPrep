/**
 * End-to-end checks of the sandbox: API → queue → real Piston. These need a
 * running Piston with Python and Node installed, so they only run when
 * SANDBOX_TESTS=1 (the CI "sandbox" job sets it).
 */
import {
  LIMITS,
  type ProblemDetail,
  type ProblemSummary,
  type RunResult,
  type SubmissionResult,
} from '@pairprep/shared';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { resetState, startApp, type TestContext } from './helpers';
import { PYTHON_SOLUTIONS } from './solutions';

const enabled = process.env.SANDBOX_TESTS === '1';
const compiledEnabled = enabled && process.env.SANDBOX_COMPILED === '1';

describe.skipIf(!enabled)('sandbox (real Piston)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await startApp();
  });
  afterAll(async () => {
    await ctx?.app.close();
  });
  beforeEach(async () => {
    await resetState(ctx);
  });

  async function runCode(
    language: string,
    code: string,
  ): Promise<{ result: RunResult; ms: number }> {
    const room = await request(ctx.server).post('/rooms').send({});
    const roomId = room.body.room.id as string;
    const join = await request(ctx.server)
      .post(`/rooms/${roomId}/join`)
      .send({ displayName: 'Tester' });
    const started = Date.now();
    const res = await request(ctx.server)
      .post(`/rooms/${roomId}/runs`)
      .set('authorization', `Bearer ${join.body.token}`)
      .send({ language, code });
    expect(res.status).toBe(200);
    return { result: res.body as RunResult, ms: Date.now() - started };
  }

  it('runs ordinary code', async () => {
    const { result } = await runCode('python', 'print(sum(range(10)))');
    expect(result).toMatchObject({ status: 'OK', stdout: '45\n', exitCode: 0 });
  });

  it('stops an infinite loop at the 5 second limit (Python)', async () => {
    const { result, ms } = await runCode('python', 'while True:\n    pass');
    expect(result.status).toBe('TIMEOUT');
    expect(result.durationMs).toBeGreaterThanOrEqual(4900);
    expect(ms).toBeLessThan(10_000);
  });

  it('stops an infinite loop at the 5 second limit (JavaScript)', async () => {
    const { result } = await runCode('javascript', 'while (true) {}');
    expect(result.status).toBe('TIMEOUT');
  });

  it('stops a sleeping program at the wall-clock limit', async () => {
    const { result } = await runCode('python', 'import time\ntime.sleep(60)');
    expect(result.status).toBe('TIMEOUT');
  });

  it('cuts off huge output at the output cap', async () => {
    const { result, ms } = await runCode('python', 'while True:\n    print("x" * 1000)');
    expect(result.status).toBe('OUTPUT_LIMIT');
    expect(result.truncated).toBe(true);
    expect(new TextEncoder().encode(result.stdout).length).toBeLessThanOrEqual(
      LIMITS.outputMaxBytes,
    );
    expect(ms).toBeLessThan(10_000);
  });

  it('contains a fork bomb with the process limit, and the sandbox keeps working', async () => {
    const { result, ms } = await runCode('python', 'import os\nwhile True:\n    os.fork()');
    expect(result.status).not.toBe('OK');
    expect(ms).toBeLessThan(10_000);

    const after = await runCode('python', 'print("still fine")');
    expect(after.result).toMatchObject({ status: 'OK', stdout: 'still fine\n' });
  });

  it('blocks network access (Python sockets)', async () => {
    const code = [
      'import socket',
      'try:',
      '    socket.create_connection(("1.1.1.1", 80), timeout=2)',
      '    print("connected")',
      'except OSError as e:',
      '    print("blocked:", type(e).__name__)',
    ].join('\n');
    const { result } = await runCode('python', code);
    expect(result.stdout).not.toContain('connected');
    expect(result.stdout).toContain('blocked');
  });

  it('blocks DNS lookups', async () => {
    const code = [
      'import socket',
      'try:',
      '    print(socket.gethostbyname("example.com"))',
      'except OSError as e:',
      '    print("blocked:", type(e).__name__)',
    ].join('\n');
    const { result } = await runCode('python', code);
    expect(result.stdout).toContain('blocked');
  });

  it('blocks network access (JavaScript fetch)', async () => {
    const code = `fetch('http://1.1.1.1').then(() => console.log('connected'), (e) => console.log('blocked', e.cause?.code ?? e.message));`;
    const { result } = await runCode('javascript', code);
    expect(result.stdout).not.toContain('connected');
    expect(result.stdout).toContain('blocked');
  });

  it('kills a program that exceeds the memory limit', async () => {
    const { result } = await runCode(
      'python',
      'a = []\nwhile True:\n    a.append(bytearray(10_000_000))',
    );
    expect(result.status).toBe('MEMORY_LIMIT');
  });

  it('blocks reading sensitive host files and keeps boxes isolated', async () => {
    const code = [
      'for path in ("/etc/shadow", "/root/.bashrc"):',
      '    try:',
      '        open(path).read()',
      '        print("LEAKED", path)',
      '    except OSError as e:',
      '        print("blocked:", type(e).__name__)',
    ].join('\n');
    const { result } = await runCode('python', code);
    expect(result.stdout).not.toContain('LEAKED');
    expect(result.stdout).toContain('blocked:');
  });

  it('reports runtime errors with stderr', async () => {
    const { result } = await runCode('python', 'raise ValueError("boom")');
    expect(result.status).toBe('RUNTIME_ERROR');
    expect(result.stderr).toContain('ValueError: boom');
  });

  describe('generated starter code solves problems once filled in', () => {
    const solutions = {
      python: [
        '    # Write your solution here\n    pass',
        [
          '    stack = []',
          '    pairs = {")": "(", "]": "[", "}": "{"}',
          '    for ch in text:',
          '        if ch in "([{":',
          '            stack.append(ch)',
          '        elif not stack or stack.pop() != pairs[ch]:',
          '            return False',
          '    return not stack',
        ].join('\n'),
      ],
      javascript: [
        '  // Write your solution here',
        `  const stack = [];
  const pairs = { ')': '(', ']': '[', '}': '{' };
  for (const ch of text) {
    if ('([{'.includes(ch)) stack.push(ch);
    else if (stack.pop() !== pairs[ch]) return false;
  }
  return stack.length === 0;`,
      ],
      typescript: [
        '  // Write your solution here',
        `  const stack: string[] = [];
  const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  for (const ch of text) {
    if ('([{'.includes(ch)) stack.push(ch);
    else if (stack.pop() !== pairs[ch]) return false;
  }
  return stack.length === 0;`,
      ],
    } as const;

    it.each(Object.keys(solutions) as (keyof typeof solutions)[])('%s', async (language) => {
      const problem = (await request(ctx.server).get('/problems/bracket-balance'))
        .body as ProblemDetail;
      const [placeholder, body] = solutions[language];
      const code = problem.starterCode[language]!.replace(placeholder, body);
      expect(code).not.toBe(problem.starterCode[language]);

      const room = await request(ctx.server).post('/rooms').send({});
      const join = await request(ctx.server)
        .post(`/rooms/${room.body.room.id}/join`)
        .send({ displayName: 'Tester' });
      const res = await request(ctx.server)
        .post(`/rooms/${room.body.room.id}/submissions`)
        .set('authorization', `Bearer ${join.body.token}`)
        .send({ language, code, problemSlug: 'bracket-balance' });
      const result = res.body as SubmissionResult;
      expect(result.cases.filter((c) => !c.passed)).toEqual([]);
      expect(result.passed).toBe(result.total);
    });
  });

  it('accepts a correct Python solution to every problem in the bank', async () => {
    const list = (await request(ctx.server).get('/problems')).body as ProblemSummary[];
    const slugs = list.map((p) => p.slug);
    expect(Object.keys(PYTHON_SOLUTIONS).sort()).toEqual([...slugs].sort());

    const failures: Record<string, unknown> = {};
    const solve = async (roomPath: string, slug: string) => {
      const problem = (await request(ctx.server).get(`/problems/${slug}`)).body as ProblemDetail;
      const code = problem.starterCode.python!.replace(
        '    # Write your solution here\n    pass',
        PYTHON_SOLUTIONS[slug]!.slice(1),
      );
      // Runs are limited per participant, so each problem gets its own.
      const join = await request(ctx.server)
        .post(`${roomPath}/join`)
        .send({ displayName: 'Tester' });
      const res = await request(ctx.server)
        .post(`${roomPath}/submissions`)
        .set('authorization', `Bearer ${join.body.token}`)
        .send({ language: 'python', code, problemSlug: slug });
      const result = res.body as SubmissionResult;
      if (res.status !== 200 || result.passed !== result.total) {
        failures[slug] = result.cases?.filter((c) => !c.passed) ?? res.body;
      }
    };
    // Two at a time, so that the time limits stay meaningful, each in its own room,
    // because runs are also limited per room.
    const worker = async () => {
      const room = await request(ctx.server).post('/rooms').send({});
      for (let slug = slugs.shift(); slug; slug = slugs.shift()) {
        await solve(`/rooms/${room.body.room.id}`, slug);
      }
    };
    await Promise.all([worker(), worker()]);
    expect(failures).toEqual({});
  }, 120_000);

  describe.skipIf(!compiledEnabled)('compiled languages (Java, C++, Go)', () => {
    it('runs hello world in Java, C++, and Go and reports C++ compile errors', async () => {
      const javaRes = await runCode(
        'java',
        'public class Main { public static void main(String[] a) { System.out.println("hi java"); } }',
      );
      expect(javaRes.result).toMatchObject({ status: 'OK', stdout: 'hi java\n' });

      const cppRes = await runCode(
        'cpp',
        '#include <iostream>\nint main() { std::cout << "hi cpp\\n"; }',
      );
      expect(cppRes.result).toMatchObject({ status: 'OK', stdout: 'hi cpp\n' });

      const goRes = await runCode(
        'go',
        'package main\nimport "fmt"\nfunc main() { fmt.Println("hi go") }',
      );
      expect(goRes.result).toMatchObject({ status: 'OK', stdout: 'hi go\n' });

      const badCpp = await runCode('cpp', 'int main( { return 0; }');
      expect(badCpp.result.status).toBe('COMPILE_ERROR');
    }, 60_000);

    const compiledSolutions = {
      java: [
        '        // Write your solution here\n        return new int[0];',
        `        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < prices.length; i++) {
            Integer j = seen.get(target - prices[i]);
            if (j != null) return new int[]{j, i};
            seen.put(prices[i], i);
        }
        return new int[0];`,
      ],
      cpp: [
        '    // Write your solution here\n    return {};',
        `    unordered_map<int, int> seen;
    for (int i = 0; i < (int)prices.size(); ++i) {
        auto it = seen.find(target - prices[i]);
        if (it != seen.end()) return {it->second, i};
        seen[prices[i]] = i;
    }
    return {};`,
      ],
      go: [
        '\t// Write your solution here\n\treturn []int{}',
        `\tseen := make(map[int]int)
\tfor i, x := range prices {
\t\tif j, ok := seen[target-x]; ok {
\t\t\treturn []int{j, i}
\t\t}
\t\tseen[x] = i
\t}
\treturn []int{}`,
      ],
    } as const;

    it.each(Object.keys(compiledSolutions) as (keyof typeof compiledSolutions)[])(
      'typed starter harness solves pair-with-target-sum in %s',
      async (language) => {
        const problem = (await request(ctx.server).get('/problems/pair-with-target-sum'))
          .body as ProblemDetail;
        const [placeholder, body] = compiledSolutions[language];
        const code = problem.starterCode[language]!.replace(placeholder, body);
        expect(code).not.toBe(problem.starterCode[language]);

        const room = await request(ctx.server).post('/rooms').send({});
        const join = await request(ctx.server)
          .post(`/rooms/${room.body.room.id}/join`)
          .send({ displayName: 'Tester' });
        const started = Date.now();
        const res = await request(ctx.server)
          .post(`/rooms/${room.body.room.id}/submissions`)
          .set('authorization', `Bearer ${join.body.token}`)
          .send({ language, code, problemSlug: 'pair-with-target-sum' });
        const elapsedMs = Date.now() - started;
        console.log(`[sandbox-compiled] pair-with-target-sum (${language}): ${elapsedMs} ms`);
        const result = res.body as SubmissionResult;
        expect(result.cases.filter((c) => !c.passed)).toEqual([]);
        expect(result.passed).toBe(result.total);
      },
      90_000,
    );
  });
});
