import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {owner as tower} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/upper-mulyanska-public-corner/g4046114838";
import {drawUpperMulyanskaPublicCorner as draw,upperMulyanskaPublicCornerBounds as bounds,upperMulyanskaPublicCornerOwners as owners,upperMulyanskaPublicCornerEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/upper-mulyanska-public-corner";
import g from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/upper-mulyanska-public-corner/grounds.generated.json";
import south from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/upper-mulyanska-tower-court/grounds.generated.json";
import north from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9900/northeast-mulyanka-east-residential/generated.json";
function covered(layers:readonly number[][][],[x,z]:readonly number[]){
 return layers.some(tri=>{
  const ds=tri.map(([a,b],i)=>{
   const [c,d]=tri[(i+1)%3]!;
   return (c!-a!)*(z!-b!)-(d!-b!)*(x!-a!);
  });
  return ds.every(q=>q>=-.003)||ds.every(q=>q<=.003);
 });
}
describe("upper Second Mulyanskaya public corner",()=>{
 it("continues the two actual public approaches and the footway without duplicating existing triangles",()=>{
  const paved=Object.values(g.cells).flatMap(c=>c.sourceRoad);
  const southTris=Object.values(south.cells).flatMap(c=>c.sourceAccess);
  const northTris=Object.values(north.cells).flatMap(c=>("road" in c?c.road??[]:[]).map(t=>t.map(p=>p.map(x=>x/1000))));
  const [sx,sz]=e.joins.previousSouth as [number,number];
  expect(covered(southTris,[sx,sz-.35])).toBe(true);
  expect(covered(paved,[sx,sz+.35])).toBe(true);
  for(let i=-12;i<=12;i++)expect(covered([...southTris,...paved],[sx,sz+i*.025])).toBe(true);
  const oldCrosswalks=Object.values(north.cells).flatMap(c=>("walk" in c?c.walk??[]:[]).map(t=>t.map(p=>p.map(x=>x/1000))));
  const [nx,nz]=e.joins.confirmNorth as [number,number];
  // The axis bends at this junction. Test along the original approach, not
  // a fixed ENU X that runs into the already-owned transverse Kufonina road.
  const along=(f:number):[number,number]=>[nx+f*(f<0?-.12236:.08648),nz+f];
  expect(covered(paved,along(-3))).toBe(true);
  expect(covered(northTris,along(.35))).toBe(true);
  for(let i=-56;i<=8;i++)expect(covered([...paved,...northTris,...oldCrosswalks],along(i*.25))).toBe(true);
  expect(covered(paved,e.joins.confirmSouth)).toBe(true);
  expect(covered(paved,e.joins.confirmEast)).toBe(true);
  expect(covered(paved,e.joins.pavedFoot)).toBe(true);
  expect(e.pavingM2.sourceParking).toBeGreaterThan(1800);
  expect(e.pavingM2.sourceFootway).toBeGreaterThan(75);
 });
 it("places four measured bodies under three owners and respects far facade density",()=>{
  expect(owners.map(r=>r.id)).toEqual(["4046114838","4714064923","4714068473"]);
  expect(owners.flatMap(r=>r.sourceM)).toEqual([60,15,3,3]);
  expect(owners.filter(r=>r.panoramaMatch).map(r=>r.id)).toEqual(["4046114838"]);
  const a=new Survey("near"),b=new Survey("near","mid",true),raw=new Survey("near");
  const x=tower.place(a),y=tower.place(raw,"archive");tower.place(b);
  expect(x.archivedParts).toBe(2);expect(x.exactWallEdges).toBe(y.exactWallEdges);
  expect(x.displayedRoofMaxM).toBe(60);expect(x.verifiedPublicStations).toBe(6);
  const tags=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(v=>v.partType)??[]);
  expect(tags(a)).toContain("real-cities:viewMulyanskaRussetSpandrel");
  expect(tags(b)).toContain("real-cities:viewMulyanskaRussetSpandrel");
  expect(tags(b)).not.toContain("real-cities:viewMulyanskaMullion");
  expect(tags(raw)).not.toContain("real-cities:viewMulyanskaRussetSpandrel");
  for(const lod of ["near","mid","far"] as const){
   const f=new Survey(lod);
   expect(Object.keys(bounds).reduce((n,id)=>n+draw(f,id,true,lod!=="far"),0)).toBe(3);
  }
 });
});
