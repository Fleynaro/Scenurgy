import { legacyCourtFeatures } from "./estate-court-fixture";
import { expect, it } from "vitest";
import { LIMITS, openVectorGeneration, owner, type Instance, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
// eslint-disable-next-line no-restricted-imports -- native signed parcel addresses and world metre transforms.
import { address, corners, offset, relative } from "../../../asset-packs/generation/urban/metric";

const context={region:"russia",era:"modern",density:.71,cost:.42,urbanDetail:.85,warmth:.46} as const;
const drawing=(seed:number):VectorMap=>({version:1,mode:"exterior",seed,features:[],context});
const pt=(x:number,z:number):XZ=>({x,z});
const addressOf=(x:number,z:number,side:string)=>address("~auto:0:0:region","parcel",x,z,side,1);
const samples=[
  {seed:162,page:pt(0,-2),id:addressOf(1,-2,"n")},
  {seed:273,page:pt(0,-2),id:addressOf(1,-1,"w")},
  {seed:194,page:pt(0,1),id:addressOf(0,1,"s")},
] as const;
const get=(rows:readonly Instance[],id:string)=>{
  const row=rows.find(i=>i.id===id);
  if(!row)throw Error("Missing signed estate stock "+id);
  return row;
};
type Pose=readonly [x:number,z:number,yaw:number];
const wheelBase=2.424, tyre=.68742, radius=4.29, centre=1.0155;
const carWidth=1.96, carLength=4.485;

/** Tight, low-speed paths measured with the other five bays occupied by
 * notional compact envelopes. Only the test receives these poses. Each
 * move is 41cm at a fraction of the same physical full steering curvature;
 * native triangles, occupants and wheel contacts are checked every 4.1cm. */
const parkTraces=[
  {x:5.6,angle:0,moves:[[1,-.6],[1,-1],[-1,1],[-1,1],[-1,1],[-1,1],[-1,.6],[-1,1],[-1,1],[-1,1],
    [-1,-1],[-1,-1],[-1,-1],[-1,-1],[-1,-1],[-1,-1],[1,1],[-1,-1],[1,1],[-1,-1]]},
  {x:4.4,angle:Math.PI,moves:[[-1,-1],[-1,-1],[-1,-1],[-1,-1],[-1,-1],[-1,-1],[-1,0],[-1,-1],[-1,-1],
    [-1,0],[-1,0],[-1,.6],[-1,1],[-1,1],[1,-1],[-1,1],[-1,1],[-1,1],[1,-1],[1,-.6]]},
  {x:10.4,angle:Math.PI,moves:[[-1,-1],[-1,-1],[-1,-1],[-1,-1],[-1,-1],[-1,-1],[-1,0],[-1,0],[-1,-1],
    [-1,-1],[-1,-.6],[-1,1],[-1,1],[-1,1],[-1,1],[-1,1],[-1,1],[1,-1],[1,-.6],[1,-.6],[1,-.6]]},
] as const;

/** @param i - Stall index in its native pair of banks. @param mid - Existing
 * lane chart's turn station in metres. @returns Gear changes in the separate
 * aisle, settling tangent to a marked spot without editing the generation. */
function rawManeuver(i:number,count:number,bank:number){
  const variant=i===0?0:i===count-1?2:1, trace=parkTraces[variant]!;
  const shift=(i-variant)*5.56,steps:Pose[]=[];
  let x=trace.x+shift,z=1.4,a=trace.angle;
  const record=()=>steps.push([x,bank*z,bank*a]);
  record();
  for(const [move,steer] of trace.moves)for(let k=0;k<10;k++){
    const s=.041*move,h=s*steer/radius;
    if(h){x+=s*(Math.sin(a+h)-Math.sin(a))/h;z+=s*(Math.cos(a)-Math.cos(a+h))/h;}
    else{x+=s*Math.cos(a);z+=s*Math.sin(a);}
    a+=h;
    record();
  }
  return steps;
}

function maneuver(i:number,mid:number){
  return rawManeuver(i%3,3,i<3?-1:1).map(([x,z,a])=>[2.8+x,mid+z,Math.PI/2-a] as const);
}

/** Actual separated footprint checks for both game obstacles and nominally
 * occupied neighbouring bays. Parking never instantiates those test cars. */
function overlap(a:readonly XZ[],b:readonly XZ[]){
  return [a,b].every(q=>q.every((o,i)=>{
    const p=q[(i+1)%q.length]!;
    if(p.x===o.x&&p.z===o.z)return true;
    const axis=(w:XZ)=>(p.z-o.z)*(w.x-o.x)-(p.x-o.x)*(w.z-o.z);
    const u=a.map(axis),v=b.map(axis);
    return Math.max(...u)>Math.min(...v)+1e-5&&Math.max(...v)>Math.min(...u)+1e-5;
  }));
}


it.each(samples)("real distinct estate connects six full bays and keeps its pedestrian course on $seed",async f=>{
  const world=openVectorGeneration(drawing(f.seed)),lod=1;
  const r=await world.page({page:f.page,lod});
  expect(r.issues).toEqual([]);
  const stamp={page:f.page,lod,revision:1,epoch:1} as const;
  const bytes=packetBytes(readPacket({result:r,elapsedMs:0,stamp},stamp));
  expect(bytes).toBeLessThan(LIMITS.pageBytes);
  const bay=get(r.instances,f.id+":estate-parking"),feed=get(r.instances,f.id+":service-drive");
  const foot=get(r.instances,f.id+":footing");
  expect(foot.meshes.some(m=>m.part==="court-walk")).toBe(true);
  expect(bay.params).toMatchObject({layout:"estate-parking",bays:6,aisle:6.04,stallLength:5.12,stallWidth:2.68});
  expect(bay.meshes.find(m=>m.part==="estate-stall-lines")?.indices.length).toBe(252);
  expect(owner(bay.at)).toEqual(f.page);
  expect(feed.params?.width).toBe(5.6);
  expect(feed.params?.rearCourt).toBeUndefined();
  expect(r.instances.some(i=>i.id.startsWith(f.id)&&["vehicle","automobile","animal"].includes(i.classId))).toBe(false);
  const mid=Number(feed.params?.estateMouth),hand=Number(feed.params?.side),depth=Number(feed.params?.depth);
  const sign=hand>0?-1:1, p=(x:number,z:number)=>offset(feed.at,feed.yaw,sign*x,z);
  const roadOwner=owner(p(0,depth/2+2.55));
  const extra=roadOwner.x===f.page.x&&roadOwner.z===f.page.z?[]:(await world.page({page:roadOwner,lod})).instances;
  const ground=new ResidentGround({center:f.page,radius:1,instances:[...r.instances,...extra]});
  const stalls=[-1,1].flatMap(b=>[2.71,8.27,13.83].map(s=>({z:mid+b*4.36,x:2.8+s})));
  const parked=stalls.map(({x,z})=>corners(p(x,z),feed.yaw+sign*Math.PI/2,carWidth,carLength));
  function receipt(steps:readonly Pose[],court:boolean,others:readonly (readonly XZ[])[]=[]){
    const errors:string[]=[];let count=0, shared=0, turn=0, last:number[]=[];
    for(const [x,z,a] of steps){
      const sample:number[]=[];
      for(const f of [0,wheelBase])for(const h of [-tyre,tyre]){
        const u=x+Math.sin(a)*f+Math.cos(a)*h,v=z+Math.cos(a)*f-Math.sin(a)*h;
        const q=p(u,v),m=ground.sample(q.x,q.z,5.23),old=last[sample.length];
        if(!m||(m.kind!=="road"&&(court||u>2.82||m.kind!=="walk"))||
          (old!==undefined&&Math.abs(m.y-old)>.036))errors.push(JSON.stringify({u,v,m,old}));
        if(m?.kind==="walk")shared++;
        if(u>2.83&&m?.kind==="road")turn++;
        if(m)sample.push(m.y);
        count++;
      }
      last=sample;
      const body=p(x+centre*Math.sin(a),z+centre*Math.cos(a));
      const shape=corners(body,feed.yaw+sign*a,carWidth,carLength);
      if(others.some(o=>overlap(o,shape)))errors.push("parked-test-car");
      ground.nearby(body.x,body.z,2.8,b=>{
        if(b.yMin<6.85&&b.yMax>5.27&&overlap(shape,corners(b,b.yaw,2*b.halfWidth,2*b.halfLength)))errors.push(b.id);
      });
    }
    return {count,shared,turn,errors:errors.slice(0,6),misses:errors.length};
  }
  const ingress=[-.70,-.47,-1.06].map(entry=>{
    const steps:Pose[]=[],begin=depth/2+2.55,end=mid+radius+5.4,n=Math.ceil((begin-end)/.13);
    for(let i=0;i<n;i++)steps.push([0,begin+(end-begin)*i/n,Math.PI]);
    for(let i=0;i<=36;i++){
      const t=i/36;
      steps.push([entry*t*t*(3-2*t),end-5.4*t,Math.atan2(entry*6*t*(1-t)/5.4,-1)]);
    }
    for(let i=1;i<=72;i++){
      const s=Math.PI*i/144;
      steps.push([entry+radius*(1-Math.cos(s)),mid+radius*(1-Math.sin(s)),Math.PI-s]);
    }
    for(let i=1;i<=100;i++)steps.push([entry+radius+(16-entry-radius)*i/100,mid,Math.PI/2]);
    // Reverse the witnessed path with the opposite nose, so the wheels
    // must meet the real shared table on the way out as well.
    return receipt([...steps,...steps.slice().reverse().map(([x,z,a])=>[x,z,a+Math.PI] as const)],false);
  });
  expect(ingress.find(v=>v.misses===0)?.shared,JSON.stringify(ingress)).toBeGreaterThan(40);
  // One uninterrupted three-point maneuver on actual ground: each arc is
  // 60 degrees at the same minimum radius, with stops only at gear changes.
  const terminal:Pose[]=[];
  for(let i=0;i<=180;i++){
    const t=i*Math.PI/180;
    const s=radius*(i<=60?Math.sin(t):i<=120?Math.sqrt(3)-Math.sin(t):Math.sin(t));
    const z=radius*(i<=60?1-Math.cos(t):i<=120?Math.cos(t):-1-Math.cos(t));
    terminal.push([2.8+14.2+s,mid-.1+z,Math.PI/2-t]);
  }
  const flip=receipt(terminal,true,parked);
  expect(flip.misses,JSON.stringify(flip)).toBe(0);
  expect(flip.turn).toBe(724);
  let parkingContacts=0;
  for(const [i,s] of stalls.entries()){
    const trace=maneuver(i,mid), last=trace.at(-1)!;
    const checked=receipt([...trace,...trace.slice().reverse().slice(1)],true,parked.filter((_,k)=>k!==i));
    expect(checked.misses,JSON.stringify({seed:f.seed,i,checked})).toBe(0);
    expect(Math.abs(last[0]+centre*Math.sin(last[2])-s.x)).toBeLessThan(.2);
    expect(Math.abs(last[1]+centre*Math.cos(last[2])-s.z)).toBeLessThan(.11);
    expect(Math.abs(Math.cos(last[2]))).toBeLessThan(.087);
    parkingContacts+=checked.count;
  }
  expect(parkingContacts).toBeGreaterThan(9500);
  let feet=0;
  for(let x=2.91;x<=15;x+=.16){
    const q=p(x,3.2-depth/2),m=ground.sample(q.x,q.z,5.23);
    expect(m?.kind).toBe("walk");
    expect(m?.y).toBeCloseTo(5.23,4);
    feet++;
  }
  console.log("WIDE_RESIDENTIAL_PARKING",JSON.stringify({seed:f.seed,bays:bay.params?.bays,
    width:bay.params?.width,at:bay.at,bytes,feet,parkingContacts,turn:flip,ingress:ingress.find(v=>!v.misses)}));
},35_000);

it("retains an explicitly quieter back lawn and never spawns a second curb cut",async()=>{
  const f=samples[0],source=drawing(f.seed);
  const accepted=await openVectorGeneration(source).page({page:f.page,lod:1});
  const deck=get(accepted.instances,f.id+":estate-parking");
  const veto:VectorMap={...source,features:[{id:"quiet-patch",kind:"area",role:"context",
    points:corners(deck.at,deck.yaw,1.10,1.05),context:{urbanDetail:.54}}]};
  const kept=await openVectorGeneration(veto).page({page:f.page,lod:1});
  expect(kept.issues).toEqual([]);
  expect(kept.instances.some(i=>i.id===deck.id)).toBe(false);
  expect(get(kept.instances,f.id+":service-drive").params?.estateMouth).toBeUndefined();
},35_000);

const spacious=[
  {seed:162, cost:.42, page:pt(0,-2), receiver:pt(0,-2),id:addressOf(1,-1,"s")},
  {seed:273, cost:.26, page:pt(0,-1), receiver:pt(0,-2),id:addressOf(0,-1,"e")},
] as const;

it.each(spacious)("ten long-estate bays are drivable with nine occupied neighbours on $seed",async w=>{
  const map:VectorMap={...drawing(w.seed),context:{...context,cost:w.cost}},lod=1;
  const planned=openVectorGeneration(map), r=await planned.page({page:w.page,lod});
  expect(r.issues).toEqual([]);
  const stamp={page:w.page,lod,revision:1,epoch:1} as const;
  const bytes=packetBytes(readPacket({result:r,elapsedMs:0,stamp},stamp));
  expect(bytes).toBeLessThan(LIMITS.pageBytes);
  const prefix=w.id+":long-residential-court:",deck=get(r.instances,prefix+"parking");
  const run=Number(deck.params?.run), apron=Number(deck.params?.apron),lead=2.16;
  expect(deck.params).toMatchObject({layout:"long-estate-parking",bays:10,rise:.23,aisle:6.04,stallLength:5.12,stallWidth:2.68,
    });
  const params=deck.params!;
  expect(deck.parking).toMatchObject({capacity:10,placed:10,confidence:"native",unknownBuildings:0});
  expect(Number(deck.parking?.estimatedDwellings)).toBeGreaterThanOrEqual(48);
  expect(deck.parking?.unmet).toBe(Number(deck.parking?.targetSpaces)-10);
  expect(run).toBeGreaterThanOrEqual(32.64);
  const homes=r.instances.filter(i=>i.id.startsWith(prefix+"bar")&&i.classId==="apartment");
  expect(homes).toHaveLength(2);
  expect(homes.every(i=>i.params?.sections===2)).toBe(true);
  expect(r.instances.filter(i=>i.id.startsWith(prefix+"stair"))).toHaveLength(4);
  const paint=deck.meshes.find(m=>m.part==="estate-stall-lines");
  if(w.seed===162)expect(paint?.indices.length).toBe(420);
  else { expect(paint).toBeUndefined(); expect(deck.params?.markings).toBe(0); }
  const bays=deck.meshes.find(m=>m.part==="estate-bays");
  if(!bays)throw Error("No native parking bay surfaces");
  const spans=Array.from(bays.positions).filter((_,i)=>i%3===0);
  expect(Math.max(...spans)-Math.min(...spans)).toBeCloseTo(11.4);

  expect(r.instances.some(i=>i.id.startsWith(prefix)&&["vehicle","automobile","animal"].includes(i.classId))).toBe(false);
  const next=await planned.page({page:w.receiver,lod});
  expect(next.issues).toEqual([]);
  const byId=new Map([...r.instances,...next.instances].map(i=>[i.id,i]));
  const native=new ResidentGround({center:w.page,radius:1,instances:[...byId.values()]});
  const pivot=(run-lead-apron)/2, p=(s:number,x:number)=>offset(deck.at,deck.yaw,x,pivot-s);
  const stalls=[-1,1].flatMap(b=>Array.from({length:5},(_,i)=>({x:b*4.36,s:2.71+i*5.56})));
  const parked=stalls.map(({x,s})=>corners(p(s,x),deck.yaw,carWidth,carLength));
  const turf=deck.meshes.find(m=>m.part==="estate-pocket-soil"),kerb=deck.meshes.find(m=>m.part==="estate-pocket-curb");
  const coarse=deck.meshes.find(m=>m.part==="estate-flush-shoulder");
  if(!turf||!kerb||!coarse)throw Error("Expected constructed sloping soil, curbs and flush shoulders");
  expect(coarse.stock).toBe("gravel");
  expect(r.instances.some(i=>i.id===deck.id+":green-edge"&&i.classId==="grass")).toBe(true);
  const triangles=(m:typeof kerb)=>{
    const out:{shape:XZ[];ys:number[];area:number}[]=[];
    for(let i=0;i<m.indices.length;i+=3){
      const vertices=[i,i+1,i+2].map(n=>Number(m.indices[n])*3);
      const shape=vertices.map(j=>offset(deck.at,deck.yaw,Number(m.positions[j]),Number(m.positions[j+2])));
      const [a,b,c]=shape;
      if(!a||!b||!c)throw Error("Non-triangular curb triangle");
      const area=Math.abs((b.x-a.x)*(c.z-a.z)-(c.x-a.x)*(b.z-a.z))/2;
      if(area>1e-5)out.push({shape,area,ys:vertices.map(j=>Number(m.positions[j+1]))});
    }
    return out;
  };
  expect(triangles(turf).reduce((n,f)=>n+f.area,0)).toBeGreaterThan(18);
  const curbPolys=triangles(kerb).filter(f=>f.ys.every(y=>y>.251)).map(f=>f.shape);
  expect(curbPolys.length).toBeGreaterThan(8);
  const batter=deck.meshes.find(m=>m.part==="estate-throat-batter");
  const skirt=deck.meshes.find(m=>m.part==="estate-edge");
  expect(batter?.stock).toBe("gravel");
  expect(batter?.indices.length).toBe(60);
  if(!batter)throw Error("A real soil-to-road transition must be constructed.");
  // Even the short shoulder end run-outs must stay within the same
  // geometric grade acceptance as SurfaceGrid, not create invisible gaps.
  let highestGrade=0;
  for(let i=0;i<batter.indices.length;i+=3){
    const base=3*Number(batter.indices[i]),nextVertex=3*Number(batter.indices[i+1]),lastVertex=3*Number(batter.indices[i+2]);
    const d=(j:number,k:number)=>Number(batter.positions[j+k])-Number(batter.positions[base+k]);
    const ux=d(nextVertex,0),uy=d(nextVertex,1),uz=d(nextVertex,2),vx=d(lastVertex,0),vy=d(lastVertex,1),vz=d(lastVertex,2);
    const ny=uz*vx-ux*vz;
    expect(ny).toBeGreaterThan(1e-5);
    highestGrade=Math.max(highestGrade,Math.hypot(uy*vz-uz*vy,ux*vy-uy*vx)/ny);
  }
  expect(highestGrade).toBeLessThan(1.8);
  expect(skirt?.indices.length).toBe(12);
  for(let i=2;i<(skirt?.positions.length??0);i+=3)
    expect(pivot-Number(skirt?.positions[i])).toBeGreaterThanOrEqual(-1e-5);
  // March a boot across each end of the exact old self-shadow and over
  // both signed banks. The native lane must meet a monotonically falling
  // actual triangulated shoulder without a gap or abrupt step.
  const imported=new SurfaceGrid({min:{x:-128,z:-384},max:{x:256,z:0}});
  for(const draw of deck.meshes)Array.from(imported.add(deck,draw));
  let shoulderContacts=0;
  let minFall=1;
  let nativeSlopes=0;
  for(const s of [-1.50,-1.10,-.87,-.65,-.29])for(const hand of [-1,1]){
    const edge=1.9+(6.04/2-1.9)*(1+s/lead);
    const inside=p(s,hand*(edge-.012));
    const lane=native.sample(inside.x,inside.z,5.23);
    expect(lane?.kind).toBe("road");
    expect(lane?.y).toBeCloseTo(5.23,4);
    let last=lane?.y??0;
    for(let d=.012;d<.298;d+=.024){
      const on=p(s,hand*(edge+d)),found=imported.sample(on.x,on.z,5.23);
      const full=native.sample(on.x,on.z,5.23);
      // Where the receiving public path extends over an outer shoulder,
      // it must remain intact rather than being carved to match the fill.
      expect(full?.kind).toBe("walk");
      if(Math.abs((full?.y??0)-(found?.y??0))<1e-4)nativeSlopes++;
      expect(found?.kind,JSON.stringify({seed:w.seed,s,hand,d,found})).toBe("walk");
      const y=found?.y??0;
      expect(y).toBeLessThan(last+1e-6);
      expect(last-y).toBeLessThan(.028);
      expect(y).toBeGreaterThan(5.035);
      last=y;shoulderContacts++;
    }
    const fall=(lane?.y??0)-last;
    expect(fall,JSON.stringify({seed:w.seed,s,hand,fall})).toBeGreaterThan(.043);
    minFall=Math.min(minFall,fall);
  }
  expect(shoulderContacts).toBe(120);
  expect(nativeSlopes).toBeGreaterThan(30);
  const errors:string[]=[];
  let road=0,walk=0,feet=0;
  function probe(move:readonly Pose[],others:readonly(readonly XZ[])[],threshold=false){
    let last:number[]=[];
    for(const [s,x,a] of move){
      const level:number[]=[];
      for(const f of [0,wheelBase])for(const h of [-tyre,tyre]){
        const ss=s+f*Math.cos(a)-h*Math.sin(a),xx=x+f*Math.sin(a)+h*Math.cos(a);
        const q=p(ss,xx),m=native.sample(q.x,q.z,5.23),old=last[level.length];
        if(!m||(m.kind!=="road"&&!(threshold&&m.kind==="walk"&&ss<=-lead+1e-5))||
          (old!==undefined&&Math.abs(m.y-old)>.036))errors.push(JSON.stringify({s:ss,x:xx,m,old}));
        if(m?.kind==="road")road++;
        if(m?.kind==="walk")walk++;
        if(m)level.push(m.y);
      }
      last=level;
      const center=p(s+centre*Math.cos(a),x+centre*Math.sin(a));
      const car=corners(center,deck.yaw+Math.PI-a,carWidth,carLength);
      if(others.some(o=>overlap(car,o)))errors.push("virtually occupied bay");
      const margin=corners(center,deck.yaw+Math.PI-a,carWidth+.30,carLength+.30);
      if(curbPolys.some(kerb=>overlap(margin,kerb)))errors.push("swept body overlaps distinct native raised curb");
      native.nearby(center.x,center.z,2.8,b=>{
        if(b.yMin<6.85&&b.yMax>5.27&&overlap(car,corners(b,b.yaw,2*b.halfWidth,2*b.halfLength)))errors.push(b.id);
      });
    }
  }
  const inbound:Pose[]=[],outbound:Pose[]=[];
  for(let s=-lead-apron-3.1;s<25.1;s+=.11){inbound.push([s,0,0]);outbound.unshift([s,0,Math.PI]);}
  probe(inbound,parked,true);probe(outbound,parked,true);
  expect(errors.slice(0,8)).toEqual([]);
  expect(walk).toBeGreaterThan(85);
  const turn:Pose[]=[];
  for(let j=0;j<=180;j++){
    const a=j*Math.PI/180;
    turn.push([25.32+radius*(j<=60?Math.sin(a):j<=120?Math.sqrt(3)-Math.sin(a):Math.sin(a)),
      -.1+radius*(j<=60?1-Math.cos(a):j<=120?Math.cos(a):-1-Math.cos(a)),a]);
  }
  probe(turn,parked);
  probe(turn.map(([s,x,a])=>[s,-x,-a]),parked);
  expect(errors.slice(0,8)).toEqual([]);
  for(const [i,s] of stalls.entries()){
    const move=rawManeuver(i%5,5,i<5?-1:1), last=move.at(-1)!;
    probe([...move,...move.slice().reverse().slice(1)],parked.filter((_,k)=>k!==i));
    expect(Math.abs(last[0]+centre*Math.cos(last[2])-s.s)).toBeLessThan(.2);
    expect(Math.abs(last[1]+centre*Math.sin(last[2])-s.x)).toBeLessThan(.11);
    expect(Math.abs(Math.sin(last[2]))).toBeLessThan(.087);
    const body=p(last[0]+centre*Math.cos(last[2]),last[1]+centre*Math.sin(last[2]));
    for(const corner of corners(body,deck.yaw+Math.PI-last[2],carWidth,carLength)){
      const q=relative(p(s.s,s.x),deck.yaw,corner);
      expect(Math.abs(q.x)).toBeLessThan(Number(deck.params?.stallWidth)/2);
      expect(Math.abs(q.z)).toBeLessThan(Number(deck.params?.stallLength)/2);
    }
  }
  expect(errors.slice(0,8)).toEqual([]);
  for(const side of [-1,1])for(let s=-lead-apron+.08;s<run+1.82;s+=.15){
    const v=p(s,side*6.86),touch=native.sample(v.x,v.z,5.23);
    expect(touch?.kind,JSON.stringify({seed:w.seed,s,side,touch})).toBe("walk");
    expect(touch?.y).toBeCloseTo(5.23,4);
    feet++;
  }
  for(let side=-6.88;side<=6.88;side+=.12){
    const q=p(run+.9,side),m=native.sample(q.x,q.z,5.23);
    expect(m?.kind).toBe("walk");
    feet++;
  }
  expect(road).toBeGreaterThan(16500);
  console.log("SPACIOUS_NATIVE",JSON.stringify({seed:w.seed,page:w.page,receiver:w.receiver,
    params,parking:deck.parking,bytes,road,walk,feet,shoulderContacts,minFall,nativeSlopes,highestGrade,actualFacade:homes.map(h=>h.at)}));
},45000);

it("without a broad high-detail lease the native smaller U remains and larger demand isn't sold as parking",async()=>{
  const f=spacious[0],source=drawing(f.seed);
  const narrow={...source,context:{...context,urbanDetail:.73}} as const;
  const old=await openVectorGeneration(narrow).page({page:f.page,lod:1});
  expect(old.issues).toEqual([]);
  expect(old.instances.some(i=>i.id===f.id+":long-residential-court:parking")).toBe(false);
  const native=old.instances.filter(i=>i.id.startsWith(f.id+":inward-block:"));
  expect(native.filter(i=>i.classId==="apartment")).toHaveLength(3);
  const report=native.find(i=>i.parking)?.parking;
  expect(Number(report?.estimatedDwellings)).toBeGreaterThan(0);
  expect(Number(report?.unmet)).toBeGreaterThan(0);
  expect(Number(report?.placed)).toBeLessThanOrEqual(1);
},30000);


it("respects a locally authored quiet patch at normal detail and retains the complete old household yard",async()=>{
  const f=spacious[0],source={...drawing(f.seed),features:legacyCourtFeatures(f.seed)};
  const r=await openVectorGeneration(source).page({page:f.page,lod:1});
  expect(r.issues).toEqual([]);
  expect(r.instances.some(i=>i.id.startsWith(f.id+":long-residential-court:"))).toBe(false);
  const old=r.instances.filter(i=>i.id.startsWith(f.id+":inward-block:"));
  expect(old.filter(i=>i.classId==="apartment")).toHaveLength(3);
  expect(old.filter(i=>i.id.includes(":resident-edge:"))).toHaveLength(3);
  expect(old.filter(i=>i.classId==="entry-path-light")).toHaveLength(2);
  expect(get(old,f.id+":inward-block:drive").params?.width).toBe(5.6);
  expect(get(old,f.id+":inward-block:pocket:walk").params?.depth).toBe(2);
},35000);


it("authored unmarked asphalt keeps exactly the same ten-space physical surfaces and report",async()=>{
  const f=spacious[0],source=drawing(f.seed);
  const page=async(markings:0|1)=>{
    const world=openVectorGeneration({...source,context:{...context,parkingMarkings:markings}});
    const result=await world.page({page:f.page,lod:1});
    expect(result.issues).toEqual([]);
    return get(result.instances,f.id+":long-residential-court:parking");
  };
  const [clean,marked]=await Promise.all([page(0),page(1)]);
  expect(clean.parking).toEqual(marked.parking);
  expect(clean.parking?.placed).toBe(10);
  expect(clean.meshes.some(m=>m.part==="estate-stall-lines")).toBe(false);
  expect(marked.meshes.find(m=>m.part==="estate-stall-lines")?.indices.length).toBe(420);
  const shapes=(i:Instance)=>i.meshes.filter(m=>m.part!=="estate-stall-lines").map(m=>[m.part,m.positions,m.indices]);
  expect(shapes(clean)).toEqual(shapes(marked));
},35000);
