import {describe,it,expect} from "vitest";
import {buildSurfaces} from "../../asset-packs/real-cities/perm/kondratovo/street-surface";
import {survey} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/survey";
import {parkingBayOutline} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/parking-bay";
import {parkingSlots} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/street-observations";
import {nativeModel} from "../../asset-packs/real-cities/perm/kondratovo/native-frame";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {roadSign} from "../../asset-packs/real-cities/signs/public-street-signs";
import type {PlanPoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
describe("Photographed public street evidence",()=>{
 it("binds two-colour paint to the matching physical crossing, not every nearby one",()=>{
  const models=buildSurfaces(survey,"streets").meshes;
  const yellow=models.filter(m=>m.material==="weathered-yellow-marking");
  expect(yellow).toHaveLength(1);expect(yellow[0]!.part).toContain("road-13263930-");
  expect(models.filter(m=>m.material==="crosswalk-paint")).toHaveLength(3);
  expect(models.some(m=>m.material==="unmarked-bay-asphalt")).toBe(true);
 });
 it("fits each observed parking pose between genuine photographed and vector-supported bounds",()=>{
  const polygon=parkingBayOutline(survey.objects)!;expect(polygon.length).toBeGreaterThanOrEqual(4);
  const inside=([x,z]:PlanPoint)=>{let hit=false;for(let i=0;i<polygon.length;i++){
    const a=polygon[i]!,b=polygon[(i+1)%polygon.length]!;
    if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;};
  for(const s of parkingSlots)expect(inside([s.position[0],s.position[2]])).toBe(true);
  for(const id of ["1667472","2261438"]){for(const [x,z] of survey.objects.find(f=>f.id===id)!.paths[0]!)expect(inside([x,z])).toBe(false);}
  expect(parkingBayOutline(survey.objects.filter(f=>f.id!=="2515237"))).toBeUndefined();
 });
 it("keeps the parking P readable from its actual front, not P reversed by ENU conversion",()=>{
  const draw=new Survey("near");roadSign(draw,"letter","parking",0,0,90);const sign=nativeModel(draw.model());
  const coord=(part:string)=>{const values:number[]=[];for(const m of sign.meshes)for(const r of m.surfaces??[]){
   if(!r.part.endsWith(part))continue;for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++)values.push(-m.positions[m.indices[i]!*3+2]!); // native viewer on east: right is north (-Z).
  }expect(values.length).toBeGreaterThan(0);return values.reduce((x,y)=>x+y,0)/values.length;};
  expect(coord(".P-stem")).toBeLessThan(coord(".P-round2"));
 });
});
