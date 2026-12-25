// Tests for the public status page (ember-workbench/status/).
// Run with `node --test _tests/status.test.mjs` from the repo root.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { upstreamFor } from '../ember-workbench/middleware.js'
import { classify, renderPage, search } from '../ember-workbench/status/status.mjs'

const family = {
  workbench: { name: 'Ember Workbench', url: 'https://ember-workbench.dev/' },
  tools: [
    { slug: 'inlay', name: 'Inlay', kind: 'library', url: 'https://ember-workbench.dev/inlay/' },
    { slug: 'kiln', name: 'Kiln', kind: 'app', url: 'https://ember-workbench.dev/kiln/' },
    { slug: 'jig', name: 'Jig', kind: 'tooling', url: 'https://ember-workbench.dev/jig/' },
  ],
}
const repo = name => `https://api.github.com/repos/ember-workbench/${name}`
const item = (name, n, extra = {}) => ({
  number: n,
  title: `${name} change ${n}`,
  html_url: `https://github.com/ember-workbench/${name}/pull/${n}`,
  repository_url: repo(name),
  updated_at: '2026-12-20T10:00:00Z',
  draft: false,
  user: { login: 'joegaudet', type: 'User' },
  pull_request: { merged_at: null },
  ...extra,
})
const raw = {
  publicRepos: ['inlay', 'kiln', 'jig', '.github', 'secret-demo'],
  open: [
    item('inlay', 75),
    item('inlay', 48, { draft: true }),
    item('inlay', 71, { title: 'chore: version packages', user: { login: 'ember-workbench-release[bot]', type: 'Bot' } }),
    item('kiln', 200, { user: { login: 'dependabot[bot]', type: 'Bot' } }),
    item('secret-demo', 1),
    { ...item('casefleet', 7891), html_url: 'https://github.com/LAWPRCT/casefleet/pull/7891', repository_url: 'https://api.github.com/repos/LAWPRCT/casefleet' },
  ],
  versions: ['https://github.com/ember-workbench/inlay/pull/71'],
  issues: [{ ...item('jig', 9), html_url: 'https://github.com/ember-workbench/jig/issues/9', pull_request: undefined }],
  merged: [
    item('kiln', 114, { pull_request: { merged_at: '2026-12-19T00:00:00Z' } }),
    item('kiln', 201, { user: { login: 'dependabot[bot]', type: 'Bot' }, pull_request: { merged_at: '2026-12-19T00:00:00Z' } }),
  ],
}
const NOW = '2026-12-21T00:00:00Z'

describe('classify', () => {
  const data = classify(raw, family, NOW)
  const by = slug => data.projects.find(p => p.slug === slug)

  it('lists only the family tools that are public, in the order of the family', () => {
    assert.deepEqual(data.projects.map(p => p.slug), ['inlay', 'kiln', 'jig'])
  })

  it('drops the items of a repo that is not a public family tool', () => {
    const all = JSON.stringify(data)
    assert.doesNotMatch(all, /secret-demo|casefleet|LAWPRCT/)
  })

  it('puts a draft in progress, a ready PR in review, and a version PR in release', () => {
    assert.deepEqual(by('inlay').progress.map(i => i.n), [48])
    assert.deepEqual(by('inlay').review.map(i => i.n), [75])
    assert.deepEqual(by('inlay').release.map(i => i.n), [71])
  })

  it('counts the bot PRs and leaves them out of the columns', () => {
    assert.equal(by('kiln').bots, 1)
    assert.equal(by('kiln').review.length, 0)
  })

  it('lists the open issues and the PRs that people merged', () => {
    assert.deepEqual(by('jig').issues.map(i => i.n), [9])
    assert.deepEqual(by('kiln').shipped.map(i => i.n), [114])
  })

  it('keeps only the fields that the page shows', () => {
    assert.deepEqual(Object.keys(by('inlay').review[0]).sort(), ['n', 'title', 'updated', 'url'])
  })

  it('gives the totals and the time of the check', () => {
    assert.equal(data.checked, NOW)
    assert.deepEqual(data.totals, { issues: 1, progress: 1, review: 1, release: 1, shipped: 1, bots: 1 })
  })
})

describe('renderPage', () => {
  it('escapes the titles and accepts only GitHub links', () => {
    const data = classify(
      {
        ...raw,
        open: [
          item('inlay', 1, { title: '<img src=x onerror=alert(1)> & "q"' }),
          item('inlay', 2, { html_url: 'javascript:alert(1)' }),
        ],
      },
      family,
      NOW,
    )
    const html = renderPage(data, '<footer class="wb-footer"></footer>')
    assert.doesNotMatch(html, /<img src=x/)
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt; &amp; &quot;q&quot;/)
    assert.doesNotMatch(html, /javascript:/)
  })

  it('is a full page with the footer, the time of the check and a lane for each project', () => {
    const html = renderPage(classify(raw, family, NOW), '<footer class="wb-footer">F</footer>')
    assert.match(html, /^<!doctype html>/)
    assert.match(html, /<footer class="wb-footer">F<\/footer>/)
    assert.match(html, /<time datetime="2026-12-21T00:00:00Z">/)
    assert.equal(html.match(/<section class="lane"/g).length, 3)
    assert.match(html, /<link rel="canonical" href="https:\/\/ember-workbench\.dev\/status\/">/)
  })
})

describe('search', () => {
  const page = (items, total) => ({ ok: true, json: async () => ({ total_count: total, items }) })
  const fake = pages => {
    const seen = []
    globalThis.fetch = async url => {
      seen.push(url)
      return pages.shift()
    }
    return seen
  }

  it('reads each page until it has all the results', async () => {
    const seen = fake([page(Array(100).fill({}), 150), page(Array(50).fill({}), 150)])
    assert.equal((await search('q', null)).length, 150)
    assert.equal(seen.length, 2)
  })

  it('stops with an error when GitHub gives fewer results than its count', async () => {
    fake([page(Array(10).fill({}), 1500)])
    await assert.rejects(search('q', null), /10 of 1500 results/)
  })
})

describe('the hub', () => {
  it('serves /status/ itself, and does not send it to a tool site', () => {
    assert.equal(upstreamFor('/status/'), null)
    assert.equal(upstreamFor('/status/status.css'), null)
  })
})
