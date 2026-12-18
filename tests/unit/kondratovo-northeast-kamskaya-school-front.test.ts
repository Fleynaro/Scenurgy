import {describe,expect,it} from "vitest";
import {Survey,type LOD,type XZ,type XYZ} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNortheastKamskayaSchoolFront,schoolFront,schoolFrontRailPins,schoolShoulderAxis,schoolSpeedTable} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-kamskaya-school-front";
import {kamskayaSpeedTable} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/northeast-kamskaya-hump";
import cell from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x2-z0.json";

function scan(lod:LOD="near",key?:string){
 const s=new Survey(lod),n=drawNortheastKamskayaSchoolFront(s,key);
 const faces=s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>({
  part:r.part,appearance:m.material,points:Array.from(m.indices.subarray(r.firstIndex,r.firstIndex+r.indexCount),i=>
   [m.positions[3*i]!,m.positions[3*i+1]!,m.positions[3*i+2]!] as XYZ),
 })));
 return {n,faces};
}
const points=(data:ReturnType<typeof scan>,suffix:string)=> data.faces.filter(g=>g.part.endsWith(suffix)).flatMap(g=>g.points);
const metres2=(points:readonly XYZ[])=>points.reduce((s,p,i)=>{
 if(i%3!==0)return s;
 const q=points[i+1]!,r=points[i+2]!;
 return s+Math.abs((q[0]-p[0])*(r[2]-p[2])-(q[2]-p[2])*(r[0]-p[0]))*.5;
},0);
function signedDistanceToMain([x,,z]:XYZ):number {
 return Math.min(...schoolShoulderAxis.slice(1).map((b,i)=>{
  const a=schoolShoulderAxis[i]!,dx=b[0]-a[0],dz=b[1]-a[1],t=Math.min(1,Math.max(0,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));
  return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);
 }));
}

describe("Kamskaya school-front: separate public detail without replacing the archive",()=>{
 it("binds the curb to the original 7.4m main road and records both existing drives",()=>{
  const roads=cell.tiles.flatMap(t=>t.streets).filter(s=>s.kind==="road");
  const source=roads.find(s=>s.id===schoolFront.main)!;
  expect(source.cls).toBe("6");
  expect(source.lines?.[0]?.map(p=>p.map(x=>x/100))).toEqual(schoolShoulderAxis);
  expect(roads.some(s=>s.id===schoolFront.westDrive)).toBe(true);
  expect(roads.some(s=>s.id===schoolFront.eastDrive)).toBe(true);
  expect(new Set(Object.values(schoolFront.views)).size).toBe(5);
  const a=scan();
  expect(Math.min(...points(a,".kerb").map(signedDistanceToMain))).toBeGreaterThan(3.72);
  for(const name of ["west","east","parkSouth","parkNorth"]){
   const ps=points(a,"."+name);
   expect(ps.length).toBeGreaterThan(8);
   expect(Math.min(...ps.map(signedDistanceToMain))).toBeGreaterThan(3.68);
   expect(ps.every(p=>name.startsWith("park")?p[1]>.05:p[1]<.03)).toBe(true);
  }
  expect(metres2(points(a,".west"))).toBeCloseTo(34.26,1);
  expect(metres2(points(a,".east"))).toBeCloseTo(69.57,1);
 });
 it("keeps the opener clear, matches the new north/south tables separately, and uses one game owner",()=>{
  const a=scan(),{center,direction}=schoolSpeedTable;
  expect(Math.abs(center[1]-kamskayaSpeedTable.center[1])).toBeGreaterThan(130);
  const painted=[".northChecks",".southChecks"].flatMap(s=>points(a,s));
  const top=points(a,".table.asphalt");
  expect(painted.length).toBeGreaterThan(70);
  expect(Math.max(...top.map(t=>t[1]))).toBeLessThan(.10);
  expect(Math.max(...top.map(t=>t[1]))).toBeGreaterThan(.080);
  expect(painted.every(p=>Math.abs((p[0]-center[0])*direction[0]+(p[2]-center[1])*direction[1])<schoolSpeedTable.depthM*.5)).toBe(true);
  expect(metres2(points(a,".lawn"))).toBeGreaterThan(140);
  expect(points(a,".whiteGuidance").length).toBe(84);
  expect(points(a,".whiteGuidance").every(p=>Math.abs(p[2]-center[1])>schoolSpeedTable.depthM*.5)).toBe(true);
  expect(schoolFrontRailPins.at(-1)!).toBeLessThan(schoolFront.eastKerb[1]);
  expect(schoolFrontRailPins.at(-1)!).toBeLessThan(74.72);
  expect(schoolFront.post[0].enu[0]).toBeGreaterThan(center[0]);
  expect(schoolFront.post[1].enu[0]).toBeLessThan(center[0]);
  expect(scan("near","x2-z0")).toEqual(a);
  expect(scan("near","x2-z1").faces).toHaveLength(0);
  expect(a.faces.flatMap(f=>f.points).every(p=>p[0]>=192&&p[0]<288&&p[2]>0&&p[2]<96)).toBe(true);
 });
 it("keeps only the exterior rail's outline in Far without duplicating panels",()=>{
  const near=scan(),far=scan("far");
  expect(near.n).toBe(schoolFrontRailPins.length-1);
  expect(near.n).toBeGreaterThan(22);
  expect(far.n).toBe(near.n);
  expect(points(near,".top")).toHaveLength(points(far,".top").length);
  expect(points(near,".a").length).toBeGreaterThan(200);
  expect(points(far,".a")).toHaveLength(0);
 });
});
