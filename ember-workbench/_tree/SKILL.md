---
name: workbench-tree
description: "Build one Skillsaw knowledge base for the whole Ember Workbench: Ember Workbench at the top, each project (Joinery, Formwright, Lattice, Switchyard, Real Enums, Millwork, Marquetry, Meridian, Harnessed, Jig, Benchdog, Skillsaw, Till) under it, and under each project its skillsaw tree of one-pagers, PRDs, ADRs, design reviews, walkthroughs, quality reports and triage runs. Use when the user asks for the Workbench knowledge base, the tree or a map of the docs of all the projects or tools, to run the skillsaw tree for all projects, or where a PRD, ADR or other skillsaw page of a Workbench tool is."
---

# The Workbench tree

**Language.** Write all text in ASD-STE100 Simplified Technical English.

The `tree` skill of skillsaw makes the knowledge base of one repo. This skill puts the trees of
all the Workbench projects on one page:

```
Ember Workbench
  Harnessed                      ← a project (projects.txt)
    Billing export               ← a group of its tree.json, or "Not placed"
      One-pager  Billing export
        PRD  Billing export
          ADR  Use CSV for the export
```

The tree of each project comes from `skillsaw tree show` in its checkout. Thus it is the same
tree as the knowledge base of that project. The page uses the frame of the skillsaw knowledge
base, with the livery of the Workbench:

- The top bar has the logo, the crumbs, the Share button, a search of the pages, the Markdown
  button and the theme button. The Share button copies the public link of the page.
- The side column shows each project, its root pages and the documents under each root page.
- The main column shows one pane at a time. The first pane shows each project, also a project
  with no pages. Each root page has a pane, with one row for each kind of document. The last
  pane is the What's new feed.

The tree has three layers, and each layer links to the next:

1. **Ember Workbench.** The public page `ember-workbench/knowledge-base/index.html`, at
   https://ember-workbench.dev/knowledge-base/. `build --public` writes it. Its crumb links to
   the Workbench home page.
