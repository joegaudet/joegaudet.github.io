// Tests of the add-to-workbench checker: node --test add-to-workbench.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { localChecks, dogfoodCounts, jigLinks } from '../ember-workbench/_skills/add-to-workbench/check.mjs';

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
    'LICENSE': '', 'README.md': '', 'CLAUDE.md': '',
    'package.json': JSON.stringify({ name: 'kiln-monorepo', private: true }),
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
    '_tests/tools.mjs': "{ id: 'kiln', name: 'Kiln', kind: 'app' }",
    'ember-workbench/images/logos/kiln.svg': '<svg/>',
    'ember-workbench/index.html': '<article class="card" data-tool="kiln" data-kind="app"></article>',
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

test('a repo in the ember-workbench org counts in repos.txt', () => {
  const site = tree({ 'ember-workbench/_release/repos.txt': 'ember-workbench/kiln:~/dev/kiln\n' });
  const results = localChecks({ slug: 'kiln', checkout: tree({ 'x': '' }), site });
  assert.equal(status(results)['site.repos-txt'], true);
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

test('the row must have the kind of the tool', () => {
  const site = (html, kind = 'app') =>
    tree({ '_tests/tools.mjs': `{ id: 'kiln', name: 'Kiln', kind: '${kind}', status: 'bench' },`, 'ember-workbench/index.html': html });
  const at = (html, kind) => status(localChecks({ slug: 'kiln', checkout: tree({ 'x': '' }), site: site(html, kind) }))['site.section'];
  const page = '<section id="tools"><article class="card" data-tool="kiln" data-kind="library"></article></section>';
  assert.equal(at(page, 'app'), false);
  assert.equal(at(page, 'library'), true);
  assert.equal(at('<article class="card" data-tool="kiln" data-kind="tooling"></article>', 'tooling'), true);
  assert.equal(at('<article class="card" data-tool="kiln" data-kind="app"></article>', 'app'), true);
  // The kind of another row does not count.
  assert.equal(at('<article data-tool="kiln"></article><article data-tool="jig" data-kind="app"></article>', 'app'), false);
  // A tool with no kind, or with no card, fails.
  assert.equal(status(localChecks({ slug: 'kiln', checkout: tree({ 'x': '' }), site: tree({ '_tests/tools.mjs': "{ id: 'kiln' }", 'ember-workbench/index.html': page }) }))['site.section'], false);
  assert.equal(at('<section id="apps"></section>', 'app'), false);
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

// The copy CLI: each library copies its source into an app, as Joinery's `npx ember-joinery add` does.

const copyTools = (kind) => tree({ '_tests/tools.mjs': `{ id: 'kiln', name: 'Kiln', kind: '${kind}', status: 'bench' },` });

test('a library needs a copy CLI, and its site and guide show the copy command', () => {
  const bare = status(localChecks({ slug: 'kiln', checkout: tree({ 'x': '' }), site: copyTools('library') }));
  assert.equal(bare['repo.copy-cli'], false);
  assert.equal(bare['repo.copy-docs'], false);
  const checkout = tree({
    'packages/cli/lib/build-registry.mjs': '',
    'packages/cli/copy.config.json': '{}',
    'docs/site/index.html': '<div class="install"><code>npx ember-kiln add button</code></div>',
    'docs-app/app/templates/getting-started/copy.md': '```bash\nnpx ember-kiln add button\n```\n',
  });
  const s = status(localChecks({ slug: 'kiln', checkout, site: copyTools('library') }));
  assert.equal(s['repo.copy-cli'], true);
  assert.equal(s['repo.copy-docs'], true);
});

test('a scoped CLI counts, and a site with no guide page of the command fails', () => {
  const checkout = tree({
    'packages/cli/lib/build-registry.mjs': '',
    'docs/site/index.html': '<pre><code>npx @kiln-ts/cli add spec</code></pre>',
    'docs-app/app/templates/getting-started/introduction.md': 'npm install @kiln-ts/spec\n',
  });
  const s = status(localChecks({ slug: 'kiln', checkout, site: copyTools('library') }));
  assert.equal(s['repo.copy-cli'], true);
  assert.equal(s['repo.copy-docs'], false);
});

test('a library with copy: null in tools.mjs needs no copy CLI', () => {
  const site = tree({ '_tests/tools.mjs': `{ id: 'kiln', name: 'Kiln', kind: 'library', group: 'sync', copy: null, status: 'bench' },` });
  const s = status(localChecks({ slug: 'kiln', checkout: tree({ 'x': '' }), site }));
  assert.equal(s['repo.copy-cli'], true);
  assert.equal(s['repo.copy-docs'], true);
});

test('an app or a tooling project needs no copy CLI', () => {
  for (const kind of ['app', 'tooling']) {
    const s = status(localChecks({ slug: 'kiln', checkout: tree({ 'x': '' }), site: copyTools(kind) }));
    assert.equal(s['repo.copy-cli'], true, kind);
    assert.equal(s['repo.copy-docs'], true, kind);
  }
});
