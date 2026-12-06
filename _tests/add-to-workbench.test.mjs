// Tests of the add-to-workbench checker: node --test add-to-workbench.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { localChecks } from '../ember-workbench/_skills/add-to-workbench/check.mjs';

function tree(files) {
  const root = mkdtempSync(join(tmpdir(), 'add-to-workbench-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  return root;
}

const status = (results) => Object.fromEntries(results.map((r) => [r.id, r.ok]));

test('an empty repo and an empty site fail every local check', () => {
  const results = localChecks({ slug: 'kiln', checkout: tree({ 'x': '' }), site: tree({ 'x': '' }) });
  assert.ok(results.length > 10);
  assert.deepEqual(results.filter((r) => r.ok), []);
});

test('a complete repo and site pass every local check', () => {
  const checkout = tree({
    'LICENSE': '', 'README.md': '', 'CLAUDE.md': '',
    'package.json': JSON.stringify({ name: 'kiln-monorepo', private: true }),
    'pnpm-workspace.yaml': '', '.changeset/config.json': '{}',
    '.github/workflows/ci.yml': '', '.github/workflows/release.yml': '', '.github/workflows/pages.yml': '',
    'workbench-footer.json': '{}', 'scripts/workbench-footer/footer.mjs': '',
    'release-kit.json': '{}', 'scripts/release-kit/release-kit.mjs': '',
    'packages/test-support/package.json': '{}', 'docs-app/package.json': '{}',
  });
  const site = tree({
    'ember-workbench/_release/repos.txt': 'joegaudet/kiln:~/dev/kiln\n',
    'ember-workbench/footer/family.json': JSON.stringify({ tools: [{ slug: 'kiln' }] }),
    '_tests/tools.mjs': "{ id: 'kiln', name: 'Kiln' }",
    'ember-workbench/images/logos/kiln.svg': '<svg/>',
    'ember-workbench/index.html': 'data-tool="kiln"',
    'index.html': '<a href="https://ember-workbench.dev/kiln/">Docs</a>',
    'ember-workbench/sitemap.xml': 'https://ember-workbench.dev/kiln/',
    'ember-workbench/workbench-sites.js': "{ repo: 'kiln' },",
  });
  const results = localChecks({ slug: 'kiln', checkout, site });
  assert.deepEqual(results.filter((r) => !r.ok).map((r) => r.id), []);
});

test('a commented-out repos.txt line does not count', () => {
  const site = tree({ 'ember-workbench/_release/repos.txt': '# joegaudet/kiln:~/dev/kiln\n' });
  const results = localChecks({ slug: 'kiln', checkout: tree({ 'x': '' }), site });
  assert.equal(status(results)['site.repos-txt'], false);
});

test('a slug that only starts the same does not count', () => {
  const site = tree({ 'ember-workbench/footer/family.json': JSON.stringify({ tools: [{ slug: 'kiln-extra' }] }) });
  const results = localChecks({ slug: 'kiln', checkout: tree({ 'x': '' }), site });
  assert.equal(status(results)['site.family'], false);
});

test('the script runs when it is called through a symlink, as the skill link does', () => {
  const link = join(mkdtempSync(join(tmpdir(), 'add-to-workbench-link-')), 'skill');
  symlinkSync(fileURLToPath(new URL('../ember-workbench/_skills/add-to-workbench', import.meta.url)), link);
  const run = spawnSync(process.execPath, [join(link, 'check.mjs'), 'kiln', '--checkout', tree({ 'x': '' })], { encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stdout, /to do for kiln/);
});

test('LICENSE.md counts as the licence', () => {
  const checkout = tree({ 'LICENSE.md': '', 'README.md': '' });
  const results = localChecks({ slug: 'kiln', checkout, site: tree({ 'x': '' }) });
  assert.equal(status(results)['repo.legal'], true);
});

test('the tool must be in the table of the hub proxy, with its whole name', () => {
  const site = tree({ 'ember-workbench/workbench-sites.js': "{ repo: 'kiln-extra' }," });
  const results = localChecks({ slug: 'kiln', checkout: tree({ 'x': '' }), site });
  assert.equal(status(results)['site.proxy'], false);
});
