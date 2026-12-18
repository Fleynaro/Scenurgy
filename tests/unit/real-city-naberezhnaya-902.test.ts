import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthNaberezhnaya,northNaberezhnayaHouses,northNaberezhnayaSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-north";
import {naberezhnaya902Source as src} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-north/review-1580377784";
const area=(t:number[][])=>Math.abs(t.reduce((sum,a,i)=>{const b=t[(i+1)%t.length]!;return sum+a[0]!*b[2]!-b[0]!*a[2]!;},0))/2;
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
const own=(s:Survey)=>parts(s).filter(n=>n.startsWith("kondratovo.naber902."));
describe("Naberezhnaya single-source house with three observed roof lights",()=>{
 it("binds two real stations and the fitted hipped roof to the original source outline",()=>{
  expect(src.observations).toHaveLength(2);expect(src.distanceM).toEqual([84.52,87.69]);
  expect(src.sourceHeightM).toBe(6);expect(src.crestEstimateM).toBeCloseTo(12.2,5);
  const geom=src.sourceParts.find(p=>p.id===src.sourceMain)!.polys[0]!;
  for(const [i,[x,z]] of geom.rings[0]!.entries()){
   const p=src.borders[i]![0]!;expect(p[0]).toBeCloseTo(x!/100,5);expect(p[2]).toBeCloseTo(z!/100,5);
  }
  expect(src.roof.reduce((s,t)=>s+area(t),0)).toBeCloseTo(src.areaM2,4);
  expect(src.roofLights).toHaveLength(3);
 });
 it("shows three confirmed upper windows and no duplicate rough owner, gates or invented access",()=>{
  const near=new Survey("near"),far=new Survey("far"),reviewed=new Survey("near"),overview=new Survey("far");
  drawNorthNaberezhnaya(near,"x5-z2");drawNorthNaberezhnaya(far,"x5-z2");
  drawNorthNaberezhnaya(reviewed,"x5-z2",false,false);drawNorthNaberezhnaya(overview,"x5-z2",true,false);
  for(const s of [near,far,reviewed,overview]){
   expect(own(s).filter(n=>n.endsWith("1580395114.roof"))).toHaveLength(1);
   expect(parts(s).some(n=>n.startsWith("rough1580377784"))).toBe(false);
  }
  expect(own(near).filter(n=>n.includes(".glass")).every(n=>n.includes("wall5"))).toBe(true);
  expect(own(near).filter(n=>n.includes(".glass"))).toHaveLength(3);
  expect(own(near).filter(n=>n.includes(".sky"))).toHaveLength(3);
  expect(own(near).some(n=>n.includes("6986040890"))).toBe(true);
  expect(own(reviewed).some(n=>n.includes("6986040890"))).toBe(false);
  expect(own(far).some(n=>n.includes(".sky")||n.includes(".glass"))).toBe(false);
 });
 it("keeps literal archive metres and one existing standalone card",()=>{
  expect(northNaberezhnayaSource.owners.filter(o=>o.id===src.id).map(o=>o.cell)).toEqual(["x5-z2"]);
  const card=northNaberezhnayaHouses["1580377784"].card;
  expect(card.id).toBe("perm-kondratovo-rough-1580377784");
  const raw=card.build({lod:"near",heightMode:"archive"});
  expect(raw.facts?.maxHeightM).toBe(6);
  expect(card.build({lod:"near",heightMode:"panorama"}).facts?.crestEstimateM).toBe(12.2);
 });
});
