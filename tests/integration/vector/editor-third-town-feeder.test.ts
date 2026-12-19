import assert from "node:assert/strict";
import { it } from "vitest";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { distance, heading, interpolate, offset } from "../../../asset-packs/generation/urban/metric";
import { openVectorGeneration, owner, pageBounds, type Area, type Bounds, type Line, type Page, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets } from "@scenurgy/generation-pack/urban";

const key=({x,z}:XZ)=>x+":"+z;
const station=({x,z}:XZ)=>Math.round(x*1e5)+":"+Math.round(z*1e5);
const mm=({x,z}:XZ):XZ=>({x:Math.round(x*1000)/1000,z:Math.round(z*1000)/1000});
const sum=(f:Line)=>f.points.slice(1).reduce((n,b,i)=>n+distance(f.points[i]!,b),0);
type Prepared=NonNullable<ReturnType<typeof prepareMap>["prepared"]>;

function rectangle(at:XZ,w:number,d:number, yaw=0) {
  return [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]].map(([x=0,z=0])=>mm(offset(at,yaw,x,z)));
}

function plan(map:VectorMap) {
  const next=prepareMap(map);assert.deepEqual(next.issues,[]);assert(next.prepared);
  assert.deepEqual(next.prepared.map.features,validateMap(map).map?.features);
  return next.prepared;
}
const pairId="~auto:rural-road:town-pair:";
const feederId="~auto:rural-road:town-feeder:";
function roadAt(p:Prepared,at:XZ,tag:string) {
  return p.forPage(owner(at)).features.filter((f):f is Line=>f.kind==="line"&&f.id.startsWith(tag));
}

/** @returns A signed, mixed-style editor scene with two initially connected
 * towns and a third sketch separated by dry land. The spur is not input. */
function design() {
  const a={x:-338,z:-158}, b={x:224,z:260};
  const west:Area={kind:"area",role:"settlement",id:"west-village",points:rectangle(a,227,227),
    context:{region:"russia",density:.53}};
  const east:Area={kind:"area",role:"city",id:"east-town",points:rectangle(b,299,291),
    context:{region:"american",density:.66}};
  const draw=(at:XZ,len:number,yaw:number,id:string,width:number):Line=>({
    kind:"line",role:"road",id,width,points:[mm(offset(at,yaw,-9,-len)),mm(offset(at,yaw,7,len))],
  });
  const first=draw(a,67,.45,"first-collector",11.4),second=draw({x:b.x-38,z:b.z-23.94},70,.6,"second-collector",13.7);
  const base:VectorMap={version:1,mode:"exterior",seed:120,
    context:{region:"russia",era:"modern",density:.55,urbanDetail:.68},features:[west,east,first,second]};
  const world=plan(base);
  const spine=roadAt(world,a,pairId)[0];assert(spine);
  const mid=spine.points[Math.floor(spine.points.length/2)]!, yaw=heading(spine.points[0]!,spine.points.at(-1)!);
  const c=offset(mid,yaw,435,22);
  const third:Area={kind:"area",role:"settlement",id:"feeder-town",points:rectangle(c,225,207),
    context:{region:"russia",density:.53}};
  const annotated={...base,features:[...base.features,third]};
  return { base, annotated, spine, a, b, c, third, mid, yaw };
}

function inputs(pre:Prepared,bounds:Bounds) {
  const map=pre.featuresFor(bounds),surface=surfaceFor(map);
  return {map,surface,bounds,contextAt:pre.contextAt,reservations:caveReservations(map,surface),
    ...(pre.protectedLand&&{protectedLand:pre.protectedLand}),
    ...(pre.landUseCovers&&{landUseCovers:pre.landUseCovers})};
}

type MotorEdge = { to:string; source:string };
/** Canonical owner projections, not a list of requested locations. This is
 * what lets the test count actually connected towns rather than map labels. */
function nativeNetwork(pre:Prepared, pages:readonly Page[], watched:readonly XZ[]) {
  const network=new Map<string,MotorEdge[]>(), owned=new Set<string>(), hubs=new Map<string,number>();
  const read=(b:Bounds)=>inputs(pre,b), around=(p:XZ)=>read(pageBounds(owner(p)));
  const add=(from:string,to:string,source:string)=>{
    const edges=network.get(from)??[];edges.push({to,source});network.set(from,edges);
  };
  for(const pg of pages){
    const info=read(pageBounds(pg));
    const result=streets({...info,surveyAt:around,transitAt:read},info.surface);
    assert.deepEqual(result.issues,[]);
    for(const piece of result.pieces){
      if(key(owner(piece.at))!==key(pg))continue;
      assert(!owned.has(piece.id));owned.add(piece.id);
      if(piece.classId==="junction"&&watched.some(at=>distance(at,piece.at)<.003))
        hubs.set(station(piece.at),piece.route.links.length);
      for(const link of piece.route.links){
        if(link.transitOnly||link.use||link.deck)continue;
        const a=piece.route.nodes[link.from]!,b=piece.route.nodes[link.to]!;
        const u=station(offset(piece.at,piece.yaw,a.x,a.z)),v=station(offset(piece.at,piece.yaw,b.x,b.z));
        if(u===v)continue;
        add(u,v,piece.source);add(v,u,piece.source);
      }
    }
  }
  return {network,hubs};
}

