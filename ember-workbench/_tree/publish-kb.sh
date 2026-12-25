#!/usr/bin/env bash
# Publishes the Workbench knowledge base: https://ember-workbench.dev/knowledge-base/.
#
#   ember-workbench/_tree/publish-kb.sh [--ref <name>=<ref>]... [--projects FILE] [--no-push] [--no-commit]
#
#   --ref <name>=<ref>   build the project <name> (its repo name, for example till) from <ref>, not
#                        from the default branch of its repo. Use it for pages that are not merged yet.
#   --projects FILE      the project list (default: projects.txt next to this script)
#   --no-push            commit the page, but do not push it
#   --no-commit          write the page only
#
# Run it in your checkout of the site, on the branch to publish from. A push to master starts the
# publish-workbench workflow, and that workflow publishes the page.
#
# 1. Checkouts. For each project in projects.txt, the script clones the repo to the checkout path
#    when that path is missing. Then it fetches the default branch of the repo (or the --ref). It
#    does not change the branch or the files of your checkout: it adds a temporary worktree of the
#    fetched commit, and removes the worktree at the end.
# 2. Skillsaw. The tree tools use skillsaw from its checkout, not from npm (skillsaw.mjs). The
#    script builds the CLI in the worktree of joegaudet/skillsaw (pnpm), and sets SKILLSAW_REPO to
#    it for the build. Thus the page and the knowledge base of skillsaw come from the same commit.
#    It runs `npm install` in this folder when node_modules has no `marked`.
# 3. Build. It runs `workbench-tree.mjs build --public` on the worktrees. The build writes
#    ember-workbench/knowledge-base/index.html, index.json (the same tree as data) and its search/
#    files. It stops when a project has a page with no URL.
# 4. Publish. When the page, index.json or the search files changed, the script commits only
#    ember-workbench/knowledge-base/ on the current branch, and pushes the branch. The commit
#    message names the commit of each project.
#
# The script works with the bash 3.2 of macOS.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
site="$(cd "$here/../.." && pwd)"
kb="ember-workbench/knowledge-base"
page="$kb/index.html"
projects="$here/projects.txt"
refs=""
commit=1
push=1

die() {
  printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2
  exit 1
}
say() { printf '%s\n' "$*"; }

while [ $# -gt 0 ]; do
  case "$1" in
    --ref)
      [ $# -ge 2 ] && [[ "$2" == ?*=?* ]] || die "--ref needs <name>=<ref>, for example --ref till=main"
      refs="$refs$2"$'\n'
      shift 2
      ;;
    --ref=?*=?*) refs="$refs${1#--ref=}"$'\n'; shift ;;
    --projects) [ $# -ge 2 ] || die "--projects needs a file"; projects="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"; shift 2 ;;
    --no-push) push=0; shift ;;
    --no-commit) commit=0; push=0; shift ;;
    -h | --help) awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) die "unknown option $1 (see --help)" ;;
  esac
done

for tool in git node npm; do command -v "$tool" >/dev/null || die "$tool is not installed"; done
[ -f "$projects" ] || die "no project list at $projects"
[ -f "$site/$page" ] || die "no $page in $site"
[ -z "$(git -C "$site" status --porcelain -- "$kb")" ] || die "$kb has changes that are not committed: commit or discard them first"

# The ref of a project from the --ref options, or nothing.
ref_for() { printf '%s' "$refs" | awk -F= -v name="$1" '$1 == name { sub(/^[^=]*=/, ""); print; exit }'; }

# The default branch of the origin of a checkout.
default_branch() {
  git -C "$1" ls-remote --symref origin HEAD | awk '/^ref:/ { sub("refs/heads/", "", $2); print $2; exit }'
}

tmp="$(mktemp -d "${TMPDIR:-/tmp}/workbench-kb.XXXXXX")"
cleanup() {
  if [ -f "$tmp/worktrees" ]; then
    while IFS=$'\t' read -r checkout worktree; do
      git -C "$checkout" worktree remove --force "$worktree" 2>/dev/null || true
      git -C "$checkout" worktree prune 2>/dev/null || true
    done <"$tmp/worktrees"
  fi
  rm -rf "$tmp"
}
trap cleanup EXIT

# ---- 1. checkouts ----

