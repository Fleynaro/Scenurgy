import {describe,expect,it} from "vitest";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {drawWestHousing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses-block-west";
import {eightWestStudy as study,houseEightWest} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/eight-west";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/eight-west.json";

const owner="kondratovo.57228219.";
const edge=(index:number)=>owner+study.main+".wall.0."+index+".";
type Model=ReturnType<Survey["model"]>;
function build(lod:LOD,mode:"archive"|"panorama"){
  const s=new Survey(lod),facts=houseEightWest.place(s,mode),model=s.model();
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
describe("Kondratovo west-side No. 8 checked exterior",()=>{
  it.each(["near","mid","far"] as const)("preserves the three roof plans and original door poses in %s",lod=>{
    const a=build(lod,"archive"),b=build(lod,"panorama");
    for(const [part,archive,observed] of [[study.main,21,25.65],[study.southStair,24,27.80],[study.northStair,24,28.30]] as const){
      const predicate=(p:string)=>p===owner+part+".roof";
      const A=positions(a.model,predicate),B=positions(b.model,predicate);
      expect(A.length).toBeGreaterThan(0);
      expect(plan(B)).toStrictEqual(plan(A));
      expect(Math.max(...A.filter((_,i)=>i%3===1))).toBeCloseTo(archive,4);
      expect(Math.max(...B.filter((_,i)=>i%3===1))).toBeCloseTo(observed,4);
    }
    expect(source.doors.map(a=>a.source[2])).toStrictEqual(["2052160","2052159"]);
    expect(a.facts.sourceDoorAnchors).toBe(2);
    expect(b.facts.sourceDoorAnchors).toBe(2);
    expect(a.facts.anchoredDoors).toBe(1);
    expect(b.facts.anchoredDoors).toBe(2);
    const southern=(p:string)=>p.includes(".entry.2052160.");
    expect(positions(b.model,southern)).toStrictEqual(positions(a.model,southern));
    const northern=positions(b.model,p=>p.endsWith(".entry.2052159.leaf"));
    expect(northern).toHaveLength(18);
    const [ax,az]=sourcePoint(source.anchorTile[1]!,source.doors[1]!.point[0]!/source.units,
      source.doors[1]!.point[1]!/source.units,source.anchorTile[0]!);
    const x=(Math.min(...northern.filter((_,i)=>i%3===0))+Math.max(...northern.filter((_,i)=>i%3===0)))/2;
    const z=(Math.min(...northern.filter((_,i)=>i%3===2))+Math.max(...northern.filter((_,i)=>i%3===2)))/2;
    expect(ax-x).toBeGreaterThan(.28);
    expect(ax-x).toBeLessThan(.34);
    expect(Math.abs(az-z)).toBeLessThan(.03);
    expect(b.facts.archiveRoofMaxM).toBe(24);
    expect(b.facts.renderedRoofMaxM).toBeCloseTo(28.3,3);
  });
  it("uses different west and east rhythms and restrained end walls in all LODs",()=>{
    for(const lod of ["near","mid","far"] as const){
      const {parts}=build(lod,"panorama");
      for(const i of [11,15,19,23])expect(parts).toContain(edge(i)+"westGoldProjection.ochreCap");
      expect(count(parts,/westFittedLoggia\.\d\.casing$/)).toBe(16);
      expect(count(parts,/westCentreGlazing\.\d\.\d\.casing$/)).toBe(18);
      for(const i of [1,5])expect(parts).toContain(edge(i)+"eastContinuousDarkBond");
      expect(count(parts,/eastRibbon\.\d\.\d\.casing$/)).toBe(30);
      const north=parts.filter(p=>p.startsWith(edge(26)));
      expect(north.some(p=>/pane|casing|ribbon/.test(p))).toBe(false);
      expect(count(parts.filter(p=>p.startsWith(edge(8))),/endSash\.\d\.\d\.casing$/)).toBe(14);
    }
  });
  it("uses a single shared geometry budget and retains the west bond at distance",()=>{
    const near=build("near","panorama"),mid=build("mid","panorama"),far=build("far","panorama");
    expect(far.parts).toContain(edge(17)+"mottledBand.3");
    expect(near.parts.some(p=>p.includes(".mottledBond."))).toBe(true);
    expect(far.parts.some(p=>p.includes(".mottledBond."))).toBe(false);
    expect(triangleCount(near.model)).toBeGreaterThan(triangleCount(mid.model));
    expect(triangleCount(mid.model)).toBeGreaterThan(triangleCount(far.model));
    expect(triangleCount(near.model)).toBeLessThan(5000);
    expect(study.stations).toHaveLength(7);
  });
  it("forwards the selected height mode through the west aggregate",()=>{
    const a=new Survey("mid"),b=new Survey("mid");
    drawWestHousing(a,"archive");drawWestHousing(b,"panorama");
    const roof=(p:string)=>p===owner+study.main+".roof";
    expect(positions(a.model(),roof)).toStrictEqual(positions(build("mid","archive").model,roof));
    expect(positions(b.model(),roof)).toStrictEqual(positions(build("mid","panorama").model,roof));
  });
});
