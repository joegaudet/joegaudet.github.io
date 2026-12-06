// The release kit (ember-workbench/release-kit/): the template, release-kit.json, and the
// --check that each Workbench repo runs. Run with `npm run test:release-kit` in _tests/.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

import { normalize, validate } from '../../ember-workbench/release-kit/registry.mjs'
import {
  KIT,
  PUBLISHES,
  check,
  copyKit,
  render,
  workflow,
  write,
} from '../../ember-workbench/release-kit/release-kit.mjs'

const KIT_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../ember-workbench/release-kit')
const TEMPLATE = readFileSync(join(KIT_DIR, 'templates/release.yml'), 'utf8')

const small = normalize({ repo: 'joegaudet/real-enums', npm: { packages: 'packages/*' } })
const FULL = {
  repo: 'joegaudet/ember-lattice',
  node: '24.11.1',
  npm: { packages: 'packages/*', tag: 'fixed', build: 'pnpm clean && pnpm build', legalFiles: ['LICENSE.md', 'NOTICE'] },
  pages: true,
  prebuild: 'pnpm prepack:native',
  pypi: [
    { dir: 'python/benchdog', name: 'benchdog' },
    { dir: 'python/benchdog-django', name: 'benchdog-django' },
  ],
  rubygems: [
    { dir: 'ruby/lattice-grid', name: 'lattice-grid' },
    { dir: 'ruby/benchdog-rails', name: 'benchdog-rails' },
  ],
}
const full = normalize(FULL)

