import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { LIMITS, createResolver, openVectorGeneration, owner, type Context, type Instance, type Lod, type ProjectedMesh, type XZ, type VectorMap } from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { stadiumObligations } from "@scenurgy/generation-pack/urban";
import { expect, it } from "vitest";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";

const city="civic-city", collector="civic-collector", roadZ=140, roadWidth=14;
const venueId=JSON.stringify(["stadium",city]);
const fixture=(seed:number, context:Context):VectorMap=>({
  seed,version:1,mode:"exterior",context,
  features:[
    {id:city,kind:"area",role:"city",points:[{x:-340,z:-340},{x:340,z:-340},{x:340,z:340},{x:-340,z:340}]},
    {id:collector,kind:"line",role:"road",width:roadWidth,points:[{x:-300,z:roadZ},{x:300,z:roadZ}]},
  ],
});
const f=(n:number)=>Number(n.toFixed(5));
const address=(p:XZ)=>p.x+":"+p.z;
const publicRoute=(i:Instance)=>i.classId==="road"&&i.source===collector&&i.params?.width===roadWidth;
type XYZ = XZ & { y:number };
type Face = { a:XYZ; b:XYZ; c:XYZ; gx:number; gz:number; label:string };
type Line = { lo:number; hi:number; y0:number; y1:number; label:string; gradient:number };
type Frame = { at:XZ; yaw:number };
const EPS=1e-7;
const historical=process.env.STADIUM_ENTRANCE_HISTORICAL==="1";
const record=process.env.STADIUM_ENTRANCE_RESULT;
const baseline=process.env.STADIUM_ENTRANCE_REFERENCE;
function digest(rows:readonly Instance[]) {
  const hash=createHash("sha256");
  const inspect=(value:unknown)=>{
    if(ArrayBuffer.isView(value)){
      hash.update(value.constructor.name);
      hash.update(Buffer.from(value.buffer,value.byteOffset,value.byteLength));
    } else if(Array.isArray(value)){
      hash.update("[");for(const v of value)inspect(v);hash.update("]");
    } else if(value&&typeof value==="object"){
      hash.update("{");
      for(const [k,v] of Object.entries(value).sort((a,b)=>a[0].localeCompare(b[0]))) {hash.update(k);inspect(v);}
      hash.update("}");
    } else hash.update(JSON.stringify(value)??"undefined");
  };
  for(const i of rows.slice().sort((a,b)=>a.id.localeCompare(b.id)))inspect(i);
  return hash.digest("hex");
}

function triangles(i:Instance, frame:Frame, include:(m:ProjectedMesh,part:string)=>boolean):Face[] {
  const out:Face[]=[];
  const pivot=relative(frame.at,frame.yaw,i.at);
  const yaw=i.yaw-frame.yaw;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  for(const m of i.meshes){
    const coordinates=(j:number):XYZ=>{
      const a=Number(m.positions[j*3]), y=Number(m.positions[j*3+1]), z=Number(m.positions[j*3+2]);
      return {x:pivot.x+c*a+s*z,z:pivot.z-s*a+c*z,y:i.at.y+y};
    };
    const parts=m.surfaces??[{part:m.part,firstIndex:0,indexCount:m.indices.length}];
    for(const part of parts){
      if(!include(m,part.part))continue;
      for(let at=part.firstIndex;at<part.firstIndex+part.indexCount;at+=3) {
        const a=coordinates(Number(m.indices[at])),b=coordinates(Number(m.indices[at+1])),c=coordinates(Number(m.indices[at+2]));
        const u={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z};
        const v={x:c.x-a.x,y:c.y-a.y,z:c.z-a.z};
        const area=u.z*v.x-u.x*v.z;
        if(area<=EPS)continue; // Native upward faces only.
        const gx=(v.y*u.z-u.y*v.z)/area;
        const gz=(u.y*v.x-v.y*u.x)/area;
        out.push({a,b,c,gx,gz,label:part.part});
      }
    }
  }
  return out;
}

/** Exact line/triangle clipping, not a sampled y-ray or a bounding box.
 * At a vertex coincident endpoints collapse instead of granting a path. */
