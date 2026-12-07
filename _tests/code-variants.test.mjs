// Tests of the code variants helper: node --test code-variants.test.mjs
// Plan: ~/dev/workbench-dogfood-plan.md, Phase 5, step V1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeVariants, fencePairs } from '../ember-workbench/code-variants/code-variants.mjs';

// A stand-in for rewriteModule of @veneer-ts/codemod: it changes (hash a=1) to { a: 1 }.
const calls = [];
function rewriteModule(source, filename, options) {
  calls.push({ filename, helpers: [...options.helpers].sort(), removeImports: options.removeImports });
  if (source.includes('BROKEN')) return { status: 'error', message: 'cannot parse' };
  if (!source.includes('(hash a=1)')) return { status: 'unchanged', skipped: [] };
  return { status: 'rewritten', code: source.replace('(hash a=1)', '{ a: 1 }'), rewritten: 1, changes: [], skipped: [], removedImports: [] };
}

test('a template that the codemod changes gives two different variants', () => {
  const v = codeVariants('<Foo @x={{(hash a=1)}} />', 'hbs', { rewriteModule });
  assert.deepEqual(v, { stock: '<Foo @x={{(hash a=1)}} />', veneer: '<Foo @x={{{ a: 1 }}} />', same: false, source: 'codemod' });
});

test('the codemod gets a file name with the right extension, and all three helpers', () => {
  calls.length = 0;
  codeVariants('x', 'gts', { rewriteModule });
  codeVariants('x', 'handlebars', { rewriteModule });
  codeVariants('x', 'glimmer-js', { rewriteModule });
  assert.deepEqual(calls.map((c) => c.filename), ['sample.gts', 'sample.hbs', 'sample.gjs']);
  assert.deepEqual(calls[0].helpers, ['array', 'concat', 'hash']);
  // The Veneer build starts at ember-source 7.4.2, where array and hash are keywords.
  assert.equal(calls[0].removeImports, true);
});

test('a sample that does not change on Veneer has the same code in both variants', () => {
  assert.deepEqual(codeVariants('<Foo />', 'gts', { rewriteModule }), { stock: '<Foo />', veneer: '<Foo />', same: true, source: 'codemod' });
});

test('a language that is not a template is the same, and the codemod does not run', () => {
  calls.length = 0;
  assert.equal(codeVariants('pnpm add x', 'sh', { rewriteModule }).same, true);
  assert.equal(calls.length, 0);
});

test('a hand-written Veneer variant wins over the codemod', () => {
  const v = codeVariants('router.map()', 'ts', { rewriteModule, veneer: 'typedRouter.map()' });
  assert.deepEqual(v, { stock: 'router.map()', veneer: 'typedRouter.map()', same: false, source: 'hand' });
});

test('a sample that the codemod cannot parse stays the same, and the error is in the result', () => {
  const v = codeVariants('BROKEN {{', 'hbs', { rewriteModule });
  assert.equal(v.same, true);
  assert.equal(v.veneer, 'BROKEN {{');
  assert.equal(v.error, 'cannot parse');
});

test('fencePairs pairs a fence with the veneer fence after it', () => {
  const md = [
    '# Title',
    '```gts',
    '<Foo />',
    '```',
    '',
    '```gts veneer',
    '<Foo @a={{[1]}} />',
    '```',
    '```sh',
    'pnpm add x',
    '```',
  ].join('\n');
  assert.deepEqual(fencePairs(md), [
    { lang: 'gts', code: '<Foo />', veneer: '<Foo @a={{[1]}} />' },
    { lang: 'sh', code: 'pnpm add x', veneer: undefined },
  ]);
});

test('a veneer fence with no stock fence before it is an error', () => {
  assert.throws(() => fencePairs('```gts veneer\n<Foo />\n```'), /no stock fence before/);
});
