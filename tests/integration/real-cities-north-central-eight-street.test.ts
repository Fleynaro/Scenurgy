import {describe,expect,it} from "vitest";
import tile from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthCentralEightAStreet,eightStreetUV,eightStreetAt,northCentralEightStreetCells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/north-central-draft/eight-a-street";
const run=(cell?:string,data:readonly {key:string,available:boolean}[]=[tile],lod:"near"|"mid"|"far"="near")=>{const s=new Survey(lod);drawNorthCentralEightAStreet(s,data,cell);return s.model();};
type Model=ReturnType<typeof run>;
function area(m:Model){let a=0;for(const h of m.meshes)for(let k=0;k<h.indices.length;k+=3){const p=h.positions,i=h.indices[k]!*3,j=h.indices[k+1]!*3,l=h.indices[k+2]!*3;
 a+=Math.abs((p[j]!-p[i]!)*(p[l+2]!-p[i+2]!)-(p[l]!-p[i]!)*(p[j+2]!-p[i+2]!))/2;}return a;}
function has(r:number[][],x:number,z:number){let inside=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i]!,b=r[j]!;
 if((a[1]!>z)!==(b[1]!>z)&&x<(b[0]!-a[0]!)*(z-a[1]!)/(b[1]!-a[1]!)+a[0]!)inside=!inside;}return inside;}
describe("public street against Kondratovo #8A",()=>{
 it("continues the real source axis but adds no core road or blocked mapped junction",()=>{
  const all=run(),r=tile.streets.find(s=>s.id==="6515563")!.lines![0]!;
  expect(eightStreetAt(0,0)).toEqual(r[1]!.map(k=>k/100));expect(eightStreetAt(Math.hypot(5.71,117.2),0)[1]).toBeCloseTo(r[2]![1]!/100,6);
  const house=tile.buildings.find(b=>b.id==="105880591")!.parts[0]!.polys[0]!.rings;
  let core=false,cross=false,insideHouse=false,parkOverlap=false;const islands=new Set<string>();
  for(const m of all.meshes)for(const range of m.surfaces??[]){if(range.part.startsWith("nc8street.lawn."))islands.add(range.part);
   for(let i=range.firstIndex;i<range.firstIndex+range.indexCount;i++){const j=m.indices[i]!*3,x=m.positions[j]!,z=m.positions[j+2]!,[u,v]=eightStreetUV([x,z]);if(Math.abs(v)<2.0999)core=true;
    if(v>0&&u>18.421&&u<24.999)cross=true;if(v>9.601&&u>21.7&&u<82)parkOverlap=true;if(house.some(r=>has(r,x*100,z*100)))insideHouse=true;}}
  expect({core,cross,insideHouse,parkOverlap}).toEqual({core:false,cross:false,insideHouse:false,parkOverlap:false});expect(islands.size).toBe(4);
  expect(all.meshes.flatMap(m=>m.surfaces??[]).some(a=>/vehicle|car-body|paint|gate|building|centreline/i.test(a.part))).toBe(false);
 });
 it("splits the complete walk, apron and planting surfaces exactly between gameplay cells",()=>{
  for(const lod of ["near","mid","far"] as const){const full=area(run(undefined,[tile],lod));let sum=0;
   expect(full).toBeGreaterThan(650);for(const cell of northCentralEightStreetCells){const mesh=run(cell,[tile],lod),a=area(mesh);expect(a).toBeGreaterThan(100);sum+=a;
    const zs=mesh.meshes.flatMap(m=>Array.from(m.positions).filter((_,i)=>i%3===2));
    expect(cell==="x0-z0"?Math.max(...zs):Math.min(...zs)).toBeCloseTo(96,4);}
   expect(sum).toBeCloseTo(full,2);}
  expect(run("x1-z2").meshes).toEqual([]);expect(run(undefined,[{key:"15/21490/9902",available:false}]).meshes).toEqual([]);
 });
});
