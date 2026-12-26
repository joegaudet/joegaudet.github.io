// Writes the guide index of each tool for the command palette: command-palette/guides/<id>.json.
// On a tool site, the palette searches the open page, then the guide of the tool (this index), then
// the other tools.
//
//   node ember-workbench/_src/palette-guides.mjs [--only dovetail,till] [--origin URL]
//
// Most guides are Ember apps (Kolay): the HTML has no text until the app runs. So this script opens
// each page in Chromium (Playwright), and reads the sections with command-palette/sections.js, the
// same code that the palette uses for the open page. It starts at the Guide link of the tool (or its
// Docs link), and it follows the links that stay in that folder. A site with a Scribe palette has
// its own search-index.json, and the palette reads that file, so this script skips the site.
//
// Run it again after a guide changes. The files are small: only the palette of that tool loads one.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tools } from '../../_tests/tools.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, '..', 'command-palette', 'guides');
const HOME = 'https://ember-workbench.dev';
const MAX_PAGES = 400;
// The text of a section in the index: enough for the longest part that the palette shows.
const MAX_TEXT = 320;
// The size of an index, at most. A big guide gets shorter texts (not less than MIN_TEXT).
const BUDGET = 320 * 1024;
const MIN_TEXT = 120;
// An API reference is not part of a guide, but a guide can have a section with the name "api".
const SKIP_PATH = /\/(stories|demo|docs|assets|vendor)\/|(?<!\/guide)\/api\/|\.(png|svg|jpe?g|webp|gif|zip|json|txt|xml|pdf|ico|webmanifest|css|js)$/i;

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : null;
};
const only = arg('--only')?.split(',');
const origin = arg('--origin') ?? HOME;

// The source of sections.js, as one expression that a page can run.
const source = (await readFile(join(here, '..', 'command-palette', 'sections.js'), 'utf8')).replace(/^export /gm, '');
const READ = `(() => { ${source}
  return { title: pageTitle(document), sections: readSections(document.body, { max: ${MAX_TEXT} }).map(({ el, ...s }) => s) };
})()`;

/** The folder that the index covers: the guide, or the site of the tool. */
function scopeOf(tool) {
  const start = tool.links.guide ?? tool.links.docs ?? tool.site;
  if (!start) return null;
  const url = new URL(start);
  return { start: url.href, root: url.pathname.replace(/[^/]*$/, '') };
}

/** The address of a page, with no hash and no index.html, so that one page is one key. */
const key = (href) => {
  const url = new URL(href);
  url.hash = '';
  url.search = '';
  url.pathname = url.pathname.replace(/\/index\.html$/, '/');
  return url.href;
};

async function readPage(context, href) {
  const page = await context.newPage();
  try {
    // Not "networkidle": a demo page keeps a socket open. An Ember guide draws its page after the
    // load, so wait for its first heading.
    await page.goto(href, { waitUntil: 'load', timeout: 30000 });
    await page.waitForSelector('h1, h2', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(400);
    const scribe = await page.locator('[data-scribe-palette]').count();
    const read = await page.evaluate(READ);
    const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.href));
    return { ...read, links, scribe: scribe > 0, url: page.url() };
  } finally {
    await page.close();
  }
}

async function indexTool(browser, tool) {
  const scope = scopeOf(tool);
  if (!scope) return { skipped: 'no guide or docs link' };
  const start = scope.start.replace(HOME, origin);
  const inScope = (href) => {
    const url = new URL(href);
    return url.origin === new URL(origin).origin && url.pathname.startsWith(scope.root) && !SKIP_PATH.test(url.pathname);
  };
  const context = await browser.newContext();
  const pages = [];
  const seen = new Set([key(start)]);
  const queue = [start];
  try {
    while (queue.length && pages.length < MAX_PAGES) {
      const batch = queue.splice(0, 4);
      const read = await Promise.all(batch.map((href) => readPage(context, href).catch((e) => ({ error: e.message, url: href }))));
      for (const page of read) {
        if (page.error) {
          console.warn(`  ${page.url}: ${page.error}`);
          continue;
        }
        if (page.scribe && !pages.length) return { skipped: 'the site has a Scribe palette and its own search-index.json' };
        const path = new URL(page.url).pathname;
        if (page.sections.length) {
          pages.push({
            url: path,
            title: page.title,
            sections: page.sections.map(({ id, title, level, text }) => ({ id, title, level, text })),
          });
        }
        for (const href of page.links) {
          if (!inScope(href) || seen.has(key(href))) continue;
          seen.add(key(href));
          queue.push(key(href));
        }
      }
    }
  } finally {
    await context.close();
  }
  return { root: scope.root, pages };
}

/** Makes the texts shorter until the index is not more than BUDGET. */
function fitBudget(data) {
  for (let max = MAX_TEXT - 40; JSON.stringify(data).length > BUDGET && max >= MIN_TEXT; max -= 40) {
    for (const page of data.pages) for (const s of page.sections) s.text = s.text.slice(0, max);
  }
}

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch();
await mkdir(OUT, { recursive: true });
try {
  for (const tool of tools) {
    if (only && !only.includes(tool.id)) continue;
    const file = join(OUT, `${tool.id}.json`);
    const result = await indexTool(browser, tool);
    if (result.skipped || !result.pages?.length) {
      await rm(file, { force: true });
      console.log(`${tool.id}: skipped (${result.skipped ?? 'no sections'})`);
      continue;
    }
    // An Ember guide shows its first page at the root too: keep one copy of a page.
    const copies = new Set();
    result.pages = result.pages.filter((p) => {
      const body = JSON.stringify(p.sections);
      return !copies.has(body) && copies.add(body);
    });
    result.pages.sort((a, b) => a.url.localeCompare(b.url));
    const data = { v: 1, tool: tool.id, root: result.root, pages: result.pages };
    fitBudget(data);
    await writeFile(file, `${JSON.stringify(data)}\n`);
    const sections = result.pages.reduce((n, p) => n + p.sections.length, 0);
    console.log(`${tool.id}: ${result.pages.length} pages, ${sections} sections, ${(JSON.stringify(data).length / 1024).toFixed(0)} KB`);
  }
} finally {
  await browser.close();
}
