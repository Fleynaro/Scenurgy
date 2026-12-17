import { expect, it } from "vitest";
import { openVectorGeneration, owner, pageBounds, type Instance, type XZ } from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { directTraffic, projectStreet, streets, type RoadPiece } from "@scenurgy/generation-pack/urban";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { allocate } from "../../../asset-packs/generation/urban/projection";

const cases = [
  ["Seeded market town",101,{x:1,z:1},"232847809:210949179"],
  ["Seeded long avenue",138,{x:1,z:-1},"198131336:-63815248"],
] as const;
const marked = (item: Instance) => item.meshes.some(m=>m.surfaces?.some(s=>s.part.includes(".priority-table.plateau")));
/** @param r - The original road plan actor. @param p - One original socket.
 * @returns The retained project's world coordinate, not an authored road chord. */
const transform=(r:RoadPiece,p:XZ)=>({
  x:r.at.x+p.x*Math.cos(r.yaw)+p.z*Math.sin(r.yaw),
  z:r.at.z-p.x*Math.sin(r.yaw)+p.z*Math.cos(r.yaw),
});
const distance=(p:XZ,q:XZ)=>Math.hypot(p.x-q.x,p.z-q.z);

/** @param meshes - Packed drawing buffers. @param link - Existing native arm.
 * @returns Real indexed triangle geometry for the signed arm, independent of
 * material batching indices changing because a different arm lost its zebra. */
function armTriangles(meshes:Instance["meshes"],link:number) {
  const prefix="network.link.e"+link+".";
  return meshes.flatMap(m=>(m.surfaces??[]).flatMap(s=>{
    if(!s.part.startsWith(prefix)) return [];
    return [[m.material,s.part,Array.from(m.indices.subarray(s.firstIndex,s.firstIndex+s.indexCount),i=>
       Array.from(m.positions.subarray(i*3,i*3+3)))]];
  }));
}

