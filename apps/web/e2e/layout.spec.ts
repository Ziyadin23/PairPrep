import { expect, test } from '@playwright/test';
import { createRoom, focusEditor, sharedText } from './helpers';

test('editor settings fit on a phone, and Escape returns to the button', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  await host.page.setViewportSize({ width: 375, height: 740 });
  const button = host.page.getByTestId('editor-settings-button');
  await button.click();
  const box = (await host.page.getByTestId('editor-settings-popover').boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);

  await host.page.getByRole('button', { name: 'Increase font size' }).focus();
  await host.page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  await host.context.close();
});

test('wide side panels never cover the editor', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  await host.page.evaluate(() =>
    localStorage.setItem(
      'pairprep:layout',
      JSON.stringify({ problemWidth: 560, sideWidth: 480, editorRatio: 0.64 }),
    ),
  );
  await host.page.setViewportSize({ width: 1024, height: 740 });
  await host.page.reload();
  await expect(host.page.locator('.monaco-editor')).toBeVisible();
  const editor = (await host.page.locator('#code-editor-region').boundingBox())!;
  expect(editor.width).toBeGreaterThanOrEqual(300);
  await host.context.close();
});

test('a pane divider stays under the pointer after being dragged past its limit', async ({
  browser,
}) => {
  const host = await createRoom(browser, 'Ada');
  await host.page.setViewportSize({ width: 1500, height: 800 });
  const divider = host.page.getByRole('separator', { name: 'Resize problem panel' });
  const before = (await divider.boundingBox())!;
  const y = before.y + 200;
  await host.page.mouse.move(before.x + 3, y);
  await host.page.mouse.down();
  await host.page.mouse.move(100, y, { steps: 5 });
  await host.page.mouse.move(450, y, { steps: 5 });
  await host.page.mouse.up();
  const after = (await divider.boundingBox())!;
  expect(Math.abs(after.x + 3 - 450)).toBeLessThanOrEqual(2);
  await expect(divider).toHaveAttribute('aria-valuenow', String(Math.round(after.x)));

  await divider.focus();
  await host.page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await divider.boundingBox())!.x).toBeCloseTo(after.x + 24, 0);

  // The editor still works after all that resizing.
  await focusEditor(host.page);
  await host.page.keyboard.type('ok');
  await expect.poll(() => sharedText(host.page)).toBe('ok');
  await host.context.close();
});
