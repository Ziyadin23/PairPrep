import { execFileSync } from 'node:child_process';
import path from 'node:path';

/** Applies migrations to the test database once before all test files. */
export default function setup(): void {
  const dbDir = path.resolve(__dirname, '../../../packages/db');
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: dbDir,
    env: {
      ...process.env,
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        'postgresql://pairprep:pairprep@localhost:5432/pairprep_test',
    },
    stdio: 'pipe',
  });
}
