// The helpers of the bundle (bundle.mjs) and of the Joinery parts (joinery.mjs).
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { HOME_REPO, listing, localLinks, movePage, readRecord, recordBundle, sha256, vendorToCdn, whereIs, withParts } from './bundle.mjs'
import { blocks, joineryParts } from './joinery.mjs'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const MARK = '<meta name="workbench-bundle" content="1">'
const MERMAID = '<!-- mermaid 11.17.2: its licence is in assets/1a2b3c-mermaid.LICENSE.txt --><script src="../../assets/1a2b3c-mermaid.min.js"></script>'

describe('the pages of a project in the bundle', () => {
  test('Mermaid comes from jsDelivr at the version of the page', () => {
    assert.equal(vendorToCdn(MERMAID), '<script src="https://cdn.jsdelivr.net/npm/mermaid@11.17.2/dist/mermaid.min.js" crossorigin="anonymous"></script>')
    const other = MERMAID.replaceAll('mermaid', 'katex')
    assert.equal(vendorToCdn(other), other, 'a library that is not on the list stays')
  })

  test('a page moves under its project: the runtime, the redirect and parts.js', () => {
    const page = [
      '<html><head><link rel="stylesheet" href="../../assets/9f8e-base.css"></head><body>',
      '<script>if(!/[?&]kb=1/.test(location.search))location.replace("../../index.html"+"#prd-2026-12-04-kb-bundle"+(p?\'--\'+p:\'\'))</script>',
      '<img src="assets/shot.png">',
      '</body></html>',
    ].join('')
    const out = movePage(page, 'prd/2026-12-04-kb-bundle/index.html', 'skillsaw', 'abc.js')
    assert.match(out, /href="\.\.\/\.\.\/\.\.\/assets\/9f8e-base\.css"/)
    assert.match(out, /location\.replace\("\.\.\/\.\.\/\.\.\/index\.html"\+"#skillsaw-prd-2026-12-04-kb-bundle"/)
    assert.match(out, /<img src="assets\/shot\.png">/, 'an assets/ folder of the page stays')
    assert.match(out, /<script src="\.\.\/\.\.\/\.\.\/assets\/abc\.js"><\/script>\n<\/body>/)
  })

  test('the redirect of the knowledge base page of a project goes to its route', () => {
    const page = '<script>location.replace("index.html"+(p?\'#\'+p:\'\'))</script></body>'
    assert.match(movePage(page, 'overview.html', 'jig', 'x.js'), /location\.replace\("\.\.\/index\.html"\+"#jig"\+\(p\?'--'\+p:''\)\)/)
  })

  test('withParts adds the script at the end of a file with no body', () => {
    assert.equal(withParts('<p>x</p>', 'a/b.html', 'p.js'), '<p>x</p><script src="../assets/p.js"></script>\n')
  })

  test('a link to the public URL of a page of the bundle opens the page in the bundle', () => {
    const byUrl = new Map([['https://skillsaw.dev/docs/prd/x/index.html', 'skillsaw/prd/x/index.html']])
    const html = '<a href="https://skillsaw.dev/docs/prd/x/index.html#FR-4">x</a> <a href="https://example.com/">y</a>'
    assert.equal(
      localLinks(html, 'jig/adr/0001-y/index.html', byUrl),
      '<a href="../../../skillsaw/prd/x/index.html#FR-4">x</a> <a href="https://example.com/">y</a>',
    )
  })
})

describe('the record of the published bundle (FR-2)', () => {
  const plan = (files) => ({ files: new Map(Object.entries(files)), pages: 1, warnings: [] })

  test('with no record, the publish makes a new artifact with all files', () => {
    const list = listing('/x', plan({ 'index.html': MARK, 'a.js': 'a' }), { url: '', slug: '', files: {} })
    assert.equal(list.replace, true)
    assert.deepEqual(list.files.map((f) => [f.as, f.changed]), [['a.js', true], ['index.html', true]])
  })

  test('the record gives the files that changed and the files to remove', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wb-record-'))
    try {
      const out = join(dir, 'bundle')
      mkdirSync(join(out, 'assets'), { recursive: true })
      writeFileSync(join(out, 'index.html'), MARK)
      writeFileSync(join(out, 'assets', 'old.js'), 'old')
      writeFileSync(join(out, 'tree.json'), JSON.stringify({ team: 'https://claude.ai/artifact/abc', groups: [] }))
      const file = join(dir, 'record.json')
      assert.throws(() => recordBundle({ url: 'https://example.com/x', dir: out, file }), /claude\.ai/)
      const said = recordBundle({ url: 'https://claude.ai/artifact/abc', slug: 'abc', dir: out, file })
      assert.match(said, /3 files recorded/)
      assert.doesNotMatch(said, /root files/)
      const record = readRecord(file)
      assert.equal(record.files['index.html'], sha256(MARK))
      const list = listing(out, plan({ 'index.html': MARK, 'tree.json': '{}', 'assets/new.js': 'new' }), record)
      assert.equal(list.replace, false)
      assert.deepEqual(list.files.filter((f) => f.changed).map((f) => f.as), ['assets/new.js', 'tree.json'])
      assert.deepEqual(list.remove, ['assets/old.js'])
      writeFileSync(join(out, 'index.html'), '<p>not a bundle</p>')
      assert.throws(() => recordBundle({ url: 'https://claude.ai/artifact/abc', dir: out, file }), /not a Workbench bundle/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('where an anchor is (FR-9)', () => {
  test('the overview is the Workbench page of this repo', () => {
    const w = whereIs('workbench/tree#t-skillsaw')
    assert.equal(w.repo, HOME_REPO)
    assert.equal(w.part, 't-skillsaw')
    assert.equal(w.file, 'ember-workbench/_tree/workbench-tree.mjs')
  })

  test('a text that is not an anchor is refused', () => {
    assert.throws(() => whereIs('rm -rf ~'), /is not an anchor/)
    assert.throws(() => whereIs(''), /is not an anchor/)
  })
})

describe('the Joinery parts', () => {
  test('blocks reads the top level of a CSS text', () => {
    const css = '@layer a, b;\n/* x { } */\n.a { color: red; .b { x: "}" } }\n@media (x) { .c {} }'
    assert.deepEqual(blocks(css).map(([p, b]) => [p, b === null]), [['@layer a, b', true], ['.a', false], ['@media (x)', false]])
  })

  test('the tokens go on .wb-jn and only the rules of the parts stay', () => {
    const dist = mkdtempSync(join(tmpdir(), 'wb-joinery-'))
    try {
      writeFileSync(join(dist, 'tokens.css'), ':root { --primary: black; }\n.dark { --primary: white; }\n')
      writeFileSync(
        join(dist, 'joinery.css'),
        '@property --tw-shadow { syntax: "*"; inherits: false; }\n@property --tw-unused { syntax: "*"; inherits: false; }\n' +
          '@layer joinery {\n  :where(.jn-button) { box-shadow: var(--tw-shadow); }\n  :where(.jn-sidebar) { color: red; }\n  :where(.jn-button-group) .jn-button { x: y; }\n}\n',
      )
      const out = joineryParts(dist, 'test')
      assert.match(out, /\.wb-jn \{ --primary: black; \}/)
      assert.match(out, /\.wb-jn\.dark, \.dark \.wb-jn \{ --primary: white; \}/)
      assert.match(out, /--primary: #c2410c;/, 'the ember accent of the livery')
      assert.match(out, /:where\(\.jn-button\)/)
      assert.doesNotMatch(out, /jn-sidebar|jn-button-group|--tw-unused/)
      assert.match(out, /@property --tw-shadow/)
      writeFileSync(join(dist, 'joinery.css'), '@layer joinery {\n  :where(.jn-button) { background: url(x.png); }\n}\n')
      assert.throws(() => joineryParts(dist), /must not/)
    } finally {
      rmSync(dist, { recursive: true, force: true })
    }
  })

  test('joinery-parts.css loads no file', () => {
    const css = readFileSync(join(HERE, 'joinery-parts.css'), 'utf8')
    assert.doesNotMatch(css, /@import|url\(\s*["']?(?!data:)/i)
    assert.match(css, /^\.wb-jn \{/m)
  })
})

// NFR-1: no script of the bundle reads, keeps or sends a credential, or calls another origin.
const BUNDLE = join(HERE, 'out/bundle')
describe('the scripts of the built bundle (NFR-1)', { skip: existsSync(join(BUNDLE, 'index.html')) ? false : 'no bundle: run `node workbench-tree.mjs bundle`' }, () => {
  const scripts = () => {
    const out = []
    const walkDir = (dir, rel = '') => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const at = rel ? `${rel}/${e.name}` : e.name
        if (e.isDirectory()) walkDir(join(dir, e.name), at)
        else if (at.endsWith('.js')) out.push([at, readFileSync(join(dir, e.name), 'utf8')])
        else if (at.endsWith('.html'))
          for (const m of readFileSync(join(dir, e.name), 'utf8').matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) out.push([at, m[1]])
      }
    }
    walkDir(BUNDLE)
    return out
  }

  test('no cookie, no Authorization header, no fetch to another origin', () => {
    const bad = []
    for (const [at, js] of scripts()) {
      if (/document\.cookie/.test(js)) bad.push(`${at}: document.cookie`)
      if (/['"]authorization['"]/i.test(js)) bad.push(`${at}: an Authorization header`)
      if (/\bfetch\(\s*[`'"]https?:/.test(js)) bad.push(`${at}: a fetch to another origin`)
      if (/\b(?:localStorage|sessionStorage)\.setItem\(\s*[`'"](?!wb-|skillsaw-)/.test(js)) bad.push(`${at}: a stored key that is not wb- or skillsaw-`)
    }
    assert.deepEqual(bad, [])
  })

  test('each page loads parts.js, and the viewer declares the desktop permissions it uses', () => {
    const index = readFileSync(join(BUNDLE, 'index.html'), 'utf8')
    assert.match(index, /<script type="application\/json" id="claude-artifacts-manifest">\{"permissions":\["shortcuts","menu-bar"\]\}<\/script>/)
    const page = readFileSync(join(BUNDLE, 'skillsaw/prd/2026-12-04-kb-bundle/index.html'), 'utf8')
    const parts = `assets/${sha256(readFileSync(join(HERE, 'parts.js'))).slice(0, 12)}.js`
    assert.ok(existsSync(join(BUNDLE, parts)), parts)
    assert.match(page, new RegExp(`<script src="\\.\\./\\.\\./\\.\\./${parts}"></script>\\n(</body>)?[\\s\\S]{0,40}$`), 'parts.js comes last')
    assert.doesNotMatch(page, /assets\/[0-9a-f]+-mermaid\.min\.js/)
  })
})
