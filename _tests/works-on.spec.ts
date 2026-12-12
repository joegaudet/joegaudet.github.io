import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { renderRack } from '../ember-workbench/works-on/works-on.mjs';

// The Works on rack (ember-workbench/works-on/) in a page of a tool site. The page is a fixture:
// page.route serves it, the kit CSS and script, and the host gems. Its stylesheet has the nav
// rules of Pico, because a Pico site styles the nav of the rack.
const kit = new URL('../ember-workbench/works-on/', import.meta.url).pathname;
const images = new URL('../ember-workbench/images/hosts/', import.meta.url).pathname;
const hosts = JSON.parse(readFileSync(`${kit}hosts.json`, 'utf8'));
const ORIGIN = 'http://rack.test';

const entry = (host: string, version: string | null = '1.0.0') => ({
  host,
  package: `pkg-${host}`,
  registry: 'npm',
  version,
  path: `packages/${host}`,
  install: `npm install pkg-${host}`,
  note: `The package for ${host}.`,
});

const rack = renderRack(
  {
    tool: 'fixture',
    name: 'Fixture',
    repo: 'https://github.com/joegaudet/fixture',
    accent: ['#4338ca', '#818cf8'],
    shelves: [
      {
        label: 'Command servers',
        entries: ['rails', 'django', 'fastapi', 'express', 'fastify', 'hono', 'nextjs'].map((h) => entry(h)).concat(entry('laravel', null)),
      },
      {
        label: 'Stores and telemetry',
        entries: ['elasticsearch', 'otel', 'efcore', 'opa']
          .map((h) => entry(h))
          // A long command, as a scoped npm package and its peer have.
          .map((e) => (e.host === 'otel' ? { ...e, install: 'pnpm add @fixture-ts/authz @fixture-ts/identity-supabase-adapter' } : e)),
      },
    ],
    targets: [],
  },
  hosts,
  { gems: '/images/hosts/' },
);

// The root font sizes and the nav rules of Pico 2.0.6 (MIT), as a Pico site has them.
const PICO_NAV = `
html { font-size: 100%; }
@media (min-width: 576px) { html { font-size: 106.25%; } }
@media (min-width: 768px) { html { font-size: 112.5%; } }
@media (min-width: 1024px) { html { font-size: 118.75%; } }
@media (min-width: 1280px) { html { font-size: 125%; } }
@media (min-width: 1536px) { html { font-size: 131.25%; } }
:where(nav li)::before { float: left; content: "\\200B"; }
nav, nav ul { display: flex; }
nav { justify-content: space-between; overflow: visible; }
nav ol, nav ul { align-items: center; margin-bottom: 0; padding: 0; list-style: none; }
nav ol:first-of-type, nav ul:first-of-type { margin-left: -1rem; }
nav ol:last-of-type, nav ul:last-of-type { margin-right: -1rem; }
nav li { display: inline-block; margin: 0; padding: 1rem 1rem; }
nav li :where(a, [role=link]) { display: inline-block; margin: -.5rem -.75rem; padding: .5rem .75rem; border-radius: .25rem; }`;

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Fixture</title>
<style>body { margin: 0; font: 16px/1.5 system-ui, sans-serif; } main { max-width: 1200px; margin: 0 auto; padding: 0 16px; } ${PICO_NAV}</style>
<link rel="stylesheet" href="/workbench-works-on.css"></head>
<body><main><section id="servers"><h2>Servers</h2>${rack}</section><p style="height: 150vh">The rest of the page.</p></main>
<script src="/workbench-works-on.js" defer></script></body></html>`;

async function serve(page: Page) {
  await page.route(`${ORIGIN}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: PAGE });
    if (path === '/workbench-works-on.css') return route.fulfill({ path: `${kit}rack.css`, contentType: 'text/css' });
    if (path === '/workbench-works-on.js') return route.fulfill({ path: `${kit}rack.js`, contentType: 'text/javascript' });
    const gem = /^\/images\/hosts\/([a-z0-9-]+\.svg)$/.exec(path);
    if (gem) return route.fulfill({ path: `${images}${gem[1]}`, contentType: 'image/svg+xml' });
    return route.fulfill({ status: 404 });
  });
}

const gem = (page: Page, name: string | RegExp) => page.getByRole('navigation', { name: 'The hosts of Fixture' }).getByRole('link', { name });
const panel = (page: Page, host: string) => page.locator(`#servers-${host}`);

// Each gem keeps its name inside its own box, and no word of a name breaks over two lines.
async function expectNamesInside(page: Page) {
  const over = await page.locator('.wo-gem').evaluateAll((gems) =>
    gems.filter((g) => g.scrollWidth > g.clientWidth + 1).map((g) => g.textContent),
  );
  expect(over).toEqual([]);
  const broken = await page.locator('.wo-name').evaluateAll((names) =>
    names.flatMap((name) => {
      const text = name.firstChild!;
      const words = [...text.textContent!.matchAll(/\S+/g)];
      return words
        .filter((w) => {
          const range = document.createRange();
          range.setStart(text, w.index!);
          range.setEnd(text, w.index! + w[0].length);
          return range.getClientRects().length > 1;
        })
        .map((w) => w[0]);
    }),
  );
  expect(broken).toEqual([]);
}

