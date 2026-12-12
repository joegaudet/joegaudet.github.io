// Tests for the pure helpers of the workbench CLI. Run: node --test ember-workbench/_release/*.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  PLUGINS,
  benchNotes,
  changeset,
  checkPlugin,
  findTool,
  fixPrompt,
  loadPlugin,
  parseDraft,
  otherPackages,
  parseRepos,
  proseProblems,
  registryLine,
  registryVersions,
  steComments,
} from './workbench.mjs'

const REPOS = `# a comment
joegaudet/jig:~/dev/jig
joegaudet/ember-joinery:~/code/ember-joinery   # trailing comment

# joegaudet/skillsaw:~/dev/skillsaw
`

test('parseRepos reads each repo, its checkout and its short tool name', () => {
  assert.deepEqual(parseRepos(REPOS, '/home/me'), [
    { repo: 'joegaudet/jig', checkout: '/home/me/dev/jig', tool: 'jig' },
    { repo: 'joegaudet/ember-joinery', checkout: '/home/me/code/ember-joinery', tool: 'joinery' },
  ])
})

test('findTool accepts the short name or the repo name, and lists the tools when none match', () => {
  const tools = parseRepos(REPOS, '/h')
  assert.equal(findTool(tools, 'joinery').repo, 'joegaudet/ember-joinery')
  assert.equal(findTool(tools, 'ember-joinery').repo, 'joegaudet/ember-joinery')
  assert.equal(findTool(tools, 'Jig').repo, 'joegaudet/jig')
  assert.throws(() => findTool(tools, 'lattice'), /no tool "lattice".*jig, joinery/)
})

test('parseDraft reads the bump line and keeps the notes', () => {
  assert.deepEqual(parseDraft('bump: minor\n\nAdd the `Story` export.\n'), { bump: 'minor', notes: 'Add the `Story` export.' })
  assert.deepEqual(parseDraft('Fix the focus ring.'), { bump: 'patch', notes: 'Fix the focus ring.' })
  // Lines that start with "#" are help text from the editor template.
  assert.deepEqual(parseDraft('# help\nbump: major\n# more help\nRemove `foo`.'), { bump: 'major', notes: 'Remove `foo`.' })
  assert.throws(() => parseDraft('bump: huge\nx'), /bump must be patch, minor or major/)
  assert.throws(() => parseDraft('bump: patch\n# only help\n'), /no release notes/)
})

test('changeset lists each package with the bump, then the notes', () => {
  assert.equal(
    changeset(['@jig-ts/core', '@jig-ts/ember'], 'minor', 'Add the `Story` export.'),
    "---\n'@jig-ts/core': minor\n'@jig-ts/ember': minor\n---\n\nAdd the `Story` export.\n",
  )
})

