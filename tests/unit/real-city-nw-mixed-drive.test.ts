import {expect,it} from "vitest";
import {buildNorthwestMixedDrive,mixedDriveParking,mixedDriveSurvey,driveEdge} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/northwest-mixed-drive/index";
import {drivePoint,east,baseJ} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/northwest-mixed-drive/survey";
import {northwestRoadInspectors} from "../../asset-packs/real-cities/perm/kondratovo/stream/roads-nw";
import tile from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
const contains=(x:number,z:number,r:readonly(readonly number[])[])=>{let ok=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i]!,b=r[j]!;if((a[1]!>z)!==(b[1]!>z)&&x<(b[0]!-a[0]!)*(z-a[1]!)/(b[1]!-a[1]!)+a[0]!)ok=!ok;}return ok;};
const dist=(a:readonly number[],b:readonly number[])=>Math.hypot(a[0]!-b[0]!,a[2]!-b[2]!);
it("preserves both source roads, actual junction and smooth curved upstand and never plants outside the street-side owner",()=>{
 const a=tile.streets.find(s=>s.id==="19391052")!,b=tile.streets.find(s=>s.id==="18975695")!;
 for(const f of [a,b])expect(f.lines?.some(l=>l.some(([x,z])=>x===-19119&&z===-7435))).toBe(true);
 const R=3.25,from=-5.35,to=from+Math.PI*R/2,first=driveEdge(from,0,0),last=driveEdge(to,0,0);
 expect(dist(first,drivePoint(-5.35,2.1,0))).toBeLessThan(1e-8);expect(dist(last,drivePoint(-2.1,5.35,0))).toBeLessThan(1e-8);
 expect(dist(first,last)).toBeCloseTo(R*Math.sqrt(2),7);const centre=drivePoint(-5.35,5.35,0);
 for(let i=0;i<17;i++)expect(dist(centre,driveEdge(from+(to-from)*i/16,0,0))).toBeCloseTo(R,7);
 const mapped=tile.buildings.flatMap(b=>b.parts.flatMap(p=>p.polys.flatMap(a=>a.rings.slice(0,1))));
 for(const lod of ["near","mid","far"]as const){const obj=buildNorthwestMixedDrive(lod,mixedDriveSurvey.cell);
  for(const m of obj.meshes){for(let i=0;i<m.positions.length;i+=3){const x=m.positions[i]!,z=m.positions[i+2]!;
   if(!Number.isFinite(x+z)||Math.floor(x/96)!==-3||Math.floor(z/96)!==-1)throw Error("Outside game cell");
   if(mapped.some(r=>contains(x*100,z*100,r)))throw Error("Overlapping a source building");}
   for(const f of m.surfaces??[]){expect(f.part.startsWith("nw.drive19391052.")).toBe(true);}}
 }
 expect(buildNorthwestMixedDrive("near","x-2-z-1").meshes).toHaveLength(0);
});
it("contains only an unmarked shoulder, two independent opposed virtual poses and traceable map-versus-optical fitting",()=>{
 expect(mixedDriveParking).toHaveLength(2);const [west,eastPose]=mixedDriveParking;expect(west!.position[0]).toBeLessThan(eastPose!.position[0]-7);
 const delta=Math.abs(((west!.yawDegrees-eastPose!.yawDegrees+540)%360)-180);expect(delta).toBeCloseTo(180,7);
 for(const p of mixedDriveParking){expect(p.source).toHaveLength(3);expect(p.crossViewResidualM).not.toBeNull();expect(p.crossViewResidualM!).toBeLessThan(.8);
  expect(p.angularSeparationDeg).toBeGreaterThan(35);expect(p.adjustmentM).toBeGreaterThan(3);expect(p.adjustmentM).toBeLessThan(7.7);expect(p.autoPlace).toBe(false);
  const x=p.position[0]-baseJ[0],z=p.position[2]-baseJ[1],t=x*east[0]+z*east[1],d=x*east[1]-z*east[0];expect(d).toBeCloseTo(-3.29,6);
  for(const along of [-2.05,2.05])for(const out of [-.86,.86]){const U=t+along,V=d+out;expect(U).toBeGreaterThan(-26.8);expect(U).toBeLessThan(-5);expect(V).toBeLessThan(-2.1);expect(V).toBeGreaterThan(-4.52);}
 }
});
it("renders one independently selectable road with its mapped path intact, responsive meshes and no traffic or repeated asphalt",async()=>{
 const o=await northwestRoadInspectors["19391052"]();const a=await o.card.build({lod:"near",heightMode:"archive"}),n=await o.card.build({lod:"near"});
 expect(a.meshes.length).toBe(o.buildSurveyed().meshes.length);expect(n.facts?.sourceRoad).toBe("19391052");expect(n.facts?.unmarkedParkingPoses).toBe(2);expect(n.meshes.length).toBeGreaterThan(a.meshes.length);
 const ds=(["near","mid","far"]as const).map(lod=>{const mesh=buildNorthwestMixedDrive(lod,mixedDriveSurvey.cell).meshes;
 const parts=new Set(mesh.flatMap(m=>(m.surfaces??[]).map(s=>s.part)));expect(parts.has("nw.drive19391052.walk")).toBe(true);expect(parts.has("nw.drive19391052.curbCap")).toBe(true);
 expect(parts.has("nw.drive19391052.rail.top")).toBe(true);expect(parts.has("nw.drive19391052.northUnmarkedBay")).toBe(true);expect(parts.has("nw.drive19391052.cornerApron")).toBe(true);
 expect([...parts].filter(k=>k.includes(".green.")).length).toBeGreaterThan(4);expect([...parts].some(k=>/vehicle|carbody|paint/i.test(k))).toBe(false);
 return mesh.reduce((n,m)=>n+m.indices.length/3,0);});expect(ds[0]!).toBeGreaterThan(ds[1]!);expect(ds[1]!).toBeGreaterThan(ds[2]!);expect(ds[0]!).toBeLessThan(14000);console.log("NW residential drive native detail, Near/Mid/Far",ds);
});