function connected(net:ReturnType<typeof nativeNetwork>, point:XZ) {
  const start=station(point), settled=new Set([start]), sources=new Set<string>(), plan=[start];
  for(let i=0;i<plan.length;i++)for(const e of net.network.get(plan[i]!)??[]){
    sources.add(e.source);
    if(!settled.has(e.to)){settled.add(e.to);plan.push(e.to);}
  }
  return {settled,sources};
}

function tyreTurn(grid:SurfaceGrid,p:XZ,from:number,to:number): {radius:number;count:number}|undefined {
  const angle=Math.atan2(Math.sin(to-from),Math.cos(to-from)), turn=Math.abs(angle);
  if(turn<.18||turn>2.5)return;
  const enter=offset(p,from,1.23,0),exit=offset(p,to,1.23,0);
  const ux=Math.sin(from),uz=Math.cos(from),vx=Math.sin(to),vz=Math.cos(to);
  const corner=offset(enter,from,0,((exit.x-enter.x)*vz-(exit.z-enter.z)*vx)/(ux*vz-uz*vx));
  for(const radius of [6.1,5.6,5.2,4.8,4.4]){
    const at=offset(corner,from,0,-radius*Math.tan(turn/2)), hand=Math.sign(angle);
    const center=offset(at,from,hand*radius,0);
    const travel=Array.from({length:81},(_,i)=> {
      const yaw=from+angle*i/80;
      return [-.62,.62].map(x=>offset(center,yaw,-hand*radius+x,0));
    }).flat();
    const last=offset(center,to,-hand*radius,0);
    for(let i=1;i<=30;i++)for(const x of [-.62,.62])travel.push(offset(last,to,x,i*.7));
    if(travel.every(p=>grid.sample(p.x,p.z)?.kind==="road"))return {radius,count:travel.length};
  }
  return;
}

it("preserves the older signed layout and pair axis in both owner scan orders",()=>{
  const f=design(), q=plan(f.annotated), items=roadAt(q,f.c,feederId), spur=items[0];
  assert.equal(items.length,1);assert(spur);
  assert.equal(roadAt(plan(f.base),f.a,feederId).length,0);
  const anchor=spur.points.at(-1)!;
  assert(f.spine.points.slice(1,-1).some(p=>distance(p,anchor)<1e-5));
  assert(spur.width!<=f.spine.width!-.39&&spur.width!>=6.2);
  assert(sum(spur)>330&&sum(spur)<550);
  const cells=new Map<string,Page>();
  for(const x of [...f.spine.points,...spur.points,f.c])cells.set(key(owner(x)),owner(x));
  const left=[...cells.values()], right=[...left].reverse(), p=plan(f.annotated);
  const spurSource=spur.id;
  function capture(q:Prepared, pages:readonly Page[]){
    return pages.map(pg=>[key(pg),q.forPage(pg).features.filter(o=>o.id===f.spine.id||o.id===spurSource)] as const)
      .sort(([a],[b])=>a.localeCompare(b));
  }
  assert.deepEqual(capture(q,left),capture(p,right));
  for(const at of [f.a,f.b,anchor])assert.deepEqual(roadAt(p,at,pairId),[f.spine]);
  assert.deepEqual(roadAt(p,f.c,feederId),[spur]);
});

