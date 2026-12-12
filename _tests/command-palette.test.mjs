// The search and the terms of the command palette (ember-workbench/command-palette/).
// Run: node --test command-palette.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { TERMS } from '../ember-workbench/command-palette/terms.js';
import { matchField, prepare, prepareItem, search, segments, tokenize, toolFields } from '../ember-workbench/command-palette/search.js';
import { tools } from './tools.mjs';

const page = readFileSync(new URL('../ember-workbench/index.html', import.meta.url), 'utf8');

// The same records as readTools() in palette.js, from the HTML of the page.
const index = tools.map((t) => {
  const card = page.match(new RegExp(`<article class="card"[^>]*data-tool="${t.id}"[\\s\\S]*?</article>`))[0];
  const description = card
    .match(/<p>([\s\S]*?)<\/p>/)[1]
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const terms = TERMS[t.id];
  const tool = {
    id: t.id,
    name: t.name,
    kindLabel: { library: 'Libraries', app: 'Apps', tooling: 'Tooling' }[t.kind],
    description,
    provides: terms.provides,
    packages: (terms.install ?? '').split(/\s+/).filter((w) => w.startsWith('@')),
  };
  return prepareItem(tool, toolFields(tool));
});
const top = (q) => search(index, q)[0]?.item.name;

test('each tool on the page has terms, and the terms name no other tool', () => {
  assert.deepEqual(Object.keys(TERMS).sort(), tools.map((t) => t.id).sort());
});

test('each tool provides at least four things, each with a label and no repeat', () => {
  for (const [id, { provides }] of Object.entries(TERMS)) {
    assert.ok(provides.length >= 4, id);
    const labels = provides.map(([label]) => label);
    assert.equal(new Set(labels).size, labels.length, id);
    for (const label of labels) {
      assert.match(label, /^\S/, `${id}: ${label}`);
      // BRAND.md, section 6: no em dash.
      assert.doesNotMatch(label, /—/, `${id}: ${label}`);
    }
  }
});

test('the install command of a tool uses the npm scope of its card, and only a tool with an npm link has one', () => {
  for (const t of tools) {
    const { install } = TERMS[t.id];
    if (!t.links.npm) {
      assert.equal(install, null, t.id);
      continue;
    }
    assert.ok(install, t.id);
    const scope = new URL(t.links.npm).pathname.match(/@[^/]+/)[0];
    const packages = install.split(/\s+/).filter((w) => w.startsWith('@'));
    assert.ok(packages.length, t.id);
    for (const p of packages) assert.ok(p.startsWith(`${scope}/`), `${t.id}: ${p}`);
  }
});

test('"realtime", "real time" and "real-time" find Dovetail first, and mark what it provides', () => {
  for (const q of ['realtime', 'real time', 'real-time', 'Realtime']) {
    const [first] = search(index, q);
    assert.equal(first.item.name, 'Dovetail', q);
    const hit = first.provides[0];
    assert.equal(hit.label, 'Real-time sync', q);
    assert.deepEqual(segments(hit.label, hit.ranges), [
      ['Real-time', true],
      [' sync', false],
    ]);
  }
});

test('a thing that a tool provides finds that tool first', () => {
  const cases = {
    forms: 'Formwright',
    maps: 'Meridian',
    geocoding: 'Meridian',
    'feature flags': 'Benchdog',
    'a/b test': 'Benchdog',
    storybook: 'Jig',
    secrets: 'Till',
    'env vars': 'Till',
    'state machine': 'Switchyard',
    xstate: 'Switchyard',
    grid: 'Lattice',
    kanban: 'Lattice',
    ssr: 'Veneer',
    'command palette': 'Scribe',
    typesense: 'Scribe',
    enum: 'Real Enums',
    money: 'Millwork',
    openapi: 'Millwork',
    testing: 'Harnessed',
    constraints: 'Truss',
    whiteboard: 'Inlay',
    flowchart: 'Spline',
    'generative ui': 'Marquetry',
    agents: 'Foreman',
    slack: 'Biscuit',
    'stacked prs': 'Kiln',
    'knowledge base': 'Lumberyard',
    'agent skills': 'Skillsaw',
    shadcn: 'Joinery',
    offline: 'Dovetail',
  };
  for (const [q, name] of Object.entries(cases)) assert.equal(top(q), name, q);
});

test('the name of a tool beats what other tools say about it', () => {
  assert.equal(top('dovetail'), 'Dovetail');
  assert.equal(top('dove'), 'Dovetail');
  assert.equal(top('jig'), 'Jig');
  assert.equal(top('real enums'), 'Real Enums');
});

test('the letters of a name in order find the tool', () => {
  assert.equal(top('dvtl'), 'Dovetail');
  assert.equal(top('frmwr'), 'Formwright');
});

test('each word of the query must match', () => {
  assert.equal(search(index, 'offline maps').length, 0);
  assert.equal(top('offline queue'), 'Dovetail');
});

test('a match inside a word stays in that word', () => {
  // "ssr" is in "business rules" only across the two words.
  assert.ok(!search(index, 'ssr').some((r) => r.item.name === 'Truss'));
  assert.equal(matchField(prepare('business rules'), 'ssr'), null);
  assert.ok(matchField(prepare('Real-time sync'), 'realtime'));
});

test('an empty query gives each tool, in the order of the page', () => {
  assert.deepEqual(
    search(index, '  ').map((r) => r.item.id),
    tools.map((t) => t.id),
  );
  assert.deepEqual(tokenize(' Real-Time  SYNC '), ['realtime', 'sync']);
});
