# Trusted publishing: the runbook of each repo

Written on 2026-12-04 from the audit before the rollout and the `release-kit.json` of each repo. The
plan is "Trusted publishing for every Ember Workbench repo". The kit is `ember-workbench/release-kit/`.

Audit before: 86 of 172 npm packages with the latest version through OIDC; 3 PyPI and 4 RubyGems
packages, none through OIDC; `bootstrap-publish.yml` in 11 of 12 repos.

Step 1 (the PR) is done on the branch `claude/friendly-euler-roe6xb` of each repo. Steps 2 to 5 need your laptop,
your npm login and 2FA, or the registry and GitHub settings. `npm trust` needs npm 11.15.0 or later (the plan said
11.10; the npm 11 docs say 11.15.0).

## The token bridge (optional)

One npm token can publish for every repo until trust is set. Make it in your own terminal, from
the root of joegaudet.github.io:

```bash
node ember-workbench/release-kit/token.mjs          # dry run: the repos and their NPM_TOKEN secrets
node ember-workbench/release-kit/token.mjs --yes    # npm asks for your password and 2FA
```

The token goes to the `NPM_TOKEN` secret of the 12 tools and dovetail, and to
`~/.config/ember-workbench/npmrc`. It does not show on the screen. In a release, npm tries
OIDC first and uses the token only for a package with no trust setting. So with the token, a
release works before step 2. A trust setting still needs a publish within 2 days, so set trust
just before a release. The token is not done: steps 2 to 5 stay the aim, and step 5 ends with
`token.mjs --remove --yes`. npm stops direct publishing with a 2FA-bypass token in January
2027. After that, use `--stage-only` or trust.

Audit of the whole Workbench, from this repo:

```bash
node ember-workbench/release-kit/audit.mjs --family ember-workbench/footer/family.json --local ~/dev
GITHUB_TOKEN=$(gh auth token --user joegaudet) node ember-workbench/release-kit/audit.mjs \
  --family ember-workbench/footer/family.json --github --secrets --json audit.json
```

## skillsaw (wave 1, the pilot)

Registries: npm  
npm scope: `@skillsaw/*`. Public packages: 1.  
Audit before: 1 of 1 latest via OIDC  
Branch: `claude/friendly-euler-roe6xb` on `joegaudet/skillsaw`

### 1. Adopt the kit (PR)

