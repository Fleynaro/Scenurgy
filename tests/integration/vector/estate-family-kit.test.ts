import { describe, expect, it } from "vitest";
import { createResolver, type Context, type Lod, type VectorMap } from "@scenurgy/generation-pack";
// eslint-disable-next-line no-restricted-imports -- precise district inheritance and pure geometry contracts.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- isolated planner, not a feature integration.
import { planEstateFamilyKit, type FamilyBox } from "../../../asset-packs/generation/urban/estate-family-kit";

const field:FamilyBox={x0:8.18,x1:18.39,z0:-15.82,z1:-4.72};
const mouth={x:7.88,z0:-15.49,z1:-13.55};
const world:Context={region:"russia",era:"modern",cost:.72,landUse:"mixed",density:.71,urbanDetail:.85};
const budget=[{triangles:12000,bytes:2_000_000},{triangles:7000,bytes:1_100_000},{triangles:3100,bytes:510_000}] as const;
const area=[{x:0,z:-25},{x:30,z:-25},{x:30,z:4},{x:0,z:4}];
const rect=(a:FamilyBox,b:FamilyBox)=>
  Math.min(a.x1,b.x1)>Math.max(a.x0,b.x0)+1e-6&&Math.min(a.z1,b.z1)>Math.max(a.z0,b.z0)+1e-6;
const fits=(b:FamilyBox,a:FamilyBox)=>
  b.x0>=a.x0-1e-5&&b.x1<=a.x1+1e-5&&b.z0>=a.z0-1e-5&&b.z1<=a.z1+1e-5;
