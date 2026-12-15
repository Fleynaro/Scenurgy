#!/usr/bin/env bash
# Identical city and stock gateway: unobserved then thread-clock instrumentation.
# Run only with Node 22.16 and the recorded dependency versions.
# All writes are in an untracked scratch copy or a fresh evidence directory.
set -euo pipefail
base=a3ac8af56739595dfd8b10547f0e4aec7260f53e
toolsdir=$(realpath "$(dirname "$0")")
root=$(git rev-parse --show-toplevel)
cd "$root"
export NODE_DISABLE_COMPILE_CACHE=1 GOMAXPROCS=2 NODE_OPTIONS=--max-old-space-size=1050
node -e 'if(process.version!=="v22.16.0")throw new Error("Use Node 22.16.0 to match the reference fingerprints")'
test -r /proc/thread-self/schedstat
stock="$toolsdir/../overlap"
out=$(realpath -m "${1:?pass a fresh results path}")
mkdir "$out"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
for trial in A-stock22-proof A-cpu22-proof; do
  tree="$tmp/$trial"
  mkdir "$tree"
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
  cp "$stock"/{flight,worker,hash,build}.mjs "$tree/tools/owner-scope/"
  if [[ $trial == A-cpu22-proof ]];then
    cp "$toolsdir"/{flight,worker,build}.mjs "$tree/tools/owner-scope/"
  fi
  (
    cd "$tree"
    node tools/owner-scope/build.mjs
    node js/flight.mjs "$trial" > "$out/$trial.json"
  )
  # Do not retain a second copy of the world between trials.
  rm -rf -- "$tree"
done
node "$toolsdir/check.mjs" "$out" > "$out/summary.json"
echo "CPU profiling pair and fingerprints verified. See $out/summary.json"
