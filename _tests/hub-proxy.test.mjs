// Tests of the ember-workbench.dev proxy middleware: node --test hub-proxy.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forwardHeaders, injectPalette, markTag, rewriteLinks, upstreamFor } from '../ember-workbench/middleware.js';
import { SITES, site } from '../ember-workbench/workbench-sites.js';

test('a tool path goes to the Pages site of its repo', () => {
  assert.equal(upstreamFor('/benchdog'), 'https://ember-workbench.github.io/benchdog');
  assert.equal(upstreamFor('/benchdog/'), 'https://ember-workbench.github.io/benchdog/');
  assert.equal(upstreamFor('/benchdog/guide/a/b.md'), 'https://ember-workbench.github.io/benchdog/guide/a/b.md');
});

test('a repo that stays in the joegaudet account keeps joegaudet.com', () => {
  assert.equal(upstreamFor('/msgid/'), 'https://joegaudet.com/msgid/');
});

test('links to a tool on ember-workbench.github.io go to ember-workbench.dev', () => {
  assert.equal(rewriteLinks('https://ember-workbench.github.io/benchdog/guide/'), 'https://ember-workbench.dev/benchdog/guide/');
});

test('a hub path and a look-alike path are not proxied', () => {
  assert.equal(upstreamFor('/'), null);
  assert.equal(upstreamFor('/knowledge-base/'), null);
  assert.equal(upstreamFor('/benchdogs/'), null);
  assert.equal(upstreamFor('/change-set/'), null);
  assert.equal(upstreamFor('/demos/truss/'), 'https://joegaudet.com/ember-workbench/demos/truss/');
});

test('links to a tool on joegaudet.com go to ember-workbench.dev', () => {
  const html = '<a href="https://joegaudet.com/switchyard/">S</a><a href="https://joegaudet.com/ember-joinery/guide/">J</a>';
  const joinery = SITES.find((s) => s.repo === 'ember-joinery').slug;
  assert.equal(rewriteLinks(html),
    `<a href="https://ember-workbench.dev/switchyard/">S</a><a href="https://ember-workbench.dev/${joinery}/guide/">J</a>`);
});

test('the old hub copy goes to the hub, with its images', () => {
  assert.equal(rewriteLinks('src="https://joegaudet.com/ember-workbench/images/logos/jig.svg"'),
    'src="https://ember-workbench.dev/images/logos/jig.svg"');
});

test('the personal site and change-set keep joegaudet.com', () => {
  const html = 'https://joegaudet.com/ https://joegaudet.com/change-set/';
  assert.equal(rewriteLinks(html), html);
});

test('Veneer links go to ember-workbench.dev: its demos accept that origin', () => {
  assert.equal(rewriteLinks('https://joegaudet.com/veneer/demos/'), 'https://ember-workbench.dev/veneer/demos/');
});

test('a Pages redirect to joegaudet.com stays on ember-workbench.dev', () => {
  assert.equal(rewriteLinks('https://joegaudet.com/benchdog/guide/'), 'https://ember-workbench.dev/benchdog/guide/');
});

test('in the "both" stage, the short and the long path go to the same Pages site', () => {
  const sites = [site({ repo: 'ember-joinery', short: 'joinery', stage: 'both' })];
  assert.equal(upstreamFor('/joinery/guide/', sites), 'https://ember-workbench.github.io/ember-joinery/guide/');
  assert.equal(upstreamFor('/ember-joinery/guide/', sites), 'https://ember-workbench.github.io/ember-joinery/guide/');
  assert.equal(upstreamFor('/joinery', sites), 'https://ember-workbench.github.io/ember-joinery');
});

test('the palette goes into each tool page, before </head>, one time', () => {
  const html = '<html><head><title>Dovetail</title></head><body></body></html>';
  const once = injectPalette(html);
  assert.match(once, /<script type="module" src="\/command-palette\/boot\.js"><\/script>/);
  assert.match(once, /<link rel="stylesheet" href="\/command-palette\/page\.css">/);
  assert.equal(injectPalette(once), once);
  assert.match(once, /live-demos\/embed\.js/);
  assert.equal(injectPalette('<HTML><HEAD></HEAD></HTML>', '<x>'), '<HTML><HEAD><x></HEAD></HTML>');
});

test('a page with no head, or with the off meta, stays as it is', () => {
  assert.equal(injectPalette('<p>no head</p>'), '<p>no head</p>');
  const off = '<head><meta name="workbench-palette" content="off"></head>';
  assert.equal(injectPalette(off), off);
});

test('a page gets its own ETag, and a browser copy from before the palette is sent again', () => {
  assert.equal(markTag('W/"abc"'), 'W/"abc-wb2"');
  const page = (h) => forwardHeaders(new Headers({ accept: 'text/html', ...h }));
  // A copy with the mark: Pages can answer 304.
  assert.deepEqual(page({ 'if-none-match': 'W/"abc-wb2"' }), { accept: 'text/html', 'if-none-match': 'W/"abc"' });
  // A copy from before the mark: no conditional headers, so Pages sends the page.
  assert.deepEqual(page({ 'if-none-match': 'W/"abc"', 'if-modified-since': 'x' }), { accept: 'text/html' });
  // Other files keep their conditional headers.
  const css = forwardHeaders(new Headers({ accept: 'text/css', 'if-none-match': '"a"', cookie: 'no' }));
  assert.deepEqual(css, { accept: 'text/css', 'if-none-match': '"a"' });
});
