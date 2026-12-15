#!/usr/bin/env bash
# Identical city and stock gateway: stock, thread CPU boundaries, then separate V8 samples.
# Run only with Node 22.16 and the recorded dependency versions.
# All writes are in an untracked scratch copy or a fresh evidence directory.
set -euo pipefail
base=52c3e2f89e6d8570aa42b0c9630760afb3dd0e04
src=${SOURCE_COMMIT:-$base}
treeid=c40a69f40c013bfcc071a242bb155529d77604f2
toolsdir=$(realpath "$(dirname "$0")")
root=$(git rev-parse --show-toplevel)
cd "$root"
export NODE_DISABLE_COMPILE_CACHE=1 GOMAXPROCS=2 NODE_OPTIONS=--max-old-space-size=1050
node -e 'if(process.version!=="v22.16.0")throw new Error("Use Node 22.16.0 to match the reference fingerprints")'
test -r /proc/thread-self/schedstat
test "$(git rev-parse "$src^{tree}")" = "$treeid"
stock="$toolsdir/../overlap"
out=$(realpath -m "${1:?pass a fresh results path}")
mkdir "$out"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
for trial in A-stock22-proof A-cpu22-proof A-v8-proof; do
  tree="$tmp/$trial"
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
  cp "$stock"/{flight,worker,hash,build}.mjs "$tree/tools/owner-scope/"
  if [[ $trial == A-cpu22-proof ]];then
    cp "$toolsdir/../centre-cpu"/{flight,worker,build}.mjs "$tree/tools/owner-scope/"
  elif [[ $trial == A-v8-proof ]]; then
    cp "$toolsdir/sample.mjs" "$tree/tools/owner-scope/worker.mjs"
    sed -i 's/minify: true/minify: false, sourcemap: "external"/' "$tree/tools/owner-scope/build.mjs"
  fi
  (
    cd "$tree"
    node tools/owner-scope/build.mjs
    date -u +%FT%TZ > "$out/$trial.load"
    head -1 /proc/stat >> "$out/$trial.load"
    CENTRE_PROFILE_DIR="$out" node js/flight.mjs "$trial" > "$out/$trial.json"
    date -u +%FT%TZ >> "$out/$trial.load"
    head -1 /proc/stat >> "$out/$trial.load"
    if [[ $trial == A-v8-proof ]]; then cp js/worker.mjs{,.map} "$out/"; fi
  )
  # Do not retain a second copy of the world between trials.
  rm -rf -- "$tree"
done
python3 "$toolsdir/reducer.py" "$toolsdir/../centre-cpu/check.mjs" "$tmp/reduce.mjs"
node "$tmp/reduce.mjs" "$out" > "$out/summary.json"
node "$toolsdir/lines.mjs" "$out" > "$out/lines.json"
echo "CPU profiling passes and fingerprints verified. See $out/summary.json"
