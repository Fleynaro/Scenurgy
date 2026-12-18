import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthCentralPublicStreet,northCentralStreetCells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/north-central-draft/public-street";
import {northCentralParkingSlots as slots} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/north-central-draft/parking-seven";
const tile=[{key:"15/21490/9902",available:true}];
const scene=(lod:"near"|"mid"|"far",cell?:string,data=tile)=>{const s=new Survey(lod);drawNorthCentralPublicStreet(s,data,cell);return s.model();};
type Mesh=ReturnType<typeof scene>["meshes"][number];
function area(meshes:readonly Mesh[]){let total=0;for(const m of meshes){const {indices:I,positions:P}=m;
 for(let i=0;i<I.length;i+=3){const a=3*I[i]!,b=3*I[i+1]!,c=3*I[i+2]!;
 total+=Math.abs((P[b]!-P[a]!)*(P[c+2]!-P[a+2]!)-(P[c]!-P[a]!)*(P[b+2]!-P[a+2]!))/2;}}return total;}
describe("public street against Kondratovo #7",()=>{
 it("covers the same surface when streamed on either side of the x=192m seam",()=>{
  for(const lod of ["near","mid","far"] as const){const full=scene(lod),two=northCentralStreetCells.map(c=>scene(lod,c));
  expect(area(full.meshes)).toBeGreaterThan(450);expect(two.every(s=>area(s.meshes)>0)).toBe(true);
  expect(area(two[0]!.meshes)+area(two[1]!.meshes)).toBeCloseTo(area(full.meshes),2);
  for(const [i,s] of two.entries())for(const m of s.meshes)for(let j=0;j<m.positions.length;j+=3)
   expect(i===0?m.positions[j]!<=192.0001:m.positions[j]!>=191.9999).toBe(true);}
  expect(scene("near","x1-z1").meshes).toEqual([]);expect(scene("near",undefined,[{key:"other",available:true}]).meshes).toEqual([]);
 });
 it("adds edges, not a second archive carriageway, paint, parking box or private road",()=>{
  const surfaces=scene("near").meshes.flatMap(m=>m.surfaces??[]),part=new Set(surfaces.map(s=>s.part));expect([...part].filter(k=>k.startsWith("nc7street.entry-walk."))).toHaveLength(4);
  expect([...part].filter(k=>k.startsWith("nc7street.green."))).toHaveLength(5);expect([...part].filter(k=>k.startsWith("nc7street.pocket."))).toHaveLength(5);
  for(const s of surfaces){expect(s.part.startsWith("nc7street.")).toBe(true);expect(s.part).not.toMatch(/paint|vehicle|gate|building|centreline/i);}
  const x=84.79/Math.hypot(84.79,13.97),z=13.97/Math.hypot(84.79,13.97);
  const pts=([[105.75,200.68],[187.63,213.38],[201.96,215.92]] as const).map(([e,n])=>[(e-115.9)*x+(n-212.1)*z,(e-115.9)*z-(n-212.1)*x]);
  for(const m of scene("near").meshes)for(const r of m.surfaces??[])for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){
   const j=m.indices[i]!*3,ex=m.positions[j]!-115.9,ez=m.positions[j+2]!-212.1,u=ex*x+ez*z,v=ex*z-ez*x;
   const k=u<=pts[1]![0]!+.0001?0:1,p=pts[k]!,q=pts[k+1]!;
   const slope=(q[1]!-p[1]!)/(q[0]!-p[0]!),dv=Math.abs(v-(p[1]!+(u-p[0]!)*slope))/Math.hypot(1,slope);expect(dv).toBeGreaterThanOrEqual(2.0999);
  }
 });
 it("places the observed planted beds between the four porches, not on the sidewalk",()=>{
  const ex=84.79/Math.hypot(84.79,13.97),nz=13.97/Math.hypot(84.79,13.97);
  const porchU=[[124.79,213.69],[144.78,216.86],[165.10,220.36],[187.95,224.17]].map(([x,z])=>(x!-115.90)*ex+(z!-212.10)*nz);
  const counts:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   let triangles=0,allClear=true;const beds=new Set<string>();
   for(const m of scene(lod).meshes)for(const r of m.surfaces??[])if(r.part.startsWith("nc7street.plants.")){
    beds.add(r.part.split(".")[2]!);triangles+=r.indexCount/3;
    for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){const j=m.indices[i]!*3,x=m.positions[j]!-115.90,z=m.positions[j+2]!-212.10,u=x*ex+z*nz,v=x*nz-z*ex;
     if(v<.18||v>2.32||porchU.some(door=>Math.abs(u-door)<5.01))allClear=false;}}
   expect(beds.size).toBe(6);expect(allClear).toBe(true);counts.push(triangles);
  }expect(counts[0]!).toBeLessThan(3300);expect(counts[1]!).toBeLessThan(counts[0]!*0.45);expect(counts[2]!).toBeLessThan(counts[1]!*0.46);
 });
 it("keeps all 12 visually confirmed poses unpainted, unique, two-camera and non-spawning",()=>{
  expect(slots).toHaveLength(12);expect(new Set(slots.map(s=>s.id)).size).toBe(12);
  for(const [i,s] of slots.entries()){expect(s.autoPlace).toBe(false);expect(s.access).toBe("clearance-review");expect(new Set(s.source).size).toBe(2);expect(s.angularSeparationDeg).toBeGreaterThan(32);
   expect(s.yawDegrees).toBeGreaterThanOrEqual(0);expect(s.yawDegrees).toBeLessThan(360);
   for(const t of slots.slice(i+1))expect(Math.hypot(s.position[0]-t.position[0],s.position[2]-t.position[2])).toBeGreaterThan(1.7);
  }
 });
});
