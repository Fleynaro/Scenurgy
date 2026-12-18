import {describe,expect,it} from "vitest";
import {eightWestFrontageParkingSlots as slots} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/north-central-draft/parking-eight-west";
import cache from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/north-central-draft/eight-west-frontage.generated.json";
const contains=(t:number[][],x:number,z:number)=>{
 const cross=(a:number[],b:number[])=>(b[0]!-a[0]!)*(z*1000-a[1]!)-(b[1]!-a[1]!)*(x*1000-a[0]!);
 const c=[cross(t[0]!,t[1]!),cross(t[1]!,t[2]!),cross(t[2]!,t[0]!)];return c.every(s=>s>=-.0001)||c.every(s=>s<=.0001);
};
describe("Kondratovo 8A public commercial frontage parking observations",()=>{
 it("locates every saved virtual observation inside its own separately drawn native parking pocket, not on the road",()=>{
  expect(new Set(slots.map(c=>c.id)).size).toBe(17);
  expect(["2073059","3873101","4708161"].map(k=>slots.filter(s=>s.pocketBorderId===k).length)).toEqual([8,5,4]);
  for(const s of slots){const k=("pocket."+s.pocketBorderId) as keyof typeof cache.areaM2;
   const triangles=Object.values(cache.cells).flatMap(c=>(c as Record<string,{triangles:number[][][]}>)[k]?.triangles??[]);
   expect(triangles.some(t=>contains(t,s.position[0],s.position[2]))).toBe(true);
   const rad=s.yawDegrees*Math.PI/180,tx=Math.cos(rad),tz=-Math.sin(rad),dx=Math.sin(rad),dz=Math.cos(rad);
   const corners=[[-1.9,-.81],[-1.9,.81],[1.9,.81],[1.9,-.81]];
   expect(corners.every(([a,b])=>triangles.some(t=>contains(t,s.position[0]+a!*dx+b!*tx,s.position[2]+a!*dz+b!*tz)))).toBe(s.footprintWithinSurfacedPocket);
   expect(s.approxCentreToRoadEdgeM).toBeGreaterThan(.70);expect(s.position[1]).toBe(0);
   expect(new Set(s.source).size).toBeGreaterThanOrEqual(2);expect(s.angularSeparationDeg).toBeGreaterThan(15);
   expect(s.autoPlace).toBe(false);expect(s.sourceAreaId).toBe("11852634");
   if(s.source.length>2){expect(s.crossViewResidualM).not.toBeNull();expect(s.crossViewResidualM!).toBeLessThan(.45);}
   else expect(s.crossViewResidualM).toBeNull();
   expect(s.uncertainty.headingDegrees).toBe(s.headingPolarityReviewed?23:180);
   for(const a of slots)if(s.id!==a.id)expect(Math.hypot(s.position[0]-a.position[0],s.position[2]-a.position[2])).toBeGreaterThan(1.86);
  }
  expect(slots.filter(s=>s.footprintWithinSurfacedPocket).length).toBe(11);
  expect(slots.some(s=>!s.headingPolarityReviewed)).toBe(true);expect(slots.some(s=>s.yawDegrees>250)).toBe(true);
 });
});
