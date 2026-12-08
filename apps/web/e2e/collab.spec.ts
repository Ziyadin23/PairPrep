import { expect, test } from '@playwright/test';
import { createRoom, focusEditor, joinRoom, sharedText, waitLive } from './helpers';

test('two people typing at the same time end with identical text', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  const guest = await joinRoom(browser, host.url, 'Grace');

  // Give each person their own line to type on.
  await focusEditor(host.page);
  await host.page.keyboard.type('first');
  // Close the suggestion list if it opened, or Enter would accept a suggestion
  // instead of starting a new line (it opens only once the language service
  // has loaded, so this is timing-dependent).
  await host.page.keyboard.press('Escape');
  await host.page.keyboard.press('Enter');
  await host.page.keyboard.type('second');
  await expect.poll(() => sharedText(guest.page)).toBe('first\nsecond');

  await focusEditor(guest.page);
  await host.page.keyboard.press('Control+Home');
  await host.page.keyboard.press('End');
  await guest.page.keyboard.press('Control+End');

  const fromHost = ' alpha bravo charlie delta echo foxtrot';
  const fromGuest = ' one two three four five six seven';
  await Promise.all([
    host.page.keyboard.type(fromHost, { delay: 15 }),
    guest.page.keyboard.type(fromGuest, { delay: 15 }),
  ]);

  const expected = `first${fromHost}\nsecond${fromGuest}`;
  await expect.poll(() => sharedText(host.page)).toBe(expected);
  await expect.poll(() => sharedText(guest.page)).toBe(expected);

  // What Monaco shows matches the shared text too.
  await expect(guest.page.locator('.view-line').first()).toHaveText(
    `first${fromHost}`.replace(/ /g, ' '),
  );

  await host.context.close();
  await guest.context.close();
});

test('presence: participants and remote cursors are visible', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  const guest = await joinRoom(browser, host.url, 'Grace');

  await expect(host.page.getByTestId('participants')).toContainText('Grace');
  await expect(guest.page.getByTestId('participants')).toContainText('Ada');

  await focusEditor(guest.page);
  await guest.page.keyboard.type('hi');
  await expect(host.page.locator('.yRemoteSelectionHead')).toHaveCount(1);

  await guest.context.close();
  await expect(host.page.getByTestId('participants')).not.toContainText('Grace');
  await host.context.close();
});

test('the language selector is shared', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  const guest = await joinRoom(browser, host.url, 'Grace');

  await host.page.getByTestId('language-select').selectOption('python');
  await expect(guest.page.getByTestId('language-select')).toHaveValue('python');

  await host.context.close();
  await guest.context.close();
});

test('edits made while offline merge after reconnecting', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  const guest = await joinRoom(browser, host.url, 'Grace');

  await focusEditor(host.page);
  await host.page.keyboard.type('shared');
  await expect.poll(() => sharedText(guest.page)).toBe('shared');

  await host.page.evaluate(() => window.__pairprep!.provider.disconnect());
  await expect(host.page.getByTestId('connection-status')).toHaveAttribute(
    'data-status',
    'disconnected',
  );
  await host.page.keyboard.press('End');
  await host.page.keyboard.type(' offline-host');

  await focusEditor(guest.page);
  await guest.page.keyboard.press('Control+Home');
  await guest.page.keyboard.type('online-guest ');

  await host.page.evaluate(() => window.__pairprep!.provider.connect());
  await waitLive(host.page);

  const expected = 'online-guest shared offline-host';
  await expect.poll(() => sharedText(host.page)).toBe(expected);
  await expect.poll(() => sharedText(guest.page)).toBe(expected);

  await host.context.close();
  await guest.context.close();
});

test('the code is still there after everyone leaves and comes back', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  await focusEditor(host.page);
  await host.page.keyboard.type('print("kept")');
  await host.context.close();

  // A fresh browser has no local copy, so the text must come from the server.
  const guest = await joinRoom(browser, host.url, 'Grace');
  await expect.poll(() => sharedText(guest.page)).toBe('print("kept")');
  await guest.context.close();
});
