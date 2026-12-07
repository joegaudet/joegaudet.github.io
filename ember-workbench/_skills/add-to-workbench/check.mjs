#!/usr/bin/env node
// Shows what a repo still needs to be a complete Ember Workbench tool.
//
//   node check.mjs <slug> --checkout <path> [--site <site root>] [--remote] [--npm <package>] [--baseline]
//
// <slug> is the GitHub repo name under joegaudet/. Its Pages site is at joegaudet.com/<slug>/, and
// the hub serves it at ember-workbench.dev/<slug>/ (ember-workbench/workbench-sites.js).
// --remote also asks GitHub, npm and the docs URL. Exit code 1 when a check fails.
// --baseline writes workbench-dogfood.json in the checkout: the counts that the dogfood checks
// must not go over (plan: ~/dev/workbench-dogfood-plan.md, Phase 0).
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const has = (root, path) => existsSync(join(root, path));
const read = (root, path) => (has(root, path) ? readFileSync(join(root, path), 'utf8') : '');

function inReposTxt(site, slug) {
  return read(site, 'ember-workbench/_release/repos.txt')
    .split('\n')
    .some((line) => line.trim().startsWith(`joegaudet/${slug}:`));
}

function inFamily(site, slug) {
  try {
    return JSON.parse(read(site, 'ember-workbench/footer/family.json')).tools.some((t) => t.slug === slug);
  } catch {
    return false;
  }
}

const SKIP = new Set(['node_modules', 'dist', '.git', 'declarations', 'tmp']);

function files(root) {
  const out = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.isDirectory()) {
        if (!SKIP.has(e.name)) walk(join(dir, e.name));
      } else if (e.isFile()) out.push(relative(root, join(dir, e.name)).split(sep).join('/'));
    }
  };
  walk(root);
  return out;
}

