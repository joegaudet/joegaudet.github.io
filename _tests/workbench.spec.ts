import { expect, test } from '@playwright/test';
import { tools } from './tools.mjs';

const PAGE = '/ember-workbench/';

test.describe('Ember Workbench page', () => {
  test('has a title, a hero and the suite pitch', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page).toHaveTitle(/Ember Workbench/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('bench');
    await expect(page.locator('#pitch')).toBeVisible();
  });

  test('shows one card for each tool, in its job group', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('[data-tool]')).toHaveCount(tools.length);
    for (const tool of tools) {
      const card = page.locator(`[data-tool="${tool.id}"]`);
      await expect(card).toBeVisible();
      await expect(card.getByRole('heading')).toHaveText(tool.name);
      await expect(card.locator(`xpath=ancestor::*[@data-group="${tool.group}"]`)).toHaveCount(1);
    }
  });

  test('loads a hero image for each card', async ({ page }) => {
    await page.goto(PAGE);
    for (const tool of tools) {
      const img = page.locator(`[data-tool="${tool.id}"] img.hero-img`);
      await img.scrollIntoViewIfNeeded();
      await expect(img).toHaveAttribute('alt', /.+/);
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => (el.complete ? el.naturalWidth : 0))).toBeGreaterThan(0);
    }
  });

  test('links each shipped tool to its docs, GitHub and npm with absolute URLs', async ({ page }) => {
    await page.goto(PAGE);
    for (const tool of tools) {
      const card = page.locator(`[data-tool="${tool.id}"]`);
      const hrefs = await card.locator('.card-links a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
      expect(hrefs).toEqual(Object.values(tool.links));
      for (const href of hrefs) expect(href).toMatch(/^https:\/\//);
      if (tool.status === 'bench') await expect(card.locator('.status')).toHaveText(/On the bench/);
      // A shipped tool has no "On the bench" status and no "Not released yet" note.
      if (tool.status === 'shipped') await expect(card.locator('.status, .card-note')).toHaveCount(0);
    }
  });

  test('draws only the tools on the bench as planned in the diagrams', async ({ page }) => {
    await page.goto(PAGE);
    for (const tool of tools) {
      const planned = page.locator(`.fit .planned[style*="--${tool.id})"]`);
      if (tool.status === 'shipped') await expect(planned).toHaveCount(0);
    }
  });

  test('tags the tools that work outside Ember', async ({ page }) => {
    await page.goto(PAGE);
    for (const tool of tools) {
      const tag = page.locator(`[data-tool="${tool.id}"] .tag-anywhere`);
      await expect(tag).toHaveCount(tool.anywhere ? 1 : 0);
    }
  });

  test('has a diagram, an install quickstart and an about section', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('#fit svg.fit:visible')).toHaveCount(1);
    await expect(page.locator('#install pre code')).toContainText('npm i');
    await expect(page.locator('#install button.copy')).toBeVisible();
    const about = page.locator('#about');
    await expect(about.locator('img')).toHaveAttribute('alt', 'Joe Gaudet');
    await expect(about.locator('a[href="https://joegaudet.com/"]').first()).toBeVisible();
  });

  test('toggles between light and dark and keeps the choice', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(PAGE);
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-theme-active', 'light');
    await page.locator('.theme-toggle').click();
    await expect(html).toHaveAttribute('data-theme-active', 'dark');
    await page.reload();
    await expect(html).toHaveAttribute('data-theme-active', 'dark');
  });

  for (const width of [320, 375]) {
    test(`has no horizontal scroll at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(PAGE);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  test('keeps every local link and asset inside its own folder, so it can move to its own domain', async ({ page }) => {
    await page.goto(PAGE);
    const refs = await page.evaluate(() =>
      [...document.querySelectorAll('[href], [src]')].map((el) => el.getAttribute('href') ?? el.getAttribute('src')!),
    );
    const here = new URL(page.url());
    const local = refs
      .filter((ref) => !ref.startsWith('#'))
      .map((ref) => new URL(ref, here))
      .filter((url) => url.origin === here.origin);
    expect(local.length).toBeGreaterThan(0);
    for (const url of local) expect(url.pathname, url.href).toMatch(/^\/ember-workbench\//);
  });

  test('fits the diagram and the brand to a phone without scroll', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto(PAGE);
    const figure = page.locator('.fit-figure');
    const inner = await figure.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(inner).toBeLessThanOrEqual(0);
    const brand = page.locator('.brand-link');
    const box = await brand.boundingBox();
    expect(box!.height).toBeLessThan(40);
  });

  test('has share metadata and JSON-LD for every tool', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://joegaudet.com/ember-workbench/images/og-image.png');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://joegaudet.com/ember-workbench/');
    const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent() ?? '{}');
    const names = ld.hasPart.map((p: { name: string }) => p.name);
    expect(names).toEqual(tools.map((t) => t.name));
    for (const part of ld.hasPart) expect(part['@type']).toBe('SoftwareSourceCode');
  });

  test('loads the analytics script', async ({ page }) => {
    await page.goto(PAGE);
    const script = page.locator('script[data-goatcounter]');
    await expect(script).toHaveCount(1);
    await expect(script).toHaveAttribute('src', /count\.v\d+\.js$/);
    await expect(script).toHaveAttribute('integrity', /^sha384-/);
  });
});

test.describe('homepage and sitemap', () => {
  test('the homepage banner does not load files from the workbench folder', async ({ page }) => {
    await page.goto('/');
    const src = await page.locator('.workbench-banner img').getAttribute('src');
    expect(src).not.toContain('ember-workbench/');
  });

  test('the homepage links to the workbench from the open source section', async ({ page }) => {
    await page.goto('/');
    const banner = page.locator('#projects').locator('xpath=..').getByRole('link', { name: /whole workbench/i });
    await expect(banner).toBeVisible();
    await expect(banner).toHaveAttribute('href', '/ember-workbench/');
  });

  test('the sitemap lists the workbench', async ({ request }) => {
    const res = await request.get('/sitemap.xml');
    expect(res.ok()).toBe(true);
    expect(await res.text()).toContain('<loc>https://joegaudet.com/ember-workbench/</loc>');
  });

  test('the sitemap lists the docs of each shipped tool', async ({ request }) => {
    const text = await (await request.get('/sitemap.xml')).text();
    for (const tool of tools.filter((t) => t.status === 'shipped')) expect(text).toContain(`<loc>${tool.links.docs}</loc>`);
  });

  test('the homepage has a project card for each shipped tool', async ({ page }) => {
    await page.goto('/');
    const hrefs = await page.locator('.projects .project h3 a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    for (const tool of tools.filter((t) => t.status === 'shipped')) expect(hrefs).toContain(new URL(tool.links.docs!).pathname);
  });
});
