#!/usr/bin/env bash
# Passive observation of the unchanged, signed centre -> owner workflow.
set -euo pipefail
base=a3ac8af56739595dfd8b10547f0e4aec7260f53e
toolsdir=$(realpath "$(dirname "$0")")
root=$(git rev-parse --show-toplevel)
cd "$root"
export NODE_DISABLE_COMPILE_CACHE=1 GOMAXPROCS=2
out=$(realpath -m "$1")
mkdir "$out"
tree=$(mktemp -d)
trap 'rm -rf -- "$tree"' EXIT
git archive "$base" -- '*.ts' '*.tsx' '*.js' '*.mjs' '*.css' '*.html' '*.woff2' '*.json' '*.py' | tar -xf - -C "$tree"
mkdir -p "$tree/node_modules/@scenurgy" "$tree/tools/owner-scope"
for pkg in "$root"/node_modules/*; do
  if [[ $(basename "$pkg") != @scenurgy ]]; then ln -s "$pkg" "$tree/node_modules/"; fi
done
for pkg in "$root"/node_modules/@scenurgy/*; do
  path=$(realpath --relative-to="$root" "$pkg")
  [[ $path != ../* && -f $tree/$path/package.json ]]
  ln -s "$tree/$path" "$tree/node_modules/@scenurgy/$(basename "$pkg")"
done
cp "$toolsdir"/{flight,worker,hash,build}.mjs "$tree/tools/owner-scope/"
cd "$tree"
for trial in hints hints-proof stock-proof; do
  node tools/owner-scope/build.mjs "$trial"
  node js/flight.mjs "$trial" > "$out/$trial.json"
done
node "$toolsdir/check.mjs" "$out" > "$out/owners.json"
echo "All five windows matched, including signed crop and inventory. See $out/owners.json"