// A raw DOM helper or a raw DOM query. `.click(` on a harness does not count.
const RAW_DOM = /(?<![.\w])(?:click|fillIn|find|findAll|triggerEvent|typeIn)\(|querySelector|assert\.dom\(/;
const RAW_CONTROL = /<(?:button|input|select|table|textarea)\b/g;
const TEST_FILE = /(?:-test|\.test|\.spec)\.(?:[cm]?[jt]s|g[jt]s)$/;
const DEMO_PATH = /(?:^|\/)(?:docs-app|demos?|examples|stories)\//;
const IN_TESTS = /(?:^|\/)tests?\//;

// The three counts that the dogfood baseline holds. The repo's own components can use raw
// elements: only guides, demos, examples and stories count.
export function dogfoodCounts(checkout) {
  const counts = { rawTestLines: 0, rawControls: 0, rawGuideSamples: 0 };
  for (const f of files(checkout)) {
    if (TEST_FILE.test(f)) {
      // Lines, not files: a file with one .should can still keep many raw DOM lines.
      counts.rawTestLines += read(checkout, f).split('\n').filter((l) => RAW_DOM.test(l)).length;
    } else if (/\.(?:g[jt]s|hbs)$/.test(f) && DEMO_PATH.test(f) && !IN_TESTS.test(f)) {
      counts.rawControls += (read(checkout, f).match(RAW_CONTROL) ?? []).length;
    } else if (f.endsWith('.md') && /(?:^|\/)docs-app\//.test(f)) {
      // Only the code samples count: prose can name an element or a query.
      const code = (read(checkout, f).match(/^```[^\n]*\n[\s\S]*?^```/gm) ?? []).join('\n');
      counts.rawGuideSamples += code.split('\n').filter((l) => RAW_DOM.test(l)).length;
      counts.rawGuideSamples += (code.match(RAW_CONTROL) ?? []).length;
    }
  }
  return counts;
}

// The files of the marketing site and the guide, and the scripts that build them (BRAND.md sections
// 10 and 11). Package sources do not count: a component can name a font in its own docs.
const SITE_FILE = /(?:^|\/)(?:docs-app|docs\/site|site)\/.*\.(?:html|css|g?[jt]s|mjs|json)$|^scripts\/[^/]*(?:site|highlight|guide)[^/]*\.mjs$/;
// Build output that git ignores (a guide bundle) can name a theme in a longer word: skip it.
function ignored(checkout, paths) {
  if (!paths.length) return new Set();
  try {
    const out = execFileSync('git', ['-C', checkout, 'check-ignore', '--stdin'], { input: paths.join('\n'), encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
    return new Set(out.split('\n').filter(Boolean));
  } catch {
    // Exit code 1: no path is ignored. Also not a git checkout.
    return new Set();
  }
}
const siteFiles = (checkout) => {
  const found = files(checkout).filter((f) => SITE_FILE.test(f) && !f.startsWith('packages/') && !TEST_FILE.test(f) && !IN_TESTS.test(f));
  const skip = ignored(checkout, found);
  return found.filter((f) => !skip.has(f));
};
export const FONTS = ['Inter', 'JetBrains Mono'];
export const CODE_THEMES = ['github-dark-high-contrast', 'github-light-high-contrast'];
// The keyword colours of the two themes: a highlighter of the repo's own uses them in its tokens.
const THEME_KEYWORDS = ['#a0111f', '#ff9492'];

// The font families that the site loads: Google Fonts URLs, Fontsource packages and @font-face.
export function siteFonts(checkout) {
  const found = new Set();
  const title = (name) => name.replace(/[+-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  for (const f of siteFiles(checkout)) {
    const text = read(checkout, f);
    for (const url of text.match(/fonts\.googleapis\.com\/css2?\?[^"')\s]+/g) ?? [])
      for (const [, name] of url.matchAll(/family=([^:&]+)/g)) found.add(decodeURIComponent(name).replace(/\+/g, ' '));
    for (const [, name] of text.matchAll(/@fontsource(?:-variable)?\/([a-z0-9-]+)/g)) found.add(title(name));
    for (const [, name] of text.matchAll(/@font-face\s*{[^}]*?font-family:\s*['"]?([^;'"]+)/g)) found.add(name.trim());
  }
  return [...found].sort();
}

// The GitHub Shiki themes that the site names. shortcut: only github-* names count, as every
// Workbench repo uses them (2026-12-07); add a family here when a repo uses another one.
export function codeThemes(checkout) {
  const found = new Set();
  for (const f of siteFiles(checkout)) for (const t of read(checkout, f).match(/\bgithub-(?:light|dark)(?:-[a-z]+)*/g) ?? []) found.add(t);
  return [...found].sort();
}

function codeThemeOk(checkout) {
  const themes = codeThemes(checkout);
  if (themes.some((t) => !CODE_THEMES.includes(t))) return false;
  if (themes.length === CODE_THEMES.length) return true;
  const text = siteFiles(checkout).map((f) => read(checkout, f).toLowerCase()).join('\n');
  return THEME_KEYWORDS.every((hex) => text.includes(hex));
}

// A Jig page links the stories of a tool by its repo name or its short slug.
export function jigLinks(html, slug) {
  const short = slug.replace(/^ember-/, '');
  return new RegExp(`/(?:${slug}|${short})/stories/`).test(html);
}

function dogfood(checkout) {
  const all = files(checkout);
  const components = all.some((f) => /^packages\/[^/]+\/src\/.*\.g[jt]s$/.test(f));
  let baseline;
  try {
    baseline = JSON.parse(read(checkout, 'workbench-dogfood.json'));
  } catch {
    baseline = undefined;
  }
  return {
    components,
    stories: all.some((f) => /\.(?:story|stories)\.(?:g[jt]s|[jt]s)$/.test(f)),
    skills: all.some((f) => /^(?:packages\/skills|skills)\/.*SKILL\.md$/.test(f)),
    counts: dogfoodCounts(checkout),
    baseline,
  };
}

// Each check: an id, the step of SKILL.md that fixes it, and the result.
export function localChecks({ slug, checkout, site }) {
  const repo = (id, step, ok, what) => ({ id: `repo.${id}`, step, ok, what });
  const web = (id, step, ok, what) => ({ id: `site.${id}`, step, ok, what });
  const rootPkg = (() => {
    try {
      return JSON.parse(read(checkout, 'package.json'));
    } catch {
      return {};
    }
  })();
  const d = dogfood(checkout);
  const under = (key, what) => {
    const max = d.baseline?.[key];
    const ok = typeof max === 'number' && d.counts[key] <= max;
    const note = d.baseline ? `${d.counts[key]}, baseline ${max}` : 'no workbench-dogfood.json: run check.mjs --baseline';
    return [ok, `${what} (${note})`];
  };
  return [
    repo('legal', 1, (has(checkout, 'LICENSE') || has(checkout, 'LICENSE.md')) && has(checkout, 'README.md'), 'LICENSE and README.md'),
    repo('claude-md', 1, has(checkout, 'CLAUDE.md'), 'CLAUDE.md with the gate commands'),
    repo('brand', 1, read(checkout, 'CLAUDE.md').includes('ember-workbench.dev/BRAND.md'), 'CLAUDE.md tells the agent to read https://ember-workbench.dev/BRAND.md before a site change'),
    repo('monorepo', 1, rootPkg.private === true && has(checkout, 'pnpm-workspace.yaml'), 'private pnpm monorepo root'),
    repo('changesets', 3, has(checkout, '.changeset/config.json'), '.changeset/config.json'),
    repo('ci', 3, has(checkout, '.github/workflows/ci.yml'), '.github/workflows/ci.yml'),
    repo('release', 3, has(checkout, '.github/workflows/release.yml'), '.github/workflows/release.yml'),
    repo('release-kit', 3, has(checkout, 'release-kit.json') && has(checkout, 'scripts/release-kit'), 'release kit vendored (release-kit.json, scripts/release-kit/)'),
    repo('pages', 4, has(checkout, '.github/workflows/pages.yml'), '.github/workflows/pages.yml (docs site)'),
    repo('docs-app', 4, has(checkout, 'docs-app') || has(checkout, 'docs/site'), 'marketing site and guide (docs-app/)'),
    repo('fonts', 4, (() => { const f = siteFonts(checkout); return FONTS.every((n) => f.includes(n)) && f.every((n) => FONTS.includes(n) || n.startsWith('Noto Sans ')); })(), `the site loads Inter and JetBrains Mono, and no other family (BRAND.md section 10; found: ${siteFonts(checkout).join(', ') || 'none'})`),
    repo('code-theme', 4, codeThemeOk(checkout), `code uses the GitHub high-contrast pair (BRAND.md section 11; found: ${codeThemes(checkout).join(', ') || 'no Shiki theme'})`),
    repo('footer', 4, has(checkout, 'workbench-footer.json') && has(checkout, 'scripts/workbench-footer'), 'Workbench footer kit'),
    repo('test-support', 4, !d.components || has(checkout, 'packages/test-support') || has(checkout, 'packages/harnessed'), d.components ? 'Harnessed harnesses (packages/test-support or packages/harnessed)' : 'no components, so no harness package'),
    repo('stories', 4, !d.components || d.stories, d.components ? 'Jig stories (*.story.gts)' : 'no components, so no Jig stories'),
    repo('dogfood-tests', 4, ...under('rawTestLines', 'test lines with raw DOM helpers, not over the baseline')),
    repo('dogfood-ui', 4, ...under('rawControls', 'raw <button|input|select|table|textarea> in guides and demos, not over the baseline')),
    repo('dogfood-guide', 4, ...under('rawGuideSamples', 'guide sample lines with raw DOM helpers, not over the baseline')),
    repo('knowledge-base', 4, has(checkout, '.skillsaw/config.json') && has(checkout, 'docs/tree.json'), 'Skillsaw knowledge base (.skillsaw/config.json, docs/tree.json)'),
    repo('skills', 4, d.skills, 'skills package with a SKILL.md (packages/skills/ or skills/)'),
    web('repos-txt', 5, inReposTxt(site, slug), 'line in ember-workbench/_release/repos.txt'),
    web('family', 5, inFamily(site, slug), 'entry in ember-workbench/footer/family.json'),
    web('gem', 5, has(site, `ember-workbench/images/logos/${slug}.svg`), `gem images/logos/${slug}.svg (from _src/gems/build.mjs)`),
    web('tools', 5, new RegExp(`id: '${slug}'`).test(read(site, '_tests/tools.mjs')), 'entry in _tests/tools.mjs'),
    web('card', 5, read(site, 'ember-workbench/index.html').includes(`data-tool="${slug}"`), 'card on the Workbench page'),
    web('proxy', 5, read(site, 'ember-workbench/workbench-sites.js').includes(`repo: '${slug}'`), 'entry in ember-workbench/workbench-sites.js (then run node ember-workbench/_src/sites.mjs)'),
    web('homepage', 6, new RegExp(`href="(/|https://ember-workbench\\.dev/)${slug}/"`).test(read(site, 'index.html')), 'project card on the homepage'),
    web('sitemap', 6, read(site, 'ember-workbench/sitemap.xml').includes(`ember-workbench.dev/${slug}/`), 'docs URL in ember-workbench/sitemap.xml'),
  ];
}

function quiet(cmd, args) {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

export async function remoteChecks({ slug, checkout, npm }) {
  const visibility = quiet('gh', ['repo', 'view', `joegaudet/${slug}`, '--json', 'visibility', '-q', '.visibility']);
  const origin = quiet('git', ['-C', checkout, 'remote', 'get-url', 'origin']);
  const version = npm ? quiet('npm', ['view', npm, 'version']) : '';
  const head = async (url) => {
    try {
      return (await fetch(url, { method: 'HEAD' })).status;
    } catch {
      return 0;
    }
  };
  const docs = await head(`https://joegaudet.com/${slug}/`);
  const hub = await head(`https://ember-workbench.dev/${slug}/`);
  let jig = '';
  try {
    jig = await (await fetch('https://ember-workbench.dev/jig/')).text();
  } catch {
    jig = '';
  }
  const components = dogfood(checkout).components;
  return [
    { id: 'remote.jig', step: 7, ok: !components || jigLinks(jig, slug), what: components ? `the Jig page links ${slug}/stories/` : 'no components, so no Jig link' },
    { id: 'remote.github', step: 2, ok: visibility === 'PUBLIC', what: `public repo joegaudet/${slug} (${visibility || 'missing'})` },
    { id: 'remote.origin', step: 2, ok: origin.includes(`joegaudet/${slug}`), what: `checkout has origin = joegaudet/${slug}` },
    { id: 'remote.npm', step: 7, ok: Boolean(version), what: `${npm || '<main package>'} on npm (${version || 'not published'})` },
    { id: 'remote.docs', step: 7, ok: docs === 200, what: `Pages: https://joegaudet.com/${slug}/ answers 200 (${docs || 'no answer'})` },
    { id: 'remote.hub', step: 7, ok: hub === 200, what: `hub: https://ember-workbench.dev/${slug}/ answers 200 (${hub || 'no answer'})` },
  ];
}

async function main(argv) {
  const slug = argv[0];
  const opt = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
  if (!slug || !opt('--checkout')) {
    console.error('usage: check.mjs <slug> --checkout <path> [--site <root>] [--remote] [--npm <package>] [--baseline]');
    process.exit(2);
  }
  const here = dirname(fileURLToPath(import.meta.url));
  const args = {
    slug,
    checkout: resolve(opt('--checkout')),
    site: resolve(opt('--site') ?? join(here, '../../..')),
    npm: opt('--npm'),
  };
  if (argv.includes('--baseline')) {
    const counts = dogfoodCounts(args.checkout);
    writeFileSync(join(args.checkout, 'workbench-dogfood.json'), JSON.stringify(counts, null, 2) + '\n');
    console.log(`wrote workbench-dogfood.json: ${JSON.stringify(counts)}`);
  }
  const results = [...localChecks(args), ...(argv.includes('--remote') ? await remoteChecks(args) : [])];
  for (const r of results.sort((a, b) => a.step - b.step)) {
    console.log(`${r.ok ? '✓' : '✗'} step ${r.step}  ${r.what}`);
  }
  const missing = results.filter((r) => !r.ok).length;
  console.log(missing ? `\n${missing} to do for ${slug}.` : `\n${slug} is a complete Workbench tool.`);
  process.exit(missing ? 1 : 0);
}

// realpath: the skill link calls this file through a symlink.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
