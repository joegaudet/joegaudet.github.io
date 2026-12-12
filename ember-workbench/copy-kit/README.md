# The Ember Workbench copy kit

Each Workbench library has a CLI that copies the source of an item into an app, as the `add`
command of shadcn/ui does. The item can be a component, a codec or an adapter. The CLI also
copies each file that the item imports, and installs the npm packages that the copies need.
Joinery started it: `npx ember-joinery add dialog`.

This folder is the source of the engine of that CLI. Each library has a copy in the package of
its CLI. Do not edit a copy. Change the source, run its tests, then copy it to each library
again. The release kit (`../release-kit/`) and the footer kit (`../footer/`) use the same
pattern.

Joinery and Marquetry have an engine of their own (`packages/cli/lib/cli.mjs`). The other
libraries use this kit.

## The files

- `lib/build-registry.mjs` reads `copy.config.json` and writes the registry: `registry/files/`
  and `registry/manifest.json`. Its header tells each key of `copy.config.json`.
- `lib/copy.mjs` is the CLI: `add [items...]` and `list`, with the flags of Joinery's CLI
  (`--yes`, `--overwrite`, `--cwd`, `--all`, `--path`, `--silent`, `--dry-run`, `--diff`,
  `--view`). It reads the manifest for the command name, the record file (`<tool>.json`), the
  default folder and the notes.
- `tests/copy-engine.test.mjs` tests both files on a small repo in a temporary folder.

A note of `copy.config.json` shows after `add`. Give it `"unless": "<package>"` to hide it when
the app has that package. Give it `"items": [...]` to show it only when `add` copies one of
those items, or an item that imports one of them. A `.d.ts` file that declares a module
(`declare module 'js-quantities'`) is copied with each item that imports that module.

Run the tests: `node --test tests/*.test.mjs`.

## Add the CLI to a library

1. Make the CLI package, or use the CLI that the library has. Copy `lib/` and
   `tests/copy-engine.test.mjs` into it, with no change.
2. Write `copy.config.json` next to its `package.json`: the command, the record file, the
   default folder, the noun and the sources of the items.
3. Give the package these scripts: `"build": "node lib/build-registry.mjs"`, the same for
   `prepack`, and `"test": "node --test tests/*.test.mjs"`. Put `registry/` in `files` and in
   `.gitignore`.
4. Add the bin: it calls `run(process.argv.slice(2))` of `lib/copy.mjs`.
5. Add a test that builds the real registry and runs `add` into a temporary app.
6. Show the copy command on the marketing page and in the guide: a "Copy the source" page, and
   the command on each page of an item that has an install command.

The first library with this kit is Formwright (`packages/cli`). Use it as the example.
