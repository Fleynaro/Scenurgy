import {expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import raw from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/karl-marx-6a.json";
import {placeSixA} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-six-a";

const part=raw.parts.find(p=>p.id==="1580524954")!,shell=part.rings[0]!;
const prefix="karlmarx6a.1580524954.";
const xy=([x,y]:number[])=>sourcePoint(raw.anchorTile[1]!,x!/raw.units,y!/raw.units,raw.anchorTile[0]!);
for(const lod of ["near","mid","far"] as const)it("uses only the verified south shop faces, not a raised roof in "+lod,()=>{
 const scene=new Survey(lod);placeSixA(scene,"panorama");
 const geometry=scene.model().meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part.startsWith(prefix)).map(r=>({
  id:r.part,ink:m.material,points:Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount),i=>
   [m.positions[3*i]!,m.positions[3*i+1]!,m.positions[3*i+2]!] as const),
 })));
 const face=(edge:number,id:string)=>geometry.find(q=>q.id===prefix+"facade.0."+edge+"."+id)!;
 expect(geometry.filter(q=>q.id.endsWith(".ochreFascia"))).toHaveLength(3);
 // Preserve the original tile split, source contour, and published roof y.
 const roof=geometry.filter(q=>q.id===prefix+"roof").flatMap(q=>q.points);
 expect(roof).toHaveLength(part.roof.length);
 expect(roof.every(([x,y,z])=>y===part.height&&shell.map(xy).some(a=>Math.hypot(x-a[0],z-a[1])<.00002))).toBe(true);
 for(const i of [3,4,5]){
  const faceMesh=face(i,"wall"),band=face(i,"ochreFascia");
  expect(faceMesh.ink).toBe("real-cities:warmBrick");
  expect(face(i,"plinth").ink).toBe("real-cities:baseGray");
  const a=xy(shell[i]!),b=xy(shell[i+1]!),l=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const n=[(b[1]-a[1])/l,-(b[0]-a[0])/l] as const;
  expect(band.ink).toBe("real-cities:honey");
  expect(Math.max(...band.points.map(p=>Math.abs((p[0]-a[0])*n[0]+(p[2]-a[1])*n[1])))).toBeCloseTo(.78,4);
  expect(Math.max(...band.points.map(p=>p[1]))).toBeLessThan(part.height);
 }
 expect(face(7,"wall").ink).toBe("real-cities:rust");
 expect(face(9,"wall").ink).toBe("real-cities:rust");
 expect(face(4,"singleLight.glass.0")).toBeDefined();
 expect(face(4,"retailGroup.glass.0")).toBeDefined();
 expect(face(5,"retailEnd.glass.0")).toBeDefined();
 expect(geometry.some(q=>q.id.startsWith(prefix+"facade.0.4.pharmacyTitle"))).toBe(true);
 expect(geometry.filter(q=>q.id.startsWith(prefix+"facade.0.4.")&&q.id.includes(".bay."))).toHaveLength(0);
});