- [x] `node scripts/release-kit/release-kit.mjs --from <workbench release-kit>`
- [x] `release-kit.json` filled in; `.prettierignore` and the lint ignores list `scripts/release-kit/`
- [x] `release.yml` written from the template; `scripts/release-kit.test.mjs` runs `--check` in CI
- [x] `bootstrap-publish.yml` deleted (it was gone already)
- [x] no changeset: no release is needed
- [x] PR: https://github.com/joegaudet/skillsaw/pull/29
- [ ] merge the PR (after joegaudet.github.io#40)

### 2–3. Trust and release

- [x] not needed: the latest version of each package came through OIDC, so trust is set

### 5. Lock down

```bash
cd ~/dev/skillsaw && node scripts/release-kit/trust.mjs --lockdown --yes   # "Require 2FA and disallow tokens"
gh secret list --repo joegaudet/skillsaw
gh api repos/joegaudet/skillsaw/environments --jq '.environments[].name'
gh secret delete NPM_TOKEN --repo joegaudet/skillsaw  # if the list shows it
gh api -X DELETE repos/joegaudet/skillsaw/environments/npm-bootstrap  # if the list shows it
```

- [ ] npm: "Require 2FA and disallow tokens" on all 1 packages
- [ ] repo and environments: no `NPM_TOKEN` secret, and no `npm-bootstrap` environment. With the token bridge, run `token.mjs --remove --yes` when every repo is locked.
- [ ] `node scripts/release-kit/audit.mjs --check` passes

## real-enums (wave 1)

Registries: npm  
npm scope: `@real-enums/*`. Public packages: 7.  
Audit before: 7 of 7 latest via OIDC  
Branch: `claude/friendly-euler-roe6xb` on `joegaudet/real-enums`

### 1. Adopt the kit (PR)

- [x] `node scripts/release-kit/release-kit.mjs --from <workbench release-kit>`
- [x] `release-kit.json` filled in; `.prettierignore` and the lint ignores list `scripts/release-kit/`
- [x] `release.yml` written from the template; `scripts/release-kit.test.mjs` runs `--check` in CI
- [x] `bootstrap-publish.yml` deleted
- [x] no changeset: no release is needed
- [x] PR: https://github.com/joegaudet/real-enums/pull/35
- [ ] merge the PR (after joegaudet.github.io#40)

### 2–3. Trust and release

- [x] not needed: the latest version of each package came through OIDC, so trust is set

### 5. Lock down

```bash
cd ~/dev/real-enums && node scripts/release-kit/trust.mjs --lockdown --yes   # "Require 2FA and disallow tokens"
gh secret list --repo joegaudet/real-enums
gh api repos/joegaudet/real-enums/environments --jq '.environments[].name'
gh secret delete NPM_TOKEN --repo joegaudet/real-enums  # if the list shows it
gh api -X DELETE repos/joegaudet/real-enums/environments/npm-bootstrap  # if the list shows it
```

- [ ] npm: "Require 2FA and disallow tokens" on all 7 packages
- [ ] repo and environments: no `NPM_TOKEN` secret, and no `npm-bootstrap` environment. With the token bridge, run `token.mjs --remove --yes` when every repo is locked.
- [ ] `node scripts/release-kit/audit.mjs --check` passes

## switchyard (wave 1)

Registries: npm  
npm scope: `@switchyard-ts/*`. Public packages: 11.  
Audit before: 11 of 11 latest via OIDC  
Branch: `claude/friendly-euler-roe6xb` on `joegaudet/switchyard`

### 1. Adopt the kit (PR)

- [x] `node scripts/release-kit/release-kit.mjs --from <workbench release-kit>`
- [x] `release-kit.json` filled in; `.prettierignore` and the lint ignores list `scripts/release-kit/`
- [x] `release.yml` written from the template; `scripts/release-kit.test.mjs` runs `--check` in CI
- [x] `bootstrap-publish.yml` deleted
- [x] no changeset: no release is needed
- [x] PR: https://github.com/joegaudet/switchyard/pull/43
- [ ] merge the PR (after joegaudet.github.io#40)

### 2–3. Trust and release

- [x] not needed: the latest version of each package came through OIDC, so trust is set

### 5. Lock down

```bash
cd ~/dev/switchyard && node scripts/release-kit/trust.mjs --lockdown --yes   # "Require 2FA and disallow tokens"
gh secret list --repo joegaudet/switchyard
gh api repos/joegaudet/switchyard/environments --jq '.environments[].name'
gh secret delete NPM_TOKEN --repo joegaudet/switchyard  # if the list shows it
gh api -X DELETE repos/joegaudet/switchyard/environments/npm-bootstrap  # if the list shows it
```

- [ ] npm: "Require 2FA and disallow tokens" on all 11 packages
- [ ] repo and environments: no `NPM_TOKEN` secret, and no `npm-bootstrap` environment. With the token bridge, run `token.mjs --remove --yes` when every repo is locked.
- [ ] `node scripts/release-kit/audit.mjs --check` passes

## ember-joinery (wave 1)

Registries: npm  
npm scope: `@ember-joinery/*`, `ember-joinery`. Public packages: 13.  
Audit before: 13 of 13 latest via OIDC  
Branch: `claude/friendly-euler-roe6xb` on `joegaudet/ember-joinery`

### 1. Adopt the kit (PR)

- [x] `node scripts/release-kit/release-kit.mjs --from <workbench release-kit>`
- [x] `release-kit.json` filled in; `.prettierignore` and the lint ignores list `scripts/release-kit/`
- [x] `release.yml` written from the template; `scripts/release-kit.test.mjs` runs `--check` in CI
- [x] `bootstrap-publish.yml` deleted
- [x] no changeset: no release is needed
- [x] PR: https://github.com/joegaudet/ember-joinery/pull/39
- [ ] merge the PR (after joegaudet.github.io#40)

### 2–3. Trust and release

- [x] not needed: the latest version of each package came through OIDC, so trust is set

### 5. Lock down

```bash
cd ~/code/ember-joinery && node scripts/release-kit/trust.mjs --lockdown --yes   # "Require 2FA and disallow tokens"
gh secret list --repo joegaudet/ember-joinery
gh api repos/joegaudet/ember-joinery/environments --jq '.environments[].name'
gh secret delete NPM_TOKEN --repo joegaudet/ember-joinery  # if the list shows it
gh api -X DELETE repos/joegaudet/ember-joinery/environments/npm-bootstrap  # if the list shows it
```

- [ ] npm: "Require 2FA and disallow tokens" on all 13 packages
- [ ] repo and environments: no `NPM_TOKEN` secret, and no `npm-bootstrap` environment. With the token bridge, run `token.mjs --remove --yes` when every repo is locked.
- [ ] `node scripts/release-kit/audit.mjs --check` passes

## benchdog (wave 1, then 4)

Registries: npm | PyPI | RubyGems  
npm scope: `@benchdog-ts/*`. Public packages: 18.  
Audit before: 18 of 18 latest via OIDC  
Branch: `claude/friendly-euler-roe6xb` on `joegaudet/benchdog`

### 1. Adopt the kit (PR)

- [x] `node scripts/release-kit/release-kit.mjs --from <workbench release-kit>`
- [x] `release-kit.json` filled in; `.prettierignore` and the lint ignores list `scripts/release-kit/`
- [x] `release.yml` written from the template; `scripts/release-kit.test.mjs` runs `--check` in CI
- [x] `bootstrap-publish.yml` deleted
- [x] no changeset: no release is needed
- [x] PR: https://github.com/joegaudet/benchdog/pull/100
- [ ] merge the PR (after joegaudet.github.io#40)

### 2–3. Trust and release

- [x] not needed: the latest version of each package came through OIDC, so trust is set

### 4. PyPI and RubyGems (wave 4)

`node scripts/release-kit/trust.mjs` prints these forms with the links. Environment: `release`. GitHub makes the environment when a job first uses it; add a required reviewer to it if you want one.

- [ ] PyPI: trusted publisher `benchdog` → `joegaudet/benchdog`, `release.yml`, env `release`
- [ ] PyPI: trusted publisher `benchdog-django` → `joegaudet/benchdog`, `release.yml`, env `release`
- [ ] RubyGems: trusted publisher `benchdog` → `joegaudet/benchdog`, `release.yml`, env `release`
- [ ] RubyGems: trusted publisher `benchdog-flipper` → `joegaudet/benchdog`, `release.yml`, env `release`
- [ ] RubyGems: trusted publisher `benchdog-rails` → `joegaudet/benchdog`, `release.yml`, env `release`
- [ ] bump the Python and Ruby versions, then release. Each registry then shows an attestation.
  - versions now: PyPI `benchdog` 0.1.0, PyPI `benchdog-django` 0.1.0, RubyGems `benchdog` 0.1.0, RubyGems `benchdog-flipper` 0.1.0, RubyGems `benchdog-rails` 0.1.0

### 5. Lock down

```bash
cd ~/dev/benchdog && node scripts/release-kit/trust.mjs --lockdown --yes   # "Require 2FA and disallow tokens"
gh secret list --repo joegaudet/benchdog
gh api repos/joegaudet/benchdog/environments --jq '.environments[].name'
gh secret delete NPM_TOKEN --repo joegaudet/benchdog  # if the list shows it
gh secret delete PYPI_TOKEN --repo joegaudet/benchdog  # if the list shows it
gh secret delete RUBYGEMS_API_KEY --repo joegaudet/benchdog  # if the list shows it
gh api -X DELETE repos/joegaudet/benchdog/environments/npm-bootstrap  # if the list shows it
```

- [ ] npm: "Require 2FA and disallow tokens" on all 18 packages
- [ ] PyPI / RubyGems: revoke the API tokens with a scope for benchdog, benchdog-django, benchdog-rails, benchdog-flipper
- [ ] repo and environments: no `NPM_TOKEN`, `PYPI_TOKEN`, `RUBYGEMS_API_KEY` secret, and no `npm-bootstrap` environment. With the token bridge, run `token.mjs --remove --yes` when every repo is locked.
- [ ] `node scripts/release-kit/audit.mjs --check` passes

## meridian (wave 2)

Registries: npm  
npm scope: `@meridian-ts/*`. Public packages: 16.  
Audit before: 15 of 16 latest via OIDC (1 via a token: 1.1.0)  
Branch: `claude/friendly-euler-roe6xb` on `joegaudet/meridian`

### 1. Adopt the kit (PR)

- [x] `node scripts/release-kit/release-kit.mjs --from <workbench release-kit>`
- [x] `release-kit.json` filled in; `.prettierignore` and the lint ignores list `scripts/release-kit/`
- [x] `release.yml` written from the template; `scripts/release-kit.test.mjs` runs `--check` in CI
- [x] `bootstrap-publish.yml` deleted
- [x] changeset: patch for every public package (`.changeset/publish-through-oidc.md`)
- [x] PR: https://github.com/joegaudet/meridian/pull/11
- [ ] merge the PR (after joegaudet.github.io#40)

### 2. Set trust (laptop, npm >= 11.15.0, 2FA)

Do this at most 2 days before step 3. A new trust setting expires after 2 days if no publish uses it.

```bash
cd ~/dev/meridian && git switch main && git pull
node scripts/release-kit/trust.mjs          # dry run: read the list
node scripts/release-kit/trust.mjs --yes    # one 2FA window
```

- [ ] 1 packages: `@meridian-ts/test-support`
- [ ] `npm trust list <pkg>` shows `joegaudet/meridian` · `release.yml` for each

### 3. Release through OIDC

- [ ] merge the version PR; push the tag of its version (expected `v1.1.1`)
  - other changesets are pending too (1), so the version can be higher than a patch
- [ ] `node scripts/release-kit/audit.mjs --check`: 16 of 16 latest via OIDC

### 5. Lock down

```bash
cd ~/dev/meridian && node scripts/release-kit/trust.mjs --lockdown --yes   # "Require 2FA and disallow tokens"
gh secret list --repo joegaudet/meridian
gh api repos/joegaudet/meridian/environments --jq '.environments[].name'
gh secret delete NPM_TOKEN --repo joegaudet/meridian  # if the list shows it
gh api -X DELETE repos/joegaudet/meridian/environments/npm-bootstrap  # if the list shows it
```

- [ ] npm: "Require 2FA and disallow tokens" on all 16 packages
- [ ] repo and environments: no `NPM_TOKEN` secret, and no `npm-bootstrap` environment. With the token bridge, run `token.mjs --remove --yes` when every repo is locked.
- [ ] `node scripts/release-kit/audit.mjs --check` passes

## millwork (wave 2)

Registries: npm  
npm scope: `@millwork-ts/*`. Public packages: 18.  
Audit before: 16 of 18 latest via OIDC (2 via a token: 1.1.0)  
Branch: `claude/friendly-euler-roe6xb` on `joegaudet/millwork`

### 1. Adopt the kit (PR)

- [x] `node scripts/release-kit/release-kit.mjs --from <workbench release-kit>`
- [x] `release-kit.json` filled in; `.prettierignore` and the lint ignores list `scripts/release-kit/`
- [x] `release.yml` written from the template; `scripts/release-kit.test.mjs` runs `--check` in CI
- [x] `bootstrap-publish.yml` deleted
- [x] changeset: patch for every public package (`.changeset/publish-through-oidc.md`)
- [x] PR: https://github.com/joegaudet/millwork/pull/14
- [ ] merge the PR (after joegaudet.github.io#40)

### 2. Set trust (laptop, npm >= 11.15.0, 2FA)

Do this at most 2 days before step 3. A new trust setting expires after 2 days if no publish uses it.

```bash
cd ~/dev/millwork && git switch main && git pull
node scripts/release-kit/trust.mjs          # dry run: read the list
node scripts/release-kit/trust.mjs --yes    # one 2FA window
```

- [ ] 2 packages: `@millwork-ts/codegen`, `@millwork-ts/contract`
- [ ] `npm trust list <pkg>` shows `joegaudet/millwork` · `release.yml` for each

### 3. Release through OIDC

- [ ] merge the version PR; push the tag of its version (expected `v1.1.1`)
- [ ] `node scripts/release-kit/audit.mjs --check`: 18 of 18 latest via OIDC

### 5. Lock down

```bash
cd ~/dev/millwork && node scripts/release-kit/trust.mjs --lockdown --yes   # "Require 2FA and disallow tokens"
gh secret list --repo joegaudet/millwork
gh api repos/joegaudet/millwork/environments --jq '.environments[].name'
gh secret delete NPM_TOKEN --repo joegaudet/millwork  # if the list shows it
gh api -X DELETE repos/joegaudet/millwork/environments/npm-bootstrap  # if the list shows it
```

- [ ] npm: "Require 2FA and disallow tokens" on all 18 packages
- [ ] repo and environments: no `NPM_TOKEN` secret, and no `npm-bootstrap` environment. With the token bridge, run `token.mjs --remove --yes` when every repo is locked.
- [ ] `node scripts/release-kit/audit.mjs --check` passes

## ember-formwright (wave 2)

Registries: npm  
npm scope: `@ember-formwright/*`. Public packages: 12.  
Audit before: 5 of 12 latest via OIDC (7 via a token: 4.0.0)  
Branch: `claude/friendly-euler-roe6xb` on `joegaudet/ember-formwright`

### 1. Adopt the kit (PR)

- [x] `node scripts/release-kit/release-kit.mjs --from <workbench release-kit>`
- [x] `release-kit.json` filled in; `.prettierignore` and the lint ignores list `scripts/release-kit/`
- [x] `release.yml` written from the template; `scripts/release-kit.test.mjs` runs `--check` in CI
- [x] `bootstrap-publish.yml` deleted
- [x] changeset: patch for every public package (`.changeset/publish-through-oidc.md`)
- [x] PR: https://github.com/joegaudet/ember-formwright/pull/65
- [ ] merge the PR (after joegaudet.github.io#40)

### 2. Set trust (laptop, npm >= 11.15.0, 2FA)

Do this at most 2 days before step 3. A new trust setting expires after 2 days if no publish uses it.

```bash
cd ~/dev/ember-formwright-skills && git switch main && git pull
node scripts/release-kit/trust.mjs          # dry run: read the list
node scripts/release-kit/trust.mjs --yes    # one 2FA window
```

- [ ] 7 packages: `@ember-formwright/changeset`, `@ember-formwright/file-upload`, `@ember-formwright/layouts`, `@ember-formwright/millwork`, `@ember-formwright/power-calendar`, `@ember-formwright/power-select`, `@ember-formwright/tiptap`
- [ ] `npm trust list <pkg>` shows `joegaudet/ember-formwright` · `release.yml` for each

### 3. Release through OIDC

- [ ] merge the version PR; push the tag of its version (expected `v4.0.1`)
- [ ] `node scripts/release-kit/audit.mjs --check`: 12 of 12 latest via OIDC

### 5. Lock down

```bash
cd ~/dev/ember-formwright-skills && node scripts/release-kit/trust.mjs --lockdown --yes   # "Require 2FA and disallow tokens"
gh secret list --repo joegaudet/ember-formwright
gh api repos/joegaudet/ember-formwright/environments --jq '.environments[].name'
gh secret delete NPM_TOKEN --repo joegaudet/ember-formwright  # if the list shows it
gh api -X DELETE repos/joegaudet/ember-formwright/environments/npm-bootstrap  # if the list shows it
```

- [ ] npm: "Require 2FA and disallow tokens" on all 12 packages
- [ ] repo and environments: no `NPM_TOKEN` secret, and no `npm-bootstrap` environment. With the token bridge, run `token.mjs --remove --yes` when every repo is locked.
- [ ] `node scripts/release-kit/audit.mjs --check` passes

## jig (wave 3)

Registries: npm  
npm scope: `@jig-ts/*`. Public packages: 12.  
Audit before: 0 of 12 latest via OIDC (12 via a token: 0.2.0)  
Branch: `claude/friendly-euler-roe6xb` on `joegaudet/jig`

### 1. Adopt the kit (PR)

- [x] `node scripts/release-kit/release-kit.mjs --from <workbench release-kit>`
- [x] `release-kit.json` filled in; `.prettierignore` and the lint ignores list `scripts/release-kit/`
- [x] `release.yml` written from the template; `scripts/release-kit.test.mjs` runs `--check` in CI
- [x] `bootstrap-publish.yml` deleted
- [x] changeset: patch for every public package (`.changeset/publish-through-oidc.md`)
- [x] PR: https://github.com/joegaudet/jig/pull/18
- [ ] merge the PR (after joegaudet.github.io#40)

### 2. Set trust (laptop, npm >= 11.15.0, 2FA)

Do this at most 2 days before step 3. A new trust setting expires after 2 days if no publish uses it.

```bash
cd ~/dev/jig && git switch main && git pull
node scripts/release-kit/trust.mjs          # dry run: read the list
node scripts/release-kit/trust.mjs --yes    # one 2FA window
```

- [ ] 12 packages: `@jig-ts/cli`, `@jig-ts/core`, `@jig-ts/ember`, `@jig-ts/harnessed`, `@jig-ts/mirage`, `@jig-ts/msw`, `@jig-ts/showcase`, `@jig-ts/skills`, `@jig-ts/snapshot`, `@jig-ts/test`, `@jig-ts/vite`, `@jig-ts/warp-drive`
- [ ] `npm trust list <pkg>` shows `joegaudet/jig` · `release.yml` for each

### 3. Release through OIDC

- [ ] merge the version PR; push the tag of its version (expected `v0.2.1`)
- [ ] `node scripts/release-kit/audit.mjs --check`: 12 of 12 latest via OIDC

### 5. Lock down

```bash
cd ~/dev/jig && node scripts/release-kit/trust.mjs --lockdown --yes   # "Require 2FA and disallow tokens"
gh secret list --repo joegaudet/jig
gh api repos/joegaudet/jig/environments --jq '.environments[].name'
gh secret delete NPM_TOKEN --repo joegaudet/jig  # if the list shows it
gh api -X DELETE repos/joegaudet/jig/environments/npm-bootstrap  # if the list shows it
```

- [ ] npm: "Require 2FA and disallow tokens" on all 12 packages
- [ ] repo and environments: no `NPM_TOKEN` secret, and no `npm-bootstrap` environment. With the token bridge, run `token.mjs --remove --yes` when every repo is locked.
- [ ] `node scripts/release-kit/audit.mjs --check` passes

## ember-marquetry (wave 3)

Registries: npm  
npm scope: `@ember-marquetry/*`, `ember-marquetry`. Public packages: 16.  
Audit before: 0 of 16 latest via OIDC (16 via a token: 1.0.0)  
Branch: `claude/friendly-euler-roe6xb` on `joegaudet/ember-marquetry`

### 1. Adopt the kit (PR)

- [x] `node scripts/release-kit/release-kit.mjs --from <workbench release-kit>`
- [x] `release-kit.json` filled in; `.prettierignore` and the lint ignores list `scripts/release-kit/`
- [x] `release.yml` written from the template; `scripts/release-kit.test.mjs` runs `--check` in CI
- [x] `bootstrap-publish.yml` deleted
- [x] changeset: patch for every public package (`.changeset/publish-through-oidc.md`)
- [x] PR: https://github.com/joegaudet/ember-marquetry/pull/11
- [ ] merge the PR (after joegaudet.github.io#40)

### 2. Set trust (laptop, npm >= 11.15.0, 2FA)

Do this at most 2 days before step 3. A new trust setting expires after 2 days if no publish uses it.

```bash
cd ~/dev/ember-marquetry && git switch main && git pull
node scripts/release-kit/trust.mjs          # dry run: read the list
node scripts/release-kit/trust.mjs --yes    # one 2FA window
```

- [ ] 16 packages: `@ember-marquetry/a2ui`, `@ember-marquetry/ag-ui`, `@ember-marquetry/ai-sdk`, `@ember-marquetry/chat`, `ember-marquetry`, `@ember-marquetry/core`, `@ember-marquetry/ember`, `@ember-marquetry/eslint-plugin`, `@ember-marquetry/formwright`, `@ember-marquetry/inspector`, `@ember-marquetry/joinery`, `@ember-marquetry/markdown`, `@ember-marquetry/mcp-apps`, `@ember-marquetry/skills`, `@ember-marquetry/sse`, `@ember-marquetry/test-support`
- [ ] `npm trust list <pkg>` shows `joegaudet/ember-marquetry` · `release.yml` for each

### 3. Release through OIDC

- [ ] merge the version PR; push the tag of its version (expected `v1.0.1`)
  - other changesets are pending too (2), so the version can be higher than a patch
- [ ] `node scripts/release-kit/audit.mjs --check`: 16 of 16 latest via OIDC

### 5. Lock down

```bash
cd ~/dev/ember-marquetry && node scripts/release-kit/trust.mjs --lockdown --yes   # "Require 2FA and disallow tokens"
gh secret list --repo joegaudet/ember-marquetry
gh api repos/joegaudet/ember-marquetry/environments --jq '.environments[].name'
gh secret delete NPM_TOKEN --repo joegaudet/ember-marquetry  # if the list shows it
gh api -X DELETE repos/joegaudet/ember-marquetry/environments/npm-bootstrap  # if the list shows it
```

- [ ] npm: "Require 2FA and disallow tokens" on all 16 packages
- [ ] repo and environments: no `NPM_TOKEN` secret, and no `npm-bootstrap` environment. With the token bridge, run `token.mjs --remove --yes` when every repo is locked.
- [ ] `node scripts/release-kit/audit.mjs --check` passes

## ember-lattice (wave 3, then 4)

Registries: npm | PyPI | RubyGems  
npm scope: `@ember-lattice/*`, `ember-lattice`. Public packages: 24.  
Audit before: 0 of 24 latest via OIDC (24 via a token: 1.0.0)  
Branch: `claude/friendly-euler-roe6xb` on `joegaudet/ember-lattice`

### 1. Adopt the kit (PR)

- [x] `node scripts/release-kit/release-kit.mjs --from <workbench release-kit>`
- [x] `release-kit.json` filled in; `.prettierignore` and the lint ignores list `scripts/release-kit/`
- [x] `release.yml` written from the template; `scripts/release-kit.test.mjs` runs `--check` in CI
- [x] `bootstrap-publish.yml` deleted
- [x] changeset: patch for every public package (`.changeset/publish-through-oidc.md`)
- [x] PR: https://github.com/joegaudet/ember-lattice/pull/15
- [ ] merge the PR (after joegaudet.github.io#40)

### 2. Set trust (laptop, npm >= 11.15.0, 2FA)

Do this at most 2 days before step 3. A new trust setting expires after 2 days if no publish uses it.

```bash
cd ~/dev/ember-lattice && git switch main && git pull
node scripts/release-kit/trust.mjs          # dry run: read the list
node scripts/release-kit/trust.mjs --yes    # one 2FA window
```

- [ ] 24 packages: `@ember-lattice/charts`, `ember-lattice`, `@ember-lattice/collab`, `@ember-lattice/column-types`, `@ember-lattice/core`, `@ember-lattice/data`, `@ember-lattice/data-ag-grid`, `@ember-lattice/data-fetch`, `@ember-lattice/data-graphql`, `@ember-lattice/data-warp-drive`, `@ember-lattice/editing`, `@ember-lattice/ember`, `@ember-lattice/export`, `@ember-lattice/formula`, `@ember-lattice/formula-ironcalc`, `@ember-lattice/marquetry`, `@ember-lattice/protocol`, `@ember-lattice/server`, `@ember-lattice/sheet`, `@ember-lattice/state`, `@ember-lattice/test-support`, `@ember-lattice/theme`, `@ember-lattice/ui`, `@ember-lattice/virtual`
- [ ] `npm trust list <pkg>` shows `joegaudet/ember-lattice` · `release.yml` for each

### 3. Release through OIDC

- [ ] merge the version PR; push the tag of its version (expected `v1.0.1`)
  - before the tag: set the PyPI publisher of `lattice-grid` (step 4). This release publishes lattice-grid 0.1.0 to PyPI, and the job fails without it
- [ ] `node scripts/release-kit/audit.mjs --check`: 24 of 24 latest via OIDC

### 4. PyPI and RubyGems (wave 4)

`node scripts/release-kit/trust.mjs` prints these forms with the links. Environment: `release`. GitHub makes the environment when a job first uses it; add a required reviewer to it if you want one.

- [ ] PyPI: pending publisher `lattice-grid` → `joegaudet/ember-lattice`, `release.yml`, env `release`
- [ ] RubyGems: trusted publisher `lattice-grid` → `joegaudet/ember-lattice`, `release.yml`, env `release`
- [ ] bump the Python and Ruby versions, then release. Each registry then shows an attestation.
  - versions now: PyPI `lattice-grid` not published, RubyGems `lattice-grid` 0.1.0

### 5. Lock down

```bash
cd ~/dev/ember-lattice && node scripts/release-kit/trust.mjs --lockdown --yes   # "Require 2FA and disallow tokens"
gh secret list --repo joegaudet/ember-lattice
gh api repos/joegaudet/ember-lattice/environments --jq '.environments[].name'
gh secret delete NPM_TOKEN --repo joegaudet/ember-lattice  # if the list shows it
gh secret delete PYPI_TOKEN --repo joegaudet/ember-lattice  # if the list shows it
gh secret delete RUBYGEMS_API_KEY --repo joegaudet/ember-lattice  # if the list shows it
gh api -X DELETE repos/joegaudet/ember-lattice/environments/npm-bootstrap  # if the list shows it
```

- [ ] npm: "Require 2FA and disallow tokens" on all 24 packages
- [ ] PyPI / RubyGems: revoke the API tokens with a scope for lattice-grid
- [ ] repo and environments: no `NPM_TOKEN`, `PYPI_TOKEN`, `RUBYGEMS_API_KEY` secret, and no `npm-bootstrap` environment. With the token bridge, run `token.mjs --remove --yes` when every repo is locked.
- [ ] `node scripts/release-kit/audit.mjs --check` passes

## harnessed (wave 3)

Registries: npm  
npm scope: `@harnessed-ts/*`. Public packages: 24.  
Audit before: 0 of 24 latest via OIDC (24 via a token: 0.11.0)  
Branch: `claude/friendly-euler-roe6xb` on `joegaudet/harnessed`

### 1. Adopt the kit (PR)

- [x] `node scripts/release-kit/release-kit.mjs --from <workbench release-kit>`
- [x] `release-kit.json` filled in; `.prettierignore` and the lint ignores list `scripts/release-kit/`
- [x] `release.yml` written from the template; `scripts/release-kit.test.mjs` runs `--check` in CI
- [x] `bootstrap-publish.yml` deleted
- [x] changeset: patch for every public package (`.changeset/publish-through-oidc.md`)
- [x] PR: https://github.com/joegaudet/harnessed/pull/140
- [ ] merge the PR (after joegaudet.github.io#40)

### 2. Set trust (laptop, npm >= 11.15.0, 2FA)

Do this at most 2 days before step 3. A new trust setting expires after 2 days if no publish uses it.

```bash
cd ~/dev/harnessed && git switch main && git pull
node scripts/release-kit/trust.mjs          # dry run: read the list
node scripts/release-kit/trust.mjs --yes    # one 2FA window
```

- [ ] 24 packages: `@harnessed-ts/angular`, `@harnessed-ts/chai`, `@harnessed-ts/claude`, `@harnessed-ts/config`, `@harnessed-ts/conformance`, `@harnessed-ts/core`, `@harnessed-ts/cypress`, `@harnessed-ts/dom`, `@harnessed-ts/ember`, `@harnessed-ts/eslint-plugin`, `@harnessed-ts/gherkin`, `@harnessed-ts/mock`, `@harnessed-ts/nightwatch`, `@harnessed-ts/page`, `@harnessed-ts/playwright`, `@harnessed-ts/puppeteer`, `@harnessed-ts/qunit`, `@harnessed-ts/resolve`, `@harnessed-ts/route`, `@harnessed-ts/should`, `@harnessed-ts/storybook`, `@harnessed-ts/testcafe`, `@harnessed-ts/vitest-browser`, `@harnessed-ts/webdriverio`
- [ ] `npm trust list <pkg>` shows `joegaudet/harnessed` · `release.yml` for each

### 3. Release through OIDC

- [ ] merge the version PR; push the tag of its version (expected `v0.11.1`)
- [ ] `node scripts/release-kit/audit.mjs --check`: 24 of 24 latest via OIDC

### 5. Lock down

```bash
cd ~/dev/harnessed && node scripts/release-kit/trust.mjs --lockdown --yes   # "Require 2FA and disallow tokens"
gh secret list --repo joegaudet/harnessed
gh api repos/joegaudet/harnessed/environments --jq '.environments[].name'
gh secret delete NPM_TOKEN --repo joegaudet/harnessed  # if the list shows it
gh api -X DELETE repos/joegaudet/harnessed/environments/npm-bootstrap  # if the list shows it
```

- [ ] npm: "Require 2FA and disallow tokens" on all 24 packages
- [ ] repo and environments: no `NPM_TOKEN` secret, and no `npm-bootstrap` environment. With the token bridge, run `token.mjs --remove --yes` when every repo is locked.
- [ ] `node scripts/release-kit/audit.mjs --check` passes

## till (on the bench)

Registries: npm now. The gems (`till`, `till-rails`) and the Python packages (`till-core`,
`till-django`) come later: they carry the `till` binary, and the binary is not in them yet.  
npm scope: `@till-ts/*`. Public packages: 13. None is on npm, and no name is taken on npm, PyPI or
RubyGems.org (2026-12-06).  
Merged: https://github.com/joegaudet/till/pull/3 (606e740 on `main`)

### 1. Adopt the kit (PR)

- [x] `release-kit.json`: npm and `pages`. No `pypi` or `rubygems` yet.
- [x] `release.yml` written from the template; `scripts/release-kit.test.mjs` runs `--check` in CI
- [x] `binaries.yml` attaches the binaries to the GitHub release after `release.yml`. It publishes to
  no registry, so `--check` passes.
- [x] PR: https://github.com/joegaudet/till/pull/3 (CI passes)
- [x] merge the PR, and close https://github.com/joegaudet/till/pull/4 (the same change, made a
  second time)
- [x] then add `joegaudet/till` to `repos.txt`, so that `release-workbench.sh` releases it

### 2. Claim the names, then set trust (laptop, npm >= 11.15.0, 2FA)

npm cannot set trust on a name that does not exist. Claim each name, or give the repo the token:

```bash
cd ~/dev/till && git switch main && git pull
node scripts/release-kit/claim.mjs @till-ts/core          # dry run; add --yes for each of the 13 names
node ember-workbench/release-kit/token.mjs --repo joegaudet/till --yes   # or: the token (run in joegaudet.github.io)
```

- [ ] 13 packages: `@till-ts/1password`, `@till-ts/aws`, `@till-ts/azure`, `@till-ts/cli`, `@till-ts/core`, `@till-ts/dovetail`, `@till-ts/edge`, `@till-ts/ember`, `@till-ts/gcp`, `@till-ts/next`, `@till-ts/node`, `@till-ts/vault`, `@till-ts/vite`

### 3. Release through OIDC

- [ ] turn on GitHub Pages with the source "GitHub Actions":
  https://github.com/joegaudet/till/settings/pages. The `pages` run of 2026-12-06 failed with
  "Get Pages site failed ... Not Found", because Pages is off.
- [ ] merge the version PR; push the tag of its version
- [ ] `binaries.yml` attached `till-*` and `SHA256SUMS` to the release
- [ ] `node scripts/release-kit/audit.mjs --check`: 13 of 13 latest via OIDC

### 4. PyPI and RubyGems (when the gem and the wheel carry the binary)

- [ ] add `pypi` and `rubygems` to `release-kit.json`, and run `release-kit.mjs`
- [ ] set `"rubygemsOwner": "257293"` in `release-kit.json`: the gems are new, and RubyGems.org
  creates a new gem only for the owner that the workflow names
- [ ] a pending trusted publisher for each name: `joegaudet/till`, `release.yml`, environment `release`

## foreman (on the bench)

Registries: npm, RubyGems.org (`foreman-harness`, `foreman-rails`) and PyPI (`foreman-fastapi`).  
npm scope: `@foreman-ts/*`. Public packages: 29. None is on npm, RubyGems.org or PyPI (2026-12-06).  
The code is in https://github.com/joegaudet/foreman/pull/1 (`feat/joe/foreman-v1`). `main` has only
the plans. Foreman releases after Dovetail, because its gems need the Dovetail gems (ADR 0190 of
Foreman).

### 1. Adopt the kit (PR)

- [x] the kit is in `feat/joe/foreman-v1` (ADR 0197 of Foreman)
- [ ] merge https://github.com/joegaudet/foreman/pull/2 into `feat/joe/foreman-v1`. It sets
  `rubygemsOwner`, and `ship-foreman.sh` skips the site PR that merged (#31).

### 2. Release the Dovetail gems

- [ ] merge this repo's PR for `rubygemsOwner`, then https://github.com/joegaudet/dovetail/pull/8
- [ ] a pending trusted publisher on RubyGems.org for `dovetail` and for `dovetail-rails`:
  `joegaudet/dovetail`, `release.yml`, environment `release`
- [ ] release Dovetail again. The tag must match a new npm version, so add a patch changeset,
  merge the version PR, and push its tag. The gem job then makes both gems.

### 3. Delete the vendor link (ADR 0190 of Foreman, step 2)

- [ ] https://github.com/joegaudet/foreman/pull/3 (draft) takes Dovetail from npm and
  RubyGems.org. Its CI fails until step 2 is done. Then run `bundle lock` in
  `ruby/foreman-harness` and `ruby/foreman-rails`, commit the two lock files, and merge it into
  `feat/joe/foreman-v1`.

### 4. Claim the names, then set trust (laptop, npm >= 11.15.0, 2FA)

- [ ] set the versions of the gems and of `foreman-fastapi`. They are 0.0.0 (ADR 0190 of Foreman).
- [ ] `scripts/setup-foreman.sh`: the npm org `foreman-ts`, `trust.mjs`, and `claim.mjs` for each
  of the 29 names
- [ ] a pending trusted publisher for `foreman-harness` and `foreman-rails` (RubyGems.org) and for
  `foreman-fastapi` (PyPI): `joegaudet/foreman`, `release.yml`, environment `release`
- [ ] turn on GitHub Pages with the source "GitHub Actions":
  https://github.com/joegaudet/foreman/settings/pages

### 5. Ship

- [ ] `~/dev/ship-foreman.sh` (a copy of `scripts/ship-foreman.sh`): the release check, the
  release of `feat/joe/foreman-v1`, the Jig PR (joegaudet/jig#13), and the site
- [ ] then add `joegaudet/foreman` to `repos.txt`, and Foreman and Till to `family.json`

## spline (bench, not released yet)

Registries: npm only.  
npm scope: `@spline-ts/*`. Public packages: 7. None is on npm, and no name is taken on npm
(2026-12-06). `main` has the 0.1.0 versions (the version PR
https://github.com/joegaudet/spline/pull/1 is merged), and no `v*` tag is pushed yet.  
The kit came with the scaffold (WI-1, c99912c on `main`), not in a PR of its own.

### 1. Adopt the kit

- [x] `release-kit.json`: npm, with `LICENSE` and `NOTICE` in each package. `pages` is false.
- [x] `release.yml` written from the template, on `main`
- [x] `joegaudet/spline` is in `repos.txt`, so that `release-workbench.sh` releases it

### 2. Claim the names, then set trust (laptop, npm >= 11.15.0, 2FA)

npm cannot set trust on a name that does not exist. Claim each name, or give the repo the token:

```bash
cd ~/dev/spline && git switch main && git pull
node scripts/release-kit/claim.mjs @spline-ts/core          # dry run; add --yes for each of the 7 names
node ember-workbench/release-kit/token.mjs --repo joegaudet/spline --yes   # or: the token (run in joegaudet.github.io)
```

- [ ] 7 packages: `@spline-ts/charts`, `@spline-ts/core`, `@spline-ts/ember`, `@spline-ts/io`, `@spline-ts/layout`, `@spline-ts/test-support`, `@spline-ts/webgl`

### 3. Release through OIDC

- [ ] push the tag of the 0.1.0 version: `git tag -a v0.1.0 -m v0.1.0 && git push origin v0.1.0`
- [ ] `node scripts/release-kit/audit.mjs --check`: 7 of 7 latest via OIDC

## veneer (bench, not released yet)

Registries: npm now. The Ruby gems (`veneer-core`, `veneer-rails`), the Python packages
(`veneer-core`, `veneer-django`, `veneer-fastapi`) and the Laravel package are in the repo, and
`release-kit.json` does not release them yet.  
npm scope: `@veneer-ts/*`. Public packages: 13. None is on npm (2026-12-06). Each package is at
0.0.0, and the first version is not decided yet (0.1.0 is proposed).

### 1. Adopt the kit

- [x] `release-kit.json`: npm, with `LICENSE` in each package. `pages` is true.
- [x] `release.yml` written from the template, on `main`
- [x] `joegaudet/veneer` is in `repos.txt`, so that `release-workbench.sh` releases it

### 2. Claim the names, then set trust (laptop, npm >= 11.15.0, 2FA)

```bash
cd ~/dev/veneer && git switch main && git pull
node scripts/release-kit/claim.mjs @veneer-ts/ssr           # dry run; add --yes for each of the 13 names
node ember-workbench/release-kit/token.mjs --repo joegaudet/veneer --yes   # or: the token (run in joegaudet.github.io)
```

- [ ] 13 packages: `@veneer-ts/codemod`, `@veneer-ts/compiler`, `@veneer-ts/ember`, `@veneer-ts/express`, `@veneer-ts/fastify`, `@veneer-ts/hono`, `@veneer-ts/nestjs`, `@veneer-ts/next`, `@veneer-ts/query-params`, `@veneer-ts/router`, `@veneer-ts/shims`, `@veneer-ts/ssr`, `@veneer-ts/test-support`

### 3. Release through OIDC

- [ ] a version PR with the first version, then push its tag
- [ ] `node scripts/release-kit/audit.mjs --check`: 13 of 13 latest via OIDC

## railyard (bench, not released yet)

Registries: npm only.  
npm scope: `@railyard-ts/*`. Public packages: 1 (`@railyard-ts/core`). `@railyard-ts/test-support`
is private. The package is not on npm (2026-12-09), and its version is 0.1.0. `main` has only the
first commit. The kit is on the branch `feat/joe/railyard-core`, not on `main` yet.

### 1. Adopt the kit

- [ ] `release-kit.json`: npm, with `LICENSE` in each package. `pages` is false.
- [ ] `release.yml` written from the template, on `main`
- [x] `ember-workbench/railyard` is in `repos.txt`, so that `release-workbench.sh` releases it

### 2. Claim the names, then set trust (laptop, npm >= 11.15.0, 2FA)

```bash
cd ~/dev/railyard && git switch main && git pull
node scripts/release-kit/claim.mjs @railyard-ts/core        # dry run; add --yes
node ember-workbench/release-kit/token.mjs --repo ember-workbench/railyard --yes   # or: the token (run in joegaudet.github.io)
```

- [ ] 1 package: `@railyard-ts/core`

### 3. Release through OIDC

- [ ] a version PR with the first version, then push its tag
- [ ] `node scripts/release-kit/audit.mjs --check`: 1 of 1 latest via OIDC

## Follow-ups that the adoption found

- benchdog: `CONTRIBUTING.md` still says that the `oss-release` skill "publishes what CI cannot". CI now publishes
  to PyPI and RubyGems too. Decide what the skill still does.
- harnessed: the commit removes `scripts/finish-release.sh`. It ran `bootstrap-publish.yml`. `claim.mjs` now claims a
  new name, and step 5 deletes the secret.
- Text that is not correct now. The lattice `README.md` says "Nothing is on npm yet". The marquetry guide page
  `installation.md` says "Marquetry is not on npm yet".
- The plans of switchyard, joinery, formwright and marquetry record the change of their release decision (a
  2026-12-05 row in each changelog). Other mentions of `bootstrap-publish.yml` tell of releases that shipped: the
  joinery copy-CLI plan and three harnessed plans. They stay as records.
- dovetail: the kit came in with joegaudet/dovetail#5. All 23 npm packages are at 1.0.1 through OIDC. The
  RubyGems job of v1.0.1 failed: RubyGems.org creates a new gem through a pending trusted publisher only when
  the workflow names the account that owns it. The kit now takes that ID as `rubygemsOwner` in
  `release-kit.json`. Each repo with gems sets it (257293). Then add the pending publishers of `dovetail`
  and `dovetail-rails`, and release a new gem version.
- A new gem in any repo: set `rubygemsOwner`, or the release fails. `audit.mjs` and `trust.mjs` say so.
- Open questions of the plan: a `release` environment for the npm job; a patch release now, or at the next release
  of each repo (to wait, delete `.changeset/publish-through-oidc.md` before the merge); the secrets that still
  exist (`audit.mjs --github --secrets` lists them).

## biscuit (on the bench)

Registries: npm only, for now. The gem and the Python package are not in `release-kit.json`.  
npm scope: `@biscuit-ts/*`. Public packages: 19. None is on npm (2026-12-11). The npm org
`biscuit-ts` does not exist yet.  
The gem name is not decided: `biscuit-rails` is taken on RubyGems.org.

### 1. Adopt the kit

- [x] the kit is on `main` of https://github.com/joegaudet/biscuit
- [x] GitHub Pages has the source "GitHub Actions", and the `release` environment exists

### 2. Claim the names, then set trust (laptop, npm >= 11.15.0, 2FA)

- [ ] the release command of the `oss-release` skill: it makes the npm org `biscuit-ts`,
  publishes the 19 packages, and sets the trusted publisher of each:
  `joegaudet/biscuit`, `release.yml`, environment `release`
- [ ] `node scripts/release-kit/audit.mjs --check`: 19 of 19 latest via OIDC

### 3. PyPI and RubyGems (after the gem name is decided)

- [ ] add `pypi` and `rubygems` to `release-kit.json`, and run `release-kit.mjs`
- [ ] a pending trusted publisher for each name: `joegaudet/biscuit`, `release.yml`, environment `release`

## ledger (released)

Registries: npm (`@ledger-ts/server`, `@ledger-ts/ember`) and RubyGems.org (`ledger-rails`).
The Python packages (`ledger-core`, `ledger-django`, `ledger-fastapi`) are not in
`release-kit.json`, and they are not on PyPI.  
npm scope: `@ledger-ts/*`. Public packages: 2. Version 0.1.0 is on npm and RubyGems.org (2026-12-12).

### 1. Adopt the kit

- [x] the kit is on `main` of https://github.com/joegaudet/ledger, with `"rubygemsOwner": "257293"`
- [x] GitHub Pages has the source "GitHub Actions": https://joegaudet.com/ledger/ answers 200

### 2. Check the trust

- [ ] `node scripts/release-kit/audit.mjs --check`: 2 of 2 latest via OIDC
- [ ] the trusted publisher of `ledger-rails` on RubyGems.org: `joegaudet/ledger`, `release.yml`,
  environment `release`

### 3. PyPI (later)

- [ ] add `pypi` to `release-kit.json`, and run `release-kit.mjs`
- [ ] a pending trusted publisher for each name: `joegaudet/ledger`, `release.yml`, environment `release`
