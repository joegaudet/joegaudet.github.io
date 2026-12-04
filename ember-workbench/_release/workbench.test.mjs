// Tests for the pure helpers of the workbench CLI. Run: node --test ember-workbench/_release/*.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  benchNotes, changeset, findTool, fixPrompt, gemspecPaths, parseDraft, parseGemspec, parseRepos, pendingGems, proseProblems,
  ranges, rubygemsLatest, steComments,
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

test('gemspecPaths keeps only ruby/<gem>/<gem>.gemspec from a file list', () => {
  const files = 'packages/core/package.json\nruby/benchdog/benchdog.gemspec\nruby/benchdog/lib/benchdog.rb\n' +
    'ruby/benchdog-rails/benchdog-rails.gemspec\nruby/x/deep/y.gemspec\npython/pkg/pyproject.toml'
  assert.deepEqual(gemspecPaths(files), ['ruby/benchdog/benchdog.gemspec', 'ruby/benchdog-rails/benchdog-rails.gemspec'])
  assert.deepEqual(gemspecPaths(''), [])
})

test('parseGemspec reads a literal name and version', () => {
  const spec = 'Gem::Specification.new do |s|\n  s.name    = "dovetail"\n  s.version = \'0.2.0\'\nend\n'
  assert.deepEqual(parseGemspec(spec, () => ''), { name: 'dovetail', version: '0.2.0' })
})

test('parseGemspec reads a VERSION constant from the file that the gemspec requires', () => {
  const spec = 'require_relative "lib/benchdog/version"\nGem::Specification.new do |spec|\n' +
    '  spec.name = "benchdog"\n  spec.version = Benchdog::VERSION\nend\n'
  const files = { 'lib/benchdog/version.rb': 'module Benchdog\n  VERSION = "0.1.0"\nend\n' }
  assert.deepEqual(parseGemspec(spec, (f) => files[f] ?? ''), { name: 'benchdog', version: '0.1.0' })
})

test('parseGemspec finds lib/<gem>/version.rb when the gemspec does not require it', () => {
  const spec = 'Gem::Specification.new do |spec|\n  spec.name = "benchdog-rails"\n  spec.version = Benchdog::Rails::VERSION\nend\n'
  const files = { 'lib/benchdog/rails/version.rb': "module Benchdog\n  module Rails\n    VERSION = '0.3.1'.freeze\n  end\nend\n" }
  assert.deepEqual(parseGemspec(spec, (f) => files[f] ?? ''), { name: 'benchdog-rails', version: '0.3.1' })
  assert.throws(() => parseGemspec(spec, () => ''), /no version for the gem benchdog-rails/)
  assert.throws(() => parseGemspec('Gem::Specification.new do |s|\nend', () => ''), /no gem name/)
})

test('rubygemsLatest reads the latest.json of RubyGems, or says unreleased', () => {
  assert.equal(rubygemsLatest('{"version":"0.1.0"}'), '0.1.0')
  assert.equal(rubygemsLatest('{"version":"unknown"}'), 'unreleased')
  assert.equal(rubygemsLatest(''), 'unreleased')
})

test('pendingGems keeps the gems whose version RubyGems does not list', () => {
  const gems = [{ name: 'benchdog', version: '0.1.0' }, { name: 'benchdog-rails', version: '0.1.0' }]
  const listed = { benchdog: ['0.1.0', '0.0.1'], 'benchdog-rails': [] }
  assert.deepEqual(pendingGems(gems, listed), [{ name: 'benchdog-rails', version: '0.1.0' }])
  assert.deepEqual(pendingGems([], listed), [])
})

test('ranges covers the whole history when a tool has no v* tag yet', () => {
  assert.deepEqual(ranges('v1.2.0', 'refs/x'), { log: 'v1.2.0..refs/x', diff: ['v1.2.0', 'refs/x'] })
  // The empty tree: a first release diffs all of the files on main.
  assert.deepEqual(ranges('', 'refs/x'), { log: 'refs/x', diff: ['4b825dc642cb6eb9a060e54bf8d69288fbee4904', 'refs/x'] })
})

test('parseGemspec follows a require_relative into a sibling gem folder', () => {
  const spec = 'require_relative "../benchdog/lib/benchdog/version"\nGem::Specification.new do |spec|\n' +
    '  spec.name = "benchdog-flipper"\n  spec.version = Benchdog::VERSION\nend\n'
  const files = { '../benchdog/lib/benchdog/version.rb': 'VERSION = "0.4.0"' }
  assert.deepEqual(parseGemspec(spec, (f) => files[f] ?? ''), { name: 'benchdog-flipper', version: '0.4.0' })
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