2. **Each project.** The knowledge base of the repo (`docs/index.html`), on the docs site of the
   tool (`tracker.pagesUrl` of its `.skillsaw/config.json`, for example
   https://joegaudet.com/millwork/docs/index.html). The Pages workflow of the repo writes it as
   one bundle (`skillsaw publish tree --assets files`): the viewer, each page at its old address
   and the Markdown map. On claude.ai, the bundle of the project is one artifact. Its `tree.json`
   has an `up` link to layer 1, so the first crumb of each of its pages is "Ember Workbench".
3. **Each page.** The PRDs, ADRs and other skillsaw pages of the project. Their crumbs link to
   layer 2.

This skill is only for us. It is not in the skillsaw repo, and the site does not publish it
(Jekyll and the `publish-workbench` workflow skip the `_` folders).

| File | Contents |
|------|----------|
| `workbench-tree.mjs` | The CLI. `node workbench-tree.mjs --help` prints its usage. |
| `projects.txt` | The projects: `<owner/repo>:<local checkout>`. The names and the order come from `../footer/family.json`. |
| `publish-kb.sh` | Clones or fetches each project, builds the public page from the default branch of each, then commits and pushes it. |
| `template.html` | The Workbench page. It uses the CSS and the scripts of the skillsaw knowledge base. |
| `out/index.html` | The Workbench page that `build` writes (git does not track `out/`). |
| `out/workbench-tree.json` | The claude.ai link of the Workbench page, from `publish-record`. |
| `../knowledge-base/index.html` | The public Workbench page that `build --public` writes. Git tracks it. |
| `convert-md.mjs` | Changes the Markdown plans and ADRs of a repo into skillsaw PRD and ADR pages (see *Convert Markdown docs*). |
| `convert/<repo>.json` | The conversion plan of each repo: the files, the pagesUrl, the livery, the groups and the `up` link. |

## Set up (one time)

```sh
cd ~/dev/joegaudet.github.io/ember-workbench/_tree   # your checkout of the site
npm install
ln -s "$PWD" ~/.claude/skills/workbench-tree
```

`npm install` gets `marked` for the converter. Skillsaw does not come from npm: the scripts
use the CLI and the library of the skillsaw checkout, so they get each change of skillsaw when
it is on `main`, before a release. The checkout is the `joegaudet/skillsaw` line of
`projects.txt` (or `SKILLSAW_REPO`). Build it once, and again after each pull:

```sh
cd ~/dev/skillsaw && git pull && pnpm install && pnpm --filter @skillsaw/cli build
```

The scripts stop when the checkout or its build is missing, and warn when the build is older
than the source. `skillsaw.mjs` finds the checkout; `../_release/` uses it too.

## Commands

Run them as `node ~/.claude/skills/workbench-tree/workbench-tree.mjs <command>`.

| Command | What it does |
|---------|--------------|
| `build` | Writes `out/index.html` and prints the count of pages in each project. It writes nothing into a project. |
| `build --public` | Writes `../knowledge-base/index.html`, with a canonical link and a crumb to the Workbench. Each link of a project with `tracker.pagesUrl` goes to its site. A reader of the site cannot open a claude.ai link of the owner. A project with no `pagesUrl` uses its claude.ai links. The build stops when a project cannot be read, or when a page has no `http` URL, so the page has no local path. |
| `show [--links]` | Prints the tree. `--links` adds the claude.ai link, the `pagesUrl` link or the path of each page. |
| `check [--strict]` | Runs `skillsaw tree check` in each project. A missing checkout is a problem too. |
| `stale` | Builds, then prints `<project>  <key>  <path>` for each thing to publish. For each project: the pages with their own link that changed, then the bundle (`<project>  tree  <checkout>/.skillsaw/publish/tree`), which has each other page. Last: `workbench  tree` (the Workbench page). |
| `publish-record <project> <key> --url URL` | Records a claude.ai link: for a bundle (key `tree`) or a page of a project, with `skillsaw tree publish-record` in its checkout; for the Workbench page, with `workbench tree`. Then it builds. |

`publish-kb.sh` (next to this file) does step 5 of the procedure in one command. It is a shell
script, not a command of `workbench-tree.mjs`:

```sh
ember-workbench/_tree/publish-kb.sh                        # build, commit and push the public page
ember-workbench/_tree/publish-kb.sh --no-push              # commit, but do not push
ember-workbench/_tree/publish-kb.sh --ref till=my-branch   # build one project from a branch that is not merged
```

1. It clones each repo of `projects.txt` that has no checkout, then fetches the default branch of
   each repo (or the `--ref`). It reads each project from a temporary worktree of that commit, so
   it does not change the branch or the files of your checkout.
2. It builds skillsaw in the worktree of `joegaudet/skillsaw` with pnpm, and sets `SKILLSAW_REPO`
   to that worktree for the build. Thus it does not use or change the build of your checkout.
3. It runs `build --public`, then commits `ember-workbench/knowledge-base/index.html` on the
   current branch of the site, and pushes the branch. The commit message names the commit of each
   project. A push to `master` publishes the page.

`--projects FILE` and `--out FILE` change the project list and the page.

## Procedure

1. Run `show`. Find the problems:
   - A project with `no checkout`: ask the user for the path, and change `projects.txt`.
   - A project with pages under *Not placed*, or with no groups.
2. For each project with pages under *Not placed*: do steps 2 to 4 of the skillsaw `tree`
   skill in its checkout (`.claude/skills/tree/SKILL.md` of the checkout, or the skillsaw plugin).
   Ask only for the gaps, and one project at a time. When the user says that the pages can
   stay, go to the next project.
3. Run `build`, then `check`. Fix each problem in the `tree.json` of that project. Then run
   `build` again.
4. If the user asks for a link, or to publish or share the tree, **and** the agent has a tool
   that publishes an HTML page to claude.ai (for example the `Artifact` tool of Claude Code):
   1. Run `stale`. When it prints `none`, stop.
   2. Publish each row, in the printed order. When a row has a link, publish to that link, so
      that the link stays the same:
      - **A bundle** (`<project>  tree`): in the checkout of the project, run
        `npx @skillsaw/cli publish tree --json`. Add `--assets files` when the CLI is not a
        release. Then publish the bundle as section 9 of `rules/skillsaw-interviews.md` of
        skillsaw tells: one artifact with several files. Its link is `published.tree` of the
        `tree.json` of the project.
      - **A page with its own link**: publish its file to the link in `published` of the
        `tree.json` of the project.
      - **The Workbench page** (`workbench  tree`): publish the file. Its link is in
        `out/workbench-tree.json`.
   3. After each publish, run `publish-record <project> <key> --url <link>` before the next
      publish. Then go to step 1. The first publish of a bundle takes two passes, as in
      skillsaw: the new link goes into the breadcrumbs of each page of the project.

   On the Workbench page, each page links into the bundle of its project, with its page link in
   the hash (for example `…#adr-0003-scaled-scroll`). A page with its own link keeps that link.

   Without such a tool, or with no request to publish: the page stays at `out/index.html`.
   Its links are relative paths to the checkouts, so they open only on this computer.
5. To change the public page: run `publish-kb.sh`. It builds the page from the merged `main` of
   each project, then commits and pushes `ember-workbench/knowledge-base/index.html` in the site
   repo. When the build stops with `no URL for`, set `tracker.pagesUrl` in that project, and make
   its Pages workflow write the bundle to `<site>/docs/` with
   `npx -y @skillsaw/cli@0.5 publish tree --assets files --out <site>/docs`.
6. Tell the user the link or the path of the Workbench page, and the count of pages in each
   project (`build` prints it).

## Where is a document?

When the user asks for a document of a Workbench tool, run `show --links` and give the link
of the page, or its path.

## Checklist

- [ ] `check` prints `ok` for each project, or the user knows which checkouts are missing.
- [ ] *Not placed* is empty in each project, or the user said that the pages there can stay.
- [ ] `stale` prints `none`, or the user did not ask to publish, or the agent has no tool to publish.

## Convert Markdown docs

`convert-md.mjs` changes the Markdown plans and ADRs of one repo into skillsaw pages:

```sh
node convert-md.mjs ~/dev/millwork convert/millwork.json --today 2026-12-04
```

- It keeps each word of the source. It puts each section into the section of the skillsaw
  template with the same function. A template section with no source text says "Not recorded
  in the original plan" (or ADR). Thus `skillsaw adr check` and `prd check` can fail on these
  gaps: they are gaps of the source, not errors of the conversion.
- It keeps the git history of each file in the changelog of its page, and adds one row for
  the conversion.
- It changes the links between the docs into links to the new pages, and links to other files
  of the repo into GitHub URLs.
- It writes `.skillsaw/config.json` (livery and `tracker.pagesUrl`), `docs/tree.json` (groups,
  places and the `up` link) and builds the tree.
- Then it deletes the Markdown files and changes the references to them in the other text
  files of the repo into the Pages URL of the new page. It prints each bare file name that it
  did not change.

After a conversion, add the bundle step to the Pages workflow of the repo
(`npx -y @skillsaw/cli@0.5 publish tree --assets files --out <site>/docs`), run the gates of the
repo, and open a PR.

## Add a project

Add `<owner/repo>:<local checkout>` to `projects.txt`. When the tool is in
`../footer/family.json`, the page uses its name and its place in the Workbench order. Else the
project goes last, with a name from its repo name. The logo is `../images/logos/<repo>.svg`,
when it is there.