function cutX(t:Face,x:number):Line|undefined {
  const vertices=[t.a,t.b,t.c] as const;
  const hits:number[]=[];
  for(let i=0;i<3;i++){
    const a=vertices[i]!,b=vertices[(i+1)%3]!;
    const ax=a.x-x,bx=b.x-x;
    if(Math.abs(ax)<=EPS)hits.push(a.z);
    if((ax<-EPS&&bx>EPS)||(ax>EPS&&bx<-EPS))hits.push(a.z+ax/(ax-bx)*(b.z-a.z));
  }
  if(hits.length<2)return;
  const lo=Math.min(...hits),hi=Math.max(...hits);
  if(hi-lo<=EPS)return;
  const y=(z:number)=>t.a.y+t.gx*(x-t.a.x)+t.gz*(z-t.a.z);
  return {lo,hi,y0:y(lo),y1:y(hi),label:t.label,gradient:Math.hypot(t.gx,t.gz)};
}

function occupancy(venue:Instance, frame:Frame, level:number, zMin:number,zMax:number) {
  const blocked=new Set<string>();
  for(const m of venue.meshes)for(const slot of m.surfaces??[]){
    if(!/^stand\.(sector|post)\./.test(slot.part))continue;
    let l=Infinity,r=-Infinity,a=Infinity,b=-Infinity,minY=Infinity,maxY=-Infinity;
    for(let k=slot.firstIndex;k<slot.firstIndex+slot.indexCount;k++) {
      const j=3*Number(m.indices[k]);
      const hit=offset(venue.at,venue.yaw,Number(m.positions[j]),Number(m.positions[j+2]));
      const p=relative(frame.at,frame.yaw,hit),y=venue.at.y+Number(m.positions[j+1]);
      l=Math.min(l,p.x);r=Math.max(r,p.x);a=Math.min(a,p.z);b=Math.max(b,p.z);
      minY=Math.min(minY,y);maxY=Math.max(maxY,y);
    }
    if(l<1.05&&r>-1.05&&a<zMax&&b>zMin&&minY<level+2.1&&maxY>level+0.03)blocked.add(slot.part);
  }
  return [...blocked];
}

function across(points:readonly Face[],x:number,maxGradient=0.24):Line[] {
  return points.filter(t=>Math.hypot(t.gx,t.gz)<=maxGradient).flatMap(t=>{
    const s=cutX(t,x);return s?[s]:[];
  });
}
function pick(lines:Line[], side:"lo"|"hi", min:number,max:number) {
  const sorted=lines.filter(p=>p[side]>=min&&p[side]<=max)
    .sort((a,b)=>side==="lo"?a.lo-b.lo||b.y0-a.y0:b.hi-a.hi||b.y1-a.y1);
  const q=sorted[0];
  if(!q)return;
  return {z:f(q[side]),y:f(side==="lo"?q.y0:q.y1),face:q.label};
}
function union(lines:Line[], span:[number,number]) {
  const clipped=lines.flatMap(({lo,hi})=>lo<span[1]&&hi>span[0]?[[Math.max(lo,span[0]),Math.min(hi,span[1])] as [number,number]]:[])
    .sort((a,b)=>a[0]-b[0]);
  const res:Array<[number,number]>=[];
  for(const q of clipped) {
    const last=res.at(-1);
    if(last&&q[0]<=last[1]+0.00005)last[1]=Math.max(last[1],q[1]);
    else res.push(q.slice() as [number,number]);
  }
  return res.map(([a,b])=>[f(a),f(b)]);
}

