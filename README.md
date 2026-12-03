joegaudet.github.io
===================

joegaudet.com

## Pages

- `/` is the personal homepage.
- `/ember-workbench/` is the Ember Workbench page. The folder has no links to the rest of the
  site, so it can move to its own domain as one folder.

## Checks

The checks are in `_tests/`. Jekyll does not publish folders that start with `_`.

```bash
cd _tests
npm install
npx playwright install chromium-headless-shell
npm test              # Playwright spec for the Workbench page, the homepage link and the sitemap
npm run links         # fails on a dead link in index.html or ember-workbench/index.html
npm run test:footer   # the Workbench footer kit (ember-workbench/footer/)
node serve.mjs &      # a local server on port 4173, with gzip like GitHub Pages
npm run lighthouse    # fails below 95 for performance or accessibility
npm run screenshots   # desktop and phone, light and dark, into _tests/out/
```

The Workbench footer of each tool site comes from `ember-workbench/footer/`; see its README.
The footer of the Workbench page is written by `node ember-workbench/footer/footer.mjs`
(settings: `workbench-footer.json`).

The tool list for the checks is in `_tests/tools.mjs`. When a tool on the bench ships, change
its card in `ember-workbench/index.html` and its entry in `tools.mjs`.

The Workbench share image and the Marquetry, Millwork, Benchdog, Lattice, Meridian, Skillsaw, Switchyard, Real Enums, Harnessed and Dovetail cards come from `ember-workbench/_src/`. Run
`ember-workbench/_src/render-cards.sh` after you change them.
