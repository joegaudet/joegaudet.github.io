// Tests of the add-to-workbench checker: node --test add-to-workbench.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { localChecks, dogfoodCounts, jigLinks, siteFonts, codeThemes } from '../ember-workbench/_skills/add-to-workbench/check.mjs';

function tree(files) {
  const root = mkdtempSync(join(tmpdir(), 'add-to-workbench-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  return root;
}

const status = (results) => Object.fromEntries(results.map((r) => [r.id, r.ok]));

test('an empty repo and an empty site fail every local check, except the checks for components', () => {
  const results = localChecks({ slug: 'kiln', checkout: tree({ 'x': '' }), site: tree({ 'x': '' }) });
  assert.ok(results.length > 10);
  assert.deepEqual(results.filter((r) => r.ok).map((r) => r.id), ['repo.test-support', 'repo.stories']);
});

test('a complete repo and site pass every local check', () => {
  const checkout = tree({
    'LICENSE': '', 'README.md': '', 'CLAUDE.md': 'Read https://ember-workbench.dev/BRAND.md before a site change.',
    'package.json': JSON.stringify({ name: 'kiln-monorepo', private: true }),
    'docs-app/app/styles/app.css': "@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;700&family=JetBrains+Mono&display=swap');",
    'docs-app/app/highlight.ts': "const THEMES = { light: 'github-light-high-contrast', dark: 'github-dark-high-contrast' };",
    'pnpm-workspace.yaml': '', '.changeset/config.json': '{}',
    '.github/workflows/ci.yml': '', '.github/workflows/release.yml': '', '.github/workflows/pages.yml': '',
    'workbench-footer.json': '{}', 'scripts/workbench-footer/footer.mjs': '',
    'release-kit.json': '{}', 'scripts/release-kit/release-kit.mjs': '',
    'packages/test-support/package.json': '{}', 'docs-app/package.json': '{}',
    'packages/ember/src/button.gts': '<template><button></button></template>',
    'test-app/app/stories/button.story.gts': '',
    '.skillsaw/config.json': '{}', 'docs/tree.json': '{}',
    'packages/skills/package.json': '{}', 'packages/skills/skills/kiln/SKILL.md': '',
    'workbench-dogfood.json': JSON.stringify({ rawTestLines: 0, rawControls: 0, rawGuideSamples: 0 }),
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

// The dogfood checks: the rules of ~/dev/workbench-dogfood-plan.md (Tier 1, and the skills package).

const RAW_TEST = "test('x', async function (assert) {\n  await click('button');\n  assert.dom('p').hasText('a');\n});";
const SHOULD_TEST = "test('x', async function () { await h.save.click(); await h.status.should.equal('a'); });";

test('a repo with no components needs no harness package and no stories', () => {
  const checkout = tree({ 'packages/core/src/index.ts': 'export const x = 1;' });
  const s = status(localChecks({ slug: 'till', checkout, site: tree({ 'x': '' }) }));
  assert.equal(s['repo.test-support'], true);
  assert.equal(s['repo.stories'], true);
});

test('a repo with components needs a harness package and stories', () => {
  const checkout = tree({ 'packages/ember/src/button.gts': '<template></template>' });
  const s = status(localChecks({ slug: 'kiln', checkout, site: tree({ 'x': '' }) }));
  assert.equal(s['repo.test-support'], false);
  assert.equal(s['repo.stories'], false);
});

test('dogfoodCounts counts raw test lines, raw controls in demos and raw guide samples', () => {
  const checkout = tree({
    'test-app/tests/integration/a-test.gts': "test('x', async function (assert) { await click('button'); });",
    'test-app/tests/integration/b-test.gts': SHOULD_TEST,
    'test-app/tests/unit/c-test.ts': "test('x', function (assert) { assert.equal(add(1, 1), 2); });",
    'docs-app/app/components/demo.gts': '<template><button>A</button><input /><table></table><Button /></template>',
    'docs-app/app/templates/testing.md': '```js\nawait click(\'button\');\nassert.dom(\'p\').exists();\n```\n',
    'packages/ember/src/button.gts': '<template><button></button></template>',
    'docs-app/node_modules/x/demo.gts': '<template><button></button></template>',
  });
  assert.deepEqual(dogfoodCounts(checkout), { rawTestLines: 1, rawControls: 3, rawGuideSamples: 2 });
});

test('a count above its baseline fails, and a count at or under it passes', () => {
  const files = { 'test-app/tests/a-test.gts': RAW_TEST, 'demos/app/x.gts': '<template><select></select></template>' };
  const over = tree({ ...files, 'workbench-dogfood.json': JSON.stringify({ rawTestLines: 1, rawControls: 5, rawGuideSamples: 0 }) });
  const at = tree({ ...files, 'workbench-dogfood.json': JSON.stringify({ rawTestLines: 2, rawControls: 1, rawGuideSamples: 0 }) });
  const so = status(localChecks({ slug: 'kiln', checkout: over, site: tree({ 'x': '' }) }));
  const sa = status(localChecks({ slug: 'kiln', checkout: at, site: tree({ 'x': '' }) }));
  assert.equal(so['repo.dogfood-tests'], false);
  assert.equal(so['repo.dogfood-ui'], true);
  assert.equal(sa['repo.dogfood-tests'], true);
  assert.equal(sa['repo.dogfood-guide'], true);
});

test('a repo with no baseline file fails the dogfood checks', () => {
  const s = status(localChecks({ slug: 'kiln', checkout: tree({ 'x': '' }), site: tree({ 'x': '' }) }));
  assert.equal(s['repo.dogfood-tests'], false);
});

test('the knowledge base needs the skillsaw config and the tree', () => {
  const half = tree({ '.skillsaw/config.json': '{}' });
  assert.equal(status(localChecks({ slug: 'kiln', checkout: half, site: tree({ 'x': '' }) }))['repo.knowledge-base'], false);
});

test('a skills package needs a SKILL.md, and skills/ at the root counts too', () => {
  const empty = tree({ 'packages/skills/package.json': '{}' });
  const root = tree({ 'skills/tree/SKILL.md': '' });
  assert.equal(status(localChecks({ slug: 'kiln', checkout: empty, site: tree({ 'x': '' }) }))['repo.skills'], false);
  assert.equal(status(localChecks({ slug: 'skillsaw', checkout: root, site: tree({ 'x': '' }) }))['repo.skills'], true);
});

test('jigLinks finds the stories link by the long or the short slug', () => {
  assert.equal(jigLinks('<a href="https://joegaudet.com/ember-joinery/stories/">', 'ember-joinery'), true);
  assert.equal(jigLinks('<a href="https://ember-workbench.dev/joinery/stories/">', 'ember-joinery'), true);
  assert.equal(jigLinks('<a href="https://ember-workbench.dev/joinery-extra/stories/">', 'ember-joinery'), false);
});

test('a harness package in packages/harnessed counts, as in Jig and Switchyard', () => {
  const checkout = tree({ 'packages/ember/src/x.gts': '', 'packages/harnessed/package.json': '{}' });
  assert.equal(status(localChecks({ slug: 'jig', checkout, site: tree({ 'x': '' }) }))['repo.test-support'], true);
});

test('a file with one .should still counts each raw DOM line that it keeps', () => {
  const checkout = tree({ 'tests/a-test.gts': "await h.x.should.equal(1);\nawait click('button');\nassert.dom('p').exists();" });
  assert.equal(dogfoodCounts(checkout).rawTestLines, 2);
});

test('raw controls in a guide page count as raw guide samples', () => {
  const checkout = tree({ 'docs-app/app/templates/co-edit.md': '```gts\n<button {{on "click" this.save}}>Save</button>\n<input value={{x}} />\n```\n' });
  assert.equal(dogfoodCounts(checkout).rawGuideSamples, 2);
});

test('a guide page counts only its code samples, not prose that names an element or a query', () => {
  const md = 'Use the `<input>` of Joinery, not `querySelector()`.\n\n| Part | Element |\n| --- | --- |\n| Field | `<input>` |\n\n```gts\n<button>Save</button>\nawait click(\'button\');\n```\n';
  const checkout = tree({ 'docs-app/app/templates/x.md': md });
  assert.equal(dogfoodCounts(checkout).rawGuideSamples, 2);
});

test('siteFonts finds the families that a site loads from Google Fonts, Fontsource and @font-face', () => {
  const checkout = tree({
    'docs-app/index.html': '<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400&family=Geist+Mono&display=swap" rel="stylesheet">',
    'docs-app/package.json': JSON.stringify({ dependencies: { '@fontsource-variable/geist': '5.0.0' } }),
    'site/site.css': "@font-face { font-family: 'JetBrains Mono'; src: url(x.woff2); }",
    'packages/ember/src/x.css': "@import url('https://fonts.googleapis.com/css2?family=Roboto');",
  });
  assert.deepEqual(siteFonts(checkout), ['Geist', 'Geist Mono', 'Inter', 'JetBrains Mono']);
});

test('the site must load Inter and JetBrains Mono, and no other family', () => {
  const site = tree({ 'x': '' });
  const fonts = (css) => status(localChecks({ slug: 'kiln', checkout: tree({ 'docs/site/site.css': css }), site }))['repo.fonts'];
  assert.equal(fonts("@import url('https://fonts.googleapis.com/css2?family=Inter&family=JetBrains+Mono');"), true);
  assert.equal(fonts("@import url('https://fonts.googleapis.com/css2?family=Inter');"), false);
  assert.equal(fonts("@import url('https://fonts.googleapis.com/css2?family=Inter&family=JetBrains+Mono&family=Geist');"), false);
});

test('codeThemes finds the GitHub Shiki themes that a site names', () => {
  const checkout = tree({
    'docs-app/app/highlight.ts': "themes: { light: 'github-light', dark: 'github-dark-default' }",
    'scripts/site-highlight.mjs': "theme: 'github-dark-high-contrast'",
  });
  assert.deepEqual(codeThemes(checkout), ['github-dark-default', 'github-dark-high-contrast', 'github-light']);
});

test('the code theme is the high-contrast pair, by its Shiki names or by its token colours', () => {
  const site = tree({ 'x': '' });
  const theme = (files) => status(localChecks({ slug: 'kiln', checkout: tree(files), site }))['repo.code-theme'];
  assert.equal(theme({ 'scripts/site-highlight.mjs': "['github-light-high-contrast', 'github-dark-high-contrast']" }), true);
  // A small highlighter of its own uses the keyword colours of the two themes.
  assert.equal(theme({ 'site/site.css': '--tok-key: light-dark(#a0111f, #ff9492);' }), true);
  assert.equal(theme({ 'scripts/site-highlight.mjs': "['github-light-high-contrast', 'github-dark-default']" }), false);
  assert.equal(theme({ 'site/site.css': 'pre { background: #0d1117; }' }), false);
});

test('CLAUDE.md tells the agent to read BRAND.md', () => {
  const site = tree({ 'x': '' });
  const link = (md) => status(localChecks({ slug: 'kiln', checkout: tree({ 'CLAUDE.md': md }), site }))['repo.brand'];
  assert.equal(link('Before a site change, read https://ember-workbench.dev/BRAND.md.'), true);
  assert.equal(link('# Kiln'), false);
});

test('siteFonts skips test files and scripts that do not build the site', () => {
  const checkout = tree({
    'scripts/parity.mjs': "@font-face { font-family: 'Broken Face'; src: url(x); }",
    'docs-app/tests/fonts-test.ts': "@font-face { font-family: 'Broken'; src: url(x); }",
    'scripts/site-highlight.mjs': "fonts.googleapis.com/css2?family=JetBrains+Mono",
  });
  assert.deepEqual(siteFonts(checkout), ['JetBrains Mono']);
});

test('a Noto Sans family for a demo in another writing system does not fail the font check', () => {
  const css = "@import url('https://fonts.googleapis.com/css2?family=Inter&family=JetBrains+Mono&family=Noto+Sans+Arabic');";
  const results = localChecks({ slug: 'kiln', checkout: tree({ 'docs-app/app/styles/app.css': css }), site: tree({ 'x': '' }) });
  assert.equal(status(results)['repo.fonts'], true);
});

test('the site checks skip files that git ignores, such as a built guide bundle', () => {
  const checkout = tree({
    '.gitignore': 'docs/site/guide/assets/\n',
    'docs-app/app/highlight.ts': "['github-light-high-contrast', 'github-dark-high-contrast']",
    'docs/site/guide/assets/index-abc.js': "'github-dark-high-contrast-to'",
  });
  spawnSync('git', ['init', '-q'], { cwd: checkout });
  spawnSync('git', ['add', '.'], { cwd: checkout });
  assert.deepEqual(codeThemes(checkout), ['github-dark-high-contrast', 'github-light-high-contrast']);
});
