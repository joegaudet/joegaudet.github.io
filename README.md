joegaudet.github.io
===================

joegaudet.com

## Pages

- `/` is the personal homepage.
- `ember-workbench/` is the Ember Workbench page, at https://ember-workbench.dev/. The folder has
  no links to the rest of the site, and it has its own `CNAME`, `robots.txt` and `sitemap.xml`.
  It shows an example app with a tag for each tool in it, then a list of all the tools with
  filters. Each tool has a kind: a library (a package in the Ember app), an app (it runs beside the
  app) or tooling (for the code, its config and its agents). `page.js` and `works-on/filter.js`
  run the tags, the filters and the tabs. `_src/versions.mjs` writes the versions from npm.
- `ember-workbench/BRAND.md` gives the brand rules of the Workbench sites: the header, the
  page, the drawn app with its tags, the guides and the copy. Read it before you make or change a tool site.
  It is published with the page, so it is also in joegaudet/ember-workbench and at
  https://ember-workbench.dev/BRAND.md.

## Ember Workbench domain

Vercel serves ember-workbench.dev. The Vercel project `ember-workbench` is on the personal team
(`vercel -Q ~/.vercel-personal`). It uses the Git integration with this repo, branch `master`,
and its root directory is `ember-workbench/`.

- The project serves the hub files with no build. `ember-workbench/.vercelignore` keeps the `_`
  folders off the site.
- Each tool site stays on GitHub Pages at joegaudet.com/<repo>/. The hub proxies
  ember-workbench.dev/<slug>/ to it. The table of tool sites is
  `ember-workbench/_src/sites.mjs`. After a change, run `node ember-workbench/_src/sites.mjs`.
  It writes `ember-workbench/vercel.json`. `_tests/vercel-hub.test.mjs` checks the result.
- The four repos with the `ember-` prefix get a short slug (for example `/joinery/`) when
  `rebuilt` is true. Set it only after the guide of the repo builds with the new `rootURL`.
- Vercel is the registrar and the DNS host. The root and `www` use the Vercel default records.
  `www` sends readers to the root with a 308.
