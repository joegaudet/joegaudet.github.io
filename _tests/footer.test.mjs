// Tests for the Workbench footer kit (ember-workbench/footer/).
// Run with `node --test _tests/footer.test.mjs` from the repo root.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import {
  check,
  copyKit,
  gtsComponent,
  gtsHeader,
  renderFooter,
  renderHeader,
  squash,
  stampHeader,
  stampPage,
  write,
} from '../ember-workbench/footer/footer.mjs'
import { tools } from './tools.mjs'
import { SITES } from '../ember-workbench/workbench-sites.js'

const kit = new URL('../ember-workbench/footer/', import.meta.url).pathname
const family = JSON.parse(readFileSync(join(kit, 'family.json'), 'utf8'))
const page = readFileSync(new URL('../ember-workbench/index.html', import.meta.url), 'utf8')

const config = {
  slug: 'switchyard',
  links: [
    ['GitHub', 'https://github.com/joegaudet/switchyard'],
    ['Guide', 'guide/'],
    ['llms.txt', 'llms.txt'],
  ],
}

describe('family.json', () => {
  it('lists each shipped tool of tools.mjs, and each bench tool with a site, with the same name and URL', () => {
    const listed = tools.filter(t => t.status === 'shipped' || t.site)
    assert.deepEqual(
      family.tools.map(t => t.slug).sort(),
      listed.map(t => t.id).sort(),
    )
    for (const t of family.tools) {
      const tool = tools.find(x => x.id === t.slug)
      assert.equal(t.name, tool.name, t.slug)
      // The URL of each tool comes from the table of the hub proxy.
      assert.equal(t.url, `https://ember-workbench.dev/${SITES.find((s) => s.repo === t.slug).slug}/`, t.slug)
      if (tool.site) assert.equal(t.url, tool.site, t.slug)
    }
  })

  it('is version 12, and gives each tool the kind of tools.mjs', () => {
    assert.equal(family.version, 12)
    for (const t of family.tools) assert.equal(t.kind, tools.find(x => x.id === t.slug).kind, t.slug)
  })

  it('lists the tools in the order of the catalog on the Workbench page', () => {
    // The order of the cards. A bench card has no link to its site, so use data-tool.
    const catalog = page.slice(page.indexOf('id="libraries"'))
    const order = [...catalog.matchAll(/data-tool="([a-z-]+)"/g)]
      .map(m => m[1])
      .filter((slug, i, all) => all.indexOf(slug) === i && family.tools.some(t => t.slug === slug))
    assert.deepEqual(
      family.tools.map(t => t.slug),
      order,
    )
  })

  it('has a gem for each tool', () => {
    for (const t of family.tools)
      assert.ok(existsSync(new URL(`../ember-workbench/images/logos/${t.slug}.svg`, import.meta.url)), t.slug)
  })
})

describe('renderHeader', () => {
  const labels = html =>
    [.../<nav class="wb-nav"[\s\S]*?<\/nav>/.exec(html)[0].matchAll(/>([^<>]+)<\/a>/g)].map(m => m[1])

  it('names the Workbench, then the tool, and puts Tools first and GitHub last', () => {
    const html = renderHeader(config, family)
    assert.ok(html.indexOf('Ember Workbench') < html.indexOf('Switchyard'))
    assert.deepEqual(labels(html), ['Tools', 'Guide', 'GitHub'])
  })

  it('has the search after the links, as a link that works with no script', () => {
    const html = renderHeader(config, family)
    assert.ok(html.indexOf('</nav>') < html.indexOf('data-workbench-search="header"'))
    assert.match(html, /class="wb-search"[^>]*href="https:\/\/ember-workbench\.dev\/\?q="/)
  })

  it('marks the page that the reader is on, and prefixes the links of a page below the root', () => {
    const html = renderHeader(config, family, { up: '../', page: 'guide/index.html' })
    assert.match(html, /href="\.\.\/guide\/" aria-current="page">Guide/)
    assert.match(html, /class="wb-tool" href="\.\.\/"/)
  })

  it('takes the place of the old bar, also with a nav in it, and then of its own markers', () => {
    const old = '<body><nav class="site-nav"><nav>x</nav></nav><main>m</main></body>'
    const once = stampHeader(old, '<header>1</header>')
    assert.doesNotMatch(once, /site-nav/)
    assert.match(once, /<main>m<\/main>/)
    const twice = stampHeader(once, '<header>2</header>')
    assert.doesNotMatch(twice, /<header>1/)
    assert.equal(twice.match(/<header>/g).length, 1)
  })

  it('names the Workbench link also on a phone, where only its gem shows', () => {
    assert.match(renderHeader(config, family), /class="wb-home"[^>]*aria-label="Ember Workbench"/)
  })

  it('is a component for an Ember guide', () => {
    assert.match(gtsHeader('<header></header>'), /export default WorkbenchHeader;/)
  })
})

