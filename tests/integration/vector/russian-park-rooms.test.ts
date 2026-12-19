import { expect, it } from "vitest";
import { createResolver, LIMITS, openVectorGeneration, owner, pageBounds, type Bounds, type Instance,
  type Resolve, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { buildUrban, routeProviders } from "@scenurgy/generation-pack/urban";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
// eslint-disable-next-line no-restricted-imports -- A simulated missing fixture uses the real signed park survey.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";

const page={x:0,z:0}, tag=":park-room:", pt=(x:number,z:number)=>({x,z});
/** @param angled - A genuinely skewed, narrower signed park. @param intensity
 * - The park-specific qualified equipment control. @returns Two ordinary
 * Editor maps with differently oriented streets and no placed asset pins. */
function drawing(angled:boolean,intensity=.985):VectorMap{
  return {version:1,mode:"exterior",seed:angled?465:282,
    context:{region:"russia",era:"modern",density:0,walkLeftDemand:1,walkRightDemand:1},
    features:[
      {id:"Town",kind:"area",role:"settlement",points:[pt(0,0),pt(250,0),pt(250,220),pt(0,220)]},
      {id:"District-green",kind:"area",role:"field",context:{parkPaths:intensity,cultivation:0},
        points:angled?[pt(35,39),pt(105,39),pt(105,60.1),pt(35,90.4)]:[pt(38,39),pt(102,39),pt(106,81.4),pt(40,81)]},
      {id:"Town-square-street",kind:"line",role:"road",width:10,points:[pt(19,33),pt(118,33)]},
      {id:"District-street",kind:"line",role:"road",width:angled?10:12,
        points:angled?[pt(24,101),pt(119,60)]:[pt(19,88),pt(119,88)]},
    ]};
}
const room=(i:Instance)=>i.id.includes(tag);
const spine=(i:Instance)=>i.source==="District-green"&&i.params?.layout==="park-spine";
const identity=(i:Instance)=>[i.id,i.at,i.yaw,i.meshes,i.params];
type Mesh=Instance["meshes"][number];

/** @param i - Actual emitted actor. @param m - Indexed model. @param n - Position vertex ID.
 * @returns A real world point in the same frame as collision and render. */
function position(i:Instance,m:Mesh,n:number){
  const x=Number(m.positions[3*n]),z=Number(m.positions[3*n+2]),s=Math.sin(i.yaw),c=Math.cos(i.yaw);
  return {x:i.at.x+c*x+s*z,z:i.at.z-s*x+c*z,y:i.at.y+Number(m.positions[3*n+1])};
}

it("installs two structurally different park programmes, with actual continuous foot access at every LOD",async()=>{
  let contacts=0;
  for(const angled of [false,true]){
    const map=drawing(angled), district=openVectorGeneration(map), original=openVectorGeneration(drawing(angled,.94));
    let same:unknown;
    for(const lod of [2,1,0] as const){
      const packet=await district.page({page,lod}), before=await original.page({page,lod});
      expect(packet.issues).toEqual([]);expect(before.issues).toEqual([]);
      const path=packet.instances.find(spine),old=before.instances.find(spine);
      if(!path||!old)throw Error("Expected native spine");
      expect(identity(path)).toEqual(identity(old));
      expect(packet.instances.filter(i=>i.classId==="road").map(identity))
        .toEqual(before.instances.filter(i=>i.classId==="road").map(identity));
      const group=packet.instances.filter(room), coupling=group.find(i=>i.params?.layout==="park-room-mouth");
      const strip=coupling?.meshes[0], floor=path.meshes[0];
      const entry=group.find(i=>i.id.endsWith(tag+"cross-walk"));
      if(!coupling||!strip||!floor||!entry)throw Error("No certified park entrance");
      expect(group.length).toBe(angled?11:12);
      expect(group.filter(i=>i.classId==="bench").length).toBe(angled?2:3);
      expect(group.filter(i=>i.classId==="litter-bin")).toHaveLength(2);
      expect(group.some(i=>i.classId==="road"||i.classId==="car")).toBe(false);
      const modules=new Set(group.map(i=>i.classId));
      for(const k of angled?["sandpit","play-slide","climbing-frame"]:["basketball-hoop","cycle-rack","park-table"])
        expect(modules.has(k)).toBe(true);
      if(!angled){
        const sports=group.find(i=>i.id.endsWith("ball-floor"))!;
        expect(Number(sports.params?.depth)).toBeGreaterThan(9);
        expect(sports.meshes.some(m=>m.part==="park-room-training-lines"&&m.indices.length>=66)).toBe(true);
      }
      const actual:ReturnType<typeof position>[]=[];
      for(let j=0;j<25;j++)for(const k of [0,1])actual.push(position(path,floor,j*6+k));
      const source=JSON.parse(String(coupling.params?.lip)) as unknown[];
      expect(source.length).toBe(3);
      for(let n=0;n<source.length;n++){
        const at=position(coupling,strip,2*n);
        // The entire near edge is the original path's *actual* polyline,
        // not an approximation by a straight slab or by bounding boxes.
        expect(actual.some(q=>Math.hypot(q.x-at.x,q.y-at.y,q.z-at.z)<.0004)).toBe(true);
      }
      const read=new SurfaceGrid(packet.bounds);
      for(const f of [path,...group.filter(i=>i.classId==="public-paving")])for(const m of f.meshes)
        if(m.material==="park-path"||m.material==="paving")Array.from(read.add(f,m));
      for(let n=0;n<source.length-1;n++){
        const lo=position(coupling,strip,n*2),hi=position(coupling,strip,n*2+2);
        const a=position(coupling,strip,n*2+1),b=position(coupling,strip,n*2+3);
        for(const s of [.21,.5,.79]){
          let prev=0;
          const u={x:lo.x+(hi.x-lo.x)*s,z:lo.z+(hi.z-lo.z)*s};
          const v={x:a.x+(b.x-a.x)*s,z:a.z+(b.z-a.z)*s};
          for(let step=1;step<=20;step++){
            const t=step/20, p=read.sample(u.x+(v.x-u.x)*t,u.z+(v.z-u.z)*t);
            if(!p)throw Error("Native approach at "+t+" has no floor");
            expect(p.kind).toBe("walk");
            if(prev)expect(Math.abs(p.y-prev)).toBeLessThan(.02);
            prev=p.y;++contacts;
          }
          // Step a few centimetres past the lip onto the separately
          // installed transverse chamber walk. The end has no level jump.
          const p=read.sample(v.x+(v.x-u.x)*.03,v.z+(v.z-u.z)*.03);
          expect(p?.kind).toBe("walk");expect(p?.y).toBeCloseTo(5.23,3);
        }
      }
      for(const f of group.filter(i=>i.classId!=="public-paving")){
        let check=0;
        for(const m of f.meshes)for(const k of new Set(m.indices)){
          const v=position(f,m,k);
          if(Math.abs(v.y-f.at.y)>.025)continue;
          expect(read.sample(v.x,v.z)?.y).toBeCloseTo(f.at.y,3);check++;
        }
        expect(check).toBeGreaterThan(2);
      }
      const tiles=group.map(i=>[i.id,i.at,i.yaw,i.params?.width,i.params?.depth]);
      if(same)expect(tiles).toEqual(same);else same=tiles;
      const stamp={page,lod,epoch:1,revision:1};
      expect(packetBytes(readPacket({result:packet,stamp,elapsedMs:0},stamp))).toBeLessThan(LIMITS.pageBytes);
    }
  }
  expect(contacts).toBe(720);
},45_000);

it("keeps an ordinary equipped park, including its old bench recesses, at moderate path intensity",async()=>{
  const normal=await openVectorGeneration(drawing(true,.94)).page({page,lod:1});
  expect(normal.issues).toEqual([]);
  expect(normal.instances.some(spine)).toBe(true);
  expect(normal.instances.some(i=>i.id.includes(":rest:"))).toBe(true);
  expect(normal.instances.some(room)).toBe(false);
},18_000);

it("keeps the entire older public path when the family kit is refused even at Near LOD",async()=>{
  const {prepared,issues}=prepareMap(drawing(true));
  if(!prepared||issues.length)throw Error("Invalid drawing");
  const context=prepared;
  const source=(bounds:Bounds)=>{
    const map=prepared.featuresFor(bounds),surface=surfaceFor(map);
    return {bounds,map,surface,reservations:caveReservations(map,surface),
      ...(context.protectedLand&&{protectedLand:context.protectedLand}),
      ...(context.landUseOverlap&&{landUseOverlap:context.landUseOverlap}),
      ...(context.landUseCovers&&{landUseCovers:context.landUseCovers})};
  };
  const s=source(pageBounds(page)), resolve=createResolver(routeProviders,{domain:"exterior"});
  const run=(r:Resolve)=>buildUrban({...s,page,lod:1,contextAt:prepared.contextAt,resolve:r,
    surveyAt:p=>source(pageBounds(owner(p))),transitAt:source},s.surface);
  const a=await run(resolve);let refusals=0;
  expect(a.issues).toEqual([]);
  expect(a.instances.some(i=>i.id.endsWith(tag+"slide"))).toBe(true);
  const b=await run(async r=>{
    if(r.id.endsWith(tag+"slide")&&r.lod===0){
      ++refusals;return {issue:{code:"unsupported",source:r.id,message:"An installed slide is not available."}};
    }
    return resolve(r);
  });
  expect(b.issues).toEqual([]);expect(refusals).toBe(1);
  expect(b.instances).toEqual(a.instances.filter(i=>!room(i)));
  expect(b.reservations.some(r=>r.id.includes(":room:"))).toBe(false);
},25_000);

it("never takes a separately painted housing block to complete a public sports destination",async()=>{
  const map=drawing(false),quarter={id:"Authored-housing",kind:"area",role:"context",priority:2,
    context:{landUse:"residential"},points:[pt(46.6,41),pt(107,41),pt(107,81),pt(46.6,81)]} as const;
  const branded=await openVectorGeneration({...map,features:[...map.features,quarter]}).page({page,lod:1});
  expect(branded.issues).toEqual([]);
  expect(branded.instances.some(spine)).toBe(true);
  expect(branded.instances.some(room)).toBe(false);
},15_000);
