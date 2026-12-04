import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import {
  anchorsOf,
  convert,
  defaultCli,
  finish,
  firstSentence,
  githubSlug,
  linkAdrMentions,
  placeSections,
  prdPage,
  rewriteHref,
  rewriteRefs,
  splitDoc,
  statusState,
  takeAdrMeta,
} from './convert-md.mjs'

const ctx = (over = {}) => ({
  root: '/nowhere',
  from: 'docs/adr/0001-a.md',
  out: 'docs/adr/0001-a/index.html',
  pages: new Map([
    ['docs/adr/0001-a.md', { out: 'docs/adr/0001-a/index.html', anchors: new Map([['evidence', 'md-evidence']]) }],
    ['docs/plan.md', { out: 'docs/prd/2026-12-01-plan/index.html', anchors: new Map([['4-architecture', 'md-4-architecture']]) }],
  ]),
  repo: 'me/tool',
  branch: 'main',
  warn: () => {},
  ...over,
})

describe('the Markdown parts', () => {
  it('splits the title, the text before the first section and each section', () => {
    const doc = splitDoc('# 0001: A thing\n\nIntro.\n\n## Context\n\nWhy.\n\n### Detail\n\nMore.\n\n## Decision\n\nDo it.\n')
    assert.equal(doc.title.text, '0001: A thing')
    assert.deepEqual(doc.preamble.filter(t => t.type !== 'space').map(t => t.text), ['Intro.'])
    assert.deepEqual(doc.sections.map(s => s.text), ['Context', 'Decision'])
    assert.ok(doc.sections[0].tokens.some(t => t.type === 'heading' && t.text === 'Detail'))
  })

  it('makes the anchors that GitHub makes', () => {
    assert.equal(githubSlug('4.5 Tracked (the API)'), '45-tracked-the-api')
    assert.equal(githubSlug('Amendment 1 (2026-12-01, accepted)'), 'amendment-1-2026-12-01-accepted')
  })
})

describe('the status of an ADR', () => {
  it('reads a Status section', () => {
    const m = takeAdrMeta(splitDoc('# 0001: A\n\n## Status\n\nAccepted (M0, spike S1).\n\n## Context\n\nX.\n'))
    assert.equal(m.status, 'Accepted (M0, spike S1).')
    assert.deepEqual(m.doc.sections.map(s => s.text), ['Context'])
  })

  it('reads Status and Date list items, and keeps the other items', () => {
    const m = takeAdrMeta(splitDoc('# ADR 0001: A\n\n- Status: Accepted (2026-12-01, by the maintainer).\n  A CI job checks it.\n- Date: 2026-12-01\n- Spike: S1\n\n## Context\n\nX.\n'))
    assert.equal(m.status, 'Accepted (2026-12-01, by the maintainer). A CI job checks it.')
    assert.equal(m.date, '2026-12-01')
    assert.equal(m.doc.preamble.find(t => t.type === 'list').items.map(i => i.text).join(), 'Spike: S1')
  })

  it('reads a Status line, and gives the state', () => {
    const m = takeAdrMeta(splitDoc('# ADR 0027: A\n\nStatus: accepted, 2026-12-02.\n\n## Context\n\nX.\n'))
    assert.equal(m.status, 'accepted, 2026-12-02.')
    assert.equal(m.date, '2026-12-02')
    assert.equal(m.doc.preamble.filter(t => t.type !== 'space').length, 0)
    assert.equal(statusState('Proposed (plan, 2026-12-02). M0 confirms it.'), 'proposed')
    assert.equal(statusState('Superseded by ADR 0012.'), 'superseded')
    assert.equal(statusState('No word here'), '')
  })
})

describe('the place of each section', () => {
  it('puts the ADR parts in the ADR sections, and an unknown part after the part before it', () => {
    const doc = splitDoc('# A\n\n## Context\n\n## Decision\n\n## Grid extension points\n\n## Amendment 1 (2026-12-01)\n\n## Evidence\n\n## Limits\n\n## Consequences\n')
    assert.deepEqual(
      placeSections('adr', doc.sections).map(s => s.id),
      ['context', 'decision', 'decision', 'decision', 'confirmation', 'consequences', 'consequences'],
    )
  })

  it('puts the plan parts in the PRD sections, the proposed design by default, and obeys a map', () => {
    const heads = ['1. Terms', '2. Decisions (from the 20 answers)', '3. Name: Millwork', '4. Architecture', '6. Risks and spikes', '7. Milestones', '9. Open questions', 'Marketing site and demo', 'Not in v1 (later)', 'Deploy', 'Definition of done for every component', 'Goal', 'Non-goals']
    const doc = splitDoc(heads.map(h => `## ${h}\n\nx\n`).join('\n'))
    assert.deepEqual(placeSections('prd', doc.sections).map(s => s.id), [
      'glossary', 'alternatives', 'summary', 'proposed', 'risks', 'work-items', 'open-questions', 'ui', 'future-work', 'rollout', 'requirements', 'goals', 'goals',
    ])
    assert.equal(placeSections('prd', doc.sections, { '4. Architecture': 'landscape' })[3].id, 'landscape')
  })
})

