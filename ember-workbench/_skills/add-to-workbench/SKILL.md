---
name: add-to-workbench
description: Plan and do the work to add a new repo to the Ember Workbench, or find what an existing Workbench repo still needs. Covers the GitHub repo, the monorepo template, the release kit and trusted publishing, the docs site and guide, the footer and gem, the Workbench page, repos.txt, and the first release. Use when the user starts a new Workbench tool, asks what a tool is missing, or asks to set up publishing or the site for a new repo.
---

# Add a repo to the Workbench

**Language.** Write all text in ASD-STE100 Simplified Technical English.

The source of this skill is `joegaudet.github.io/ember-workbench/_skills/add-to-workbench/`.
It is linked as `~/.claude/skills/add-to-workbench`.

## Measure first

Run the checker for each repo. It shows each item, the step below that fixes it, and the count
of items to do:

```
GH_TOKEN=$(gh auth token --user joegaudet) node ~/.claude/skills/add-to-workbench/check.mjs \
  <slug> --checkout <local checkout> --remote --npm <main package>
```

`<slug>` is the repo name under `joegaudet/`. Its Pages site is at `joegaudet.com/<slug>/`, and readers see it at `ember-workbench.dev/<slug>/` through the hub proxy.
Use the output as the plan. Write the plan as a list of the failed items, in step order.
Do not do a step that the checker shows as done.

## The steps

Do the steps in this order. A later step uses the result of an earlier step.

1. **Repo template.** Copy the layout of the newest Workbench repo (Foreman or Dovetail):
   a private pnpm monorepo root, `packages/*`, `LICENSE` (MIT), `README.md`, and a `CLAUDE.md`
   with the gate commands. Package names use one npm scope for each tool (`@<tool>-ts/*`).
2. **GitHub.** Make the public repo `joegaudet/<slug>`. Use the personal token:
   `GH_TOKEN=$(gh auth token --user joegaudet)`. Set `origin` in the local checkout to it.
   Do not make a repo that exists already: check with `gh repo view` first.
3. **Publishing.**
   - Add changesets (`.changeset/config.json`) and `ci.yml`.
   - Vendor the release kit: `node <site>/ember-workbench/release-kit/release-kit.mjs`, then fill
     in `release-kit.json`. The kit writes `.github/workflows/release.yml`. Do not write
     `release.yml` or a publish script by hand. If the kit is not on `master` yet, use the
     newest kit branch, and say so.
   - Add the new repo to the runbook `ember-workbench/_release/trusted-publishing.md`.
   - Trusted publishing needs a package on npm first. The `oss-release` skill publishes a new
     package from the laptop, then trusts it. Do not publish or trust it yourself.