it("drives a real dry T into all three town sockets with both trunk directions intact",async()=>{
  const f=design(), p=plan(f.annotated), spur=roadAt(p,f.c,feederId)[0];assert(spur);
  const join=spur.points.at(-1)!, start=spur.points[0]!, spine=f.spine;
  const goals=[spine.points[0]!,spine.points.at(-1)!,start];
  const truth=new Map<string,Page>(), sample:XZ[]=[];
  const remember=(x:XZ)=>{const pg=owner(x);truth.set(key(pg),pg);};
  for(const goal of goals)for(const dx of [-67,0,67])for(const dz of [-67,0,67])
    remember({x:goal.x+dx,z:goal.z+dz});
  for(const line of [spine,spur])for(const [i,a] of line.points.entries()){
    const b=line.points[i+1];if(!b)break;
    const m=distance(a,b),yaw=heading(a,b),n=Math.ceil(m/.85);
    for(let j=0;j<=n;j++)for(const side of [-1.98,-.54,.54,1.98]){
      const pt=offset(a,yaw,side,j*m/n);remember(pt);
      if((i===0&&j*m/n<10)||(i===line.points.length-2&&(n-j)*m/n<10))continue;
      sample.push(pt);
    }
  }
  for(const shape of f.annotated.features){
    if(shape.kind!=="area")continue;
    const lx=Math.min(...shape.points.map(p=>p.x)), ux=Math.max(...shape.points.map(p=>p.x));
    const lz=Math.min(...shape.points.map(p=>p.z)), uz=Math.max(...shape.points.map(p=>p.z));
    const from=owner({x:lx-36,z:lz-36}), to=owner({x:ux+36,z:uz+36});
    for(let x=from.x;x<=to.x;x++)for(let z=from.z;z<=to.z;z++)truth.set(key({x,z}),{x,z});
  }
  const graph=nativeNetwork(p,[...truth.values()],[...goals,join]);
  assert.equal(graph.hubs.get(station(join)),3);
  const route=connected(graph,start);
  const observedTowns=goals.filter(where=>graph.hubs.has(station(where))&&route.settled.has(station(where)));
  assert.equal(observedTowns.length,3);
  assert(route.sources.has("first-collector")&&route.sources.has("second-collector")&&route.sources.has(f.third.id),
    "Missing native collector or third-town route: "+JSON.stringify([...route.sources]));

  // Rebuild actual meshes only in the measured route window (not all of
  // the adjacent district pages used for the logical street reach test).
  const pages=new Map<string,Page>();
  for(const pt of [...sample,...goals,join])pages.set(key(owner(pt)),owner(pt));
  for(const dx of [-26,0,26])for(const dz of [-26,0,26]){
    const pg=owner({x:join.x+dx,z:join.z+dz});pages.set(key(pg),pg);
  }
  const xs=sample.map(p=>p.x),zs=sample.map(p=>p.z);
  const min={x:8*Math.floor((Math.min(...xs)-60)/8),z:8*Math.floor((Math.min(...zs)-60)/8)};
  const span=8*Math.ceil((Math.max(Math.max(...xs)-min.x,Math.max(...zs)-min.z)+60)/8);
  const grid=new SurfaceGrid({min,max:{x:min.x+span,z:min.z+span}});
  const native=openVectorGeneration(f.annotated);
  let count=0;
  for(const page of pages.values()){
    const packet=await native.page({page,lod:2});
    assert.deepEqual(packet.issues,[]);
    for(const item of packet.instances){
      if(item.providerId!=="routes:network")continue;
      if(item.source===spur.id)assert.notEqual(item.classId,"bridge");
      if(item.classId==="junction"&&distance(join,item.at)<.003){
        assert.equal(item.params?.exits,3);++count;
      }
      for(const mesh of item.meshes)if(mesh.material==="routes:road")for(const _ of grid.add(item,mesh)){/* actual tyre geometry */}
    }
  }
  assert.equal(count,1);
  for(const p of sample)assert(grid.sample(p.x,p.z)?.kind==="road","Missing road surface at "+key(p));
  const i=spine.points.findIndex(p=>distance(p,join)<.003), from=heading(spur.points.at(-2)!,join);
  const along=[heading(join,spine.points[i-1]!),heading(join,spine.points[i+1]!)];
  const turns=along.flatMap(to=>[tyreTurn(grid,join,from,to),tyreTurn(grid,join,to+Math.PI,from+Math.PI)]);
  assert(turns.every(Boolean),"One real manoeuvre to or from the older trunk is missing");
  console.info("third-town-native-tee",{seed:f.annotated.seed,spineMetres:sum(spine),spurMetres:sum(spur),
    towns:observedTowns.length,nativeOwners:pages.size,tyres:sample.length,turns,nativeTee:station(join)});
},90_000);

it("never supplies an already-served town, or crosses new water just to reach an old corridor",()=>{
  const f=design();
  const manual:Line={kind:"line",role:"road",id:"signed-third-road",width:9.6,
    points:[{x:f.c.x-185,z:f.c.z-7},{x:f.c.x+57,z:f.c.z+12}]};
  const covered=plan({...f.annotated,features:[...f.annotated.features,manual]});
  assert.deepEqual(roadAt(covered,f.c,feederId),[]);
  assert(covered.forPage(owner(f.c)).features.some(o=>o.id===manual.id));
  const river:Line={kind:"line",role:"river",id:"protected-branch-river",width:54,
    points:[{x:-560,z:192},{x:7,z:192}]};
  const wet=plan({...f.annotated,features:[...f.annotated.features,river]});
  assert.deepEqual(roadAt(wet,f.c,feederId),[]);
  assert.deepEqual(roadAt(wet,f.a,pairId),[f.spine]);
});
it("elects one shortest dry feeder when two villages can independently reach the same road",()=>{
  const f=design(), at=offset(f.c,f.yaw,0,274);
  const fourth:Area={id:"rival-town",kind:"area",role:"settlement",points:rectangle(at,206,202),
    context:{region:"russia",density:.53}};
  const solo=roadAt(plan({...f.base,features:[...f.base.features,fourth]}),at,feederId)[0];
  const older=roadAt(plan(f.annotated),f.c,feederId)[0];assert(solo&&older);
  assert(sum(solo)>sum(older)+10);
  const both=plan({...f.annotated,features:[...f.annotated.features,fourth]});
  assert.deepEqual([...new Map([at,f.c,f.a,f.b].flatMap(q=>roadAt(both,q,feederId)).map(r=>[r.id,r])).values()],[older]);
  assert.deepEqual(roadAt(both,f.a,pairId),[f.spine]);
});

