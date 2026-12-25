import { expect, test } from '@playwright/test';

test('create a room, then a second person joins by link', async ({ browser }) => {
  const host = await browser.newContext();
  const hostPage = await host.newPage();
  await hostPage.goto('/');
  await hostPage.getByLabel('Your name').fill('Ada');
  await hostPage.getByLabel('Room name (optional)').fill('Mock interview');
  await hostPage.getByRole('button', { name: 'Create room' }).click();

  await expect(hostPage).toHaveURL(/\/r\/[A-Za-z0-9_-]{22}$/);
  await expect(hostPage.getByTestId('room-name')).toHaveText('Mock interview');
  await expect(hostPage.getByTestId('my-name')).toHaveText('Ada');
  await expect(hostPage.getByText('host', { exact: true })).toBeVisible();
  const roomUrl = hostPage.url();

  // A guest in a fresh browser opens the link and is asked for a name.
  const guest = await browser.newContext();
  const guestPage = await guest.newPage();
  await guestPage.goto('/');
  await guestPage.getByLabel('Got a link from someone? Paste it here.').fill(roomUrl);
  await guestPage.getByRole('button', { name: 'Join room' }).click();
  await expect(guestPage.getByRole('heading', { name: 'Mock interview' })).toBeVisible();
  await guestPage.getByLabel('Your display name').fill('Grace');
  await guestPage.getByRole('button', { name: 'Join room' }).click();
  await expect(guestPage.getByTestId('my-name')).toHaveText('Grace');
  await expect(guestPage.getByText('host', { exact: true })).toHaveCount(0);

  await host.close();
  await guest.close();
});

test('an unknown room shows a helpful message', async ({ page }) => {
  await page.goto('/r/AAAAAAAAAAAAAAAAAAAAAA');
  await expect(page.getByRole('heading', { name: 'This room does not exist' })).toBeVisible();
});

test('a malformed link is rejected on the landing page', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Got a link from someone? Paste it here.').fill('not a link');
  await page.getByRole('button', { name: 'Join room' }).click();
  await expect(page.getByText('That does not look like a PairPrep room link.')).toBeVisible();
});

test('copying an invite link on localhost explains that it only works on this computer', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByLabel('Your name').fill('Ada');
  await page.getByRole('button', { name: 'Create room' }).click();
  await expect(page).toHaveURL(/\/r\/[A-Za-z0-9_-]{22}$/);

  await page.getByTestId('copy-invite-link').click();
  const note = page.getByTestId('invite-link-note');
  await expect(note).toBeVisible();
  await expect(note).toContainText('This link only works on this computer.');
});

test('the landing page lists rooms opened in this browser', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Create a room' })).toBeVisible();
  await expect(page.getByText('Your recent rooms')).toHaveCount(0);

  await page.getByLabel('Your name').fill('Ada');
  await page.getByLabel('Room name (optional)').fill('Friday practice');
  await page.getByRole('button', { name: 'Create room' }).click();
  await expect(page.getByTestId('room-name')).toHaveText('Friday practice');
  const roomUrl = page.url();

  // Going back from the landing page keeps the host role.
  await page.goto('/');
  await page.getByRole('link', { name: 'Friday practice' }).click();
  await expect(page).toHaveURL(roomUrl);
  await expect(page.getByText('host', { exact: true })).toBeVisible();

  await page.goto('/');
  await page.getByRole('button', { name: 'Remove Friday practice from this list' }).press('Enter');
  await expect(page.getByText('The list is empty.')).toBeVisible();
  // Keyboard users stay where they were instead of jumping to the top of the page.
  await expect(page.getByRole('region', { name: 'Your recent rooms' })).toBeFocused();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Create a room' })).toBeVisible();
  await expect(page.getByText('Your recent rooms')).toHaveCount(0);
});

test('a long room name does not widen the landing page on a phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
  const page = await context.newPage();
  await page.goto('/');
  await page.evaluate(() =>
    localStorage.setItem(
      'pairprep:recent',
      JSON.stringify([
        { id: 'A'.repeat(22), name: 'Long room name '.repeat(5), openedAt: Date.now() },
      ]),
    ),
  );
  await page.reload();
  await expect(page.getByText('Your recent rooms')).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  await context.close();
});
