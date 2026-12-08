import { expect, test } from '@playwright/test';
import { createRoom, joinRoom } from './helpers';

// Anyone in a room can write to the shared document. These tests write fake
// data straight into it, as a participant could from the browser console, and
// check that nobody is shown it as real.

test('a hand-written test result is not shown as a result', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  const guest = await joinRoom(browser, host.url, 'Grace');

  await guest.page.evaluate(() => {
    window.__pairprep!.doc.getMap('output').set('latest', {
      kind: 'test',
      by: 'Grace',
      at: Date.now(),
      language: 'python',
      result: { problemSlug: 'bracket-balance', passed: 13, total: 13, cases: [] },
    });
  });
  for (const page of [host.page, guest.page]) {
    await expect(page.getByTestId('output-unverified')).toBeVisible();
    await expect(page.getByTestId('tests-summary')).toHaveCount(0);
  }

  // A signature copied onto different content does not pass either.
  await guest.page.evaluate(() => {
    window.__pairprep!.doc.getMap('output').set('latest', {
      kind: 'result',
      signed: { payload: '{"v":1,"type":"run"}', signature: 'AAAA' },
    });
  });
  await expect(host.page.getByTestId('output-unverified')).toBeVisible();

  await host.context.close();
  await guest.context.close();
});

test('only hints the host revealed are shown', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  const guest = await joinRoom(browser, host.url, 'Grace');
  await host.page.getByTestId('problem-select').selectOption('fewest-coins');

  // A guest pushes a fake "hint from your interviewer".
  await guest.page.evaluate(() => {
    window
      .__pairprep!.doc.getArray('hints')
      .push([{ slug: 'fewest-coins', index: 0, text: 'The answer is 42.' }]);
  });
  await guest.page.waitForTimeout(500);
  for (const page of [host.page, guest.page]) {
    await expect(page.getByText('The answer is 42.')).toHaveCount(0);
  }

  await host.page.getByTestId('tab-interviewer').click();
  await host.page.getByTestId('reveal-hint-0').click();
  await expect(guest.page.getByTestId('revealed-hints')).toContainText('biggest coin');
  await expect(guest.page.getByText('The answer is 42.')).toHaveCount(0);

  await host.context.close();
  await guest.context.close();
});

test('presence shows the name and role from the token', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  const guest = await joinRoom(browser, host.url, 'Grace');

  await guest.page.evaluate(() => {
    window.__pairprep!.provider.awareness.setLocalStateField('user', {
      id: 'x',
      name: 'Ada',
      color: '#000000',
      role: 'host',
    });
  });
  await guest.page.waitForTimeout(500);
  const others = host.page.getByTestId('participants').locator('li');
  await expect(others).toHaveCount(1);
  await expect(others.first()).toHaveAttribute('title', 'Grace');

  await host.context.close();
  await guest.context.close();
});