describe('links', () => {
  it('sends a converted file to its page, another file to GitHub and a URL nowhere', () => {
    const warnings = []
    const c = ctx({ warn: w => warnings.push(w) })
    assert.equal(rewriteHref('../plan.md#4-architecture', c), '../../prd/2026-12-01-plan/index.html#md-4-architecture')
    assert.equal(rewriteHref('#evidence', c), '#md-evidence')
    assert.equal(rewriteHref('https://example.com/x.md', c), 'https://example.com/x.md')
    assert.equal(rewriteHref('../../packages/core/src/a.ts#L3', c), 'https://github.com/me/tool/blob/main/packages/core/src/a.ts#L3')
    assert.equal(rewriteHref('/README.md', c), 'https://github.com/me/tool/blob/main/README.md')
    assert.equal(warnings.length, 2) // the two files do not exist in /nowhere
    assert.equal(rewriteHref('../../../x', c), '../../../x')
  })

  it('links "ADR 0002" in text, but not in a link or in code', () => {
    const html = '<p>See ADR 0002 and ADR-0003. <code>ADR 0002</code> <a href="x">ADR 0002</a> ADR 0009</p>'
    assert.equal(
      linkAdrMentions(html, n => (n === '0009' ? undefined : `../${n}/index.html`)),
      '<p>See <a href="../0002/index.html">ADR 0002</a> and <a href="../0003/index.html">ADR-0003</a>. <code>ADR 0002</code> <a href="x">ADR 0002</a> ADR 0009</p>',
    )
  })

  it('changes the references in other files, and reports a bare name', () => {
    const moved = new Map([
      ['docs/plan.md', { out: 'docs/prd/2026-12-01-plan/index.html', anchors: new Map([['4-architecture', 'md-4-architecture']]) }],
      ['docs/adr/0004-floor.md', { out: 'docs/adr/0004-floor/index.html', anchors: new Map() }],
    ])
    const plan = { repo: 'me/tool', pagesUrl: 'https://example.com/tool' }
    const md = [
      'The plan: [docs/plan.md](docs/plan.md#4-architecture).',
      '[ref]: ./docs/adr/0004-floor.md',
      'See https://github.com/me/tool/blob/main/docs/adr/0004-floor.md and 0004-floor.md.',
      '| `docs/plan.md` | The plan |',
    ].join('\n')
    const r = rewriteRefs(md, 'README.md', moved, plan)
    assert.equal(
      r.text,
      [
        'The plan: [docs/prd/2026-12-01-plan/index.html](https://example.com/tool/docs/prd/2026-12-01-plan/index.html#md-4-architecture).',
        '[ref]: https://example.com/tool/docs/adr/0004-floor/index.html',
        'See https://example.com/tool/docs/adr/0004-floor/index.html and 0004-floor.md.',
        '| `docs/prd/2026-12-01-plan/index.html` | The plan |',
      ].join('\n'),
    )
    assert.deepEqual(r.left, ['0004-floor.md'])
    const ts = rewriteRefs('// The matrix is in docs/adr/0004-floor.md and ../adr/0004-floor.md.', 'docs/x/a.ts', moved, plan)
    assert.equal(ts.text, '// The matrix is in docs/adr/0004-floor/index.html and ../adr/0004-floor/index.html.')
  })
})

describe('the lead', () => {
  it('is the first sentence, not a line of dates', () => {
    const doc = splitDoc('Date: 2026-12-01. Status: draft.\n\nMillwork turns `a<b>` into parts. It gives two things.\n')
    assert.equal(firstSentence(doc.preamble, ctx()), 'Millwork turns <code>a&lt;b&gt;</code> into parts.')
  })

  it('is not a label paragraph or the list under it', () => {
    const doc = splitDoc('Date: 2026-12-01.\n\n**Changes**\n\n- 2026-12-02: A change.\n\nLattice is one grid. More.\n')
    assert.equal(firstSentence(doc.preamble, ctx()), 'Lattice is one grid.')
    assert.equal(firstSentence(splitDoc('- Use X. Then Y.\n').preamble, ctx()), 'Use X.')
  })
})

