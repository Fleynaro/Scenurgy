import {drawMixedFenceFrontage,mixedFrontageBounds,mixedFrontageEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-continuation/mixed-fence-frontage";
import taezhnaya from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/taezhnaya-raduzhnaya/source.json";
import westSpine from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/raduzhnaya-northwest/source.json";
import {drawRaduzhnayaThrough,drawRaduzhnayaJunction,raduzhnayaJunctionEvidence as branch} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-continuation/raduzhnaya-junction";
import {drawGarageRoadside,garageRoadsideOwner} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-continuation/garage-roadside";
import {garageGroup,garageFront} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-observed-frontages/verified-drive-garage-1580119664";
import {drawRidgeFrontage,ridgeOwner} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-continuation/ridge-frontage";
import {atticFrontage,drawAtticFrontage} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-continuation/attic-frontage";
import {southKamskayaMarketEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/south-kamskaya-market";
import {hasWestKamskayaObservedOpenings} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-observed-frontages";
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawNorthwestHousing,northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {garazhnayaKamskayaEvidence as prev} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/garazhnaya-kamskaya-link";
import {drawWestKamskayaContinuation,westKamskayaContinuationBounds,westKamskayaContinuationEvidence as ev} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-continuation";

const cross=(a:number[],b:number[],c:number[])=>(b[0]!-a[0]!)*(c[1]!-a[1]!)-(b[1]!-a[1]!)*(c[0]!-a[0]!);
const contains=([a,b,c]:number[][],p:number[])=>{
 const signs=[cross(a!,b!,p),cross(b!,c!,p),cross(c!,a!,p)],area=Math.abs(cross(a!,b!,c!));
 return area>1e-8&&(signs.every(v=>v/area>=-.00001)||signs.every(v=>v/area<=.00001));
};
// Intersection of the *indexed faces* in XZ. Vertex-in-triangle tests alone
// cannot see two long strips crossing with all original corners outside.
type Point=readonly [number,number];
type Tri=readonly [Point,Point,Point];
const side=(a:Point,b:Point,p:Point)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
const triOverlap=(a:Tri,b:Tri):number=>{
 for(const k of [0,1] as const){
  const A=a.map(p=>p[k]),B=b.map(p=>p[k]);
  if(Math.max(...A)<=Math.min(...B)||Math.max(...B)<=Math.min(...A))return 0;
 }
 const wind=Math.sign(side(b[0],b[1],b[2]));if(!wind)return 0;
 let poly:Point[]=[...a];
 for(let i=0;i<3&&poly.length;i++){
  const L=b[i]!,R=b[(i+1)%3]!,out:Point[]=[];
  let P=poly.at(-1)!,sp=wind*side(L,R,P);
  for(const Q of poly){
   const sq=wind*side(L,R,Q);
   if((sp<0)!==(sq<0)){const t=sp/(sp-sq);out.push([P[0]+(Q[0]-P[0])*t,P[1]+(Q[1]-P[1])*t]);}
   if(sq>=0)out.push(Q);P=Q;sp=sq;
  }
  poly=out;
 }
 let area=0;for(let i=2;i<poly.length;i++)area+=side(poly[0]!,poly[i-1]!,poly[i]!);
 return Math.abs(area)*.5;
};
describe("west Kamskaya continuation across its archive seam",()=>{
 it("detects an edge-only crossing and permits two faces to share just an edge",()=>{
  const slab=(x:number,z:number,X:number,Z:number):Tri[]=>[[[x,z],[X,z],[X,Z]],[[x,z],[X,Z],[x,Z]]];
  const a=slab(-3,-.25,3,.25),b=slab(-.25,-3,.25,3);
  const sum=(x:Tri[],y:Tri[])=>x.flatMap(t=>y.map(v=>triOverlap(t,v))).reduce((m,v)=>m+v,0);
  expect(sum(a,b)).toBeCloseTo(.25,10);
  expect(sum(a,b.map(([p,q,r])=>[r,q,p]))).toBeCloseTo(.25,10);
  expect(sum(a,slab(-3,.25,3,.75))).toBe(0);
 });
 it("keeps the photographed kerbless frontage clear of the signed carriageway and in its one stream cell",()=>{
  const counts:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   const f=new Survey(lod),other=new Survey(lod);drawAtticFrontage(f,atticFrontage.owner);drawAtticFrontage(other,"x-3-z11");
   expect(other.model().meshes).toHaveLength(0);
   const meshes=f.model().meshes,surfaces=meshes.flatMap(m=>m.surfaces??[]);
   expect(surfaces.filter(p=>p.partType==="real-cities:observedBuffBrickGatePier")).toHaveLength(2);
   expect(surfaces.some(p=>p.partType==="real-cities:observedStreetGateLeaf")).toBe(true);
   const check=new Set<string>();
   for(const mesh of meshes)for(let i=0;i<mesh.positions.length;i+=3){
    const p=[mesh.positions[i]!,mesh.positions[i+2]!];if(check.has(p.join()))continue;check.add(p.join());
    expect(p[0]).toBeGreaterThan(-288);expect(p[0]).toBeLessThan(-192);expect(p[1]).toBeGreaterThan(960);expect(p[1]).toBeLessThan(1056);
    expect(ev.cells["x-3-z10"].some(t=>contains(t,p))).toBe(false);
   }
   let overlap=0,checked=0;
   for(const mesh of meshes)for(const r of mesh.surfaces??[]){
    if(r.partType!=="real-cities:observedUnkerbedRoadside")continue;
    const pos=(i:number):Point=>{const off=3*mesh.indices[i]!;return [mesh.positions[off]!,mesh.positions[off+2]!];};
    for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
     const t:Tri=[pos(i),pos(i+1),pos(i+2)];checked++;
     for(const road of ev.cells["x-3-z10"])overlap+=triOverlap(t,road as unknown as Tri);
    }
   }
   expect(checked).toBeGreaterThan(0);expect(overlap).toBeLessThan(1e-8);
   counts.push(meshes.reduce((acc,m)=>acc+m.indices.length/3,0));
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
 it("keeps the ridge fence discontinuous at the two brick doors and its roadside strips off all native road faces",()=>{
  const roads=Object.values(ev.cells).flat() as unknown as Tri[],counts:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod),other=new Survey(lod);drawRidgeFrontage(s,ridgeOwner);drawRidgeFrontage(other,"x-4-z11");
   expect(other.model().meshes).toHaveLength(0);
   let overlap=0,apron=0,covered=0;const [xmin,zmin,xmax,zmax]=westKamskayaContinuationBounds[ridgeOwner]!;
   for(const m of s.model().meshes)for(const r of m.surfaces??[]){
    const at=(i:number):Point=>{const off=m.indices[i]!*3;return [m.positions[off]!,m.positions[off+2]!];};
    for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
     const t:Tri=[at(i),at(i+1),at(i+2)];
     for(const [x,z] of t){
      expect(x).toBeGreaterThanOrEqual(xmin);expect(x).toBeLessThanOrEqual(xmax);
      expect(z).toBeGreaterThanOrEqual(zmin);expect(z).toBeLessThanOrEqual(zmax);
      if(r.partType==="real-cities:observedRidgeSheetPanel")expect(z<1116||z>1130).toBe(true);
     }
     if(r.partType!=="real-cities:observedRidgeShoulder")continue;
     covered++;if(r.part.includes("brick-apron"))apron++;
     for(const road of roads)overlap+=triOverlap(t,road);
    }
   }
   expect(covered).toBeGreaterThan(70);expect(apron).toBeGreaterThan(10);expect(overlap).toBeLessThan(1e-8);
   counts.push(s.model().meshes.reduce((a,m)=>a+m.indices.length/3,0));
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
 it("keeps the garage opening unique, the obscured caps archival and the mapped drive clear of the street",()=>{
  const roads=Object.values(ev.cells).flat() as unknown as Tri[],g=northwestHousing[garageGroup]!;
  expect(g.walls[6]?.slice(2)).toEqual(garageFront.flat());
  for(const lod of ["near","mid","far"] as const){
   const f=new Survey(lod),other=new Survey(lod),b=new Survey(lod);
   drawGarageRoadside(f,garageRoadsideOwner);drawGarageRoadside(other,"x-4-z11");drawNorthwestHousing(b,g.owner);
   expect(other.model().meshes).toHaveLength(0);
   const faces=b.model().meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.includes(".b"+garageGroup+"."));
   expect(faces.filter(r=>r.partType==="real-cities:observedDarkGarageDoor")).toHaveLength(1);
   expect(faces.filter(r=>r.partType==="real-cities:observedGarageSideGlazing")).toHaveLength(lod==="far"?0:2);
   expect(faces.filter(r=>r.partType==="real-cities:archivedBuildingCap").reduce((n,r)=>n+r.indexCount,0)).toBe(27);
   expect(faces.filter(r=>r.partType==="real-cities:observedGarageSheetRoof").reduce((n,r)=>n+r.indexCount,0)).toBe(6);
   let overlap=0,n=0;
   for(const m of f.model().meshes)for(const r of m.surfaces??[]){
    const at=(i:number):Point=>{const off=m.indices[i]!*3;return [m.positions[off]!,m.positions[off+2]!];};
    for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
     const t:Tri=[at(i),at(i+1),at(i+2)];
     for(const [x,z] of t){
      expect(x).toBeGreaterThan(-384);expect(x).toBeLessThan(-288);
      expect(z).toBeGreaterThan(1152);expect(z).toBeLessThan(1248);
      if(r.partType==="real-cities:observedGarageParcelSheet")expect(z).toBeLessThanOrEqual(1184.01);
     }
     if(r.partType==="real-cities:observedGarageRoadsidePaving")n++;
     else if(r.partType!=="real-cities:observedGarageParcelSheet"&&r.partType!=="real-cities:observedGarageBrickPier")continue;
     for(const road of roads)overlap+=triOverlap(t,road);
    }
   }
   expect(n).toBeGreaterThan(40);expect(overlap).toBeLessThan(1e-8);
  }
 });
 it("streams a continuous mixed-material frontage without overwriting the old verge or original road",()=>{
  expect(mixedFrontageEvidence.stations).toEqual([1759222612,1759222615,1759222618]);
  const intervals=mixedFrontageEvidence.spans;
  expect(new Set(intervals.map(([kind])=>kind)).size).toBe(5);
  for(let i=1;i<intervals.length;i++)expect(intervals[i-1]![2]).toEqual(intervals[i]![1]);
  const roads=Object.values(ev.cells).flat() as unknown as Tri[];
  const toFaces=(s:Survey,kinds:string[])=>s.model().meshes.flatMap(m=>(m.surfaces??[]).filter(r=>kinds.includes(r.partType)).flatMap(r=>{
   const at=(i:number):Point=>{const off=m.indices[i]!*3;return [m.positions[off]!,m.positions[off+2]!];};
   const out:Tri[]=[];for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3)out.push([at(i),at(i+1),at(i+2)]);
   return out;
  }));
  const counts:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   const f=new Survey(lod),ridge=new Survey(lod),full=new Survey(lod);
   drawRidgeFrontage(ridge);drawMixedFenceFrontage(full);
   for(const cell of Object.keys(mixedFrontageBounds)){
    expect(westKamskayaContinuationBounds[cell]).toBeDefined();drawMixedFenceFrontage(f,cell);
   }
   const greens=["real-cities:observedMixedGrassMargin","real-cities:observedWoodGateApproach","real-cities:observedKamskayaUncurbedVerge"];
   const patches=toFaces(f,greens);
   expect(patches.length).toBeGreaterThan(100);expect(patches.length).toBe(toFaces(full,greens).length);
   const nearby=toFaces(ridge,["real-cities:observedRidgeShoulder"]);
   let cross=0;
   for(const tri of patches)for(const road of [...roads,...nearby])cross+=triOverlap(tri,road);
   expect(cross).toBeLessThan(1e-8);
   const hardware=toFaces(f,["real-cities:observedKamskayaWoodGate","real-cities:observedGalvanizedFence","real-cities:observedNeighborFence","real-cities:observedKamskayaPoleFoot","real-cities:observedKamskayaPoleBrace"]);
   let roadOverlap=0;
   for(const tri of hardware)for(const road of roads)roadOverlap+=triOverlap(tri,road);
   expect(roadOverlap).toBeLessThan(1e-8);
   const meshes=f.model().meshes;
   expect(meshes.flatMap(m=>m.surfaces??[]).filter(p=>p.partType==="real-cities:observedKamskayaWoodGate")).toHaveLength(2);
   counts.push(meshes.reduce((m,p)=>m+p.indices.length/3,0));
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
 it("continues the same native road ID across the ~40 mm page gap without extending beyond the archive",()=>{
  const [road]=ev.paths;
  expect(ev.paths.map(({id,row,tile})=>[id,row,tile])).toEqual([["13565979",79,"15/21490/9901"]]);
  expect(prev.paths.find(p=>p.id==="13565979")?.axis.at(-1)).toEqual(ev.connections.priorNorthCap);
  expect(road!.axis[0]).toEqual(ev.connections.southTileStart);
  expect(road!.axis.at(-1)).toEqual([101.213,588.397]);
  expect(road!.lengthM).toBeCloseTo(809.795,3);
  expect(ev.connections.capGapM).toBeCloseTo(.039664,6);
  expect(ev.connections.existingPavementOverlapM2).toBeCloseTo(.852,3);
  expect(ev.connections.junctionCandidatesNotDrawn.map(j=>j.row)).toEqual([45,46,48,67,70,72,76]);
  expect(ev.connections.junctionCandidatesNotDrawn.at(-1)?.gapM).toBeCloseTo(.001946,6);
  const patches=Object.values(ev.cells).flat(),prior=Object.values(prev.cells).flat();
  expect(patches).toHaveLength(74);
  expect(patches.reduce((s,[a,b,c])=>s+Math.abs(cross(a!,b!,c!))/2,0)).toBeCloseTo(6883.571,0);
  const segments=road!.axis.slice(1).map((b,i)=>[road!.axis[i]!,b] as const);
  for(const [a,b] of [...segments,[ev.connections.priorNorthCap,ev.connections.southTileStart] as const]){
   for(const t of [.1,.25,.5,.75,.9]){
    const p=a.map((n,k)=>n*(1-t)+b[k]!*t);
    expect([...patches,...prior].some(tri=>contains(tri,p))).toBe(true);
   }
  }
 });
 it("adds each entire local envelope once and keeps two earlier owners and the intended blank façades",()=>{
  const groups=Object.entries(ev.groups);
  expect(groups).toHaveLength(61);
  expect(groups.reduce((a,[,h])=>a+h.source.length,0)).toBe(66);
  expect(ev.sharedOwnersExcluded).toEqual(["1580153544","6457431192"]);
  const inspected=new Map<string,Survey>();
  for(const [id,b] of groups){
   expect(northwestHousing[id]?.bounds).toEqual(b.bounds);
   expect(northwestHousingCards.filter(v=>v.id.endsWith(id))).toHaveLength(1);
   if(!inspected.has(b.owner)){
    const s=new Survey("near");drawNorthwestHousing(s,b.owner);inspected.set(b.owner,s);
   }
   const surfaces=inspected.get(b.owner)!.model().meshes.flatMap(m=>m.surfaces??[]).filter(s=>s.part.includes(".b"+id+"."));
   expect(surfaces.some(s=>s.part.endsWith(".roof"))).toBe(true);
   expect(surfaces.some(s=>/window|door|entrance/.test(s.part))).toBe(hasWestKamskayaObservedOpenings(id)||id===southKamskayaMarketEvidence.id);
   expect(Math.max(...b.source.map(q=>Number(q[3])))).toBe(Math.max(...b.tops.map(t=>t[0]!)));
  }
 });
 it("joins the mapped Raduzhnaya and both original side streets without overlays or game-cell holes",()=>{
  expect(branch.paths.map(p=>[p.row,p.id])).toEqual([[76,"12000256"],[74,"3642972"],[78,"3642970"]]);
  expect(branch.paths.map(p=>p.lengthM)).toEqual([260.341,120.335,490.06]);
  expect(branch.junctions.main).toMatchObject({mainId:"13565979",point:[-253.331,1085.567],gapM:.001946});
  expect(branch.junctions.nativeT.map(q=>q.point)).toEqual([[-310.177,1042.414],[-292.409,1005.562]]);
  const road=Object.values(ev.cells).flat() as unknown as Tri[];
  const sub=Object.values(branch.cells).flat() as unknown as Tri[];
  expect(Object.keys(branch.cells)).toHaveLength(14);expect(branch.builtAreaM2).toBeCloseTo(4931.071,2);
  let area=0;
  for(const a of sub)for(const b of road)area+=triOverlap(a,b);
  expect(area).toBeLessThan(1e-8);
  const soup=[...road,...sub];
  const distance=([x,z]:Point,a:Point,b:Point)=>{
   const u=b[0]-a[0],v=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*u+(z-a[1])*v)/(u*u+v*v)));
   return Math.hypot(x-a[0]-t*u,z-a[1]-t*v);
  };
  const covered=(p:Point)=>soup.some(t=>contains(t as unknown as number[][],p as unknown as number[])||t.some((a,i)=>distance(p,a,t[(i+1)%3]!)<.01));
  for(const path of branch.paths)for(let i=1;i<path.axis.length;i++){
   const [x,z]=path.axis[i-1]!,[X,Z]=path.axis[i]!;
   for(const f of [.12,.33,.5,.66,.88]){
    expect(covered([x!+(X!-x!)*f,z!+(Z!-z!)*f]),"missing source axis "+path.id+" /"+i).toBe(true);
   }
  }
  for(const q of [branch.junctions.main.point,...branch.junctions.nativeT.map(x=>x.point)])expect(covered(q as unknown as Point)).toBe(true);
  const homes=Object.entries(branch.groups);
  expect(homes).toHaveLength(24);expect(homes.filter(([,g])=>!g.walls.length)).toHaveLength(5);
  for(const [id,g] of homes){
   expect(northwestHousing[id]?.bounds).toEqual(g.bounds);
   expect(northwestHousingCards.filter(v=>v.id.endsWith(id))).toHaveLength(1);
   expect(g.source.every(src=>src[0]==="15/21490/9901")).toBe(true);
   if(!g.walls.length)expect(g.plans.length).toBeGreaterThan(0);
  }
  let vergeIntersection=0;
  for(const ts of Object.values(branch.verge))for(const t of ts as unknown as Tri[])for(const q of soup)vergeIntersection+=triOverlap(t,q);
  expect(vergeIntersection).toBeLessThan(1e-8);
  for(const lod of ["near","mid","far"] as const){
   let count=0;
   for(const [cell,ts] of Object.entries(branch.cells)){
    const s=new Survey(lod),d=new Survey(lod);
    expect(westKamskayaContinuationBounds[cell]).toBeDefined();
    count+=drawRaduzhnayaJunction(s,cell);drawNorthwestPublicBranches(d,cell);
    const parts=d.model().meshes.flatMap(m=>m.surfaces??[]).filter(p=>p.part.startsWith("kondratovo.kamskaya.raduzhnaya."));
    expect(parts.reduce((n,r)=>n+r.indexCount/3,0)).toEqual(ts.length);
   }
   expect(count).toEqual(sub.length);
  }
 });
 it("has three through-routes, closing only six native tile seams onto the already modeled western spine",()=>{
  const w=branch.through;
  expect(w.paths.map(p=>[p.tile,p.row,p.id])).toEqual([
   ["15/21489/9901",16,"12000256"],["15/21489/9902",28,"12000256"],
   ["15/21489/9901",14,"3642972"],["15/21489/9902",26,"3642972"],
   ["15/21490/9902",163,"3642970"],["15/21489/9902",30,"3642970"],
  ]);
  expect(w.paths.reduce((a,p)=>a+p.lengthM,0)).toBeCloseTo(1622.17,0);
  expect(w.seams).toHaveLength(6);
  expect(w.outerJunctions.map(j=>j.spineId)).toEqual(["11852078","11852078","11852078"]);
  const old=Object.values(branch.cells).flat() as unknown as Tri[];
  const converted=[taezhnaya,westSpine].flatMap(d=>Object.values(d.triangles).flat().map(t=>t.map(([x,z])=>[x!/1000,z!/1000]) as unknown as Tri));
  const ts=Object.values(w.cells).flat() as unknown as Tri[];
  const soup=[...old,...converted,...ts];
  const distance=([x,z]:Point,a:Point,b:Point)=>{
   const u=b[0]-a[0],v=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*u+(z-a[1])*v)/(u*u+v*v)));
   return Math.hypot(x-a[0]-t*u,z-a[1]-t*v);
  };
  const covered=(p:Point)=>soup.some(t=>contains(t as unknown as number[][],p as unknown as number[])||t.some((a,i)=>distance(p,a,t[(i+1)%3]!)<.01));
  for(const [i,p] of w.paths.entries())for(let j=1;j<p.axis.length;j++){
   const [x,z]=p.axis[j-1]!,[X,Z]=p.axis[j]!;
   for(const f of [.05,.25,.5,.75,.95])expect(covered([x!+(X!-x!)*f,z!+(Z!-z!)*f]),"interrupted axis "+i+"/"+j).toBe(true);
  }
  for(const seam of w.seams){
   expect(seam.gapM).toBeGreaterThan(.0393);expect(seam.gapM).toBeLessThan(.0400);
   const [[x,z],[X,Z]]=seam.ends as unknown as readonly [Point,Point];
   for(const f of [0,.5,1])expect(covered([x+(X-x)*f,z+(Z-z)*f])).toBe(true);
  }
  for(const j of w.outerJunctions)expect(covered(j.point as unknown as Point)).toBe(true);
  let overlap=0;
  for(const t of ts)for(const o of [...old,...converted])overlap+=triOverlap(t,o);
  expect(overlap).toBeLessThan(1e-8);
  expect(Object.keys(w.cells)).toHaveLength(21);
  for(const lod of ["near","mid","far"] as const){
   let count=0;
   for(const [cell,tris] of Object.entries(w.cells)){
    const d=new Survey(lod),s=new Survey(lod);
    expect(westKamskayaContinuationBounds[cell]).toBeDefined();
    drawNorthwestPublicBranches(d,cell);count+=drawRaduzhnayaThrough(s,cell);
    const parts=d.model().meshes.flatMap(m=>m.surfaces??[]).filter(p=>p.part.startsWith("kondratovo.kamskaya.raduzhnaya-through."));
    expect(parts.reduce((n,r)=>n+r.indexCount/3,0)).toEqual(tris.length);
   }
   expect(count).toEqual(ts.length);
  }
 });
 it("keeps all three routes visible as thin geometry in the aerial overview",()=>{
  const s=new Survey("far");drawNorthwestPublicBranches(s,undefined,true);
  const hits=s.model().meshes.flatMap(m=>m.surfaces??[]);
  const count=(prefix:string)=>hits.filter(p=>p.part.startsWith(prefix)).reduce((n,r)=>n+r.indexCount/3,0);
  expect(count("kondratovo.kamskaya.raduzhnaya-through.")).toEqual(Object.values(branch.through.cells).flat().length);
  expect(count("kondratovo.kamskaya.raduzhnaya.")).toEqual(Object.values(branch.cells).flat().length);
  expect(count("kondratovo.west-kamskaya.continuation.")).toEqual(74);
  expect(count("kondratovo.kamskaya.raduzhnaya-verge.")).toEqual(0);
  expect(count("kondratovo.kamskaya.garage-roadside.")).toEqual(0);
 });
 it("registers the twelve detailed cells in each LOD without unexpected side-drive tags",()=>{
  const keys=Object.keys(ev.bounds);
  expect(keys).toHaveLength(12);
  for(const lod of ["near","mid","far"] as const){
   let count=0;
   for(const key of keys){
    const s=new Survey(lod),d=new Survey(lod);
    count+=drawWestKamskayaContinuation(s,key);drawNorthwestPublicBranches(d,key);
    expect(d.model().meshes.flatMap(m=>m.surfaces??[]).filter(s=>s.part.includes("west-kamskaya.continuation.")).map(s=>s.part)).toEqual(["kondratovo.west-kamskaya.continuation."+key]);
   }
   expect(count).toBe(74);
  }
 });
});
