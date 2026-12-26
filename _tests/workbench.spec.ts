import { expect, test } from '@playwright/test';
import { tools } from './tools.mjs';

const PAGE = '/ember-workbench/';
// The Workbench has its own domain. A workflow publishes the folder there (see the README).
const SITE = 'https://ember-workbench.dev/';

// Visible text and text for screen readers and search: the body without code, plus the
// alt, title and aria-label attributes, the SVG titles, and the description metadata.
const readableText = () => {
  const body = document.body.cloneNode(true) as HTMLElement;
  body.querySelectorAll('pre, code, script, style').forEach((el) => el.remove());
  const attrs = [...document.querySelectorAll('[alt], [title], [aria-label]')].flatMap((el) =>
    ['alt', 'title', 'aria-label'].map((name) => el.getAttribute(name) ?? ''),
  );
  const meta = [...document.querySelectorAll('meta[name="description"], meta[property^="og:"], meta[name^="twitter:"]')].map(
    (el) => el.getAttribute('content') ?? '',
  );
  return [document.title, body.textContent ?? '', ...attrs, ...meta].join('\n');
};

// A tool name in lowercase, as a word of its own. A name in a URL, a package name or an id
// (after "/", "@", "." or "-") is not a display name, so it does not count.
const lowercaseNames = (text: string) =>
  tools.flatMap((tool) => {
    const word = tool.name.toLowerCase().replaceAll(' ', '[- ]');
    const found = text.match(new RegExp(`(?<![\\w@/.-])${word}(?![\\w/-])`, 'g')) ?? [];
    return found.map((match) => `${tool.name}: "${match}"`);
  });

