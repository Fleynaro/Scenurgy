import assert from "node:assert/strict";
import { it } from "vitest";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { distance, heading, offset } from "../../../asset-packs/generation/urban/metric";
import { openVectorGeneration, owner, pageBounds, type Area, type Bounds, type Line, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { streets, type RoadPiece } from "@scenurgy/generation-pack/urban";

const cases = [
  { seed: 149, eastX: 268, angle: 1.34, bias: 0, region: "russia" },
  { seed: 120, eastX: 224, angle: .45, bias: 38, region: "american" },
] as const;
type Plan = NonNullable<ReturnType<typeof prepareMap>["prepared"]>;
const on = ({x,z}:XZ) => x + ":" + z;
const station = ({x,z}:XZ) => Math.round(x*1e5) + ":" + Math.round(z*1e5);
const mm = ({x,z}:XZ):XZ => ({ x: Math.round(1000*x)/1000, z:Math.round(1000*z)/1000 });

/** @param at - Town centre. @param width - Full signed east-west width (m).
 * @param depth - Full north-south width (m).
 * @returns Editable footprint, not a sealed roadway or requested permit. */
function rectangle(at:XZ,width:number,depth:number) {
  return [[-width/2,-depth/2],[width/2,-depth/2],[width/2,depth/2],[-width/2,depth/2]]
    .map(([x=0,z=0]) => mm(offset(at,0,x,z)));
}

/** @param w - Independent seed, regional contexts and signed route angle.
 * @returns Two complete editor towns, their unchanged internal collectors,
 * and a normal world snapshot with no requested continuation on either. */
function editor(w: {seed:number; eastX:number;angle:number;bias:number;region:"russia"|"american"}) {
 const west={x:-338,z:-158}, east={x:w.eastX,z:260};
 const a:Area={kind:"area",role:"settlement",id:"west-village",points:rectangle(west,227,227),
   context:{region:"russia",density:.53}};
 const b:Area={kind:"area",role:"city",id:"east-town",points:rectangle(east,299,291),
   context:{region:w.region,density:.66}};
 const c=(at:XZ,ext:number,yaw:number,id:string,width:number):Line => ({
   kind:"line",role:"road",id,width,
   points:[mm(offset(at,yaw,-9,-ext)),mm(offset(at,yaw,7,ext))],
 });
 const first=c(west,67,w.angle,"first-collector",11.4);
 const second=c({x:east.x-w.bias,z:east.z-.63*w.bias},w.bias?70:105,w.angle+.15,"second-collector",13.7);
 const map:VectorMap={version:1,mode:"exterior",seed:w.seed,
  context:{region:"russia",era:"modern",density:.55,urbanDetail:.68},
  features:[a,b,first,second]};
 return {map,first,second,west,east};
}

/** @param map - Raw author drawing. @returns Valid prepared generated view. */
function prepare(map:VectorMap): Plan {
 const q=prepareMap(map);assert.deepEqual(q.issues,[]);assert(q.prepared);return q.prepared;
}

/** @param p - Prepared revision. @param at - Any covering owner.
 * @returns The optional public pair, never the signed collector itself. */
function corridor(p:Plan,at:XZ):List {
 return p.forPage(owner(at)).features.filter((f):f is Line=>
  f.kind==="line"&&f.id.startsWith("~auto:rural-road:town-pair:"));
}
type List = readonly Line[];

/** @param prepared - Accepted layout. @param page - Canonical owner.
 * @returns Actual route assemblies clipped by the same owner as Babylon. */
function owned(prepared:Plan,page:XZ) {
 const input=(bounds:Bounds)=>{
   const map=prepared.featuresFor(bounds),surface=surfaceFor(map);
   return {map,surface,bounds,contextAt:prepared.contextAt,reservations:caveReservations(map,surface),
    ...(prepared.protectedLand&&{protectedLand:prepared.protectedLand}),
    ...(prepared.landUseCovers&&{landUseCovers:prepared.landUseCovers})};
 };
 const t=input(pageBounds(page));
 const g=streets({...t,surveyAt:q=>input(pageBounds(owner(q))),transitAt:input},t.surface);
 assert.deepEqual(g.issues,[]);
 return g.pieces.filter(p=>on(owner(p.at))===on(page));
}

/** @param parts - Actual local crossing and older road/socket chain.
 * @param from - Installed public mouth. @param received - Signed collector.
 * @param exclude - Country road cannot fake local access.
 * @returns Physical source fragments reached independently of planner port flags. */
function traversed(parts:readonly RoadPiece[],from:XZ,received:string,exclude:string) {
 const index=new Map<string,{to:string;section:RoadPiece}[]>();
 const place=(from:XZ,to:XZ,section:RoadPiece) => {
  const k=station(from), set=index.get(k)??[];
  set.push({to:station(to),section});index.set(k,set);
 };
 for (const p of parts) {
  if(p.source===exclude&&p.classId!=="junction")continue;
  for(const e of p.route.links) {
   if(e.use||e.deck||e.transitOnly)continue;
   const a=p.route.nodes[e.from], b=p.route.nodes[e.to];
   assert(a&&b);
   const i=offset(p.at,p.yaw,a.x,a.z),j=offset(p.at,p.yaw,b.x,b.z);
   place(i,j,p);place(j,i,p);
  }
 }
 const seen=new Set([station(from)]), hits=new Set<RoadPiece>();
 for(const p of seen)for(const e of index.get(p)??[]){
   if(e.section.classId==="road"&&e.section.source===received)hits.add(e.section);
   seen.add(e.to);
 }
 return [...hits];
}

for(const scenario of cases)it("adds an independent supported country road between enclosed signed collectors, seed "+scenario.seed,async()=>{
 const {map,west,east,first,second}=editor(scenario);
 const prepared=prepare(map), reversed=prepare({...map,features:[...map.features].reverse()});
 assert.deepEqual(prepared.map.features,validateMap(map).map?.features);
 const [route]=corridor(prepared,west);
 assert(route&&corridor(prepared,west).length===1);
 assert.deepEqual(corridor(reversed,east),[route]);
 const [to,from]=[route.points[0],route.points.at(-1)];assert(to&&from);
 const authored=prepared.map.features.filter(f=>f.kind==="line");
 assert.deepEqual(authored,validateMap(map).map?.features.filter(f=>f.kind==="line"));
 const roads=new Map<string,XZ>(), tyres:XZ[]=[];
 const add=(p:XZ)=>roads.set(on(owner(p)),owner(p));
 let length=0;
 for(const [i,a] of route.points.entries()){
   add(a);
   const b=route.points[i+1];if(!b)continue;
   const yaw=heading(a,b),span=distance(a,b),n=Math.ceil(span/.86);
   length+=span;
   for(let j=0;j<=n;j++)for(const x of [-1.97,-.53,.53,1.97]){
    const d=j*span/n, p=offset(a,yaw,x,d);
    add(p);
    if((i===0&&d<10)||(i===route.points.length-2&&span-d<10))continue;
    tyres.push(p);
   }
 }
 // Cover the old local loops too, not just the visibly new roadway.
 const towns=new Map(roads);
 for (const at of [from,to]) for(let x=-184;x<=184;x+=92)for(let z=-184;z<=184;z+=92){
   const page=owner({x:at.x+x,z:at.z+z});towns.set(on(page),page);
 }
 assert(length>=440&&length<535&&tyres.length>1900 && roads.size>=6);
 const parts=[...towns.values()].flatMap(p=>owned(prepared,p));
 const actual=[
  ...traversed(parts,from,first.id,route.id),
  ...traversed(parts,to,second.id,route.id),
 ];
 assert(actual.some(p=>p.source===first.id)&&actual.some(p=>p.source===second.id));
 for(const r of actual)add(r.at);
 const pins=[...tyres,...actual.map(r=>r.at)];
 const crop={min:{x:Math.min(...pins.map(p=>p.x))-55,z:Math.min(...pins.map(p=>p.z))-55},
  max:{x:Math.max(...pins.map(p=>p.x))+55,z:Math.max(...pins.map(p=>p.z))+55}};
 const min={x:Math.floor(crop.min.x/8)*8,z:Math.floor(crop.min.z/8)*8};
 const span=8*Math.ceil(Math.max(crop.max.x-min.x,crop.max.z-min.z)/8);
 const grid=new SurfaceGrid({min,max:{x:min.x+span,z:min.z+span}});
 const world=openVectorGeneration(map), got=new Set<string>();
 for(const page of [...roads.values()].reverse()){
  assert.deepEqual(corridor(reversed,pageBounds(page).min),[route]);
  const data=await world.page({page,lod:2,crop});
  assert.deepEqual(data.issues,[]);
  for(const i of data.instances){
   if(i.providerId!=="routes:network")continue;
   assert(!got.has(i.id));got.add(i.id);
   for(const m of i.meshes)if(m.material==="routes:road")Array.from(grid.add(i,m));
  }
 }
 assert(actual.every(i=>got.has(i.id)), "Each reached signed collector is actually installed");
 for(const p of tyres){
  const hit=grid.sample(p.x,p.z);
  assert(hit?.kind==="road"&&hit.y>=5.065&&hit.y<=5.105,JSON.stringify({scenario,p,hit}));
 }
},90_000);

it("keeps existing outside streets, an unmatched town, and a false local outlet out of the optional pair",()=>{
 const {map,west,east,first}=editor(cases[0]);
 const out:Line={...first,points:[{x:west.x-180,z:west.z-8},first.points.at(-1)!]};
 const narrow:Line={...first,width:7.1};
 const blocked=editor({...cases[0],angle:.45}).map;
 for(const drawing of [
  {...map,features:map.features.filter(f=>f.id!=="second-collector"&&f.id!=="east-town")},
  {...map,features:map.features.map(f=>f.id===first.id?out:f)},
  {...map,features:map.features.map(f=>f.id===first.id?narrow:f)},
  blocked,
 ]){
  const p=prepare(drawing);
  assert.deepEqual(p.map.features,validateMap(drawing).map?.features);
  assert.deepEqual(corridor(p,west),[]);
  assert.deepEqual(corridor(p,east),[]);
 }
},30000);
