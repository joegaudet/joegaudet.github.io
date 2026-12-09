// Fails on any dead link or asset in the pages below. Local paths must exist on disk;
// external URLs must answer 2xx or 3xx.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pages = ['index.html', 'ember-workbench/index.html'];
// Hosts that this repo publishes, and the folder of each one. A URL on these hosts is checked on
// disk when this repo has the file, so a new page does not fail before it goes live. The other
// pages on joegaudet.com come from other repos; check them over the network.
const ownHosts = { 'https://joegaudet.com': '', 'https://ember-workbench.dev': 'ember-workbench' };
const ownHost = 'https://joegaudet.com';
// Hosts that refuse automated requests; a 403 or 429 from them is not a dead link.
const botWalls = ['linkedin.com', 'x.com', 'instagram.com'];

const failures = [];

// npmjs.com refuses automated requests, so check that the package exists in the registry.
async function checkNpmPackage(name) {
  const res = await fetch(`https://registry.npmjs.org/${name.replace('/', '%2F')}`, { method: 'GET' });
  return res.ok ? null : `${res.status} from the npm registry`;
}

const npmPage = /^https:\/\/www\.npmjs\.com\/package\/((?:@[\w.-]+\/)?[\w.-]+)$/;
const seen = new Map();

async function checkUrl(url) {
  if (seen.has(url)) return seen.get(url);
  const run = (async () => {
    for (const method of ['HEAD', 'GET']) {
      try {
        const res = await fetch(url, { method, redirect: 'follow', headers: { 'user-agent': 'site-link-check' } });
        if (res.ok) return null;
        if ([403, 429].includes(res.status) && botWalls.some((h) => new URL(url).hostname.endsWith(h))) return null;
        if (method === 'GET') return `${res.status}`;
      } catch (e) {
        if (method === 'GET') return e.message;
      }
    }
  })();
  seen.set(url, run);
  return run;
}

// The file in this repo that a site path maps to, or null when another repo publishes it.
function localPath(path) {
  const file = join(root, path.split(/[?#]/)[0]);
  if (path.endsWith('/')) return existsSync(join(file, 'index.html')) ? file : null;
  return existsSync(file) ? file : null;
}

for (const pagePath of pages) {
  const html = readFileSync(join(root, pagePath), 'utf8');
  const refs = [...html.matchAll(/\s(?:href|src|content)="([^"]+)"/g)].map((m) => m[1]);
  for (const ref of new Set(refs)) {
    if (/^(mailto:|#|data:)/.test(ref) || !/^(https?:|\/|\.|[\w-]+[/.])/.test(ref)) continue;
    if (/^https?:\/\/(fonts\.(googleapis|gstatic)\.com)\/?$/.test(ref)) continue; // preconnect origins
    let error;
    const host = Object.keys(ownHosts).find((h) => ref.startsWith(h + '/'));
    const ownLocal = host ? localPath(join('/', ownHosts[host], ref.slice(host.length))) : null;
    if (ownLocal) {
      // This repo publishes the URL; the file on disk is what will go live.
    } else if (npmPage.test(ref)) {
      error = await checkNpmPackage(ref.match(npmPage)[1]);
    } else if (/^https?:/.test(ref)) {
      error = await checkUrl(ref);
    } else {
      const local = ref.startsWith('/') ? join(root, ref) : join(root, dirname(pagePath), ref);
      const file = local.split(/[?#]/)[0];
      const exists = existsSync(file) && (!file.endsWith('/') || existsSync(join(file, 'index.html')));
      // Paths like /harnessed/ live in other repos on the same Pages host.
      if (!exists) error = ref.startsWith('/') ? await checkUrl(ownHost + ref) : 'missing file';
    }
    if (error) failures.push(`${pagePath}: ${ref} -> ${error}`);
  }
}

// Every package in the Workbench install blocks (the libraries, and the apps and tooling) must exist in the registry.
const workbench = readFileSync(join(root, 'ember-workbench/index.html'), 'utf8');
const install = [...workbench.matchAll(/<code id="install-[a-z]+">([\s\S]*?)<\/code>/g)].map((m) => m[1]).join('\n');
const packages = install
  .replace(/<[^>]+>/g, '')
  .split('\n')
  .filter((line) => line.startsWith('npm i'))
  .flatMap((line) => line.split(/\s+/).filter((word) => !word.startsWith('-') && /^@?[\w.-]+(\/[\w.-]+)?$/.test(word) && !['npm', 'i'].includes(word)));
if (packages.length === 0) failures.push('ember-workbench/index.html: the install block has no packages');
for (const name of packages) {
  const error = await checkNpmPackage(name);
  if (error) failures.push(`ember-workbench/index.html install block: ${name} -> ${error}`);
}

if (failures.length) {
  console.error(`Dead links:\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log(`All links in ${pages.join(', ')} are live.`);
