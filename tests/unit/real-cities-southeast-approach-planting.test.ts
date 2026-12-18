import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSoutheastGreenEdges,southeastApproachBands as bands,southeastGreenCells as cells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/southeast-approach-planting";
import type {AreaTile,CM} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import tile from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/archive-inventory.json";
import court from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x4-z-5.json";
import annex from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x3-z-4.json";
const tiles=[tile] as unknown as readonly AreaTile[];
const viewed=(s:Survey)=>[...new Set(s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part.replace(/\.(lowSpray|sprays|wm|attachedLeaves|soil)$/,""))))].sort();
function dist(e:number,n:number,a:CM,b:CM){
 const ax=a[0]/100,az=a[1]/100,x=b[0]/100-ax,z=b[1]/100-az;
 const j=Math.max(0,Math.min(1,((e-ax)*x+(n-az)*z)/(x*x+z*z||1)));
 return Math.hypot(e-ax-j*x,n-az-j*z);
}
describe("Southeast court and brick annex approach greenery",()=>{
 it("shows all five confirmed envelope groups without repeats in two game cells",()=>{
  const whole=new Survey("mid"),a=new Survey("mid"),b=new Survey("mid");
  expect(drawSoutheastGreenEdges(whole,tiles)).toEqual({southeastCourtPlantingBands:3,southeastAnnexPlantingBands:2});
  expect(drawSoutheastGreenEdges(a,court.tiles as unknown as readonly AreaTile[],cells[0])).toEqual({southeastCourtPlantingBands:3,southeastAnnexPlantingBands:0});
  expect(drawSoutheastGreenEdges(b,annex.tiles as unknown as readonly AreaTile[],cells[1])).toEqual({southeastCourtPlantingBands:0,southeastAnnexPlantingBands:2});
  expect(viewed(whole)).toEqual([...viewed(a),...viewed(b)].sort());
  expect(viewed(whole)).toHaveLength(bands.length);
  expect(new Set(whole.model().meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part.endsWith(".soil")).map(r=>r.part))).size).toBe(2);
 });
 it("does not grow onto alternate layout geometry when the source owner or a needed footway is missing",()=>{
  const absent=tiles.map(t=>({...t,streets:t.streets.filter(f=>f.id!=="10072375"),buildings:t.buildings.filter(b=>b.id!=="1580506084")}));
  const s=new Survey("near");expect(drawSoutheastGreenEdges(s,absent)).toEqual({southeastCourtPlantingBands:0,southeastAnnexPlantingBands:0});
  expect(viewed(s)).toHaveLength(0);
 });
 it.each(["near","mid","far"] as const)("keeps every low leaf and crown vertex off the existing narrow walks on %s",lod=>{
  const s=new Survey(lod);drawSoutheastGreenEdges(s,tiles);const walk=tiles.flatMap(t=>t.streets).filter(f=>["10072375","5921323","5919838"].includes(f.id)).flatMap(f=>f.lines??[]);
  const driving=tiles.flatMap(t=>t.streets).filter(f=>["14816743","18975890"].includes(f.id)).flatMap(f=>f.lines??[]);
  let nearest=Infinity,driveClearance=Infinity,n=0;
  for(const m of s.model().meshes){n+=m.indices.length/3;expect(m.positions.every(Number.isFinite)).toBe(true);
   for(let i=0;i<m.positions.length;i+=3){
    const e=m.positions[i]!,z=m.positions[i+2]!;
    for(const l of walk)for(let k=1;k<l.length;k++)nearest=Math.min(nearest,dist(e,z,l[k-1]!,l[k]!));
    if(m.positions[i+1]!<2.1)for(const l of driving)for(let k=1;k<l.length;k++)driveClearance=Math.min(driveClearance,dist(e,z,l[k-1]!,l[k]!));
   }
  }
  expect(nearest).toBeGreaterThan(.8);expect(driveClearance).toBeGreaterThan(2.1);expect(n).toBeGreaterThan(30);expect(n).toBeLessThan(lod==="far"?2500:15000);
 });
});
