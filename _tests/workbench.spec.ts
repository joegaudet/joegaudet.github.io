import { expect, test } from '@playwright/test';
import { tools } from './tools.mjs';

// The section of each kind of tool on the page.
const SECTION = { library: 'libraries', app: 'apps', tooling: 'tooling' } as const;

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
      'The libraries that go in your Ember app, and the tools that work beside it.',
    );
    await expect(page.locator('#pitch')).toBeVisible();
  });

  // BRAND.md, sections 3 and 12.
  test('has a headline in the flat colour of the site, and a hero with no grid and no glow', async ({ page }) => {
    await page.goto(PAGE);
    expect(await page.locator('h1').evaluate((h1) => h1.children.length)).toBe(0);
    await expect(page.locator('h1')).toHaveCSS('color', 'rgb(251, 146, 60)');
    await expect(page.locator('h1')).toHaveCSS('background-image', 'none');
    const layers = await page
      .locator('.hero-band')
      .evaluate((band) => ['::before', '::after'].map((part) => getComputedStyle(band, part).content));
    expect(layers).toEqual(['none', 'none']);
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

  test('shows one card for each tool, in the section of its kind, and a library in its job group', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('[data-tool]')).toHaveCount(tools.length);
    for (const tool of tools) {
      const card = page.locator(`[data-tool="${tool.id}"]`);
      await expect(card).toBeVisible();
      await expect(card.getByRole('heading')).toHaveText(tool.name);
      await expect(card.locator(`xpath=ancestor::section[@id="${SECTION[tool.kind]}"]`), tool.id).toHaveCount(1);
      const group = card.locator('xpath=ancestor::*[@data-group]');
      if (tool.kind === 'library') await expect(card.locator(`xpath=ancestor::*[@data-group="${tool.group}"]`), tool.id).toHaveCount(1);
      else await expect(group, tool.id).toHaveCount(0);
    }
    await expect(page.locator('#apps [data-group], #tooling [data-group]')).toHaveCount(0);
  });

  test('shows the "How they fit" text as short groups, each with a sub-header and one item for each tool', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('#fit .fit-notes h3')).toHaveText([
      'Components',
      'Domain values',
      'All layers',
      'App and backend',
      'First request',
      'Config',
      'AI agents',
      'Outside the app',
      'One contract',
    ]);
    // The intro is one short paragraph: the text about each tool is in the groups.
    await expect(page.locator('#fit .section-head p:not(.eyebrow)')).toHaveCount(1);
    const names = await page.locator('#fit .fit-notes li > strong').allTextContents();
    expect(names.length).toBeGreaterThan(15);
    for (const name of names) expect(tools.map((tool) => tool.name), name).toContain(name);
  });

  test('links each tool name in the "How they fit" text to its card, in its colour, with its gem', async ({ page }) => {
    await page.goto(PAGE);
    const refs = page.locator('#fit .fit-notes a.tool-ref');
    expect(await refs.count()).toBeGreaterThan(30);
    for (const ref of await refs.all()) {
      const name = (await ref.textContent())!.trim();
      const tool = tools.find((candidate) => candidate.name === name);
      expect(tool, name).toBeDefined();
      await expect(ref, name).toHaveAttribute('href', `#${tool!.id}`);
      await expect(page.locator(`[data-tool="${tool!.id}"]`), name).toHaveCount(1);
      await expect(ref.locator('img'), name).toHaveAttribute('src', `images/logos/${tool!.id}.svg`);
      await expect(ref.locator('img'), name).toHaveAttribute('alt', '');
      // The text has the colour of the tool, with some ink for contrast, and a highlight in that colour.
      const look = await ref.evaluate((el, id) => {
        const probe = document.createElement('span');
        probe.style.color = `color-mix(in srgb, var(--${id}) 70%, var(--ink))`;
        el.after(probe);
        const tint = getComputedStyle(probe).color;
        probe.remove();
        const style = getComputedStyle(el);
        return { tint, color: style.color, background: style.backgroundColor };
      }, tool!.id);
      expect(look.color, name).toBe(look.tint);
      expect(look.background, name).not.toBe('rgba(0, 0, 0, 0)');
    }
    // No tool name is left as plain text.
    const plain = await page.locator('#fit .fit-notes').evaluate((el) => {
      const copy = el.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('a.tool-ref').forEach((ref) => ref.remove());
      return copy.textContent ?? '';
    });
    for (const tool of tools) expect(plain, tool.name).not.toMatch(new RegExp(`\\b${tool.name}\\b`));
    await refs.filter({ hasText: 'Veneer' }).first().click();
    await expect(page).toHaveURL(/#veneer$/);
  });

  test('keeps an empty #tools anchor just before #libraries, so old links still land', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('#tools')).toHaveCount(1);
    const next = await page.locator('#tools').evaluate((el) => el.nextElementSibling?.id);
    expect(next).toBe('libraries');
    await expect(page.locator('#tools')).toHaveText('');
  });

  test('has the three sections in the nav, the hero actions and the rack shelves', async ({ page }) => {
    await page.goto(PAGE);
    const nav = page.locator('nav.site-nav ul a');
    await expect(nav).toHaveText(['How they fit', 'Libraries', 'Apps', 'Tooling', 'Install', 'Knowledge base']);
    await expect(page.locator('.hero-actions a')).toHaveText(['See the libraries', 'Install']);
    await expect(page.locator('.hero-actions a').first()).toHaveAttribute('href', '#libraries');
    for (const kind of ['library', 'app', 'tooling'] as const) {
      const shelf = page.locator(`.rack .shelf[data-kind="${kind}"]`);
      const count = tools.filter((t) => t.kind === kind).length;
      await expect(shelf.locator('a'), kind).toHaveCount(count);
      await expect(shelf.locator('.shelf-count'), kind).toHaveText(String(count));
      for (const tool of tools.filter((t) => t.kind === kind)) await expect(shelf.locator(`a[href="#${tool.id}"]`)).toHaveCount(1);
    }
    await expect(page.locator('.rack .bench-mark')).toContainText('18 libraries, 3 apps, 4 tools');
  });

  test('puts the cards of a group side by side, and the cards of a row at one height', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 900 });
    await page.goto(PAGE);
    const rows = await page.locator('[data-tool]').evaluateAll((cards) =>
      cards.map((card) => {
        const box = card.getBoundingClientRect();
        // A library card is in a job group; an app or a tooling card is in its section only.
        const group = card.closest('[data-group]')?.getAttribute('data-group');
        return { id: card.id, section: card.closest('section')?.id, group, top: Math.round(box.top), height: Math.round(box.height) };
      }),
    );
    for (const group of new Set(rows.map((card) => card.group).filter(Boolean))) {
      const tops = new Set(rows.filter((card) => card.group === group).map((card) => card.top));
      expect(tops.size, `the cards of "${group}" are in one row`).toBe(1);
    }
    // Libraries and Apps fill rows of three cards on a wide screen, and Tooling fills one row of
    // four. Only the last row can have fewer cards, when the cards do not fill it.
    for (const [section, perRow] of [['libraries', 3], ['apps', 3], ['tooling', 4]] as const) {
      const of = rows.filter((card) => card.section === section);
      const tops = [...new Set(of.map((card) => card.top))].sort((a, b) => a - b);
      expect(tops.length, `the rows of #${section}`).toBe(Math.ceil(of.length / perRow));
      for (const top of tops.slice(0, -1)) expect(of.filter((card) => card.top === top).length, `a row of #${section}`).toBe(perRow);
    }
    // A card that is much taller than the other cards of its row has a large empty area.
    for (const top of new Set(rows.map((card) => card.top))) {
      const heights = rows.filter((card) => card.top === top).map((card) => card.height);
      expect(Math.max(...heights), `the cards at ${top}px have one height`).toBe(Math.min(...heights));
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

  test('links each tool in the fit diagrams to its card, with its gem upright', async ({ page }) => {
    await page.goto(PAGE);
    for (const svg of ['.fit-wide', '.fit-narrow']) {
      const links = page.locator(`#fit ${svg} a.layer`);
      expect(await links.count(), svg).toBe(await page.locator(`#fit ${svg} .layer`).count());
      for (const link of await links.all()) {
        const id = (await link.getAttribute('href'))!.slice(1);
        await expect(page.locator(`[data-tool="${id}"]`), `${svg} #${id}`).toHaveCount(1);
        const gem = link.locator('image');
        await expect(gem, `${svg} #${id}`).toHaveAttribute('href', `images/logos/${id}.svg`);
        // Upright: the gem is not in a rotated element.
        expect(await gem.getAttribute('transform'), `${svg} #${id}`).toBeNull();
      }
    }
    await page.locator('#fit .fit-wide a[href="#veneer"]').click();
    await expect(page).toHaveURL(/#veneer$/);
  });

  test('has a diagram, an install quickstart and an about section', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('#fit svg.fit:visible')).toHaveCount(1);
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
    for (const [id, has, hasNot] of [['#install-libraries', '@dovetail-ts/core', '@skillsaw/cli'], ['#install-apps', '@skillsaw/cli', '@dovetail-ts/core']]) {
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
    await page.locator('#install button.copy[data-copy="#install-copy"]').click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text).not.toMatch(/^#/m);
    for (const line of text.split('\n')) expect(line).toMatch(/^npx (?:@[\w.-]+\/)?[\w.-]+ add [a-z@][\w@/.-]*$/);
    await expect(page.locator('#install-copy-note a[href="https://ember-workbench.dev/joinery/"]')).toBeVisible();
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

  test('writes each tool name with an uppercase first letter', async ({ page }) => {
    for (const tool of tools) expect(tool.name[0], tool.id).toMatch(/[A-Z]/);
    await page.goto(PAGE);
    expect(lowercaseNames(await page.evaluate(readableText))).toEqual([]);
    for (const tool of tools) {
      await expect(page.locator(`[data-tool="${tool.id}"] img.hero-img`)).toHaveAttribute('alt', new RegExp(`^${tool.name}: `));
      await expect(page.locator(`.rack a[href="#${tool.id}"]`)).toHaveText(tool.name);
    }
  });

  test('shows each tool in both diagrams, with the tools on the bench as planned', async ({ page }) => {
    await page.goto(PAGE);
    for (const tool of tools) {
      for (const fit of ['.fit-wide', '.fit-narrow']) {
        const layer = page.locator(`${fit} .layer[style*="--${tool.id})"]`);
        await expect(layer.locator('text.name'), `${tool.id} in ${fit}`).toHaveText([tool.name]);
        if (tool.status === 'bench') await expect(layer).toHaveClass(/planned/);
      }
    }
  });

  test('shows Millwork codegen on the card and the contract in the diagrams', async ({ page }) => {
    await page.goto(PAGE);
    const card = page.locator('[data-tool="millwork"]');
    await expect(card).toContainText('from OpenAPI, JSON:API or GraphQL');
    await expect(card.getByRole('link', { name: 'Codegen' })).toHaveAttribute('href', 'https://ember-workbench.dev/millwork/codegen/');
    for (const fit of ['.fit-wide', '.fit-narrow']) {
      await expect(page.locator(`${fit} .contract text`).first(), fit).toContainText('contract');
      await expect(page.locator(`${fit} > title`), fit).toContainText('contract');
    }
    await expect(page.locator('#fit-svg-desc')).toContainText('contract');
  });

  test('shows Skillsaw as skills for each phase of the work, from the plan to the rollout', async ({ page }) => {
    await page.goto(PAGE);
    const card = page.locator('[data-tool="skillsaw"]');
    for (const step of ['plan the feature', 'tickets', 'test first', 'review', 'walkthroughs', 'roll it out']) {
      await expect(card, step).toContainText(step);
    }
    await expect(card.getByRole('link', { name: 'the three workflows' })).toHaveAttribute(
      'href',
      'https://ember-workbench.dev/skillsaw/#workflows',
    );
    await expect(page.locator('.fit-wide a[href="#skillsaw"] .note')).toHaveText('each phase, from the plan to the rollout');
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

  test('the Workbench page links to the knowledge base from the libraries section and the nav', async ({ page }) => {
    await page.goto(PAGE);
    await expect(page.locator('#libraries a[href="knowledge-base/"]')).toHaveText('knowledge base');
    await expect(page.locator('nav a[href="knowledge-base/"]')).toHaveText('Knowledge base');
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

// The Works on rows, the filter and the stack gems (ember-workbench/works-on/). The data is
// works-on.js, which collect.mjs writes from the works-on file of each tool.
test.describe('Works on', () => {
  const STACK = ['rails', 'django', 'fastapi', 'flask', 'laravel', 'node', 'nextjs', 'spring', 'aspnet', 'go'];
  let HOSTS: Record<string, { name: string; kind: string; language: string | null; aliases: string[] }>;
  let TOOLS: Record<string, { site: string; entries: { host: string; package: string; version: string | null; shelf: number }[] }>;
  test.beforeAll(async () => {
    ({ HOSTS, TOOLS } = await import('../ember-workbench/works-on/works-on.js'));
  });
  const toolsWith = (host: string) => Object.keys(TOOLS).filter((id) => TOOLS[id].entries.some((e) => e.host === host));
  const shownCards = (page) => page.locator('article.card[data-tool]:visible');
  const ids = async (page) => (await shownCards(page).evaluateAll((cards) => cards.map((c) => c.getAttribute('data-tool')))).sort();

  test('gives each tool with a works-on file a row of host gems, with at most ten in view', async ({ page }) => {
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
      expect(inView, tool.id).toBe(Math.min(10, TOOLS[tool.id].entries.filter((e) => e.shelf === 0).length));
      await expect(row.locator('.wo-card-more'), tool.id).toHaveAttribute('href', `${TOOLS[tool.id].site}#servers`);
      for (const img of await row.locator('li:visible img').all()) expect(await img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
    }
  });

  test('filters the cards by host, and keeps the host in the address', async ({ page }) => {
    await page.goto(PAGE);
    const all = await ids(page);
    const filter = page.getByRole('group', { name: 'Works on your back end' });
    await expect(filter).toBeVisible();
    const rails = filter.getByRole('button', { name: /^Rails \d+ tools$/ });
    await rails.click();
    await expect(rails).toHaveAttribute('aria-pressed', 'true');
    await expect(page).toHaveURL(/\?on=rails$/);
    expect(await ids(page)).toEqual(toolsWith('rails').sort());
    const n = toolsWith('rails').length;
    await expect(filter.getByRole('status')).toContainText(`${n} ${n === 1 ? 'tool has' : 'tools have'} a package for Rails.`);
    for (const id of toolsWith('rails')) {
      const entry = TOOLS[id].entries.find((e) => e.host === 'rails')!;
      const pkg = page.locator(`#${id} .wo-pkg`);
      await expect(pkg, id).toContainText(entry.package);
      await expect(pkg.getByRole('link', { name: 'the Rails panel' }), id).toHaveAttribute('href', `${TOOLS[id].site}#servers-rails`);
    }
    await filter.getByRole('button', { name: 'Clear the filter' }).click();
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

  test('shows a host from a hidden shelf in the row when the filter is on it', async ({ page }) => {
    const [id, entry] = Object.entries(TOOLS)
      .flatMap(([id, t]) => t.entries.filter((e) => e.shelf > 0).map((e) => [id, e] as const))
      .find(([, e]) => toolsWith(e.host).length > 0)!;
    await page.goto(`${PAGE}?on=${entry.host}`);
    await expect(page.locator(`#${id} .wo-card li[data-host="${entry.host}"]`)).toBeVisible();
    await expect(page.locator(`#${id} .wo-card li[data-host="${entry.host}"]`)).toHaveClass(/is-hit/);
  });

  test('leaves the filter off for an unknown host', async ({ page }) => {
    const all = (await page.goto(PAGE), await ids(page));
    await page.goto(`${PAGE}?on=nothing`);
    expect(await ids(page)).toEqual(all);
    await expect(page.locator('.wo-chip[aria-pressed="true"]')).toHaveCount(0);
    await expect(page.locator('.wo-result')).toHaveText('');
  });

  test('puts the ten host gems in the backend row of both stack pictures, and a gem filters the page', async ({ page }) => {
    await page.goto(PAGE);
    for (const picture of await page.locator('#fit svg').all()) {
      const hosts = await picture.locator('a.host').evaluateAll((links) => links.map((a) => a.getAttribute('href')));
      if (!hosts.length) continue;
      expect(hosts).toEqual(STACK.map((h) => `?on=${h}#libraries`));
    }
    expect(await page.locator('#fit svg a.host').count()).toBe(20);
    const rails = page.locator('#fit svg a.host[href="?on=rails#libraries"]').locator('visible=true').first();
    await rails.click();
    await expect(page).toHaveURL(/\?on=rails#libraries$/);
    expect(await ids(page)).toEqual(toolsWith('rails').sort());
  });

  test('applies the filter that the command palette sends', async ({ page }) => {
    await page.goto(PAGE);
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('workbench:works-on', { detail: { on: 'django' } })));
    await expect(page).toHaveURL(/\?on=django#libraries$/);
    expect(await ids(page)).toEqual(toolsWith('django').sort());
  });
});
