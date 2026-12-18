import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEightWestFrontage,eightWestFrontageCells,eightWestFrontageStations,eightWestFrontageAreas,eightWestPublicTrees} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/north-central-draft/eight-west-frontage";
import cache from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/north-central-draft/eight-west-frontage.generated.json";
import raw from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";
type Pt=readonly number[];
function inside(ring:Pt[],x:number,z:number){
 let hit=false;for(let i=0;i<ring.length;i++){const a=ring[i]!,b=ring[(i+1)%ring.length]!;
  if((a[1]!>z)!==(b[1]!>z)&&x<(b[0]!-a[0]!)*(z-a[1]!)/(b[1]!-a[1]!)+a[0]!)hit=!hit;}return hit;
}
const edges=(p:Pt,a:Pt,b:Pt)=>{const ex=b[0]!-a[0]!,nz=b[1]!-a[1]!,l=ex*ex+nz*nz;
 const f=Math.max(0,Math.min(1,((p[0]!-a[0]!)*ex+(p[1]!-a[1]!)*nz)/l));
 return Math.hypot(p[0]!-a[0]!-f*ex,p[1]!-a[1]!-f*nz);};
const m=(r:Pt[])=>r.map(p=>p.map(a=>a/100));
const allRing=raw.streets.filter(s=>s.kind==="green").flatMap(s=>s.polys!.flatMap(a=>a.rings.slice(0,1).map(m)));
const shell=raw.buildings.flatMap(b=>b.parts.flatMap(p=>p.polys.map(r=>m(r.rings[0]!))));
const road=raw.streets.find(s=>s.id==="11852634"&&s.ref===0)!.lines![0]!.map(p=>p.map(v=>v/100));
const triArea=(t:Pt[])=>Math.abs((t[1]![0]!-t[0]![0]!)*(t[2]![1]!-t[0]![1]!)-(t[1]![1]!-t[0]![1]!)*(t[2]![0]!-t[0]![0]!))*.5e-6;
describe("Kondratovo #8A public street frontage on source road 11852634",()=>{
 it("preserves both open source crossings, buildings and lawns, and makes three different unpainted surplus bays",()=>{
  expect(new Set(eightWestFrontageStations).size).toBe(6);
  expect(Object.values(eightWestFrontageAreas).every(a=>a>0)).toBe(true);
  expect(["pocket.2073059","pocket.3873101","pocket.4708161"].map(k=>eightWestFrontageAreas[k as keyof typeof eightWestFrontageAreas])).toEqual([132.299,107.654,74.033]);
  for(const [cell,surfaces] of Object.entries(cache.cells))for(const [kind,batch] of Object.entries(surfaces))for(const t of batch.triangles){
   const x=t.reduce((n,p)=>n+p[0]!,0)/3000,z=t.reduce((n,p)=>n+p[1]!,0)/3000;
   expect(Math.min(edges([x,z],road[0]!,road[1]!),edges([x,z],road[1]!,road[2]!))).toBeGreaterThanOrEqual(3.249);
   expect(allRing.some(r=>inside(r,x,z))).toBe(false);expect(shell.some(r=>inside(r,x,z))).toBe(false);
   if(kind.startsWith("pocket.")){expect(x).toBeGreaterThan(7.5);expect(z>134.30&&z<138.9||z>=209.6).toBe(false);}
   expect(cell).toBe("x"+Math.floor(x/96)+"-z"+Math.floor(z/96));
  }
  expect(eightWestFrontageAreas.shopWalk).toBeGreaterThan(440);expect(eightWestFrontageAreas.parkWalk).toBeGreaterThan(245);
 });
 it("slices the native surfaces and base ownership exactly once per gameplay cell on both sides of E0 and N96/N192",()=>{
  let total=0;for(const [cell,surfaces] of Object.entries(cache.cells)){
   const [x,z]=cell.match(/-?\d+/g)!.map(Number) as [number,number];
   for(const b of Object.values(surfaces)){
    expect(b.triangles.reduce((s,t)=>s+triArea(t),0)).toBeCloseTo(b.areaM2,1);
    total+=b.areaM2;for(const t of b.triangles)for(const p of t){
     expect(p[0]!).toBeGreaterThanOrEqual(x*96000);expect(p[0]!).toBeLessThanOrEqual((x+1)*96000);
     expect(p[1]!).toBeGreaterThanOrEqual(z*96000);expect(p[1]!).toBeLessThanOrEqual((z+1)*96000);}
   }
  }
  expect(eightWestFrontageCells.size).toBe(6);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod),f=drawEightWestFrontage(s,[raw]);expect(f.area).toBeCloseTo(total,2);
   expect(f.trees).toBe(7);expect(f.shrubClumps).toBe(8);expect(f.seats).toBe(2);
   const detail=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length,0);
   let count=0;for(const id of eightWestFrontageCells){const c=new Survey(lod);drawEightWestFrontage(c,[raw],id);count+=detail(c);}
   expect(count).toBe(detail(s));expect(detail(s)).toBeGreaterThan(500);
   const nope=new Survey(lod);drawEightWestFrontage(nope,[{...raw,available:false}]);drawEightWestFrontage(nope,[raw],"x3-z-9");expect(detail(nope)).toBe(0);
  }
  for(const t of eightWestPublicTrees)expect(Math.min(edges(t.at,road[0]!,road[1]!),edges(t.at,road[1]!,road[2]!))).toBeGreaterThan(3.8);
 });
});
