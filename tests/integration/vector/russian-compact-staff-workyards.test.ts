import { strict as assert } from "node:assert";
import { it } from "vitest";
import { LIMITS, openVectorGeneration, owner, type Instance, type Lod, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { pitch, SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { address, offset, relative } from "../../../asset-packs/generation/urban/metric";

function original(name:string):VectorMap {
  const found=russiaWorldExamples.find(e=>e.name.endsWith("· "+name))?.map;
  assert(found);
  return name==="River town"?{...found,context:{...found.context,industry:.82}}:found;
}
const plots=[
  {name:"River town",page:{x:-1,z:1},id:address("River-town","parcel",0,2,"e",0),use:"warehouse"},
  {name:"Industrial tram campus",page:{x:0,z:1},id:address("Terminal-city","corner-workyard",-1,2,"e"),use:"warehouse"},
  {name:"Industrial tram campus",page:{x:0,z:1},id:address("Terminal-city","parcel",0,1,"n",1),use:"workshop"},
] as const;
const labels=(item:Instance,part:string)=>item.meshes.some(m=>m.surfaces?.some(s=>s.part.endsWith(part)&&s.indexCount>0));
const kind=(id:string)=>id.split(":").at(-1);
const road=(i:Instance)=>["road","junction","tram","rail","bridge"].includes(i.classId);

function prove(items:readonly Instance[],plot:typeof plots[number]){
  const pad=items.find(i=>i.id===plot.id+":compact-workyard:approach"),
    hall=items.find(i=>i.id===plot.id+":compact-workyard:"+plot.use);
  assert(pad?.params&&hall&&hall.params?.purpose===plot.use);
  const staff=Number(pad.params.staffX),start=Number(pad.params.staffStart),end=Number(pad.params.depth)/2;
  assert(Number.isFinite(staff+start+end)&&Math.abs(staff)>5.4);
  assert(labels(hall,".staff.entry.jambA")&&labels(hall,".staff.entry.jambB")&&labels(pad,"staff-walk"));
  const fence=items.filter(i=>i.id.startsWith(plot.id+":compact-workyard:outfit:perimeter:"));
  const stock=items.filter(i=>i.id.startsWith(plot.id+":compact-workyard:outfit:")&&!fence.includes(i));
  assert(fence.length>=8&&stock.length===2);
  assert.deepEqual(stock.map(i=>i.classId).sort(),plot.use==="warehouse"
    ?["pipe-section","pipe-section"]:["condenser","service-cabinet"]);
  assert([...fence,...stock].every(i=>{const here=owner(i.at);return here.x===plot.page.x&&here.z===plot.page.z;}));
  assert(stock.every(i=>Math.sign(relative(pad.at,pad.yaw,i.at).x)===-Math.sign(staff)));
  const front=end-Number(pad.params.apron),raised=pad.at.y+Number(pad.params.rise);
  const bound={x:Math.floor((pad.at.x-41)/pitch)*pitch,z:Math.floor((pad.at.z-41)/pitch)*pitch};
  const surface=new SurfaceGrid({min:bound,max:{x:bound.x+80,z:bound.z+80}});
  for(const i of [pad,...items.filter(road)])for(const m of i.meshes)for(const _ of surface.add(i,m)){/* native ground */}
  let walks=0, drives=0;
  for(let z=start+.05;z<end+.035;z+=.095)for(const dx of [-.66,0,.66]){
    const p=offset(pad.at,pad.yaw,staff+dx,z),hit=surface.sample(p.x,p.z,raised);
    assert(hit?.kind==="walk"&&Math.abs(hit.y-raised)<.029,JSON.stringify({id:plot.id,z,dx,hit}));
    walks++;
  }
  for(let z=end-.31;z<=end+.30;z+=.035)for(const x of [-1.48,0,1.48]){
    const p=offset(pad.at,pad.yaw,x,z),hit=surface.sample(p.x,p.z,raised);
    assert(hit&&Math.abs(hit.y-raised)<.075,"central freight gate lost its original ground");
    drives++;
  }
  for(const i of fence)for(const m of i.meshes)for(let t=0;t<m.indices.length;t+=3){
    const r: XZ[]=[];
    for(let j=0;j<3;j++){
      const k=m.indices[t+j]!*3,p=offset(i.at,i.yaw,m.positions[k]!,m.positions[k+2]!);
      r.push(relative(pad.at,pad.yaw,p));
    }
    if(Math.min(...r.map(p=>p.z))>front+.25||Math.max(...r.map(p=>p.z))<front-.25)continue;
    const lo=Math.min(...r.map(p=>p.x)),hi=Math.max(...r.map(p=>p.x));
    assert(lo>staff+.85||hi<staff-.85,"a real fence triangle obstructs the foot gate");
    assert(lo>1.50||hi< -1.50,"a real fence triangle obstructs the vehicle gate");
  }
  assert(walks>150&&drives>35);
  return {staff,start,end,kind:hall.params.staffEntry,pose:hall.at,
    slots:[...fence,...stock].map(i=>[i.id,i.at,kind(i.id)])};
}

for(const name of ["River town","Industrial tram campus"])it("serves people and goods on independent native approaches: "+name,async()=>{
  const world=openVectorGeneration(original(name));
  const checking=plots.filter(p=>p.name===name),page=checking[0]!.page;
  const history=new Map<string,ReturnType<typeof prove>>();
  for(const lod of [2,1,0] as const satisfies readonly Lod[]){
    const result=await world.page({page,lod});
    assert.deepEqual(result.issues,[]);
    const stamp={page,lod,epoch:1,revision:1};
    assert(packetBytes(readPacket({stamp,result,elapsedMs:0},stamp))<LIMITS.pageBytes);
    for(const site of checking){
      const found=prove(result.instances,site),old=history.get(site.id);
      if(old)assert.deepEqual(found,old);
      else history.set(site.id,found);
    }
  }
},120_000);

it("leaves the old small warehouse available when a complete crew gate and fence do not fit",async()=>{
  const map=original("Industrial tram campus"),p=await openVectorGeneration(map).page({page:{x:-1,z:1},lod:1});
  assert.deepEqual(p.issues,[]);
  const id=address("Terminal-city","parcel",-3,1,"e",0);
  const hall=p.instances.find(i=>i.id===id+":compact-workyard:warehouse"),
    pad=p.instances.find(i=>i.id===id+":compact-workyard:approach");
  assert(hall&&pad&&hall.params?.staffEntry===undefined&&pad.params?.staffX===undefined);
  assert.equal(p.instances.filter(i=>i.id.startsWith(id+":compact-workyard:outfit:bearing-stock:")).length,2);
  assert(!p.instances.some(i=>i.id.startsWith(id+":compact-workyard:outfit:perimeter:")));
},100_000);
