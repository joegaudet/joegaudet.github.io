// node --test ember-workbench/_release/ship-bench.test.mjs
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import {
  checksState,
  DEFAULT_NATIVE_VERSION,
  enableRepo,
  gemVersion,
  hasOwnerInput,
  latestVersionTag,
  npmOrgExists,
  needsNpm,
  parseArgs,
  pyprojectVersion,
  released,
  setFooterSlug,
  setGemVersion,
  setPyprojectVersion,
  steps,
  tillFooter,
  toolStatus,
} from './ship-bench.mjs'

describe('parseArgs', () => {
  it('has the defaults', () => {
    assert.deepEqual(parseArgs([]), {
      check: false, yes: false, only: null, nativeVersion: DEFAULT_NATIVE_VERSION, browser: 'chrome', help: false,
    })
  })

  it('reads each option', () => {
    const opts = parseArgs(['--check', '--yes', '--only', 'npm-orgs, till-pages', '--native-version', '1.2.3', '--browser', 'chromium'])
    assert.deepEqual(opts.only, ['npm-orgs', 'till-pages'])
    assert.equal(opts.nativeVersion, '1.2.3')
    assert.equal(opts.browser, 'chromium')
    assert.ok(opts.check && opts.yes)
  })

  it('refuses a bad value', () => {
    assert.throws(() => parseArgs(['--native-version', 'v1']), /must be like 0\.1\.0/)
    assert.throws(() => parseArgs(['--browser', 'firefox']), /chrome or chromium/)
    assert.throws(() => parseArgs(['--only']), /--only needs a value/)
    assert.throws(() => parseArgs(['--merge']), /unknown argument --merge/)
  })
})

describe('checksState', () => {
  const run = (status, conclusion = null) => ({ status, conclusion })
  it('is none with no check', () => assert.equal(checksState([], []), 'none'))
  it('is pending while a check runs', () => assert.equal(checksState([run('completed', 'success'), run('in_progress')]), 'pending'))
  it('is pending while a status is pending', () => assert.equal(checksState([run('completed', 'success')], [{ state: 'pending' }]), 'pending'))
  it('is fail when one check fails, even while others run', () => {
    assert.equal(checksState([run('completed', 'failure'), run('queued')]), 'fail')
    assert.equal(checksState([], [{ state: 'error' }]), 'fail')
  })
  it('is pass when each check passes or skips', () => {
    assert.equal(checksState([run('completed', 'success'), run('completed', 'skipped'), run('completed', 'neutral')], [{ state: 'success' }]), 'pass')
  })
})

describe('latestVersionTag', () => {
  it('takes the highest version, not the last in the list', () => {
    const refs = (tags) => tags.map((t) => ({ ref: `refs/tags/${t}` }))
    assert.equal(latestVersionTag(refs(['v1.1.0', 'v1.0.10', 'v1.2.0-rc.1', 'bench-2026-12-01', 'v1.0.9'])), 'v1.1.0')
    assert.equal(latestVersionTag(refs(['v1.0.10', 'v1.0.9'])), 'v1.0.10')
  })
  it('is null with no tag', () => assert.equal(latestVersionTag([]), null))
})

describe('hasOwnerInput', () => {
  it('finds the owner input of the gem job', () => {
    assert.ok(hasOwnerInput("      - uses: rubygems/configure-rubygems-credentials@v1\n        with:\n          owner: '257293'\n"))
  })
  it('is false for the release.yml before the fix', () => {
    assert.equal(hasOwnerInput('      - uses: rubygems/configure-rubygems-credentials@v1\n'), false)
    assert.equal(hasOwnerInput(null), false)
  })
})

describe('released', () => {
  it('is false for no version and for the stub of claim.mjs', () => {
    assert.equal(released(null), false)
    assert.equal(released('0.0.0'), false)
    assert.equal(released('0.1.0'), true)
  })
})

describe('versions', () => {
  const rb = '# frozen_string_literal: true\n\nmodule Foreman\n  module Harness\n    VERSION = "0.0.0"\n  end\nend\n'
  const toml = '[build-system]\nrequires = ["hatchling"]\nversion = "9.9.9"\n\n[project]\nname = "foreman-fastapi"\nversion = "0.0.0"\n\n[tool.x]\nversion = "1.0.0"\n'

  it('sets the gem version', () => {
    assert.equal(gemVersion(setGemVersion(rb, '0.1.0')), '0.1.0')
    assert.equal(setGemVersion(rb, '0.1.0'), rb.replace('0.0.0', '0.1.0'))
    assert.throws(() => setGemVersion('module X; end', '0.1.0'), /no VERSION/)
  })

  it('sets only the version of the [project] table', () => {
    const out = setPyprojectVersion(toml, '0.1.0')
    assert.equal(pyprojectVersion(out), '0.1.0')
    assert.equal(out, toml.replace('version = "0.0.0"', 'version = "0.1.0"'))
    assert.throws(() => setPyprojectVersion('[tool.x]\nversion = "1"\n', '0.1.0'), /no version/)
  })
})

