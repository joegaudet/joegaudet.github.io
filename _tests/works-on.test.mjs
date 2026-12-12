// Tests for the Works on kit (ember-workbench/works-on/) and the host gems.
// Run with `node --test _tests/works-on.test.mjs` from the repo root.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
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
    assert.match(html, /<pre class="wo-snippet" tabindex="0"><code class="language-ruby">class RenameNote &lt; Scribe::Command\nend<\/code><\/pre>/)
    assert.match(html, /data-copy="bundle add scribe-rails" hidden>Copy<\/button>/)
  })

  it('gives a package with no release no Copy button, and says when the command works', () => {
    const panel = html.slice(html.indexOf('id="servers-laravel"'), html.indexOf('id="servers-meilisearch"'))
    assert.match(panel, /<div class="wo-install"><code>composer require joegaudet\/scribe-laravel<\/code><span class="wo-later">After the release<\/span><\/div>/)
    assert.doesNotMatch(panel, /wo-copy/)
  })

  it('does not repeat the language when it is the name of the host', () => {
    const c = config()
    c.shelves[1].entries[0] = { ...c.shelves[1].entries[0], host: 'node' }
    const node = renderRack(c, hosts)
    assert.match(node, /<h3 id="servers-node-title">Node<\/h3>/)
    assert.match(html, /<h3 id="servers-rails-title">Rails <span class="wo-lang">Ruby<\/span><\/h3>/)
  })

  it('shows a line for a build file with no shell prompt', () => {
    const c = config()
    Object.assign(c.shelves[1].entries[0], { install: 'implementation("com.example:scribe:1.0.0")', shell: false })
    assert.match(renderRack(c, hosts), /<div class="wo-install is-line"><code>implementation\(&quot;com.example:scribe:1.0.0&quot;\)<\/code>/)
    assert.match(html, /<div class="wo-install"><code>bundle add scribe-rails<\/code>/)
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

  it('--from writes the racks with the new copy, not with the old script that runs', async () => {
    const root = repo()
    await copyKit(root, kit)
    // An old copy: its rack has another shelf label.
    const copy = join(root, 'scripts/workbench-works-on/works-on.mjs')
    writeFileSync(copy, readFileSync(copy, 'utf8').replace('<span>${esc(shelf.label)}</span>', '<span>OLD ${esc(shelf.label)}</span>'))
    execFileSync(process.execPath, [copy], { cwd: root })
    assert.match(readFileSync(join(root, 'docs/site/index.html'), 'utf8'), /OLD Command servers/)
    execFileSync(process.execPath, [copy, '--from', kit], { cwd: root })
    assert.doesNotMatch(readFileSync(join(root, 'docs/site/index.html'), 'utf8'), /OLD/)
    assert.deepEqual(check(root), [])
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
describe('hosts.json aliases', () => {
  it('gives no host the name of a job of a tool, so "offline" finds Dovetail and not a host', () => {
    const jobs = ['offline', 'realtime', 'search', 'forms', 'maps', 'auth', 'undo']
    for (const h of hosts.hosts) for (const job of jobs) assert.ok(!h.aliases.includes(job), `${h.id} has the alias "${job}"`)
  })
})

describe('rack.js', () => {
  const js = readFileSync(join(kit, 'rack.js'), 'utf8')
  it('opens a panel from the address of its heading too (#servers-<host>-title, from a search index)', () => {
    assert.match(js, /\(\?:-title\)\?\$/)
  })
})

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

  it('wraps a long install command, so the line is not a scroll area that a keyboard cannot reach', () => {
    assert.match(rule('.wo-install code'), /white-space: normal;/)
    assert.match(rule('.wo-install code'), /overflow-wrap: anywhere;/)
    assert.doesNotMatch(rule('.wo-install code'), /overflow-x: auto/)
    assert.match(rule('.wo-install.is-line code::before'), /content: none;/)
  })
})

// The hub side: collect.mjs reads the works-on file of each tool and writes works-on.js, the
// "Works on" row of each card and the filter of the Workbench page.
describe('collect.mjs', async () => {
  const { FILTER_END, FILTER_START, ROW_END, ROW_START, cardsOf, collect, renderModule, stampHub } = await import(
    '../ember-workbench/works-on/collect.mjs'
  )
  const card = (id, site) => `<article class="card" id="${id}" data-tool="${id}" style="--tint: var(--${id})">
  <div class="card-body">
    <div class="card-title"><img src="images/logos/${id}.svg" alt="" width="28" height="28" /><h4><a href="${site}">${id}</a></h4></div>
    <p>The text of ${id}.</p>
    <ul class="card-links">
      <li><a href="${site}">Docs</a></li>
    </ul>
  </div>
</article>`
  const hub = `<section id="libraries"><div class="section-head"><h2>Libraries</h2><p>Text.</p>
${FILTER_START}
${FILTER_END}
</div>
${card('scribe', 'https://ember-workbench.dev/scribe/')}
${card('ember-joinery', 'https://ember-workbench.dev/joinery/')}
</section>
<section id="apps">${card('benchdog', 'https://ember-workbench.dev/benchdog/')}</section>`
  const many = ['express', 'fastify', 'hono', 'koa', 'nestjs', 'nextjs', 'remix', 'rails', 'django', 'fastapi', 'flask']
  const benchdog = {
    tool: 'benchdog',
    name: 'Benchdog',
    repo: 'https://github.com/joegaudet/benchdog',
    shelves: [
      {
        label: 'Server frameworks',
        entries: many.map(host => ({
          host,
          package: `benchdog-${host}`,
          registry: 'npm',
          version: host === 'fastapi' ? null : '0.1.0',
          path: `packages/${host}`,
          install: `npm i benchdog-${host}`,
          note: 'A note.',
        })),
      },
      {
        label: 'Stores',
        entries: [{ host: 'redis', package: 'benchdog-redis', registry: 'npm', version: '0.1.0', path: 'packages/redis', install: 'npm i benchdog-redis', note: 'A note.' }],
      },
    ],
    targets: [],
  }
  const configs = new Map([
    ['scribe', config()],
    ['benchdog', benchdog],
  ])

  it('reads the tools and their sites from the cards of the page, in the order of the page', () => {
    assert.deepEqual(cardsOf(hub), [
      { id: 'scribe', site: 'https://ember-workbench.dev/scribe/' },
      { id: 'ember-joinery', site: 'https://ember-workbench.dev/joinery/' },
      { id: 'benchdog', site: 'https://ember-workbench.dev/benchdog/' },
    ])
  })

  it('keeps only the tools with a works-on file, and only the hosts that a tool uses', () => {
    const data = collect(cardsOf(hub), configs, hosts)
    assert.deepEqual(Object.keys(data.TOOLS), ['scribe', 'benchdog'])
    assert.equal(data.TOOLS.scribe.site, 'https://ember-workbench.dev/scribe/')
    assert.deepEqual(data.TOOLS.scribe.entries[1], {
      host: 'laravel',
      package: 'joegaudet/scribe-laravel',
      registry: 'packagist',
      version: null,
      install: 'composer require joegaudet/scribe-laravel',
      shelf: 0,
    })
    assert.deepEqual(Object.keys(data.HOSTS).sort(), [...many, 'laravel', 'meilisearch', 'rails', 'redis'].filter((h, i, a) => a.indexOf(h) === i).sort())
    assert.deepEqual(data.HOSTS.rails, { name: 'Rails', kind: 'framework', language: 'Ruby', aliases: ['ruby on rails', 'ror', 'ruby'] })
  })

  it('refuses a works-on file that the kit does not accept', () => {
    const bad = new Map([['scribe', { ...config(), shelves: [{ label: 'X', entries: [{ ...config().shelves[0].entries[0], host: 'nope' }] }] }]])
    assert.throws(() => collect(cardsOf(hub), bad, hosts), /scribe: .*nope/)
  })

  it('writes a module that the palette and the page import', async () => {
    const data = collect(cardsOf(hub), configs, hosts)
    const text = renderModule(data)
    assert.match(text, /^\/\/ Written by ember-workbench\/works-on\/collect\.mjs/)
    const dir = mkdtempSync(join(tmpdir(), 'wo-collect-'))
    writeFileSync(join(dir, 'works-on.js'), text)
    const mod = await import(join(dir, 'works-on.js'))
    assert.deepEqual(mod.TOOLS, data.TOOLS)
    assert.deepEqual(mod.HOSTS, data.HOSTS)
  })

  it('writes a row of host gems in each card with a works-on file, with the first shelf in view', () => {
    const out = stampHub(hub, collect(cardsOf(hub), configs, hosts))
    const row = id => {
      const at = out.indexOf(`data-tool="${id}"`)
      const end = out.indexOf('</article>', at)
      return out.slice(at, end)
    }
    assert.equal(row('ember-joinery').includes(ROW_START), false)
    const scribe = row('scribe')
    assert.ok(scribe.indexOf(ROW_START) < scribe.indexOf('<ul class="card-links">'))
    assert.match(scribe, /data-hosts="rails laravel meilisearch"/)
    assert.match(scribe, /<li data-host="laravel" data-package="joegaudet\/scribe-laravel" class="is-next"><img src="images\/hosts\/laravel\.svg" alt="Laravel, next release"/)
    // The search engine is on the second shelf: it is in the row, hidden, until the filter needs it.
    assert.match(scribe, /<li data-host="meilisearch" data-package="@scribe-ts\/meilisearch" hidden>/)
    assert.match(scribe, /<a class="wo-card-more" href="https:\/\/ember-workbench\.dev\/scribe\/#servers">\+1 more<span class="wo-sr"> host<\/span><\/a>/)
    // At most ten gems are in view.
    const bench = row('benchdog')
    assert.equal((bench.match(/<li data-host="[^"]+" data-package="[^"]+"( class="is-next")?>/g) ?? []).length, 10)
    assert.match(bench, />\+2 more<span class="wo-sr"> hosts<\/span>/)
  })

  it('writes the filter: the frameworks and runtimes by language, with the number of tools', () => {
    const out = stampHub(hub, collect(cardsOf(hub), configs, hosts))
    const filter = out.slice(out.indexOf(FILTER_START), out.indexOf(FILTER_END))
    const chips = [...filter.matchAll(/data-on="([^"]+)"/g)].map(m => m[1])
    assert.deepEqual(chips, ['rails', 'django', 'fastapi', 'flask', 'laravel', 'express', 'fastify', 'hono', 'koa', 'nestjs', 'nextjs', 'remix'])
    assert.match(filter, /data-on="rails" aria-pressed="false"><img src="images\/hosts\/rails\.svg" alt="" width="22" height="22" \/>Rails <span class="wo-chip-count">2<span class="wo-sr"> tools<\/span><\/span><\/button>/)
    assert.match(filter, /<span class="wo-lang-name">PHP<\/span>/)
    assert.doesNotMatch(filter, /data-on="redis"/)
  })

  it('is stable: a second run changes nothing, and a card with no file loses its row', () => {
    const data = collect(cardsOf(hub), configs, hosts)
    const once = stampHub(hub, data)
    assert.equal(stampHub(once, data), once)
    const fewer = collect(cardsOf(hub), new Map([['benchdog', benchdog]]), hosts)
    assert.equal(stampHub(once, fewer).includes('data-tool="scribe"') && stampHub(once, fewer).split(ROW_START).length, 2)
  })
})

describe('the Workbench page', async () => {
  const { stampHub } = await import('../ember-workbench/works-on/collect.mjs')
  const data = await import('../ember-workbench/works-on/works-on.js')
  const page = readFileSync(new URL('../ember-workbench/index.html', import.meta.url), 'utf8')

  it('has the card rows and the filter of works-on.js (run collect.mjs after a change)', () => {
    assert.equal(squash(stampHub(page, data)), squash(page))
  })

  it('has a gem for each host of works-on.js', () => {
    for (const id of Object.keys(data.HOSTS)) assert.ok(existsSync(join(images, `${id}.svg`)), id)
  })
})
