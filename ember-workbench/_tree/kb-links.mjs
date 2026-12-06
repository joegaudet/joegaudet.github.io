// Changes the joegaudet.com tool links in the knowledge base to ember-workbench.dev, with the
// same rule as the hub middleware. publish-kb.sh runs it after the build.
import { readFileSync, writeFileSync } from 'node:fs';
import { rewriteLinks } from '../middleware.js';

const kb = new URL('../knowledge-base/', import.meta.url);
for (const file of ['index.html', 'search/index.json']) {
  const path = new URL(file, kb);
  writeFileSync(path, rewriteLinks(readFileSync(path, 'utf8')));
}
