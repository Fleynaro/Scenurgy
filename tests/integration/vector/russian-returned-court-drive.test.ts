import { expect, it } from "vitest";
import { LIMITS, openVectorGeneration, owner, type Instance, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { standAt, stepWalk } from "../../../apps/client/games/city/walk";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
import { returnedBlockContact } from "../../../apps/client/games/drive/returned-block-contact";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
// eslint-disable-next-line no-restricted-imports -- actual parcel and movement basis.
import { address, offset, relative } from "../../../asset-packs/generation/urban/metric";

const context = { region: "russia", era: "modern", density: 0.71, cost: 0.42, urbanDetail: 0.85, warmth: 0.46 } as const;
const city=(seed:number):VectorMap=>({version:1,mode:"exterior",seed,context,features:[]});
const pt=(x:number,z:number):XZ=>({x,z});
const parcel=(x:number,z:number,side:string,n=1)=>address("~auto:0:0:region","parcel",x,z,side,n);
const cases=[
  {seed:101,page:pt(1,0),house:parcel(1,1,"w")},
  {seed:138,page:pt(0,-1),house:parcel(0,-2,"n")},
  {seed:162,page:pt(0,-2),house:parcel(1,-2,"n")},
  {seed:273,page:pt(0,-2),house:parcel(1,-1,"w")},
] as const;

function read<T>(g:Generator<unknown,T>):T {
  let s=g.next();
  while(!s.done)s=g.next();
  return s.value;
}

function named(rows:readonly Instance[],id:string) {
  const instance=rows.find(r=>r.id===id);
  if (!instance) throw Error("Native occurrence disappeared: "+id);
  return instance;
}

it.each(cases)("opens the native rear court without rerouting its motor entrance: $seed", async f=>{
  const world=openVectorGeneration(city(f.seed)), lod=1;
  const r=await world.page({page:f.page,lod});
  expect(r.issues).toEqual([]);
  const stamp={page:f.page,lod,revision:1,epoch:1} as const;
  expect(packetBytes(readPacket({result:r,elapsedMs:0,stamp},stamp))).toBeLessThan(LIMITS.pageBytes);
  const lane=named(r.instances,f.house+":service-drive"), home=named(r.instances,f.house);
  const end=Number(lane.params?.depth)/2, apron=Number(lane.params?.apron), side=Number(lane.params?.side);
  expect(lane.params?.width).toBe(5.6);
  expect(lane.params?.shortCourt).toBeUndefined();
  const receiving=owner(offset(lane.at,lane.yaw,0,end+2.7));
  const extra=receiving.x!==f.page.x||receiving.z!==f.page.z
    ? (await world.page({page:receiving,lod})).instances : [];
  const rows=[...r.instances,...extra];
  const ground=new ResidentGround({center:f.page,radius:1,instances:rows});
  const scope=read(returnedBlockContact(home));
  if(!scope) throw Error("Missing actual three-foundation returned block");
  const xSign=Math.sign(relative(lane.at,lane.yaw,home.at).x);
  expect(xSign).not.toBe(0);
  const P=(u:number,v:number)=>offset(lane.at,lane.yaw,u,v);
  const z=-end+4.04;
  const start=P(xSign*2.16,z), startY=ground.sample(start.x,start.z)?.y, yaw=lane.yaw+xSign*Math.PI/2;
  let p=startY===undefined?undefined:standAt(ground,{...start,y:startY,yaw});
  if(!p) throw Error("The shared turning head is not walkable");
  let feet=0, paving=0;
  // Walk sideways out of the signed vehicle head. The existing surface
  // has both the asphalt head and an independently classified footway.
  for(let n=0;n<50;n++) {
    const next=stepWalk(ground,p,{forward:1,right:0,yaw,running:false},.08);
    expect(next.blocked,"at lateral "+String(n)).toBe(false);
    expect(next.speed).toBeGreaterThan(1.48);
    const floor=ground.sample(next.x,next.z,next.y);
    if(floor?.kind==="walk")paving++;
    feet++;
    p=next;
  }
  expect(paving).toBeGreaterThan(12);
  expect(Math.hypot(p.x-start.x,p.z-start.z)).toBeGreaterThan(6.5);

  let wheels=0,walkTable=0;
  let previous:number[]=[];
  // A full compact car's four tyres, not a lane-centre ray. Leave the
  // pedestrian table as stone and preserve its flush crossings.
  for(let center=end+.82;center>=-end+2.38;center-=.13){
    const t=Math.max(0,Math.min(1,(center+end-6.4)/(2*end-apron-6.4)));
    const centre=side*.62*Math.sin(Math.PI*t)**2;
    const heights:number[]=[];
    for(const axle of [-1.212,1.212])for(const offsetX of [-.68742,.68742]){
      const q=P(centre+offsetX,center+axle);
      const touch=ground.sample(q.x,q.z,5.23);
      if(!touch)throw Error("Unloaded native signed driveway");
      expect(["road","walk"]).toContain(touch.kind);
      if(touch.kind==="walk")walkTable++;
      const h=previous[heights.length];
      if(h!==undefined)expect(Math.abs(touch.y-h)).toBeLessThan(.023);
      let blocked=false;
      ground.nearby(q.x,q.z,.23,b=>{
        const local=relative(b,b.yaw,q);
        if(b.yMin<6.85&&b.yMax>5.28&&Math.abs(local.x)<b.halfWidth+.06&&Math.abs(local.z)<b.halfLength+.06)
          blocked=true;
      });
      expect(blocked).toBe(false);
      heights.push(touch.y); wheels++;
    }
    previous=heights;
  }
  expect(wheels).toBeGreaterThan(700);
  expect(walkTable).toBeGreaterThan(25);
  for(const key of ["street","corner","wing"] as const){
    const m=scope[key];
    const q=offset(home.at,home.yaw,(m.min[0]+m.max[0])/2,(m.min[2]+m.max[2])/2);
    let body=false;
    ground.nearby(q.x,q.z,.18,b=>{
      const local=relative(b,b.yaw,q);
      if(Math.abs(local.x)<b.halfWidth&&Math.abs(local.z)<b.halfLength&&
         b.yMin<home.at.y+1&&b.yMax>home.at.y+1)body=true;
    });
    // Yards sometimes deliberately omit the terrain under a foundation.
    // The collision check must not mistake that missing ground for a wall.
    expect(body,key+" still owns a solid").toBe(true);
    const y=ground.sample(q.x,q.z)?.y;
    if(y!==undefined)expect(standAt(ground,{...q,y,yaw})).toBeUndefined();
  }
  if(f.seed===101) {
    // Opt-out of the new generated-parcel contact while retaining the same
    // resident surfaces, native meshes and player position.
    const before = new ResidentGround({center:f.page,radius:1,
      instances:rows.map(i=>i===home?{...i,id:"unclassified:"+i.id}:i)});
    expect(standAt(before,p)).toBeUndefined();
    before.dispose();
  }
  if(f.seed===138){
    const mirror=named(r.instances,parcel(0,-1,"s",0));
    expect(mirror.params?.corner).toBe("right");
    expect(read(returnedBlockContact(mirror))).toBeDefined();
    // Metadata alone (e.g. geometry partially clipped by a foreign provider)
    // cannot make the corners of a single solid disappear.
    const fragments=mirror.meshes.map(m=>!m.surfaces?.some(s=>s.part==="wing.base")?m:
      {...m,surfaces:m.surfaces.filter(s=>s.part!=="wing.base")});
    expect(read(returnedBlockContact({...mirror,meshes:fragments}))).toBeUndefined();
  }
  console.log("RETURNED_COURT", JSON.stringify({seed:f.seed,page:f.page,drive:lane.at,
    yaw:lane.yaw,walkFrom:start,walkTo:pt(p.x,p.z),feet,paving,wheels,walkTable}));
},50_000);

it("preserves authored masonry and the explicit empty district",async()=>{
  const base=city(101), at=pt(22,31), yaw=.51;
  const map:VectorMap={...base,context:{...context,density:0,urbanDetail:0},features:[{
    id:"EnteredByDirector",kind:"point",role:"object",at,yaw,
    need:{classId:"apartment",providerId:"russia.stalinka",params:{corner:"right",wingBays:2}},
  }]};
  const r=await openVectorGeneration(map).page({page:pt(0,0),lod:1});
  expect(r.issues).toEqual([]);
  const placed=r.instances.find(i=>i.source==="EnteredByDirector");
  if(!placed)throw Error("Original author pin was lost");
  expect(placed.params?.corner).toBe("right");
  expect(placed.meshes.some(m=>m.surfaces?.some(s=>s.part==="wing.base"))).toBe(true);
  expect(read(returnedBlockContact(placed))).toBeUndefined();
  expect([...obstacles(placed,new WeakMap())].some(b=>b?.id.includes('"return"'))).toBe(false);
  expect(r.instances.some(i=>i.params?.layout==="service-drive" || i.params?.layout==="residential-parking-pocket")).toBe(false);
},40_000);
