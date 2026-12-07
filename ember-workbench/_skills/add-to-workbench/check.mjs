#!/usr/bin/env node
// Shows what a repo still needs to be a complete Ember Workbench tool.
//
//   node check.mjs <slug> --checkout <path> [--site <site root>] [--remote] [--npm <package>]
//
// <slug> is the GitHub repo name under joegaudet/. Its Pages site is at joegaudet.com/<slug>/, and
// the hub serves it at ember-workbench.dev/<slug>/ (ember-workbench/workbench-sites.js).
// --remote also asks GitHub, npm and the docs URL. Exit code 1 when a check fails.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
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
  return [
    repo('legal', 1, (has(checkout, 'LICENSE') || has(checkout, 'LICENSE.md')) && has(checkout, 'README.md'), 'LICENSE and README.md'),
    repo('claude-md', 1, has(checkout, 'CLAUDE.md'), 'CLAUDE.md with the gate commands'),
    repo('monorepo', 1, rootPkg.private === true && has(checkout, 'pnpm-workspace.yaml'), 'private pnpm monorepo root'),
    repo('changesets', 3, has(checkout, '.changeset/config.json'), '.changeset/config.json'),
    repo('ci', 3, has(checkout, '.github/workflows/ci.yml'), '.github/workflows/ci.yml'),
    repo('release', 3, has(checkout, '.github/workflows/release.yml'), '.github/workflows/release.yml'),
    repo('release-kit', 3, has(checkout, 'release-kit.json') && has(checkout, 'scripts/release-kit'), 'release kit vendored (release-kit.json, scripts/release-kit/)'),
    repo('pages', 4, has(checkout, '.github/workflows/pages.yml'), '.github/workflows/pages.yml (docs site)'),
    repo('docs-app', 4, has(checkout, 'docs-app') || has(checkout, 'docs/site'), 'marketing site and guide (docs-app/)'),
    repo('footer', 4, has(checkout, 'workbench-footer.json') && has(checkout, 'scripts/workbench-footer'), 'Workbench footer kit'),
    repo('test-support', 4, has(checkout, 'packages/test-support'), 'Harnessed harnesses (packages/test-support)'),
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
  return [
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
    console.error('usage: check.mjs <slug> --checkout <path> [--site <root>] [--remote] [--npm <package>]');
    process.exit(2);
  }
  const here = dirname(fileURLToPath(import.meta.url));
  const args = {
    slug,
    checkout: resolve(opt('--checkout')),
    site: resolve(opt('--site') ?? join(here, '../../..')),
    npm: opt('--npm'),
  };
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
