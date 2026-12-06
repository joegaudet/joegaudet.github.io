// Vercel Routing Middleware for ember-workbench.dev. It serves each tool path from the GitHub
// Pages site of the repo, and changes the joegaudet.com links in text responses to
// ember-workbench.dev, so a reader stays on this domain. Other paths go on to the hub files.
// Plan: ~/dev/workbench-domain-move-plan.md.
import { SITES } from './workbench-sites.js';

const UPSTREAM = 'https://joegaudet.com';
const HOME = 'https://ember-workbench.dev';
const TEXT = /^(text\/|application\/(javascript|json|xml|ld\+json|manifest\+json)|image\/svg\+xml)/;
const FORWARD = ['accept', 'range', 'if-none-match', 'if-modified-since'];
// Veneer keeps joegaudet.com links: its demos accept steps only from that origin (plan step 5).
const LINKED = SITES.filter((s) => s.repo !== 'veneer');

export function upstreamFor(pathname, sites = SITES) {
  for (const { repo, paths } of sites) {
    const path = paths.find((p) => pathname === `/${p}` || pathname.startsWith(`/${p}/`));
    if (path) return `${UPSTREAM}/${repo}${pathname.slice(path.length + 1)}`;
  }
  return null;
}

export function rewriteLinks(text) {
  let out = text.replaceAll(`${UPSTREAM}/ember-workbench/`, `${HOME}/`);
  for (const { repo, slug } of LINKED) out = out.replaceAll(`${UPSTREAM}/${repo}/`, `${HOME}/${slug}/`);
  return out;
}

export default async function middleware(request) {
  const url = new URL(request.url);
  const target = upstreamFor(url.pathname);
  if (!target) return; // a hub file

  const headers = {};
  for (const name of FORWARD) if (request.headers.has(name)) headers[name] = request.headers.get(name);
  // manual: a Pages redirect (for example to add the "/") must not go to joegaudet.com.
  const upstream = await fetch(target + url.search, { method: request.method, headers, redirect: 'manual' });

  const out = new Headers(upstream.headers);
  // fetch gives the body without its compression, so these headers are no longer true.
  out.delete('content-encoding');
  out.delete('content-length');
  const location = out.get('location');
  if (location) out.set('location', rewriteLinks(location));

  const text = TEXT.test(out.get('content-type') ?? '') && upstream.body;
  const body = text ? rewriteLinks(await upstream.text()) : upstream.body;
  return new Response(body, { status: upstream.status, headers: out });
}