/** The lines of one job: from `  name:` to the next job. */
function job(text, name) {
  const lines = text.split('\n')
  const start = lines.indexOf(`  ${name}:`, lines.indexOf('jobs:'))
  assert.notEqual(start, -1, `the job ${name} is in the workflow`)
  const end = lines.findIndex((line, i) => i > start && /^ {2}[\w-]+:$/.test(line))
  return lines.slice(start, end === -1 ? undefined : end).join('\n')
}
const jobs = text => [...text.slice(text.indexOf('\njobs:\n')).matchAll(/^ {2}([\w-]+):$/gm)].map(m => m[1])
const uncommented = text =>
  text
    .split('\n')
    .map(line => line.replace(/(^|\s)#.*$/, ''))
    .join('\n')

describe('render', () => {
  it('gives the version, tag and npm jobs, and nothing else, for a repo with only npm', () => {
    const text = render(TEMPLATE, small)
    assert.deepEqual(jobs(text), ['version', 'tag', 'npm'])
    assert.doesNotMatch(text, /@@|kit:/)
    assert.match(text, /node-version: 24$/m)
    assert.match(text, /fs\.readdirSync\('packages'\)/)
    assert.match(text, /^ {8}run: pnpm build$/m)
  })

  it('adds the pages job and one build line for each Python package and gem', () => {
    const text = render(TEMPLATE, full)
    assert.deepEqual(jobs(text), ['version', 'tag', 'npm', 'pages', 'pypi-build', 'pypi', 'rubygems-build', 'rubygems'])
    assert.doesNotMatch(text, /@@|kit:/)
    assert.match(text, /node-version: 24\.11\.1$/m)
    assert.match(text, /^ {8}run: pnpm clean && pnpm build$/m)
    const pypiBuild = job(text, 'pypi-build')
    assert.match(pypiBuild, /python -m build --outdir "\$GITHUB_WORKSPACE\/dist\/pypi" python\/benchdog$/m)
    assert.match(pypiBuild, /python -m build --outdir "\$GITHUB_WORKSPACE\/dist\/pypi" python\/benchdog-django$/m)
    assert.match(pypiBuild, /run: pnpm prepack:native$/m)
    const gems = job(text, 'rubygems-build')
    assert.match(gems, /\(cd ruby\/lattice-grid && gem build lattice-grid\.gemspec && mv lattice-grid-\*\.gem /)
    assert.match(gems, /\(cd ruby\/benchdog-rails && gem build benchdog-rails\.gemspec && mv benchdog-rails-\*\.gem /)
    assert.match(gems, /run: pnpm prepack:native$/m)
  })

  it('builds no Python or Ruby package when the lists are empty, and skips the prebuild', () => {
    const text = render(TEMPLATE, normalize({ repo: 'a/b', npm: { packages: 'packages/*' }, prebuild: 'x' }))
    assert.doesNotMatch(text, /pypi|rubygems|prepack|Prebuild/)
  })

  it('gives each job only the permissions it needs, and the publish rights only to publish jobs', () => {
    const text = render(TEMPLATE, full)
    assert.match(text, /^permissions: \{\}$/m)
    for (const name of jobs(text)) assert.match(job(text, name), /^ {4}permissions:$/m, name)
    const withToken = jobs(text).filter(name => /id-token: write/.test(job(text, name)))
    assert.deepEqual(withToken, ['npm', 'pypi', 'rubygems'])
    for (const name of ['pypi', 'rubygems']) {
      assert.match(job(text, name), /^ {4}environment: release$/m, name)
      assert.doesNotMatch(job(text, name), /contents:/, `${name} cannot read the repo`)
    }
    assert.doesNotMatch(uncommented(text), /PYPI_TOKEN|RUBYGEMS_API_KEY|password:/)
  })

  it('gives NPM_TOKEN only to the publish step of the npm job, as a fallback behind OIDC', () => {
    const text = render(TEMPLATE, full)
    const code = uncommented(text)
    assert.equal(code.match(/NPM_TOKEN/g).length, 1, 'one use of the secret')
    assert.equal(code.match(/NODE_AUTH_TOKEN/g).length, 1, 'one use of the variable')
    for (const name of jobs(text).filter(name => name !== 'npm')) assert.doesNotMatch(uncommented(job(text, name)), /NPM_TOKEN|NODE_AUTH_TOKEN/, name)
    const step = /- name: Publish each version that npm does not have\n((?: {8}.*\n)+)/.exec(job(text, 'npm'))?.[1]
    assert.ok(step, 'the publish step')
    assert.match(step, /^ {8}env:\n {10}NODE_AUTH_TOKEN: \$\{\{ secrets\.NPM_TOKEN \}\}\n/m)
    assert.match(step, /run: node scripts\/release-kit\/publish\.mjs/)
  })

  it('publishes only from a v* tag on main, after the tag check', () => {
    const text = render(TEMPLATE, full)
    assert.match(job(text, 'tag'), /^ {4}if: startsWith\(github\.ref, 'refs\/tags\/v'\)$/m)
    assert.match(job(text, 'tag'), /git merge-base --is-ancestor "\$GITHUB_SHA" origin\/main/)
    assert.match(job(text, 'npm'), /^ {4}needs: tag$/m)
    assert.match(job(text, 'pypi-build'), /^ {4}needs: tag$/m)
    assert.match(job(text, 'rubygems-build'), /^ {4}needs: tag$/m)
    assert.match(job(text, 'pypi'), /^ {4}needs: pypi-build$/m)
    assert.match(job(text, 'rubygems'), /^ {4}needs: rubygems-build$/m)
    assert.match(job(text, 'version'), /^ {4}if: github\.ref == 'refs\/heads\/main' && vars\.RELEASE_APP_CLIENT_ID != ''$/m)
    assert.doesNotMatch(uncommented(job(text, 'version')), PUBLISHES)
    // changesets/action publishes only when it has a publish script.
    assert.doesNotMatch(uncommented(job(text, 'version')), /publish/)
    // The publish jobs run only when the build job found a new version.
    assert.match(job(text, 'pypi'), /if: needs\.pypi-build\.outputs\.publish == 'true'/)
    assert.match(job(text, 'rubygems'), /if: needs\.rubygems-build\.outputs\.publish == 'true'/)
  })

  it('pins each action by commit SHA, with the version in a comment', () => {
    const uses = [...render(TEMPLATE, full).matchAll(/uses: (.+)$/gm)].map(m => m[1])
    assert.ok(uses.length > 10)
    for (const use of uses) assert.match(use, /^[\w-]+\/[\w-]+@[0-9a-f]{40} # v\d/, use)
  })

  it('names the RubyGems.org owner of a new gem only when release-kit.json gives one', () => {
    // RubyGems.org creates a gem through a pending trusted publisher only when the workflow
    // names the account that owns it. A key with an owner still pushes gems that exist.
    const step = text =>
      /- name: Get a short-lived RubyGems\.org key through OIDC\n((?: {8}.*\n|#.*\n)+)/.exec(job(text, 'rubygems'))?.[1]
    const withOwner = render(TEMPLATE, normalize({ ...FULL, rubygemsOwner: '257293' }))
    assert.match(step(withOwner), /^ {8}with:\n(?: {10}#.*\n)* {10}owner: '257293'$/m)
    assert.doesNotMatch(withOwner, /@@|kit:/)
    assert.doesNotMatch(step(render(TEMPLATE, full)), /owner|with:/)
  })

  it('refuses a template with an unknown value or flag, or a block with no end', () => {
    assert.throws(() => render('a: @@nope@@', small), /unknown value "@@nope@@"/)
    assert.throws(() => render('# kit:if nope\n# kit:end', small), /unknown flag "nope"/)
    assert.throws(() => render('# kit:if pages\nx', small), /has no "# kit:end"/)
    assert.throws(() => render('x\n# kit:end', small), /has no start/)
  })
})

// release.yml's tag check, run as the workflow runs it, in a throwaway workspace.
function checkTag(version, packages) {
  const lines = render(TEMPLATE, small).split('\n')
  const start = lines.findIndex(line => line.includes("<<'JS'"))
  const end = lines.findIndex((line, i) => i > start && line.trim() === 'JS')
  const body = lines.slice(start + 1, end)
  const indent = Math.min(...body.filter(l => l.trim()).map(l => l.match(/^ */)[0].length))
  const root = mkdtempSync(join(tmpdir(), 'release-tag-'))
  try {
    writeFileSync(join(root, 'check.cjs'), body.map(l => l.slice(indent)).join('\n'))
    for (const [dir, manifest] of Object.entries(packages)) {
      mkdirSync(join(root, 'packages', dir), { recursive: true })
      writeFileSync(join(root, 'packages', dir, 'package.json'), JSON.stringify(manifest))
    }
    // A folder without a package.json (a stray build directory) is not a package.
    mkdirSync(join(root, 'packages', 'stray'), { recursive: true })
    const run = spawnSync(process.execPath, ['check.cjs', version], { cwd: root, encoding: 'utf8' })
    return { status: run.status, output: run.stdout + run.stderr }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

describe('the tag check', () => {
  it("passes when every public package has the tag's version", () => {
    const { status } = checkTag('1.0.0', {
      ember: { name: '@x/ember', version: '1.0.0' },
      core: { name: '@x/core', version: '1.0.0' },
      // Private packages are never published, so their version does not matter.
      parity: { name: 'parity', version: '0.0.0', private: true },
    })
    assert.equal(status, 0)
  })

  it('names every public package whose version differs', () => {
    const { status, output } = checkTag('1.1.0', {
      ember: { name: '@x/ember', version: '1.1.0' },
      core: { name: '@x/core', version: '1.0.0' },
      virtual: { name: '@x/virtual', version: '1.0.0' },
    })
    assert.equal(status, 1)
    assert.match(output, /::error::@x\/core is 1\.0\.0, tag is v1\.1\.0/)
    assert.match(output, /::error::@x\/virtual is 1\.0\.0, tag is v1\.1\.0/)
    assert.doesNotMatch(output, /@x\/ember is/)
  })

  it('compares prerelease versions exactly', () => {
    const packages = { ember: { name: '@x/ember', version: '1.1.0-next.0' } }
    assert.equal(checkTag('1.1.0-next.0', packages).status, 0)
    assert.equal(checkTag('1.1.0', packages).status, 1)
  })
})

describe('release-kit.json', () => {
  it('accepts the settings of the plan', () => {
    assert.deepEqual(
      validate({
        repo: 'joegaudet/ember-lattice',
        npm: { packages: 'packages/*', tag: 'fixed' },
        prebuild: 'pnpm prepack:native',
        pypi: [{ dir: 'python/lattice-grid', name: 'lattice-grid' }],
        rubygems: [{ dir: 'ruby/lattice-grid', name: 'lattice-grid' }],
      }),
      [],
    )
  })

  it('names each problem', () => {
    const problems = validate({
      repo: 'lattice',
      npm: { packages: 'packages', tag: 'independent', extra: 1 },
      pages: 'yes',
      prebuild: 'a\nb',
      pypi: [{ dir: '../x' }],
      rubygems: {},
      rubygemsOwner: 'josephgaudet',
      other: true,
    })
    for (const text of [
      /unknown key "other"/,
      /"repo" must be "owner\/name"/,
      /unknown key "npm\.extra"/,
      /"npm\.packages" must be a folder/,
      /"npm\.tag" can only be "fixed"/,
      /"pages" must be true or false/,
      /"prebuild" must be one line/,
      /pypi\[0\] needs a "dir"/,
      /pypi\[0\] needs a "name"/,
      /"rubygems" must be a list/,
      /"rubygemsOwner" must be the ID of a RubyGems\.org account/,
    ])
      assert.ok(problems.some(p => text.test(p)), `${text} in ${problems.join('; ')}`)
  })

  it('takes a RubyGems.org owner only with a gem to publish', () => {
    const gems = { repo: 'a/b', npm: { packages: 'packages/*' }, rubygems: [{ dir: 'ruby/x', name: 'x' }] }
    assert.deepEqual(validate({ ...gems, rubygemsOwner: '257293' }), [])
    assert.deepEqual(normalize({ ...gems, rubygemsOwner: 257293 }).rubygemsOwner, '257293')
    assert.match(
      validate({ repo: 'a/b', npm: { packages: 'packages/*' }, rubygemsOwner: '257293' }).join('\n'),
      /"rubygemsOwner" needs a gem in "rubygems"/,
    )
  })

  it('fills in the defaults', () => {
    assert.deepEqual(normalize({ repo: 'a/b', npm: { packages: 'pkgs/*' }, rubygems: [{ dir: 'ruby/x', name: 'x' }] }), {
      repo: 'a/b',
      slug: 'b',
      node: '24',
      npm: { packages: 'pkgs/*', packagesDir: 'pkgs', tag: 'fixed', build: 'pnpm build', legalFiles: [] },
      pages: false,
      prebuild: null,
      pypi: [],
      rubygems: [{ dir: 'ruby/x', name: 'x', gemspec: 'x.gemspec' }],
      rubygemsOwner: null,
    })
  })
})

describe('a repo with a copy of the kit', () => {
  const repo = async (config = { repo: 'joegaudet/example', npm: { packages: 'packages/*' } }) => {
    const root = mkdtempSync(join(tmpdir(), 'release-kit-repo-'))
    writeFileSync(join(root, 'release-kit.json'), JSON.stringify(config))
    mkdirSync(join(root, '.github/workflows'), { recursive: true })
    writeFileSync(join(root, '.github/workflows/ci.yml'), 'name: ci\njobs:\n  test:\n    steps:\n      - run: pnpm test\n')
    await copyKit(root, KIT_DIR)
    write(root)
    return root
  }

  it('is current after --from', async () => {
    const root = await repo()
    try {
      assert.deepEqual(check(root), [])
      const lock = JSON.parse(readFileSync(join(root, 'scripts/release-kit/lock.json'), 'utf8'))
      assert.deepEqual(Object.keys(lock.files).sort(), [...KIT].sort())
      assert.equal(readFileSync(join(root, '.github/workflows/release.yml'), 'utf8'), workflow(root))
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('finds a hand edit of the copy, an old release.yml and a missing release.yml', async () => {
    const root = await repo()
    try {
      writeFileSync(join(root, 'scripts/release-kit/publish.mjs'), '// edited\n')
      writeFileSync(join(root, '.github/workflows/release.yml'), 'name: release\n')
      assert.deepEqual(check(root), [
        'scripts/release-kit/publish.mjs has a hand edit: change the source, then copy the kit again',
        '.github/workflows/release.yml is not current: run node scripts/release-kit/release-kit.mjs',
      ])
      unlinkSync(join(root, '.github/workflows/release.yml'))
      assert.ok(check(root).includes('.github/workflows/release.yml is missing: each trusted publisher names this file'))
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('refuses bootstrap-publish.yml, another workflow that publishes, and the old scripts', async () => {
    const root = await repo()
    try {
      writeFileSync(join(root, '.github/workflows/bootstrap-publish.yml'), 'name: bootstrap\n')
      writeFileSync(
        join(root, '.github/workflows/sneaky.yml'),
        'jobs:\n  a:\n    steps:\n      - run: npm publish\n        env:\n          NODE_AUTH_TOKEN: x\n',
      )
      // A comment that names npm publish is not a publish.
      writeFileSync(join(root, '.github/workflows/pages.yml'), '# npm publish happens in release.yml\nname: pages\n')
      mkdirSync(join(root, 'scripts'), { recursive: true })
      writeFileSync(join(root, 'scripts/publish.mjs'), '')
      assert.deepEqual(check(root), [
        '.github/workflows/bootstrap-publish.yml publishes with a token: delete it (claim.mjs claims a new name)',
        '.github/workflows/sneaky.yml publishes or names a registry token: only release.yml publishes',
        'scripts/publish.mjs is replaced by scripts/release-kit/: delete it',
      ])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('writes release.yml again when release-kit.json changes', async () => {
    const root = await repo()
    try {
      writeFileSync(
        join(root, 'release-kit.json'),
        JSON.stringify({ repo: 'joegaudet/example', npm: { packages: 'packages/*' }, pages: true }),
      )
      assert.deepEqual(check(root), ['.github/workflows/release.yml is not current: run node scripts/release-kit/release-kit.mjs'])
      assert.equal(write(root), true)
      assert.equal(write(root), false)
      assert.deepEqual(check(root), [])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('reports an invalid release-kit.json, and no other problem', async () => {
    const root = await repo()
    try {
      writeFileSync(join(root, 'release-kit.json'), JSON.stringify({ repo: 'x', npm: { packages: 'packages/*' } }))
      assert.deepEqual(check(root), ['release-kit.json: "repo" must be "owner/name"'])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
