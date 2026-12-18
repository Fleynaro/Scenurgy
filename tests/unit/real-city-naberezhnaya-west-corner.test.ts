import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawWestConnectorCorner as draw,westConnectorCorner as data} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-west-link/west-connector-corner";
import {drawNaberezhnayaWestLink} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-west-link";
const get=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]).filter(n=>n.part.startsWith("kondratovo.slobCorner."));
const count=(s:Survey,key:string)=>get(s).filter(a=>a.part.endsWith("."+key)).reduce((a,r)=>a+r.indexCount/3,0);
describe("Public green corner on the existing Slobodskaya junction",()=>{
 it("binds two real roads and one boundary without covering either asphalt or older greenery",()=>{
  expect(data.roads).toEqual(["16017385","12000278"]);expect(data.fenceIndex).toBe(642);
  expect(data.areaM2).toBeGreaterThan(30);expect(data.deltaRoadM2).toBe(0);
  expect(data.olderGroundOverlapM2).toBe(0);expect(data.roadContactM).toBeGreaterThan(8);
  expect(data.bounds[0]).toBeGreaterThan(480);expect(data.bounds[3]).toBeLessThan(192);
  expect(data.wornCurb.every(([e,n,tx,tz,w,d,h])=>e!>480&&n!<192&&Math.abs(Math.hypot(tx!,tz!)-1)<1e-5&&w!<.88&&d!<.14&&h!<.12)).toBe(true);
 });
 it("keeps the public corner even when archive building shells are disabled",()=>{
  const near=new Survey("near"),mid=new Survey("mid"),far=new Survey("far"),other=new Survey("near");
  drawNaberezhnayaWestLink(near,"x5-z1",false,false);draw(mid,"x5-z1"); draw(far,"x5-z1"); draw(other,"x4-z1");
  expect(count(near,"curb")).toBeGreaterThan(60);
  expect(count(near,"grass")).toBeGreaterThan(count(mid,"grass"));
  expect(count(far,"grass")).toBe(0);expect(count(far,"lawn")).toBeGreaterThan(0);
  expect(get(other)).toHaveLength(0);
  expect(get(near).every(r=>!/gate|access|parking|door/i.test(r.part))).toBe(true);
 });
});
