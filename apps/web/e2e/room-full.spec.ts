import { expect, test } from '@playwright/test';
import { createRoom, focusEditor, joinRoom, sharedText } from './helpers';

test('hitting the room size cap switches everyone to the read-only full-room view', async ({
  browser,
}) => {
  const host = await createRoom(browser, 'Ada');
  const guest = await joinRoom(browser, host.url, 'Grace');

  await focusEditor(host.page);
  await host.page.keyboard.type('const kept = 42;');
  await expect.poll(() => sharedText(guest.page)).toBe('const kept = 42;');

  // Push chunks under the 256 KB frame limit until the room crosses MAX_ROOM_BYTES (2 MB in E2E).
  await host.page.evaluate(() => {
    const scratch = window.__pairprep!.doc.getMap('scratch');
    const chunk = 'x'.repeat(120_000);
    for (let i = 0; i < 20; i++) {
      scratch.set(`chunk-${i}`, chunk);
    }
  });

  for (const page of [host.page, guest.page]) {
    await expect(page.getByTestId('room-full-view')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.monaco-editor .view-lines')).toContainText('const kept = 42;', {
      timeout: 15_000,
    });
  }

  // A third person opening the full room still sees the saved code in read-only mode.
  const latecomer = await browser.newContext();
  const latePage = await latecomer.newPage();
  await latePage.goto(host.url);
  await latePage.getByLabel('Your display name').fill('Linus');
  await latePage.getByRole('button', { name: 'Join room' }).click();
  await expect(latePage.getByTestId('room-full-view')).toBeVisible({ timeout: 20_000 });
  await expect(latePage.locator('.monaco-editor .view-lines')).toContainText('const kept = 42;', {
    timeout: 15_000,
  });

  await host.context.close();
  await guest.context.close();
  await latecomer.close();
});