describe('enableRepo', () => {
  const text = [
    'joegaudet/till:~/dev/till',
    '# Foreman ships first with its own script (scripts/ship-foreman.sh). Add it here after that:',
    '# joegaudet/foreman:~/dev/foreman',
    '',
  ].join('\n')

  it('puts the line in force and removes the note above it', () => {
    assert.equal(enableRepo(text, 'joegaudet/foreman'), 'joegaudet/till:~/dev/till\njoegaudet/foreman:~/dev/foreman\n')
  })
  it('changes nothing when the line is in force', () => {
    const done = 'joegaudet/foreman:~/dev/foreman\n'
    assert.equal(enableRepo(done, 'joegaudet/foreman'), done)
  })
  it('stops when there is no line for the repo', () => {
    assert.throws(() => enableRepo('joegaudet/till:~/dev/till\n', 'joegaudet/foreman'), /no line for joegaudet\/foreman/)
  })
  it('works on the repos.txt of the site', () => {
    const real = readFileSync(new URL('./repos.txt', import.meta.url), 'utf8')
    const out = enableRepo(real, 'joegaudet/foreman')
    assert.match(out, /^joegaudet\/foreman:~\/dev\/foreman$/m)
    assert.doesNotMatch(out, /ships first/)
  })
})

describe('setFooterSlug', () => {
  it('sets the slug and removes the logo', () => {
    const text = '{\n  "slug": null,\n  "name": "Till",\n  "logo": "logo.svg",\n  "links": [\n    ["Guide", "guide/"]\n  ]\n}\n'
    assert.equal(setFooterSlug(text, 'till'), '{\n  "slug": "till",\n  "name": "Till",\n  "links": [\n    ["Guide", "guide/"]\n  ]\n}\n')
  })
})

describe('toolStatus', () => {
  it('reads the status of a tool in tools.mjs', () => {
    const real = readFileSync(new URL('../../_tests/tools.mjs', import.meta.url), 'utf8')
    assert.equal(toolStatus(real, 'switchyard'), 'shipped')
    assert.equal(toolStatus(real, 'nothing'), null)
    const text = "  { id: 'till', name: 'Till', group: 'config', status: 'bench', anywhere: true,\n    links: { github: 'x' } },"
    assert.equal(toolStatus(text, 'till'), 'bench')
  })
})

describe('tillFooter', () => {
  it('sets the slug, syncs the footer kit from the site, then builds the pages', () => {
    const dir = mkdtempSync(join(tmpdir(), 'till-'))
    writeFileSync(join(dir, 'workbench-footer.json'), '{\n  "slug": null,\n  "name": "Till",\n  "logo": "logo.svg",\n  "links": []\n}\n')
    const calls = []
    tillFooter(dir, '/kit', (cmd, args, opts) => calls.push([cmd, ...args, opts.cwd]))
    assert.equal(JSON.parse(readFileSync(join(dir, 'workbench-footer.json'), 'utf8')).slug, 'till')
    assert.deepEqual(calls, [
      ['node', 'scripts/workbench-footer/footer.mjs', '--from', '/kit', dir],
      ['node', 'scripts/build-site.mjs', dir],
    ])
  })
})

describe('steps', () => {
  const names = steps(parseArgs([])).map((s) => s.name)

  it('has the steps of the help text, in the same order', () => {
    const head = readFileSync(new URL('./ship-bench.mjs', import.meta.url), 'utf8').split('\nimport ')[0]
    const listed = [...head.matchAll(/^\/\/ {3}([a-z]+-[a-z]+)\s{2,}/gm)].map((m) => m[1])
    assert.deepEqual(listed, names)
  })

  it('puts each publisher step right before its release step (a pending gem publisher expires in 12 hours)', () => {
    assert.equal(names.indexOf('dovetail-gems'), names.indexOf('dovetail-publishers') + 1)
    assert.equal(names.indexOf('foreman-ship'), names.indexOf('foreman-publishers') + 1)
  })

  it('releases the Dovetail gems before foreman#3 locks them, and claims the npm names before each release', () => {
    assert.ok(names.indexOf('dovetail-gems') < names.indexOf('foreman-vendor'))
    assert.ok(names.indexOf('foreman-vendor') < names.indexOf('foreman-versions'))
    assert.ok(names.indexOf('npm-orgs') < names.indexOf('foreman-npm'))
    assert.ok(names.indexOf('foreman-npm') < names.indexOf('foreman-ship'))
    assert.ok(names.indexOf('till-npm') < names.indexOf('till-release'))
    assert.ok(names.indexOf('till-pages') < names.indexOf('till-release'))
    assert.ok(names.indexOf('foreman-pages') < names.indexOf('foreman-ship'))
  })

  it('sets the footer slug of Till only after the site update puts till in family.json', () => {
    assert.ok(names.indexOf('site-update') < names.indexOf('till-footer'))
  })

  it('finds an npm org in the public registry, with no npm login', async () => {
    const seen = []
    const fake = (code) => async (url) => { seen.push(url); return { status: code, ok: code === 200 } }
    assert.equal(await npmOrgExists('foreman-ts', fake(200)), true)
    assert.equal(await npmOrgExists('no-org', fake(404)), false)
    assert.equal(seen[0], 'https://registry.npmjs.org/-/org/foreman-ts/package')
    await assert.rejects(npmOrgExists('foreman-ts', fake(500)), /500/)
    assert.equal(steps(parseArgs([])).find((s) => s.name === 'npm-orgs').npm, false)
  })

  it('needs an npm login only for a step that uses npm', () => {
    const all = steps(parseArgs([]))
    const pick = (...n) => all.filter((s) => n.includes(s.name))
    assert.equal(needsNpm(pick('site-update', 'till-footer', 'site-repos', 'site-kit')), false)
    assert.equal(needsNpm(pick('till-footer', 'till-release')), true)
    assert.equal(needsNpm(pick('foreman-ship')), true)
  })

  it('checks the result of each step after its run, except the publisher steps', () => {
    const skip = steps(parseArgs([])).filter((s) => s.checkAfter === false).map((s) => s.name)
    assert.deepEqual(skip, ['dovetail-publishers', 'foreman-publishers'])
  })
})
