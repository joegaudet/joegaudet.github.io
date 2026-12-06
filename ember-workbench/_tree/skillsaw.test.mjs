// Tests for skillsaw.mjs: the tools use skillsaw from its checkout, not from npm.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildIsOld, skillsawCli, skillsawRepo } from './skillsaw.mjs'

const dir = () => mkdtempSync(join(tmpdir(), 'skillsaw-repo-'))

test('skillsawRepo reads the skillsaw line of the project list, and SKILLSAW_REPO wins', () => {
  const d = dir()
  const list = join(d, 'projects.txt')
  writeFileSync(list, '# a comment\njoegaudet/jig:~/dev/jig\njoegaudet/skillsaw:~/dev/skillsaw  # the CLI\n')
  assert.equal(skillsawRepo(list, {}), join(homedir(), 'dev/skillsaw'))
  assert.equal(skillsawRepo(list, { SKILLSAW_REPO: '/opt/skillsaw' }), '/opt/skillsaw')
  writeFileSync(list, 'joegaudet/jig:~/dev/jig\n# joegaudet/skillsaw:~/dev/skillsaw\n')
  assert.throws(() => skillsawRepo(list, {}), /no skillsaw checkout: add joegaudet\/skillsaw:<path>/)
})

test('skillsawCli stops on a folder that is not a checkout, and on a checkout with no build', () => {
  const d = dir()
  assert.throws(() => skillsawCli(join(d, 'nope')), /no skillsaw checkout at .*nope: clone joegaudet\/skillsaw there/)
  assert.throws(() => skillsawCli(d), /is not a skillsaw checkout/)
  mkdirSync(join(d, 'packages/cli/src'), { recursive: true })
  writeFileSync(join(d, 'packages/cli/package.json'), '{}')
  assert.throws(() => skillsawCli(d), /has no build at .*dist\/cli\.js: run `pnpm install && pnpm --filter @skillsaw\/cli build`/)
  mkdirSync(join(d, 'packages/cli/dist'))
  writeFileSync(join(d, 'packages/cli/dist/cli.js'), '')
  assert.equal(skillsawCli(d), join(d, 'packages/cli/dist/cli.js'))
})

test('buildIsOld is true when a source file is newer than the build', () => {
  const d = dir()
  mkdirSync(join(d, 'packages/cli/src/tree'), { recursive: true })
  mkdirSync(join(d, 'packages/cli/dist'))
  writeFileSync(join(d, 'packages/cli/package.json'), '{}')
  writeFileSync(join(d, 'packages/cli/src/tree/tree.ts'), '')
  writeFileSync(join(d, 'packages/cli/dist/cli.js'), '')
  utimesSync(join(d, 'packages/cli/src/tree/tree.ts'), 1000, 1000)
  utimesSync(join(d, 'packages/cli/dist/cli.js'), 2000, 2000)
  assert.equal(buildIsOld(d), false)
  utimesSync(join(d, 'packages/cli/src/tree/tree.ts'), 3000, 3000)
  assert.equal(buildIsOld(d), true)
})
