#!/usr/bin/env bash
# Equality only. This path computes full fingerprints and is not a timing benchmark.
set -euo pipefail
base=32b801df28fbd08f29b1a19fa1215463cb140627
treeid=513a0818c110e50699aa0ea98fe71090d4029a5d
source_rev=${SOURCE_COMMIT:-$base}
observer=ba679241d1ba6693e89dc75f984408cd1ff8d2ea
observer_rev=${FINGERPRINT_SOURCE:-$observer}
d=$(realpath "$(dirname "$0")")
root=$(git rev-parse --show-toplevel)
cd "$root"
test "$(git rev-parse "$source_rev^{tree}")" = "$treeid"
test "$(git rev-parse "$observer_rev^{tree}")" = 481fa3b35a7276613db9f10eba48d870c1730259
node -e 'if(process.version!=="v22.16.0")throw Error("Node 22.16.0 required")'
export NODE_DISABLE_COMPILE_CACHE=1 GOMAXPROCS=2
out=$(realpath -m "${1:?new output path}")
mkdir "$out"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
for variant in A B; do
  tree="$tmp/$variant"
  mkdir -p "$tree/tools/owner-scope" "$tree/node_modules/@scenurgy"
  git archive "$source_rev" -- '*.ts' '*.tsx' '*.js' '*.mjs' '*.css' '*.html' '*.woff2' '*.json' '*.py' | tar -xf - -C "$tree"
  for f in build flight worker hash; do
    git show "$observer_rev:tools/stream-install/overlap/$f.mjs" > "$tree/tools/owner-scope/$f.mjs"
  done
  for pkg in "$root"/node_modules/*; do
    if [[ $(basename "$pkg") != @scenurgy ]]; then ln -s "$pkg" "$tree/node_modules/"; fi
  done
  for pkg in "$root"/node_modules/@scenurgy/*; do
    path=$(realpath --relative-to="$root" "$pkg")
    [[ $path != ../* && -f $tree/$path/package.json ]]
    ln -s "$tree/$path" "$tree/node_modules/@scenurgy/$(basename "$pkg")"
  done
  if [[ $variant == B ]];then
    patch --batch --forward -s -F0 -d "$tree" -p1 < "$d/candidate.patch"
    (cd "$tree";sha256sum -c --quiet "$d/candidate.sha256")
  fi
  (cd "$tree"; node tools/owner-scope/build.mjs)
  (cd "$tree"; sha256sum js/*.mjs) > "$out/$variant.sha256"
  # Both use the two ordinary worker slots. "A" rejects an early hint.
  timeout 65 node "$tree/js/flight.mjs" A-proof > "$out/$variant.json"
  rm -rf -- "$tree"
done
python3 - "$out" "$base" "$treeid" <<'PY' > "$out/identity.json"
from pathlib import Path
import json,re,sys
d=Path(sys.argv[1])
def read(trial):
    root=json.loads((d/(trial+".json")).read_text())
    assert root["seed"] == 909 and root["node"] == "v22.16.0" and root["workers"]==root["peakWorkers"]==2
    ans=[]
    for i,x in enumerate(root["windows"],1):
        assert x["epoch"]==i and not x["cacheHits"] and not x.get("early")
        assert re.fullmatch(r"[a-f0-9]{64}",x["fingerprint"])
        ans.append({**{k:x[k] for k in ("center","cover","bytes","instances","fingerprint")},
                    "centralBytes":x["central"]["bytes"],
                    "claims":[{k:c[k] for k in ("key","bytes","instances")}for c in x["claims"]]})
    assert [list(v["center"].values())for v in ans]==[[-2,0],[-1,0],[0,0],[0,-1],[1,-1]]
    return ans
A,B=read("A"),read("B")
assert A==B
def manifest(n):
 return {p:s for s,p in (line.split() for line in (d/(n+".sha256")).read_text().splitlines())}
print(json.dumps(dict(pin=sys.argv[2],tree=sys.argv[3],seed=909,mode="Mid/Single/no-horizon",
                      workers=2,identical=True,bundles={m:manifest(m)for m in ("A","B")},windows=A),indent=2))
PY
cat "$out/identity.json"
