#!/usr/bin/env bash
# A = unmodified worker/runtime. B = same pin with the isolated diff applied.
# All writes are in an untracked scratch copy or a fresh evidence directory.
set -euo pipefail
base=a3ac8af56739595dfd8b10547f0e4aec7260f53e
toolsdir=$(realpath "$(dirname "$0")")
root=$(git rev-parse --show-toplevel)
cd "$root"
export NODE_DISABLE_COMPILE_CACHE=1 GOMAXPROCS=2
out=$(realpath -m "${1:?pass a fresh results path}")
mkdir "$out"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
for trial in Bnear Anear; do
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
  cp "$toolsdir"/{flight,worker,hash,build,near}.mjs "$tree/tools/owner-scope/"
  if [[ $trial == B* ]]; then
    patch -F0 --batch -s -p1 -d "$tree" < "$toolsdir/candidate.patch"
    (cd "$tree"; sha256sum -c --quiet "$toolsdir/candidate.sha256")
  fi
  (
    cd "$tree"
    sed -i 's|entryPoints: \[|entryPoints: ["tools/owner-scope/near.mjs", |' tools/owner-scope/build.mjs
    node tools/owner-scope/build.mjs
    node js/near.mjs > "$out/$trial.json"
  )
  # Do not retain a second copy of the world between trials.
  rm -rf -- "$tree"
done
node --input-type=module - "$out" "$toolsdir" <<'JS'
import { strict as assert } from "node:assert";
import fs from "node:fs";
const load = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const [out,tools] = process.argv.slice(2);
const baseline = load(out + "/Anear.json");
const candidate = load(out + "/Bnear.json");
const proof = load(tools + "/near-proof.json");
for(const rows of [baseline, candidate, proof]) assert.equal(rows.length,18);
for(const [i, expected] of proof.entries()) {
  assert.equal(baseline[i].hints.length,0);
  assert.deepEqual(candidate[i].hints,expected.hints);
  for(const k of ["density","x","z","objects","fences","inventory","bytes","issues"]){
    assert.deepEqual(candidate[i][k],baseline[i][k]);
    assert.deepEqual(candidate[i][k],expected[k]);
  }
}
console.log("18/18 ×2: packet admission, signed owner membership and full geometry hash.");
JS
