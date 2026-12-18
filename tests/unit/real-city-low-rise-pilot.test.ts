import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {southernLowProvisionalCards,southernLowProvisionalIds,drawSouthernLowProvisional} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses-southern-low-provisional";

describe("low-rise evidence gate",()=>{
 it("keeps partially seen low structures in a provisional layer",()=>{
  expect(southernLowProvisionalIds).toEqual(["1580484734"]);
  const model=southernLowProvisionalCards[0].build({lod:"near"});
  expect(model.facts?.sourceGroup).toBe("1580484734");
  expect(model.facts?.facadeEvidence).toContain("provisional");
  for(const lod of ["near","mid","far"] as const){
   const draw=new Survey(lod),facts=drawSouthernLowProvisional(draw);
   expect(facts.sourceVolumes).toBe(3);
   expect(facts.sourceDoorAnchors).toBe(0);
   expect(facts.renderedRoofMaxM).toBe(10.4);
   const archive=drawSouthernLowProvisional(new Survey(lod),"archive");
   expect(archive.renderedRoofMaxM).toBe(6);
   expect(archive.sourceVolumes).toBe(facts.sourceVolumes);
   expect(archive.sourceDoorAnchors).toBe(0);
  }
 });
});
