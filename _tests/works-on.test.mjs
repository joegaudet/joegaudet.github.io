// Tests for the Works on kit (ember-workbench/works-on/) and the host gems.
// Run with `node --test _tests/works-on.test.mjs` from the repo root.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import {
  END,
  START,
  check,
  copyKit,
  isPseudo,
  registries,
  renderRack,
  squash,
  stampPage,
  validate,
  write,
} from '../ember-workbench/works-on/works-on.mjs'

const kit = new URL('../ember-workbench/works-on/', import.meta.url).pathname
const hosts = JSON.parse(readFileSync(join(kit, 'hosts.json'), 'utf8'))
const images = new URL('../ember-workbench/images/hosts/', import.meta.url).pathname

const config = () => ({
  tool: 'scribe',
  name: 'Scribe',
  repo: 'https://github.com/joegaudet/scribe',
  accent: ['#4338ca', '#818cf8'],
  shelves: [
    {
      label: 'Command servers',
      entries: [
        {
          host: 'rails',
          package: 'scribe-rails',
          registry: 'rubygems',
          version: '1.0.0',
          path: 'ruby/scribe-rails',
          install: 'bundle add scribe-rails',
          note: 'The command server for Rails <with> undo & redo.',
          guide: 'guide/servers/rails/',
          snippet: { language: 'ruby', code: 'class RenameNote < Scribe::Command\nend' },
        },
        {
          host: 'laravel',
          package: 'joegaudet/scribe-laravel',
          registry: 'packagist',
          version: null,
          path: 'php/scribe-laravel',
          install: 'composer require joegaudet/scribe-laravel',
          note: 'The command server for Laravel.',
        },
      ],
    },
    {
      label: 'Search engines',
      entries: [
        {
          host: 'meilisearch',
          package: '@scribe-ts/meilisearch',
          registry: 'npm',
          version: '1.1.0',
          path: 'packages/meilisearch',
          install: 'npm install @scribe-ts/meilisearch',
          note: 'Search with Meilisearch.',
        },
      ],
    },
  ],
  targets: [{ type: 'html', root: 'docs/site', pages: ['index.html', 'guide/index.html'] }],
})

const PAGE = `<!doctype html>
<html><head><title>Scribe</title></head>
<body>
<section id="servers"><h2>Server packages</h2>
${START}
${END}
</section>
</body></html>
`

describe('hosts.json and the host gems', () => {
  it('has one gem for each host, and no two hosts share an id or a pair of colours', () => {
    const ids = new Set()
    const colours = new Set()
    for (const host of hosts.hosts) {
      assert.ok(!ids.has(host.id), host.id)
      ids.add(host.id)
      assert.ok(!colours.has(host.colors.join()), `${host.id}: the colours of another host`)
      colours.add(host.colors.join())
      assert.ok(hosts.kinds[host.kind], `${host.id}: unknown kind ${host.kind}`)
      assert.equal(host.glyph === 'mono', Boolean(host.monogram), `${host.id}: a monogram goes with the glyph mono`)
      assert.ok(existsSync(join(images, `${host.id}.svg`)), `${host.id}: run node build.mjs in _src/gems`)
    }
  })

  it('gives each gem the name of its host as its title', () => {
    for (const host of hosts.hosts) {
      const svg = readFileSync(join(images, `${host.id}.svg`), 'utf8')
      assert.match(svg, new RegExp(`<title id="t">${host.name.replace(/[.+]/g, '\\$&')}</title>`))
    }
  })
})

