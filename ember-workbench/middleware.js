// Vercel Routing Middleware for ember-workbench.dev. It serves each tool path from the GitHub
// Pages site of the repo, and changes the joegaudet.com links in text responses to
// ember-workbench.dev, so a reader stays on this domain. Other paths go on to the hub files.
// It also adds the command palette of the Workbench (command-palette/) to each HTML page of a
// tool site, so the palette is on each site with no change to the repos.
// The live demos (live-demos/) go in each page in the same way. The demos themselves are an Ember
// app: _demos/ is its source, and the publish-workbench workflow puts its build on GitHub Pages.
// Plan: ~/dev/workbench-domain-move-plan.md.
import { SITES } from './workbench-sites.js';

const UPSTREAM = 'https://joegaudet.com';
// The Pages host of the org repos. Their pages can link to it or to joegaudet.com.
const ORG = 'https://ember-workbench.github.io';
const HOME = 'https://ember-workbench.dev';
const TEXT = /^(text\/|application\/(javascript|json|xml|ld\+json|manifest\+json)|image\/svg\+xml)/;
const FORWARD = ['accept', 'range', 'if-none-match', 'if-modified-since'];

// The built demos. Vercel serves the files of the repo and runs no build, so they come from Pages.
const DEMOS = '/demos/';

export function upstreamFor(pathname, sites = SITES) {
  if (pathname.startsWith(DEMOS)) return `${UPSTREAM}/ember-workbench${pathname}`;
  for (const { repo, paths, upstream } of sites) {
    const path = paths.find((p) => pathname === `/${p}` || pathname.startsWith(`/${p}/`));
    if (path) return `${upstream}/${repo}${pathname.slice(path.length + 1)}`;
  }
  return null;
}

export function rewriteLinks(text) {
  let out = text.replaceAll(`${UPSTREAM}/ember-workbench/`, `${HOME}/`);
  for (const { repo, slug } of SITES)
    for (const host of [UPSTREAM, ORG]) out = out.replaceAll(`${host}/${repo}/`, `${HOME}/${slug}/`);
  return out;
}

// The palette: its rules for the page, and its script. boot.js loads the rest when it is needed.
const PALETTE = '<link rel="stylesheet" href="/command-palette/page.css"><script type="module" src="/command-palette/boot.js"></script>';
// The live demos: they take the place of the drawings and the pictures. See live-demos/embed.js.
const LIVE_DEMOS = '<link rel="stylesheet" href="/live-demos/embed.css"><script type="module" src="/live-demos/embed.js"></script>';

/**
 * Adds the palette and the live demos to an HTML page, before </head>. A page that has the palette, or that has
 * <meta name="workbench-palette" content="off">, stays as it is.
 */
export function injectPalette(html, tags = PALETTE + LIVE_DEMOS) {
  if (html.includes('command-palette/boot.js') || /<meta[^>]+name=["']workbench-palette["'][^>]+content=["']off["']/i.test(html))
    return html;
  const at = html.search(/<\/head\s*>/i);
  return at < 0 ? html : html.slice(0, at) + tags + html.slice(at);
}

// An HTML page changes here (the palette and the demos), so its ETag gets a mark. A browser that kept a page from
// before the mark gets the page again, not a 304 for the copy with no palette.
const MARK = '-wb2';
export const markTag = (etag) => etag.replace(/"$/, `${MARK}"`);

/** The headers to send to Pages for a request: the conditional headers of a page lose the mark. */
export function forwardHeaders(incoming) {
  const headers = {};
  for (const name of FORWARD) if (incoming.has(name)) headers[name] = incoming.get(name);
  if (/text\/html/.test(incoming.get('accept') ?? '')) {
    const tag = headers['if-none-match'];
    if (tag?.includes(MARK)) headers['if-none-match'] = tag.replaceAll(MARK, '');
    else {
      delete headers['if-none-match'];
      delete headers['if-modified-since'];
    }
  }
  return headers;
}

export default async function middleware(request) {
  const url = new URL(request.url);
  const target = upstreamFor(url.pathname);
  if (!target) return; // a hub file

  const headers = forwardHeaders(request.headers);
  // manual: a Pages redirect (for example to add the "/") must not leave ember-workbench.dev.
  const upstream = await fetch(target + url.search, { method: request.method, headers, redirect: 'manual' });

  const out = new Headers(upstream.headers);
  // fetch gives the body without its compression, so these headers are no longer true.
  out.delete('content-encoding');
  out.delete('content-length');
  const location = out.get('location');
  if (location) out.set('location', rewriteLinks(location));

  // A demo has no links to change, and it is in a frame, so it gets no palette.
  if (url.pathname.startsWith(DEMOS)) return new Response(upstream.body, { status: upstream.status, headers: out });

  const type = out.get('content-type') ?? '';
  const text = TEXT.test(type) && upstream.body;
  let body = text ? rewriteLinks(await upstream.text()) : upstream.body;
  // A page of an Ember guide comes with the status 404 (the 404 page of GitHub Pages is the app),
  // and it shows a page all the same. So each HTML page gets the palette.
  const page = /^text\/html/.test(type) || (upstream.status === 304 && /text\/html/.test(request.headers.get('accept') ?? ''));
  if (text && page) body = injectPalette(body);
  if (page && out.get('etag')) out.set('etag', markTag(out.get('etag')));
  return new Response(body, { status: upstream.status, headers: out });
}
