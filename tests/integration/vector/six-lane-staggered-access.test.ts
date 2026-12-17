import { strict as check } from "node:assert";
import { it } from "vitest";
import { openVectorGeneration, owner, pageBounds, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { directTraffic, projectStreet, streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { checkRoadJoin } from "@scenurgy/routes-pack/roadway";
import type { Point, RoutePort } from "@scenurgy/routes-pack/core";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
// eslint-disable-next-line no-restricted-imports -- use the worker's own signed survey and physical transform.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
// eslint-disable-next-line no-restricted-imports -- compare native sockets with the independent authored axes.
import { offset, relative } from "../../../asset-packs/generation/urban/metric";

const sample = russiaWorldExamples.find(x => x.name.endsWith("Staggered market junctions"));
if (!sample) throw Error("Missing directly editable mixed district scene");
const base = sample.map;
const cases = [
  { seed:36107, gap:33.85, yaw:Math.PI/2, at:{x:0,z:18} },
  { seed:30691, gap:33.78, yaw:1.88, at:{x:-128,z:-41} },
];
type Case = typeof cases[number];
type Mode = "ordinary" | "same-side" | "american" | "insufficient";
const major = "Market-avenue", feederS = "South-market-feed", feederN = "North-workshop-feed";
const misses = "No physical room between road junctions";
const station = (w:Case,x:number,z:number) => offset(w.at,w.yaw,x,z);
const near = (a:XZ,b:XZ) => Math.hypot(a.x-b.x,a.z-b.z)<.007;

/** @param w - Authored corridor origin, directed bearing and mouth spacing.
 * @param mode - Keep the existing contrasting districts, or exercise an
 * independent same-side, geographic or minimum-space refusal.
 * @returns The existing city-editor example with two real local feeders on
 * a 24 m boulevard. No generator settings or native stock are substituted. */
function drawing(w:Case, mode:Mode = "ordinary"):VectorMap {
  const gap = mode === "insufficient" ? 33.25 : w.gap;
  const q = (x:number,z:number) => station(w,x,z);
  return {...base,seed:w.seed,context:{...base.context,density:mode==="ordinary"?.66:0,
    urbanSpread:0,urbanRelief:0,urbanDetail:.61,...(mode==="american"&&{region:"american" as const})},
  features:base.features.map(f=>{
    if(f.kind==="area") return {...f,points:f.points.map(({x,z})=>({
      x:x+w.at.x+(f.role==="context"?78:0),z:z+w.at.z,
    }))};
    if(f.id===major) return {...f,width:24,points:[q(0,-195),q(0,-gap/2),q(0,gap/2),q(0,195)]};
    if(f.id===feederS) return {...f,points:[q(85,-gap/2),q(0,-gap/2)]};
    if(f.id===feederN) return {...f,points:[q(0,gap/2),q(mode==="same-side"?95:-95,gap/2)]};
    return f;
  })};
}

/** @param map - The complete signed drawing. @returns Its native, neighbour-
 * aware planner and immutable effective context, with the original river guard. */
function survey(map:VectorMap) {
  const {prepared,issues}=prepareMap(map);
  check(prepared,JSON.stringify(issues));
  const tile=(bounds:ReturnType<typeof pageBounds>)=>{
    const map=prepared.featuresFor(bounds),surface=surfaceFor(map);
    return {map,surface,bounds,reservations:caveReservations(map,surface)};
  };
  return {context:prepared.contextAt,inspect:(page:XZ)=>{
    const {surface,...input}=tile(pageBounds(page));
    return streets({...input,contextAt:prepared.contextAt,
      surveyAt:p=>tile(pageBounds(owner(p))),transitAt:tile,
      ...(prepared.protectedLand&&{protectedLand:prepared.protectedLand}),
      ...(prepared.landUseCovers&&{landUseCovers:prepared.landUseCovers})},surface);
  }};
}

/** @param r - Native fragment and transform. @param v - Its exact local
 * contact positions and directions. @returns World-space ports at the
 * unchanged grade, suitable for the normal seam verifier. */
function worldPorts(r:RoadPiece,v:readonly RoutePort[]) {
  const c=Math.cos(r.yaw),s=Math.sin(r.yaw);
  const rotate=([x,y,z]:Point):Point=>[x*c+z*s,y,z*c-x*s];
  return v.map(p=>{
    const [x,y,z]=rotate(p.center);
    return {...p,center:[r.at.x+x,r.at.y+y,r.at.z+z] as Point,
      forward:rotate(p.forward),right:rotate(p.right),up:rotate(p.up)};
  });
}

it.each(cases)("preserves all six native through lanes between opposing local feeders on $seed",async w=>{
  const map=drawing(w), first=survey(map), reversed=survey({...map,features:[...map.features].reverse()});
  const west=owner(station(w,0,-w.gap/2)), east=owner(station(w,0,w.gap/2));
  check.notDeepEqual(west,east);
  const left=first.inspect(west), right=first.inspect(east);
  check.deepEqual(left.issues,[]);check.deepEqual(right.issues,[]);
  const eligible=(r:RoadPiece)=>r.classId==="road"&&r.source===major&&near(r.at,w.at);
  const middle=left.pieces.find(eligible);
  check(middle,"The admitted six-lane divider needs an actual short asphalt span");
  check.deepEqual(right.pieces.find(eligible),middle);
  check.deepEqual(reversed.inspect(east).pieces.find(eligible),middle);
  const ends = [-1,1].map(side=>{
    const expected=station(w,0,side*w.gap/2);
    const h=left.pieces.find(r=>r.classId==="junction"&&near(r.at,expected));
    check(h,JSON.stringify({seed:w.seed,expected,hubs:left.pieces.filter(r=>r.classId==="junction").map(r=>r.at)}));
    check.deepEqual(right.pieces.find(r=>r.id===h.id),h);
    check.deepEqual(reversed.inspect(east).pieces.find(r=>r.id===h.id),h);
    check.deepEqual(h.route.links.map(l=>l.width).sort((a,b)=>a-b),[10.6,24,24]);
    return h;
  });
  const [a,b]=middle.route.nodes;
  check(a&&b&&b.z-a.z>=2.02499&&b.z-a.z<=2.02501);
  for(const node of [a,b]) {
    const p=offset(middle.at,middle.yaw,node.x,node.z);
    check(Math.abs(relative(w.at,w.yaw,p).x)<.007);
  }
  const scene=openVectorGeneration(map), r=relative(w.at,w.yaw,middle.at);
  check(Math.abs(r.z)<.007);
  const y=5.08, walkY=5.23;
  for(const lod of [1,0,2] as const){
    const mid=worldPorts(middle,projectStreet(middle.route,first.context(middle.at),lod).ports);
    for(const [index,hub] of ends.entries()){
      const c=first.context(hub.at), native=directTraffic(hub,c)?.route??hub.route;
      const all=worldPorts(hub,projectStreet(native,c,lod).ports);
      const src=mid.filter(s=>(index===0?-1:1)*relative(w.at,w.yaw,{x:s.center[0],z:s.center[2]}).z>0);
      check.deepEqual(src.map(v=>v.surface).sort(),["road","walk","walk"]);
      const dst=src.map(s=>{
        const v=all.find(p=>p.surface===s.surface&&Math.hypot(p.center[0]-s.center[0],p.center[1]-s.center[1],p.center[2]-s.center[2])<.001);
        check(v);
        if(s.surface==="road") {
          check.equal(v.profile?.lanes,6);check.equal(s.width,20);
        }
        return v;
      });
      check(checkRoadJoin(src,dst).ok);
    }
    const zone={min:{x:w.at.x-80,z:w.at.z-80},max:{x:w.at.x+80,z:w.at.z+80}};
    const ground=new SurfaceGrid(zone);
    const region:XZ[]=[west,east,owner(middle.at)];
    // A branch crosses a second signed axis in the editable example. Load
    // its actual owner instead of deciding turn validity from hub crop alone.
    for(const arm of [...left.pieces,...right.pieces]) {
      if(arm.classId==="road"&&(arm.source===feederS||arm.source===feederN))region.push(owner(arm.at));
    }
    const instances=new Map<string,(Awaited<ReturnType<typeof scene.page>>)["instances"][number]>();
    for(const page of new Map<string,XZ>(region.map(p=>[JSON.stringify(p),p])).values()) {
      const result=await scene.page({page,lod});
      check.deepEqual(result.issues,[],JSON.stringify({seed:w.seed,lod,page,issues:result.issues}));
      for(const row of result.instances)if(row.classId==="road"||row.classId==="junction")instances.set(row.id,row);
    }
    check(instances.has(middle.id)&&ends.every(h=>instances.has(h.id)));
    for(const i of instances.values())for(const mesh of i.meshes)Array.from(ground.add(i,mesh));
    const bearing=(p:XZ,kind:"walk"|"road",height:number)=>{
      const touch=ground.sample(p.x,p.z,height);
      check(touch?.kind===kind&&Math.abs(touch.y-height)<.005,JSON.stringify({w,lod,p,kind,touch}));
    };
    // Twelve independent tyre tracks cross both real surfaces, their foot
    // contacts and the page boundary. An overlapping ground plane cannot pass.
    const count=Math.ceil((w.gap+18)/.12);
    for(let i=0;i<=count;i++){
      const s=-w.gap/2-9+(w.gap+18)*i/count;
      for(const bank of [-1,1])for(const lane of [1.625,4.875,8.125])for(const wheel of [-.72,.72])
        bearing(station(w,bank*lane+wheel,s),"road",y);
    }
    for(const bank of [-1,1]) {
      let previous=walkY;
      for(let j=0;j<=64;j++) {
        const s=-1.45+2.9*j/64,p=station(w,bank*10.94,s);
        const touch=ground.sample(p.x,p.z,walkY);
        // The middle stays level. At either mouth the existing raised-to-
        // lowered zebra cheek legitimately changes y, not support type.
        check(touch?.kind==="walk"&&touch.y>=5.146&&touch.y<=5.234&&
          (j===0||Math.abs(touch.y-previous)<.026),JSON.stringify({seed:w.seed,lod,p,s,touch,previous}));
        if(Math.abs(s)<.99)check(Math.abs(touch.y-walkY)<.005);
        previous=touch.y;
      }
    }
    // The branch near each signed T still has an ordinary sweep to either
    // direction, rather than a new straight extended road across the hub.
    for(const side of [-1,1])for(const turn of [-1,1])for(let j=0;j<=56;j++){
      const t=j/56,u=1-t, s=side*w.gap/2, bank=-side;
      const p=station(w,u*u*bank*20+t*t*turn*1.625,s+u*u*bank*1.6+t*t*turn*22);
      const heading=w.yaw+Math.atan2(-u*bank*20+t*turn*1.625,-u*bank*1.6+t*turn*22);
      for(const wheel of [-.70,.70])bearing(offset(p,heading,wheel,0),"road",y);
    }
  }
},60000);

it("retains the explicit short-span diagnostic on the same side, outside Russia, and without room",()=>{
  const w=cases[0];check(w);
  for(const mode of ["same-side","american","insufficient"] as const){
    const {pieces,issues}=survey(drawing(w,mode)).inspect(owner(w.at));
    check(issues.some(i=>i.source===major&&i.message.includes(misses)),mode);
    check(!pieces.some(r=>r.classId==="road"&&r.source===major&&near(r.at,w.at)),mode);
    const local:RoadPiece[]=pieces.filter(h=>h.classId==="junction"&&Math.hypot(h.at.x-w.at.x,h.at.z-w.at.z)<19);
    check.equal(local.length,2,mode);
    check(local.every(h=>h.route.nodes.slice(1).every(n=>Math.abs(Math.hypot(n.x,n.z)-16.1)<.001)),mode);
  }
});
