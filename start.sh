#!/usr/bin/env bash
set -Eeuo pipefail
repo=${1:-}
branch=${2:-main}
if [[ ! "$repo" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]]; then
  echo 'Cach dung: bash start.sh OWNER/REPO [main]' >&2
  exit 1
fi
export PS99_TUNNEL="${PS99_TUNNEL:-1}"
if [[ "$PS99_TUNNEL" == 1 ]] && ! command -v cloudflared >/dev/null; then
  command -v pkg >/dev/null || { echo 'Can cai cloudflared de tao link cong khai.' >&2; exit 1; }
  pkg install -y cloudflared
fi
if ! command -v node >/dev/null || ! command -v git >/dev/null; then
  command -v pkg >/dev/null || { echo 'Can cai Node.js va Git.' >&2; exit 1; }
  pkg install -y nodejs-lts git
fi
export PS99_NODE_BIN="$(command -v node)"
"$PS99_NODE_BIN" -e 'const [a,b]=process.versions.node.split(".").map(Number); if(a<22 || (a===22&&b<12))process.exit(1)' || {
  echo 'Can Node.js 22.12 tro len. Hay cap nhat nodejs-lts.' >&2; exit 1;
}
cache="${TMPDIR:-$HOME/.cache}/ps99-launch"
mkdir -p "$cache"
release=$(mktemp -d "$cache/release.XXXXXXXX")
runner=''
cleanup() {
  if [[ -n "$runner" ]] && kill -0 "$runner" 2>/dev/null; then
    kill -TERM "$runner" 2>/dev/null || true
    wait "$runner" 2>/dev/null || true
  fi
  rm -rf -- "$release"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
echo 'Dang lay source moi nhat tu GitHub...'
git clone --quiet --depth 1 --single-branch --branch "$branch" "https://github.com/$repo.git" "$release/app"
app="$release/app"
[[ -f "$app/site/index.html" && -f "$app/run.mjs" ]] || {
  echo 'Repo thieu site/index.html hoac run.mjs. Hay upload ca thu muc site.' >&2; exit 1;
}
for file in server.js store.js enrich.js run.mjs tunnel.mjs node-runtime.mjs auto-update.mjs public-link.mjs replace-old.mjs; do "$PS99_NODE_BIN" --check "$app/$file"; done
export PS99_DIR="${PS99_DIR:-$HOME/.ps99-dashboard}"
export PS99_CACHE="$cache"
"$PS99_NODE_BIN" "$app/replace-old.mjs"
export PS99_AUTO_UPDATE=1
export PS99_BRANCH="$branch"
while true; do
  "$PS99_NODE_BIN" "$app/run.mjs" <&0 &
  runner=$!
  code=0
  wait "$runner" || code=$?
  runner=''
  if [[ "$code" == 75 ]]; then
    echo 'Source da cap nhat. Dang tu khoi dong ban moi...'
    continue
  fi
  if [[ "$code" != 0 && -f "$app/.git/ps99-previous" ]]; then
    previous=$(cat "$app/.git/ps99-previous")
    [[ "$previous" =~ ^[a-f0-9]{40}$ ]] || exit "$code"
    echo 'Ban moi khoi dong loi; dang quay ve ban truoc.'
    git -C "$app" rev-parse HEAD > "$app/.git/ps99-rejected"
    git -C "$app" reset --hard "$previous"
    rm -f "$app/.git/ps99-previous"
    continue
  fi
  exit "$code"
done
