// Skillsaw from its repo, not from npm. The tools here (workbench-tree.mjs, convert-md.mjs and
// ../_release/workbench.mjs) use the CLI and the library of the skillsaw checkout. Thus they get
// a change of skillsaw when it is on `main`, before a release puts it on npm.
//
// The checkout is SKILLSAW_REPO, else the `joegaudet/skillsaw:<path>` line of projects.txt.
// After a pull, build it:
//
//   cd <checkout> && pnpm install && pnpm --filter @skillsaw/cli build
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
export const SKILLSAW_REPO = 'joegaudet/skillsaw'

/** The skillsaw checkout: SKILLSAW_REPO, else its line in the project list. */
export function skillsawRepo(projects = join(HERE, 'projects.txt'), env = process.env) {
  if (env.SKILLSAW_REPO) return resolve(env.SKILLSAW_REPO.replace(/^~(?=\/)/, homedir()))
  const line = existsSync(projects)
    ? readFileSync(projects, 'utf8')
        .split('\n')
        .map((l) => l.replace(/#.*/, '').trim())
        .find((l) => l.startsWith(`${SKILLSAW_REPO}:`))
    : undefined
  if (!line) throw new Error(`no skillsaw checkout: add ${SKILLSAW_REPO}:<path> to ${projects}, or set SKILLSAW_REPO`)
  return resolve(line.slice(SKILLSAW_REPO.length + 1).trim().replace(/^~(?=\/)/, homedir()))
}

const BUILD = (repo) => `run \`pnpm install && pnpm --filter @skillsaw/cli build\` in ${repo}`

/** The CLI of the checkout (packages/cli/dist/cli.js). It stops when the checkout has no build. */
export function skillsawCli(repo = skillsawRepo()) {
  if (!existsSync(repo))
    throw new Error(`no skillsaw checkout at ${repo}: clone ${SKILLSAW_REPO} there, change projects.txt, or set SKILLSAW_REPO`)
  if (!existsSync(join(repo, 'packages/cli/package.json'))) throw new Error(`${repo} is not a skillsaw checkout`)
  const cli = join(repo, 'packages/cli/dist/cli.js')
  if (!existsSync(cli)) throw new Error(`skillsaw has no build at ${cli}: ${BUILD(repo)}`)
  return cli
}

/** True when a source file of the CLI is newer than its build: a pull came after the last build. */
export function buildIsOld(repo = skillsawRepo()) {
  const built = statSync(skillsawCli(repo)).mtimeMs
  const newer = (dir) =>
    readdirSync(dir, { withFileTypes: true }).some((e) =>
      e.isDirectory() ? newer(join(dir, e.name)) : statSync(join(dir, e.name)).mtimeMs > built,
    )
  return newer(join(repo, 'packages/cli/src'))
}

/** The library of the checkout (packages/cli/dist/index.js). It warns when the build is old. */
export async function importSkillsaw(repo = skillsawRepo()) {
  skillsawCli(repo)
  if (buildIsOld(repo)) console.error(`warning: the skillsaw build is older than its source: ${BUILD(repo)}`)
  return import(pathToFileURL(join(repo, 'packages/cli/dist/index.js')).href)
}
