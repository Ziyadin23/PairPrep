import { type Browser, expect, type Page } from '@playwright/test';

export async function createRoom(browser: Browser, name = 'Ada') {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/');
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Create room' }).click();
  await expect(page).toHaveURL(/\/r\/[A-Za-z0-9_-]{22}$/);
  await waitLive(page);
  return { context, page, url: page.url() };
}

export async function joinRoom(
  browser: Browser,
  url: string,
  name = 'Grace',
  options: { clockOffsetMs?: number } = {},
) {
  const context = await browser.newContext();
  if (options.clockOffsetMs) {
    // Simulates a computer whose clock is set wrong.
    await context.addInitScript((offset) => {
      const realNow = Date.now.bind(Date);
      Date.now = () => realNow() + offset;
    }, options.clockOffsetMs);
  }
  const page = await context.newPage();
  await page.goto(url);
  await page.getByLabel('Your display name').fill(name);
  await page.getByRole('button', { name: 'Join room' }).click();
  await waitLive(page);
  return { context, page };
}

export async function waitLive(page: Page) {
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-status', 'connected');
  await expect(page.locator('.monaco-editor')).toBeVisible();
}

/** The shared document text, read from the page's Yjs doc. */
export function sharedText(page: Page): Promise<string> {
  return page.evaluate(() => window.__pairprep!.doc.getText('code').toString());
}

export async function focusEditor(page: Page) {
  await page.locator('.monaco-editor .view-lines').click();
}
