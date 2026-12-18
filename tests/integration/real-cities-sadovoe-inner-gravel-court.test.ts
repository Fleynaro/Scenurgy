import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeInnerGravelCourt,sadovoeInnerGravelCourtGeometry as g,sadovoeInnerGravelCourtSource as r,sadovoeInnerGravelCourtTiles as trim} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-inner-gravel-court";

describe("two public gravel aprons of the inner Sadovoe court",()=>{
 it("takes the geometry from two photo-fit aprons without duplicate streets and paths",()=>{
  expect(g.areasM2.west).toBeGreaterThan(280);expect(g.areasM2.inner).toBeGreaterThan(800);
  expect(g.areasM2.walk).toBeGreaterThan(6);expect(g.areasM2.soil).toBeGreaterThan(40);
  expect(g.existingSurfaceOverlapM2).toBe(0);expect(g.buildingOverlapM2).toBe(0);
  expect(g.roadOrRoutingChanged).toBe(false);expect(r.authorizedParkingCount).toBeNull();
  expect(r.witnesses).toHaveLength(7);
 });
 it("lifts only the three local tile surfaces and never duplicates their geometry",()=>{
  const keys=["x2-z-4","x3-z-3","x3-z-4"];
  expect(Object.keys(g.cells)).toEqual(keys);
  for(const [id,p] of Object.entries(g.cells))for(const kind of ["west","inner","walk","soil"] as const){
   for(const [x,z] of (((p as Record<string,number[][][]>)[kind])??[]).flat()){
    const n=id==="x3-z-3"?-288:-384,e=id==="x2-z-4"?192:288;
    expect(x).toBeGreaterThanOrEqual(e-.00001);expect(x).toBeLessThanOrEqual(e+96.00001);
    expect(z).toBeGreaterThanOrEqual(n-.00001);expect(z).toBeLessThanOrEqual(n+96.00001);
   }
  }
  const n=drawSadovoeInnerGravelCourt(new Survey("near"));
  const m=drawSadovoeInnerGravelCourt(new Survey("mid")), f=drawSadovoeInnerGravelCourt(new Survey("far"));
  expect(n.sections).toBe(20);expect(n.trees).toBe(4);expect(g.minPedestrianClearWidthM).toBeGreaterThan(1.75);
  expect(f.sections).toBe(n.sections);expect(f.triangles).toBe(n.triangles);
  expect(n.grains).toBeGreaterThan(m.grains);expect(m.grains).toBeGreaterThan(900);expect(f.grains).toBe(0);
 });
 it("trims only the shown end; original axes and reverse order are both supported",()=>{
  const line=[[27033,-28800],[26710,-33063]] as const, older=[[24360,-27671],[25789,-27885]] as const;
  const a={key:"15/21491/9903",available:true,sourceCount:1,buildings:[],streets:[{id:"10020420",kind:"walk" as const,cls:"10_pedestrian",ref:261,lines:[line,older]}]};
  const b={...a,key:"15/21490/9903"};
  const [picked,notPicked]=trim([a,b]);
  expect(notPicked).toBe(b);
  expect(picked?.streets[0]?.lines?.[0]).toEqual([[27033,-28800],[26726,-32846]]);
  expect(picked?.streets[0]?.lines?.[1]).toBe(older);
  expect(a.streets[0]?.lines[0]).toBe(line);
  const rev={...a,streets:[{...a.streets[0]!,lines:[[line[1],line[0]]]}]};
  expect(trim([rev])[0]?.streets[0]?.lines?.[0]).toEqual([[26726,-32846],[27033,-28800]]);
 });
});
