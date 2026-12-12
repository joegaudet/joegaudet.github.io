---
name: release-workbench
description: "Release the whole Ember Workbench (all tool repos in repos.txt) to npm, then update the Workbench site (ember-workbench.dev and joegaudet.com) with Claude to match. Use when the user asks to release, publish or ship the Workbench, all the Workbench tools, to bring the Workbench site up to date after releases, or to set the trusted publishers on npm, PyPI and RubyGems.org."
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
Claude drafts the notes in STE from the commits since the last tag. `prose check` of skillsaw
checks the draft, and Claude fixes each problem. It is the skillsaw of the checkout in
`../_tree/projects.txt` (or `SKILLSAW_REPO`), not of npm: see `../_tree/skillsaw.mjs`. A problem that is left shows as a
`# STE:` line in `$EDITOR`, where the user edits the notes. The notes become a changeset, so they go into the CHANGELOG and the GitHub release.

- `workbench status`: the npm version, the last tag and the new commits of each tool.
- `workbench notes <tool> [--dry-run]`: only the notes PR (`--dry-run` pushes nothing).
- `workbench release <tool>`: the notes, the release, then the site update.
- `workbench release --all`: the notes for each changed tool, then the release of all of them,
  then the bench notes. The bench notes go to a GitHub release on joegaudet.github.io
  (`bench-<date>`) and to the Workbench Releases page (`releases-prompt.md`).
- `workbench foreman <args>`: the `foreman` CLI, as a plugin. The plugin is
  `@foreman-ts/cli/workbench`, contract version 1. Install `@foreman-ts/cli` in the repo where
  you use it.

Give the user the command for their own terminal tab, the same as for the script.

## Trusted publishers

Each repo publishes from `release.yml` with OIDC trusted publishing, so no token is stored. Each
registry must name `release.yml` of that repo as the trusted publisher of each package.
`trust-publishers.mjs` (next to this file) does this:

- npm: it adds `<owner/repo>` / `release.yml` to each package that has no trusted publisher. It
  uses `npm trust`, which needs npm 11.15 or later (the script uses `npx npm@11` if necessary).
- PyPI and RubyGems.org: they have no API for this. The script prints the link to each form and
  the values to type. The environment is `release` on both, as in the `release.yml` of the kit.

Give the user this command, for their own terminal tab (npm asks for 2FA):

```
node ~/.claude/skills/release-workbench/trust-publishers.mjs
```

- Add `--check` to see what is missing, with no changes.
- Add tool names (from `repos.txt`) to do only those tools.
- Add `--open` to open the PyPI and RubyGems.org forms in the browser.

On the npm 2FA page, the user can skip 2FA for 5 minutes. A token that bypasses 2FA does not
work with `npm trust`, so the user must log in with `npm login`. npm cannot set trust on a name
that is not on npm: claim the name first (`trust-bench.mjs`, or `claim.mjs` of the release kit).
Run the script again after each new package.

## Trusted publishing for each tool, then the release

`trust-bench.mjs` (next to this file) does all of the setup of trusted publishing in one
command, then releases. It audits each repo in `repos.txt` with the release kit, then:

1. `npm-orgs`: the browser opens the npm form for each new scope. The user creates the org.
2. `npm-claim`: it claims each npm name that is not on npm, as `claim.mjs` does (a 0.0.0 stub,
   trust, deprecate, 2FA for publish).
3. `npm-trust`: it sets `release.yml` as the trusted publisher of each npm package whose latest
   version did not come through OIDC.
4. `pypi` and `rubygems`: it fills in the forms in the browser (Playwright). A new name gets a
   pending publisher. A name that is there gets a trusted publisher on its own page.
5. `release`: it runs `release-workbench.sh`.
6. `audit`: it runs the audit again, with the secrets that can publish with a token.

- Each step skips the work that is done. After a failure, run the script again. A failure in
  steps 1 to 4 stops the run before the release.
- The script skips a PyPI project or a gem that `release-kit.json` does not list, because the
  release does not publish it. It also skips a new gem when `release-kit.json` has no
  `rubygemsOwner`. It names each one that it skips.
- A new npm trust expires after 2 days if no publish uses it. A pending publisher expires after
  12 hours on RubyGems.org. So the release step comes right after the setup.

Give the user this command, for their own terminal tab (npm asks for 2FA):

```
node ~/.claude/skills/release-workbench/trust-bench.mjs
```

- Add `--check` to see the work of each step, with no changes.
- Add `--tools <tool>,<tool>` to do only those repos, and `--only <step>` to do one step.
- Add `--no-release` to stop after the setup and the audit.

The script needs Playwright: run `npm ci` in `_tests/` of the site one time.

## Ship Foreman and Till (one time)

`ship-bench.mjs` (next to this file) ships the two new tools of the bench. It also releases the
Dovetail gems first, because the Foreman gems need them. It does the steps of "foreman (on the
bench)" and "till (on the bench)" in `trusted-publishing.md`, in order: it merges the PRs, adds
the pending trusted publishers on RubyGems.org and PyPI, claims the npm names, turns on GitHub
Pages, releases Dovetail, Foreman and Till, and updates the site.

- Each step looks at GitHub and the registries first, and skips the work that is done. After a
  failure, run the script again: it continues where it stopped.
- A browser window opens for RubyGems.org, PyPI and npm (Playwright, with its own profile). The
  user logs in and does 2FA in that window. The script does not read or store a password.
- The pending publisher of a gem expires after 12 hours. So the script adds it right before the
  release that needs it.

Give the user this command, for their own terminal tab (npm asks for 2FA):

```
node ~/.claude/skills/release-workbench/ship-bench.mjs
```

- Add `--check` to see the state of each step, with no changes.
- Add `--only <step>` to do one step. `--help` lists the steps.
- `--native-version <version>` sets the version of the Foreman gems and of `foreman-fastapi`
  (default 0.1.0, the version of the first npm release).

The script needs Playwright: run `npm ci` in `_tests/` of the site one time.

## Add a tool

Add `<owner/repo>:<local checkout>` to `repos.txt`. For a tool that is not released yet, also
add its npm package and docs URL to the list in `site-prompt.md`.
Then run `trust-bench.mjs --tools <tool>`.
