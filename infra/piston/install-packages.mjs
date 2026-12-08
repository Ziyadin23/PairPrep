#!/usr/bin/env node
/**
 * Installs the language runtimes PairPrep uses into a running Piston.
 *   node infra/piston/install-packages.mjs [piston-url] [language ...]
 * With languages given (for example: python node), installs only those.
 * Installing needs outbound network access from the Piston container once;
 * running code never does. TypeScript runs on the Node runtime (the API strips
 * types first), so it needs no package of its own.
 * Languages can also come from the PISTON_LANGUAGES variable (space-separated).
 * It waits up to two minutes for Piston to start answering.
 * Dependency-free, so it also runs inside the API container:
 *   docker compose exec -T api node --input-type=module - http://piston:2000 < install-packages.mjs
 */
const PACKAGES = [
  ['node', '20.11.1'],
  ['python', '3.12.0'],
  ['java', '15.0.2'],
  ['gcc', '10.2.0'],
  ['go', '1.16.2'],
];

const [url = process.env.PISTON_URL ?? 'http://localhost:2000', ...args] = process.argv.slice(2);
const only =
  args.length > 0 ? args : (process.env.PISTON_LANGUAGES ?? '').split(/\s+/).filter(Boolean);

async function runtimes() {
  const res = await fetch(`${url}/api/v2/runtimes`);
  if (!res.ok) throw new Error(`Piston answered ${res.status}`);
  return res.json();
}

async function waitForPiston() {
  for (let attempt = 1; ; attempt++) {
    try {
      return await runtimes();
    } catch (err) {
      if (attempt >= 60) throw err;
      if (attempt === 1) console.log(`Waiting for Piston at ${url}...`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}

const installed = await waitForPiston();
for (const [language, version] of PACKAGES) {
  if (only.length > 0 && !only.includes(language)) continue;
  const have = installed.some(
    (r) => (r.runtime ?? r.language) === language && r.version === version,
  );
  if (have) {
    console.log(`${language} ${version}: already installed`);
    continue;
  }
  process.stdout.write(`${language} ${version}: installing... `);
  const res = await fetch(`${url}/api/v2/packages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ language, version }),
  });
  if (!res.ok) {
    console.log('failed');
    console.error(await res.text());
    process.exit(1);
  }
  console.log('done');
}
console.log('Runtimes:', (await runtimes()).map((r) => `${r.language} ${r.version}`).join(', '));
