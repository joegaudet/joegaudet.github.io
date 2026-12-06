// The tool sites under ember-workbench.dev: the table that middleware.js and _src/sites.mjs use.
// Each tool repo deploys its site to GitHub Pages at joegaudet.com/<repo>/.
// After a change, run `node ember-workbench/_src/sites.mjs` to write vercel.json.

// `short` is the new slug of a repo with the ember- prefix. It goes live only when `rebuilt` is
// true: the guide of the repo must first build with rootURL /<short>/, or its router fails.
export const SITES = [
  { repo: 'ember-joinery', short: 'joinery', rebuilt: false },
  { repo: 'ember-formwright', short: 'formwright', rebuilt: false },
  { repo: 'ember-lattice', short: 'lattice', rebuilt: false },
  { repo: 'ember-marquetry', short: 'marquetry', rebuilt: false },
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
  { repo: 'spline' },
  { repo: 'foreman' },
  { repo: 'veneer' },
  { repo: 'msgid' },
].map((s) => ({ ...s, slug: s.short && s.rebuilt ? s.short : s.repo }));