function localCost(cost:number):Context {
  const map:VectorMap={version:1,mode:"exterior",seed:162,context:world,
    features:[{id:"panel-ward",kind:"area",role:"district",points:area,context:{cost,landUse:"residential"}}]};
  const prepared=prepareMap(map).prepared;
  if(!prepared)throw Error("District rejected");
  const effective=prepared.contextAt({x:13,z:-10});
  expect(effective.cost).toBe(cost);
  expect(prepared.contextAt({x:40,z:-10}).cost).toBe(.72);
  return effective;
}
function site(context:Context=world) {
  return {context,room:field,mouth,remaining:budget,allows:()=>true};
}
describe("detached family-kit reservations",()=>{
  it("uses the same district axis and real gateway to offer visibly different complete kits",()=>{
    for(const [cost,kit,roles] of [
      [0,"swing-and-sand",["swing","sand","bench"]],
      [.42,"slide-and-shade",["slide","pergola","bench"]],
    ] as const){
      const ctx=localCost(cost);
      const input=site(ctx),p=planEstateFamilyKit(input);
      if(!p)throw Error("Measured flank unexpectedly refused");
      expect(p.kit).toBe(kit);
      expect(p.pieces.map(f=>f.role)).toEqual(roles);
      expect(planEstateFamilyKit(input)).toEqual(p);
      const walks=p.zones.filter(z=>z.use==="connection");
      expect(walks).toHaveLength(3);
      expect(walks.at(0)?.box.x0).toBe(mouth.x);
      expect(walks.at(0)?.box.z0).toBeCloseTo(mouth.z0);
      expect(p.zones.every((a,i)=>p.zones.slice(i+1).every(b=>!rect(a.box,b.box)))).toBe(true);
      const quiet=p.zones.find(z=>z.use==="quiet");
      if(!quiet)throw Error("No overseeing recess");
      expect(fits(p.quietTurn,quiet.box)).toBe(true);
      expect(p.quietTurn.x1-p.quietTurn.x0).toBeCloseTo(1.50);
      expect(p.quietTurn.z1-p.quietTurn.z0).toBeCloseTo(1.50);
    }
  });
  it("follows a different certified mouth without moving it or the motor domain",()=>{
    const lower={...site(),mouth:{x:7.88,z0:-7.35,z1:-5.41}};
    const answer=planEstateFamilyKit(lower);
    if(!answer)throw Error("No short lane to valid alternative end");
    expect(answer.zones.find(a=>a.use==="connection")?.box.z0).toBeCloseTo(lower.mouth.z0);
    expect(answer.zones.every(z=>z.box.x0>=lower.mouth.x)).toBe(true);
    expect(planEstateFamilyKit({...lower,mouth:{...lower.mouth,x:7.1}})).toBeUndefined();
    expect(planEstateFamilyKit({...lower,mouth:{...lower.mouth,z1:-7.0}})).toBeUndefined();
  });
  it("falls back only to a whole smaller fit and respects physical vetoes and all tier bytes",()=>{
    const s=site(localCost(.42));
    expect(planEstateFamilyKit({...s,allows:x=>x.use!=="slide-run"})?.kit).toBe("swing-and-sand");
    expect(planEstateFamilyKit({...s,allows:x=>x.use!=="quiet"})).toBeUndefined();
    expect(planEstateFamilyKit({...s,context:{...s.context,landUse:"service"}})).toBeUndefined();
    expect(planEstateFamilyKit({...s,context:{...s.context,urbanDetail:0}})).toBeUndefined();
    expect(planEstateFamilyKit({...s,room:{...s.room,x1:15.5}})).toBeUndefined();
    expect(planEstateFamilyKit({...s,mouth:{...s.mouth,z0:-19,z1:-17}})).toBeUndefined();
    const noNear=[{triangles:12000,bytes:800_000},budget[1],budget[2]] as const;
    expect(planEstateFamilyKit({...s,remaining:noNear})).toBeUndefined();
    const enoughForOne=[{triangles:7200,bytes:1_100_000},budget[1],budget[2]] as const;
    expect(planEstateFamilyKit({...s,remaining:enoughForOne})?.kit).toBe("swing-and-sand");
  });
  it("resolves native provider ids and fits every real equipment bound at every LOD",async()=>{
    const resolver=createResolver();
    for(const cost of [.26,.42]){
      const ctx=localCost(cost),p=planEstateFamilyKit(site(ctx));
      if(!p)throw Error("Room refused");
      for(const lod of [2,1,0] as readonly Lod[]){
        let triangles=0,bytes=0;
        for(const f of p.pieces){
          const zone=p.zones.find(z=>z.use===f.use);
          if(!zone)throw Error("Missing physical reservation");
          const angles=f.role==="swing"?[-35,0,35]:[0];
          let worstTh=0,worstBytes=0;
          for(const swing of angles){
            const r=await resolver({id:"yard:"+f.role,classId:f.classId,providerId:f.providerId,seed:cost<.37?4837:973,
              params:{...f.params,...(f.role==="swing"&&{swing})},lod,context:ctx});
            if(r.issue)throw Error(JSON.stringify(r.issue));
            expect(r.asset.providerId).toBe(f.providerId);
            const s=Math.sin(f.yaw),c=Math.cos(f.yaw);
            const occupied={x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity};
            for(const x of [r.asset.min.x,r.asset.max.x])for(const z of [r.asset.min.z,r.asset.max.z]){
              const a=x-(r.asset.anchor?.x??0),b=z-(r.asset.anchor?.z??0);
              const u=f.x+a*c+b*s,v=f.z-a*s+b*c;
              occupied.x0=Math.min(occupied.x0,u);occupied.x1=Math.max(occupied.x1,u);
              occupied.z0=Math.min(occupied.z0,v);occupied.z1=Math.max(occupied.z1,v);
            }
            expect(fits(occupied,zone.box)).toBe(true);
            if(f.role==="bench")expect(rect(occupied,p.quietTurn)).toBe(false);
            const n=r.asset.meshes.reduce((sum,m)=>sum+m.indices.length/3,0);
            const b=r.asset.meshes.reduce((sum,m)=>sum+m.positions.byteLength+m.indices.byteLength+
              (m.normals?.byteLength??0)+(m.colors?.byteLength??0)+(m.surfaceMap?.rgba.byteLength??0)+
              (m.surfaceMap?.uv.byteLength??0),0);
            worstTh=Math.max(worstTh,n);worstBytes=Math.max(worstBytes,b);
          }
          triangles+=worstTh;bytes+=worstBytes;
        }
        expect(triangles).toBeLessThan(p.estimated[lod].triangles);
        expect(bytes).toBeLessThan(p.estimated[lod].bytes);
      }
    }
  },35_000);
});
