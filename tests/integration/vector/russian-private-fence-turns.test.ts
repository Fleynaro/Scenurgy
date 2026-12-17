import { expect, it } from "vitest";
import { LIMITS, openVectorGeneration, type Instance, type Page, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { standAt } from "../../../apps/client/games/city/walk";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
// eslint-disable-next-line no-restricted-imports -- sample the actual indexed physical frame.
import { address, offset } from "../../../asset-packs/generation/urban/metric";

const pt=(x:number,z:number):XZ=>({x,z});
const plain = (seed:number): VectorMap => ({ version:1, mode:"exterior", seed, features:[],
  context:{ region:"russia",era:"modern",density:.71,cost:.42,urbanDetail:.85,warmth:.46 } });
const rural = (seed:number): VectorMap => ({ version:1, mode:"exterior", seed,
  context:{ region:"russia",era:"modern",density:.47,urbanDetail:.91,cost:.36 },
  features:[{ id:"Ural",kind:"area",role:"settlement",points:[pt(-174,-166),pt(310,-166),pt(310,306),pt(-174,306)] }] });
const normal = (x:number,z:number,side:string,index:number)=>address("~auto:0:0:region","parcel",x,z,side,index);
const compact = (x:number,z:number,side:string,index:number)=>address("Ural","parcel",x,z,side,index);
// All the witness origins were on dry receiving ground several metres
// from the rails but were previously rejected by the bent fence proxy.
const samples = [
  { draw:plain(138), page:pt(1,0), fence:normal(1,1,"w",0)+":private-sector:0:fence:",
    open:pt(217.72488,71.72856), patch:[0,3,-3,0], wall:[-3,0] },
  { draw:plain(237), page:pt(-1,-1), fence:normal(-2,-1,"w",1)+":private-sector:0:fence:",
    open:pt(-74.40683,-71.97789), patch:[-3,3,-3,3], wall:undefined },
  { draw:rural(909), page:pt(0,0), fence:compact(-1,0,"w",1)+":private-boundary:",
    open:pt(40.97987,99.69934), patch:[-3,3,0,3], wall:[-3,-3] },
  { draw:rural(138), page:pt(-1,0), fence:compact(-2,-2,"n",0)+":private-boundary:",
    open:pt(-17.78455,49.16129), patch:[0,3,-3,1], wall:[-3,0] },
] as const;

/** @param row - Fitted native fence occurrence, never an editor box hint.
 * @returns Its real corner/run stakes in the generated scene's metre frame. */
function stakes(row:Instance) {
  const values=JSON.parse(String(row.params?.survey)) as readonly (readonly [number,number,number])[];
  return values.map(([x,_,z])=>offset(row.at,row.yaw,x,z));
}

it.each(samples)("retains the boundary but frees its open inner corner: $draw.seed $page", async x => {
  const page:Page=x.page, lod=1, stamp={page,lod,revision:1,epoch:1} as const;
  const result=await openVectorGeneration(x.draw).page({page,lod});
  expect(result.issues).toEqual([]);
  const bytes=packetBytes(readPacket({result,elapsedMs:0,stamp},stamp));
  expect(bytes).toBeLessThan(LIMITS.pageBytes);
  const parts=result.instances.filter(i=>i.id.startsWith(x.fence));
  expect(parts.length).toBeGreaterThanOrEqual(4);
  const ground=new ResidentGround({ center:page,radius:0,instances:result.instances });
  let contacts=0, barriers=0;
  const stand = (p:XZ) => {
    const foot=ground.sample(p.x,p.z);
    if (!foot) throw Error("Missing original courtyard substrate");
    return standAt(ground,{...p,y:foot.y,yaw:0});
  };
  const contactAt = (i:number,j:number) => pt(x.open.x+i*.15,x.open.z+j*.15);
  expect(stand(x.open)).toBeDefined();
  const [minX,maxX,minZ,maxZ]=x.patch;
  // A connected patch rather than a single lucky standing point. Adjacent
  // house walls still block the same native character occupancy test.
  for (let i=minX;i<=maxX;i++) for(let j=minZ;j<=maxZ;j++) {
    expect(stand(contactAt(i,j))).toBeDefined();
    contacts++;
  }
  if (x.wall) expect(stand(contactAt(x.wall[0],x.wall[1]))).toBeUndefined();
  for(const item of parts) {
    const feet=stakes(item), first=feet[0], end=feet.at(-1);
    if (!first || !end || feet.length<2) throw Error("Missing boundary course");
    expect(feet.length).toBeLessThanOrEqual(6);
    const dx=end.x-first.x, dz=end.z-first.z, length=Math.hypot(dx,dz);
    for (const p of feet) expect(Math.abs(dx*(p.z-first.z)-dz*(p.x-first.x))/length).toBeLessThan(1e-6);
    const kept=Array.from(obstacles(item,new WeakMap())).filter(x=>x!==undefined);
    expect(kept).toHaveLength(1);
    const proxy=kept[0]!;
    // Native yaw and each straight course keep one dimension thin; no
    // invisible wall is allowed to fill a quarter of the private garden.
    expect(Math.min(proxy.halfWidth,proxy.halfLength)).toBeLessThan(.25);
    for (let k=1;k<feet.length;k++) {
      const a=feet[k-1],b=feet[k];
      if(!a||!b)continue;
      const p=pt((a.x+b.x)/2,(a.z+b.z)/2);
      if(!ground.covers(p.x,p.z,.4))continue;
      const support=ground.sample(p.x,p.z);
      if (!support) throw Error("Fence landed over unbuilt ground");
      expect(standAt(ground,{...p,y:support.y,yaw:0})).toBeUndefined();
      barriers++;
    }
  }
  expect(contacts).toBeGreaterThanOrEqual(16);
  expect(barriers).toBeGreaterThan(12);
  console.log("Private corners",JSON.stringify({seed:x.draw.seed,page,contacts,barriers,bytes}));
},40_000);

it("does not repartition or relocate a directly authored hinged boundary", async () => {
  const pin = { kind:"point",role:"object",id:"Pinned-hinged-gate",at:pt(104,87),yaw:.38,
    need:{classId:"fence",providerId:"streetscape.fence",params:{gate:true,bays:3,pitch:2.55}},
  } as const;
  const base = rural(909);
  const map:VectorMap={...base,features:[...base.features,pin]};
  const r=await openVectorGeneration(map).page({page:pt(0,0),lod:1});
  expect(r.issues).toEqual([]);
  const manual=r.instances.filter(i=>i.source==="Pinned-hinged-gate");
  expect(manual).toHaveLength(1);
  const [placed] = manual;
  expect(placed).toMatchObject({classId:"fence",providerId:"streetscape.fence",yaw:pin.yaw,params:{gate:true}});
  // The original authored stock anchors its front, not the mesh centre,
  // to the pin. This is the native reserved origin on the unmodified map.
  expect(placed?.at.x).toBeCloseTo(103.61560859282478,6);
  expect(placed?.at.z).toBeCloseTo(86.03760850236155,6);
  expect(placed?.meshes.some(m=>m.surfaces?.some(s=>s.part.startsWith("gate.")))).toBe(true);
},40_000);