for(const [name,seed,page,address] of cases)
  it("keeps original collector arms and emits a real two-sided raised crossing in "+seed,async()=>{
    const editor=russiaWorldExamples.find(e=>e.name.endsWith(name));
    if(!editor || editor.map.seed!==seed) throw Error("Missing editable witness");
    const prepared=prepareMap(editor.map).prepared;
    if(!prepared) throw Error("Map was not admitted");
    const view=prepared.forPage(page), surface=surfaceFor(view);
    const plan=streets({ map:view,bounds:pageBounds(page),contextAt:prepared.contextAt,
      reservations:caveReservations(view,surface) },surface);
    const hub=plan.pieces.find(p=>p.id===JSON.stringify(["streets","hub",address]));
    if(!hub) throw Error("Missing exact old T");
    const feeder=hub.route.links.findIndex(l=>l.width===8.8), branch=hub.route.links[feeder];
    if(!branch) throw Error("Missing original 8.8m feeder");
    const node=hub.route.nodes[branch.to];
    if(!node) throw Error("Missing original feeder socket");
    const socket=transform(hub,node);
    const road=plan.pieces.find(r=>r.classId==="road" && r.route.links.length===1 &&
      r.route.links[0]?.width===8.8&&r.route.nodes.some(n=>distance(transform(r,n),socket)<0.0002));
    if(!road) throw Error("Missing retained minor carrier");
    expect(owner(road.at)).toEqual(page);
    const l=road.route.links[0]!, all=road.route.nodes;
    const first=transform(road,all[l.from]!), last=transform(road,all[l.to]!);
    const atStart=distance(first,socket)<0.0002;
    const end=atStart ? "start" : "end";
    const tip=atStart ? first : last, far=atStart ? last : first;
    const len=distance(tip,far), dz=(far.z-tip.z)/len, dx=(far.x-tip.x)/len;
    const stockTraffic=directTraffic(hub,prepared.contextAt(hub.at));
    if(!stockTraffic?.route.links[feeder]?.crossing) throw Error("Missing old active crossing");
    // The real ordinary residential road has no divider. The separate
    // raised zebra still has to exist on the tested native mesh before
    // the world transaction can replace the old junction crossing.
    const streetStyle=prepared.contextAt(road.at);
    const baseMesh=projectStreet(road.route,streetStyle,1);
    expect(baseMesh.meshes.some(m=>m.surfaces?.some(s=>s.part.includes(".median.")))).toBe(false);
    const tableMesh=projectStreet({...road.route,priorityTable:end},streetStyle,1);
    expect(tableMesh.meshes.some(m=>m.surfaces?.some(s=>
      s.part.includes(".priority-table.crossing.stripe.") && s.indexCount>0))).toBe(true);
    const drive=openVectorGeneration(editor.map);
    for (const lod of [0,1,2] as const) {
      const packet=await drive.page({page,lod});
      expect(packet.issues).toEqual([]);
      const found=packet.instances.find(p=>p.id===road.id);
      const old=packet.instances.find(p=>p.id===hub.id);
      if(!found||!old) throw Error("Missing real production hub/feeder");
      expect(marked(found)).toBe(true);
      expect(old.meshes.some(m=>m.surfaces?.some(s=>
        s.part.startsWith("network.link.e"+feeder+".crossing.")))).toBe(false);
      const ctx=old.context??prepared.contextAt(hub.at), roadCtx=found.context??prepared.contextAt(road.at);
      const originalHub=projectStreet(stockTraffic.route,ctx,lod);
      for(const i of hub.route.links.keys()) if(i!==feeder) {
        expect(armTriangles(old.meshes,i)).toEqual(armTriangles(originalHub.meshes,i));
      }
      const ordinary=projectStreet(road.route,roadCtx,lod);
      const revised=projectStreet({...road.route,priorityTable:end},roadCtx,lod);
      expect(revised.ports).toEqual(ordinary.ports);
      const section=allocate(l,roadCtx);
      const left=atStart?section.walkLeft??0:section.walkRight??0;
      const right=atStart?section.walkRight??0:section.walkLeft??0;
      const shift=(left-right)*0.5, half=section.laneWidth+section.shoulder;
      const point=(x:number,s:number)=>({x:tip.x+dx*s+dz*x,z:tip.z+dz*s-dx*x});
      const p=point(0,4.3);
      const lo={x:Math.floor((p.x-33)/8)*8,z:Math.floor((p.z-33)/8)*8};
      const grid=new SurfaceGrid({min:lo,max:{x:lo.x+72,z:lo.z+72}});
      for(const actor of [found,old])for(const m of actor.meshes)Array.from(grid.add(actor,m));
      const y=found.at.y;
      let gaps=0, crests=0, breaks=0;
      for (const side of [-1,1]) for(const tyre of [-.81,.81]) for(const back of [false,true]) {
        let prev=y;
        for(let i=0;i<=86;i++){
          const s=(back ? 86-i : i)/10;
          const t=point(shift+side*section.laneWidth/2+tyre,s);
          const hit=grid.sample(t.x,t.z,prev);
          if(!hit||hit.kind!=="road") {gaps++;continue;}
          if(Math.abs(hit.y-prev)>.009) breaks++;
          if(s>3.32&&s<5.27&&Math.abs(hit.y-y-0.15)<.001) crests++;
          prev=hit.y;
        }
      }
      expect([gaps,breaks,crests]).toEqual([0,0,152]);
      for(let s=3.55;s<5.12;s+=.25) {
        for(let x=-half-1.18;x<=half+1.18;x+=.17) {
          const t=point(x+shift,s);
          const hit=grid.sample(t.x,t.z);
          expect(Math.abs((hit?.y??-1)-y-.15)).toBeLessThan(.002);
        }
      }
      // The two actual welded socket halves still carry all ordinary road
      // and bank tracks in the same world frame, not another road underneath.
      for(const s of [-.22,-.06,.06,.22])for(const x of [0,-.95,.95,-half-.6,half+.6]){
        const t=point(x+shift,s);
        const hit=grid.sample(t.x,t.z);
        expect(Math.abs((hit?.y??-1)-y-(Math.abs(x)>half?.15:0))).toBeLessThan(.002);
      }
    }
  },30000);

it("does not replace authored Russian and American staggered T crossings",async()=>{
  const editor=russiaWorldExamples.find(e=>e.name.endsWith("Staggered market junctions"));
  if(!editor) throw Error("Missing authored contrast");
  const run=openVectorGeneration(editor.map);
  for(const x of [-1,0]){
    const packet=await run.page({page:{x,z:0},lod:1});
    expect(packet.issues).toEqual([]);
    expect(packet.instances.some(marked)).toBe(false);
    const hub=packet.instances.find(p=>p.classId==="junction" && Math.abs(p.at.x-(x<0?-44:34))<.01);
    if(!hub) throw Error("Missing original authored hub");
    expect(hub.meshes.some(m=>m.surfaces?.some(s=>s.part.includes(".zebra-ramp")))).toBe(true);
  }
},18000);
