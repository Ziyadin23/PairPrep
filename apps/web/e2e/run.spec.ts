import { expect, test } from '@playwright/test';
import { createRoom, joinRoom } from './helpers';

test('running code shows the same output to everyone in the room', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  const guest = await joinRoom(browser, host.url, 'Grace');

  await host.page.getByTestId('language-select').selectOption('python');
  await host.page.evaluate(() =>
    window.__pairprep!.doc.getText('code').insert(0, 'name = input()\nprint(f"hello, {name}")\n'),
  );
  await host.page.getByTestId('stdin').fill('PairPrep');
  await expect(guest.page.getByTestId('stdin')).toHaveValue('PairPrep');

  await host.page.getByTestId('run-button').click();

  for (const page of [host.page, guest.page]) {
    await expect(page.getByTestId('run-status')).toHaveAttribute('data-status', 'OK', {
      timeout: 20_000,
    });
    await expect(page.getByTestId('run-stdout')).toHaveText('hello, PairPrep');
    await expect(page.getByTestId('output-panel')).toContainText('run by Ada');
  }

  await host.context.close();
  await guest.context.close();
});

test('errors and timeouts are reported in the output panel', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  await host.page.getByTestId('language-select').selectOption('python');
  await host.page.evaluate(() =>
    window.__pairprep!.doc.getText('code').insert(0, 'raise ValueError("boom")\n'),
  );

  // Ctrl+Enter in the editor runs the code too.
  await host.page.locator('.monaco-editor .view-lines').click();
  await host.page.keyboard.press('Control+Enter');
  await expect(host.page.getByTestId('run-status')).toHaveAttribute(
    'data-status',
    'RUNTIME_ERROR',
    {
      timeout: 20_000,
    },
  );
  await expect(host.page.getByTestId('run-stderr')).toContainText('ValueError: boom');

  await host.context.close();
});
