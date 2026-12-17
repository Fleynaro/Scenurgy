import { expect, it } from "vitest";
import { LIMITS, openVectorGeneration, owner, type Instance, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { standAt, stepWalk } from "../../../apps/client/games/city/walk";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
// eslint-disable-next-line no-restricted-imports -- actual measured parcel and wheel frames.
import { address, corners, offset, relative } from "../../../asset-packs/generation/urban/metric";

const context={region:"russia",era:"modern",density:.71,cost:.42,urbanDetail:.85,warmth:.46} as const;
const city=(seed:number):VectorMap=>({version:1,mode:"exterior",seed,context,features:[]});
const pt=(x:number,z:number):XZ=>({x,z});
const lot=(x:number,z:number,side:string)=>address("~auto:0:0:region","parcel",x,z,side,1);
const examples=[
  {seed:101,page:pt(1,0),id:lot(1,1,"w")},
  {seed:138,page:pt(0,-1),id:lot(0,-2,"n")},
  // The wide 162/273 counterparts now belong to the independently validated estate bank.
] as const;
const get=(rows:readonly Instance[],id:string)=>{
  const found=rows.find(i=>i.id===id);
  if(!found)throw Error("Missing surveyed court stock "+id);
  return found;
};

it.each(examples)("connects a marked parking berth to a real masonry yard on $seed",async f=>{
  const world=openVectorGeneration(city(f.seed)), lod=1;
  const r=await world.page({page:f.page,lod});
  expect(r.issues).toEqual([]);
  const stamp={page:f.page,lod,revision:1,epoch:1} as const;
  const bytes=packetBytes(readPacket({result:r,elapsedMs:0,stamp},stamp));
  expect(bytes).toBeLessThan(LIMITS.pageBytes);
  const road=get(r.instances,f.id+":service-drive"), bay=get(r.instances,f.id+":rear-parking");
  const walk=get(r.instances,f.id+":footing");
  expect(road.params?.width).toBe(5.6);
  expect(road.params?.shortCourt).toBeUndefined();
  expect(road.params?.rearCourt).toBe(true);
  expect(walk.meshes.some(m=>m.part==="court-walk")).toBe(true);
  expect(bay.params?.layout).toBe("masonry-rear-parking");
  expect(bay.meshes.some(m=>m.part==="court-stall-lines"&&m.indices.length>0)).toBe(true);
  expect(owner(bay.at)).toEqual(f.page);
  expect(r.instances.filter(i=>i.id.startsWith(f.id)).some(i=>["vehicle","automobile","animal"].includes(i.classId))).toBe(false);
  const hand=Number(bay.params?.side), extent=Number(bay.params?.width), stop=Number(road.params?.depth)/2;
  const head=offset(road.at,road.yaw,0,3.2-stop);
  const point=(x:number,z:number)=>offset(head,road.yaw,-hand*x,z);
  const mouth=owner(offset(road.at,road.yaw,0,stop+2.8));
  const additional=mouth.x===f.page.x&&mouth.z===f.page.z?[]:(await world.page({page:mouth,lod})).instances;
  const ground=new ResidentGround({center:f.page,radius:1,instances:[...r.instances,...additional]});
  const checks= [-1.06,-.70].map(entry=>{
    const goal=3.14, radius=4.29, end=2.8+extent-.27-3.258-.21, steps:{x:number;z:number;yaw:number}[]=[];
    const roadStart=stop*2-3.2+1.6, turnStart=goal+radius+5.4;
    const approaches=Math.ceil((roadStart-turnStart)/.13);
    for(let i=0;i<approaches;i++)steps.push({x:0,z:roadStart+(turnStart-roadStart)*i/approaches,yaw:Math.PI});
    for(let i=0;i<=36;i++){
      const s=i/36;
      steps.push({x:entry*s*s*(3-2*s),z:goal+radius+5.4*(1-s),yaw:Math.atan2(entry*6*s*(1-s)/5.4,-1)});
    }
    for(let i=1;i<=72;i++){
      const t=Math.PI/2*i/72;
      steps.push({x:entry+radius*(1-Math.cos(t)),z:goal+radius*(1-Math.sin(t)),yaw:Math.PI-t});
    }
    for(let i=1;i<=40;i++)steps.push({x:entry+radius+(end-entry-radius)*i/40,z:goal,yaw:Math.PI/2});
    const errors:string[]=[];
    let wheels=0, fresh=0, previous:number[]=[];
    for(const {x,z,yaw} of steps){
      const samples:number[]=[];
      for(const axle of [0,2.424])for(const h of [-.68742,.68742]){
        const a=x+Math.sin(yaw)*axle+Math.cos(yaw)*h;
        const b=z+Math.cos(yaw)*axle-Math.sin(yaw)*h;
        const pos=point(a,b);
        const touch=ground.sample(pos.x,pos.z,5.23);
        const old=previous[samples.length];
        if(!touch||!["road","walk"].includes(touch.kind)||(old!==undefined&&Math.abs(touch.y-old)>.045)||
          (a>2.83&&touch.kind!=="road")) errors.push(JSON.stringify({a,b,touch}));
        if(touch)samples.push(touch.y);
        if(a>2.83&&touch?.kind==="road")fresh++;
        wheels++;
      }
      previous=samples;
      const p=point(x+1.0155*Math.sin(yaw),z+1.0155*Math.cos(yaw));
      const bodyYaw=road.yaw-hand*yaw;
      ground.nearby(p.x,p.z,2.8,o=>{
        if(o.yMin>6.85||o.yMax<=5.27)return;
        // Exact 2D separating axes for a compact, padded chassis and a
        // live native solid; wheel-safe is not enough if its body hits.
        const car=corners(p,bodyYaw,1.96,4.485);
        const solid=corners(o,o.yaw,2*o.halfWidth,2*o.halfLength);
        if([car,solid].every(q=>[0,1].every(k=>{
          const u=q[k]!,v=q[k+1]!;
          const axis=(q:XZ)=>q.x*(v.z-u.z)-q.z*(v.x-u.x),a=car.map(axis),b=solid.map(axis);
          return Math.min(...a)<Math.max(...b)-1e-5&&Math.min(...b)<Math.max(...a)-1e-5;
        }))) errors.push(o.id);
      });
    }
    return {entry,errors:errors.slice(0,5), count:errors.length,wheels,fresh};
  });
  const clean=checks.find(f=>f.count===0);
  expect(clean,JSON.stringify(checks)).toBeDefined();
  expect(clean?.fresh).toBeGreaterThan(170);
  const q=point(2.15,0), y=ground.sample(q.x,q.z)?.y, yaw=road.yaw-hand*Math.PI/2;
  let p=y===undefined?undefined:standAt(ground,{...q,y,yaw});
  if(!p)throw Error("Existing shared turning head failed");
  let feet=0;
  for(let n=0;n<65;n++){
    const next=stepWalk(ground,p,{forward:1,right:0,running:false,yaw},.08);
    expect(next.blocked).toBe(false);
    if(ground.sample(next.x,next.z,next.y)?.kind==="walk")feet++;
    p=next;
  }
  expect(feet).toBeGreaterThan(54);
  const turf=r.instances.find(i=>i.id===f.id+":foundation-garden");
  if(turf)for(const m of turf.meshes)for(let k=0;k<m.positions.length;k+=3){
    const v=offset(turf.at,turf.yaw,m.positions[k]!,m.positions[k+2]!);
    const u=relative(bay.at,bay.yaw,v);
    expect(Math.abs(u.x)>extent/2-1e-4||Math.abs(u.z)>3.59/2-1e-4).toBe(true);
  }
  console.log("REAR_PARKING_NATIVE",JSON.stringify({seed:f.seed,bay:bay.at,drive:road.at,head,feet,bytes,clean}));
},40_000);

it("does not turn a locally quiet mapped patch into asphalt or leave a blind kerb opening",async()=>{
  const f=examples[0], base=city(f.seed);
  const world=openVectorGeneration(base), r=await world.page({page:f.page,lod:1});
  const pocket=get(r.instances,f.id+":rear-parking");
  const quiet:VectorMap={...base,features:[{id:"keep-inner-lawn",kind:"area",role:"context",
    points:corners(pocket.at,pocket.yaw,1.10,1.05),context:{urbanDetail:.54}}]};
  const held=await openVectorGeneration(quiet).page({page:f.page,lod:1});
  expect(held.issues).toEqual([]);
  expect(held.instances.some(i=>i.id===pocket.id)).toBe(false);
  const old=get(held.instances,f.id+":service-drive");
  expect(old.params?.rearCourt).toBeUndefined();
  expect(old.params?.width).toBe(5.6);
},38_000);
