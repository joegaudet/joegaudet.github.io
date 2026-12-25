// The tool sites under ember-workbench.dev: the table that middleware.js and _src/sites.mjs use.
// Each tool repo deploys its site to GitHub Pages of its owner: the ember-workbench org
// (ember-workbench.github.io/<repo>/), or `owner: 'joegaudet'` (joegaudet.com/<repo>/).
// After a change, run `node ember-workbench/_src/sites.mjs` to write vercel.json.

// `short` is the new slug of a repo with the ember- prefix. `stage` moves it in three steps, so no
// guide breaks (the guide builds with one rootURL):
//   long   the hub serves /<repo>/ only, and the links use it.
//   both   the hub also serves /<short>/. Merge the rebuild PR of the repo (rootURL /<short>/) now.
//   short  the links use /<short>/, and /<repo>/ gets a 301 to it.
export function site(s) {
  const slug = s.stage === 'short' ? s.short : s.repo;
  const paths = s.stage === 'both' ? [s.repo, s.short] : [slug];
  const upstream = s.owner === 'joegaudet' ? 'https://joegaudet.com' : 'https://ember-workbench.github.io';
  return { ...s, slug, paths, upstream };
}

export const SITES = [
  { repo: 'ember-joinery', short: 'joinery', stage: 'short' },
  { repo: 'ember-formwright', short: 'formwright', stage: 'short' },
  { repo: 'ember-lattice', short: 'lattice', stage: 'short' },
  { repo: 'ember-marquetry', short: 'marquetry', stage: 'short' },
  { repo: 'harnessed' },
  { repo: 'real-enums' },
  { repo: 'millwork' },
  { repo: 'meridian' },
  { repo: 'switchyard' },
  { repo: 'benchdog' },
  { repo: 'jig' },
  { repo: 'skillsaw' },
  { repo: 'dovetail' },
  { repo: 'scribe' },
  { repo: 'till' },
  { repo: 'kiln' },
  { repo: 'lumberyard' },
  { repo: 'spline' },
  { repo: 'foreman' },
  { repo: 'veneer' },
  { repo: 'truss' },
  { repo: 'inlay' },
  { repo: 'biscuit' },
  { repo: 'ledger' },
  { repo: 'railyard' },
  { repo: 'msgid', owner: 'joegaudet' },
].map(site);
