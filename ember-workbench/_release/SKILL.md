---
name: release-workbench
description: "Release the whole Ember Workbench (all tool repos in repos.txt) to npm, then update joegaudet.com with Claude to match. Use when the user asks to release, publish or ship the Workbench, all the Workbench tools, or to bring the Workbench site up to date after releases."
---

# Release the Workbench

**Language.** Write all text in ASD-STE100 Simplified Technical English.

`release-workbench.sh` (next to this file, in `joegaudet.github.io/ember-workbench/_release/`)
does the whole release in one command:

1. `release-all.sh` from the `oss-release` skill releases each repo in `repos.txt` that has
   pending changesets or an unpublished version. It skips the other repos.
2. A headless `claude -p` run follows `site-prompt.md` in a new worktree of the site. It changes
   the Workbench page and the homepage to match npm and the live docs.
3. The script runs the site tests and the link check itself. Then it commits, pushes, opens the
   site PR and merges it.

## What to do

Give the user **one command**, for their own terminal tab (npm asks for 2FA):

```
bash ~/.claude/skills/release-workbench/release-workbench.sh
```

- Add `--merge <branch>` when the work is on open PRs from that branch.
- Add `--check` to see what would be released, with no changes.
- Use `--no-release` to update only the site, or `--no-site` to only release.

Do not release, merge, tag or publish yourself. If the script cannot do a step, fix the script
(or `release-all.sh` in the `oss-release` skill), then give the command again.

## The `workbench` CLI (release notes)

`workbench.mjs` (linked as `workbench` in `~/.local/bin`) adds release notes to the same flow.
Claude drafts the notes in STE from the commits since the last tag. `prose check` of
`@skillsaw/cli` checks the draft, and Claude fixes each problem. A problem that is left shows as a
`# STE:` line in `$EDITOR`, where the user edits the notes. The notes become a changeset, so they go into the CHANGELOG and the GitHub release.

- `workbench status`: the npm version, the last tag and the new commits of each tool. For each
  gem, it also shows the RubyGems version, or `unreleased`.
- `workbench notes <tool> [--dry-run]`: only the notes PR (`--dry-run` pushes nothing).
- `workbench release <tool>`: the notes, the release, then the site update.
- `workbench release --all`: the notes for each changed tool, then the release of all of them,
  then the bench notes. The bench notes go to a GitHub release on joegaudet.github.io
  (`bench-<date>`) and to the Workbench Releases page (`releases-prompt.md`).

Give the user the command for their own terminal tab, the same as for the script.

### Gems

A tool can also have Ruby gems, in `ruby/<gem>/<gem>.gemspec` on `main`. The CLI reads the name
and the version from the gemspec. When the version is a constant (`Benchdog::VERSION`), it reads
the constant from the file that the gemspec requires, or from `lib/<gem>/version.rb`.

- A gem version on `main` that RubyGems does not list is work to release. `workbench release
  <tool>` and `workbench release --all` release that tool, also when npm has no change.
  `release.sh` pushes the gems after the npm release.
- `release-all.sh` looks only at npm. Thus `release --all` runs `release.sh` again for each tool
  that still has a gem version that RubyGems does not list.
- A tool with no `v*` tag yet (a first release) works in `status`, `notes` and `release`. The
  notes then use all of the commits on `main`.

## Add a tool

Add `<owner/repo>:<local checkout>` to `repos.txt`. For a tool that is not released yet, also
add its npm package and docs URL to the list in `site-prompt.md`.
