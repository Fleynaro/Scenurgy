import { expect, it } from "vitest";
import type { Area, Context, Feature, Line, Page, VectorMap, XZ } from "@scenurgy/generation-pack";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import type { Reservation } from "../../../asset-packs/generation/contracts";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { owner, pageBounds } from "../../../asset-packs/generation/core/geometry";
import { inlandGround } from "../../../asset-packs/generation/core/inland-ground";
import { coastalWater } from "../../../asset-packs/generation/terrain/coastal-water";
import { soilWithInland, surfaceFor, surfaceMeshes } from "../../../asset-packs/generation/terrain";
import { streets } from "../../../asset-packs/generation/urban/network";
import { publicWay } from "../../../asset-packs/generation/urban/sidewalk";
import { frontages } from "../../../asset-packs/generation/urban/frontage";

const p = (x: number, z: number): XZ => ({ x, z });
const ring = (a: number, b: number, c: number, d: number) => [p(a,b),p(c,b),p(c,d),p(a,d)];
const host: Area = { id:"Railway-workers-village",kind:"area",role:"city",points:ring(-184,-145,153,145),context:{density:.42} };
const road: Line = {
  id:"School-approach",kind:"line",role:"road",width:8,points:[p(-124,-175),p(-124,180)],
};
const bend: Line = {
  id:"Curving-street",kind:"line",role:"road",width:8,points:[p(-162,-72),p(-70,-70),p(47,-67),p(120,-64)],
};
const wetTown: Area = {
  id:"Dock-ward",kind:"area",role:"city",points:ring(448,-292,812,139),
  context:{urbanRelief:0,density:.38},
};
const river: Line = {
  id:"Basin-stream",kind:"line",role:"river",width:22,points:[p(606,-258),p(661,-109),p(646,43)],
};
const lake: Area = { id:"Basin-pond",kind:"area",role:"lake",points:ring(612,-78,687,-26) };
const wet = [wetTown,river,lake] as const;
const quiet: Area = { id:"Preserve-flat-commissioned-parcel",kind:"area",role:"context",priority:2,
  points:ring(-42,-127,42,-42),context:{urbanRelief:0} };
function drawing(extra: readonly Feature[], context: Context = {}, seed = 1403): VectorMap {
  return {version:1,mode:"exterior",seed,
    context:{region:"russia",era:"modern",density:.22,urbanSpread:0,urbanRelief:1,...context},
    features:[host,road,bend,...extra]};
}

function native(map: VectorMap) {
  const canonical=validateMap(JSON.parse(JSON.stringify(map)));
  expect(canonical.issues).toEqual([]);
  if(!canonical.map)throw Error("No saved Editor drawing");
  const {prepared: candidate,issues}=prepareMap(canonical.map);
  expect(issues).toEqual([]);
  if(!candidate)throw Error("No signed world");
  const prepared=candidate;
  const optics=coastalWater(prepared.map);
  const surveyAt=(q:XZ)=>{
    const page=owner(q), map=prepared.forPage(page), bounds=pageBounds(page);
    return {map,bounds,surface:surfaceFor(map,undefined,optics),reservations:[]};
  };
  const transitAt=(bounds: ReturnType<typeof pageBounds>, reservations: readonly Reservation[] = [])=>{
    const map=prepared.featuresFor(bounds);
    return { map,bounds,surface:surfaceFor(map,undefined,optics),reservations };
  };
  function layout(page:Page) {
    const bounds=pageBounds(page);
    const src=surveyAt(p(bounds.min.x+64,bounds.min.z+64));
    return { surface:src.surface, layout:{...src,page,lod:1 as const,surveyAt,transitAt,contextAt:prepared.contextAt,
      resolve:async()=>{throw Error("A terrain census must not spawn assets")}} };
  }
  const hill=inlandGround(prepared,layout);
  function draw(page:Page) {
    const {surface,layout:input}=layout(page);
    const bounds=pageBounds(page);
    const fitted=hill?soilWithInland(surface,(x,z)=>hill.knot(x,z),q=>hill.apronDetail(q)):surface;
    const stock=surfaceMeshes(bounds,fitted,()=>false,undefined,prepared.contextAt);
    const ground=new Map<string,number>();
    const sampler=new SurfaceGrid(bounds);
    for(const i of stock)for(const m of i.meshes){
      for(const _ of sampler.add(i,m))void _;
      if(i.classId!=="terrain")continue;
      for(let n=0;n<m.positions.length;n+=3)
        ground.set([i.at.x+m.positions[n]!,i.at.z+m.positions[n+2]!].join(","),i.at.y+m.positions[n+1]!);
    }
    return {bounds,fitted,surface,ground,sampler,stock,input};
  }
  return {hill,draw};
}

