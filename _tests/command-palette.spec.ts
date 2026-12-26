import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { injectPalette } from '../ember-workbench/middleware.js';
import { tools } from './tools.mjs';

// The command palette of the Workbench page (ember-workbench/command-palette/).
const PAGE = '/ember-workbench/';
const DESIGNS = ['list', 'preview', 'bench'] as const;

// The search control of the shared header (ember-workbench/footer/footer.mjs).
const headerSearch = (page: Page) => page.locator('.wb-header [data-workbench-search]');
const palette = (page: Page) => page.locator('dialog.cp');
const input = (page: Page) => page.getByRole('combobox', { name: 'Search the Workbench tools' });
const selected = (page: Page) => page.locator('dialog.cp [role="option"][aria-selected="true"]');

async function openWith(page: Page, design: string, query = '') {
  await page.goto(`${PAGE}?palette=${design}`);
  await headerSearch(page).click();
  await expect(palette(page)).toBeVisible();
  if (query) await input(page).fill(query);
}

test.describe('command palette', () => {
  test('the search button, Ctrl+K and "/" open it; Esc clears the query, then closes it', async ({ page }) => {
    await page.goto(PAGE);
    const trigger = headerSearch(page);
    await expect(trigger).toHaveAccessibleName('Search this site and the Workbench');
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

  test('the search of the footer opens it too, and the focus goes back there', async ({ page }) => {
    await page.goto(PAGE);
    const control = page.locator('.wb-footer [data-workbench-search]');
    await expect(control).toHaveAccessibleName('Search all the tools');
    await control.click();
    await expect(palette(page)).toBeVisible();
    await expect(input(page)).toBeFocused();
    await expect(page).toHaveURL(/\/ember-workbench\/$/);
    await page.keyboard.press('Escape');
    await expect(palette(page)).toBeHidden();
    await expect(control).toBeFocused();
  });

  // The page is dark in each theme and has no theme button.
  test('is dark, with no theme command, on a page with no theme button', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await openWith(page, 'list');
    await expect(palette(page)).toHaveAttribute('data-scheme', 'dark');
    await expect(page.locator('dialog.cp [role="option"]').filter({ hasText: /Change to the (dark|light) theme/ })).toHaveCount(0);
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
      await expect(headerSearch(page)).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.wb-menu > summary')).toBeInViewport({ ratio: 1 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});

// On a tool site, the middleware (ember-workbench/middleware.js) adds the palette to each page.
// These pages copy a tool site: a bar from BRAND.md, the rules of a CSS framework that changes
// dialogs, buttons and rem, and a late Ember guide header. The hub files come from the test server.
const TAGS =
  '<link rel="stylesheet" href="/ember-workbench/command-palette/page.css"><script type="module" src="/ember-workbench/command-palette/boot.js"></script>';
const HOSTILE = `
  :root { font-size: 25px; }
  body { margin: 0; font: 16px/1.5 sans-serif; }
  dialog { min-width: 100%; padding: 3rem; }
  [role='group'] { display: inline-flex; }
  button { padding: 0.75rem 1rem; font-size: 1rem; border-radius: 0; }
  input { border: 9px solid red; font-size: 2rem; height: 4rem; }
  .site-nav .container { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 12px; }
  .site-nav ul { display: flex; align-items: center; gap: 12px; list-style: none; margin: 0; padding: 0; }
  .site-nav button { padding: 4px 8px; font-size: 14px; }
  .spacer { height: 2400px; }
  .dark { background: #121212; color: #eee; }
`;

function toolPage({ ownKey = false, dark = false } = {}) {
  // A site that binds Ctrl+K itself, with no search that the palette replaces.
  const key = ownKey
    ? `<script>document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); window.siteSearch = (window.siteSearch || 0) + 1; }
      });</script>`
    : '';
  return injectPalette(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Dovetail</title><style>${HOSTILE}</style></head>
    <body class="${dark ? 'dark' : ''}">
      <nav class="site-nav"><div class="container"><a class="brand" href="/dovetail/">Dovetail</a>
        <ul><li><a href="/dovetail/guide/">Guide</a></li><li><a href="/dovetail/stories/">Stories</a></li>
        <li><a href="https://github.com/joegaudet/dovetail">GitHub</a></li>
        <li><button type="button" data-site-scheme-toggle>Dark mode</button></li></ul></div></nav>
      <main>
        <h1>Dovetail</h1><p>Real-time sync for Ember apps.</p>
        <h2 id="presence">Presence</h2><p>See who else has the document open.</p>
        <div class="spacer"></div>
        <section id="offline"><h2>Offline writes</h2>
          <p>Writes wait in a local queue while the tab is offline, and go to the server when the network comes back.</p></section>
      </main>${key}
    </body></html>`,
    TAGS,
  );
}

// An Ember guide (Kolay): the app draws its header after the load, with a search of its own.
function guidePage() {
  return injectPalette(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Dovetail guide</title></head><body>
      <div id="app"></div>
      <script>
        document.addEventListener('keydown', (e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); window.siteSearch = (window.siteSearch || 0) + 1; }
        });
        setTimeout(() => {
          document.querySelector('#app').innerHTML = '<header class="guide-header"><a href="/dovetail/">Dovetail</a>'
            + '<nav aria-label="Site"><a href="/dovetail/guide/">Guide</a>'
            + '<button class="guide-search" type="button">Search the guide</button></nav></header>'
            + '<main><h1 id="intro">Introduction <a href="#intro">#</a></h1><p>Start here.</p></main>';
        }, 300);
      </script></body></html>`,
    TAGS,
  );
}

async function serveTool(page: Page, opts: Parameters<typeof toolPage>[0] = {}) {
  await page.route(
    (url) => url.pathname.startsWith('/dovetail/'),
    (route) => {
      const { pathname } = new URL(route.request().url());
      const body = pathname === '/dovetail/' ? toolPage(opts) : pathname === '/dovetail/guide/' ? guidePage() : '<h1>A guide page</h1>';
      return route.fulfill({ contentType: 'text/html', body });
    },
  );
}

const toolInput = (page: Page) => page.getByRole('combobox', { name: 'Search Dovetail, its guide and the Workbench tools' });
const groupHeads = (page: Page) => page.locator('dialog.cp .cp-group-head');

test.describe('command palette on a tool site', () => {
  test('"offline" finds this page, then the guide, then the other tools', async ({ page }) => {
    await serveTool(page);
    await page.goto('/dovetail/?palette=list');
    const trigger = page.locator('.site-nav .cp-trigger');
    await expect(trigger).toHaveAccessibleName('Search the Workbench');
    await trigger.click();
    await expect(palette(page)).toBeVisible();
    await toolInput(page).fill('offline');
    await expect(groupHeads(page).first()).toHaveText('On this page');
    await expect(groupHeads(page)).toHaveText(['On this page', 'In the Dovetail guide', 'Other tools']);
    await expect(selected(page)).toContainText('Offline writes');
    // Dovetail is this site: it is not in the other tools.
    const others = page.locator('dialog.cp .cp-group', { has: page.locator('.cp-group-head', { hasText: 'Other tools' }) });
    await expect(others.getByRole('option', { name: /Dovetail/ })).toHaveCount(0);
    await expect(others.getByRole('option').first()).toBeVisible();
    await expect(page.locator('dialog.cp .cp-status')).toContainText('on this page');

    // Enter goes to the section: its address, and the heading in view and lit.
    await page.keyboard.press('Enter');
    await expect(palette(page)).toBeHidden();
    await expect(page).toHaveURL(/#offline$/);
    const heading = page.getByRole('heading', { name: 'Offline writes' });
    await expect(heading).toBeInViewport();
    await expect(heading).toHaveClass(/cp-flash-heading/);
  });

  test('a guide result opens its page in the guide', async ({ page }) => {
    await serveTool(page);
    await page.goto('/dovetail/?palette=list');
    await page.keyboard.press('Control+k');
    await toolInput(page).fill('offline queue');
    const guide = page.locator('dialog.cp .cp-group', { has: page.locator('.cp-group-head', { hasText: 'In the Dovetail guide' }) });
    await guide.getByRole('option').first().click();
    await expect(page).toHaveURL(/\/dovetail\/guide\/features\/offline-queue\.md#the-offline-queue-and-tabs$/);
  });

  for (const design of DESIGNS) {
    test(`${design}: the rules of the site do not change the palette`, async ({ page }) => {
      await serveTool(page);
      await page.goto(`/dovetail/?palette=${design}`);
      await page.locator('.site-nav .cp-trigger').click();
      await toolInput(page).fill('presence');
      await expect(selected(page)).toBeVisible();
      const box = await palette(page).evaluate((el) => {
        const input = el.querySelector('input')!;
        return {
          width: (el as HTMLElement).offsetWidth,
          font: parseFloat(getComputedStyle(input).fontSize),
          border: getComputedStyle(input).borderTopWidth,
        };
      });
      expect(box.width).toBeLessThanOrEqual(design === 'list' ? 680 : 1100);
      expect(box.font).toBeLessThanOrEqual(20);
      expect(box.border).not.toBe('9px');
    });
  }

  test('a command clicks the theme button of the site', async ({ page }) => {
    await serveTool(page);
    await page.goto('/dovetail/?palette=list');
    await page.evaluate(() =>
      document.querySelector('[data-site-scheme-toggle]')!.addEventListener('click', () => {
        document.documentElement.dataset.themeActive = 'dark';
      }),
    );
    await page.locator('.site-nav .cp-trigger').click();
    await toolInput(page).fill('dark');
    // The command matches better than the tools, so it goes first.
    await expect(selected(page)).toContainText('Change to the dark theme');
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-theme-active', 'dark');
    await expect(palette(page)).toBeVisible();
    await expect(palette(page)).toHaveAttribute('data-scheme', 'dark');
  });

  test('a dark site gets a dark palette', async ({ page }) => {
    await serveTool(page, { dark: true });
    await page.goto('/dovetail/');
    await page.locator('.site-nav .cp-trigger').click();
    await expect(palette(page)).toHaveAttribute('data-scheme', 'dark');
  });

  test('a site that binds Ctrl+K itself keeps it; the button still opens the palette', async ({ page }) => {
    await serveTool(page, { ownKey: true });
    await page.goto('/dovetail/');
    await expect(page.locator('.site-nav .cp-trigger')).toBeVisible();
    await page.keyboard.press('Control+k');
    expect(await page.evaluate(() => (window as any).siteSearch)).toBe(1);
    await expect(palette(page)).toBeHidden();
    await page.locator('.site-nav .cp-trigger').click();
    await expect(palette(page)).toBeVisible();
  });

  test('in an Ember guide, the button takes the place of its search, and Ctrl+K opens the palette', async ({ page }) => {
    await serveTool(page);
    await page.goto('/dovetail/guide/');
    const trigger = page.locator('header.guide-header .cp-trigger');
    await expect(trigger).toBeVisible();
    await expect(page.locator('.guide-search')).toBeHidden();
    await page.keyboard.press('Control+k');
    await expect(palette(page)).toBeVisible();
    expect(await page.evaluate(() => (window as any).siteSearch)).toBeUndefined();
  });

  test('a tool on the bench is found by the folder of its site, and its home command opens that site', async ({ page }) => {
    // The card of Biscuit links only to GitHub, so the palette knows the site by its folder: /biscuit/.
    await page.route(
      (url) => url.pathname.startsWith('/biscuit/'),
      (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: injectPalette(
            '<!doctype html><html><head><title>Biscuit</title></head><body><nav class="site-nav"><div class="container"><a class="brand" href="/biscuit/">Biscuit</a><ul><li><a href="/biscuit/guide/">Guide</a></li></ul></div></nav><main><h1>Biscuit</h1><h2 id="connectors">Connectors</h2><p>Typed tools for agents.</p></main></body></html>',
            TAGS,
          ),
        }),
    );
    await page.goto('/biscuit/?palette=list');
    await page.keyboard.press('Control+k');
    const box = page.getByRole('combobox', { name: 'Search Biscuit, its guide and the Workbench tools' });
    await expect(box).toBeVisible();
    await box.fill('home page');
    await expect(selected(page)).toContainText('Open the Biscuit home page');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/biscuit\/$/);
  });

  for (const width of [320, 375, 1280]) {
    test(`the bar of a tool site fits at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await serveTool(page);
      await page.goto('/dovetail/');
      const trigger = page.locator('.site-nav .cp-trigger');
      await expect(trigger).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const overflow = await page.evaluate(() => {
        const bar = document.querySelector('.site-nav .container')!;
        const edge = bar.getBoundingClientRect().right;
        const items = [...bar.querySelectorAll('li')].filter((li) => getComputedStyle(li).display !== 'none');
        return Math.max(document.documentElement.scrollWidth - innerWidth, ...items.map((li) => li.getBoundingClientRect().right - edge));
      });
      expect(overflow).toBeLessThanOrEqual(1);
      if (width >= 1100) await expect(trigger).toContainText('Search');
    });
  }
});

// Works on: the hosts of the tools (ember-workbench/works-on/works-on.js), and the panels of a rack.
test.describe('command palette: Works on', () => {
  let TOOLS: Record<string, { site: string; entries: { host: string; package: string }[] }>;
  test.beforeAll(async () => {
    ({ TOOLS } = await import('../ember-workbench/works-on/works-on.js'));
  });
  const toolsWith = (host: string) => Object.keys(TOOLS).filter((id) => TOOLS[id].entries.some((e) => e.host === host));
  const group = (page: Page, name: string) =>
    page.locator('dialog.cp [role="group"]', { has: page.locator('.cp-group-head, .cp-shelf-label', { hasText: name }) });

  for (const design of DESIGNS) {
    test(`${design}: "rails" gives the Rails host row first, and the tools with a Rails package next`, async ({ page }) => {
      await openWith(page, design, 'rails');
      const n = toolsWith('rails').length;
      const hosts = page.getByRole('group', { name: 'Works on' });
      await expect(hosts.getByRole('option').first()).toContainText('Rails');
      await expect(hosts.getByRole('option').first()).toContainText(`${n} ${n === 1 ? 'tool has' : 'tools have'} a package for it`);
      await expect(selected(page)).toContainText('Rails');
      if (design !== 'bench') {
        const names = await group(page, 'Tool').getByRole('option').locator('.cp-name').allTextContents();
        const want = toolsWith('rails').map((id) => tools.find((t) => t.id === id)!.name).sort();
        expect(names.slice(0, n).sort()).toEqual(want);
      }
    });
  }

  test('Enter on a host row applies the filter of the Workbench page', async ({ page }) => {
    await openWith(page, 'list', 'ror');
    await expect(selected(page)).toContainText('Rails');
    await page.keyboard.press('Enter');
    await expect(palette(page)).toBeHidden();
    await expect(page).toHaveURL(/\?(palette=list&)?on=rails#libraries$/);
    const shown = await page.locator('article.card[data-tool]:visible').evaluateAll((cards) => cards.map((c) => c.getAttribute('data-tool')));
    expect(shown.sort()).toEqual(toolsWith('rails').sort());
  });

  test('the actions of a tool open the panel of the host of the query', async ({ page }) => {
    const id = toolsWith('rails')[0];
    const name = tools.find((t) => t.id === id)!.name;
    await openWith(page, 'list', 'rails');
    await page.locator('dialog.cp [role="option"]', { hasText: name }).first().hover();
    await page.keyboard.press('Tab');
    const action = page.locator('.cp-action', { hasText: 'Open the Rails panel' });
    await expect(action).toBeVisible();
    await expect(action).toContainText(TOOLS[id].entries.find((e) => e.host === 'rails')!.package);
  });

  test('on a tool site, a hidden panel of the rack is a section of the page, and Enter opens it', async ({ page }) => {
    const { renderRack } = await import('../ember-workbench/works-on/works-on.mjs');
    const hostsFile = JSON.parse(readFileSync(new URL('../ember-workbench/works-on/hosts.json', import.meta.url), 'utf8'));
    const entry = (host: string) => ({ host, package: `pkg-${host}`, registry: 'npm', version: '1.0.0', path: `packages/${host}`, install: `npm i pkg-${host}`, note: `The ${host} adapter.` });
    const rack = renderRack(
      { tool: 'dovetail', name: 'Dovetail', repo: 'https://github.com/joegaudet/dovetail', shelves: [{ label: 'Servers', entries: [entry('rails'), entry('node')] }, { label: 'Hosted', entries: [entry('hocuspocus')] }], targets: [] },
      hostsFile,
      { gems: '/ember-workbench/images/hosts/' },
    );
    await page.route(
      (url) => url.pathname === '/dovetail/',
      (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: injectPalette(
            `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Dovetail</title>
            <link rel="stylesheet" href="/ember-workbench/works-on/rack.css"></head>
            <body><nav class="site-nav"><a href="/dovetail/">Dovetail</a></nav><main><h1>Dovetail</h1>
            <div style="height: 1600px"></div>
            <section id="servers"><h2>Servers</h2>${rack}</section><div style="height: 1600px"></div></main>
            <script src="/ember-workbench/works-on/rack.js" defer></script></body></html>`,
            TAGS,
          ),
        }),
    );
    await page.goto('/dovetail/?palette=list');
    await expect(page.locator('#servers-hocuspocus')).toBeHidden();
    await page.keyboard.press('Control+k');
    await toolInput(page).fill('hocuspocus');
    const onPage = group(page, 'On this page');
    await expect(onPage.getByRole('option').first()).toContainText('Works on › Hocuspocus');
    await onPage.getByRole('option').first().click();
    await expect(palette(page)).toBeHidden();
    await expect(page).toHaveURL(/#servers-hocuspocus$/);
    await expect(page.locator('#servers-hocuspocus')).toBeVisible();
    await expect(page.locator('#servers-hocuspocus')).toBeInViewport();
    await expect(page.locator('.wo-gem[data-host="hocuspocus"]')).toHaveAttribute('aria-current', 'true');
  });
});
