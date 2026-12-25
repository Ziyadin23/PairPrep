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
import { once } from 'node:events';

const PACKAGES = [
  ['node', '20.11.1'],
  ['python', '3.12.0'],
  ['java', '15.0.2'],
  ['gcc', '10.2.0'],
  ['go', '1.16.2'],
];

/** Per language. GCC alone is a 720 MB download. */
const INSTALL_TIMEOUT_MS = 20 * 60_000;
const VALID_NAMES = PACKAGES.map(([lang]) => lang);

const [url = process.env.PISTON_URL ?? 'http://localhost:2000', ...args] = process.argv.slice(2);
const only =
  args.length > 0 ? args : (process.env.PISTON_LANGUAGES ?? '').split(/\s+/).filter(Boolean);

const unknown = only.filter((name) => !VALID_NAMES.includes(name));
if (unknown.length > 0) {
  console.error(
    `Unknown language(s): ${unknown.join(', ')}. Valid choices: ${VALID_NAMES.join(', ')}`,
  );
}

async function runtimes() {
  const res = await fetch(`${url}/api/v2/runtimes`, { signal: AbortSignal.timeout(10_000) });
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

/** Piston answers once the language is installed. `fetch` would give up after 5 minutes. */
async function install(language, version) {
  const { request } = await import(url.startsWith('https:') ? 'node:https' : 'node:http');
  const req = request(`${url}/api/v2/packages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(INSTALL_TIMEOUT_MS),
  });
  req.end(JSON.stringify({ language, version }));
  const [res] = await once(req, 'response');
  const body = (await res.toArray()).join('');
  if (res.statusCode !== 200) throw new Error(`Piston answered ${res.statusCode}: ${body}`);
}

const installed = await waitForPiston();
const failed = [];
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
  try {
    await install(language, version);
    console.log('done');
  } catch (err) {
    console.log('failed');
    const timedOut = err.name === 'AbortError';
    console.error(timedOut ? `Not done after ${INSTALL_TIMEOUT_MS / 60_000} minutes` : String(err));
    failed.push(language);
  }
}
console.log('Runtimes:', (await runtimes()).map((r) => `${r.language} ${r.version}`).join(', '));
if (failed.length > 0 || unknown.length > 0) {
  if (failed.length > 0) console.error(`Failed to install: ${failed.join(', ')}`);
  process.exit(1);
}
