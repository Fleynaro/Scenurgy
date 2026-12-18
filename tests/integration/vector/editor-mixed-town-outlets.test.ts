import assert from "node:assert/strict";
import { it } from "vitest";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { distance, heading, interpolate, offset } from "../../../asset-packs/generation/urban/metric";
import { openVectorGeneration, owner, pageBounds, type Area, type Bounds, type Line, type Page, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets } from "@scenurgy/generation-pack/urban";

const cases = [
  { seed:149,eastX:268,angle:1.34,bias:0,region:"russia" },
  { seed:120,eastX:224,angle:.45,bias:38,region:"american" },
] as const;
type Story = {seed:number;eastX:number;angle:number;bias:number;region:"russia"|"american"};
type Plan = NonNullable<ReturnType<typeof prepareMap>["prepared"]>;
const key = ({x,z}:XZ) => x+":"+z;
const station = ({x,z}:XZ) => Math.round(x*1e5)+":"+Math.round(z*1e5);
const rounded = ({x,z}:XZ):XZ => ({x:Math.round(x*1000)/1000,z:Math.round(z*1000)/1000});

function rectangle(at:XZ,w:number,d:number) {
  return [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]]
    .map(([x=0,z=0]) => rounded(offset(at,0,x,z)));
}

/** These are two independent authored plans, before dropping one of the signed streets. */
function editor(s:Story) {
  const west={x:-338,z:-158}, east={x:s.eastX,z:260};
  const a:Area={kind:"area",role:"settlement",id:"west-village",points:rectangle(west,227,227),
    context:{region:"russia",density:.53}};
  const b:Area={kind:"area",role:"city",id:"east-town",points:rectangle(east,299,291),
    context:{region:s.region,density:.66}};
  const line=(at:XZ,length:number,yaw:number,id:string,width:number):Line=>({
    kind:"line",role:"road",id,width,
    points:[rounded(offset(at,yaw,-9,-length)),rounded(offset(at,yaw,7,length))],
  });
  const first=line(west,67,s.angle,"first-collector",11.4);
  const second=line({x:east.x-s.bias,z:east.z-.63*s.bias},s.bias?70:105,s.angle+.15,"second-collector",13.7);
  const map:VectorMap={version:1,mode:"exterior",seed:s.seed,
    context:{region:"russia",era:"modern",density:.55,urbanDetail:.68},features:[a,b,first,second]};
  return { map, west, east, a, b, first, second };
}
type Editor = ReturnType<typeof editor>;

function retained(f:Editor, street?:Line):VectorMap {
  return {...f.map,features:[f.a,f.b,...(street?[street]:[])]};
}

function laid(map:VectorMap) {
  const r=prepareMap(map);
  assert.deepEqual(r.issues,[]);assert(r.prepared);
  assert.deepEqual(r.prepared.map.features,validateMap(map).map?.features);
  return r.prepared;
}
function links(p:Plan,at:XZ) {
  return p.forPage(owner(at)).features.filter((f):f is Line=>
    f.kind==="line"&&f.id.startsWith("~auto:rural-road:town-pair:"));
}

/** Prove the native motor path actually enters the requested old street
 * network. The new rural road is not a shortcut in this audit. */
