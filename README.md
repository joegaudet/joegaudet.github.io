joegaudet.github.io
===================

joegaudet.com

## Pages

- `/` is the personal homepage.
- `ember-workbench/` is the Ember Workbench page, at https://ember-workbench.com/. The folder has
  no links to the rest of the site, and it has its own `CNAME`, `robots.txt` and `sitemap.xml`.

## Ember Workbench domain

GitHub Pages gives one custom domain to each repo, and this repo has joegaudet.com. So the
`publish-workbench` workflow copies `ember-workbench/` to the root of
[joegaudet/ember-workbench](https://github.com/joegaudet/ember-workbench), and GitHub Pages
publishes that repo at ember-workbench.com. The workflow runs on each push to `master` that
changes `ember-workbench/`, and you can also run it by hand. It does not copy the `_` folders.

- Change the Workbench here, not in joegaudet/ember-workbench. The workflow replaces that repo.
- The workflow pushes with a deploy key. The private key is the `WORKBENCH_DEPLOY_KEY` secret of
  this repo. The public key is a deploy key, with write access, on joegaudet/ember-workbench.
- Because joegaudet/ember-workbench has a custom domain, GitHub sends
  joegaudet.com/ember-workbench/ to ember-workbench.com.
- DNS for ember-workbench.com: four `A` records (185.199.108.153, 185.199.109.153,
  185.199.110.153, 185.199.111.153), four `AAAA` records (2606:50c0:8000::153,
  2606:50c0:8001::153, 2606:50c0:8002::153, 2606:50c0:8003::153), and `www` as a `CNAME` to
  joegaudet.github.io.

## Checks

The checks are in `_tests/`. Jekyll does not publish folders that start with `_`.

```bash
cd _tests
npm install
npx playwright install chromium-headless-shell
npm test              # Playwright spec for the Workbench page, the homepage link and the sitemap
npm run links         # fails on a dead link in index.html or ember-workbench/index.html
node serve.mjs &      # a local server on port 4173, with gzip like GitHub Pages
npm run lighthouse    # fails below 95 for performance or accessibility
npm run screenshots   # desktop and phone, light and dark, into _tests/out/
```

The tool list for the checks is in `_tests/tools.mjs`. When a tool on the bench ships, change
its card in `ember-workbench/index.html` and its entry in `tools.mjs`.

The Workbench share image and the Marquetry, Millwork, Benchdog, Lattice, Meridian, Skillsaw, Switchyard, Real Enums and Harnessed cards come from `ember-workbench/_src/`. Run
`ember-workbench/_src/render-cards.sh` after you change them.