const editions=[{name:"RU",region:"russia"},{name:"US",region:"american"},{name:"implicit",region:undefined}] as const;
const cases=editions.flatMap(region=>(region.name==="RU"?[1,0,2] as const:[1] as const).map(lod=>({region,lod})));
type Evidence = { peers:string; oldStub:string; bytes:number; triangles:number };
const proofs:Record<string,Evidence>={};
it.each(cases)("receives the two exterior path ends in $region.name LOD $lod",async ({region,lod}:{region:typeof editions[number];lod:Lod})=>{
  const context:Context={density:0.73,urbanDetail:1,...(region.region&&{region:region.region}),
    ...(region.region&&{era:"modern" as const})};
  let found=false,attempts=0;
  for(let seed=0;seed<32&&attempts<4&&!found;seed++){
    const map=fixture(seed,context),{prepared,issues}=prepareMap(map);
    expect(issues).toEqual([]);
    if(!prepared)throw Error("Invalid shared original fixture");
    const chosen=stadiumObligations(prepared).find(x=>x.source===city&&x.approach);
    if(!chosen?.points[0]||!chosen.approach)continue;
    attempts++;
    const session=openVectorGeneration(map);
    const used=new Set<string>(),observed:Instance[]=[];
    const loads:Array<{p:XZ;bytes:number}>=[];
    async function load(p:XZ){
      if(used.has(address(p)))return [];
      used.add(address(p));
      const result=await session.page({page:p,lod});
      expect(result.issues).toEqual([]);
      const bytes=packetBytes(readPacket({result,stamp:{page:p,lod,epoch:1,revision:1},elapsedMs:0},
        {page:p,lod,epoch:1,revision:1}));
      expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
      loads.push({p,bytes});
      observed.push(...result.instances);
      return result.dependencies;
    }
    const place=owner(chosen.points[0]);
    const venueDeps=await load(place);
    const venue=observed.find(p=>p.id===venueId&&p.providerId==="buildings.stadium");
    if(!venue)continue; // This nomination isn't the actual built witness.
    const service=observed.find(i=>i.id===venueId+":service"&&i.classId==="public-paving");
    if(!service?.params)throw Error("Built stadium missing actual signed service");
    expect(service.providerId).toBe("base.public-paving");
    expect(service.params.width).toBe(4);
    expect(service.params.depth).toBe(5);
    expect(service.at.x).toBeCloseTo(chosen.approach.at.x,5);
    expect(service.at.z).toBeCloseTo(chosen.approach.at.z,5);
    expect(Math.sin(service.yaw-venue.yaw)).toBeCloseTo(0,5);
    expect(Math.cos(service.yaw-venue.yaw)).toBeCloseTo(1,5);
    const headingToRoad=offset(service.at,service.yaw,0,1);
    expect(Math.abs(headingToRoad.z-roadZ)).toBeLessThan(Math.abs(service.at.z-roadZ));
    const roadDeps=await load(owner({x:service.at.x,z:roadZ}));
    expect(new Set(observed.map(i=>i.id)).size).toBe(observed.length);
    const localVenue=relative(service.at,service.yaw,venue.at);
    const localCarriage=relative(service.at,service.yaw,{x:service.at.x,z:roadZ});
    expect(Math.abs(localVenue.x)+Math.abs(localCarriage.x)).toBeLessThan(0.0001);
    expect(localVenue.z).toBeLessThan(-25);
    expect(localCarriage.z).toBeCloseTo(9.5,5);
    expect((service.params.depth as number)/2).toBeCloseTo(localCarriage.z-roadWidth/2,5);
    const knownWalk=(i:Instance)=>triangles(i,service,(m,label)=>
      m.material==="routes:walk"||
      m.material==="routes:kerb"&&label.endsWith(".street-lip"));
    function candidateRoad(){
      return observed.filter(publicRoute).map(i=>({i,faces:knownWalk(i)}))
        .filter(({faces})=>across(faces,0).some(line=>line.lo>=1.5&&line.lo<=6));
    }
    let channels=candidateRoad();
    if(!channels.length){
      const neighbours=new Map([...venueDeps,...roadDeps].map(p=>[address(p),p]));
      for(const p of [...neighbours.values()].filter(p=>Math.abs(p.x-place.x)<=1&&
        Math.abs(p.z-owner({x:service.at.x,z:roadZ}).z)<=1).slice(0,2)){
        await load(p);
        channels=candidateRoad();
        if(channels.length)break;
      }
    }
    const roads=observed.filter(publicRoute);
    expect(roads.length).toBeGreaterThan(0);
    const road=channels.flatMap(v=>v.faces);
    const apron=triangles(service,service,(m,name)=>
      (m.material==="paving"||m.material==="paving-edge")&&/^(flag|bedding|kerb|venue-entry.walk)/.test(name));
    const concourse=triangles(venue,service,(_m,p)=>/^access\.walk\./.test(p));
    expect(apron.length).toBeGreaterThan(0);
    expect(concourse.length).toBeGreaterThan(0);
    const centerZ=Number(service.params.depth)/2;
    const data=[];
    for(const x of Array.from({length:43},(_,j)=>f((j-21)*0.05))){
      const h=across(apron,x), r=across(road,x), v=across(concourse,x);
      const inner=pick(h,"lo",-centerZ-0.05,-centerZ+0.3);
      const outer=pick(h,"hi",centerZ-0.3,centerZ+0.19);
      const street=pick(r,"lo",centerZ-0.75,centerZ+3.5);
      const stadium=pick(v,"hi",-centerZ-3,-centerZ+0.75);
      if(!inner||!outer||!stadium)throw Error("Incomplete clear swept axis at x="+x+": "+JSON.stringify({inner,outer,stadium}));
      // Positive horizontal gap is missing ground; negative denotes overlap.
      // Values are sampled across the usable band, not across door piers/stands.
      data.push({x,stadium:{dx:f(inner.z-stadium.z),dy:f(stadium.y-inner.y),inner,stadium},
        street:street?{dx:f(street.z-outer.z),dy:f(street.y-outer.y),outer,street}:null,
        roadTransverseWorld:union(r,[1.75,localCarriage.z-0.15]),
        apronSupport:union(h,[-centerZ,centerZ])});
    }
    const report=(a:number[])=>a.length?[f(Math.min(...a)),f(Math.max(...a))]:null;
    const street=data.flatMap(q=>q.street?[q.street]:[]);
    const target=region.name==="RU"&&!historical;
    if(target){
      expect(channels.length).toBe(1);
      expect(street).toHaveLength(43);
      expect(service.params.fittedVenue).toBe(true);
      const fitted=apron.filter(p=>p.label==="venue-entry.walk");
      expect(fitted).toHaveLength(apron.length);
      expect(Math.max(...fitted.map(t=>Math.hypot(t.gx,t.gz)))).toBeLessThan(0.08);
      const support=new SurfaceGrid({min:{x:-384,z:-384},max:{x:384,z:384}});
      for(const i of observed.filter(p=>p.classId==="terrain"||p.classId==="water"))
        for(const m of i.meshes)for(const suspend of support.add(i,m))void suspend;
      let feet=0,maxBury=0,minBury=Infinity;
      for(const m of service.meshes)for(const l of m.surfaces??[]){
        if(l.part!=="venue-entry.foundation")continue;
        for(let j=l.firstIndex;j<l.firstIndex+l.indexCount;j++){
          const k=3*Number(m.indices[j]),y=service.at.y+Number(m.positions[k+1]);
          if(y>=service.at.y)continue;
          const p=offset(service.at,service.yaw,Number(m.positions[k]),Number(m.positions[k+2]));
          const bed=support.sample(p.x,p.z);
          expect(bed?.kind).toBe("terrain");
          if(!bed)throw Error("No visible terrain under the installed foundation");
          const penetration=bed.y-y;
          expect(penetration).toBeGreaterThanOrEqual(0.008);
          expect(penetration).toBeLessThanOrEqual(0.06);
          feet++;
          maxBury=Math.max(maxBury,penetration);minBury=Math.min(minBury,penetration);
        }
      }
      expect(feet).toBeGreaterThanOrEqual(12);
      for(const q of data){
        expect(Math.abs(q.stadium.dx)).toBeLessThanOrEqual(0.002);
        expect(Math.abs(q.stadium.dy)).toBeLessThanOrEqual(0.002);
        expect(q.street).not.toBeNull();
        if(!q.street)throw Error("Missing native street edge");
        expect(Math.abs(q.street.dx)).toBeLessThanOrEqual(0.002);
        expect(Math.abs(q.street.dy)).toBeLessThanOrEqual(0.002);
        expect(q.apronSupport).toHaveLength(1);
      }
      expect(occupancy(venue,service,service.at.y+0.22,-centerZ-4,-centerZ+0.1)).toEqual([]);
      console.log("VenueFoot "+JSON.stringify({lod,feet,minBury:f(minBury),maxBury:f(maxBury),triangles:fitted.length}));
    } else {
      expect(service.params.fittedVenue).toBeUndefined();
      expect(street).toHaveLength(43);
      expect(report(data.map(p=>p.stadium.dy))).toEqual([0.10,0.10]);
      expect(report(street.map(p=>p.dy))).toEqual([0.11,0.11]);
    }
    const key=region.name+":"+lod;
    const signature={peers:digest(observed.filter(p=>p.id!==service.id)),oldStub:digest([service]),
      bytes:loads.reduce((n,x)=>n+x.bytes,0),triangles:service.meshes.reduce((n,m)=>n+m.indices.length/3,0)};
    proofs[key]=signature;
    if(baseline){
      const previous=(JSON.parse(readFileSync(baseline,"utf8")) as Record<string,Evidence>)[key];
      if(!previous)throw Error("Missing exact old packet for "+key);
      expect(signature.peers).toBe(previous.peers);
      if(target) {
        expect(signature.oldStub).not.toBe(previous.oldStub);
        expect(signature.bytes).toBeLessThanOrEqual(previous.bytes+1024);
        expect(signature.triangles).toBeLessThanOrEqual(previous.triangles+12);
      } else expect(signature).toEqual(previous);
    }
    console.log("VenueSeams "+JSON.stringify({test:region.name,lod,seed,attempts,place,venueId,
      venueAt:venue.at,venueYaw:venue.yaw,serviceAt:service.at,serviceYaw:service.yaw,
      installedRoads:roads.map(p=>[p.id,p.params?.width,owner(p.at)]),
      roadChannels:channels.map(p=>p.i.id),span:2.1,slices:data.length,streetSlices:street.length,
      standOrPostInPublicBand:occupancy(venue,service,service.at.y+0.12,-centerZ-4,-centerZ+0.1),
      stadiumGap:report(data.map(x=>x.stadium.dx)),stadiumRise:report(data.map(x=>x.stadium.dy)),
      streetGap:report(street.map(x=>x.dx)),streetRise:report(street.map(x=>x.dy)),
      strip: data.filter((_,i)=>i===0||i===21||i===42),loads}));
    found=true;
  }
  expect(found).toBe(true);
},30000);