describe('validate', () => {
  it('accepts good settings', () => {
    assert.deepEqual(validate(config(), hosts), [])
  })

  it('names an unknown host, a host two times, a missing version and an unknown registry', () => {
    const c = config()
    c.shelves[0].entries[0].host = 'cobol'
    c.shelves[1].entries[0].host = 'laravel'
    delete c.shelves[0].entries[1].version
    c.shelves[0].entries[1].registry = 'cpan'
    const problems = validate(c, hosts).join('\n')
    assert.match(problems, /no host "cobol"/)
    assert.match(problems, /laravel: the host is in the rack two times/)
    assert.match(problems, /needs "version"/)
    assert.match(problems, /unknown registry "cpan"/)
  })

  it('with a root, names an entry whose folder is not in the repo', () => {
    const root = mkdtempSync(join(tmpdir(), 'wo-'))
    mkdirSync(join(root, 'ruby/scribe-rails'), { recursive: true })
    mkdirSync(join(root, 'packages/meilisearch'), { recursive: true })
    assert.deepEqual(validate(config(), hosts, root), [
      'workbench-works-on.json: laravel: names php/scribe-laravel, which is not in the repo',
    ])
  })
})

describe('renderRack', () => {
  const html = renderRack(config(), hosts, { up: '../' })

  it('draws one labelled shelf for each group, with its count', () => {
    assert.match(html, /<span>Command servers<\/span><span>2<\/span>/)
    assert.match(html, /<span>Search engines<\/span><span>1<\/span>/)
    assert.match(html, /<nav class="wo-rack" aria-label="The hosts of Scribe">/)
  })

  it('makes each gem a link to the panel of its host, and selects the first', () => {
    assert.match(html, /<a class="wo-gem" href="#servers-rails" data-host="rails" aria-current="true">/)
    assert.match(html, /<section class="wo-panel" id="servers-rails" data-host="rails" data-palette-section="Works on › Rails"/)
    assert.equal((html.match(/aria-current/g) ?? []).length, 1)
    assert.match(html, /src="https:\/\/ember-workbench.dev\/images\/hosts\/rails.svg" alt="" width="48"/)
  })

  it('marks a package with no release, and does not name a registry for it', () => {
    assert.match(html, /<a class="wo-gem is-next" href="#servers-laravel"/)
    assert.match(html, /Next<span class="wo-sr"> release<\/span>/)
    const panel = html.slice(html.indexOf('id="servers-laravel"'), html.indexOf('id="servers-meilisearch"'))
    assert.match(panel, /<span class="wo-status is-next">Next release<\/span>/)
    assert.doesNotMatch(panel, /on Packagist/)
  })

  it('gives the registry, the version, the guide and the source of a released package', () => {
    assert.match(html, /<span class="wo-status is-ok">On RubyGems · 1.0.0<\/span>/)
    assert.match(html, /<a href="https:\/\/rubygems.org\/gems\/scribe-rails"><code>scribe-rails<\/code> on RubyGems<\/a>/)
    assert.match(html, /<a href="\.\.\/guide\/servers\/rails\/">Guide: Rails<\/a>/)
    assert.match(html, /<a href="https:\/\/github.com\/joegaudet\/scribe\/tree\/main\/ruby\/scribe-rails">Source<\/a>/)
    assert.match(html, /href="https:\/\/www.npmjs.com\/package\/@scribe-ts\/meilisearch"/)
  })

  it('escapes the text of the settings, and shows a sample as text', () => {
    assert.match(html, /Rails &lt;with&gt; undo &amp; redo\./)
    assert.match(html, /<pre class="wo-snippet"><code class="language-ruby">class RenameNote &lt; Scribe::Command\nend<\/code><\/pre>/)
    assert.match(html, /data-copy="bundle add scribe-rails" hidden>Copy<\/button>/)
  })

  it('sets the accent of the site', () => {
    assert.match(html, /<div class="wo" data-works-on="scribe" style="--wo-accent:light-dark\(#4338ca,#818cf8\)">/)
  })

  it('stops on bad settings', () => {
    const c = config()
    c.shelves[0].entries[0].host = 'cobol'
    assert.throws(() => renderRack(c, hosts), /no host "cobol"/)
  })
})

