#!/usr/bin/env bash
# Optional diagnostic only. Never include counters in timed gateway passes.
set -euo pipefail
tool=$(realpath "$(dirname "$0")")
dir=$(mktemp -d)
trap 'rm -rf -- "$dir"' EXIT
mkdir -p "$dir/leaf-width"
cp "$tool"/{leaf.mjs,check.mjs,replay.sh,candidate.patch,candidate.sha256} "$dir/leaf-width/"
ln -s "$tool/../overlap" "$dir/overlap"
cd "$dir/leaf-width"
node --input-type=module <<'JS'
import {readFileSync,writeFileSync} from "node:fs";
let script=readFileSync("replay.sh","utf8");
function insert(match,append){
  if(script.split(match).length!==2)throw Error("Recipe drift");
  script=script.replace(match,match+"\n"+append);
}
insert('    cp "$toolsdir/leaf.mjs" "$tree/tools/owner-scope/"', `
    f="$tree/asset-packs/nature/builders/tree/growth/atlas.ts"
    sed -i '/const across = Math.abs/a\\          if (blade) globalThis.contour.pairs++;' "$f"
    sed -i '/const outline = blade/i\\          if (blade) globalThis.contour.eval++;' "$f"
    g="$tree/tools/owner-scope/leaf.mjs"
    sed -i '/const map = treeAtlas(p, side);/i\\    globalThis.contour={pairs:0,eval:0};' "$g"
    sed -i '/const map = treeAtlas(p, side);/a\\    console.error(JSON.stringify({side,...globalThis.contour}));' "$g"
    sed -i '1i globalThis.contour={pairs:0,eval:0};' "$g"`);
script=script.replace('node js/leaf.mjs >', 'node js/leaf.mjs 2>"$out/$trial-counts" >');
writeFileSync("replay.sh",script);
JS
cd - >/dev/null
out=$(realpath -m "${1:?fresh directory}")
bash "$dir/leaf-width/replay.sh" "$out" leaf
cmp "$out/summary.json" "$tool/leaf.json"
node --input-type=module - "$out" <<'JS' >"$out/coverage.json"
import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const get=key=>readFileSync(process.argv[2]+"/"+key+"leaf-counts","utf8").trim().split("\n").map(line=>JSON.parse(line));
const a=get("A"),b=get("B");
assert.equal(a.length,b.length);
const sides={};
for(const [i,s] of a.entries()){
  const t=b[i];
  assert.equal(s.side,t.side);
  assert.equal(s.pairs,t.pairs);
  assert.equal(s.pairs,s.eval);
  assert(t.eval<=s.eval);
  const r=sides[s.side]??={cases:0,stock:0,candidate:0};
  r.cases++;
  r.stock+=s.eval;
  r.candidate+=t.eval;
}
for(const r of Object.values(sides))assert(r.stock>r.candidate);
console.log(JSON.stringify(sides,null,2));
JS
cat "$out/coverage.json"
