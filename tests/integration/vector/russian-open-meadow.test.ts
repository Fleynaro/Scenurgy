import { expect, it } from "vitest";
import { openVectorGeneration, owner, type Bounds, type Page, type VectorMap } from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";

function example(suffix: string): VectorMap {
  const e = russiaWorldExamples.find(x => x.name.endsWith(suffix));
  if (!e) throw Error("Editable meadow witness missing");
  return e.map;
}
const plots: {
  name: string;
  page: Page;
  crop: Bounds;
  counts: { worn: number; short: number; rank: number };
}[] = [
  {name:" · River town",page:{x:-4,z:0},crop:{min:{x:-507,z:8},max:{x:-421,z:121}},
    counts:{worn:10,short:10,rank:3}},
  {name:"Kama hillside gardens",page:{x:-3,z:1},crop:{min:{x:-358,z:136},max:{x:-282,z:246}},
    counts:{worn:8,short:14,rank:55}},
];

it.each(plots)("fits connected irregular meadow cohorts in $name", async ({name,page,crop,counts})=>{
  const gen=openVectorGeneration(example(name));
  let mid: readonly unknown[] | undefined;
  for (const lod of [1,0,2] as const) {
    const result=await gen.page({page,lod,crop});
    expect(result.issues).toEqual([]);
    const plants=result.instances.filter(i=>i.providerId==="generation:edge-flora"&&i.params?.openMeadow);
    if(lod===2){
      expect(plants).toHaveLength(0);
      continue;
    }
    const ids=plants.map(i=>[i.id,i.at,i.yaw,i.params?.openMeadow]);
    if(lod===1)mid=ids;
    else expect(ids).toEqual(mid);
    const grid=new SurfaceGrid(result.bounds);
    for(const i of result.instances)
      if(["terrain","water","road","junction","public-paving","entry-apron"].includes(i.classId)){
        for(const m of i.meshes)for(const _ of grid.add(i,m)){ /* native contact faces */ }
      }
    for(const [form,min] of Object.entries(counts)) {
      expect(plants.filter(i=>i.params?.openMeadow===form).length).toBeGreaterThanOrEqual(min);
    }
    let rooted=0;
    for(const i of plants){
      expect(owner(i.at)).toEqual(page);
      const c=Math.cos(i.yaw),s=Math.sin(i.yaw);
      for(const m of i.meshes){
        const slope=-(m.normals?.[2]??0)/(m.normals?.[1]??1);
        let max=0;
        for(let a=0;a<m.positions.length;a+=3){
          const x=m.positions[a]!,y=m.positions[a+1]!,z=m.positions[a+2]!;
          const ground=grid.sample(i.at.x+c*x+s*z,i.at.z-s*x+c*z);
          expect(ground?.kind).toBe("terrain");
          expect(Math.hypot(x,z)).toBeLessThan(2.04);
          const height=y-z*slope;
          max=Math.max(max,height);
          if(height<-.065){
            expect(i.at.y+y-(ground?.y??-Infinity)).toBeLessThan(.001);
            rooted++;
          }
        }
        if(i.params?.openMeadow==="rank"){
          expect(m.indices.length/3).toBe(lod===0?240:80);
          expect(max).toBeGreaterThan(.85);
        } else expect(max).toBeLessThan(.37);
      }
    }
    expect(rooted).toBeGreaterThan(300);
  }
}, 35_000);

it.each([{region:"american" as const},{winter:1,snow:.8},{plantCover:0},{landUse:"industrial" as const}])(
  "does not grant volunteer meadow in an excluded context %o",
  async patch=>{
    const witness=plots[0]!;
    const original=example(witness.name);
    const map={...original,context:{...original.context,...patch}};
    const result=await openVectorGeneration(map).page({page:witness.page,lod:1,crop:witness.crop});
    expect(result.issues).toEqual([]);
    expect(result.instances.some(i=>i.params?.openMeadow)).toBe(false);
  },25_000);

it("does not consume the full native Mid packet margin of the dense market owner",async ()=>{
  const page={x:1,z:0},lod=1, map=example("Seeded market town");
  const result=await openVectorGeneration(map).page({page,lod});
  expect(result.issues).toEqual([]);
  expect(result.instances.some(i=>i.params?.openMeadow)).toBe(false);
  const bytes=packetBytes(readPacket({stamp:{page,lod,revision:1,epoch:1},result,elapsedMs:0},{page,lod,revision:1,epoch:1}));
  expect(bytes).toBeLessThan(8_600_000);
},20_000);

