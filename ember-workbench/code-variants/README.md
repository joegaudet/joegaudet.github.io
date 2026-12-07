# Code variants: stock Ember and Veneer

Each code example on a Workbench site has two variants: stock Ember and Veneer. The plan is
`~/dev/workbench-dogfood-plan.md`, Phase 5.

## Rules

- Write the stock Ember sample only. The build makes the Veneer variant with `rewriteModule`
  of `@veneer-ts/codemod`, the code of `veneer adopt`.
- When the codemod cannot make the change (the typed router, typed query params,
  `createContext()`, server render code), write a second fence after the stock fence:

  ````md
  ```ts
  this.router.transitionTo('post', id);
  ```

  ```ts veneer
  this.router.transitionTo('post', { id });
  ```
  ````

- When the two variants are the same, the page shows the same code and the line "No change on
  Veneer."

## API

- `codeVariants(code, lang, { rewriteModule, veneer })` returns
  `{ stock, veneer, same, source }`. `source` is `'hand'` or `'codemod'`. When the codemod
  cannot parse a short sample, the result has `error`, and the two variants are the same.
- `fencePairs(markdown)` returns the fences of a page, each with its hand-written Veneer fence.

The caller gives `rewriteModule`, so this file has no dependency. Veneer is not on npm yet.

## Tests

`cd _tests && node --test code-variants.test.mjs`
