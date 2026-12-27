#!/usr/bin/env bash
# Sync one SDK directory from blastoinc/sdks into its read-only mirror repository.
#
# Usage: scripts/mirror-sync.sh <source-dir> <mirror-repo> [tag]
#
#   source-dir   Directory in this monorepo to mirror, for example packages/php.
#   mirror-repo  Target repository as owner/name, for example blastoinc/sdk-php.
#   tag          Optional v* tag to recreate on the mirror after the sync.
#
# Environment:
#   SDK_MIRROR_TOKEN  Token with contents write access on the mirror repository.
#                     When empty the script prints a notice and exits 0.
#   MIRROR_REMOTE_URL Override the push URL (used for local testing).
#
# The mirror receives the monorepo root LICENSE when the package has none.
# The mirror keeps its own README.md only until the package ships one.
set -euo pipefail

src=${1:?source directory required}
repo=${2:?mirror repository required}
tag=${3:-}

if [ -z "${SDK_MIRROR_TOKEN:-}" ] && [ -z "${MIRROR_REMOTE_URL:-}" ]; then
  echo "SDK_MIRROR_TOKEN is not configured. Skipping mirror sync to ${repo}."
  exit 0
fi

root=$(git rev-parse --show-toplevel)
cd "$root"
[ -d "$src" ] || { echo "Source directory ${src} does not exist" >&2; exit 1; }

remote=${MIRROR_REMOTE_URL:-"https://x-access-token:${SDK_MIRROR_TOKEN}@github.com/${repo}.git"}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

git clone -q "$remote" "$work/mirror"
cd "$work/mirror"
git checkout -q main 2>/dev/null || git checkout -q -b main
git config user.name "blasto-sdk-mirror"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

source_sha=$(git -C "$root" rev-parse HEAD)
source_ref=$(git -C "$root" describe --tags --exact-match 2>/dev/null || git -C "$root" rev-parse --abbrev-ref HEAD)

stage_tree() {
  local from_dir=$1
  # Remove everything except .git and the mirror README when the package has none.
  find . -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
  cp -a "$from_dir"/. .
  if [ ! -f LICENSE ] && [ -f "$root/LICENSE" ]; then
    cp "$root/LICENSE" LICENSE
  fi
}

commit_if_changed() {
  local message=$1
  git add -A
  # Rehash tracked files even when release and main have identical sizes and timestamps.
  git add --renormalize .
  if git diff --cached --quiet; then
    echo "No changes for ${repo}."
    return 1
  fi
  git commit -q -m "$message"
  return 0
}

# Recreate missing v* tags from the monorepo so the mirror keeps every release.
# Each tag is rebuilt from the monorepo tree at that tag, oldest first.
existing_tags=$(git ls-remote --tags origin | awk '{print $2}' | sed 's#refs/tags/##; s#\^{}##' | sort -u)
for t in $(git -C "$root" tag --list 'v*' --sort=creatordate); do
  if printf '%s\n' "$existing_tags" | grep -qx "$t"; then
    continue
  fi
  if ! git -C "$root" cat-file -e "$t:$src" 2>/dev/null; then
    echo "Skipping tag ${t}: ${src} did not exist yet."
    continue
  fi
  rm -rf "$work/tagtree"
  mkdir -p "$work/tagtree"
  git -C "$root" archive "$t" "$src" LICENSE | tar -x -C "$work/tagtree"
  if [ ! -d "$work/tagtree/$src" ]; then
    echo "Skipping tag ${t}: ${src} did not exist yet."
    continue
  fi
  stage_tree "$work/tagtree/$src"
  if [ ! -f README.md ] && git cat-file -e HEAD:README.md 2>/dev/null; then
    git checkout -q HEAD -- README.md
  fi
  commit_if_changed "Mirror ${src} from blastoinc/sdks ${t}" || true
  git tag "$t"
  git push -q origin "refs/tags/$t"
  echo "Created tag ${t} on ${repo}."
done

# Tag commits above may have advanced the local main branch without pushing it.
push_main_if_ahead() {
  if [ -n "$(git rev-list origin/main..HEAD 2>/dev/null)" ]; then
    git push -q origin HEAD:main
    echo "Pushed ${repo} main."
  fi
}

# Sync the checked out commit (main or the pushed tag) to the mirror main branch.
stage_tree "$root/$src"
if [ ! -f README.md ] && git cat-file -e HEAD:README.md 2>/dev/null; then
  git checkout -q HEAD -- README.md
fi
if commit_if_changed "Mirror ${src} from blastoinc/sdks ${source_ref} (${source_sha})"; then
  git push -q origin HEAD:main
  echo "Pushed ${repo} main."
else
  push_main_if_ahead
fi

# Make sure the triggering tag exists even if it was not matched above.
if [ -n "$tag" ]; then
  if git ls-remote --tags origin "refs/tags/$tag" | grep -q .; then
    echo "Tag ${tag} already exists on ${repo}."
  else
    git tag "$tag"
    git push -q origin "refs/tags/$tag"
    echo "Created tag ${tag} on ${repo}."
  fi
fi
