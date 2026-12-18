import {describe,it,expect} from "vitest";
import southCell from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x2-z1.json";
import northCell from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x2-z2.json";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNortheastKamskayaVerges as draw,kamskayaVerges as extents,kamskayaVergeRoadId as roadId,northeastKamskayaVergeCells as cells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-kamskaya-verges";
import {kamskayaVergeAxis} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-kamskaya-verges/observations";
const source=[...southCell.tiles,...northCell.tiles].flatMap(t=>t.streets as {id:string;kind:string;cls:string;lines?:number[][][]}[]);
function nearest(x:number,z:number,ids:string[]):number{
 let min=Infinity;
 for(const f of source.filter(q=>ids.includes(q.id)))for(const l of f.lines??[])for(let i=1;i<l.length;i++){
  const p=l[i-1]!,q=l[i]!,a=p[0]!/100,b=p[1]!/100,dx=q[0]!/100-a,dz=q[1]!/100-b;
  const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)));
  if(Number.isFinite(t))min=Math.min(min,Math.hypot(x-a-t*dx,z-b-t*dz));
 }
 return min;
}
function geometry(d:Survey,part:string){
 const grouped=new Map<string,number[][]>();
 for(const m of d.model().meshes)for(const r of m.surfaces??[]){
  if(!r.part.includes(part))continue;
  const pts=grouped.get(r.part)??[];
  for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){
   const j=m.indices[i]!*3;pts.push([m.positions[j]!,m.positions[j+1]!,m.positions[j+2]!]);
  }
  grouped.set(r.part,pts);
 }
 return grouped;
}
function projectedArea(d:Survey,part:string){
 let m2=0;
 for(const l of geometry(d,part).values())for(let i=0;i<l.length;i+=3){
  const [a,b,c]=[l[i]!,l[i+1]!,l[i+2]!];
  m2+=Math.abs((b[0]!-a[0]!)*(c[2]!-a[2]!)-(b[2]!-a[2]!)*(c[0]!-a[0]!))*.5;
 }
 return m2;
}
describe("the two observed Kamskaya kerb and public-footway zones",()=>{
 it("ties every profile anchor to the source road and retains both named walking destinations",()=>{
  expect(new Set(source.filter(f=>f.id===roadId).map(f=>f.cls))).toEqual(new Set(["6"]));
  for(const [x,z] of kamskayaVergeAxis)expect(nearest(x,z,[roadId])).toBeLessThan(.007);
  for(const a of extents)if(a.historicWalk)expect(source.some(x=>x.id===a.historicWalk&&x.kind==="walk")).toBe(true);
  expect(new Set(extents.map(v=>v.crossingId))).toEqual(new Set(["4954355","4948630"]));
  expect(extents.every(q=>new Set<string>(q.witnesses).size===2)).toBe(true);
 });
 it("keeps all new paving, raised curb and hardware outside through-traffic and the mapped side roads",()=>{
  const d=new Survey("near");expect(draw(d)).toBe(4);
  const pts=[...geometry(d,"streetVerge").values()].flat();
  expect(pts.length).toBeGreaterThan(300);
  expect(pts.every(p=>p.every(Number.isFinite))).toBe(true);
  expect(Math.min(...pts.map(([x,,z])=>nearest(x!,z!,[roadId])))).toBeGreaterThan(3.714);
  expect(Math.min(...pts.map(([x,,z])=>nearest(x!,z!,["2532229","6518897","6504970"])))).toBeGreaterThan(2.1);
  expect(Math.min(...pts.map(([x,,z])=>nearest(x!,z!,["7678982"])))).toBeGreaterThan(3.25);
 });
 it("keeps the entire width of both painted approaches free of a curb lip and allows pedestrians through",()=>{
  const d=new Survey("near");draw(d);
  for(const v of extents){
   const [gap0,gap1]=v.opening,eps=1e-4;
   const curbs=[...geometry(d,v.id+".curb").values()].flat();
   const rails=[...geometry(d,v.id+".rail").values()].flat();
   expect(curbs.length).toBeGreaterThan(16);expect(rails.length).toBeGreaterThan(100);
   expect([...curbs,...rails].every(p=>p[2]!<gap0+eps||p[2]!>gap1-eps)).toBe(true);
   const p=[...geometry(d,v.id+".paving").values()].flat();
   expect(p.some(q=>q[2]!>gap0-eps&&q[2]!<gap1+eps&&q[1]!<.057)).toBe(true);
  }
  expect(geometry(d,"southEast.paving").size).toBe(1);
  expect(projectedArea(d,"southEast.paving")).toBeGreaterThan(57);
 });
 it("owns each railing once and conserves paved area over the crossing of the gameplay seam",()=>{
  expect([...cells].sort()).toEqual(["x2-z1","x2-z2"]);
  for(const lod of ["near","mid","far"] as const){
   const whole=new Survey(lod),south=new Survey(lod),north=new Survey(lod),far=new Survey(lod);
   draw(whole);draw(south,"x2-z1");draw(north,"x2-z2");
   expect(draw(far,"x3-z2")).toBe(0);
   expect(geometry(far,"streetVerge").size).toBe(0);
   expect(projectedArea(south,".paving")+projectedArea(north,".paving")).toBeCloseTo(projectedArea(whole,".paving"),3);
   const sa=geometry(south,".rail"),na=geometry(north,".rail");
   expect(sa.size+na.size).toBe(geometry(whole,".rail").size);
   expect([...sa.keys()].every(id=>!na.has(id))).toBe(true);
   expect([...geometry(south,"streetVerge").values()].flat().every(p=>p[2]!<=192.0001)).toBe(true);
   expect([...geometry(north,"streetVerge").values()].flat().every(p=>p[2]!>=191.9999)).toBe(true);
  }
 });
});