describe('a named lead', () => {
  it('uses a sentence that the plan names, and refuses one that is not text of the file', () => {
    const doc = splitDoc('# Plan\n\nStatus: built.\n\n## The idea\n\nYou own the `code`. More.\n')
    const template = '<title>T</title>\n<h1>T</h1>\n<p class="lead">{{L}}</p>\n<section id="summary">\n  <h2>Summary</h2>\n  <p>x</p>\n</section>'
    const page = lead =>
      prdPage({ template, titleText: 'Plan', titleTokens: doc.title.tokens, doc, state: 'shipped', owner: 'Sam', created: '2026-12-01', updated: '2026-12-01', related: 'None', changes: [], from: 'docs/plan.md', commit: 'abc', ctx: ctx({ from: 'docs/plan.md' }), lead })
    assert.match(page('You own the `code`.'), /<p class="lead">You own the <code>code<\/code>\.<\/p>/)
    assert.match(page(undefined), /<p class="lead">Not recorded in the original plan\.<\/p>/)

    const root = mkdtempSync(join(tmpdir(), 'convert-lead-'))
    try {
      mkdirSync(join(root, 'docs'))
      writeFileSync(join(root, 'docs/plan.md'), '# Plan\n\nYou own the\n`code`.\n')
      execFileSync('git', ['-C', root, 'init', '-q'])
      execFileSync('git', ['-C', root, '-c', 'user.name=S', '-c', 'user.email=s@example.com', 'commit', '-q', '--allow-empty', '-m', 'x'])
      const plan = lead => ({ repo: 'me/tool', owner: 'Sam', prd: [{ from: 'docs/plan.md', slug: 'plan', status: 'shipped', lead }] })
      assert.throws(() => convert(root, plan('Not in the file.'), { today: '2026-12-04' }), /the lead is not text of the file/)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})

describe('a repo, end to end', () => {
  const root = mkdtempSync(join(tmpdir(), 'convert-md-'))
  after(() => rmSync(root, { recursive: true, force: true }))

  it('writes the pages, the tree and the references, and the checks fail only on the gaps', () => {
    const write = (path, text) => {
      mkdirSync(join(root, path, '..'), { recursive: true })
      writeFileSync(join(root, path), text)
    }
    write('docs/plan.md', '# Tool: plan\n\nDate: 2026-11-30.\n\nTool does a thing. More.\n\n## 1. Terms\n\nA term.\n\n## 2. Decisions (from the answers)\n\n- Use X. See [ADR 0001](adr/0001-use-x.md).\n\n## 3. Architecture\n\n### 3.1 Parts\n\nParts.\n\n## 4. Risks and open items\n\n- A risk.\n')
    write('docs/adr/0001-use-x.md', '# 0001: Use `X<T>`\n\n## Status\n\nAccepted (M0). Plan section 3.\n\n## Context\n\nThe [plan](../plan.md#3-architecture) needs X.\n\n## Decision\n\n- Tool uses X. ADR 0002 adds Y.\n\n## Consequences\n\n- Good.\n\n## Evidence\n\n- `src/x.ts`\n')
    write('docs/adr/0002-add-y.md', '# 0002: Add Y\n\n## Status\n\nAccepted. Adds to ADR 0001.\n\n## Decision\n\nY.\n')
    write('README.md', 'See [the plan](docs/plan.md) and docs/adr/0001-use-x.md.\n')
    write('src/x.ts', '// docs/adr/0002-add-y.md\nexport {}\n')
    const g = (...a) => execFileSync('git', ['-C', root, ...a], { stdio: 'pipe' })
    g('init', '-q', '-b', 'main')
    g('-c', 'user.name=Sam Smith', '-c', 'user.email=sam@example.com', 'add', '.')
    g('-c', 'user.name=Sam Smith', '-c', 'user.email=sam@example.com', 'commit', '-q', '-m', 'Add the docs')
    const plan = {
      repo: 'me/tool', branch: 'main', owner: 'Sam Smith', pagesUrl: 'https://example.com/tool',
      livery: { name: 'Tool', accent: '#123456' },
      up: { title: 'Bench', url: 'https://bench.example.com/kb/' },
      tree: { title: 'Tool knowledge base', groups: [{ id: 'plan', title: 'Plan' }] },
      prd: [{ from: 'docs/plan.md', slug: 'tool-plan', status: 'shipped' }],
      adr: { from: 'docs/adr', prd: 'docs/plan.md' },
    }
    const cli = defaultCli()
    const { pages, warnings } = convert(root, plan, { cli, today: '2026-12-04' })
    assert.deepEqual(pages.map(p => p.out), [
      'docs/prd/2026-11-30-tool-plan/index.html',
      'docs/adr/0001-use-x/index.html',
      'docs/adr/0002-add-y/index.html',
    ])
    assert.deepEqual(warnings, [])
    const left = finish(root, plan, pages, cli)
    assert.deepEqual(left, [])
    for (const p of pages) assert.equal(existsSync(join(root, p.from)), false)

    const adr = readFileSync(join(root, 'docs/adr/0001-use-x/index.html'), 'utf8')
    assert.match(adr, /<h1>Use <code>X&lt;T&gt;<\/code><\/h1>/)
    assert.match(adr, /<p class="lead">Tool uses X\.<\/p>/)
    assert.match(adr, /<dd data-meta="prd"><a href="\.\.\/\.\.\/prd\/2026-11-30-tool-plan\/index.html">PRD<\/a><\/dd>/)
    assert.match(adr, /href="\.\.\/\.\.\/prd\/2026-11-30-tool-plan\/index.html#md-3-architecture"/)
    assert.match(adr, /<a href="\.\.\/0002-add-y\/index.html">ADR 0002<\/a> adds Y/)
    assert.match(adr, /<h3 id="md-evidence">Evidence<\/h3>/)
    assert.match(adr, /Status in the Markdown file: Accepted \(M0\)\. Plan section 3\./)
    assert.deepEqual(JSON.parse(readFileSync(join(root, 'docs/tree.json'), 'utf8')).up, plan.up)
    const y = readFileSync(join(root, 'docs/adr/0002-add-y/index.html'), 'utf8')
    assert.match(y, /<dd data-meta="related"><a href="\.\.\/0001-use-x\/index.html">ADR-0001<\/a><\/dd>/)
    assert.match(y, /<section id="context">\s*<h2>Context<\/h2>\s*<p>Not recorded in the original ADR\.<\/p>/)
    const prd = readFileSync(join(root, 'docs/prd/2026-11-30-tool-plan/index.html'), 'utf8')
    assert.match(prd, /<p class="lead">Tool does a thing\.<\/p>/)
    assert.match(prd, /<section id="glossary">\s*<h2>Glossary<\/h2>\s*<h3 id="md-1-terms">1\. Terms<\/h3>/)
    assert.match(prd, /<h4 id="md-31-parts">3\.1 Parts<\/h4>/)
    assert.match(prd, /The original plan lists its open items under Risks\./)
    assert.doesNotMatch(prd, /id="compliance"/)

    assert.equal(
      readFileSync(join(root, 'README.md'), 'utf8'),
      'See [the plan](https://example.com/tool/docs/prd/2026-11-30-tool-plan/index.html) and docs/adr/0001-use-x/index.html.\n',
    )
    assert.equal(readFileSync(join(root, 'src/x.ts'), 'utf8'), '// docs/adr/0002-add-y/index.html\nexport {}\n')

    const sk = (...a) => {
      try {
        return execFileSync(process.execPath, [cli, ...a], { cwd: root, encoding: 'utf8' })
      } catch (e) {
        return e.stdout
      }
    }
    assert.equal(
      sk('tree', 'show'),
      [
        'Plan',
        '  prd/2026-11-30-tool-plan  shipped  Tool: plan',
        '    adr/0001-use-x  accepted  Use X<T>',
        '    adr/0002-add-y  accepted  Add Y',
        '',
      ].join('\n'),
    )
    assert.match(sk('tree', 'check'), /ok/)
    const adrCheck = sk('adr', 'check', 'docs/adr/0001-use-x/index.html')
    assert.deepEqual(adrCheck.trim().split('\n').slice(1).map(l => l.trim()), [
      '- #drivers needs at least one li with an id such as D-1',
      '- #options needs at least two options (article.option)',
      '- #options needs a table.matrix with a score for each option and each driver',
      '- #decision needs p.chosen with data-option="OPT-n"',
      '- #consequences needs ul.consequences with at least one item',
    ])
  })
})