test.describe('Ember Workbench page', () => {
  test('has a title, a hero and the suite pitch', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page).toHaveTitle(/Ember Workbench/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'The parts of an Ember app, already made to fit',
    );
    await expect(page.locator('#pitch')).toBeVisible();
  });

  // BRAND.md, section 3.
  test('is dark in each theme, with a headline in the ink colour', async ({ page }) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto(PAGE);
      await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(27, 28, 30)');
      await expect(page.locator('h1')).toHaveCSS('color', 'rgb(237, 237, 238)');
      await expect(page.locator('h1')).toHaveCSS('background-image', 'none');
    }
    await expect(page.locator('.theme-toggle')).toHaveCount(0);
  });

  for (const path of [PAGE, `${PAGE}status/`]) {
    test(`${path} has no label in capitals and no text heavier than 600`, async ({ page }) => {
      await page.goto(path);
      const found = await page.evaluate(() =>
        [...document.querySelectorAll('body *')]
          .filter((el) => [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim()))
          .filter((el) => !el.matches('script, style'))
          .filter((el) => {
            const style = getComputedStyle(el);
            return style.textTransform === 'uppercase' || Number(style.fontWeight) > 600;
          })
          .map((el) => `${el.tagName}.${el.getAttribute('class') ?? ''}: ${el.textContent?.trim().slice(0, 40)}`),
      );
      expect(found).toEqual([]);
    });
  }

  test('the status page has the shared header and footer, its links lead to the Workbench page, and it does not scroll to the side', async ({ page }) => {
    for (const width of [320, 390, 1024]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`${PAGE}status/`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), String(width)).toBeLessThanOrEqual(0);
    }
    await expect(page.locator('.wb-header .wb-home')).toHaveAttribute('href', '../');
    await expect(page.locator('.wb-header .wb-nav a').first()).toHaveAttribute('href', `${SITE}#tools`);
    await expect(page.locator('.wb-footer .wb-tools a')).toHaveCount(tools.length);
    await page.locator('.wb-header [data-workbench-search]').click();
    await expect(page.locator('dialog.cp')).toBeVisible();
  });

  test('shows one row for each tool, with its kind, and a library in its job group', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('[data-tool]')).toHaveCount(tools.length);
    for (const tool of tools) {
      const card = page.locator(`#tools article.card[data-tool="${tool.id}"]`);
      await expect(card).toBeVisible();
      await expect(card.getByRole('heading')).toHaveText(tool.name);
      await expect(card.getByRole('heading').getByRole('link'), tool.id).toHaveAttribute('href', /^https:\/\/ember-workbench\.dev\/[a-z-]+\/$/);
      await expect(card.locator('.card-line'), tool.id).toHaveText(/\S/);
      await expect(card, tool.id).toHaveAttribute('data-kind', tool.kind);
      const group = card.locator('xpath=ancestor::*[@data-group]');
      if (tool.kind === 'library') await expect(card.locator(`xpath=ancestor::*[@data-group="${tool.group}"]`), tool.id).toHaveCount(1);
      else await expect(group, tool.id).toHaveCount(0);
    }
  });

  test('shows a version for each released tool with a package, and the status of the others', async ({ page }) => {
    await page.goto(PAGE);
    for (const tool of tools) {
      const card = page.locator(`[data-tool="${tool.id}"]`);
      const version = tool.status === 'shipped' && !tool.preview && tool.links.npm;
      await expect(card.locator('.version'), tool.id).toHaveCount(version ? 1 : 0);
      if (version) await expect(card.locator('.version'), tool.id).toHaveText(/^\d+\.\d+\.\d+$/);
    }
  });

  test('names each tool one time in the layers, with its gem and a link to its site', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('#fit h3')).toHaveText([
      'Outside the app',
      'AI agents',
      'Components',
      'Behaviour and values',
      'Documents and sync',
      'First request and rules',
      'App and backend',
      'Every layer',
    ]);
    await expect(page.locator('#fit li a')).toHaveCount(tools.length);
    for (const tool of tools) {
      const link = page.locator('#fit li a', { has: page.locator(`img[src="images/logos/${tool.id}.svg"]`) });
      await expect(link.locator('b'), tool.id).toHaveText(tool.name);
      const site = await page.locator(`#${tool.id} h4 a`).getAttribute('href');
      await expect(link, tool.id).toHaveAttribute('href', site!);
      await expect(link.locator('img'), tool.id).toHaveAttribute('alt', '');
    }
  });

  test('keeps #tools and #libraries at the list of the tools, so old links still land', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('#tools #libraries [data-tool]')).toHaveCount(tools.length);
    for (const id of ['pitch', 'fit', 'apps', 'tooling', 'install', 'about']) await expect(page.locator(`section#${id}`), id).toHaveCount(1);
  });

  test('has the sections in the header and in the menu of a phone, and two actions', async ({ page }) => {
    await page.goto(PAGE);
    const links = ['Tools', 'Apps', 'Install', 'GitHub'];
    await expect(page.locator('.wb-header .wb-nav a')).toHaveText(links);
    await expect(page.locator('.wb-page .actions a')).toHaveText(['Find a tool', 'Install']);
    await expect(page.locator('.wb-page .actions a').first()).toHaveAttribute('href', '#tools');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('.wb-header .wb-nav')).toBeHidden();
    await page.locator('.wb-menu > summary').click();
    await expect(page.locator('.wb-menu nav a')).toHaveText(links);
    await page.locator('.wb-menu nav a', { hasText: 'Install' }).click();
    await expect(page.locator('#install-title')).toBeInViewport();
  });

  test('gives the command palette a picture of each tool', async ({ page, request }) => {
    await page.goto(PAGE);
    for (const tool of tools) {
      const src = await page.locator(`[data-tool="${tool.id}"]`).getAttribute('data-image');
      expect((await request.get(`${PAGE}${src}`)).ok(), tool.id).toBe(true);
    }
  });

  test('links each shipped tool to its docs, GitHub and npm with absolute URLs', async ({ page }) => {
    await page.goto(PAGE);
    for (const tool of tools) {
      const card = page.locator(`[data-tool="${tool.id}"]`);
      const hrefs = await card.locator('.card-links a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
      expect(hrefs).toEqual(Object.values(tool.links));
      for (const href of hrefs) expect(href).toMatch(/^https:\/\//);
      if (tool.status === 'bench') await expect(card.locator('.status')).toHaveText('Not released yet');
      // A shipped tool has no "Not released yet" status and no note.
      if (tool.status === 'shipped') await expect(card.locator('.status, .card-note')).toHaveCount(0);
    }
  });

  test('shows a Preview badge on the tools in preview, and on no other tool', async ({ page }) => {
    await page.goto(PAGE);
    for (const tool of tools) {
      const badge = page.locator(`[data-tool="${tool.id}"] .preview`);
      await expect(badge).toHaveCount(tool.preview ? 1 : 0);
      if (tool.preview) await expect(badge).toHaveText('Preview');
    }
  });

  test('tags the tools that work outside Ember', async ({ page }) => {
    await page.goto(PAGE);
    for (const tool of tools) {
      const tag = page.locator(`[data-tool="${tool.id}"] .tag-anywhere`);
      await expect(tag).toHaveCount(tool.anywhere ? 1 : 0);
    }
  });

  test('has a chart, an install quickstart and an about section', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('#code').getByRole('img', { name: /Statechart/ })).toBeVisible();
    await expect(page.locator('#install pre code').first()).toContainText('npm i');
    await expect(page.locator('#install button.copy')).toHaveCount(3);
    const about = page.locator('#about');
    await expect(about.locator('img')).toHaveAttribute('alt', 'Joe Gaudet');
    await expect(about.locator('a[href="https://joegaudet.com/"]').first()).toBeVisible();
  });

  test('has an install block for the libraries and one for the apps and tooling, and each Copy button copies its own block', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(PAGE);
    const libraries = page.locator('#install-libraries');
    const others = page.locator('#install-apps');
    await expect(libraries).toContainText('npm i @ember-formwright/ember');
    for (const text of ['@benchdog-ts', '@jig-ts/cli', '@skillsaw/cli']) await expect(libraries).not.toContainText(text);
    for (const text of ['npm i @benchdog-ts/ember', 'npx @jig-ts/cli init', 'npx @skillsaw/cli install', 'Lumberyard', 'Till']) {
      await expect(others).toContainText(text);
    }
    for (const [tab, id, has, hasNot] of [
      ['Libraries', '#install-libraries', '@dovetail-ts/core', '@skillsaw/cli'],
      ['Apps and tooling', '#install-apps', '@skillsaw/cli', '@dovetail-ts/core'],
    ]) {
      await page.locator('#install').getByRole('button', { name: tab }).click();
      await expect(page.locator('#install pre:visible')).toHaveCount(1);
      await expect(page.locator(id)).toBeVisible();
      await page.locator(`#install button.copy[data-copy="${id}"]`).click();
      const text = await page.evaluate(() => navigator.clipboard.readText());
      expect(text, id).toContain(has);
      expect(text, id).not.toContain(hasNot);
      expect(text, id).not.toMatch(/^#/m);
    }
  });

  test('has a copy block with the copy command of each shipped library, and its Copy button copies the commands', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(PAGE);
    const block = page.locator('#install-copy');
    const libraries = tools.filter((tool) => tool.kind === 'library');
    // Each library has a `copy`. A library with no copy CLI (Ledger) has `copy: null`, so a missing
    // command is never an accident.
    expect(libraries.filter((tool) => tool.copy !== null && !tool.copy).map((tool) => tool.id)).toEqual([]);
    for (const tool of libraries.filter((tool) => tool.copy !== null)) {
      if (tool.status === 'shipped') await expect(block, tool.id).toContainText(tool.copy);
      else await expect(block, tool.id).not.toContainText(tool.copy);
    }
    await page.locator('#install').getByRole('button', { name: 'Copy the source' }).click();
    await page.locator('#install button.copy[data-copy="#install-copy"]').click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).not.toMatch(/^#/m);
    for (const line of text.split('\n')) expect(line).toMatch(/^npx (?:@[\w.-]+\/)?[\w.-]+ add [a-z@][\w@/.-]*$/);
  });

  for (const width of [320, 375, 390, 768, 1024, 1440]) {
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

  test('keeps the name of the Workbench on one line on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto(PAGE);
    const name = page.locator('.wb-header .wb-home span');
    await expect(name).toBeInViewport({ ratio: 1 });
    expect((await name.boundingBox())!.height).toBeLessThan(40);
  });

  test('writes each tool name with an uppercase first letter', async ({ page }) => {
    for (const tool of tools) expect(tool.name[0], tool.id).toMatch(/[A-Z]/);
    await page.goto(PAGE);
    expect(lowercaseNames(await page.evaluate(readableText))).toEqual([]);
  });

  test('has Millwork codegen in the text and the links of its row', async ({ page }) => {
    await page.goto(PAGE);
    const card = page.locator('[data-tool="millwork"]');
    await expect(card).toContainText('from OpenAPI, JSON:API or GraphQL');
    await expect(card.getByRole('link', { name: 'Codegen' })).toHaveAttribute('href', 'https://ember-workbench.dev/millwork/codegen/');
  });

  test('shows Skillsaw as skills for each phase of the work, from the plan to the rollout', async ({ page }) => {
    await page.goto(PAGE);
    const card = page.locator('[data-tool="skillsaw"]');
    for (const step of ['plan the feature', 'tickets', 'test first', 'review', 'walkthroughs', 'roll it out']) {
      await expect(card, step).toContainText(step);
    }
    const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent() ?? '{}');
    const skillsaw = ld.hasPart.find((p: { name: string }) => p.name === 'Skillsaw');
    expect(skillsaw.description).toContain('each phase of the work');
    expect(await page.evaluate(readableText)).not.toContain('plans, decisions, reviews and walkthroughs');
  });

  test('has share metadata and JSON-LD for every tool', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', `${SITE}images/og-image.png`);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', SITE);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', SITE);
    const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent() ?? '{}');
    const names = ld.hasPart.map((p: { name: string }) => p.name);
    expect(names).toEqual(tools.map((t) => t.name));
    for (const part of ld.hasPart) expect(part['@type']).toBe('SoftwareSourceCode');
    tools.forEach((tool, i) => {
      const part = ld.hasPart[i];
      if (tool.status === 'shipped') {
        // The move to ember-workbench.dev goes one tool at a time (ember-workbench/_src/sites.mjs).
        expect(part.url, tool.id).toMatch(/^https:\/\/(joegaudet\.com|ember-workbench\.dev)\//);
        expect(part.license, tool.id).toBe('https://opensource.org/licenses/MIT');
        expect(part.creativeWorkStatus, tool.id).toBeUndefined();
      } else {
        expect(part.url, tool.id).toBeUndefined();
        expect(part.creativeWorkStatus, tool.id).toBe('In development');
      }
    });
  });

  test('loads the analytics script', async ({ page }) => {
    await page.goto(PAGE);
    const script = page.locator('script[data-goatcounter]');
    await expect(script).toHaveCount(1);
    await expect(script).toHaveAttribute('src', /count\.v\d+\.js$/);
    await expect(script).toHaveAttribute('integrity', /^sha384-/);
  });
});

