// The tool sites under ember-workbench.dev. Each tool repo deploys its site to GitHub Pages at
// joegaudet.com/<repo>/, and the Vercel project of ember-workbench.dev proxies /<slug>/ to it.
// Run `node ember-workbench/_src/sites.mjs` after a change: it writes ember-workbench/vercel.json.
// Plan: ~/dev/workbench-domain-move-plan.md.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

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

export function vercelConfig(sites = SITES) {
  const redirects = [];
  const rewrites = [];
  for (const { repo, slug } of sites) {
    redirects.push({ source: `/${slug}`, destination: `/${slug}/`, permanent: true });
    if (slug !== repo) {
      redirects.push({ source: `/${repo}`, destination: `/${slug}/`, permanent: true });
      redirects.push({ source: `/${repo}/:path(.*)`, destination: `/${slug}/:path`, permanent: true });
    }
    // :path* does not match a path that ends in "/" on Vercel; :path(.*) does.
    rewrites.push({ source: `/${slug}/:path(.*)`, destination: `https://joegaudet.com/${repo}/:path` });
  }
  // No trailingSlash option: with false, Vercel strips the slash and loops with the redirects.
  return { redirects, rewrites };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = fileURLToPath(new URL('../vercel.json', import.meta.url));
  writeFileSync(out, JSON.stringify(vercelConfig(), null, 2) + '\n');
  console.log(`wrote ${out}`);
}