function reaches(p:Plan, at:XZ, toward:string, rural:string) {
  const survey=(bounds:Bounds)=>{
    const map=p.featuresFor(bounds), surface=surfaceFor(map);
    return {map,surface,bounds,contextAt:p.contextAt,reservations:caveReservations(map,surface),
      ...(p.protectedLand&&{protectedLand:p.protectedLand}),
      ...(p.landUseCovers&&{landUseCovers:p.landUseCovers})};
  };
  const focus={min:{x:at.x-216,z:at.z-216},max:{x:at.x+216,z:at.z+216}};
  const context=survey(focus);
  const graph=streets({...context,surveyAt:q=>survey(pageBounds(owner(q))),transitAt:survey},context.surface);
  assert.deepEqual(graph.issues,[]);
  const edges=new Map<string,{to:string;valid:boolean}[]>();
  const insert=(from:string,to:string,valid:boolean)=>{
    const built=edges.get(from)??[];built.push({to,valid});edges.set(from,built);
  };
  const pivot=station(at);
  for(const item of graph.pieces){
    if(item.source===rural && !(item.classId==="junction"&&station(item.at)===pivot))continue;
    for(const link of item.route.links){
      if(link.deck||link.use||link.transitOnly)continue;
      const a=item.route.nodes[link.from]!, b=item.route.nodes[link.to]!;
      const from=offset(item.at,item.yaw,a.x,a.z),to=offset(item.at,item.yaw,b.x,b.z);
      const isOld=item.source===toward&&item.classId==="road"&&distance(from,to)>5.5;
      const u=station(from),v=station(to);insert(u,v,isOld);insert(v,u,isOld);
    }
  }
  const seen=new Set([pivot]), queue=[pivot];
  for(let i=0;i<queue.length;i++)for(const {to,valid} of edges.get(queue[i]!)??[]){
    if(valid)return true;
    if(!seen.has(to)){seen.add(to);queue.push(to);}
  }
  return false;
}

/** Four tyres per station, shared runtime road grid, and the original native
 * streets on both sides. Multiple owner orders must produce the same road. */
async function run(f:Editor, signed:Line, lod:0|2) {
  const map=retained(f,signed);
  const a=laid(map);
  const all=links(a,f.west);
  assert.equal(all.length,1);const road=all[0]!;
  assert.deepEqual(links(a,f.east),all);
  const end = road.points[0]!, start=road.points.at(-1)!;
  assert(reaches(a,end,signed.id===f.second.id?signed.id:f.b.id,road.id),"Failed to reach east public road");
  assert(reaches(a,start,signed.id===f.first.id?signed.id:f.a.id,road.id),"Failed to reach west public road");
  const tyres:XZ[]=[], owners=new Map<string,Page>();
  const include=(at:XZ)=>{const pg=owner(at);owners.set(key(pg),pg);};
  for(const [i,p] of road.points.entries()){
    const q=road.points[i+1];if(!q)break;
    const metres=distance(p,q), yaw=heading(p,q), count=Math.ceil(metres/.85);
    for(let j=0;j<=count;j++)for(const lane of [-2,-.54,.54,2]){
      const where=offset(p,yaw,lane,(metres*j)/count);
      include(where);
      if((i===0&&metres*j/count<10)||(i===road.points.length-2&&metres*(count-j)/count<10))continue;
      tyres.push(where);
    }
  }
  for(const p of signed.points)include(p);
  include(interpolate(signed.points[0]!,signed.points[1]!,.5));
  const other=laid(map);
  for(const pg of [...owners.values()].reverse()){
    const owned=other.forPage(pg).features.find(f=>f.id===road.id);
    assert.deepEqual(owned,road);
  }
  const min={x:8*Math.floor((Math.min(...road.points.map(p=>p.x))-76)/8),
    z:8*Math.floor((Math.min(...road.points.map(p=>p.z))-76)/8)};
  const metres=8*Math.ceil((Math.max(...road.points.map(p=>Math.max(p.x-min.x,p.z-min.z)))+76)/8);
  const ground=new SurfaceGrid({min,max:{x:min.x+metres,z:min.z+metres}});
  const gen=openVectorGeneration(map), ids=new Set<string>();
  let junctions=0, collector=false;
  for(const pg of owners.values()){
    const page=await gen.page({page:pg,lod});
    assert.deepEqual(page.issues,[]);
    for(const actor of page.instances){
      if(actor.providerId!=="routes:network")continue;
      assert.notEqual(actor.classId==="bridge"&&actor.source===road.id,true);
      assert(!ids.has(actor.id),"Unexpected repeated native owner");
      ids.add(actor.id);
      if(actor.classId==="junction"&&[start,end].some(p=>distance(p,actor.at)<.01)){
        assert(Number(actor.params?.exits)>=3);++junctions;
      }
      collector ||= actor.source===signed.id&&actor.classId==="road";
      for(const mesh of actor.meshes)if(mesh.material==="routes:road")for(const _ of ground.add(actor,mesh)){ /* native collider */ }
    }
  }
  assert(collector&&junctions===2&&tyres.length>=1800&&owners.size>=4);
  for(const where of tyres){
    const g=ground.sample(where.x,where.z);
    assert(g?.kind==="road"&&Math.abs(g.y-5.08)<.03,"Missing tyre contact at "+key(where));
  }
  console.info("mixed-public-corridor",{seed:map.seed,signed:signed.id,lod,owners:owners.size,
    metres:road.points.slice(1).reduce((total,p,i)=>total+distance(road.points[i]!,p),0),
    contacts:tyres.length,junctions});
}

