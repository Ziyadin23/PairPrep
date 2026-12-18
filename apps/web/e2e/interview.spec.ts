import { expect, type Page, test } from '@playwright/test';
import { createRoom, joinRoom, sharedText } from './helpers';

const SOLUTION = [
  '    stack = []',
  '    pairs = {")": "(", "]": "[", "}": "{"}',
  '    for ch in text:',
  '        if ch in "([{":',
  '            stack.append(ch)',
  '        elif not stack or stack.pop() != pairs[ch]:',
  '            return False',
  '    return not stack',
].join('\n');

/** Replaces the starter placeholder with a solution, through the shared document. */
async function fillSolution(page: Page) {
  await page.evaluate((solution) => {
    const text = window.__pairprep!.doc.getText('code');
    const placeholder = '    # Write your solution here\n    pass';
    const at = text.toString().indexOf(placeholder);
    text.delete(at, placeholder.length);
    text.insert(at, solution);
  }, SOLUTION);
}

test('pick a problem together and pass every hidden test', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  const guest = await joinRoom(browser, host.url, 'Grace');

  await host.page.getByTestId('problem-select').selectOption('bracket-balance');
  await expect(guest.page.getByTestId('problem-title')).toHaveText('Bracket Balance');

  await guest.page.getByTestId('language-select').selectOption('python');
  await guest.page.getByTestId('use-starter').click();
  await expect
    .poll(() => sharedText(host.page))
    .toContain('def bracket_balance(text: str) -> bool:');

  await fillSolution(guest.page);
  await guest.page.getByTestId('run-tests-button').click();

  for (const page of [host.page, guest.page]) {
    const summary = page.getByTestId('tests-summary');
    await expect(summary).toHaveText(/^(\d+) of \1 tests passed$/, { timeout: 60_000 });
  }
  await expect(host.page.getByTestId('test-case').first()).toHaveAttribute('data-passed', 'true');

  await host.context.close();
  await guest.context.close();
});

test('a wrong answer shows which example failed', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  await host.page.getByTestId('problem-select').selectOption('bracket-balance');
  await host.page.getByTestId('language-select').selectOption('python');
  await host.page.getByTestId('use-starter').click();
  await host.page.evaluate(() => {
    const text = window.__pairprep!.doc.getText('code');
    const placeholder = '    # Write your solution here\n    pass';
    const at = text.toString().indexOf(placeholder);
    text.delete(at, placeholder.length);
    text.insert(at, '    return True');
  });
  await host.page.getByTestId('run-tests-button').click();
  await expect(host.page.getByTestId('tests-summary')).not.toHaveText(/^(\d+) of \1 /, {
    timeout: 60_000,
  });
  await expect(host.page.getByTestId('case-detail')).toBeVisible();
  await expect(host.page.getByText('Example 2 input')).toBeVisible();
  await expect(host.page.getByTestId('case-diff')).toBeVisible();

  // Clicking another case pill updates the detail view.
  await host.page.getByTestId('test-case').first().locator('button').click();
  await expect(host.page.getByText('Example 1 input')).toBeVisible();
  await host.context.close();
});

test('loading an example into stdin and running shared custom tests', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  const guest = await joinRoom(browser, host.url, 'Grace');

  await host.page.getByTestId('problem-select').selectOption('bracket-balance');
  await host.page.getByTestId('load-stdin-0').click();
  await expect(host.page.getByTestId('stdin')).toHaveValue('"([]{})"');

  await host.page.getByTestId('language-select').selectOption('python');
  await host.page.evaluate(() => {
    const text = window.__pairprep!.doc.getText('code');
    text.delete(0, text.length);
    text.insert(0, 'print(int(input()) * 2)\n');
  });

  await host.page.getByTestId('custom-tests-tab').click();
  await host.page.getByTestId('add-custom-test').click();
  await host.page.getByTestId('custom-test-input-0').fill('21');
  await host.page.getByTestId('custom-test-expected-0').fill('42');

  // The custom test case syncs to the guest too.
  await guest.page.getByTestId('custom-tests-tab').click();
  await expect(guest.page.getByTestId('custom-test-input-0')).toHaveValue('21');

  await host.page.getByTestId('run-custom-tests').click();
  for (const page of [host.page, guest.page]) {
    await expect(page.getByTestId('tests-summary')).toHaveText('1 of 1 custom tests passed', {
      timeout: 30_000,
    });
  }

  await host.context.close();
  await guest.context.close();
});

