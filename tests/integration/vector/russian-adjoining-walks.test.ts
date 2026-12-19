import { expect, it } from "vitest";
import { openVectorGeneration, owner, type Instance, type XZ } from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { obstacles, type EnvelopeCache } from "../../../apps/client/games/drive/obstacles";
import type { GroundBlock } from "../../../apps/client/games/drive/contact";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";

const example = russiaWorldExamples.find(e => e.map.seed === 138)!.map;
const cases = [
  {seed:573, row:[0,2,"s"], station:1, next:0, gap:2.37954355, a:{x:6.09305,z:137.00561}, yaw:2.46189946, provider:"buildings.apartments"},
  {seed:200, row:[-1,0,"e"], station:1, next:2, gap:10.68167442, a:{x:-2.390518,z:127.216108}, yaw:1.59441963, provider:"buildings.houses"},
] as const;
const host = (row: readonly (string|number)[], n:number) => JSON.stringify(["streets","~auto:0:0:region","parcel",...row,n]);

it.each(cases)("connects two shortened public frontages to their *existing* signed sidewalk, seed $seed", async spec => {
  const {seed,row,station,next,gap,a,yaw}=spec, sign=station-next;
  const id=host(row,station), nid=host(row,next);
  const session=openVectorGeneration({...example,seed});
  // Both walk ends can belong to another 128 m source page. Collect the actual
  // packet owners along the route, not the incidental chunks in one screenshot.
  const path=(x:number,z=0)=>offset(a,yaw,sign*x,z);
  const coords = new Map<string,{x:number;z:number}>();
  for(let u=-32;u<=57;u+=2)for(const dz of [-12,0,12,24]){
    const p=owner(path(u,dz));coords.set(JSON.stringify(p),p);
  }
  for(const lod of [1,2] as const){
    const rows=new Map<string,Instance>();
    for(const page of coords.values()){const result=await session.page({page,lod});
      expect(result.issues).toEqual([]);for(const i of result.instances)rows.set(i.id,i);
    }
    const home=rows.get(id), homePad=rows.get(id+":paving"), receiving=rows.get(nid+":paving");
    const seam=rows.get(id+":shared-walk-seam"), exit=rows.get(nid+":return:"+sign);
    if(!home||!homePad||!receiving||!seam||!exit)throw Error("Missing compound: "+[!!home,!!homePad,!!receiving,!!seam,!!exit]);
    expect(home.providerId).toBe(spec.provider);
    expect(seam.params).toMatchObject({depth:1.9,side:sign,rise:.23,skew:0});
    expect(Number(seam.params?.width)).toBeCloseTo(gap,5);
    expect(seam.at.x).toBeCloseTo(a.x,4);expect(seam.at.z).toBeCloseTo(a.z,4);
    const grid=new SurfaceGrid({min:{x:a.x-128,z:a.z-128},max:{x:a.x+128,z:a.z+128}});
    const cache:EnvelopeCache=new WeakMap(), blocks:GroundBlock[]=[];
    for(const item of rows.values()){
      if(item.classId==="road"||item.classId==="public-paving")
        for(const mesh of item.meshes)for(const _ of grid.add(item,mesh))void _;
      for(const b of obstacles(item,cache))if(b&&b.yMax>5.33&&b.yMin<7.03)blocks.push(b);
    }
    const end=sign*relative(a,yaw,exit.at).x+Number(exit.params?.width)/2+.28;
    const unsafe:XZ[]=[];
    for(const dz of [-.65,0,.65])for(let u=-gap/2-2;u<=end;u+=.13){
      const p=path(u,dz), contact=grid.sample(p.x,p.z,5.23);
      if(contact?.kind!=="walk"||Math.abs(contact.y-5.23)>.025||blocks.some(b=>{
        const q=relative(b,b.yaw,p);return Math.abs(q.x)<b.halfWidth+.02&&Math.abs(q.z)<b.halfLength+.02;
      }))unsafe.push(p);
    }
    expect(unsafe.slice(0,4),"three passage tracks all the way to the street").toEqual([]);
  }
}, 90000);

it("does not pave even a narrow designer-reserved industrial stripe through the join",async()=>{
  const {a,seed,row,station}=cases[0], k=.35;
  const result=await openVectorGeneration({...example,seed,features:[...example.features,{
    id:"no-housing-link",kind:"area",role:"context",context:{landUse:"industrial"},
    points:[{x:a.x-k,z:a.z-k},{x:a.x+k,z:a.z-k},{x:a.x+k,z:a.z+k},{x:a.x-k,z:a.z+k}],
  }]}).page({page:owner(a),lod:1});
  expect(result.issues).toEqual([]);
  expect(result.instances.some(i=>i.id===host(row,station))).toBe(true);
  expect(result.instances.some(i=>i.id===host(row,station)+":shared-walk-seam")).toBe(false);
}, 30000);