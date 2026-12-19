import { expect, it } from "vitest";
import { LIMITS, createResolver, openVectorGeneration, owner, pageBounds,
  type Context, type Instance, type VectorMap } from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { offset } from "../../../asset-packs/generation/urban/metric";
import { routeProviders } from "../../../asset-packs/generation/urban/provider";

const context = { era:"modern",region:"russia",density:.71,cost:.42,urbanDetail:.85,warmth:.46 } as const satisfies Context;
const map:VectorMap = { mode:"exterior", version:1, seed:176, context, features:[] };
const sitePage={x:-1,z:-1};
const nearPage={x:0,z:-1};
const limit=LIMITS.pageBytes;
const fitness=(i:Instance)=>i.providerId==="russia.neighbourhood-fitness";
const entry=(i:Instance)=>i.params?.fitnessApproach===true;

function parts(i:Instance,tag:string){
  const xyz:number[][]=[];
  for(const m of i.meshes)for(const s of m.surfaces??[]){
    if(!s.part.startsWith(tag))continue;
    for(let j=s.firstIndex;j<s.firstIndex+s.indexCount;j++){
      const p=Number(m.indices[j])*3;
      xyz.push([Number(m.positions[p]),Number(m.positions[p+1]),Number(m.positions[p+2])]);
    }
  }
  if(!xyz.length)throw Error("Missing operative geometry "+tag);
  return xyz;
}

it("adds one independently signed fitness reserve with a continuous native sidewalk link",async()=>{
  let first:string|undefined;
  for(const lod of [1,2] as const){
    const generation=openVectorGeneration(map);
    const frames=[];
    for(const page of (lod===1?[sitePage,nearPage]:[nearPage,sitePage])){
      const result=await generation.page({page,lod});
      expect(result.issues).toEqual([]);
      const stamp={lod,page,epoch:1,revision:1};
      expect(packetBytes(readPacket({result,elapsedMs:0,stamp},stamp))).toBeLessThanOrEqual(limit);
      frames.push(result);
    }
    const all=frames.flatMap(i=>i.instances);
    const stock=all.filter(fitness), walks=all.filter(entry);
    expect(stock, JSON.stringify(all.filter(i=>i.classId==="fitness-ground").map(i=>i.at))).toHaveLength(1);
    expect(walks).toHaveLength(1);
    const pad=stock[0]!,way=walks[0]!, street=all.find(i=>i.classId==="road"&&i.id===way.params?.receiver);
    if(!street)throw Error("No exact native receiver for this fitness ground");
    expect(street.meshes.some(m=>m.surfaces?.some(p=>p.part.endsWith(".garden-lip")))).toBe(true);
    const identity=JSON.stringify([pad.id,pad.at,way.id,way.at,way.params?.receiver]);
    if(first)expect(identity).toBe(first);else first=identity;
    expect(owner(pad.at)).toEqual(sitePage);
    expect(Math.abs(pad.at.x+57.2831)).toBeLessThan(4);
    expect(Math.abs(pad.at.z+59.8983)).toBeLessThan(4);
    const fair=parts(pad,"floor.training");
    const floor=Math.max(...fair.map(q=>q[1]!));
    expect(floor).toBeCloseTo(.23,4);
    expect(Math.min(...parts(pad,"pullup.primary.left.plate").map(q=>q[1]!))).toBeCloseTo(floor,4);
    for(const tag of ["recovery.","guard.","pullup.primary.left.plate","pullup.primary.right.plate"]){
      for(const p of parts(pad,tag))expect(Math.abs(p[0]!)).toBeGreaterThan(1.30);
    }
    const g=new SurfaceGrid(pageBounds(owner(way.at)));
    for(const i of all)for(const m of i.meshes)Array.from(g.add(i,m));
    const d=Number(way.params?.depth)*.5;
    for(const x of [-1.14,-.65,0,.65,1.14])for(let j=0;j<=55;j++){
      const p=offset(way.at,way.yaw,x,-d-.89+(d*2+2.275)*j/55);
      const hit=g.sample(p.x,p.z);
      expect(hit?.kind, JSON.stringify({p,x,j,lod})).toBe("walk");
      expect(Math.abs((hit?.y??0)-(pad.at.y+floor))).toBeLessThan(.025);
    }
  }
}, 22_000);

it("does not infer a facility from estate type alone, or inside an explicitly private site",async()=>{
  const privateArea={id:"Sheltered-private",kind:"area",role:"context",priority:5,
    points:[{x:-68,z:-70},{x:-45,z:-70},{x:-45,z:-49},{x:-68,z:-49}],
    context:{landUse:"residential"}} as const;
  for(const candidate of [{...map,seed:237},{...map,features:[privateArea]}]){
    const p=await openVectorGeneration(candidate).page({page:sitePage,lod:1});
    expect(p.issues).toEqual([]);
    expect(p.instances.some(i=>fitness(i)||entry(i))).toBe(false);
    expect(p.instances.some(i=>i.classId==="house"||i.classId==="apartment")).toBe(true);
  }
}, 22_000);

it("builds two distinct exercise programmes with native physical support",async()=>{
  const resolve=createResolver(routeProviders, {domain:"exterior"});
  const partsByForm:Record<string,string[]>={};
  for(const form of ["strength","balance"] as const){
    const got=await resolve({id:"test."+form,classId:"fitness-ground",providerId:"russia.neighbourhood-fitness",
      lod:1,seed:31,params:{width:10.65,depth:10.4,form},context});
    if(got.issue)throw Error(got.issue.message);
    const roles=got.asset.meshes.flatMap(m=>m.surfaces?.map(x=>x.part)??[]);
    partsByForm[form]=roles;
    const triangles=got.asset.meshes.reduce((s,m)=>s+m.indices.length/3,0);
    expect(triangles).toBeLessThan(2200);
    expect(roles.some(s=>s.startsWith("access.walk.fitness"))).toBe(true);
  }
  expect(partsByForm.strength?.some(s=>s.startsWith("dips."))).toBe(true);
  expect(partsByForm.strength?.some(s=>s.startsWith("assisted.balance"))).toBe(false);
  expect(partsByForm.balance?.some(s=>s.startsWith("assisted.balance."))).toBe(true);
  expect(partsByForm.balance?.some(s=>s.startsWith("pullup.secondary."))).toBe(false);
});

it("keeps an actual author-drawn pond instead of covering it with public fitness",async()=>{
  const water={id:"Neighbourhood-pond",kind:"area",role:"lake",
    points:[{x:-60.4,z:-62.5},{x:-55.1,z:-63},{x:-52.6,z:-57.1},{x:-58.7,z:-56.7}]} as const;
  const p=await openVectorGeneration({...map,features:[water]}).page({page:sitePage,lod:1});
  expect(p.issues).toEqual([]);
  expect(p.instances.some(i=>i.classId==="water")).toBe(true);
  expect(p.instances.some(i=>fitness(i)||entry(i))).toBe(false);
}, 22_000);

it("does not infer public fitness in the preserved operating tram service district",async()=>{
  const example=russiaWorldExamples.find(e=>e.name.endsWith("Tram service yard"));
  if(!example)throw Error("Missing real editable tram service fixture");
  const p=await openVectorGeneration(example.map).page({page:{x:-2,z:-2},lod:1});
  expect(p.issues).toEqual([]);
  expect(p.instances.some(i=>i.params?.tram===true)).toBe(true);
  expect(p.instances.some(i=>fitness(i)||entry(i))).toBe(false);
}, 22_000);