test.describe('Works on rack', () => {
  test.beforeEach(async ({ page }) => serve(page));

  test('a gem opens its panel and sets the address, with no scroll beside the rack', async ({ page }) => {
    await page.goto(`${ORIGIN}/`);
    await expect(panel(page, 'rails')).toBeVisible();
    await expect(gem(page, 'Rails')).toHaveAttribute('aria-current', 'true');
    const y = await page.evaluate(() => scrollY);

    await gem(page, 'Django').click();
    await expect(panel(page, 'django')).toBeVisible();
    await expect(panel(page, 'rails')).toBeHidden();
    await expect(gem(page, 'Django')).toHaveAttribute('aria-current', 'true');
    await expect(gem(page, 'Rails')).toHaveAttribute('aria-current', 'false');
    await expect(page).toHaveURL(`${ORIGIN}/#servers-django`);
    expect(await page.evaluate(() => scrollY)).toBe(y);
  });

  test('the rack fills its column under the nav rules of the host page', async ({ page }) => {
    await page.goto(`${ORIGIN}/`);
    const rackBox = await page.locator('.wo-rack').boundingBox();
    const gemsBox = await page.locator('.wo-gems').first().boundingBox();
    expect(rackBox && gemsBox).toBeTruthy();
    // 20px of padding on each side, and no negative margin.
    expect(Math.round(gemsBox!.width)).toBe(Math.round(rackBox!.width) - 42);
    expect(gemsBox!.x).toBeGreaterThanOrEqual(rackBox!.x);
    const rails = await gem(page, 'Rails').boundingBox();
    const fastapi = await gem(page, 'FastAPI').boundingBox();
    expect(rails!.y).toBe(fastapi!.y);
    await expectNamesInside(page);
  });

  test('the address opens a panel, also after the page loads', async ({ page }) => {
    await page.goto(`${ORIGIN}/#servers-hono`);
    await expect(panel(page, 'hono')).toBeVisible();
    await expect(panel(page, 'rails')).toBeHidden();
    await expect(gem(page, 'Hono')).toHaveAttribute('aria-current', 'true');
    await page.evaluate(() => (location.hash = '#servers-otel'));
    await expect(panel(page, 'otel')).toBeVisible();
    await expect(panel(page, 'hono')).toBeHidden();
  });

  test('a host that is not released shows the Next release badge', async ({ page }) => {
    await page.goto(`${ORIGIN}/`);
    await expect(gem(page, /^Laravel\s*, Next release$/)).toBeVisible();
    await gem(page, /^Laravel\s*, Next release$/).click();
    await expect(panel(page, 'laravel').getByText('Next release')).toBeVisible();
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 667 } });

    test('a gem brings its panel into view', async ({ page }) => {
      await page.goto(`${ORIGIN}/`);
      await expectNamesInside(page);
      await expect(panel(page, 'django').locator('.wo-panel-head')).not.toBeInViewport();
      await gem(page, 'Django').click();
      await expect(panel(page, 'django').locator('.wo-panel-head')).toBeInViewport({ ratio: 1 });
    });

    test('a long install command wraps inside its box, with no scroll area', async ({ page }) => {
      await page.goto(`${ORIGIN}/#servers-otel`);
      const code = panel(page, 'otel').locator('.wo-install code');
      await expect(code).toBeVisible();
      const { scroll, client, right, boxRight } = await code.evaluate((node) => ({
        scroll: node.scrollWidth,
        client: node.clientWidth,
        right: node.getBoundingClientRect().right,
        boxRight: node.parentElement!.getBoundingClientRect().right,
      }));
      expect(scroll).toBeLessThanOrEqual(client);
      expect(right).toBeLessThanOrEqual(boxRight);
    });

    test('the address of a panel heading opens that panel (a search index links the heading)', async ({ page }) => {
      await page.goto(`${ORIGIN}/#servers-hono-title`);
      await expect(panel(page, 'hono')).toBeVisible();
      await expect(gem(page, 'Hono')).toHaveAttribute('aria-current', 'true');
    });

    test('a link to a host shows its panel', async ({ page }) => {
      await page.goto(`${ORIGIN}/#servers-fastify`);
      await expect(panel(page, 'fastify').locator('.wo-panel-head')).toBeInViewport({ ratio: 1 });
      await page.evaluate(() => scrollTo(0, 0));
      await page.evaluate(() => (location.hash = '#servers-express'));
      await expect(panel(page, 'express').locator('.wo-panel-head')).toBeInViewport({ ratio: 1 });
    });
  });
});

test.describe('Works on rack with no script', () => {
  test.use({ javaScriptEnabled: false });
  test.beforeEach(async ({ page }) => serve(page));

  test('the first panel shows, and the address shows another', async ({ page }) => {
    await page.goto(`${ORIGIN}/`);
    await expect(panel(page, 'rails')).toBeVisible();
    await expect(panel(page, 'django')).toBeHidden();
    await page.goto(`${ORIGIN}/#servers-django`);
    await expect(panel(page, 'django')).toBeVisible();
    await expect(panel(page, 'rails')).toBeHidden();
  });
});