test('mobile viewport drawers close on button or Escape and expose stdin tab', async ({
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await context.newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill('Ada');
  await page.getByRole('button', { name: 'Create room' }).click();
  await expect(page).toHaveURL(/\/r\/[A-Za-z0-9_-]{22}$/);
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-status', 'connected');

  // Open Problem drawer and close via the close button.
  await page.getByRole('button', { name: 'Problem' }).click();
  await expect(page.getByTestId('problem-panel')).toBeVisible();
  await page.getByTestId('close-problem-panel').click();
  await expect(page.getByTestId('problem-panel')).toHaveCount(0);

  // Re-open Problem drawer and close via Escape.
  await page.getByRole('button', { name: 'Problem' }).click();
  await expect(page.getByTestId('problem-panel')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('problem-panel')).toHaveCount(0);

  // Mobile bottom tab bar reveals stdin.
  await page.getByTestId('mobile-stdin-tab').click();
  await expect(page.getByTestId('stdin')).toBeVisible();

  await context.close();
});

test('chat messages reach everyone in the room', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  const guest = await joinRoom(browser, host.url, 'Grace');

  await guest.page.getByTestId('chat-input').fill('Can I use a hash map here?');
  await guest.page.getByTestId('chat-input').press('Enter');
  await expect(host.page.getByTestId('chat-messages')).toContainText('Can I use a hash map here?');
  await expect(host.page.getByTestId('chat-messages')).toContainText('Grace');

  await host.context.close();
  await guest.context.close();
});

test('the timer is shared', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  const guest = await joinRoom(browser, host.url, 'Grace');

  await expect(guest.page.getByTestId('timer-display')).toHaveText('45:00');
  await host.page.getByTestId('timer-toggle').click();
  await expect(guest.page.getByTestId('timer-toggle')).toHaveText('Pause');
  await expect(guest.page.getByTestId('timer-display')).not.toHaveText('45:00', { timeout: 5000 });

  await guest.page.getByTestId('timer-toggle').click();
  await expect(host.page.getByTestId('timer-toggle')).toHaveText('Resume');

  await host.context.close();
  await guest.context.close();
});

test('the timer shows the same time on browsers whose clocks differ', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  // The guest's clock is two minutes fast.
  const guest = await joinRoom(browser, host.url, 'Grace', { clockOffsetMs: 120_000 });
  const seconds = (text: string) => {
    const [m, s] = text.split(':').map(Number);
    return m! * 60 + s!;
  };

  await host.page.getByTestId('timer-toggle').click();
  await expect(guest.page.getByTestId('timer-toggle')).toHaveText('Pause');
  await guest.page.waitForTimeout(1500);
  const [hostLeft, guestLeft] = await Promise.all([
    host.page.getByTestId('timer-display').textContent(),
    guest.page.getByTestId('timer-display').textContent(),
  ]);
  expect(Math.abs(seconds(hostLeft!) - seconds(guestLeft!))).toBeLessThanOrEqual(2);

  await host.context.close();
  await guest.context.close();
});

test('interviewer mode: private notes and revealing hints', async ({ browser }) => {
  const host = await createRoom(browser, 'Ada');
  const guest = await joinRoom(browser, host.url, 'Grace');

  // Guests have no interviewer tools.
  await expect(guest.page.getByTestId('tab-interviewer')).toHaveCount(0);

  await host.page.getByTestId('problem-select').selectOption('fewest-coins');
  await host.page.getByTestId('tab-interviewer').click();
  await host.page.getByTestId('host-notes').fill('Asked about greedy first. Good catch on -1.');
  await expect(host.page.getByTestId('notes-status')).toHaveText('Saved');

  // Switching tabs before the autosave fires keeps the edit and still saves it.
  await host.page.getByTestId('host-notes').press('End');
  await host.page.getByTestId('host-notes').pressSequentially(' Fast.');
  await host.page.getByTestId('tab-chat').click();
  await host.page.getByTestId('tab-interviewer').click();
  await expect(host.page.getByTestId('host-notes')).toHaveValue(
    'Asked about greedy first. Good catch on -1. Fast.',
  );
  await expect(host.page.getByTestId('notes-status')).toHaveText('Saved');

  await expect(guest.page.getByTestId('revealed-hints')).toHaveCount(0);
  await host.page.getByTestId('reveal-hint-0').click();
  await expect(guest.page.getByTestId('revealed-hints')).toContainText('biggest coin');
  await expect(host.page.getByTestId('reveal-hint-0')).toBeDisabled();

  // Notes survive a reload; the guest never receives them.
  await host.page.reload();
  await host.page.getByTestId('tab-interviewer').click();
  await expect(host.page.getByTestId('host-notes')).toHaveValue(
    'Asked about greedy first. Good catch on -1. Fast.',
  );
  await expect(guest.page.getByText('Asked about greedy first')).toHaveCount(0);

  await host.context.close();
  await guest.context.close();
});
