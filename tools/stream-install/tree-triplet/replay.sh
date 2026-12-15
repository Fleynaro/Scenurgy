#!/usr/bin/env bash
# Candidate shares only one private 256px tree raster within a three-tier measurement.
# Each trial gets the original source pin, gateway and worker count.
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

mode=${2:?choose local, proof, route, near or far}
case $mode in
  local) trials=(Blocal);;
  far) trials=(Afar Bfar);;
  proof) trials=(A-proof B-proof);;
  route) trials=(A1 B1 B2 A2);;
  near) trials=(Anear Bnear);;
  *) exit 2;;
esac
out=$(realpath -m "${1:?pass a fresh results path}")
mkdir "$out"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
for trial in "${trials[@]}";do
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
  if [[ $trial == B* ]]; then
    patch -F0 --batch -s -p1 -d "$tree" < "$toolsdir/candidate.patch"
    (cd "$tree"; sha256sum -c --quiet "$toolsdir/candidate.sha256")
  fi
  if [[ $mode == local ]];then
    cp "$toolsdir/local.mjs" "$tree/tools/owner-scope/"
    # Reuse the 39 stock controls without running their separate atlas proof.
    sed -n '1,/^\];$/p' "$toolsdir/../leaf-width/leaf.mjs" > "$tree/tools/owner-scope/cases.mjs"
    echo 'export { cases };' >> "$tree/tools/owner-scope/cases.mjs"
    sed -i 's|entryPoints: .*|entryPoints: ["tools/owner-scope/local.mjs"],|' "$tree/tools/owner-scope/build.mjs"
    sed -i '/^export function treeAtlas(/a\  globalThis.rasters = (globalThis.rasters ?? 0) + 1;' "$tree/asset-packs/nature/builders/tree/growth/atlas.ts"
  elif [[ $mode == near || $mode == far ]]; then
    cp "$stock/near.mjs" "$tree/tools/owner-scope/"
    if [[ $mode == far ]]; then sed -i 's/lod: 0/lod: 2/' "$tree/tools/owner-scope/near.mjs"; fi
    sed -i 's|entryPoints: \[|entryPoints: ["tools/owner-scope/near.mjs", |' "$tree/tools/owner-scope/build.mjs"
  fi
  (
    cd "$tree"
    node tools/owner-scope/build.mjs
    if [[ $mode == local ]]; then
      node js/local.mjs > "$out/$trial.json"
    elif [[ $mode == near || $mode == far ]]; then
      node js/near.mjs > "$out/$trial.json"
    else
      # A is the stock gateway policy for both variants: zero provisional owners.
      if [[ $mode == route ]]; then
        date -u +%FT%TZ > "$out/$trial.begin"
        head -1 /proc/stat >> "$out/$trial.begin"
      fi
      node js/flight.mjs "A-$trial" > "$out/$trial.json"
      if [[ $mode == route ]]; then
        date -u +%FT%TZ > "$out/$trial.end"
        head -1 /proc/stat >> "$out/$trial.end"
      fi
    fi
  )
  # Do not retain a second copy of the world between trials.
  rm -rf -- "$tree"
done
node "$toolsdir/check.mjs" "$out" "$mode" > "$out/summary.json"
echo "$mode checks passed. See $out/summary.json"