test('benchNotes makes one section per released tool, with its version', () => {
  const md = benchNotes('2026-12-03', [
    { tool: 'jig', name: 'Jig', version: '0.3.0', notes: 'Add the `Story` export.' },
    { tool: 'joinery', name: 'Joinery', version: '1.1.1', notes: 'Fix the focus ring.' },
  ])
  assert.match(md, /^Ember Workbench release of 2026-12-03\. 2 tools changed\./)
  assert.match(md, /## Jig 0\.3\.0\n\nAdd the `Story` export\./)
  assert.match(md, /## Joinery 1\.1\.1\n\nFix the focus ring\./)
})

const plugin = (over = {}) => ({
  apiVersion: 1,
  name: 'foreman',
  version: '1.0.0',
  summary: 'Foreman: the agent registry and chat.',
  commands: () => [{ name: 'apply', summary: 'Apply a file.' }],
  run: async (argv) => (argv[0] === 'fail' ? 3 : 0),
  ...over,
})

test('PLUGINS names the module of each plugin command', () => {
  assert.equal(PLUGINS.foreman, '@foreman-ts/cli/workbench')
})

test('checkPlugin takes the default export of contract version 1, and refuses other shapes', () => {
  const p = plugin()
  assert.equal(checkPlugin({ default: p }, 'foreman'), p)
  assert.throws(() => checkPlugin({ default: plugin({ apiVersion: 2 }) }, 'foreman'), /apiVersion 2.*needs 1/)
  assert.throws(() => checkPlugin({ default: plugin({ name: 'other' }) }, 'foreman'), /name "other".*"foreman"/)
  assert.throws(() => checkPlugin({ default: plugin({ run: undefined }) }, 'foreman'), /no run\(\)/)
  assert.throws(() => checkPlugin({}, 'foreman'), /no default export/)
})

test('loadPlugin finds the module from the current folder up, and runs it', async () => {
  const root = mkdtempSync(join(tmpdir(), 'workbench-plugin-'))
  const pkg = join(root, 'node_modules/@foreman-ts/cli')
  mkdirSync(join(pkg, 'dist'), { recursive: true })
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({
    name: '@foreman-ts/cli', type: 'module', exports: { './workbench': { default: './dist/workbench.js' } },
  }))
  writeFileSync(join(pkg, 'dist/workbench.js'), `export default {
    apiVersion: 1, name: 'foreman', version: '1.0.0', summary: 's',
    commands: () => [], run: async (argv) => argv.length,
  }`)
  const sub = join(root, 'app')
  mkdirSync(sub)
  const loaded = await loadPlugin('foreman', sub)
  assert.equal(await loaded.run(['chat', '--agent', 'a']), 3)
  await assert.rejects(loadPlugin('foreman', tmpdir()), /no @foreman-ts\/cli\/workbench.*npm i -D @foreman-ts\/cli/s)
})

test('proseProblems reads each problem line of prose check', () => {
  const out = 'stdin: 2 problems\n  - line 1: STE-CONTRAST "A, not B.": say what it is\n  - line 3: STE-DASH "a — b": write two sentences\n'
  assert.deepEqual(proseProblems(out), ['line 1: STE-CONTRAST "A, not B.": say what it is', 'line 3: STE-DASH "a — b": write two sentences'])
  assert.deepEqual(proseProblems('stdin: ok\n'), [])
})

test('fixPrompt gives the problems and the draft, and steComments makes help lines that parseDraft drops', () => {
  const prompt = fixPrompt('bump: minor\n\n- Add `Story`, not `Tale`.\n', ['line 3: STE-CONTRAST'])
  assert.match(prompt, /- line 3: STE-CONTRAST/)
  assert.match(prompt, /bump: minor\n\n- Add `Story`, not `Tale`\.$/)
  const file = `${steComments(['line 3: STE-CONTRAST'])}bump: minor\n\n- Add \`Story\`.`
  assert.equal(file.split('\n')[0], '# STE: line 3: STE-CONTRAST')
  assert.deepEqual(parseDraft(file), { bump: 'minor', notes: '- Add `Story`.' })
})

test('otherPackages finds the PyPI projects and the gems of a tree, with their names', () => {
  const files = {
    'python/dovetail-sync/pyproject.toml': '[project]\nname = "dovetail-sync"\nversion = "1.0.0"\n',
    'python/odd/pyproject.toml': '[tool.uv]\nname = "not-this"\n',
    'ruby/dovetail-rails/dovetail-rails.gemspec': 'Gem::Specification.new do |spec|\n  spec.name = "dovetail-rails"\nend\n',
    'ruby/plain/plain.gemspec': 'Gem::Specification.new do |s|\nend\n',
  }
  const paths = [...Object.keys(files), 'python/dovetail-sync/README.md', 'packages/core/package.json']
  assert.deepEqual(otherPackages(paths, (path) => files[path]), [
    { registry: 'PyPI', name: 'dovetail-sync' },
    // With no name in the file, the name is the folder of the project or the file of the gem.
    { registry: 'PyPI', name: 'odd' },
    { registry: 'RubyGems', name: 'dovetail-rails' },
    { registry: 'RubyGems', name: 'plain' },
  ])
  assert.deepEqual(otherPackages(['packages/core/package.json'], () => ''), [])
})

test('registryVersions asks PyPI and RubyGems.org for the latest version, or gives unreleased', async () => {
  const asked = []
  const fetch = async (url) => {
    asked.push(url)
    const docs = {
      'https://pypi.org/pypi/dovetail-sync/json': { info: { version: '1.0.1' }, urls: [] },
      'https://rubygems.org/api/v1/gems/dovetail-rails.json': { version: '1.2.0' },
    }
    return url in docs ? new Response(JSON.stringify(docs[url])) : new Response('', { status: 404 })
  }
  const found = await registryVersions(
    [
      { registry: 'PyPI', name: 'dovetail-sync' },
      { registry: 'PyPI', name: 'dovetail-django' },
      { registry: 'RubyGems', name: 'dovetail-rails' },
    ],
    fetch,
  )
  assert.deepEqual(found, [
    { registry: 'PyPI', name: 'dovetail-sync', version: '1.0.1' },
    { registry: 'PyPI', name: 'dovetail-django', version: 'unreleased' },
    { registry: 'RubyGems', name: 'dovetail-rails', version: '1.2.0' },
  ])
  assert.ok(asked.includes('https://pypi.org/pypi/dovetail-django/json'))
})

test('registryVersions gives unknown when a registry does not answer', async () => {
  const fetch = async () => new Response('', { status: 503 })
  assert.deepEqual(await registryVersions([{ registry: 'PyPI', name: 'dovetail-sync' }], fetch), [
    { registry: 'PyPI', name: 'dovetail-sync', version: 'unknown' },
  ])
})

test('registryLine lists the PyPI projects and the gems under the line of the tool', () => {
  assert.equal(
    registryLine([
      { registry: 'PyPI', name: 'dovetail-sync', version: 'unreleased' },
      { registry: 'RubyGems', name: 'dovetail-rails', version: '1.2.0' },
    ]),
    '             PyPI dovetail-sync unreleased, RubyGems dovetail-rails 1.2.0',
  )
  assert.equal(registryLine([]), null)
})
