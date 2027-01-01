#!/usr/bin/env bash
# Commits a folder to the gh-pages branch, which GitHub Pages serves. One commit per
# release, so the branch is the release history.
#   publish.sh release <folder> <message>   prints previous=<sha> and published=<sha>
#   publish.sh rollback <previous> <published>
set -euo pipefail

export GIT_AUTHOR_NAME="github-actions[bot]"
export GIT_AUTHOR_EMAIL="41898282+github-actions[bot]@users.noreply.github.com"
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"

git fetch --quiet --depth=1 origin gh-pages
current=$(git rev-parse FETCH_HEAD)

case "$1" in
  release)
    folder=$(realpath "$2")
    touch "$folder/.nojekyll"
    export GIT_INDEX_FILE
    GIT_INDEX_FILE=$(mktemp -u)
    git --work-tree="$folder" add --all --force
    next=$(git commit-tree "$(git write-tree)" -p "$current" -m "$3")
    git push --quiet origin "$next:refs/heads/gh-pages"
    echo "previous=$current"
    echo "published=$next"
    ;;
  rollback)
    previous=$2 published=$3
    if [ "$current" != "$published" ]; then
      echo "::notice::A newer release is already out, so nothing is rolled back"
      exit 0
    fi
    git fetch --quiet --depth=1 origin "$previous"
    next=$(git commit-tree "$previous^{tree}" -p "$current" -m "rollback to $previous")
    git push --quiet origin "$next:refs/heads/gh-pages"
    ;;
  *)
    echo "usage: publish.sh release|rollback" >&2
    exit 2
    ;;
esac