: >"$tmp/projects.txt"
: >"$tmp/sources"
names=""
while IFS= read -r line || [ -n "$line" ]; do
  line="$(printf '%s' "$line" | sed -e 's/#.*//' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
  [ -n "$line" ] || continue
  repo="${line%%:*}"
  checkout="${line#*:}"
  checkout="${checkout/#\~/$HOME}"
  slug="${repo##*/}"
  [[ "$repo" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] && [ -n "$checkout" ] && [ "$checkout" != "$line" ] ||
    die "projects: \"$line\" must be <owner/repo>:<checkout>"
  names="$names$slug"$'\n'

  if [ ! -e "$checkout" ]; then
    say "clone   $repo -> $checkout"
    mkdir -p "$(dirname "$checkout")"
    git clone --quiet "https://github.com/$repo.git" "$checkout"
  fi
  git -C "$checkout" rev-parse --git-dir >/dev/null 2>&1 || die "$checkout is not a git checkout of $repo"

  ref="$(ref_for "$slug")"
  [ -n "$ref" ] || ref="$(default_branch "$checkout")"
  [ -n "$ref" ] || die "$repo: no default branch on origin"
  git -C "$checkout" fetch --quiet origin "$ref" || die "$repo: cannot fetch $ref"
  rev="$(git -C "$checkout" rev-parse --verify --quiet 'FETCH_HEAD^{commit}')" || die "$repo: $ref is not a commit"

  git -C "$checkout" worktree add --quiet --detach "$tmp/$slug" "$rev"
  printf '%s\t%s\n' "$checkout" "$tmp/$slug" >>"$tmp/worktrees"
  printf '%s:%s\n' "$repo" "$tmp/$slug" >>"$tmp/projects.txt"
  printf '%s %s %s\n' "$repo" "$ref" "$(git -C "$checkout" rev-parse --short "$rev")" >>"$tmp/sources"
  say "fetch   $repo $ref $(git -C "$checkout" rev-parse --short "$rev")"
done <"$projects"

for name in $(printf '%s' "$refs" | cut -d= -f1); do
  printf '%s' "$names" | grep -qx "$name" || die "--ref $name: no project $name in $projects"
done

# ---- 2. skillsaw ----

if [ ! -d "$here/node_modules/marked" ]; then
  say "npm install in $here"
  (cd "$here" && npm install --no-audit --no-fund --silent)
fi
if [ -d "$tmp/skillsaw" ]; then
  command -v pnpm >/dev/null || die "pnpm is not installed: it builds skillsaw from its checkout"
  say "build   skillsaw $(git -C "$tmp/skillsaw" rev-parse --short HEAD)"
  (cd "$tmp/skillsaw" && pnpm install --frozen-lockfile --silent && pnpm --filter @skillsaw/cli build >/dev/null) ||
    die "cannot build skillsaw in $tmp/skillsaw"
  export SKILLSAW_REPO="$tmp/skillsaw"
else
  # No joegaudet/skillsaw in the list: skillsaw.mjs uses SKILLSAW_REPO, else projects.txt.
  say "skillsaw: not in $projects, so the build uses ${SKILLSAW_REPO:-the checkout in $here/projects.txt}"
fi

# ---- 3. build ----

say "build   $page"
node "$here/workbench-tree.mjs" build --public --projects "$tmp/projects.txt"
node "$here/kb-links.mjs"

# ---- 4. publish ----

cd "$site"
if [ -z "$(git status --porcelain -- "$kb")" ]; then
  say "no change: $kb is current"
  exit 0
fi
if [ "$commit" = 0 ]; then
  say "wrote $kb (not committed)"
  exit 0
fi
branch="$(git symbolic-ref --quiet --short HEAD)" || die "the site checkout has no branch (detached HEAD)"
git add -A -- "$kb"
git commit --quiet -m "Rebuild the Workbench knowledge base" -m "$(printf 'The commit of each project:\n\n'; cat "$tmp/sources")" -- "$kb"
say "commit  $(git rev-parse --short HEAD) on $branch"
if [ "$push" = 0 ]; then
  say "not pushed (--no-push)"
  exit 0
fi
git push --quiet -u origin "$branch"
if [ "$branch" = master ]; then
  say "pushed  master: the publish-workbench workflow publishes https://ember-workbench.dev/knowledge-base/"
else
  say "pushed  $branch: merge it to master to publish the page"
fi
