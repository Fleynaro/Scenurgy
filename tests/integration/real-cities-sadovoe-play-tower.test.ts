import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoePlayTower,sadovoePlayTowerCell,sadovoePlayTowerEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-play-tower";
import raw from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import streamed from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x-2-z-2.json";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";

const whole=[raw as unknown as AreaTile],cut=streamed.tiles as unknown as AreaTile[];
function build(lod:LOD,src:readonly AreaTile[]=whole,cell?:string){
 const s=new Survey(lod),count=drawSadovoePlayTower(s,src,cell);return {count,meshes:s.model().meshes};
}
type Built=ReturnType<typeof build>;
function positions(o:Built,suffix:string){
 const ps:Array<[number,number,number]>=[];
 for(const m of o.meshes)for(const r of m.surfaces??[]){
  if(r.part!=="sadovoe.play1551111855."+suffix)continue;
  for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){
   const p=m.indices[i]!*3;ps.push([m.positions[p]!,m.positions[p+1]!,m.positions[p+2]!]);
  }
 }
 return ps;
}
const TRI=(a:Built)=>a.meshes.reduce((t,m)=>t+m.indices.length/3,0);
describe("Kondratovo Sadovoe twin play tower",()=>{
 it.each(["near","mid","far"] as const)("belongs to one actual game cell without changing original terrain at %s",lod=>{
  const result=build(lod);expect(result.count).toBe(1);
  expect(build(lod,cut,sadovoePlayTowerCell)).toStrictEqual(result);
  expect(build(lod,cut,"x-2-z-1").count).toBe(0);
  expect(build(lod,whole.map(t=>({...t,streets:[]}))).meshes).toHaveLength(0);
  expect(result.meshes.flatMap(m=>m.surfaces??[]).every(r=>r.part.startsWith("sadovoe.play1551111855."))).toBe(true);
  for(const m of result.meshes)for(let i=0;i<m.positions.length;i+=3){
   expect([Math.floor(m.positions[i]!/96),Math.floor(m.positions[i+2]!/96)]).toStrictEqual([-2,-2]);
  }
 });
 it("joins both bases to the deck and joins the chute to the deck, with surveyed toe on the ground",()=>{
  const result=build("near");
  const deck=positions(result,"bridge.deck"),base=positions(result,"roofa.platform"),other=positions(result,"roofb.platform");
  for(const member of [base,other]){
   const overlapX=(from:typeof deck,to:typeof deck)=>Math.min(Math.max(...from.map(p=>p[0])),Math.max(...to.map(p=>p[0])))-Math.max(Math.min(...from.map(p=>p[0])),Math.min(...to.map(p=>p[0])));
   expect(overlapX(deck,member)).toBeGreaterThan(.005);
   expect(Math.max(...deck.map(p=>p[1]))).toBeCloseTo(Math.max(...member.map(p=>p[1])),2);
  }
  const chute=positions(result,"chute.sheet");
  expect(Math.max(...chute.map(p=>p[1]))).toBeCloseTo(Math.max(...base.map(p=>p[1])),2);
  expect(Math.min(...chute.map(p=>p[1]))).toBeCloseTo(.09,3);
  const foot=positions(result,"chute.toeFoot"),toe=sadovoePlayTowerEvidence.slideToe;
  expect(Math.min(...foot.map(p=>p[1]))).toBeCloseTo(.019,3);
  expect(Math.min(...foot.map(p=>Math.hypot(p[0]-toe[0],p[2]-toe[1])))).toBeLessThan(.27);
  const supports=positions(result,"roofa.post"),roof=positions(result,"roofa.pitch");
  expect(Math.max(...supports.map(p=>p[1]))).toBeCloseTo(Math.min(...roof.map(p=>p[1])),2);
  expect(Math.min(...supports.map(p=>p[1]))).toBeCloseTo(.019,3);
 });
 it("keeps the distinct twin silhouettes at distance while reducing geometry",()=>{
  const near=build("near"),mid=build("mid"),far=build("far");
  expect(TRI(near)).toBeGreaterThan(TRI(mid));expect(TRI(mid)).toBeGreaterThan(TRI(far));
  expect(positions(far,"roofa.pitch")).toHaveLength(12);
  expect(positions(far,"roofb.pitch")).toHaveLength(12);
  expect(positions(far,"chute.sheet").length).toBeGreaterThan(10);
  expect(positions(far,"roofa.rib")).toHaveLength(0);
  expect(positions(near,"roofa.rib").length).toBeGreaterThan(20);
 });
});
