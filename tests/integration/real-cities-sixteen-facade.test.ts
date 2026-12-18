import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {houseSixteen,sixteenObservedFrontage as study} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/sixteen-west";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/sixteen-west.json";

const owner="kondratovo.57227895.";
const edge=(index:number)=>owner+study.principal+".wall.0."+index+".";
type Model=ReturnType<Survey["model"]>;
function build(lod:LOD,mode:"archive"|"panorama"){
  const s=new Survey(lod),facts=houseSixteen.place(s,mode),model=s.model();
  return {facts,model,parts:model.meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part))};
}
/** @param m Compiled model in the common ENU frame. @param filter Part ownership.
 * @returns Exact geometry in indexed triangle order across independent materials. */
function positions(m:Model,filter:(p:string)=>boolean){
  return m.meshes.flatMap(mesh=>(mesh.surfaces??[]).filter(r=>filter(r.part)).flatMap(r=>
    Array.from(mesh.indices.subarray(r.firstIndex,r.firstIndex+r.indexCount)).flatMap(i=>
      Array.from(mesh.positions.subarray(i*3,i*3+3)))));
}
/** @param m Mesh buffer in XYZ order. @returns Position pairs without elevation. */
function plan(m:number[]){
  const points=[];for(let i=0;i<m.length;i+=3)points.push([m[i],m[i+2]]);
  return points;
}
const count=(parts:string[],pattern:RegExp)=>parts.filter(p=>pattern.test(p)).length;
const triangleCount=(m:Model)=>m.meshes.reduce((sum,mesh)=>sum+mesh.indices.length/3,0);
describe("Kondratovo No. 16 checked exterior",()=>{
  it.each(["near","mid","far"] as const)("preserves both source contours and the mapped doorway in %s",lod=>{
    const a=build(lod,"archive"),b=build(lod,"panorama");
    for(const [part,archive,observed] of [[study.principal,21,25.8],[study.stairCrown,24,28.1]] as const){
      const predicate=(p:string)=>p===owner+part+".roof";
      const A=positions(a.model,predicate),B=positions(b.model,predicate);
      expect(A.length).toBeGreaterThan(0);
      expect(plan(B)).toStrictEqual(plan(A));
      expect(Math.max(...A.filter((_,i)=>i%3===1))).toBeCloseTo(archive,4);
      expect(Math.max(...B.filter((_,i)=>i%3===1))).toBeCloseTo(observed,4);
    }
    const crownWall=positions(b.model,p=>p.startsWith(owner+study.stairCrown+".wall."));
    expect(Math.min(...crownWall.filter((_,i)=>i%3===1))).toBeCloseTo(25.8,4);
    expect(b.parts).not.toContain(owner+study.stairCrown+".base");
    expect(a.parts).toContain(owner+study.stairCrown+".base");
    expect(source.doors.map(a=>a.source[2])).toStrictEqual(["2052164"]);
    const entry=(p:string)=>p.includes(".entry.");
    expect(positions(b.model,entry)).toStrictEqual(positions(a.model,entry));
    expect(b.facts.anchoredDoors).toBe(1);
    expect(b.facts.archiveRoofMaxM).toBe(24);
    expect(b.facts.renderedRoofMaxM).toBeCloseTo(28.1,3);
  });
  it("uses the distinct western projections without repeating openings on the verified blind ends",()=>{
    const a=build("near","archive"),b=build("near","panorama");
    expect(b.parts).toContain(edge(15)+"northernChocolateHead.brickcap");
    expect(b.parts).toContain(edge(11)+"southernChocolateHead.brickcap");
    expect(b.parts).toContain(edge(9)+"shorterChocolateReturn.brickcap");
    expect(count(b.parts,/northWhiteLoggias\.\d\.casing$/)).toBe(4);
    expect(count(b.parts,/southWhiteLoggias\.\d\.casing$/)).toBe(4);
    expect(count(b.parts,/courtFlatWindow\.\d\.casing$/)).toBe(6);
    for(const i of [7,8,18,20,22]){
      const facade=b.parts.filter(p=>p.startsWith(edge(i)));
      expect(facade).not.toHaveLength(0);
      expect(facade.some(p=>/pane|casing|ribbon/.test(p))).toBe(false);
    }
    expect(a.parts.some(p=>/ChocolateHead|WhiteLoggias/.test(p))).toBe(false);
    expect(study.stations).toHaveLength(6);
  });
  it("keeps the large dark bands in Far with fewer sashes and no quoin relief",()=>{
    const near=build("near","panorama"),mid=build("mid","panorama"),far=build("far","panorama");
    expect(far.parts).toContain(edge(15)+"northernChocolateHead.brickcap");
    expect(far.parts).toContain(edge(11)+"southernChocolateHead.brickcap");
    expect(near.parts).toContain(edge(20)+"northRebatedBrickA");
    expect(far.parts).not.toContain(edge(20)+"northRebatedBrickA");
    expect(triangleCount(near.model)).toBeGreaterThan(triangleCount(mid.model));
    expect(triangleCount(mid.model)).toBeGreaterThan(triangleCount(far.model));
    expect(triangleCount(near.model)).toBeLessThan(4000);
  });
});
