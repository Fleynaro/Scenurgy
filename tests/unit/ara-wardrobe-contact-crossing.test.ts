import { expect, it } from "vitest";
import { crossings, faces, nearestIndex } from "../../tools/ara-wardrobe/geometry-check";
import type { GalleryMesh } from "@scenurgy/asset-sdk";

const tri=(positions:number[]):GalleryMesh=>({
  positions:Float32Array.from(positions), indices:Uint16Array.from([0,1,2]),
  part:"probe",material:"probe",color:[0.5,0.5,0.5],
});

it("localizes real crossings without pretending a nearby face is the same patch",()=>{
  const wall=faces([tri([1,0,0,1,1,0,1,0,1])]);
  const across=faces([tri([0.98,.2,.2,1.02,.2,.2,1.02,.5,.2])]);
  const separate=faces([tri([0.94,.2,.2,0.95,.2,.2,0.92,.5,.2])]);
  expect(crossings(wall,across).length).toBeGreaterThan(0);
  expect(crossings(across,wall).length).toBeGreaterThan(0);
  expect(crossings(wall,separate)).toEqual([]);
  const closest=nearestIndex(wall);
  expect(closest([.983,.4,.2],[1,0,0],.06)?.signed).toBeCloseTo(-.017,5);
  expect(closest([1.013,.4,.2],[1,0,0],.06)?.signed).toBeCloseTo(.013,5);
});