describe('stampPage', () => {
  it('writes the rack between the markers, and links the CSS and the script one time', () => {
    const once = stampPage(PAGE, '<div class="wo">rack</div>', '')
    assert.match(once, /<link rel="stylesheet" href="workbench-works-on.css">\n<\/head>/)
    assert.match(once, /<script src="workbench-works-on.js" defer><\/script>\n<\/body>/)
    assert.match(once, new RegExp(`${START}\n<!-- prettier-ignore -->\n<div class="wo">rack</div>\n${END}`))
    const twice = stampPage(once, '<div class="wo">rack 2</div>', '')
    assert.equal((twice.match(/workbench-works-on.css/g) ?? []).length, 1)
    assert.equal((twice.match(/workbench-works-on.js/g) ?? []).length, 1)
    assert.match(twice, /rack 2/)
    assert.doesNotMatch(twice, /rack<\/div>/)
  })

  it('stops when the page has no markers', () => {
    assert.throws(() => stampPage('<html><head></head><body></body></html>', 'x', ''), /no rack markers/)
  })
})

describe('a repo with a copy of the kit', () => {
  const repo = () => {
    const root = mkdtempSync(join(tmpdir(), 'wo-repo-'))
    for (const dir of ['docs/site/guide', 'ruby/scribe-rails', 'php/scribe-laravel', 'packages/meilisearch'])
      mkdirSync(join(root, dir), { recursive: true })
    writeFileSync(join(root, 'docs/site/index.html'), PAGE)
    writeFileSync(join(root, 'docs/site/guide/index.html'), PAGE)
    writeFileSync(join(root, 'workbench-works-on.json'), JSON.stringify(config(), null, 2))
    return root
  }

  it('fails the check until the racks are written, then passes', async () => {
    const root = repo()
    await copyKit(root, kit)
    assert.match(check(root).join('\n'), /docs\/site\/index.html is not current/)
    assert.deepEqual(write(root).sort(), [
      'docs/site/guide/index.html',
      'docs/site/index.html',
      'docs/site/workbench-works-on.css',
      'docs/site/workbench-works-on.js',
    ])
    assert.deepEqual(check(root), [])
    assert.deepEqual(write(root), [])
    const guide = readFileSync(join(root, 'docs/site/guide/index.html'), 'utf8')
    assert.match(guide, /href="\.\.\/workbench-works-on.css"/)
    assert.match(guide, /href="\.\.\/guide\/servers\/rails\/"/)
  })

  it('keeps a rack that a formatter changed only in its layout', async () => {
    const root = repo()
    await copyKit(root, kit)
    write(root)
    const file = join(root, 'docs/site/index.html')
    writeFileSync(file, readFileSync(file, 'utf8').replace(/<li>/g, '<li>\n      '))
    assert.deepEqual(check(root), [])
    assert.equal(squash('<a  href="x" />\n<b>'), '<ahref="x"><b>')
  })

  it('finds a hand edit of the rack and of the kit copy', async () => {
    const root = repo()
    await copyKit(root, kit)
    write(root)
    const file = join(root, 'docs/site/index.html')
    writeFileSync(file, readFileSync(file, 'utf8').replace('On RubyGems · 1.0.0', 'On RubyGems · 9.9.9'))
    writeFileSync(join(root, 'scripts/workbench-works-on/rack.css'), '/* edit */')
    const problems = check(root).join('\n')
    assert.match(problems, /docs\/site\/index.html is not current/)
    assert.match(problems, /rack.css has a hand edit/)
  })

  it('finds an entry whose folder is not in the repo', async () => {
    const root = repo()
    await copyKit(root, kit)
    write(root)
    const c = config()
    c.shelves[0].entries[0].path = 'ruby/scribe-rail'
    writeFileSync(join(root, 'workbench-works-on.json'), JSON.stringify(c))
    assert.match(check(root).join('\n'), /names ruby\/scribe-rail, which is not in the repo/)
  })
})

