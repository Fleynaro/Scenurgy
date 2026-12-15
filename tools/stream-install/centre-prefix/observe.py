"""Add passive counters to the existing diagnostic copy; not to working sources."""
import sys
from pathlib import Path
if not __debug__:
    sys.exit('Assertions required.')
g = Path("apps/client/generation")
probe = Path("tools/urban-flight/probe.mjs")
def replace(path, a, b):
    data=path.read_text()
    assert data.count(a)==1, (path,a)
    path.write_text(data.replace(a,b))

# A weak identity tag comes from the validated centre packet. Never walk
# scene geometry or fingerprint pixels in the measurement window.
with (g / "flight-bench.ts").open("a") as out:
    out.write("""
type Series = { stamps: number[][]; groups: number[][]; pump: number[][] };
declare global { interface Window { centreRecord?: Series; } }
const rows: Series = { stamps: [], groups: [], pump: [] };
if (flightBench) window.centreRecord = rows;
let ids = new WeakSet<object>();
let oldMats = new WeakSet<object>();
export const scope = flightBench && {
  mark(epoch:number, instances:readonly object[], owners:number, bytes:number) {
    const at = performance.now();
    ids = new WeakSet(instances);
    rows.stamps.push([epoch, at, performance.now(), instances.length, owners, bytes]);
  },
  final(epoch:number) {
    rows.stamps.push([epoch, performance.now()]);
  },
  live(epoch:number, previous:Iterable<{material:unknown}>, bytes:number) {
    const at=performance.now();
    oldMats = new WeakSet();
    for (const mesh of previous) if (mesh.material) oldMats.add(mesh.material as object);
    rows.stamps.push([epoch,at,performance.now(),bytes]);
  },
  group(epoch:number, entered:number, instances:readonly object[], incoming:number,
        candidate:boolean, borrowedImage:boolean, material:unknown, disabled:boolean, total:number) {
    const end = performance.now();
    let central=0;
    for(const item of instances) if(ids.has(item)) central++;
    rows.groups.push([epoch,entered,end,instances.length,central,incoming,+candidate,
      +borrowedImage,+(!!material && oldMats.has(material as object)), +disabled,total]);
  },
  tick(idle:boolean, clear:boolean, retire:boolean, pending:boolean, limit:number, steps:number, cap:number) {
    rows.pump.push([performance.now(),+idle,+clear,+retire,+pending,limit,steps,cap]);
  },
};
""")
gw=g / "gateway.ts"
replace(gw,'import { survey,','import { scope } from "./flight-bench";\nimport { survey,')
replace(gw,'      await fetchPages(external, true);','''      if (radius===0) scope?.mark(epoch, byPage.get(pageKey(center))!.result.instances, external.length, bytes);
      await fetchPages(external, true);
      if (radius===0) scope?.final(epoch);''')
r=g / "residency.ts"
replace(r,'import { flightBench }','import { scope, flightBench }')
replace(r,'  const warming: WarmDraw[] = [];','''  if(old) scope?.live(frame.stats.epoch, old.binding.keys(), old.bytes);
  const warming: WarmDraw[] = [];''')
replace(r,'      retained.push(mesh);','''      retained.push(mesh);
      if(old) scope?.group(frame.stats.epoch, 0, instances, 0, true, false, mesh.material, false, overlapBytes);''')
replace(r,'      mesh = create(part);','''      const entered = scope && old ? performance.now() : 0;
      mesh = create(part);''')
replace(r,'      yield incoming;','''      if(old) scope?.group(frame.stats.epoch, entered, instances, incoming, !!candidate,
        !!map && old.images.has(map.rgba), mesh.material, !mesh.isEnabled(), overlapBytes);
      yield incoming;''')
replace(r,'  pump(idle = false, clear = true) {','''  pump(idle = false, clear = true) {
    scope?.tick(idle,clear,!!this.retirement,!!this.pending,SLICE_MS*(idle?2:1),SLICE_STEPS,SLICE_BYTES);''')
replace(probe,'  writeFileSync(out+"/clocks.json",JSON.stringify({client,remotes}));','''  writeFileSync(out+"/clocks.json",JSON.stringify({client,remotes}));
  writeFileSync(out+"/centre.json",JSON.stringify(await page.evaluate(()=>window.centreRecord)));''')
