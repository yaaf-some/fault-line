#!/usr/bin/env bash
# Commits screenshots to the "shots" branch, so every change can be looked at.
#   publish-shots.sh <folder-of-png> <name-on-branch>
set -euo pipefail

export GIT_AUTHOR_NAME="github-actions[bot]"
export GIT_AUTHOR_EMAIL="41898282+github-actions[bot]@users.noreply.github.com"
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
export GIT_INDEX_FILE
GIT_INDEX_FILE=$(mktemp -u)

compgen -G "$1/*.png" >/dev/null || exit 0

# Two runs can write at once, so take the newest branch and try again.
for attempt in 1 2 3; do
  rm -f "$GIT_INDEX_FILE"
  parent=()
  if git fetch --quiet --depth=1 origin shots 2>/dev/null; then
    git read-tree FETCH_HEAD
    parent=(-p "$(git rev-parse FETCH_HEAD)")
  fi
  git rm -r --quiet --cached --ignore-unmatch "$2" >/dev/null
  for file in "$1"/*.png; do
    git update-index --add --cacheinfo "100644,$(git hash-object -w "$file"),$2/${file##*/}"
  done
  next=$(git commit-tree "$(git write-tree)" "${parent[@]}" -m "shots: $2")
  git push --quiet origin "$next:refs/heads/shots" && exit 0
  echo "attempt $attempt lost a race"
done
exit 1
