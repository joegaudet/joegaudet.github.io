// The search and the terms of the command palette (ember-workbench/command-palette/).
// Run: node --test command-palette.test.mjs
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { TERMS } from '../ember-workbench/command-palette/terms.js';
import { HOSTS, TOOLS } from '../ember-workbench/works-on/works-on.js';
import {
  hostResults,
  hostsOf,
  matchField,
  prepare,
  prepareItem,
  search,
  segments,
  snippet,
  tokenize,
  toolFields,
} from '../ember-workbench/command-palette/search.js';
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
    hosts: hostsOf(t.id, HOSTS, TOOLS),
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
    'event sourcing': 'Ledger',
    idempotent: 'Ledger',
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

test('a snippet shows the part of a long text around the match', () => {
  const text = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen';
  const at = text.indexOf('twelve');
  const cut = snippet(text, [[at, at + 6]], 40);
  assert.ok(cut.text.length <= 42);
  assert.ok(cut.text.startsWith('…') && cut.text.endsWith('…'));
  const [[from, to]] = cut.ranges;
  assert.equal(cut.text.slice(from, to), 'twelve');
  // A short text, or no match: the start of the text.
  assert.deepEqual(snippet('short text', []), { text: 'short text', ranges: [] });
  assert.equal(snippet(text, [], 20).text.startsWith('one two'), true);
});

test('a section matches words, not scattered letters', () => {
  const section = { name: 'The offline queue', description: 'Writes wait in a queue until the network comes back.' };
  const fields = [
    { key: 'name', text: section.name, weight: 10 },
    { key: 'description', text: section.description, weight: 2 },
  ];
  const strict = prepareItem(section, fields, { fuzzy: false });
  const loose = prepareItem(section, fields);
  assert.equal(search([strict], 'offline').length, 1);
  assert.equal(search([strict], 'toq').length, 0);
  assert.equal(search([loose], 'toq').length, 1);
});

// The guide indexes (command-palette/guides/), from _src/palette-guides.mjs.
const GUIDES = new URL('../ember-workbench/command-palette/guides/', import.meta.url);
const guides = readdirSync(GUIDES).filter((f) => f.endsWith('.json'));

test('each guide index is for a tool, and its pages are in the folder of that tool', () => {
  assert.ok(guides.length >= 10, `only ${guides.length} guide indexes`);
  for (const file of guides) {
    const data = JSON.parse(readFileSync(new URL(file, GUIDES), 'utf8'));
    const tool = tools.find((t) => `${t.id}.json` === file);
    assert.ok(tool, `${file} names no tool`);
    assert.equal(data.v, 1);
    assert.equal(data.tool, tool.id);
    // The first folder of the site, the guide or the docs of the tool: /dovetail/.
    const start = tool.site ?? tool.links.guide ?? tool.links.docs;
    const site = `/${new URL(start).pathname.split('/')[1]}/`;
    assert.ok(data.root.startsWith(site), `${file}: ${data.root} is not in ${site}`);
    assert.ok(data.pages.length > 0, `${file} has no pages`);
    for (const page of data.pages) {
      assert.ok(page.url.startsWith(site), `${file}: ${page.url}`);
      assert.ok(page.title, `${file}: ${page.url} has no title`);
      for (const s of page.sections) {
        assert.equal(typeof s.title, 'string');
        assert.ok(s.title.length > 0 && !/[#¶§]$/.test(s.title), `${file}: "${s.title}"`);
        assert.ok([1, 2, 3, 4].includes(s.level));
        assert.ok(s.text.length <= 320);
      }
    }
  }
});

// Works on: the hosts of the tools come from works-on.js (ember-workbench/works-on/collect.mjs).
const toolsWith = (host) => Object.keys(TOOLS).filter((id) => TOOLS[id].entries.some((e) => e.host === host));
const nameOf = (id) => tools.find((t) => t.id === id).name;

test('a host finds the tools with a package for it first, above each text match', () => {
  assert.ok(Object.keys(HOSTS).length > 0);
  for (const [id, host] of Object.entries(HOSTS)) {
    const want = toolsWith(id).map(nameOf).sort();
    for (const q of [host.name, ...host.aliases.slice(0, 1)]) {
      const got = search(index, q).slice(0, want.length).map((r) => r.item.name).sort();
      assert.deepEqual(got, want, `${q} (${id})`);
    }
  }
});

test('a tool row says the package of the host first', () => {
  for (const id of toolsWith('rails')) {
    const r = search(index, 'rails').find((x) => x.item.id === id);
    const entry = TOOLS[id].entries.find((e) => e.host === 'rails');
    assert.equal(r.provides[0].label, `Rails · ${entry.package}`, id);
  }
});

test('the host rows: "rails", "ror" and "ruby on rails" give Rails and the tools with a Rails package', () => {
  for (const q of ['rails', 'Rails', 'ror', 'ruby on rails']) {
    const [first] = hostResults(q, HOSTS, TOOLS);
    assert.equal(first?.id, 'rails', q);
    assert.equal(first.name, 'Rails');
    assert.deepEqual(first.tools, toolsWith('rails'), q);
  }
  assert.deepEqual(hostResults('', HOSTS, TOOLS), []);
  assert.deepEqual(hostResults('r', HOSTS, TOOLS), []);
  assert.deepEqual(hostResults('xyzzy', HOSTS, TOOLS), []);
  assert.ok(hostResults('post', HOSTS, TOOLS).length <= 3);
});

test('"guardrails" still finds Marquetry first, and no host', () => {
  assert.equal(top('guardrails'), 'Marquetry');
  assert.deepEqual(hostResults('guardrails', HOSTS, TOOLS), []);
});

test('terms.js names no host of a tool with a works-on file: the works-on file gives them', () => {
  for (const [id, tool] of Object.entries(TOOLS)) {
    const words = new Set(tool.entries.flatMap((e) => [e.host, HOSTS[e.host].name, ...HOSTS[e.host].aliases]).map((w) => w.toLowerCase()));
    for (const [label, ...aliases] of TERMS[id].provides)
      for (const alias of aliases) assert.ok(!words.has(alias.toLowerCase()), `${id}: "${alias}" in "${label}"`);
  }
});