- The `publish-workbench` workflow continues to copy `ember-workbench/` to
  [joegaudet/ember-workbench](https://github.com/joegaudet/ember-workbench), at
  joegaudet.com/ember-workbench/. The tool sites load the footer images from there. Each HTML
  page there is `_src/old-hub-redirect.html`, which sends the reader to ember-workbench.dev.
- ember-workbench.com is also on Vercel. A Vercel project, `ember-workbench-redirect`, sends it
  (and www) to ember-workbench.dev with a permanent redirect.
- The plan for the move is `~/dev/workbench-domain-move-plan.md`.

## The command palette

`ember-workbench/command-palette/` is the search of the Workbench (⌘K, Ctrl+K, `/` or the search
button in the bar). It is on the Workbench page and on each tool site: the middleware
(`ember-workbench/middleware.js`) adds `page.css` and `boot.js` to each HTML page that it proxies.
A page with `<meta name="workbench-palette" content="off">` does not get it. The palette is in a
shadow root, so the CSS of a site does not change it.

On a tool site, the palette shows three groups: the sections of the open page, the sections of the
guide of the tool, then the other tools. A site with a Scribe palette gives its own
`search-index.json`. For the other sites, `command-palette/guides/<id>.json` is the guide index.
Make these files again after a guide changes (Playwright opens each page of each guide):

```bash
node ember-workbench/_src/palette-guides.mjs                # all the tools
node ember-workbench/_src/palette-guides.mjs --only dovetail
```

On a site with a Scribe palette or a Kolay guide search, the Workbench button takes the place of
that search, and the palette gets Ctrl+K. On other sites, a Ctrl+K handler of the site stays first.

## The Workbench tree

`ember-workbench/_tree/` is a Claude Code skill that is only for us (`workbench-tree`). It makes one
Skillsaw knowledge base for all the Workbench projects: Ember Workbench at the top, each project
under it, and under each project its one-pagers, PRDs, ADRs and other skillsaw pages. It reads
the local checkouts in `projects.txt`. Its `SKILL.md` tells how to set it up.

The public copy is `ember-workbench/knowledge-base/index.html`
(https://ember-workbench.dev/knowledge-base/). It uses the frame of the skillsaw knowledge base:
the tree of pages at the side, and one pane at a time. Each link on it goes to a page on the docs
site of a tool. The knowledge base of each tool links back up to it. The page has a search palette
(⌘K): full text and vector search of the text of each page, in the browser. `build` writes its
files into `knowledge-base/search/`; `_tree/SKILL.md` tells how it works.

Each build also writes `index.json` next to the page: the same tree as data, with the sections and
the sha256 of each page. The public copy is at https://ember-workbench.dev/knowledge-base/index.json.
The Lumberyard server and agents read it.

The scripts in `_tree/` and `_release/` use skillsaw from its checkout (the `joegaudet/skillsaw`
line of `_tree/projects.txt`, or `SKILLSAW_REPO`), not from npm. Build the checkout after each
pull: `pnpm install && pnpm --filter @skillsaw/cli build`. `convert-md.mjs` changed the
Markdown plans and ADRs of the tools into skillsaw pages; `convert/` has the plan of each repo.

```bash
cd ember-workbench/_tree
npm install
npm test                                   # unit tests, and a test with real skillsaw projects (needs the skillsaw build)
node workbench-tree.mjs build              # writes out/index.html and out/index.json (git does not track out/)
node workbench-tree.mjs build --public     # writes ../knowledge-base/index.html and index.json: URLs only (and search/)
node workbench-tree.mjs model              # only to change the search model: writes search/model.bin
./publish-kb.sh                            # fetches main of each project, builds --public, commits and pushes
```

`publish-kb.sh` clones each repo of `projects.txt` that has no checkout. It reads each project from
a temporary worktree of its default branch, so your checkouts stay as they are. Add `--no-push` to
commit only, or `--ref <repo>=<branch>` to build one project from a branch that is not merged.

## The live demos

`ember-workbench/_demos/` is an Ember app with one demo for each drawing and picture of the landing pages.
The `publish-workbench` workflow builds it to `demos/` in joegaudet/ember-workbench, and the middleware
serves that at ember-workbench.dev/demos/. `ember-workbench/live-demos/embed.js` puts the demos in the pages:
the middleware adds it to each page of a tool site, so the tool repos need no change.

```bash
cd ember-workbench/_demos
pnpm install
DEMOS_ONLY=spline pnpm build   # the demos of one tool; without DEMOS_ONLY, all of them
pnpm test                      # starts each demo of dist/ at two widths, and checks its size
```

A demo is a folder in `app/demos/` with an `index.gts` and a `demo.json`: the title, the page (`"truss"`, or `""`
for the Workbench page) and `replaces`, the selector of its drawing or picture. `also` gives a second place. The rules are in section 4 of
`ember-workbench/BRAND.md`.

## Checks

The checks are in `_tests/`. Jekyll does not publish folders that start with `_`.

```bash
cd _tests
npm install
npx playwright install chromium-headless-shell
npm test              # Playwright spec for the Workbench page, the homepage link and the sitemap
npm run links         # fails on a dead link in index.html or ember-workbench/index.html
npm run test:footer   # the Workbench footer kit (ember-workbench/footer/)
npm run test:release-kit  # the Workbench release kit (ember-workbench/release-kit/)
node serve.mjs &      # a local server on port 4173, with gzip like GitHub Pages
npm run lighthouse    # fails below 95 for performance or accessibility
npm run screenshots   # desktop and phone, light and dark, into _tests/out/
```

The Workbench footer of each tool site comes from `ember-workbench/footer/`; see its README.
The footer of the Workbench page is written by `node ember-workbench/footer/footer.mjs`
(settings: `workbench-footer.json`).

Each tool repo publishes through the release kit in `ember-workbench/release-kit/`: one
`release.yml`, with OIDC trusted publishing first. See its README. The audit of all the tools:

```bash
node ember-workbench/release-kit/audit.mjs --family ember-workbench/footer/family.json --local ~/dev
```

Until trust is set on each package, one npm token can publish for every repo. Make it in your own
terminal. The token goes to the `NPM_TOKEN` secret of each repo and to a file on your laptop:

```bash
node ember-workbench/release-kit/token.mjs --yes
```

The tool list for the checks is in `_tests/tools.mjs`. When a tool on the bench ships, change
its card in `ember-workbench/index.html` and its entry in `tools.mjs`.

The share image of the Workbench comes from its page. Render it again when the headline or the drawing
changes: `node ember-workbench/footer/card.mjs ember-workbench/index.html ember-workbench/images/og-image.png`.
The pictures of the search preview come from the share images of the tool sites:
`node ember-workbench/_src/previews.mjs`.