describe('renderFooter', () => {
  const html = renderFooter(config, family)

  it('gives the licence, the holder and the photo of the holder', () => {
    assert.match(
      html,
      /MIT © <a class="wb-holder" href="https:\/\/joegaudet\.com\/"><img src="https:\/\/ember-workbench\.dev\/images\/joe\.webp" alt="" width="22" height="22">Joe Gaudet<\/a>/,
    )
  })

  it('puts the links in the fixed order', () => {
    const list = /<ul class="wb-links">([\s\S]*?)<\/ul>/.exec(html)[1]
    assert.deepEqual(
      [...list.matchAll(/>([^<]+)<\/a>/g)].map(m => m[1]),
      ['Guide', 'GitHub', 'llms.txt'],
    )
  })

  it('refuses a link that is not in the order', () => {
    assert.throws(() => renderFooter({ ...config, links: [['Blog', 'blog/']] }, family), /unknown link/)
  })

  it('keeps the badge markup that the badge tests of the repos look for', () => {
    assert.match(html, /<a href="https:\/\/ember-workbench\.dev\/"[\s\S]*?Part of Ember Workbench<\/a/)
    assert.match(html, /<img\s+src="https:\/\/ember-workbench\.dev\/images\/logo\.svg"\s+alt=""/)
  })

  it('lists each tool once, in three labelled rows by kind, and marks only the current tool', () => {
    const rows = [...html.matchAll(/<div class="wb-kind"><span>([^<]+)<\/span>\s*<ul class="wb-tools" data-kind="([a-z]+)">([\s\S]*?)<\/ul>/g)]
    assert.deepEqual(
      rows.map(m => [m[1], m[2]]),
      [['Libraries', 'library'], ['Apps', 'app'], ['Tooling', 'tooling']],
    )
    for (const [, , kind, list] of rows)
      assert.deepEqual(
        [...list.matchAll(/>([^<>]+)<\/a>/g)].map(m => m[1]),
        family.tools.filter(t => t.kind === kind).map(t => t.name),
        kind,
      )
    assert.equal(html.match(/aria-current/g).length, 1)
    assert.match(html, /href="https:\/\/ember-workbench\.dev\/switchyard\/" aria-current="page"/)
  })

  it('adds a co-holder after the holder', () => {
    assert.match(renderFooter({ ...config, holders: ['Jay Seo'] }, family), /Joe Gaudet<\/a> <span>and Jay Seo<\/span>/)
  })

  it('on a page below the root: prefixes the relative links, adds Home and drops the page itself', () => {
    const sub = renderFooter(config, family, { up: '../', page: 'guide/index.html' })
    const list = /<ul class="wb-links">([\s\S]*?)<\/ul>/.exec(sub)[1]
    assert.match(list, /<a href="\.\.\/">Home<\/a>/)
    assert.doesNotMatch(list, />Guide</)
    assert.match(list, /href="\.\.\/llms\.txt"/)
  })

  it('on a site that is not on the bench: marks no tool, and does not say "Part of"', () => {
    const other = renderFooter({ slug: null, name: 'change-set', logo: 'favicon.svg', links: [] }, family)
    assert.doesNotMatch(other, /aria-current/)
    assert.doesNotMatch(other, /Part of Ember Workbench/)
    assert.match(other, /More from Ember Workbench<\/a>/)
    assert.match(other, /<img src="favicon\.svg"/)
  })

  it('with indexFile: names the file of each relative folder link, for file://', () => {
    const cfg = { ...config, indexFile: 'index.html' }
    const top = renderFooter(cfg, family)
    assert.match(top, /class="wb-name" href="index\.html"/)
    assert.match(top, /<a href="guide\/index\.html">Guide<\/a>/)
    const sub = renderFooter(cfg, family, { up: '../', page: 'guide/tree.html' })
    assert.match(sub, /<a href="\.\.\/index\.html">Home<\/a>/)
    assert.match(sub, /<a href="\.\.\/guide\/index\.html">Guide<\/a>/)
  })

  it('on the Workbench page: has no badge', () => {
    const hub = renderFooter({ slug: null, hub: true, name: 'Ember Workbench', logo: 'images/logo.svg', links: [] }, family)
    assert.match(hub, /class="wb-tools"/)
    assert.doesNotMatch(hub, /Part of Ember Workbench/)
  })
})

