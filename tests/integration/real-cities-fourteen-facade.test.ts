import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {drawRedResidence,redResidenceCard} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/residential-105861801";
import {redResidenceStudy as study} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/fourteen-observed-frontages";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/residential-105861801.source.json";
import {addressLoads} from "../../asset-packs/real-cities/perm/kondratovo/stream/owners.generated";

const owner="red105861801.p0.";
const edge=(index:number)=>owner+"e"+index+".photo.";
type Model=ReturnType<Survey["model"]>;
function build(lod:LOD,mode:"archive"|"panorama"){
  const s=new Survey(lod),facts=drawRedResidence(s,false,mode),model=s.model();
  return {facts,model,parts:model.meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part))};
}
/** @param m Compiled model in the common ENU frame. @param filter Part ownership.
 * @returns Exact geometry in indexed triangle order across independent materials. */
function positions(m:Model,filter:(p:string)=>boolean){
  return [...m.meshes].sort((a,b)=>a.material.localeCompare(b.material)).flatMap(mesh=>(mesh.surfaces??[]).filter(r=>filter(r.part)).flatMap(r=>
    Array.from(mesh.indices.subarray(r.firstIndex,r.firstIndex+r.indexCount)).flatMap(i=>
      Array.from(mesh.positions.subarray(i*3,i*3+3)))));
}
/** @param a Interleaved XYZ positions. @param i Wall edge in the original ring.
 * @returns Signed outward distance for every position, in metres. */
function depths(a:number[],i:number){
  const ring=source.parts[0]!.polys[0]!.rings[0]!;
  const [x0,z0]=ring[i]!,[x1,z1]=ring[(i+1)%ring.length]!;
  const dx=x1!-x0!,dz=z1!-z0!,L=Math.hypot(dx,dz),nx=-dz/L,nz=dx/L;
  return Array.from({length:a.length/3},(_,k)=>(a[3*k]!-x0!/100)*nx+(a[3*k+2]!-z0!/100)*nz);
}
const tri=(m:Model)=>m.meshes.reduce((sum,mesh)=>sum+mesh.indices.length/3,0);
describe("Kondratovo No. 14: registered street galleries",()=>{
  it.each(["near","mid","far"] as const)("keeps the archived wall/roof and leaves unconfirmed rear alone at %s",lod=>{
    const a=build(lod,"archive"),b=build(lod,"panorama");
    for(const pattern of [(p:string)=>p===owner+"roof",(p:string)=>p.startsWith(owner+"e28."),(p:string)=>p.endsWith(".brick")]){
      const ma=positions(a.model,pattern),mb=positions(b.model,pattern);
      expect(ma.length).toBeGreaterThan(0);
      expect(ma).toStrictEqual(mb);
    }
    const heights=positions(b.model,p=>p===owner+"roof").filter((_,i)=>i%3===1);
    expect(new Set(heights)).toEqual(new Set([21]));
    expect(a.parts.some(p=>p.includes(".photo."))).toBe(false);
    expect(b.parts.some(p=>p.includes(".entry."))).toBe(false);
    expect(b.model.meshes.every(m=>!m.surfaceMap)).toBe(true);
  });
  it("uses the distinct white roof head and two south stacks, with storefront fascia east only",()=>{
    const b=build("near","panorama");
    expect(b.parts).toContain(edge(6)+"topRibbonFascia");
    expect(b.parts).toContain(edge(13)+"topRibbonFascia");
    expect(b.parts).toContain(edge(1)+"cornerWhiteLoggia.1.case");
    expect(b.parts).toContain(edge(11)+"cornerWhiteLoggia.1.case");
    expect(b.parts).toContain(edge(6)+"streetShop.centralNorth.fascia");
    expect(b.parts).toContain(edge(6)+"streetShop.centralSouth.fascia");
    expect(b.parts).toContain(edge(6)+"streetShop.northernGroup.fascia");
    expect(b.parts.filter(p=>p.startsWith(edge(13))&&/southLoggia\.\d\.\d\.lights\.frame$/.test(p))).toHaveLength(9);
    expect(b.parts.filter(p=>p.startsWith(edge(10))&&/brickSash\.\d\.\d\.frame$/.test(p))).toHaveLength(28);
    expect(b.parts.some(p=>p.startsWith(edge(10))&&/Loggia|Ribbon|streetShop/.test(p))).toBe(false);
    expect(study.stations).toHaveLength(6);
  });
  it("ties solid balconies to the source frontage, with reduced real geometry at distance",()=>{
    const near=build("near","panorama"),mid=build("mid","panorama"),far=build("far","panorama");
    const nearLayer=depths(positions(near.model,p=>p===edge(6)+"streetLoggia.1.4.case"),6);
    expect(Math.min(...nearLayer)).toBeCloseTo(0,4);
    expect(Math.max(...nearLayer)).toBeCloseTo(1.034,4);
    expect(far.parts).not.toContain(edge(6)+"streetLoggia.1.4.case");
    expect(far.parts).toContain(edge(6)+"streetLoggia.1.4.apron");
    expect(tri(near.model)).toBeGreaterThan(tri(mid.model));
    expect(tri(mid.model)).toBeGreaterThan(tri(far.model));
    expect(tri(near.model)).toBeLessThan(4300);
  });
  it("applies the selected edition in both the card and live game-cell owner",async()=>{
    const registered=await addressLoads["105861801"]!();
    for(const mode of ["archive","panorama"] as const){
      const s=new Survey("mid");registered(s,mode);
      expect(s.model().meshes).toStrictEqual(build("mid",mode).model.meshes);
      const built=redResidenceCard.build({lod:"mid",heightMode:mode});
      expect(built.meshes.flatMap(m=>m.surfaces??[]).some(p=>p.part.startsWith(edge(6)))).toBe(mode==="panorama");
    }
  });
});
