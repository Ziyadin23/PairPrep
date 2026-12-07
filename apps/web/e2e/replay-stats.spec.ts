import { expect, test } from '@playwright/test';
import { createRoom, focusEditor, sharedText } from './helpers';

test('replay steps through how the code was written', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  await focusEditor(host.page);
  for (const word of ['first ', 'second ', 'third']) {
    await host.page.keyboard.type(word, { delay: 10 });
    await host.page.waitForTimeout(400); // separate flush windows, so separate replay steps
  }
  await host.page.getByTestId('chat-input').fill('done typing');
  await host.page.getByTestId('chat-input').press('Enter');
  await expect.poll(() => sharedText(host.page)).toBe('first second third');
  await host.page.waitForTimeout(800);

  const replay = await host.context.newPage();
  await replay.goto(`${host.url}/replay`);
  const lines = replay.getByTestId('replay-editor').locator('.view-lines');

  // Opens at the end.
  await expect(lines).toHaveText('first second third');
  await expect(replay.getByTestId('replay-chat')).toContainText('done typing');

  // Back to the start: empty editor, no chat.
  await replay.getByTestId('replay-scrubber').fill('0');
  await expect(lines).toHaveText('');
  await expect(replay.getByTestId('replay-chat')).not.toContainText('done typing');

  // Somewhere in the middle, only part of the text exists.
  const max = Number(await replay.getByTestId('replay-scrubber').getAttribute('max'));
  expect(max).toBeGreaterThanOrEqual(3);
  await replay.getByTestId('replay-scrubber').fill('1');
  await expect(lines).not.toHaveText('first second third');

  // Play at 16× back to the end.
  await replay.getByRole('button', { name: '16×' }).click();
  await replay.getByTestId('replay-toggle').click();
  await expect(replay.getByTestId('replay-toggle')).toHaveText('Replay', { timeout: 15_000 });
  await expect(lines).toHaveText('first second third');

  await host.context.close();
});

test('replay of an unknown room says so', async ({ page }) => {
  await page.goto('/r/AAAAAAAAAAAAAAAAAAAAAA/replay');
  await expect(page.getByRole('heading', { name: 'This room does not exist' })).toBeVisible();
});

test('the stats page shows anonymous counts', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  await host.context.close();

  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/stats');
  const tiles = page.getByTestId('stat-tiles');
  await expect(tiles).toContainText('Rooms created');
  const roomsTile = tiles.locator('div', { hasText: 'Rooms created' });
  await expect(roomsTile.locator('dd')).not.toHaveText('0');
  await expect(page.getByRole('img', { name: /Rooms created per day/ })).toBeVisible();

  await page.getByRole('button', { name: 'Show as table' }).click();
  await expect(page.getByRole('table')).toBeVisible();
  await context.close();
});
