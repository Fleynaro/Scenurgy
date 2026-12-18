import {describe,expect,it} from "vitest";
import {Survey,type XZ,type XYZ} from "../../asset-packs/real-cities/construction/observed-model";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/observed-frontages/south-one.source.json";
import {southOne} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/observed-frontages/south-one";

type Model=ReturnType<Survey["model"]>;
type Tri=readonly [XYZ,XYZ,XYZ];
const lods=["near","mid","far"] as const;
const prefix="kondratovo.1580484964.1580487604.outline0.";
const main=source.parts[0]!;

function meshTriangles(m:Model,select:(id:string)=>boolean):Tri[]{
 return m.meshes.flatMap(mesh=>(mesh.surfaces??[]).filter(s=>select(s.part)).flatMap(s=>{
  const p=(j:number):XYZ=>{
   const k=3*mesh.indices[s.firstIndex+j]!;
   return [mesh.positions[k]!,mesh.positions[k+1]!,mesh.positions[k+2]!];
  };
  return Array.from({length:s.indexCount/3},(_,j)=>[p(j*3),p(j*3+1),p(j*3+2)] as const);
 }));
}
const plan=(p:XYZ):XZ=>[p[0],p[2]];
const sign=(a:XZ,b:XZ,p:XZ)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
const area=(t:readonly Tri[])=>t.reduce((s,[a,b,c])=>s+Math.abs(sign(plan(a),plan(b),plan(c)))*.5,0);
const roofHeight=(t:readonly Tri[])=>Math.max(...t.flatMap(r=>r.map(p=>p[1])));

function build(lod:typeof lods[number],height:"archive"|"panorama"){
 const d=new Survey(lod),f=southOne.place(d,height);
 return {f,m:d.model()};
}

describe("registered South One crossed gables",()=>{
 it("preserves all three archive caps, walls and ownership at each LOD",()=>{
  for(const lod of lods){
   const {f,m}=build(lod,"archive");
   expect(f).toMatchObject({sourceGroup:"1580484964",archiveOwner:source.ownerTile,archivedParts:3,
    archiveRoofMaxM:6,displayedRoofMaxM:6,verifiedPublicStations:3,exactWallEdges:18});
   for(const p of source.parts){
    const t=meshTriangles(m,id=>id==="kondratovo."+source.id+"."+p.id+".outline0.roof");
    expect(roofHeight(t)).toBe(p.h);
    expect(t.length).toBe(p.polys[0]!.roof.length/3);
   }
  }
 });
 it("fits two street gables and one taller cross-gable over exactly the source main plan",()=>{
  const {m:a}=build("near","archive"),base=meshTriangles(a,id=>id===prefix+"roof");
  const {m:d}=build("near","panorama"),roof=meshTriangles(d,id=>id===prefix+"foldedRoof");
  expect(roofHeight(roof)).toBeCloseTo(11.10,2);
  expect(area(roof)).toBeCloseTo(area(base),3);
  const xz=main.polys[0]!.rings[0]!.map(([x,z])=>[x!/100,z!/100] as const);
  // Project genuine roof triangles onto the two registered frontage planes
  // to rule out a single peak drawing or an unsupported extra polygon.
  function border(i:number){const a=xz[i]!,b=xz[(i+1)%xz.length]!;
   return roof.flat().filter(p=>Math.abs(sign(a,b,plan(p)))<.001);
  }
  const vertical=border(2),east=vertical.filter(x=>x[0]>59.4),west=vertical.filter(x=>x[0]<59.4);
  expect(Math.max(...east.map(x=>x[1]))).toBeCloseTo(7.94,3);
  expect(Math.max(...west.map(x=>x[1]))).toBeCloseTo(8.05,3);
  expect(Math.max(...border(7).map(p=>p[1]))).toBeCloseTo(11.10,2);
  // Check positive coverage and no roof triangles shadow another in plan,
  // beyond an area-only equality that could hide compensating holes.
  function contains(q:XZ,[a,b,c]:Tri){
   const d=[sign(plan(a),plan(b),q),sign(plan(b),plan(c),q),sign(plan(c),plan(a),q)];
   return d.every(x=>x>1e-6)||d.every(x=>x< -1e-6);
  }
  for(let i=0;i<33;i++)for(let j=0;j<35;j++){
   const q=[51.45+i*.504183,-391.21+j*.472017] as const;
   expect(roof.filter(t=>contains(q,t)).length).toBe(base.some(t=>contains(q,t))?1:0);
  }
 });
 it("puts restrained wood and glazed parts only on identified street faces, with no mapped entries added",()=>{
  for(const lod of lods){
   const {m}=build(lod,"panorama");
   const walls=m.meshes.flatMap(x=>x.surfaces??[]).filter(q=>q.part.startsWith(prefix));
   const glazing=walls.filter(q=>q.partType==="real-cities:windowGlazing");
   expect(glazing).toHaveLength(9);
   expect(glazing.filter(q=>q.part.startsWith(prefix+"edge0.2.")).map(q=>q.part.split(".").at(-2)).sort())
    .toEqual(["northTimberAttic0","northTimberAttic1"]);
   expect(glazing.filter(q=>q.part.startsWith(prefix+"edge0.7."))).toHaveLength(7);
   expect(walls.some(q=>(/entry|door|lowerAprx/i).test(q.part))).toBe(false);
   expect(walls.some(q=>q.part.includes("timberCladdingNorthLight"))).toBe(lod!=="far");
   expect(m.meshes.some(b=>b.part==="realcity.bark"&&b.stock==="timber")).toBe(true);
   expect(m.meshes.reduce((s,b)=>s+b.indices.length/3,0)).toBeLessThan(800);
  }
 });
});