for(const c of cases)for(const side of ["first","second"] as const)
  it(`links a roadless town to its one genuine signed collector: ${c.seed}/${side}`,async()=>{
    const f=editor(c);await run(f,f[side],side==="first"?2:0);
  },90_000);

it("does not let a closer third mixed town take either existing same-kind pair",()=>{
  for(const [i,c] of cases.entries()){
    const f=editor(c);
    const base=i?retained(f):f.map, center=i?{x:716,z:378}:{x:-890,z:-165};
    const closer:Area={id:"third-town",kind:"area",role:"settlement",points:rectangle(center,226,217),
      context:{region:"russia",density:.52}};
    const drawn:Line={id:"third-collector",kind:"line",role:"road",width:10.4,
      points:[{x:center.x-78,z:center.z-3},{x:center.x+77,z:center.z+12}]};
    const prefer=i?f.east:f.west;
    assert(distance(prefer,center)<distance(f.west,f.east));
    const primary=links(laid(base),f.west);assert.equal(primary.length,1);
    const withThird=laid({...base,features:[...base.features,closer,...(i?[drawn]:[])]});
    for(const place of [f.west,f.east])assert.deepEqual(links(withThird,place),primary);
    // The third window may be too distant to fetch the old corridor. It
    // must never discover a new link to either already assigned town.
    for(const candidate of links(withThird,center))assert.deepEqual(candidate,primary[0]);
  }
});

it("refuses a projected touch without a route to the signed collector, a boundary graze and a narrow local road",()=>{
  const f=editor({...cases[0],angle:.08}), path=f.second;
  const falseTouch=retained(f,path);
  const outside={...path,points:[path.points[0]!,{x:f.east.x+188,z:f.east.z+121}]};
  const narrow={...path,width:7.1};
  const island = editor({...cases[0],angle:1.63});
  // This corner passes the native shared-junction check, but the original
  // street arm does not reach the named collector's dry component.
  const disconnected = retained(island,island.second);
  for(const drawing of [falseTouch,disconnected,retained(f,outside),retained(f,narrow)]){
    const p=laid(drawing);
    assert.deepEqual(links(p,f.west),[]);assert.deepEqual(links(p,f.east),[]);
  }
});

it("uses no wet shortcut on the newly admitted mixed pairing",()=>{
  const f=editor(cases[1]), p=laid(f.map), dry=links(p,f.west)[0];assert(dry);
  const i=Math.floor(dry.points.length/2);
  const at=interpolate(dry.points[i]!,dry.points[i+1]!,.5), dir=heading(dry.points[0]!,dry.points.at(-1)!);
  const river:Line={id:"editor-freshwater-corridor",kind:"line",role:"river",width:28,
    points:[offset(at,dir,-550,0),offset(at,dir,550,0)]};
  const old=laid({...f.map,features:[...f.map.features,river]});
  assert.equal(links(old,f.west).length,1,"Previously valid freshwater pair must still exist");
  const hybrid=retained(f,f.second);
  const held=laid({...hybrid,features:[...hybrid.features,river]});
  assert.deepEqual(links(held,f.west),[]);
});
