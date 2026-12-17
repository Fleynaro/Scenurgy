import { strict as assert } from "node:assert";
import { it } from "vitest";
import {
  openVectorGeneration, owner, pageBounds, type Context, type Instance, type Line, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { corners, offset } from "../../../asset-packs/generation/urban/metric";
import { precinctBoundary } from "../../../asset-packs/generation/urban/venue-access";
import { stadiumObligations } from "../../../asset-packs/generation/urban/venue-siting";

/** Paint in a real building or walk frame; arbitrary world-axis rectangles
 * would not demonstrate a priority change through the signed plate.
 * @param at - Source frame origin. @param yaw - Its native heading.
 * @param edges - Two X stations and two Z stations, in metres.
 * @returns The resulting world-space polygon.
 */
function overlay(at: XZ, yaw: number, [l,r,n,f]: readonly [number,number,number,number]) {
  return [offset(at,yaw,l,n),offset(at,yaw,r,n),offset(at,yaw,r,f),offset(at,yaw,l,f)];
}

/** @param map - Editable reference. @param id - Stable editor source.
 * @param points - Full outline in world metres. @param priority - Overlay precedence.
 * @param context - Only the axis the user edited.
 * @returns A new revision without rewiring existing author features.
 */
function paint(map: VectorMap, id: string, points: readonly XZ[], priority: number, context: Context) {
  return {...map, features:[...map.features,
    {kind:"area", role:"context", id, points, priority, context} as const]};
}

/** @param map - Exact authored map accepted by the editor.
 * @returns Its actual polygon overlap and native nomination functions' input.
 */
function prepared(map: VectorMap) {
  const r=prepareMap(map);
  assert.deepEqual(r.issues,[]);
  assert.ok(r.prepared);
  return r.prepared;
}

/** @param i - Native asset from a committed observer.
 * @returns Stable position, recipe and native mesh complexity, not just id.
 */
function stock(i: Instance) {
  return {id:i.id,at:i.at,yaw:i.yaw,providerId:i.providerId,params:i.params,
    indices:i.meshes.map(m=>m.indices.length)};
}

it("keeps a mixed-city civic site whole at an edited working boundary", async()=>{
  const map=russiaWorldExamples.find(e=>e.map.seed===30691)?.map;
  assert.ok(map);
  const page={x:-1,z:-1};
  const view=async(m:VectorMap,lod:0|1|2)=>{
    const r=await openVectorGeneration(m).page({page,lod});
    assert.deepEqual(r.issues,[]);
    return r.instances;
  };
  const base=await view(map,1);
  const court=base.find(i=>i.id.endsWith(":civic-square:court"));
  assert.ok(court && court.meshes.some(m=>m.indices.length>0));
  assert.ok(Number(court.params?.width)>20 && Number(court.params?.depth)>20);
  const prefix=court.id.slice(0,-"court".length);
  const group=(items:readonly Instance[])=>items.filter(i=>i.id.startsWith(prefix));
  const neighbours=(items:readonly Instance[])=>items.filter(i=>i.classId==="road"||
    i.classId==="junction"||i.params?.purpose==="shop").map(stock);
  assert.ok(group(base).some(i=>i.id===prefix+"hall"&&i.params?.upperUse==="civic"));

  const cut=overlay(court.at,court.yaw,[1.55,10.55,-5.7,8.35]);
  for(const [landUse,lod] of [["industrial",1],["service",2]] as const){
    const mapCut=paint(map,"Work-block-edge",cut,18,{landUse});
    const edited=prepared(mapCut);
    assert.notEqual(edited.contextAt(court.at).landUse,landUse);
    assert.equal(edited.landUseOverlap?.(corners(court.at,court.yaw,23.5,23.25),[landUse]),true);
    const result=await view(mapCut,lod);
    assert.deepEqual(group(result),[]);
    if(lod===1) assert.deepEqual(neighbours(result),neighbours(base));
  }

  // This working district closes on the east boundary but lies beyond
  // the far edge of the original civic lease, not over its centre.
  const neighboursOnly=overlay(court.at,court.yaw,[17.3,19.6,-4,5]);
  const adjacent=paint(map,"Nearby-industry",neighboursOnly,18,{landUse:"industrial"});
  assert.deepEqual(group(await view(adjacent,1)).map(stock),group(base).map(stock));
  const overlap=paint(map,"Work-block-edge",cut,18,{landUse:"industrial"});
  const neutral=paint(overlap,"Explicit-civic-pocket",overlay(court.at,court.yaw,[1.45,10.65,-5.8,8.45]),19,{landUse:"mixed"});
  assert.deepEqual(group(await view(neutral,1)).map(stock),group(base).map(stock));
},40_000);

/** @param drawing - Unchanged submitted road in one editable world revision.
 * @param line - The director's straight collector, measured between its ends.
 * @returns Heights at every 1.4 m of the signed centerline and at five
 * transverse stations on eight distinct blocks. Native junctions are allowed
 * to renumber the emitted road pieces, never to interrupt the carriageway.
 */
async function collector(drawing:VectorMap,line:Line) {
  const [a,b]=line.points;
  assert.ok(a&&b&&line.points.length===2);
  const length=Math.hypot(b.x-a.x,b.z-a.z);
  assert.ok(length>500);
  const buckets=new Map<string,{page:XZ, probes:{id:number,at:XZ}[]}>();
  let next=0;
  const spot=(t:number,lateral:number)=>{
    const at={
      x:a.x+(b.x-a.x)*t+(b.z-a.z)*lateral/length,
      z:a.z+(b.z-a.z)*t-(b.x-a.x)*lateral/length,
    };
    const page=owner(at), key=String(page.x)+":"+String(page.z);
    const group=buckets.get(key)??{page,probes:[]};
    group.probes.push({id:next++,at});buckets.set(key,group);
  };
  // Include every page and each owner seam; the last 45 cm at either
  // end belongs to the terminal cap instead of the usable traffic strip.
  const steps=Math.ceil(length/1.4);
  for(let i=0;i<=steps;i++)spot((.45+(length-.9)*i/steps)/length,0);
  for(const t of [.06,.15,.28,.37,.47,.61,.75,.89])
    for(const lateral of [-4.3,-2.2,0,2.2,4.3])spot(t,lateral);
  const session=openVectorGeneration(drawing), heights:number[]=[];
  for(const {page,probes} of buckets.values()){
    const r=await session.page({page,lod:1});
    assert.deepEqual(r.issues,[]);
    const grid=new SurfaceGrid(pageBounds(page));
    const track=(instances:readonly Instance[])=>{
      for(const item of instances) {
        if(item.classId!=="junction" && !(item.classId==="road" && item.source===line.id))continue;
        for(const mesh of item.meshes)for(const _chunk of grid.add(item,mesh)) { /* collect native triangles */ }
      }
    };
    track(r.instances);
    // At the page seam, a signed owner may have sent this whole piece
    // from its own packet. Fill only legitimate producer dependencies.
    const missing=()=>probes.some(p=>grid.sample(p.at.x,p.at.z,5.08)?.kind!=="road");
    if(missing()){
      for(const dep of r.dependencies){
        const neighbour=await session.page({page:dep,lod:1});
        assert.deepEqual(neighbour.issues,[]);
        track(neighbour.instances);
        if(!missing())break;
      }
    }
    for(const p of probes){
      const support=grid.sample(p.at.x,p.at.z,5.08);
      assert.ok(support?.kind==="road"&&Math.abs(support.y-5.08)<=.09,
        "Signed collector breaks at "+JSON.stringify({at:p.at,support}));
      heights[p.id]=support.y;
    }
  }
  assert.equal(heights.length,next);
  return heights;
}

it("surveys wide and compact stadium access independently and retains a director pin", async()=>{
  const map=russiaWorldExamples.find(e=>e.name.endsWith("District sports square"))?.map;
  assert.ok(map);
  const nomination=stadiumObligations(prepared(map)).find(p=>p.approach?.precinct);
  assert.ok(nomination?.approach?.precinct && nomination.points[0]);
  const road=nomination.approach.stadiumStreet;
  assert.ok(road);
  const {at,yaw}=nomination.approach;
  const where=nomination.points[0];
  const sitePage=owner(where);
  const line=map.features.find((f):f is Line=>f.kind==="line"&&f.id===road.id);
  assert.ok(line);
  const original=await openVectorGeneration(map).page({page:sitePage,lod:1});
  assert.deepEqual(original.issues,[]);
  const venue=original.instances.find(i=>i.id===nomination.id);
  assert.ok(venue?.meshes.some(m=>m.indices.length>0));
  const originalGate=original.instances.find(i=>i.id===nomination.id+":service");
  assert.ok(originalGate&&originalGate.params?.publicMouth===12);

  // The broad crossing enters the 4 m central throat; the shoulder
  // painting starts past 2 m and forbids only the wide mouth at this bank.
  const overlap=overlay(at,yaw,[.53,5.4,2.75,5.65]);
  const wing=overlay(at,yaw,[2.3,4.8,2.75,5.65]);

  for(const points of [overlap,wing]){
    const edit=paint(map,"Service-at-precinct-mouth",points,18,{landUse:"service"});
    const plan=prepared(edit);
    assert.equal(plan.landUseOverlap?.(precinctBoundary(nomination.approach),["service"]),true);
    const candidates=stadiumObligations(plan);
    assert.ok(candidates.every(c=>{
      if(!c.approach)return false;
      const a=c.approach;
      const lease=a.precinct?precinctBoundary(a):corners(a.at,a.yaw,a.width,a.depth);
      return plan.landUseOverlap?.(lease,["service"])===false;
    }));
    assert.deepEqual(edit.features.find(f=>f.id===line.id),line);
    const s=openVectorGeneration(edit);
    const r=await s.page({page:sitePage,lod:1});
    assert.deepEqual(r.issues,[]);
    assert.ok(!r.instances.some(i=>i.id===originalGate.id&&i.at.x===at.x&&i.at.z===at.z&&i.params?.publicMouth===12));

  }

  const reference=await collector(map,line);
  const resulting=await collector(paint(map,"Service-at-precinct-mouth",overlap,18,{landUse:"service"}),line);
  assert.equal(resulting.length,reference.length);
  const changedHeight=resulting.findIndex((y,i)=>Math.abs(y-(reference[i]??Infinity))>.025);
  assert.equal(changedHeight,-1, "Categorical paint changed the signed road height at sample "+changedHeight);

  // A real manually placed bowl must not be removed or resited by the
  // automatic-only compatibility gate, even when its pivot is painted.
  const pinArea=paint(map,"Industrial-next-to-authored-stadium",
    overlay(where,yaw,[-4,4,-4,4]),18,{landUse:"industrial"});
  const pinned:VectorMap={...pinArea,features:[...pinArea.features,{
    id:"Director-stadium",kind:"point",role:"object",at:where,need:nomination.need,
  }]};
  // Authoring publishes millimetre coordinates; an inferred float station
  // is not the canonical explicit editor pin, even when both look identical.
  const pin=prepared(pinned).obligations.find(o=>o.source==="Director-stadium")?.points[0];
  assert.ok(pin,"The submitted manual stadium must survive preparation");
  const pinnedResult=await openVectorGeneration(pinned).page({page:owner(pin),lod:1});
  assert.deepEqual(pinnedResult.issues,[]);
  const placed=pinnedResult.instances.find(i=>i.source==="Director-stadium");
  assert.ok(placed?.providerId==="buildings.stadium"&&placed.meshes.some(m=>m.indices.length>0),"The prepared Director stadium must emit real geometry");
  assert.deepEqual({x:placed.at.x,z:placed.at.z},pin,"The entered manual stadium must not move off its canonical source pin");
},40_000);
