# The Ember Workbench footer

Each Workbench site has the same footer. The footer has these parts:

- the gem and the name of the site, the licence, and the photo of the holder;
- the links of the site, in one fixed order (`ORDER` in `footer.mjs`);
- an optional notice, for the credits of ported work;
- the family row: "Part of Ember Workbench" and each tool on the bench, with its gem.

This folder is the source. Each Workbench repo has a copy at `scripts/workbench-footer/`, and its
own settings in `workbench-footer.json` at its root. `footer.mjs` tells the settings.

## Change the footer

1. Change a file in this folder: `family.json` (the tools), `footer.css` or `footer.mjs`.
2. Run `node --test _tests/footer.test.mjs`.
3. Push to `master`.
4. In each Workbench repo, run `node scripts/workbench-footer/footer.mjs --from <this folder or its raw URL>`,
   then commit. The test of each repo (`--check`) fails until the copy is current.

## Add a tool

Add the tool to `family.json` in the order of the catalog on the Workbench page, and add its gem
to `ember-workbench/images/logos/<slug>.svg`. Then update each repo.
