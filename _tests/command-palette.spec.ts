import { expect, test, type Page } from '@playwright/test';
import { tools } from './tools.mjs';

// The command palette of the Workbench page (ember-workbench/command-palette/).
const PAGE = '/ember-workbench/';
const DESIGNS = ['list', 'preview', 'bench'] as const;

const palette = (page: Page) => page.locator('dialog.cp');
const input = (page: Page) => page.getByRole('combobox', { name: 'Search the Workbench tools' });
const selected = (page: Page) => page.locator('dialog.cp [role="option"][aria-selected="true"]');

async function openWith(page: Page, design: string, query = '') {
  await page.goto(`${PAGE}?palette=${design}`);
  await page.locator('.cp-trigger').click();
  await expect(palette(page)).toBeVisible();
  if (query) await input(page).fill(query);
}

test.describe('command palette', () => {
  test('the search button, Ctrl+K and "/" open it; Esc clears the query, then closes it', async ({ page }) => {
    await page.goto(PAGE);
    const trigger = page.locator('.cp-trigger');
    await expect(trigger).toHaveAccessibleName('Search the tools');
    await trigger.click();
    await expect(palette(page)).toBeVisible();
    await expect(input(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(palette(page)).toBeHidden();
    await expect(trigger).toBeFocused();

    await page.keyboard.press('Control+k');
    await expect(palette(page)).toBeVisible();
    await page.keyboard.type('forms');
    await page.keyboard.press('Escape');
    await expect(input(page)).toHaveValue('');
    await expect(palette(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(palette(page)).toBeHidden();

    await page.locator('body').press('/');
    await expect(palette(page)).toBeVisible();
  });

  for (const design of DESIGNS) {
    test(`${design}: "realtime" selects Dovetail and lights what it provides`, async ({ page }) => {
      await openWith(page, design, 'realtime');
      await expect(palette(page)).toHaveAttribute('data-design', design);
      await expect(selected(page)).toContainText('Dovetail');
      // The value that matches is marked in the colour of the tool.
      const lit = design === 'preview' ? page.locator('.cp-preview .cp-chip.is-hit') : selected(page).locator('mark');
      await expect(lit.first()).toContainText('Real-time');
      await expect(page.locator('.cp-status')).toHaveText(/tools match/);
    });

    test(`${design}: shows each tool with no query`, async ({ page }) => {
      await openWith(page, design);
      const toolOptions = page.locator('dialog.cp [role="option"]').filter({ hasNot: page.locator('.cp-glyph') });
      await expect(toolOptions).toHaveCount(tools.length);
      for (const tool of tools)
        await expect(page.locator('dialog.cp [role="option"]').filter({ hasText: tool.name }).first()).toBeVisible();
    });
  }

  test('bench: the tools that do not match stay on the shelf, dim, and are not options', async ({ page }) => {
    await openWith(page, 'bench', 'maps');
    await expect(page.locator('.cp-tile.is-lit')).not.toHaveCount(0);
    await expect(page.locator('.cp-tile.is-dim')).not.toHaveCount(0);
    await expect(page.locator('.cp-tile')).toHaveCount(tools.length);
    await expect(page.locator('.cp-tile.is-dim[role="option"]')).toHaveCount(0);
    await expect(selected(page)).toContainText('Meridian');
  });

  test('bench: the arrow keys move on the shelves', async ({ page }) => {
    await openWith(page, 'bench');
    await expect(selected(page)).toContainText('Joinery');
    await page.keyboard.press('ArrowRight');
    await expect(selected(page)).toContainText('Formwright');
    await page.keyboard.press('ArrowDown');
    const below = await selected(page).boundingBox();
    const first = await page.locator('.cp-tile', { hasText: 'Formwright' }).boundingBox();
    expect(below!.y).toBeGreaterThan(first!.y + first!.height / 2);
  });

  test('Enter opens the site of the selected tool', async ({ page }) => {
    await page.route('https://ember-workbench.dev/dovetail/', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>Dovetail</title>' }),
    );
    await openWith(page, 'list', 'realtime');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('https://ember-workbench.dev/dovetail/');
  });

  test('Tab shows the actions of a tool; the install action copies its command', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openWith(page, 'list', 'dovetail');
    await page.keyboard.press('Tab');
    await expect(page.locator('.cp-step')).toBeVisible();
    await expect(page.locator('.cp-step')).toContainText('Dovetail');
    await expect(page.locator('.cp-action')).toContainText([
      'Open Dovetail',
      'Read the guide',
      'See the stories',
      'Open the code on GitHub',
      'See the package on npm',
      'Copy the install command',
      'Show the card on this page',
    ]);
    await page.keyboard.type('install');
    await expect(selected(page)).toContainText('Copy the install command');
    await page.keyboard.press('Enter');
    await expect(page.locator('.cp-status')).toContainText('Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('npm i @dovetail-ts/core @dovetail-ts/ember');
    // Esc goes back to the tools, with the tool still selected.
    await page.keyboard.press('Escape');
    await expect(page.locator('.cp-step')).toBeHidden();
    await expect(selected(page)).toContainText('Dovetail');
  });

  test('"Show the card on this page" closes the palette and goes to the card', async ({ page }) => {
    await openWith(page, 'preview', 'scribe');
    await page.keyboard.press('Tab');
    await page.keyboard.type('card');
    await page.keyboard.press('Enter');
    await expect(palette(page)).toBeHidden();
    await expect(page).toHaveURL(/#scribe$/);
    await expect(page.locator('#scribe')).toBeInViewport();
  });

  test('a command changes the theme', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await openWith(page, 'list', 'dark');
    // The command matches better than the tools, so it goes first.
    await expect(selected(page)).toContainText('Change to the dark theme');
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-theme-active', 'dark');
    await expect(palette(page)).toBeVisible();
  });

  test('the footer changes the design, and the choice stays after a reload', async ({ page }) => {
    await openWith(page, 'list');
    await page.getByRole('radio', { name: 'Bench' }).click();
    await expect(palette(page)).toHaveAttribute('data-design', 'bench');
    await page.goto(PAGE);
    await page.keyboard.press('Control+k');
    await expect(palette(page)).toHaveAttribute('data-design', 'bench');
  });

  test('?q= opens the palette with a query', async ({ page }) => {
    await page.goto(`${PAGE}?q=feature%20flags`);
    await expect(palette(page)).toBeVisible();
    await expect(input(page)).toHaveValue('feature flags');
    await expect(selected(page)).toContainText('Benchdog');
  });

  test('says so when no tool matches', async ({ page }) => {
    await openWith(page, 'list', 'zzzz');
    await expect(page.locator('.cp-empty')).toContainText('No tool matches');
    await expect(page.locator('.cp-status')).toHaveText('No tool matches');
  });

  for (const design of DESIGNS) {
    test(`${design}: fills a phone, with no scroll to the side`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 800 });
      await openWith(page, design, 'sync');
      // The layout width: the open animation scales the box for a moment.
      expect(await palette(page).evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(375);
      const overflow = await palette(page).evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      await expect(selected(page)).toBeVisible();
    });
  }

  for (const width of [320, 375]) {
    test(`the search button is in the bar at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(PAGE);
      await expect(page.locator('.cp-trigger')).toBeVisible();
      await expect(page.locator('.theme-toggle')).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});
