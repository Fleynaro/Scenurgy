import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSouthwestHousing,southwestHousingCards,southwestHousingSourceIds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses-block-southwest";
import {houseFiftyFour} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/fifty-four";
import housePlan from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/fifty-four.json";

function slopeEnvelope(lod:"near"|"mid"|"far",heightMode:"archive"|"panorama"){
 const m=houseFiftyFour.card.build({lod,heightMode});
 let xa=0,peak=-1,bottom=Infinity,count=0;
 for(const mesh of m.meshes)for(const r of mesh.surfaces??[])if(r.part==="kondratovo.1580478404.1580486834.roof"){
   for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
    const a=3*mesh.indices[i]!,b=3*mesh.indices[i+1]!,c=3*mesh.indices[i+2]!,p=mesh.positions;
    const hi=[p[a+1]!,p[b+1]!,p[c+1]!];
    peak=Math.max(peak,...hi);bottom=Math.min(bottom,...hi);count++;
    xa+=Math.abs((p[b]!-p[a]!)*(p[c+2]!-p[a+2]!)-(p[c]!-p[a]!)*(p[b+2]!-p[a+2]!))/2;
   }
 }
 return {xa,peak,bottom,count};
}
describe("Kondratovo southwestern frontage",()=>{
 it("owns four distinct houses and audits twenty-four street observations",()=>{
   expect(new Set<string>(southwestHousingSourceIds).size).toBe(4);
   expect(new Set(southwestHousingCards.map(c=>c.id)).size).toBe(4);
   const result=drawSouthwestHousing(new Survey("near"));
   expect(result.southwestBuildings).toBe(4);
   expect(result.southwestVolumes).toBe(9);
   expect(result.southwestFacadeStations).toBe(24);
   expect(housePlan.doors).toHaveLength(0);
 });
 for(const lod of ["near","mid","far"] as const)it(lod+" gable has no missing slope or roof footprint shift",()=>{
   const archive=slopeEnvelope(lod,"archive"),observed=slopeEnvelope(lod,"panorama");
   expect(archive.peak).toBe(6);
   expect(archive.bottom).toBe(6);
   expect(observed.peak).toBeCloseTo(9.35,3);
   expect(observed.bottom).toBeCloseTo(4.65,3);
   expect(observed.xa).toBeCloseTo(archive.xa,4);
   expect(observed.count).toBeGreaterThan(archive.count);
 });
});
