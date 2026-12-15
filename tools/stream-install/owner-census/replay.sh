#!/usr/bin/env bash
# Count work on the stock path; no production patch or performance timer.
# Run only with Node 22.16 and the recorded dependency versions.
# All writes are in an untracked scratch copy or a fresh evidence directory.
set -euo pipefail
base=4926c14144b7ad8134206b82403d766071e5f3c4
# An equivalent local checkpoint may have a different commit ID, never different source.
src=${SOURCE_COMMIT:-$base}
treeid=9ec0363ef1321e86c515d95df55518bca99d9412
toolsdir=$(realpath "$(dirname "$0")")
root=$(git rev-parse --show-toplevel)
cd "$root"
test "$(git rev-parse "$src^{tree}")" = "$treeid"
export NODE_DISABLE_COMPILE_CACHE=1 GOMAXPROCS=2 NODE_OPTIONS=--max-old-space-size=1050
node -e 'if(process.version!=="v22.16.0")throw new Error("Use Node 22.16.0 to match the reference fingerprints")'
test -r /proc/thread-self/schedstat
stock="$toolsdir/../overlap"

out=$(realpath -m "${1:?pass a fresh results path}")
mkdir "$out"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
tree="$tmp/source"
mkdir "$tree"
git archive "$src" -- '*.ts' '*.tsx' '*.js' '*.mjs' '*.css' '*.html' '*.woff2' '*.json' '*.py' | tar -xf - -C "$tree"
mkdir -p "$tree/node_modules/@scenurgy" "$tree/tools/owner-scope"
for pkg in "$root"/node_modules/*; do
  if [[ $(basename "$pkg") != @scenurgy ]]; then ln -s "$pkg" "$tree/node_modules/"; fi
done
for pkg in "$root"/node_modules/@scenurgy/*; do
  path=$(realpath --relative-to="$root" "$pkg")
  [[ $path != ../* && -f $tree/$path/package.json ]]
  ln -s "$tree/$path" "$tree/node_modules/@scenurgy/$(basename "$pkg")"
done
cp "$stock"/{flight,worker,hash}.mjs "$tree/tools/owner-scope/"
cp "$toolsdir"/{build,observer}.mjs "$tree/tools/owner-scope/"
(
  cd "$tree"
  node tools/owner-scope/build.mjs
  timeout 30s node js/flight.mjs A-proof > "$out/raw.json"
)
node "$toolsdir/check.mjs" "$out/raw.json" > "$out/summary.json"
echo "Owner census passed. See $out/summary.json"
