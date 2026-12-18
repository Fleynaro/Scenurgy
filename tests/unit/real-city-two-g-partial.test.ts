import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {twoGBrickBandPartial,twoGBrickBandEvidence}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/surveyed-houses/two-g-brick-band-partial";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/surveyed-houses/two-g-brick-band-partial.json";

const lods=["near","mid","far"] as const, modes=["archive","panorama"] as const;
type Model=ReturnType<Survey["model"]>;
function surfaces(model:Model,predicate:(p:string)=>boolean){
 return model.meshes.flatMap(m=>(m.surfaces??[]).filter(e=>predicate(e.part)).map(e=>({
   part:e.part,vertices:Array.from({length:e.indexCount},(_,i)=>{
    const j=m.indices[e.firstIndex+i]!*3;
    return [m.positions[j]!,m.positions[j+1]!,m.positions[j+2]!] as const;
   }),
 })));
}
describe("Kondratovo 2Г limited exterior evidence",()=>{
 it("reports a partial rather than an independent measured building or an entrance",()=>{
   expect(twoGBrickBandEvidence).toMatchObject({sourceGroup:"1580394464",status:"partial"});
   expect(twoGBrickBandPartial.card.id).toBe(source.id);
   expect(twoGBrickBandPartial.card.tags).toContain("partial");
   for(const lod of lods){
    const d=new Survey(lod), stats=twoGBrickBandPartial.place(d);
    expect(stats).toMatchObject({anchoredDoors:0,facadeObservations:1,renderedRoofMaxM:3,windowGroups:0});
    const f=twoGBrickBandPartial.card.build({lod}).facts;
    expect(f?.facadeEvidence).toContain("partial");
   }
 });
 it("uses the exact same opaque source plan and nominal roof in both modes and every LOD",()=>{
   const name="kondratovo."+source.group+"."+source.group+".roof";
   for(const lod of lods){
    const roofs=modes.map(heightMode=>surfaces(twoGBrickBandPartial.card.build({lod,heightMode}),p=>p===name));
    expect(roofs[0]).toEqual(roofs[1]);
    const roof=roofs[0]!.flatMap(x=>x.vertices);
    expect(roof.length).toBe(6); // original quadrilateral, not an inferred roof wing
    expect(roof.every(x=>x[1]===3)).toBe(true);
   }
 });
 it("paints only two fields on the same visible wall and never reveals hidden geometry",()=>{
   for(const lod of lods){
    const d=new Survey(lod);twoGBrickBandPartial.place(d);
    const model=d.model(), paint=surfaces(model,p=>/visibleBrickPatch|visibleDarkFascia/.test(p));
    expect(paint).toHaveLength(2);
    const sides=new Set(paint.map(f=>f.part.split(".").slice(0,-1).join(".")));
    expect(sides.size).toBe(1);
    const vertices=paint.flatMap(f=>f.vertices);
    expect(vertices.every(([x,y,z])=>x>335&&x<350&&z>17&&z<32&&y>=1.039&&y<3)).toBe(true);
    expect(surfaces(model,p=>/entry|person|vehicle|chimney|windowPane/i.test(p))).toHaveLength(0);
   }
 });
});
