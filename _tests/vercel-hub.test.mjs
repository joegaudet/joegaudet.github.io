// Tests of the ember-workbench.dev routing table: node --test vercel-hub.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SITES, vercelConfig } from '../ember-workbench/_src/sites.mjs';

const hub = fileURLToPath(new URL('../ember-workbench/', import.meta.url));

test('vercel.json is the output of sites.mjs (run node ember-workbench/_src/sites.mjs)', () => {
  const onDisk = JSON.parse(readFileSync(hub + 'vercel.json', 'utf8'));
  assert.deepEqual(onDisk, vercelConfig());
});

const rebuilt = [{ repo: 'ember-joinery', slug: 'joinery' }, { repo: 'msgid', slug: 'msgid' }, { repo: 'harnessed', slug: 'harnessed' }];

test('each slug gets a slash redirect and a rewrite to joegaudet.com/<repo>/', () => {
  const { redirects, rewrites } = vercelConfig(rebuilt);
  assert.deepEqual(redirects.find((r) => r.source === '/joinery'), { source: '/joinery', destination: '/joinery/', permanent: true });
  // :path* fails for paths that end in "/" on Vercel; :path(.*) does not.
  assert.deepEqual(rewrites.find((r) => r.source === '/joinery/:path(.*)'),
    { source: '/joinery/:path(.*)', destination: 'https://joegaudet.com/ember-joinery/:path' });
  assert.deepEqual(rewrites.find((r) => r.source === '/msgid/:path(.*)'),
    { source: '/msgid/:path(.*)', destination: 'https://joegaudet.com/msgid/:path' });
});

test('a repo that is not rebuilt keeps its repo name as the slug', () => {
  const joinery = SITES.find((s) => s.repo === 'ember-joinery');
  assert.equal(joinery.slug, joinery.rebuilt ? 'joinery' : 'ember-joinery');
});

test('a short slug gets a 301 from the long repo name', () => {
  const { redirects } = vercelConfig(rebuilt);
  assert.deepEqual(redirects.find((r) => r.source === '/ember-joinery/:path(.*)'),
    { source: '/ember-joinery/:path(.*)', destination: '/joinery/:path', permanent: true });
  assert.equal(redirects.filter((r) => r.source.startsWith('/harnessed/')).length, 0);
});

test('change-set does not move', () => {
  assert.equal(SITES.some((s) => s.repo === 'change-set'), false);
});

test('every repo in repos.txt has a site, and slugs are unique', () => {
  const repos = readFileSync(hub + '_release/repos.txt', 'utf8').split('\n')
    .filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split(':')[0].split('/')[1]);
  for (const repo of repos) assert.ok(SITES.some((s) => s.repo === repo), `${repo} has no site`);
  const slugs = SITES.map((s) => s.slug);
  assert.equal(new Set(slugs).size, slugs.length);
});

test('no hub folder has the name of a slug or a repo', () => {
  const folders = readdirSync(hub, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  for (const s of SITES) {
    assert.ok(!folders.includes(s.slug), `hub folder ${s.slug}`);
    assert.ok(!folders.includes(s.repo), `hub folder ${s.repo}`);
  }
});

test('.vercelignore keeps the "_" and dot folders off the site', () => {
  const ignore = readFileSync(hub + '.vercelignore', 'utf8').split('\n');
  assert.ok(ignore.includes('_*'));
});
