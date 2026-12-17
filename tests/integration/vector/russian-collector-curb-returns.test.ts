import assert from "node:assert/strict";
import { it } from "vitest";
import { openVectorGeneration, owner, pageBounds, type Instance, type Lod, type XZ } from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
// eslint-disable-next-line no-restricted-imports -- same signed transform as the native provider.
import { offset } from "../../../asset-packs/generation/urban/metric";

const scenarios = [
  { label:"west Market T", seed:36107, at:{x:-44,z:0}, arms:3, longBank:true },
  { label:"east Market T", seed:36107, at:{x:34,z:10}, arms:3, longBank:true },
  { label:"River Town avenue crossing", seed:23041, at:{x:61,z:18}, arms:4 },
] as const;
type Scenario = (typeof scenarios)[number];
const key = ({x,z}:XZ) => x + ":" + z;
const near = (a:XZ,b:XZ) => Math.hypot(a.x-b.x,a.z-b.z);

/** A renderer kerb face contributes the two distinct X/Z endpoints. The
 * stock uses a shared semantic corner across all these indexed spans. */
function banks(junction:Instance) {
  const corners = new Map<string,{a:XZ;b:XZ}[]>();
  for (const mesh of junction.meshes) for (const s of mesh.surfaces ?? []) {
    const m = /^network\.hub\.n0\.corner\.(e\d+\.\d+)\.kerb$/.exec(s.part);
    const name = m?.[1];
    if (!name) continue;
    const ends = new Map<string,XZ>();
    for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; ++i) {
      const v = 3 * Number(mesh.indices[i]);
      const p = offset(junction.at, junction.yaw, Number(mesh.positions[v]), Number(mesh.positions[v+2]));
      ends.set(key(p),p);
    }
    const [a,b] = ends.values();
    assert(a && b && ends.size===2, name);
    const row = corners.get(name) ?? [];
    row.push({a,b});
    corners.set(name,row);
  }
  return [...corners.values()];
}

/** Use the real signed owners, including dependencies whose geometry
 * reaches the crop while the instance pivot is outside the view. */
async function build(spec:Scenario,lod:Lod) {
  const fixture = russiaWorldExamples.find(e => e.map.seed === spec.seed);
  assert(fixture);
  const p=spec.at, world=openVectorGeneration(fixture.map);
  const crop={min:{x:p.x-28,z:p.z-28},max:{x:p.x+28,z:p.z+28}};
  const a=owner(crop.min),b=owner(crop.max),home=owner(p),pages=[];
  for(let z=a.z;z<=b.z;z++)for(let x=a.x;x<=b.x;x++)pages.push({x,z});
  const originals=pages.length,seen=new Set(pages.map(key)), actors=new Map<string,Instance>();
  for (const [i,page] of pages.entries()) {
    const result=await world.page({page,lod,crop});
    assert.deepEqual(result.issues,[]);
    for (const item of result.instances) actors.set(item.id,item);
    if (i<originals) for(const d of result.dependencies){
      if(seen.has(key(d))||Math.max(Math.abs(d.x-home.x),Math.abs(d.z-home.z))>1)continue;
      seen.add(key(d));pages.push(d);
    }
  }
  const actor=[...actors.values()].find(v=>v.classId==="junction"&&near(v.at,p)<.01);
  assert(actor && actor.params?.exits===spec.arms);
  const q=pageBounds(home);
  const grid=new SurfaceGrid({min:{x:q.min.x-128,z:q.min.z-128},max:{x:q.max.x+128,z:q.max.z+128}});
  for (const item of actors.values()) if(item.providerId==="routes:network") {
    for (const mesh of item.meshes) for (const _ of grid.add(item,mesh)) { /* native triangles */ }
  }
  return { actor,grid };
}

for(const spec of scenarios)it("rounds only physical native collector corners at "+spec.label,async()=>{
  let first: unknown;
  for(const lod of [1,2,0] as const){
    const {actor,grid}=await build(spec,lod), outline=banks(actor);
    const curved=outline.filter(g=>g.length>2);
    assert(curved.length>0 && curved.length<=(spec.arms===3?2:4));
    if("longBank" in spec) assert(outline.some(g=>g.length===1&&near(g[0]!.a,g[0]!.b)>25));
    if(first)assert.deepEqual(outline,first);else first=outline;
    let samples=0;
    for(const group of curved)for(const {a,b} of group){
      const length=near(a,b);
      const mx=(a.x+b.x)/2,mz=(a.z+b.z)/2;
      let x=(b.z-a.z)/length,z=(a.x-b.x)/length;
      if(x*(spec.at.x-mx)+z*(spec.at.z-mz)<0){x=-x;z=-z}
      for(let i=0;i<5;i++)for(const metres of [-.90,-.35,.68,2.32]){
        const t=i/4,q={x:a.x+(b.x-a.x)*t+x*metres,z:a.z+(b.z-a.z)*t+z*metres};
        const actual=grid.sample(q.x,q.z,actor.at.y);
        const surface=metres<0?"walk":"road";
        assert(actual?.kind===surface&&Math.abs(actual.y-actor.at.y-(metres<0?.15:0))<.003,
          JSON.stringify({lod, q, actual, surface}));
        samples++;
      }
    }
    assert(samples>100);
  }
},48000);
