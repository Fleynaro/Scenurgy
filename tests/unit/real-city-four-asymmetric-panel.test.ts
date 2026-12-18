import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/four-loggias-east.json";
import {houseFourLoggiasEast} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/four-loggias-east";

const part=source.parts[0]!,root="kondratovo."+source.group+"."+part.id;
const w=(i:number,key:string)=>root+".wall.0."+i+"."+key;
const ring=part.rings[0]!.map(p=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!));
function render(lod:"near"|"mid"|"far",mode:"archive"|"panorama"="panorama"){
 const d=new Survey(lod),facts=houseFourLoggiasEast.place(d,mode),m=d.model();
 const refs=m.meshes.flatMap(mesh=>(mesh.surfaces??[]).map(r=>({mesh,r})));
 const points=(key:string)=>refs.filter(x=>x.r.part===key).flatMap(({mesh,r})=>Array.from({length:r.indexCount},(_,ix)=>{
  const t=mesh.indices[r.firstIndex+ix]!*3;return [mesh.positions[t]!,mesh.positions[t+1]!,mesh.positions[t+2]!] as const;
 }));
 return {facts,m,refs,points};
}
const mean=(a:ReadonlyArray<readonly [number,number,number]>,axis:0|1|2)=>
 (Math.min(...a.map(v=>v[axis]))+Math.max(...a.map(v=>v[axis])))*.5;
function uOf(q:ReadonlyArray<readonly [number,number,number]>,edge:number){
 const a=ring[edge]!,b=ring[(edge+1)%ring.length]!,e=b[0]-a[0],n=b[1]-a[1];
 return ((mean(q,0)-a[0])*e+(mean(q,2)-a[1])*n)/Math.hypot(e,n);
}
describe("Kondratovo east No. 4, asymmetric panel elevations",()=>{
 it("restores only the two street stacks and three broader courtyard stacks",()=>{
  const {facts,refs,points}=render("near");
  expect(facts.facadeObservations).toBe(7);
  const stackKeys=(edge:number)=>new Set(refs.map(v=>v.r.part).filter(p=>p.startsWith(w(edge,"longLoggia.")))
   .map(p=>p.slice(w(edge,"longLoggia.").length).split(".")[0]));
  expect(stackKeys(1)).toEqual(new Set(["eastRed","eastLight"]));
  expect(stackKeys(3)).toEqual(new Set(["westSouth","westMiddle","westNorth"]));
  expect(uOf(points(w(1,"longLoggia.eastRed.1.casing")),1)).toBeCloseTo(18.47,4);
  expect(uOf(points(w(1,"longLoggia.eastLight.1.casing")),1)).toBeCloseTo(40.58,4);
  expect(points(w(1,"longLoggia.eastRed.2.openRail"))).toHaveLength(6);
  expect(points(w(1,"longLoggia.eastRed.2.casing"))).toHaveLength(0);
  expect(refs.find(a=>a.r.part===w(1,"field"))?.mesh.material).toBe("real-cities:kondratovoFourSand");
  expect(points(w(1,"precastJoint.0"))).toHaveLength(6);
  expect(points(w(3,"westStairLight.3.3.casing"))).toHaveLength(6);
  // Room windows must leave solid panel stock to the adjacent pair/stack
  // on these two straight planes. No overlapping frame patches in Near.
  for(const [edge,row] of [1,3].flatMap(e=>[0,1,2,3,4].map(y=>[e,y] as const))){
   const a=ring[edge]!,b=ring[(edge+1)%ring.length]!,e=b[0]-a[0],n=b[1]-a[1],l=Math.hypot(e,n);
   const names=refs.map(v=>v.r.part).filter(p=>
    ((p.startsWith(w(edge,"roomPair."))||p.startsWith(w(edge,"longLoggia.")))&&
      (p.endsWith("."+row+".casing")||p.endsWith("."+row+".openRail")))||
    (row===0&&p.startsWith(w(edge,"underStreetStack."))&&p.endsWith(".casing")));
   const runs=names.map(p=>{const along=points(p).map(([x,,z])=>((x-a[0])*e+(z-a[1])*n)/l);
    return [Math.min(...along),Math.max(...along)] as const;}).sort((x,y)=>x[0]-y[0]);
   for(let j=1;j<runs.length;j++)expect(runs[j]![0]-runs[j-1]![1],"edge "+edge+" course "+row).toBeGreaterThan(.13);
  }
 });
 it("keeps all four door pins, the exact rectangular archive roof, and the same picture at every LOD",()=>{
  expect(ring).toHaveLength(4);
  const counts=[];
  for(const lod of ["near","mid","far"] as const){
   const {facts,m,points}=render(lod);
   expect(facts.anchoredDoors).toBe(4);
   expect(facts.archiveRoofMaxM).toBe(15);
   expect(facts.renderedRoofMaxM).toBe(15);
   for(const [x,y,z] of points(root+".roof")){
    expect(y).toBe(15);
    expect(ring.some(([e,n])=>Math.hypot(e-x,n-z)<.00004)).toBe(true);
   }
   for(const [door,u] of [["2204235",6.696],["2204234",22.618],["2204233",37.631],["2204232",52.605]] as const){
    const leaf=points(w(3,"entry."+door+".leaf"));
    expect(leaf).toHaveLength(6);
    expect(uOf(leaf,3)).toBeCloseTo(u,2);
   }
   expect(points(w(0,"endLoggia.north.0.casing"))).not.toHaveLength(0);
   expect(points(w(2,"endLoggia.south.0.casing"))).not.toHaveLength(0);
   counts.push(m.meshes.reduce((sum,a)=>sum+a.indices.length/3,0));
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);expect(counts[1]).toBeGreaterThan(counts[2]!);expect(counts[2]).toBeLessThan(1400);
 });
});
