import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { openVectorGeneration, owner, pageBounds, LIMITS,
  type Instance, type Lod, type VectorMap } from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";
// eslint-disable-next-line no-restricted-imports -- separate physical/contact oracle in the rotated site frame.
import { address, offset, relative } from "../../../asset-packs/generation/urban/metric";
// eslint-disable-next-line no-restricted-imports -- force only the optional paving provider to fail.
import { exteriorProviders } from "../../../asset-packs/generation/resolver";
// eslint-disable-next-line no-restricted-imports -- retain the normal street catalog in the failure fixture.
import { routeProviders } from "../../../asset-packs/generation/urban";
// eslint-disable-next-line no-restricted-imports -- retain unrelated standard stock in the failure fixture.
import { interiorProviders } from "../../../asset-packs/generation/interiors";

const example=urbanExamples.find(e=>e.name==="Hillside homes")?.map;
if(!example) throw Error("Editable background drawing not found");
const drawing=(seed:number):VectorMap=>({...example,seed,context:{...example.context,region:"russia",urbanRelief:0}});
const narrow={seed:909,page:{x:0,z:-1},id:address("South-hub","parcel",0,-1,"w",2),room:false};
const broad={seed:217,page:{x:-2,z:-1},id:address("South-hub","parcel",-3,-2,"e",0),room:true};
const trail=":green:trail", apron=":green:walk";
function bytes(item:Instance) {
  const hash=createHash("sha256").update(JSON.stringify([item.id,item.at,item.yaw,item.params]));
  for(const m of item.meshes)for(const d of [m.positions,m.normals,m.indices,m.surfaceMap?.uv,m.colors])
    if(d)hash.update(Buffer.from(d.buffer,d.byteOffset,d.byteLength));
  return hash.digest("hex");
}

it.each([narrow,broad])("joins an actual public walk on the $seed grove at every LOD", async ({seed,page,id,room})=>{
  const session=openVectorGeneration(drawing(seed));
  const footprint:unknown[]=[];
  for(const lod of [1,2,0] as const){
    const packet=await session.page({page,lod});
    const stamp={page,lod,epoch:1,revision:1};
    expect(packet.issues).toEqual([]);
    expect(packetBytes(readPacket({stamp,result:packet,elapsedMs:0},stamp))).toBeLessThan(LIMITS.pageBytes);
    const path=packet.instances.find(i=>i.id===id+trail), porch=packet.instances.find(i=>i.id===id+apron);
    const seat=packet.instances.find(i=>i.id===id+trail+":seat");
    expect(path?.params?.room).toBe(room);
    if(!path||!porch||!seat)throw Error("Incomplete deployed rest route");
    expect(owner(path.at)).toEqual(page);
    expect(seat.params?.places).toBe(room?3:2);
    expect(path.providerId).toBe("base.public-paving");
    const mesh=path.meshes[0];
    if(!mesh)throw Error("Missing native path mesh");
    expect(path.meshes).toHaveLength(1);
    expect(mesh.stock).toBe("gravel");
    expect(mesh.indices.length/3).toBeLessThanOrEqual(44);
    const length=Number(path.params?.length), width=Number(path.params?.breadth);
    expect(length).toBeCloseTo(room?23:15.5,4);
    expect(width).toBe(room?2.45:1.95);
    footprint.push(bytes(path));
    const grid=new SurfaceGrid(pageBounds(page)), pathOnly=new SurfaceGrid(pageBounds(page));
    const road=new SurfaceGrid(pageBounds(page));
    for (const i of packet.instances) {
      if(i.id===path.id||i.id===porch.id||i.classId==="road"||i.classId==="junction")
        for (const m of i.meshes) Array.from(grid.add(i,m));
      if(i.classId==="road"||i.classId==="junction")for(const m of i.meshes)Array.from(road.add(i,m));
    }
    Array.from(pathOnly.add(path,mesh));
    const contact=(table:SurfaceGrid,x:number,z:number,y?:number)=>{
      const p=offset(path.at,path.yaw,x,z);
      const sample=table.sample(p.x,p.z,y);
      expect(sample?.kind).toBe("walk");
      if(y!==undefined)expect(sample?.y).toBeCloseTo(y,4);
      return sample;
    };
    let samples=0;
    for(const x of [-.32,0,.32]) {
      // Both sides of the original apron seam and 3.2 cm of the actual
      // native receiving street on the very same walking Y.
      const kerb=relative(path.at,path.yaw,porch.at).z+Number(porch.params?.depth)/2;
      for(const dt of [-.009,.009,.032])contact(grid,x,kerb+dt,5.23);
      contact(road,x,kerb+.035,5.23);
      for(const dt of [-.01,.01])contact(grid,x,length/2+dt,undefined);
      let before=5.23;
      for(let j=1;j<=93;j++){
        const z=length/2-length*j/94;
        const y=contact(pathOnly,x,z)?.y;
        if(y===undefined)throw Error("Missing physical walking triangle");
        expect(y).toBeLessThanOrEqual(before+.00001);
        expect((before-y)/(length/94)).toBeLessThan(.044);
        before=y;
        samples++;
      }
      expect(before).toBeCloseTo(5.075,4);
    }
    // Passing room and bench are measured on indexed faces, beyond the
    // middle body, not inferred from the nominal seat or sidewalk width.
    const side=Number(path.params?.hand), seatAt=relative(path.at,path.yaw,seat.at);
    for(const dx of [-.14,0,.14])contact(pathOnly,side*(room?2.20:1.53)+dx,seatAt.z,5.075);
    for(const m of seat.meshes)for(const i of m.indices) {
      const o=3*i;
      if(seat.at.y+Number(m.positions[o+1])>5.085)continue;
      const p=offset(seat.at,seat.yaw,Number(m.positions[o]),Number(m.positions[o+2]));
      expect(pathOnly.sample(p.x,p.z)?.y).toBeCloseTo(5.075,4);
    }
    expect(samples).toBe(279);
    const understory=packet.instances.find(i=>i.id===id+":green:rough");
    expect(!!understory).toBe(lod!==2);
    if(understory)for(const m of understory.meshes)for(let k=0;k<m.positions.length;k+=3) {
      const p=offset(understory.at,understory.yaw,Number(m.positions[k]),Number(m.positions[k+2]));
      const support=pathOnly.sample(p.x,p.z);
      // A low bounding edge may have a triangle under soil; the visible
      // native path and its rising shoulder must not contain those blades.
      expect(support?.y??0).toBeLessThan(5.04);
    }
    expect(packet.instances.some(i=>i.id.startsWith(id+":green:")&&i.classId==="tree")).toBe(true);
    expect(packet.instances.some(i=>i.id===id)).toBe(false);
  }
  expect(footprint[0]).toEqual(footprint[1]);
  expect(footprint[1]).toEqual(footprint[2]);
},60_000);

