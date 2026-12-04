// Tests for the pure helpers of the workbench CLI. Run: node --test ember-workbench/_release/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { benchNotes, changeset, findTool, fixPrompt, parseDraft, parseRepos, proseProblems, steComments } from './workbench.mjs'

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
