import {expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {brickSideParkingCell,brickSideParkingEvidence,brickSideParkingRoadEdge,brickSideParkingSlots,drawBrickSideParking} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/brick-side-parking";
it("matches immutable shop wall, road direction and single appropriate game cell",()=>{
 const t=areaTiles.find(t=>t.key===brickSideParkingEvidence.tile)!;
 const road=t.streets.find(f=>f.id===brickSideParkingEvidence.road)!;
 const shop=t.buildings.find(b=>b.id===brickSideParkingEvidence.store)!;
 expect(road.kind).toBe("road");expect(road.cls).toBe("8");
 const ground=road.lines![0]!.map(([x,n])=>[x/100,n/100]);
 const b=brickSideParkingEvidence.roadCentre;
 expect(ground).toContainEqual(b[0]);expect(ground).toContainEqual(b[1]);
 const polygon=shop.parts[0]!.polys[0]!.rings[0]!.map(([x,n])=>[x/100,n/100]);
 for(const p of brickSideParkingEvidence.southWall)expect(polygon).toContainEqual(p);
 expect(drawBrickSideParking(new Survey("near"),areaTiles,"x4-z-3").brickSidePoses).toBe(0);
 expect(drawBrickSideParking(new Survey("near"),[t].map(x=>({...x,buildings:[]})),brickSideParkingCell).brickSideMarks).toBe(0);
 for(const lod of ["near","mid","far"] as const){
  const s=new Survey(lod);expect(drawBrickSideParking(s,areaTiles,brickSideParkingCell)).toEqual({brickSideMarks:3,brickSidePoses:2});
  const m=s.model().meshes.find(m=>m.part==="realcity.roadWingTarmac")!;
  expect(m.indices.length).toBe(15);
  for(let i=0;i<m.positions.length;i+=3){
   const e=m.positions[i]!,n=m.positions[i+2]!;
   expect(e).toBeGreaterThan(376.35);expect(e).toBeLessThan(384);
   expect(n).toBeGreaterThan(brickSideParkingRoadEdge(e)-.0001);
  }
 }
});
it("keeps the two review-only trial envelopes behind the pavers and off the through road",()=>{
 expect(brickSideParkingSlots).toHaveLength(2);
 for(const s of brickSideParkingSlots){
  const [e,,n]=s.position,angle=s.yawDegrees*Math.PI/180,d=Math.sin(angle),l=Math.cos(angle);
  expect(s.access).toBe("clearance-review");expect(s.autoPlace).toBe(false);
  for(const u of [-1,1])for(const v of [-1,1]){
   const h=s.footprintCheck.lengthM/2,k=s.footprintCheck.widthM/2;
   const x=e+u*d*h+v*l*k,z=n+u*l*h-v*d*k;
   expect(z).toBeGreaterThan(brickSideParkingRoadEdge(x)+.3);
   const [[a,b],[c,d1]]=brickSideParkingEvidence.southWall;
   expect(z).toBeLessThan(b+(d1-b)*(x-a)/(c-a)-1.24);
  }
 }
});