describe('registries', () => {
  const answers = {
    'https://rubygems.org/api/v1/versions/scribe-rails/latest.json': { version: '1.2.0' },
    'https://packagist.org/packages/joegaudet/scribe-laravel.json': {
      package: { versions: { 'dev-main': {}, 'v1.0.0': {}, 'v1.10.0': {}, 'v1.9.0': {} } },
    },
    'https://registry.npmjs.org/@scribe-ts%2fmeilisearch/latest': { version: '0.0.0' },
  }
  const get = async url => answers[url] ?? null

  it('writes the latest release of each package, and null for a claim stub', async () => {
    const root = mkdtempSync(join(tmpdir(), 'wo-reg-'))
    writeFileSync(join(root, 'workbench-works-on.json'), JSON.stringify(config()))
    const rows = await registries(root, get)
    assert.deepEqual(
      rows.map(r => [r.host, r.version, r.was]),
      [
        ['rails', '1.2.0', '1.0.0'],
        ['laravel', 'v1.10.0', null],
        ['meilisearch', null, '1.1.0'],
      ],
    )
    const saved = JSON.parse(readFileSync(join(root, 'workbench-works-on.json'), 'utf8'))
    assert.equal(saved.shelves[0].entries[0].version, '1.2.0')
    assert.equal(saved.shelves[1].entries[0].version, null)
  })

  it('reads Maven, NuGet and the Go proxy, and a Go pseudo-version is not a release', async () => {
    const { REGISTRIES } = await import('../ember-workbench/works-on/works-on.mjs')
    const maven = await REGISTRIES.maven.latest('com.example:starter', async (url, as) => {
      assert.equal(url, 'https://repo1.maven.org/maven2/com/example/starter/maven-metadata.xml')
      assert.equal(as, 'text')
      return '<metadata><versioning><release>2.1.0</release></versioning></metadata>'
    })
    assert.equal(maven, '2.1.0')
    assert.equal(await REGISTRIES.nuget.latest('Formwright.Idempotency', async () => ({ versions: ['0.1.0', '0.2.0'] })), '0.2.0')
    assert.equal(await REGISTRIES.nuget.latest('Formwright.Idempotency', async () => null), null)
    const go = async url => {
      assert.equal(url, 'https://proxy.golang.org/github.com/joegaudet/ember-!formwright/@latest')
      return { Version: 'v0.0.0-20261212131342-abcdef123456' }
    }
    assert.equal(await REGISTRIES.go.latest('github.com/joegaudet/ember-Formwright', go), null)
    assert.ok(isPseudo('v1.2.1-0.20261212131342-abcdef123456'))
    assert.ok(!isPseudo('v1.2.1'))
  })
})

// A host page can style `nav`, `nav ul` and `nav li a` (Pico does). The rack is a nav, so the kit
// CSS must set each property that those rules change, with a selector that wins.
describe('rack.css', () => {
  const css = readFileSync(join(kit, 'rack.css'), 'utf8')
  const rule = selector => {
    const at = css.indexOf(`\n${selector} {`)
    assert.ok(at >= 0, `rack.css has no rule for ${selector}`)
    return css.slice(at, css.indexOf('}', at))
  }

  it('resets the nav rules of a host stylesheet', () => {
    assert.match(rule('.wo-rack'), /justify-content: normal;/)
    assert.match(rule('.wo-rack'), /grid-template-columns: minmax\(0, 1fr\);/)
    assert.match(rule('.wo-rack .wo-gems'), /margin: 0;/)
    assert.match(rule('.wo-rack .wo-gems li'), /display: block;/)
    assert.match(rule('.wo-rack .wo-gems li::before'), /content: none;/)
    assert.match(rule('.wo-rack .wo-gem'), /margin: 0;/)
  })

  it('keeps a gap between a shelf label and its count', () => {
    assert.match(rule('.wo-shelf-label'), /gap: \d+px;/)
  })
})
