You are in a fresh worktree of joegaudet.github.io (the site at joegaudet.com, and in
`ember-workbench/` the Workbench hub at ember-workbench.dev), on a new
branch. The Workbench page (`ember-workbench/`) is published at https://ember-workbench.dev/. `release-workbench.sh` just released the Ember Workbench packages to npm. Make the site
match what is now on npm and on the live docs sites. Do not commit, push or open a PR: the script
does that after it runs the tests itself.

## What to compare

`_tests/tools.mjs` lists each tool, with its `status` ("shipped" or "bench") and its links. The
tests in `_tests/workbench.spec.ts` read this file, so change it first and see the tests fail.

For each tool:

1. Find its main npm package. For a shipped tool, it is in `links.npm`. For a tool on the bench,
   use this list:
   - Lattice: `ember-lattice`, docs at https://ember-workbench.dev/lattice/,
     repo https://github.com/joegaudet/ember-lattice
   - Kiln: no npm package. Kiln ships as a desktop app on GitHub Releases and as a PWA.
     Docs at https://ember-workbench.dev/kiln/guide/, repo https://github.com/joegaudet/kiln. Kiln is
     released when `gh release view --repo joegaudet/kiln` finds a release AND its docs URL
     answers 200. Do not use the npm rule for Kiln. When it ships, give it no `npm` link and
     no line in the install section, because it has no package.
     Kiln is in `ember-workbench/footer/family.json` already, because its page at
     https://ember-workbench.dev/kiln/ is live. The PWA is at https://ember-workbench.dev/kiln/app/ and the
     demo at https://ember-workbench.dev/kiln/demo/.
   - Skillsaw: `@skillsaw/cli`, docs at https://ember-workbench.dev/skillsaw/,
     repo https://github.com/joegaudet/skillsaw
   - Foreman: `@foreman-ts/core`, docs at https://ember-workbench.dev/foreman/,
     repo https://github.com/joegaudet/foreman
   - Till: `@till-ts/core`, docs at https://ember-workbench.dev/till/,
     repo https://github.com/joegaudet/till
   - Spline: `@spline-ts/ember`, docs at https://ember-workbench.dev/spline/,
     repo https://github.com/joegaudet/spline. It is in `ember-workbench/footer/family.json`
     already, because its site is public before its first release (`site` in `tools.mjs`).
   - Lumberyard: no npm package. Lumberyard is a hosted app (Vercel Functions and Postgres).
     Demo at https://ember-workbench.dev/lumberyard/demo/, guide at https://ember-workbench.dev/lumberyard/guide/, Jig stories at
     https://ember-workbench.dev/lumberyard/stories/, repo https://github.com/joegaudet/lumberyard.
     It is released when `gh release view --repo joegaudet/lumberyard` finds a release AND its
     site URL answers 200. Do not use the npm rule for Lumberyard. When it ships, give it no `npm`
     link and no line in the install section. It is in `ember-workbench/footer/family.json` already.
   - Veneer: `@veneer-ts/ssr`, docs at https://ember-workbench.dev/veneer/,
     repo https://github.com/joegaudet/veneer. It is in `ember-workbench/footer/family.json`
     already, because its site and its demos are public before its first release.
   - Truss: `@truss-ts/spec`, docs at https://ember-workbench.dev/truss/,
     repo https://github.com/ember-workbench/truss. It is in `ember-workbench/footer/family.json`
     already (`site` in `tools.mjs`). The repo is public, and the card has its GitHub link.
     `@truss-ts/spec` 0.1.0 on npm is a placeholder ("Planned; not ready to use"), so it is not a
     release. Truss is released when npm has a later version of `@truss-ts/spec` AND has
     `@truss-ts/cli` AND its docs URL answers 200.
   - Inlay: `@inlay-ts/core`, docs at https://ember-workbench.dev/inlay/,
     repo https://github.com/joegaudet/inlay. It is in `ember-workbench/footer/family.json`
     already (`site` in `tools.mjs`). The repo is public, and the card has its GitHub link.
   - Biscuit: `@biscuit-ts/core`, docs at https://ember-workbench.dev/biscuit/, guide at
     https://ember-workbench.dev/biscuit/guide/, repo https://github.com/joegaudet/biscuit. It is
     in `ember-workbench/footer/family.json` already (`site` in `tools.mjs`). The repo is public,
     and the card has its GitHub link.
   - Railyard: `@railyard-ts/core`, docs at https://ember-workbench.dev/railyard/,
     repo https://github.com/ember-workbench/railyard. It is in `ember-workbench/footer/family.json`
     already (`site` in `tools.mjs`). It is tooling, so its install line goes in the apps and
     tooling block, not in the libraries block.
2. Run `npm view <package> version`, and `curl -sI <docs URL>` for the docs.

A tool on the bench is released when its package is on npm AND its docs URL answers 200. Only
then, change it to shipped everywhere, the same way as the other shipped tools:

- `_tests/tools.mjs`: `status: 'shipped'` and its `links` (docs, guide if there is one, GitHub,
  npm). Run the tests and make sure that they fail.
- `ember-workbench/footer/family.json`: the tool, with its `kind`, in the order of the catalog on
  the Workbench page, if it is not there yet. `footer.test.mjs` checks that this list has each
  shipped tool of `_tests/tools.mjs`, and each tool on the bench with a `site`.
- `ember-workbench/index.html`: the page has three sections: Libraries (`#libraries`), Apps
  (`#apps`) and Tooling (`#tooling`). Edit the card in the section of its `kind` in
  `_tests/tools.mjs`. Do not move it to a different section. The card gets its links and loses the
  "On the bench" status and the "Not released yet" note; both diagrams (`.fit-wide` and `.fit-narrow`) lose the `planned`
  class and the "dashed border" note, if no tool on the bench is left; the JSON-LD entry gets
  `url`, `codeRepository` and `license` and loses `creativeWorkStatus`; the install section
  gets the package: a library in the "Libraries" block, an app or a tool in the "Apps and
  tooling" block, in place of its "not released yet" line.
- `index.html` (the homepage): a project card, like the other tool cards.
- `sitemap.xml`: the docs and guide URLs.
- If the card hero image or the share image (`ember-workbench/_src/*-card.html`,
  `social-card.html`) says that the tool is not released, change the source and run
  `bash ember-workbench/_src/render-cards.sh`.

Also look for text that is now wrong for the released tools, for example a "1.0 is coming" note
or a version number. Change only what npm or the live docs show to be wrong.

Do not add a new tool, remove a tool, or change text that is still correct. If a package or a
docs URL does not answer, leave that tool as it is and say so.

## Rules

- Write in ASD-STE100 Simplified Technical English, as the other text on the site does.
- Run `node "$SKILLSAW_CLI" prose check <page>` on each page that you change. `$SKILLSAW_CLI` is
  the CLI of the skillsaw checkout, not of npm. Fix each problem
  in the text that you wrote. Leave the problems of text that you did not change.
- Keep every local link and asset inside its own folder (a test checks this).
- Run the gates: `cd _tests && npx playwright test && node check-links.mjs && node --test footer.test.mjs`.
  They must pass.
- If nothing must change, change no files.

## Your reply

The script uses your reply as the commit message body and the PR description. Write it in
Markdown, in STE, with no heading: one line for each tool that changed and what changed, then
the test counts (passed and failed). If nothing changed, say "The site already matches npm."
