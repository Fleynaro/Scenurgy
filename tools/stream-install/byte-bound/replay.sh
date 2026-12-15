#!/usr/bin/env bash
# Isolated builds of one source tree; always the stock two-slot gateway for both.
set -euo pipefail
base=52c3e2f89e6d8570aa42b0c9630760afb3dd0e04
src=${SOURCE_COMMIT:-$base}
treeid=c40a69f40c013bfcc071a242bb155529d77604f2
toolsdir=$(realpath "$(dirname "$0")")
root=$(git rev-parse --show-toplevel)
cd "$root"
export NODE_DISABLE_COMPILE_CACHE=1 GOMAXPROCS=2 NODE_OPTIONS=--max-old-space-size=1050
node -e 'if(process.version!=="v22.16.0")throw new Error("Use Node 22.16.0 to match the reference fingerprints")'
test "$(git rev-parse "$src^{tree}")" = "$treeid"
test -r /proc/thread-self/schedstat
stock="$toolsdir/../overlap"
observer="$toolsdir/../centre-cpu"
out=$(realpath -m "${1:?pass a fresh results directory}")
mode=${2:?choose build, profile, route or near}
case $mode in
  build)
    mkdir "$out"
    tmp=$(mktemp -d)
    trap 'rm -rf -- "$tmp"' EXIT
    for variant in A B; do
      tree="$tmp/$variant"
      mkdir "$tree" "$out/$variant"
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
      if [[ $variant == B ]]; then
        patch -F0 --batch -s -p1 -d "$tree" < "$toolsdir/candidate.patch"
        (cd "$tree"; sha256sum -c --quiet "$toolsdir/candidate.sha256")
      fi
      (
        cd "$tree"
        cp "$stock"/{flight,worker,hash,build,near}.mjs tools/owner-scope/
        sed -i 's|entryPoints: \[|entryPoints: ["tools/owner-scope/near.mjs", |' tools/owner-scope/build.mjs
        node tools/owner-scope/build.mjs
        cp -r js "$out/$variant/stock"
        cp "$observer"/{flight,worker,build}.mjs tools/owner-scope/
        node tools/owner-scope/build.mjs
        mkdir "$out/$variant/cpu"
        cp js/{worker,flight}.mjs "$out/$variant/cpu/"
      )
      rm -rf -- "$tree"
    done
    (cd "$out"; sha256sum {A,B}/{stock,cpu}/*.mjs > bundles.sha256)
    exit 0;;
  route) test -s "$out/profile/summary.json"; trials=(A1 B1 B2 A2);;
  profile) trials=(A-proof B-proof);;
  near) trials=(Anear Bnear);;
  *) exit 2;;
esac
(cd "$out";sha256sum -c --quiet bundles.sha256)
mkdir "$out/$mode"
for trial in "${trials[@]}"; do
  variant=${trial:0:1}
  dst="$out/$mode/$trial"
  date -u +%FT%TZ > "$dst.load"
  head -1 /proc/stat >> "$dst.load"
  case $mode in
    # Prefix A is the stock (non-speculative) scheduling assertion in both cases.
    profile) node "$out/$variant/cpu/flight.mjs" "A-$trial" > "$dst.json";;
    route) node "$out/$variant/stock/flight.mjs" "A-$trial" > "$dst.json";;
    near) node "$out/$variant/stock/near.mjs" > "$dst.json";;
  esac
  date -u +%FT%TZ >> "$dst.load"
  head -1 /proc/stat >> "$dst.load"
done
node "$toolsdir/check.mjs" "$out/$mode" "$mode" > "$out/$mode/summary.json"
echo "$mode verified. See $out/$mode/summary.json"
