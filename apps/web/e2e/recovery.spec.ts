import { expect, type Page, test } from '@playwright/test';
import { createRoom, focusEditor, joinRoom, sharedText } from './helpers';

/** Reconnects with a token the server rejects, as if the real one had expired. */
async function expireToken(page: Page) {
  await page.evaluate(() => {
    const { provider } = window.__pairprep!;
    provider.params = { ...provider.params, token: 'expired' };
    provider.disconnect();
    provider.connect();
  });
}

test('notes typed when the token expires are kept and saved with the new token', async ({
  browser,
}) => {
  const host = await createRoom(browser, 'Ada');
  await host.page.getByTestId('tab-interviewer').click();
  const notes = host.page.getByTestId('host-notes');
  await notes.fill('Before.');
  await expect(host.page.getByTestId('notes-status')).toHaveText('Saved');

  // The API rejects every save made with the first token.
  let oldToken: string | undefined;
  await host.page.route('**/rooms/*/notes', async (route) => {
    const token = route.request().headers()['authorization'];
    if (route.request().method() === 'PUT') oldToken ??= token;
    if (token && token === oldToken) {
      await route.fulfill({ status: 401, json: { message: 'Missing or invalid token' } });
    } else {
      await route.continue();
    }
  });
  await notes.fill('Before. And after the token expired.');

  await expect(host.page.getByTestId('notes-status')).toHaveText('Saved');
  await expect(notes).toHaveValue('Before. And after the token expired.');

  await host.page.unroute('**/rooms/*/notes');
  await host.page.reload();
  await host.page.getByTestId('tab-interviewer').click();
  await expect(notes).toHaveValue('Before. And after the token expired.');
  await host.context.close();
});

test('the room reconnects by itself when rejoining fails at first', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  const guest = await joinRoom(browser, host.url, 'Grace');

  // The API is still starting when the token is rejected.
  let attempts = 0;
  await host.page.route('**/rooms/*/join', async (route) => {
    attempts++;
    if (attempts <= 2) await route.fulfill({ status: 502, body: 'Bad gateway' });
    else await route.continue();
  });
  await expireToken(host.page);
  await expect(host.page.getByTestId('connection-status')).toHaveAttribute(
    'data-status',
    'disconnected',
  );

  await expect(host.page.getByTestId('connection-status')).toHaveAttribute(
    'data-status',
    'connected',
    { timeout: 10_000 },
  );
  await focusEditor(host.page);
  await host.page.keyboard.type('back again');
  await expect.poll(() => sharedText(guest.page)).toBe('back again');

  await host.context.close();
  await guest.context.close();
});

test('Ctrl+Y redoes what Ctrl+Z undid', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  await focusEditor(host.page);
  await host.page.keyboard.type('answer');
  await expect.poll(() => sharedText(host.page)).toBe('answer');
  await host.page.keyboard.press('Control+z');
  await expect.poll(() => sharedText(host.page)).toBe('');
  await host.page.keyboard.press('Control+y');
  await expect.poll(() => sharedText(host.page)).toBe('answer');
  await host.context.close();
});

test('renaming and then cancelling while the room is rejoining still reconnects', async ({
  browser,
}) => {
  const host = await createRoom(browser, 'Ada');
  await host.page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('pairprep:session:'))!;
    const session = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...session, token: 'expired' }));
  });
  // The first join never gets an answer.
  let joins = 0;
  await host.page.route('**/rooms/*/join', async (route) => {
    if (++joins > 1) await route.continue();
  });
  await host.page.reload();
  await expect.poll(() => joins).toBe(1);

  await host.page.getByTestId('my-name').click();
  await host.page.getByRole('button', { name: 'Cancel' }).click();
  await expect(host.page.getByTestId('connection-status')).toHaveAttribute(
    'data-status',
    'connected',
  );
  await host.context.close();
});

test('notes that could not be saved survive joining again under another name', async ({
  browser,
}) => {
  const host = await createRoom(browser, 'Ada');
  await host.page.getByTestId('tab-interviewer').click();
  const notes = host.page.getByTestId('host-notes');
  await notes.fill('Before.');
  await expect(host.page.getByTestId('notes-status')).toHaveText('Saved');

  // The token no longer works, and the API is down when the page asks for a new one.
  let expired = true;
  await host.page.route('**/rooms/*/notes', (route) =>
    expired
      ? route.fulfill({ status: 401, json: { message: 'Missing or invalid token' } })
      : route.continue(),
  );
  await host.page.route('**/rooms/*/join', (route) =>
    expired ? route.fulfill({ status: 502, body: 'Bad gateway' }) : route.continue(),
  );
  const rejoin = host.page.waitForRequest('**/rooms/*/join');
  await notes.fill('Before. Typed too late.');
  await rejoin;
  await host.page.getByTestId('my-name').click();
  await expect(host.page.getByLabel('Your display name')).toBeVisible();

  expired = false;
  await host.page.getByLabel('Your display name').fill('Ada L');
  await host.page.getByRole('button', { name: 'Join room' }).click();
  await host.page.getByTestId('tab-interviewer').click();
  await expect(notes).toHaveValue('Before. Typed too late.');
  await expect(host.page.getByTestId('notes-status')).toHaveText('Saved');
  await host.context.close();
});