it("leaves low-density and medieval authored collectors without an optional stadium",async()=>{
  const resolve=createResolver([],{domain:"exterior"});
  for(const role of ["stadium","circus"] as const){
    const r=await resolve({id:"manual-"+role,classId:role,providerId:"buildings."+role,
      seed:11,lod:1,context:{region:"russia",era:"modern"}});
    expect(r.asset?.providerId).toBe("buildings."+role);
    if(!r.asset)throw Error("Missing manual or circus control");
    const key="manual-"+role, values={at:{x:0,y:0,z:0},yaw:0,id:key,meshes:r.asset.meshes,
      classId:r.asset.classId,providerId:r.asset.providerId,params:r.asset.params};
    proofs[key]={peers:digest([values]),oldStub:"",bytes:0,triangles:r.asset.meshes.reduce((n,m)=>n+m.indices.length/3,0)};
    if(baseline)expect(proofs[key]).toEqual((JSON.parse(readFileSync(baseline,"utf8")) as Record<string,Evidence>)[key]);
  }
  for(const context of [{region:"russia",era:"modern",density:0},
    {region:"american",era:"medieval",density:0.73}] as const) {
    const got=prepareMap(fixture(1,{...context,urbanDetail:1}));
    expect(got.issues).toEqual([]);
    if(!got.prepared)throw Error("No context control");
    expect(stadiumObligations(got.prepared)).toEqual([]);
  }
  if(record)writeFileSync(record,JSON.stringify(proofs));
});
