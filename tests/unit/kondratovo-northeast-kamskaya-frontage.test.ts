import {describe,expect,it} from "vitest";
import {Survey,type LOD,type XZ,type XYZ} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNortheastKamskayaFrontage as draw,cornerFrontSource as observed,northeastFrontageRails as rails,northeastKamskayaFrontageCells as cells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-kamskaya-frontage";
import {drawNortheastPublicEdges as corners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/northeast-public-edges";
import {kamskayaVerges} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-kamskaya-verges";
import geometry from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x2-z1.json";

type Source={id:string;kind:string;cls:string;lines?:number[][][]};
const features=geometry.tiles.flatMap(x=>x.streets as unknown as Source[]);
const roads=features.filter(o=>o.kind==="road"&&(o.id===observed.road||o.id===observed.branch));
const lanes=roads.flatMap(f=>(f.lines??[]).flatMap(l=>l.slice(1).map((b,j)=>{
 const a=l[j]!;return {a:[a[0]!/100,a[1]!/100] as XZ,b:[b[0]!/100,b[1]!/100] as XZ,
  width:f.cls==="6"?3.7:3.25};
})));
const cross=(p:XZ,q:XZ)=>p[0]*q[1]-p[1]*q[0];
function laneClearance([x,z]:XZ):number{
 return Math.min(...lanes.map(({a,b,width})=>{
  const u=b[0]-a[0],v=b[1]-a[1],r=u*u+v*v;
  if(r<.001)return Infinity;
  const t=Math.max(0,Math.min(1,((x-a[0])*u+(z-a[1])*v)/r));
  return Math.hypot(x-a[0]-t*u,z-a[1]-t*v)-width;
 }));
}
type Sample={part:string;ps:readonly XYZ[]};
function mesh(s:Survey):Sample[]{
 const list:Sample[]=[];
 for(const m of s.model().meshes)for(const r of m.surfaces??[]){
  const p=m.positions,k=m.indices;
  for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
   const ps=[k[i]!,k[i+1]!,k[i+2]!].map(n=>[p[n*3]!,p[n*3+1]!,p[n*3+2]!] as XYZ);
   list.push({part:r.part,ps});
  }
 }
 return list;
}
function elevation([x,z]:XZ,sample:Sample):number|null{
 const [a,b,c]=sample.ps as [XYZ,XYZ,XYZ];
 const ba:XZ=[b[0]-a[0],b[2]-a[2]],ca:XZ=[c[0]-a[0],c[2]-a[2]],qa:XZ=[x-a[0],z-a[2]],area=cross(ba,ca);
 if(Math.abs(area)<1e-10)return null;
 const beta=cross(qa,ca)/area,gamma=cross(ba,qa)/area;
 if(Math.min(beta,gamma,1-beta-gamma)<-1e-5)return null;
 return a[1]+beta*(b[1]-a[1])+gamma*(c[1]-a[1]);
}
const l=(a:XZ,b:XZ)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
describe("Kamskaya northeast public turn frontage",()=>{
 it("ties four exterior observations to the archived roads, paths and greens without inventing a separate road",()=>{
  expect(new Set(observed.witnesses).size).toBe(4);
  expect([...new Set(roads.map(x=>x.id))].sort()).toEqual([observed.road,observed.branch].sort());
  for(const id of [observed.walkWest,observed.walkWestLink,observed.walkEast])expect(features.some(x=>x.id===id&&x.kind==="walk")).toBe(true);
  for(const id of [observed.grassWest,observed.grassEast])expect(features.some(x=>x.id===id&&x.kind==="green")).toBe(true);
 });
 it("attaches all the posts to the footway at all three LODs, stays out of through-traffic, and needs no adjacent payload",()=>{
  expect([...cells]).toEqual(["x2-z1"]);
  let previousT=Infinity;
  for(const lod of ["near","mid","far"] as const satisfies readonly LOD[]){
   const local=new Survey(lod),own=new Survey(lod),other=new Survey(lod),datum=new Survey(lod);
   expect(draw(local)).toBe(3);expect(draw(own,"x2-z1")).toBe(3);expect(draw(other,"x2-z2")).toBe(0);
   corners(datum,"x2-z1");
   const triangles=mesh(local);expect(mesh(own)).toEqual(triangles);expect(mesh(other)).toEqual([]);
   expect(triangles.length).toBeLessThan(previousT);previousT=triangles.length;
   const supports=[...triangles,...mesh(datum)].filter(x=>x.part.endsWith(".paving"));
   for(const {part,ps} of triangles)for(const [x,y,z] of ps){
    expect(x).toBeGreaterThan(192);expect(x).toBeLessThan(288);
    expect(z).toBeGreaterThan(96);expect(z).toBeLessThan(192);
    if(!part.endsWith(".blend"))expect(laneClearance([x,z])).toBeGreaterThan(.023);
    expect(y).toBeGreaterThan(.028);expect(y).toBeLessThan(.94);
   }
   for(const {stations} of rails)for(const q of stations){
    const hits=supports.map(s=>elevation(q,s)).filter(v=>v!==null);
    expect(hits.length).toBeGreaterThan(0);
    expect(Math.max(...hits)).toBeGreaterThan(.085);
    expect(Math.max(...hits)).toBeLessThan(.112);
   }
  }
 });
 it("follows both bends and one west strip, leaves junction openings, and never duplicates the previously authored crossing rails",()=>{
  expect(rails.map(r=>r.id)).toEqual(["northArc","southArc","west"]);
  let total=0;
  for(const {id,stations} of rails){
   const m=stations.slice(1).reduce((a,p,i)=>a+l(p,stations[i]!),0);
   expect(m).toBeGreaterThan(9);
   if(id!=="west")expect(m-l(stations[0]!,stations.at(-1)!)).toBeGreaterThan(.34);
   total+=m;
   const side=id==="west"?-1:1;
   for(const p of stations)for(const verge of kamskayaVerges.filter(q=>q.side===side)){
    for(const [lo,hi] of verge.rail)expect(p[1]<lo-.30||p[1]>hi+.30).toBe(true);
   }
  }
  expect(total).toBeGreaterThan(40);
 });
});