it("retains the same signed neighborhood hill when a separate city adds a lake and a river",()=>{
  const dry=native(drawing([])), coexist=native(drawing(wet));
  expect(coexist.hill).toBeTruthy();
  let lifted=0,contact=0,peak=0,leaseChecks=0,protectedRoads=0,changedSeam=0;
  const pages=[{x:-1,z:-1},{x:0,z:-1}];
  let previous: ReturnType<typeof coexist.draw>|undefined;
  for(const page of pages){
    const old=dry.draw(page), now=coexist.draw(page);
    expect(now.ground).toEqual(old.ground);
    for(const [cell,y] of now.ground){
      const [x,z]=cell.split(",").map(Number) as [number,number];
      const delta=y-now.surface.groundAt(p(x,z));
      expect(delta).toBeGreaterThanOrEqual(-1e-6);
      if(Math.abs(x+124)<=12){ expect(Math.abs(delta)).toBeLessThan(1e-6);protectedRoads++; }
      if(x===0&&previous){
        expect(y).toBe(previous.ground.get(cell));
        if(delta>.08)changedSeam++;
      }
      if(delta<=.08)continue;
      lifted++;peak=Math.max(peak,delta);
      const q=p(x+.83,z+.61);
      const shaft=now.sampler.sample(q.x,q.z);
      if(shaft?.kind==="terrain"){
        expect(shaft.y).toBeCloseTo(now.fitted.groundAt(q),5);
        if(shaft.y>now.surface.groundAt(q)+.05)contact++;
      }
    }
    const routes=streets(now.input,now.surface);
    const way=publicWay(routes,now.input,now.surface);
    const lots=frontages(routes,way.layout,now.surface);
    for(const lot of lots){
      const {min,max}=lot.bounds;
      for(let x=Math.max(min.x,now.bounds.min.x); x<=Math.min(max.x,now.bounds.max.x); x+=2)
        for(let z=Math.max(min.z,now.bounds.min.z); z<=Math.min(max.z,now.bounds.max.z); z+=2){
          expect(now.fitted.groundAt(p(x,z))).toBe(now.surface.groundAt(p(x,z)));
          leaseChecks++;
        }
    }
    previous=now;
  }
  expect(lifted).toBeGreaterThan(300);
  expect(peak).toBeGreaterThan(.63);
  expect(leaseChecks).toBeGreaterThan(800);
  expect(contact).toBeGreaterThan(200);
  expect(protectedRoads).toBeGreaterThan(50);
  expect(changedSeam).toBeGreaterThan(0);
}, 15_000);

it("retains real wet geometry and honors local and map-wide zero relief",()=>{
  const withHill=native(drawing(wet));
  const ratherFlat=native(drawing(wet,{urbanRelief:0}));
  const wetPage={x:5,z:-1};
  const old=ratherFlat.draw(wetPage),next=withHill.draw(wetPage);
  expect(next.stock.filter(i=>i.classId==="water")).toEqual(old.stock.filter(i=>i.classId==="water"));
  expect(next.stock.some(i=>i.classId==="water")).toBe(true);
  expect(next.ground).toEqual(old.ground);
  expect(ratherFlat.hill).toBeUndefined();

  const local=native(drawing([...wet,quiet])).draw({x:0,z:-1});
  let verified=0, around=0;
  for(const [key,y] of local.ground){
    const [x,z]=key.split(",").map(Number) as [number,number];
    const gap=Math.abs(y-local.surface.groundAt(p(x,z)));
    if(x>=0&&x<=42&&z>=-127&&z<=-42){expect(gap).toBeLessThan(1e-6);verified++;}
    else if(gap>.08)around++;
  }
  expect(verified).toBeGreaterThan(200);
  expect(around).toBeGreaterThan(80);

  const close:Line={...river,points:[p(74,-155),p(74,-78),p(95,4)]};
  expect(native(drawing([close])).hill).toBeUndefined();
}, 15_000);

