"""Use the common CPU aggregation, never a different source's witness."""
from pathlib import Path
import sys

s=Path(sys.argv[1]).read_text()
before='const ref = get(new URL("../overlap/summary.json", import.meta.url));'
assert s.count(before)==1
s=s.replace(before, '''const v8=get(join(dir, "A-v8-proof.json"));
const ref = {base:"52c3e2f89e6d8570aa42b0c9630760afb3dd0e04", tree:"c40a69f40c013bfcc071a242bb155529d77604f2", node:"v22.16.0",
  exact: stock.windows.map(({center, cover, epoch, revision, instances, owners, bytes, cacheHits, claims, fingerprint})=>({
    center,cover,epoch,revision,instances,owners,bytes,cacheHits,
    claims:claims.map(({key,bytes,instances})=>({key,bytes,instances})),fingerprint,
  }))};
assert.deepEqual(ref.exact.map(({center})=>[center.x,center.z]),[[-2,0],[-1,0],[0,0],[0,-1],[1,-1]]);
assert.equal(v8.node,ref.node);
for(const t of [stock,run,v8]) for(const w of t.windows){
  assert.equal(w.central.slot,1);
  assert(w.central.bytes===stock.windows[w.epoch-1].central.bytes);
  assert.match(w.fingerprint,/^[0-9a-f]{64}$/);
  assert.equal(w.cacheHits,0);
}''').replace('for (const it of [stock, run])', 'for (const it of [stock, run, v8])').replace('base: ref.base,','base: ref.base, tree: ref.tree, claims: ref.exact.map(w=>w.claims),')
Path(sys.argv[2]).write_text(s)
