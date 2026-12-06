#!/usr/bin/env bash
# Releases the whole Ember Workbench, then brings joegaudet.com up to date with Claude.
# Run it in a real terminal tab (npm asks for 2FA). Safe to re-run: each step skips the work
# that is already done.
#
#   release-workbench.sh [--check] [--merge <branch>] [--admin] [--no-release] [--no-site]
#                        [--bench-notes <file>]
#
#   --check       say what would be released, and change nothing (no site update)
#   --merge       first merge each repo's open PR from <branch> (passed to release-all.sh)
#   --admin       merge PRs as an admin, past a required review (passed to release-all.sh)
#   --no-release  only update the site
#   --no-site     only release
#   --bench-notes the notes of a bench release (from `workbench release --all`): the site update
#                 also adds them to the Releases page, as releases-prompt.md says
#
# 1. release-all.sh (oss-release skill) releases each repo in repos.txt that has something new.
# 2. In a new worktree of this site on a new branch, `claude -p` follows site-prompt.md: it
#    compares the site with npm and changes the Workbench page and the homepage to match.
# 3. This script runs the site tests itself. If they pass and there is a change, it commits,
#    pushes, opens the PR and merges it. GitHub Pages then publishes master.
set -euo pipefail
export GH_PAGER=cat PAGER=cat

HERE=$(cd "$(dirname "$0")" && pwd)
SITE=$(git -C "$HERE" rev-parse --show-toplevel)
SITE_REPO=joegaudet/joegaudet.github.io
GH_USER=joegaudet
RELEASE_ALL=${RELEASE_ALL:-$HOME/.claude/skills/oss-release/release-all.sh}

CHECK="" PASS=() DO_RELEASE=1 DO_SITE=1 BENCH_NOTES=""
while [ $# -gt 0 ]; do
  case $1 in
    --check) CHECK=1; PASS+=(--check); shift ;;
    --merge) PASS+=(--merge "$2"); shift 2 ;;
    --admin) PASS+=(--admin); shift ;;
    --no-release) DO_RELEASE=""; shift ;;
    --no-site) DO_SITE=""; shift ;;
    --bench-notes) BENCH_NOTES=$(cd "$(dirname "$2")" && pwd)/$(basename "$2"); shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

say() { printf '\n\033[1;36m=== %s\033[0m\n' "$*"; }
die() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

command -v claude >/dev/null || die "the claude CLI is not on PATH"
[ -f "$RELEASE_ALL" ] || die "no release-all.sh at $RELEASE_ALL"
GH_TOKEN=$(gh auth token --user "$GH_USER" 2>/dev/null) || die "gh has no login for $GH_USER"
export GH_TOKEN

# 1. Release. A failure stops here: re-run to resume, and the site is updated after that.
if [ -n "$DO_RELEASE" ]; then
  say "Release the Workbench repos"
  bash "$RELEASE_ALL" --repos-file "$HERE/repos.txt" --gh-user "$GH_USER" ${PASS[@]+"${PASS[@]}"}
fi
[ -n "$CHECK" ] && { echo "--check: the site is not updated"; exit 0; }
[ -n "$DO_SITE" ] || exit 0

# 2. Update the site in its own worktree, from the newest master.
say "Update joegaudet.com"
BRANCH="chore/workbench-release-$(date +%Y%m%d-%H%M)"
WT=$(mktemp -d "${TMPDIR:-/tmp}/workbench-site.XXXXXX")
# Removed when the run ends well. After a failure it stays, so you can look at it.
cleanup() { git -C "$SITE" worktree remove --force "$WT" >/dev/null 2>&1 || true; git -C "$SITE" branch -D "$BRANCH" >/dev/null 2>&1 || true; }
git -C "$SITE" fetch -q origin master
git -C "$SITE" worktree add -q -b "$BRANCH" "$WT" origin/master
(cd "$WT/_tests" && npm ci --silent)

# The prose check of site-prompt.md uses skillsaw from its checkout, not from npm.
SKILLSAW_CLI=$(node --input-type=module -e "const { skillsawCli } = await import('$HERE/../_tree/skillsaw.mjs'); console.log(skillsawCli())") \
  || die "no skillsaw build: see ember-workbench/_tree/skillsaw.mjs"
export SKILLSAW_CLI
PROMPT=$(cat "$HERE/site-prompt.md")
if [ -n "$BENCH_NOTES" ]; then
  [ -f "$BENCH_NOTES" ] || die "no bench notes at $BENCH_NOTES"
  PROMPT+=$'\n\n'$(cat "$HERE/releases-prompt.md")$'\n\n```markdown\n'$(cat "$BENCH_NOTES")$'\n```'
fi
SUMMARY="$WT/.release-summary.md"
(cd "$WT" && claude -p "$PROMPT" \
  --permission-mode acceptEdits \
  --allowedTools "Read" "Edit" "Write" "Glob" "Grep" \
    "Bash(npm view:*)" "Bash(curl -s:*)" "Bash(curl -sI:*)" "Bash(git diff:*)" "Bash(git status:*)" \
    "Bash(ls:*)" "Bash(node:*)" "Bash(npx playwright test:*)" "Bash(cwebp:*)" \
    "Bash(bash ember-workbench/_src/render-cards.sh:*)" \
  --output-format text) > "$SUMMARY" || die "claude did not finish the site update. Look at $WT, or re-run with --no-release"
cat "$SUMMARY"

if [ -z "$(git -C "$WT" status --porcelain -- . ':!.release-summary.md')" ]; then
  echo "The site already matches npm. Nothing to publish."
  cleanup; exit 0
fi

# 3. Check the change here; do not trust the claude run for this.
say "Run the site tests"
(cd "$WT/_tests" && npx playwright test --reporter=line) || die "the site tests failed. Look at $WT, or re-run with --no-release"
(cd "$WT/_tests" && node check-links.mjs) || die "the site has dead links. Look at $WT, or re-run with --no-release"
(cd "$WT/_tests" && node --test footer.test.mjs) || die "family.json does not match the shipped tools. Look at $WT, or re-run with --no-release"

say "Publish the site change"
mv "$SUMMARY" "$WT/../workbench-release-summary.md"
SUMMARY="$WT/../workbench-release-summary.md"
git -C "$WT" add -A
git -C "$WT" commit -q -m "Update the Workbench for the latest releases" -m "$(cat "$SUMMARY")"
git -C "$WT" -c credential.helper= \
  -c "credential.helper=!f(){ echo username=x-access-token; echo password=$GH_TOKEN; }; f" \
  push -q "https://github.com/$SITE_REPO.git" "$BRANCH"
printf '%s\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)\n' "$(cat "$SUMMARY")" > "$SUMMARY.body"
PR=$(gh pr create --repo "$SITE_REPO" --base master --head "$BRANCH" \
  --title "Update the Workbench for the latest releases" --body-file "$SUMMARY.body")
echo "$PR"
gh pr merge "$PR" --repo "$SITE_REPO" --squash
rm -f "$SUMMARY" "$SUMMARY.body"
cleanup

printf '\n\033[1;32mDone.\033[0m GitHub Pages publishes master in a few minutes: https://ember-workbench.dev/\n'
