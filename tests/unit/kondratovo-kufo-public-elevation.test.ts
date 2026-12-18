import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastResidentialHouses,eastResidentialSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/northeast-mulyanka-east-residential";
import {kufonina18PublicElevationEvidence as view} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/northeast-mulyanka-east-residential/kufonina18-public-east-facets";
const ring=eastResidentialSource.building["105884744"].rings[0]!;
const stations:Readonly<Record<string,readonly number[]>>=view.stations;
const cell="x20-z18";
describe("Kufonina 18 east public panel elevation",()=>{
 it("binds every authored face to two outward-facing public views and the original source shell",()=>{
  expect(view.heightM).toBe(eastResidentialSource.building[view.owner as "105884744"].height);
  expect(view.faces.filter(s=>s.bays.length>0).map(s=>s.edge)).toEqual([7,9,11,13,15,17,19]);
  expect(view.faces.filter(s=>s.bays.length===0).map(s=>s.edge)).toEqual([8,10,12,14,16,18]);
  let area=0;
  for(let i=1;i<ring.length;i++)area+=ring[i-1]![0]!*ring[i]![1]!-ring[i]![0]!*ring[i-1]![1]!;
  for(const f of view.faces){
   const a=ring[f.edge]!,b=ring[f.edge+1]!;
   const e=b[0]!-a[0]!,n=b[1]!-a[1]!,len=Math.hypot(e,n);
   const cx=(a[0]!+b[0]!)/2,cz=(a[1]!+b[1]!)/2;
   const ne=Math.sign(area)*n/len,nz=-Math.sign(area)*e/len;
   expect(f.stationIds).toHaveLength(2);expect(f.stationIds[0]).not.toBe(f.stationIds[1]);
   for(const id of f.stationIds){
    const p=stations[id]!;
    expect((p[0]!-cx)*ne+(p[1]!-cz)*nz).toBeGreaterThan(4.5);
   }
  }
 });
 it("draws only documented exterior panels without footprint movement and reduces detail at distance",()=>{
  const counts=["near","mid","far"].map(l=>{
   const s=new Survey(l as "near"|"mid"|"far");drawEastResidentialHouses(s,cell,false);
   const p=s.model({}).meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part.includes(".105884744.wall.0.")&&r.part.includes(".publicElevation.")).map(r=>[m,r] as const));
   expect(new Set(p.map(([,r])=>Number(r.part.split(".")[6])))).toEqual(new Set(view.faces.map(f=>f.edge)));
   for(const [m,r] of p){
    const edge=Number(r.part.split(".")[6]),a=ring[edge]!,b=ring[edge+1]!;
    const dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,L=Math.hypot(dx,dz);
    let distance=0,minY=Infinity,maxY=-Infinity;
    for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){
     const v=m.indices[i]!*3,x=m.positions[v]!,y=m.positions[v+1]!,z=m.positions[v+2]!;
     distance=Math.max(distance,Math.abs(((x-a[0]!)*dz-(z-a[1]!)*dx)/L));
     minY=Math.min(minY,y);maxY=Math.max(maxY,y);
    }
    const finish=r.part.includes("Mullion")||r.part.includes("Frame")||r.part.includes("schematicStreet");
    expect(distance).toBeLessThan(finish?.0102:.0002);
    expect(minY).toBeGreaterThanOrEqual(0);expect(maxY).toBeLessThanOrEqual(30);
   }
   expect(p.some(([,r])=>r.part.includes("Mullion"))).toBe(l==="near");
   expect(p.some(([,r])=>r.part.includes("Entrance")||r.part.includes("Arcade"))).toBe(false);
   return p.reduce((n,[,r])=>n+r.indexCount/3,0);
  });
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);
  expect(counts[2]).toBeLessThan(160);
 });
});