4. **Docs site, footer and tests.**
   - A marketing site and a guide in `docs-app/`, like the other tools, and `pages.yml` that
     deploys it to GitHub Pages (`joegaudet.com/<slug>/`). Readers see it at
     `https://ember-workbench.dev/<slug>/`, so the links, the canonical tag and the `homepage` use
     that URL.
   - The footer kit: `node scripts/workbench-footer/footer.mjs --from <site>/ember-workbench/footer`
     and `workbench-footer.json`. See `ember-workbench/footer/README.md`.
   - Every component has a Harnessed harness in `packages/test-support` (or `packages/harnessed`). Every test sample in
     the guide uses the harnesses and `@harnessed-ts/should`.
   - Demos and stories use Joinery components and styles. A project with components has Jig
     stories at `ember-workbench.dev/<slug>/stories/`, and the Jig homepage links to them.
     `check.mjs` counts a repo as a project with components when `packages/*/src` has a `.gts`
     or `.gjs` file.
   - A Skillsaw knowledge base (`.skillsaw/config.json`, `docs/tree.json`) and a skills package
     (`packages/skills/` with one `SKILL.md` or more).
   - `workbench-dogfood.json`: the baseline of three counts. `check.mjs` fails when a count goes
     over its baseline. Make it with `check.mjs <slug> --checkout <path> --baseline`. When you
     fix a count, run `--baseline` again to lower it. Never raise a baseline by hand.
     - `rawTestLines`: lines in test files with raw DOM helpers (`click(`, `fillIn(`, `find(`,
       `querySelector`, `assert.dom(`).
     - `rawControls`: raw `<button>`, `<input>`, `<select>`, `<table>` and `<textarea>` in the
       `.gts`, `.gjs` and `.hbs` files of guides, demos, examples and stories.
     - `rawGuideSamples`: lines with raw DOM helpers, and raw controls, in the guide's `.md` pages.
   - All the rules are in `~/dev/workbench-dogfood-plan.md`.
   - The site follows `ember-workbench/BRAND.md` (https://ember-workbench.dev/BRAND.md): the bar,
     the hero and the copy (sections 1 to 6), and the type, the code, the guide and the demo
     (sections 10 to 13). `check.mjs` checks the fonts (`repo.fonts`) and the code theme
     (`repo.code-theme`). `CLAUDE.md` of the repo tells its agent to read BRAND.md before a site
     change (`repo.brand`).
   - Before a site PR, review the changed pages with these skills, in this order. When two of
     them disagree, the first one wins:
     1. ASD-STE100 and BRAND.md. For example, BRAND.md uses a colon in place of an em dash.
     2. The skillsaw site, where BRAND.md says nothing.
     3. `web-design-guidelines` (accessibility, focus, motion) and the audit of impeccable
        (`pbakaus/impeccable`, `reference/audit.md`). Do not use their rules for Title Case
        headings or curly quotes: BRAND.md uses sentence case and straight quotes.
     4. `humanizer` and `skillsaw prose check` for the copy.
     5. `frontend-design`, only to find a choice that was not made on purpose. Do not take its
        advice to use fonts that other sites do not use.
   - Measure the live site before and after: `cd _tests && node measure-sites.mjs <dir> <slug>`.
5. **Workbench page** (in a new worktree of `joegaudet.github.io`, on a new branch):
   - `ember-workbench/_release/repos.txt`: `joegaudet/<slug>:<local checkout>`.
   - `ember-workbench/workbench-sites.js`: the repo, then run `node ember-workbench/_src/sites.mjs`
     to write `vercel.json`. The hub proxy serves the site at `ember-workbench.dev/<slug>/`.
   - `ember-workbench/sitemap.xml`: `https://ember-workbench.dev/<slug>/`.
   - `ember-workbench/footer/family.json`: the tool, in the order of the catalog, with the URL
     `https://ember-workbench.dev/<slug>/`.
   - The gem: add it to `ember-workbench/_src/gems/build.mjs` and run `node build.mjs`. Follow
     the motif rules in its `README.md`. Do not edit an SVG by hand.
   - `_tests/tools.mjs`: the tool with `status: 'bench'` until it is on npm and its docs answer
     200. Then `status: 'shipped'` and its links.
   - `ember-workbench/index.html`: the card (`data-tool="<slug>"`), the diagrams and the JSON-LD.
   - For a tool on the bench, add its package and docs URL to the bench list in
     `ember-workbench/_release/site-prompt.md`, so `release-workbench.sh` ships it later.
6. **Homepage.** When the tool ships: a project card in `index.html` and the docs URL in
   `sitemap.xml`. `release-workbench.sh` does this step from the bench list.
7. **First release.** Give the user one command for their own terminal tab:

   ```
   bash ~/.claude/skills/release-workbench/release-workbench.sh --merge <branch>
   ```

   Then run the checker again with `--remote`. Every item must pass.

## Rules

- Do not merge, tag or publish. The user runs the release command.
- Never commit to `master` of the site. Use a worktree and a branch for each change.
- Run the site gates before a site PR: `cd _tests && npx playwright test && node check-links.mjs
  && node --test footer.test.mjs add-to-workbench.test.mjs code-variants.test.mjs`.
- Each new rule for all Workbench repos goes in this skill and in `check.mjs`, with a test in
  `_tests/add-to-workbench.test.mjs`.
- The rules for the look and the copy of a site are in `ember-workbench/BRAND.md`. Change them
  there, and keep this skill and `check.mjs` the same as BRAND.md.