describe('the Workbench page', () => {
  it('has the current footer: run node ember-workbench/footer/footer.mjs from the repo root', () => {
    assert.deepEqual(check(new URL('..', import.meta.url).pathname), [])
  })
})

describe('stampPage and squash', () => {
  const before = '<html><head><title>x</title></head><body><footer><p>old</p></footer></body></html>'

  it('replaces the last footer, adds the CSS link, and writes the same page again', () => {
    const once = stampPage(before, '<footer class="wb-footer">new</footer>', '')
    assert.doesNotMatch(once, /old/)
    assert.match(once, /<link rel="stylesheet" href="workbench-footer\.css">\n<\/head>/)
    assert.equal(stampPage(once, '<footer class="wb-footer">new</footer>', ''), once)
  })

  it('ignores the layout whitespace and the self-closing slashes of a formatter', () => {
    assert.equal(squash('<p>\n  <img src="a" alt="" />\n  x</p>'), squash('<p><img src="a" alt="">x</p>'))
  })
})

describe('footer.css', () => {
  it('removes the bullets of a site style for list items (Pico)', () => {
    assert.match(readFileSync(join(kit, 'footer.css'), 'utf8'), /:is\(\.wb-header, \.wb-footer\) :is\(ul, li, p, nav\) \{[^}]*list-style: none/)
  })
})

describe('footer.css on a phone', () => {
  it('gives the libraries the full width, and hides the labels of the bar that do not fit', () => {
    const css = readFileSync(join(kit, 'footer.css'), 'utf8')
    const phone = /@media \(max-width: 859px\) \{([\s\S]*?)\n\}/.exec(css)[1]
    assert.match(phone, /\[data-kind='library'\]\) \{\s*grid-column: 1 \/ -1/)
    assert.match(phone, /\.wb-menu \{\s*display: block/)
    // The search stays in the bar, with a target of 44px.
    assert.match(phone, /a\.wb-search \{[^}]*width: 44px;\s*height: 44px/)
  })
})

describe('gtsComponent', () => {
  it('escapes the curly braces of Glimmer', () => {
    assert.match(gtsComponent('<p>{{x}}</p>'), /<p>\\\{\{x\}\}<\/p>/)
  })
})

describe('a repo', () => {
  it('writes the footers, and then check finds no problem', async () => {
    const root = mkdtempSync(join(tmpdir(), 'wb-footer-'))
    mkdirSync(join(root, 'docs/site/guide'), { recursive: true })
    writeFileSync(join(root, 'docs/site/index.html'), '<html><head></head><body><footer>a</footer></body></html>')
    writeFileSync(join(root, 'docs/site/guide/index.html'), '<html><head></head><body><footer>b</footer></body></html>')
    writeFileSync(
      join(root, 'workbench-footer.json'),
      JSON.stringify({ ...config, targets: [{ type: 'html', root: 'docs/site', pages: ['index.html', 'guide/index.html'] }, { type: 'gts', file: 'app/footer.gts', base: 'https://joegaudet.com/switchyard/' }] }),
    )
    await copyKit(root, kit)
    assert.ok(check(root).length > 0, 'the footers are old before the write')
    write(root)
    assert.deepEqual(check(root), [])
    assert.ok(existsSync(join(root, 'docs/site/workbench-footer.css')))
    assert.match(readFileSync(join(root, 'docs/site/guide/index.html'), 'utf8'), /href="\.\.\/workbench-footer\.css"/)

    // A formatter changes only the layout: a new write keeps its layout.
    const pagePath = join(root, 'docs/site/index.html')
    const formatted = readFileSync(pagePath, 'utf8').replace(/<li>/g, '<li>\n  ')
    writeFileSync(pagePath, formatted)
    assert.deepEqual(write(root), [])
    assert.equal(readFileSync(pagePath, 'utf8'), formatted)

    writeFileSync(join(root, 'scripts/workbench-footer/footer.css'), 'x')
    assert.match(check(root).join('\n'), /footer\.css has a hand edit/)
  })
})