it("preserves the original planted frontage when a tiny editor veto or the path supplier refuses",async()=>{
  const clean=drawing(narrow.seed);
  const generate=async (map:VectorMap,lod:Lod=1)=>openVectorGeneration(map).page({page:narrow.page,lod});
  const candidate=await generate(clean,1);
  const path=candidate.instances.find(i=>i.id===narrow.id+trail);
  if(!path)throw Error("Missing witness path");
  const box=[[-.12,.08],[.10,.08],[.10,.33],[-.12,.33]] as const;
  const veto:VectorMap={...clean,features:[...clean.features,{kind:"area",id:"Quiet-green",
    role:"context",priority:4,context:{parkPaths:0},points:box.map(([x,z])=>offset(path.at,path.yaw,x,z))}]};
  const held=await generate(veto);
  let asked=0;
  const providers=[...routeProviders,...interiorProviders,...exteriorProviders].map(p=>
    p.id!=="base.public-paving"?p:{...p,build:async(r:Parameters<typeof p.build>[0])=>{
      if(r.id!==narrow.id+trail)return p.build(r);
      asked++;
      return {issue:{code:"unsupported" as const,source:r.id,message:"This catalogue has no grove path."}};
    }});
  const withheld=await openVectorGeneration(clean,{includeDefaults:false,providers}).page({page:narrow.page,lod:1});
  expect(asked).toBe(1);
  const mine=(p:typeof held)=>p.instances.filter(i=>i.id.startsWith(narrow.id+":green:"));
  for (const v of [held,withheld]) {
    expect(v.issues).toEqual([]);
    expect(mine(v).every(i=>!i.id.startsWith(narrow.id+trail))).toBe(true);
    expect(mine(v).filter(i=>i.classId==="public-paving").map(bytes))
      .toEqual(mine(candidate).filter(i=>i.id===narrow.id+apron).map(bytes));
  }
  expect(mine(held).map(bytes)).toEqual(mine(withheld).map(bytes));
},60_000);
