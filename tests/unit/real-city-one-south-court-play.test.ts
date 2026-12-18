import {describe,expect,it} from "vitest";
import {Survey,type LOD,type XZ} from "../../asset-packs/real-cities/construction/observed-model";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {drawOneSouthCourt,oneSouthCourtCells,oneSouthCourtEvidence,oneSouthCourtObjects}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/one-south-court-play";

const prefix="kondratovo.105867642.courtyardPlay.";
const draw=(lod:LOD,cell?:string)=>{
 const s=new Survey(lod),result=drawOneSouthCourt(s,areaTiles,cell),meshes=s.model().meshes;
 return {meshes,result};
};
function geometry(scene:ReturnType<typeof draw>,prefixMatch=prefix){
 return scene.meshes.flatMap(m=>(m.surfaces??[]).filter(s=>s.part.startsWith(prefixMatch)).flatMap(s=>
  Array.from({length:s.indexCount},(_,i)=>{const v=m.indices[s.firstIndex+i]!*3;
   return {id:s.part,x:m.positions[v]!,y:m.positions[v+1]!,z:m.positions[v+2]!};
  })));
}
function positionKey(p:ReturnType<typeof geometry>[number]){return [p.id,p.x,p.y,p.z].join("|");}
function gapToLine(p:XZ,line:readonly (readonly [number,number])[]){
 let closest=Infinity;
 for(let i=1;i<line.length;i++){
  const [x0,z0]=line[i-1]!,[x1,z1]=line[i]!,x=x0/100,z=z0/100,dx=(x1-x0)/100,dz=(z1-z0)/100;
  const d=dx*dx+dz*dz;if(!d)continue;
  const u=Math.max(0,Math.min(1,((p[0]-x)*dx+(p[1]-z)*dz)/d));
  closest=Math.min(closest,Math.hypot(p[0]-x-u*dx,p[1]-z-u*dz));
 }return closest;
}
describe("Kondratovo 105867642 observed courtyard play pockets",()=>{
 it.each(["near","mid","far"] as const)("identical assets in assembled and physical-cell %s paths",lod=>{
  const all=draw(lod),w=draw(lod,oneSouthCourtCells[0]),e=draw(lod,oneSouthCourtCells[1]);
  expect(w.result).toEqual({courtPlayObjects:2,courtPlayBedSlices:1});
  expect(e.result).toEqual({courtPlayObjects:5,courtPlayBedSlices:2});
  expect(all.result).toEqual({courtPlayObjects:7,courtPlayBedSlices:3});
  expect(geometry(all).map(positionKey).sort()).toEqual([...geometry(w),...geometry(e)].map(positionKey).sort());
  expect(geometry(w,prefix+"earth.").every(p=>p.x<=384)).toBe(true);
  expect(geometry(e,prefix+"earth.").every(p=>p.x>=384)).toBe(true);
  expect(new Set(geometry(w,prefix+"earth.west").filter(p=>p.x===384).map(x=>x.z))).toEqual(new Set(geometry(e,prefix+"earth.west").filter(p=>p.x===384).map(x=>x.z)));
 });
 it("keeps ground-contact supports, honest heights and original adjacent road/walk lines unobstructed",()=>{
  const sourceIds=new Set<string>([...oneSouthCourtEvidence.walks,...oneSouthCourtEvidence.drives]);
  const m=draw("near"), features=areaTiles.flatMap(t=>t.streets).filter(o=>sourceIds.has(o.id));
  for(const q of geometry(m,prefix+"earth."))for(const f of features)for(const l of f.lines??[])
    expect(gapToLine([q.x,q.z],l)).toBeGreaterThan(f.kind==="walk"?.74:1.90);
   const screen=geometry(m,prefix+"tower.screenFoot.");
   expect(screen.length).toBeGreaterThan(0);
   expect(Math.min(...screen.map(q=>q.y))).toBeCloseTo(0,4);
  for(const [id,p] of Object.entries(oneSouthCourtObjects)){
   const points=geometry(m,prefix+id+".");
   expect(points.length).toBeGreaterThan(0);
   expect(points.every(q=>[q.x,q.y,q.z].every(Number.isFinite))).toBe(true);
   const floor=Math.min(...points.map(p=>p.y));
   expect(floor).toBeLessThanOrEqual(.018);
   expect(floor).toBeGreaterThan(-.049);
   for(const g of points) {
    // Leaf canopy may cross a walk above head level; trunks and play equipment may not.
    if(g.y>2.65&&(id==="westSpruce"||id==="eastSpruce"))continue;
    for(const f of features)for(const l of f.lines??[])
      expect(gapToLine([g.x,g.z],l)).toBeGreaterThan(f.kind==="walk"?.74:1.90);
   }
   expect(points.some(q=>Math.hypot(q.x-p.at[0],q.z-p.at[1])<.8)).toBe(true);
  }
 });
 it("requires the actual geometry keys and declares no hidden street objects",()=>{
  const empty=new Survey("near");
  expect(drawOneSouthCourt(empty,[])).toEqual({courtPlayObjects:0,courtPlayBedSlices:0});
  expect(draw("near","x2-z-5").result.courtPlayObjects).toBe(0);
  expect(geometry(draw("near")).some(x=>/parkedCar|pedestrianAgent|depictedPerson/.test(x.id))).toBe(false);
  expect(geometry(draw("far")).length/3).toBeLessThan(1250);
  expect(geometry(draw("mid")).length/3).toBeLessThan(5500);
  expect(geometry(draw("near")).length/3).toBeLessThan(14500);
  expect(geometry(draw("far")).length).toBeLessThan(geometry(draw("mid")).length);
  expect(geometry(draw("mid")).length).toBeLessThan(geometry(draw("near")).length);
 });
});