test.describe('Ember Workbench knowledge base', () => {
  // ember-workbench/_tree/workbench-tree.mjs writes this page with `build --public`.
  const KB = `${PAGE}knowledge-base/`;

  test('the Workbench page links to the knowledge base from the footer', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator(`.wb-footer a[href="${SITE}knowledge-base/"]`)).toHaveText('Knowledge base');
  });

  test('has a row for each tool, and crumbs back to the Workbench', async ({ page }) => {
    await page.goto(KB);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${SITE}knowledge-base/`);
    const crumbs = page.locator('nav.sk-crumbs');
    await expect(crumbs.locator('a')).toHaveAttribute('href', '../');
    await expect(crumbs.locator('[aria-current="page"]')).toHaveText('Knowledge base');
    for (const tool of tools) await expect(page.locator(`#tools #t-${tool.id} > h3`), tool.id).toHaveText(tool.name);
  });

  test('links each page with an absolute URL, so the page works on its own domain', async ({ page }) => {
    await page.goto(KB);
    const hrefs = await page.locator('a[href]').evaluateAll((els) => els.map((el) => el.getAttribute('href')!));
    expect(hrefs.length).toBeGreaterThan(tools.length);
    const bad = hrefs.filter((href) => !/^(https:\/\/|#|\.\.\/$)/.test(href));
    expect(bad).toEqual([]);
    // the documents of each project pane, and of the tree in the side column (base.js of skillsaw draws it)
    const pages = page.locator('.kb-pane .kb-row[data-kind] li > a, nav.toc .sk-doc > a');
    expect(await pages.count()).toBeGreaterThan(0);
    for (const href of await pages.evaluateAll((els) => els.map((el) => el.getAttribute('href')!)))
      expect(href).toMatch(/^https:\/\/((joegaudet\.com|ember-workbench\.dev)\/[\w-]+\/|claude\.ai\/)/);
  });

  test('shows one pane at a time, and the side column opens the pane of a project', async ({ page }) => {
    await page.goto(KB);
    await expect(page.locator('.kb-pane:visible')).toHaveCount(1);
    await expect(page.locator('#tools')).toBeVisible();
    const project = page.locator('nav.toc a.sk-project-link[href^="#p-"]').first();
    const href = (await project.getAttribute('href'))!;
    await project.click();
    await expect(page.locator(href)).toBeVisible();
    await expect(page.locator('#tools')).toBeHidden();
  });

  test('is in the sitemap of the Workbench domain', async ({ request }) => {
    const sitemap = await (await request.get(`${PAGE}sitemap.xml`)).text();
    expect(sitemap).toContain(`<loc>${SITE}knowledge-base/</loc>`);
  });

  // The search palette (ember-workbench/_tree/palette.js) and its files in knowledge-base/search/.
  test.describe('search palette', () => {
    const palette = (page) => page.locator('dialog.wbp');
    const options = (page) => page.locator('dialog.wbp [role="option"]');

    test('the search button and Ctrl+K open it; Esc clears the query, then closes it', async ({ page }) => {
      await page.goto(KB);
      const trigger = page.locator('.sk-top .wbp-trigger');
      await expect(trigger).toHaveAccessibleName('Search the knowledge base');
      await trigger.click();
      await expect(palette(page)).toBeVisible();
      await expect(page.getByRole('combobox', { name: 'Search the knowledge base' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(palette(page)).toBeHidden();
      await expect(trigger).toBeFocused();
      await page.keyboard.press('Control+k');
      await expect(palette(page)).toBeVisible();
      await page.keyboard.type('codec');
      await page.keyboard.press('Escape');
      await expect(page.locator('.wbp-input')).toHaveValue('');
      await expect(palette(page)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(palette(page)).toBeHidden();
      await page.keyboard.press('/');
      await expect(palette(page)).toBeVisible();
    });

    test('full text search finds the sections of the pages, with links to their anchors', async ({ page }) => {
      await page.goto(KB);
      await page.keyboard.press('Control+k');
      await page.locator('.wbp-mode[data-mode="text"]').click();
      await page.locator('.wbp-input').fill('codec');
      await expect(options(page).first()).toBeVisible();
      await expect(page.locator('.wbp-status')).toHaveText(/^\d+ pages? · /);
      await expect(options(page).first().locator('mark').first()).toBeVisible();
      for (const href of await options(page).evaluateAll((els) => els.map((el) => el.getAttribute('href'))))
        expect(href).toMatch(/^https:\/\/(joegaudet\.com|ember-workbench\.dev)\/[\w-]+\/.+/);
      await expect(options(page).first()).toHaveAttribute('aria-selected', 'true');
      await page.keyboard.press('ArrowDown');
      await expect(options(page).nth(1)).toHaveAttribute('aria-selected', 'true');
      const active = await page.locator('.wbp-input').getAttribute('aria-activedescendant');
      expect(active).toBe(await options(page).nth(1).getAttribute('id'));
    });

    test('hybrid search loads the vector model and marks the hits that are near in meaning', async ({ page }) => {
      await page.goto(KB);
      await page.keyboard.press('Control+k');
      await page.locator('.wbp-mode[data-mode="hybrid"]').click();
      await page.locator('.wbp-input').fill('what happens when the server goes down');
      await page.waitForFunction(() => (window as any).WorkbenchPalette.model.state === 'ready');
      await expect(page.locator('.wbp-tag.is-vector').first()).toBeVisible();
      await page.locator('.wbp-mode[data-mode="vector"]').click();
      await expect(options(page).first().locator('.wbp-tag.is-vector')).toHaveText(/^≈ 0\.\d\d$/);
    });

    test('@ suggests the tools, and a filter keeps the pages of one tool', async ({ page }) => {
      await page.goto(KB);
      await page.keyboard.press('Control+k');
      await page.keyboard.type('@mill');
      await expect(options(page).first()).toContainText('@millwork');
      await page.keyboard.press('Enter');
      await expect(page.locator('.wbp-input')).toHaveValue('@millwork ');
      await page.keyboard.type('codec');
      await expect(page.locator('.wbp-page').first()).toBeVisible();
      for (const name of await page.locator('.wbp-page .wbp-project').allTextContents()) expect(name).toBe('Millwork');
    });

    test('a command opens a pane of the page', async ({ page }) => {
      await page.goto(KB);
      await page.keyboard.press('Control+k');
      await page.keyboard.type("what's new");
      await expect(options(page).first()).toContainText("What's new");
      await page.keyboard.press('Enter');
      await expect(palette(page)).toBeHidden();
      await expect(page.locator('#whats-new')).toBeVisible();
    });

    test('with no search files, it searches the titles of the pages in the side column', async ({ page }) => {
      await page.route('**/knowledge-base/search/**', (route) => route.abort());
      await page.goto(KB);
      await page.keyboard.press('Control+k');
      await page.keyboard.type('plan');
      await expect(page.locator('.wbp-status')).toContainText('Titles only');
      await expect(options(page).first()).toBeVisible();
      await expect(page.locator('.wbp-mode[data-mode="vector"]')).toBeDisabled();
    });

    test('the search files are on the site, and the page names each one with its hash', async ({ page, request }) => {
      await page.goto(KB);
      const conf = await page.evaluate(() => (window as any).WB_SEARCH);
      for (const key of ['index', 'vectors', 'model']) {
        expect(conf[key]).toMatch(/^search\/[\w.]+\?v=[0-9a-f]{12}$/);
        expect((await request.get(`${KB}${conf[key]}`)).ok(), key).toBe(true);
      }
      const index = await (await request.get(`${KB}${conf.index}`)).json();
      expect(index.chunks.length).toBe(conf.sections);
      for (const doc of index.docs) expect(doc.u).toMatch(/^https:\/\//);
    });
  });
});

test.describe('homepage and sitemap', () => {
  test('the homepage banner does not load files from the workbench folder', async ({ page }) => {
    await page.goto('/');
    const src = await page.locator('.workbench-banner img').getAttribute('src');
    expect(src).not.toContain('ember-workbench/');
  });

  test('the homepage links to the workbench on its own domain from the open source section', async ({ page }) => {
    await page.goto('/');
    const banner = page.locator('#projects').locator('xpath=..').getByRole('link', { name: /whole workbench/i });
    await expect(banner).toBeVisible();
    await expect(banner).toHaveAttribute('href', SITE);
  });

  test('the sitemap does not list the workbench, because it has its own domain', async ({ request }) => {
    const res = await request.get('/sitemap.xml');
    expect(res.ok()).toBe(true);
    expect(await res.text()).not.toContain('ember-workbench');
  });

  test('the workbench folder has robots.txt and the sitemap for its own domain, and no CNAME', async ({ request }) => {
    // Vercel serves ember-workbench.dev. A CNAME would let GitHub Pages ask for the domain again.
    expect((await request.get(`${PAGE}CNAME`)).status()).toBe(404);
    expect(await (await request.get(`${PAGE}robots.txt`)).text()).toContain(`Sitemap: ${SITE}sitemap.xml`);
    const sitemap = await (await request.get(`${PAGE}sitemap.xml`)).text();
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toContain(SITE);
    for (const loc of locs) expect(loc.startsWith(SITE), loc).toBe(true);
  });

  test('the sitemap lists the docs of each shipped tool', async ({ request }) => {
    // A sitemap lists only its own host. The tools moved to ember-workbench.dev, so its sitemap
    // lists them, and the joegaudet.com sitemap does not.
    const hub = await (await request.get(`${PAGE}sitemap.xml`)).text();
    const home = await (await request.get('/sitemap.xml')).text();
    for (const tool of tools.filter((t) => t.status === 'shipped')) {
      expect(hub).toContain(`<loc>${tool.links.docs}</loc>`);
      expect(home).not.toContain(`<loc>${tool.links.docs}</loc>`);
    }
  });

  test('the homepage has a project card for each shipped tool', async ({ page }) => {
    await page.goto('/');
    const hrefs = await page.locator('.projects .project h3 a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    for (const tool of tools.filter((t) => t.status === 'shipped')) expect(hrefs).toContain(tool.links.docs);
  });
  test('the homepage and the Workbench show Lattice in the template form', async ({ page }) => {
    await page.goto('/');
    const code = page.locator('.projects .project.lattice pre code');
    await expect(code).toContainText('<LatticeGrid @data={{orders}}');
    await expect(code).toContainText('<g.Column');
    await expect(code).not.toContainText('constructTable');
    await page.goto(PAGE);
    await expect(page.locator('[data-tool="ember-lattice"]')).toContainText('Declare the columns in the template');
  });

  for (const path of ['/', '/cv.html', '/readme.html']) {
    test(`${path} writes each tool name with an uppercase first letter`, async ({ page }) => {
      await page.goto(path);
      expect(lowercaseNames(await page.evaluate(readableText))).toEqual([]);
    });
  }

  test('the homepage and the sitemap do not link to a tool on the bench', async ({ page, request }) => {
    const sitemap = await (await request.get('/sitemap.xml')).text();
    await page.goto('/');
    const hrefs = await page.locator('.projects .project a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    for (const tool of tools.filter((t) => t.status === 'bench')) {
      expect(sitemap).not.toContain(`joegaudet.com/${tool.id}/`);
      expect(hrefs.filter((href) => href?.includes(`/${tool.id}/`))).toEqual([]);
    }
  });
});

// The Works on rows and the filter (ember-workbench/works-on/). The data is
// works-on.js, which collect.mjs writes from the works-on file of each tool.
test.describe('Works on', () => {
  let HOSTS: Record<string, { name: string; kind: string; language: string | null; aliases: string[] }>;
  let TOOLS: Record<string, { site: string; entries: { host: string; package: string; version: string | null; shelf: number }[] }>;
  test.beforeAll(async () => {
    ({ HOSTS, TOOLS } = await import('../ember-workbench/works-on/works-on.js'));
  });
  const toolsWith = (host: string) => Object.keys(TOOLS).filter((id) => TOOLS[id].entries.some((e) => e.host === host));
  const shownCards = (page) => page.locator('article.card[data-tool]:visible');
  const ids = async (page) => (await shownCards(page).evaluateAll((cards) => cards.map((c) => c.getAttribute('data-tool')))).sort();

  test('gives each tool with a works-on file a row of host gems, with at most six in view', async ({ page }) => {
    await page.goto(PAGE);
    expect(Object.keys(TOOLS).length).toBeGreaterThan(0);
    for (const tool of tools) {
      const row = page.locator(`#${tool.id} .wo-card`);
      if (!TOOLS[tool.id]) {
        await expect(row, tool.id).toHaveCount(0);
        continue;
      }
      await expect(row.getByRole('list', { name: 'Works on' }), tool.id).toBeVisible();
      const inView = await row.locator('li:visible').count();
      expect(inView, tool.id).toBe(Math.min(6, TOOLS[tool.id].entries.filter((e) => e.shelf === 0).length));
      await expect(row.locator('.wo-card-more'), tool.id).toHaveAttribute('href', `${TOOLS[tool.id].site}#servers`);
      for (const img of await row.locator('li:visible img').all()) expect(await img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
    }
  });

  test('filters the cards by host, and keeps the host in the address', async ({ page }) => {
    await page.goto(PAGE);
    const all = await ids(page);
    const filter = page.getByRole('group', { name: 'Has a package for' });
    await expect(filter).toBeVisible();
    const rails = filter.getByRole('button', { name: /^Rails \d+ tools$/ });
    await rails.click();
    await expect(rails).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/\?on=rails$/);
    expect(await ids(page)).toEqual(toolsWith('rails').sort());
    const n = toolsWith('rails').length;
    await expect(page.locator('#tools').getByRole('status')).toHaveText(`${n} ${n === 1 ? 'tool has' : 'tools have'} a package for Rails`);
    for (const id of toolsWith('rails')) {
      const entry = TOOLS[id].entries.find((e) => e.host === 'rails')!;
      const pkg = page.locator(`#${id} .wo-pkg`);
      await expect(pkg, id).toContainText(entry.package);
      await expect(pkg.getByRole('link', { name: 'the Rails panel' }), id).toHaveAttribute('href', `${TOOLS[id].site}#servers-rails`);
    }
    await page.locator('#tools').getByRole('button', { name: 'Clear all filters' }).click();
    await expect(page).not.toHaveURL(/on=/);
    expect(await ids(page)).toEqual(all);
    await expect(page.locator('.wo-pkg:visible')).toHaveCount(0);
  });

  test('applies ?on= when the page loads, and says "Next release" for a package that is not out', async ({ page }) => {
    await page.goto(`${PAGE}?on=laravel`);
    expect(await ids(page)).toEqual(toolsWith('laravel').sort());
    for (const id of toolsWith('laravel')) {
      const entry = TOOLS[id].entries.find((e) => e.host === 'laravel')!;
      const pkg = page.locator(`#${id} .wo-pkg`);
      if (entry.version) await expect(pkg, id).toContainText(`v${entry.version.replace(/^v/, '')}`);
      else await expect(pkg, id).toContainText('Next release');
    }
  });

  test('shows the package for a host from a hidden shelf when the filter is on it', async ({ page }) => {
    const [id, entry] = Object.entries(TOOLS)
      .flatMap(([id, t]) => t.entries.filter((e) => e.shelf > 0).map((e) => [id, e] as const))
      .find(([, e]) => toolsWith(e.host).length > 0)!;
    await page.goto(`${PAGE}?on=${entry.host}`);
    await expect(page.locator(`#${id} .wo-card li[data-host="${entry.host}"]`)).toHaveAttribute('hidden');
    await expect(page.locator(`#${id} .wo-pkg code`)).toHaveText(entry.package);
    await expect(page.locator(`#${id} .wo-pkg`)).toBeVisible();
  });

  test('leaves the filter off for an unknown host', async ({ page }) => {
    const all = (await page.goto(PAGE), await ids(page));
    await page.goto(`${PAGE}?on=nothing`);
    expect(await ids(page)).toEqual(all);
    await expect(page.locator('[data-on][aria-pressed="true"]')).toHaveCount(0);
    await expect(page.locator('#tools').getByRole('status')).toHaveText(`All ${tools.length} tools`);
  });

  test('applies the filter that the command palette sends', async ({ page }) => {
    await page.goto(PAGE);
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('workbench:works-on', { detail: { on: 'django' } })));
    await expect(page).toHaveURL(/\?on=django#libraries$/);
    expect(await ids(page)).toEqual(toolsWith('django').sort());
  });
});

// The order desk, the filters of the tools and the tabs (ember-workbench/page.js, works-on/filter.js).
test.describe('Workbench controls', () => {
  const NINE = ['scribe', 'ember-joinery', 'ember-lattice', 'spline', 'dovetail', 'switchyard', 'meridian', 'ember-formwright', 'foreman'];
  const name = (id: string) => tools.find((t) => t.id === id)!.name;
  const box = (page) => page.locator('#tools');
  const status = (page) => box(page).getByRole('status');
  const ids = async (page) =>
    (await page.locator('article.card[data-tool]:visible').evaluateAll((cards) => cards.map((c) => c.getAttribute('data-tool')))).sort();

  test.describe('the tags of the order desk', () => {
    test.use({ viewport: { width: 1440, height: 1000 } });

    test('each of the nine tags puts the light on its part and names its tool', async ({ page }) => {
      await page.goto(PAGE);
      const desk = page.getByRole('group', { name: 'The parts of the order desk' });
      const light = page.locator('.desk .spot');
      const note = page.locator('.desk-note').getByRole('status');
      await expect(desk.getByRole('button')).toHaveText(NINE.map(name));
      await expect(light).toBeHidden();
      await expect(note).toHaveText('Select a tag to find its part.');
      const places = new Set<string>();
      for (const id of NINE) {
        const tag = desk.getByRole('button', { name: name(id) });
        await tag.click();
        await expect(tag).toHaveAttribute('aria-pressed', 'true');
        await expect(desk.locator('[aria-pressed="true"]')).toHaveCount(1);
        await expect(light).toBeVisible();
        const [left, top, width, height] = (await tag.getAttribute('data-box'))!.split(' ');
        await expect(light).toHaveCSS('left', `${left}px`);
        await expect(light).toHaveCSS('top', `${top}px`);
        await expect(light).toHaveCSS('width', `${width}px`);
        await expect(light).toHaveCSS('height', `${height}px`);
        places.add([left, top, width, height].join());
        await expect(note).toContainText(`${name(id)} makes this part.`);
        await expect(note.getByRole('link', { name: `See ${name(id)}` })).toHaveAttribute('href', /^https:\/\/ember-workbench\.dev\//);
      }
      expect(places.size).toBe(NINE.length);
    });

    test('works from the keyboard; a second press or "Show the whole app" puts the light out', async ({ page }) => {
      await page.goto(PAGE);
      const tag = page.locator('.desk-tag[data-part="meridian"]');
      const light = page.locator('.desk .spot');
      await tag.focus();
      await page.keyboard.press('Enter');
      await expect(light).toBeVisible();
      await page.keyboard.press('Space');
      await expect(light).toBeHidden();
      await expect(tag).toHaveAttribute('aria-pressed', 'false');
      await tag.click();
      await page.getByRole('button', { name: 'Show the whole app' }).click();
      await expect(light).toBeHidden();
      await expect(tag).toBeFocused();
      await expect(page.locator('.desk-note')).toContainText('Select a tag to find its part.');
    });
  });

  test('the filters combine, and the count agrees with the rows', async ({ page }) => {
    await page.goto(PAGE);
    await expect(status(page)).toHaveText(`All ${tools.length} tools`);
    const press = (label: string | RegExp) => box(page).getByRole('button', { name: label }).click();
    for (const [label, kind] of [['Libraries', 'library'], ['Apps', 'app'], ['Tooling', 'tooling']] as const) {
      const of = tools.filter((t) => t.kind === kind);
      await press(new RegExp(`^${label} ${of.length} tools$`));
      expect(await ids(page)).toEqual(of.map((t) => t.id).sort());
      await expect(status(page)).toHaveText(new RegExp(`^${of.length} `));
    }
    // Kind, then Released, then Works without Ember, then a text: each one takes rows away.
    const pass = [(t) => t.kind === 'library', (t) => t.status === 'shipped', (t) => Boolean(t.anywhere)];
    await press(/^Libraries/);
    await press('Released');
    expect(await ids(page)).toEqual(tools.filter((t) => pass[0](t) && pass[1](t)).map((t) => t.id).sort());
    await press('Works without Ember');
    const left = tools.filter((t) => pass.every((p) => p(t))).map((t) => t.id).sort();
    expect(await ids(page)).toEqual(left);
    await expect(status(page)).toHaveText(`${left.length} libraries`);
    await box(page).getByRole('searchbox', { name: 'Filter the tools' }).fill('test');
    expect(await ids(page)).toEqual(['harnessed']);
    await expect(status(page)).toHaveText('1 library matches “test”');
    // Each filter goes on its own too.
    await press('Released');
    await press('Works without Ember');
    await expect(box(page).locator('[data-only][aria-pressed="true"]')).toHaveCount(0);
    await press('Clear all filters');
    await expect(status(page)).toHaveText(`All ${tools.length} tools`);
    await expect(box(page).getByRole('button', { name: 'Clear all filters' })).toBeHidden();
    expect((await ids(page)).length).toBe(tools.length);
  });

  test('a host and a text together: one count, and the package of the host', async ({ page }) => {
    await page.goto(`${PAGE}?on=rails`);
    await box(page).getByRole('searchbox').fill('search palette');
    expect(await ids(page)).toEqual(['scribe']);
    await expect(status(page)).toHaveText('1 tool has a package for Rails and matches “search palette”');
    await expect(page.locator('#scribe .wo-pkg code')).toHaveText('scribe-rails');
  });

  test('says so when no tool matches, and "Clear all filters" shows all the tools again', async ({ page }) => {
    await page.goto(PAGE);
    await box(page).getByRole('button', { name: /^Go / }).click();
    await box(page).getByRole('searchbox').fill('maps');
    expect(await ids(page)).toEqual([]);
    await expect(status(page)).toHaveText('No tool matches');
    const empty = box(page).locator('.cat-none');
    await expect(empty.getByRole('heading', { name: 'No tool matches' })).toBeVisible();
    await empty.getByRole('button', { name: 'Clear all filters' }).click();
    await expect(empty).toBeHidden();
    await expect(box(page).getByRole('searchbox')).toHaveValue('');
    await expect(box(page).getByRole('searchbox')).toBeFocused();
    await expect(page).not.toHaveURL(/on=/);
    expect((await ids(page)).length).toBe(tools.length);
  });

  test('a link to a tool shows its row, also when a filter hides it', async ({ page }) => {
    await page.goto(PAGE);
    await box(page).getByRole('button', { name: /^Apps/ }).click();
    await expect(page.locator('#dovetail')).toBeHidden();
    await page.evaluate(() => (location.hash = '#dovetail'));
    await expect(page.locator('#dovetail')).toBeInViewport();
  });

  test('the docs, GitHub and npm links of a row take the focus, and show then', async ({ page }) => {
    await page.goto(PAGE);
    const links = page.locator('#dovetail .card-links');
    await expect(links).toHaveCSS('opacity', '0');
    await page.locator('#dovetail h4 a').focus();
    await expect(links).toHaveCSS('opacity', '1');
    for (let i = 0; i < 2; i++) await page.keyboard.press('Tab');
    await expect(links.getByRole('link', { name: 'Docs' })).toBeFocused();
  });

  test('the tabs show one app at a time', async ({ page }) => {
    await page.goto(PAGE);
    const apps = page.locator('#apps');
    for (const app of ['Kiln', 'Lumberyard', 'Benchdog']) {
      const tab = apps.getByRole('button', { name: app });
      await tab.click();
      await expect(tab).toHaveAttribute('aria-pressed', 'true');
      await expect(apps.getByRole('img')).toHaveCount(1);
      await expect(apps.getByRole('img')).toHaveAccessibleName(new RegExp(`^A drawing of ${app}:`));
      await expect(apps.getByRole('link', { name: `See ${app}` })).toBeVisible();
    }
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('the list is short until "Show all 25 tools", a filter or a link opens it', async ({ page }) => {
      await page.goto(PAGE);
      expect((await ids(page)).length).toBe(5);
      await box(page).getByRole('button', { name: /^Tooling/ }).click();
      expect((await ids(page)).length).toBe(tools.filter((t) => t.kind === 'tooling').length);
      await box(page).getByRole('button', { name: 'Clear all filters' }).first().click();
      await box(page).getByRole('button', { name: 'Show all 25 tools' }).click();
      expect((await ids(page)).length).toBe(tools.length);
      await page.goto(`${PAGE}?x#spline`);
      await expect(page.locator('#spline')).toBeInViewport();
    });
  });

  test.describe('with no script', () => {
    test.use({ javaScriptEnabled: false });

    test('all the tools, the apps and the install commands show, and no control that needs a script', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(PAGE);
      for (const tool of tools) await expect(page.locator(`#${tool.id}`), tool.id).toBeVisible();
      for (const id of ['install-libraries', 'install-copy', 'install-apps']) await expect(page.locator(`#${id}`), id).toBeVisible();
      await expect(page.locator('#apps').getByRole('img')).toHaveCount(3);
      await expect(page.locator('main button:visible')).toHaveCount(0);
      await expect(page.locator('main input:visible')).toHaveCount(0);
    });
  });
});
