// The tool sites under ember-workbench.dev. Each tool repo deploys its site to GitHub Pages at
// <owner Pages host>/<repo>/, and the Vercel project of ember-workbench.dev proxies /<slug>/ to it.
// Run `node ember-workbench/_src/sites.mjs` after a change: it writes ember-workbench/vercel.json.
// Plan: ~/dev/workbench-domain-move-plan.md.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { SITES } from '../workbench-sites.js';

export { SITES };

export function vercelConfig(sites = SITES) {
  const redirects = [];
  const rewrites = [];
  for (const { repo, slug, paths, upstream } of sites) {
    for (const path of paths) {
      redirects.push({ source: `/${path}`, destination: `/${path}/`, permanent: true });
      // :path* does not match a path that ends in "/" on Vercel; :path(.*) does.
      rewrites.push({ source: `/${path}/:path(.*)`, destination: `${upstream}/${repo}/:path` });
    }
    if (!paths.includes(repo)) {
      redirects.push({ source: `/${repo}`, destination: `/${slug}/`, permanent: true });
      redirects.push({ source: `/${repo}/:path(.*)`, destination: `/${slug}/:path`, permanent: true });
    }
  }
  // No trailingSlash option: with false, Vercel strips the slash and loops with the redirects.
  return { redirects, rewrites };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = fileURLToPath(new URL('../vercel.json', import.meta.url));
  writeFileSync(out, JSON.stringify(vercelConfig(), null, 2) + '\n');
  console.log(`wrote ${out}`);
}
