import { expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import {
  buildWalkUpStreet, decodeBlock, decodeStalinka, stalinkaCards, surveyKhrushchyovka,
} from "@scenurgy/russia-pack/urban";

function required<T>(value: T | undefined) {
  if (value === undefined) throw Error("Missing roof or aperture witness");
  return value;
}

/** Upper faces only; vertical returns and the underside have no roof area. */
function covered({indices, positions, normals}: GalleryMesh) {
  let total = 0;
  const at = (i: number) => required(indices[i])*3;
  const x = (i: number) => required(positions[at(i)]);
  const z = (i: number) => required(positions[at(i)+2]);
  for (let i=0; i<indices.length; i+=3) {
    if (required(normals?.[at(i)+1]) < 0.5) continue;
    const up = (z(i+1)-z(i))*(x(i+2)-x(i)) - (z(i+2)-z(i))*(x(i+1)-x(i));
    if (up <= 0) throw Error("Degenerate or inward facing roof");
    total += up/2;
  }
  return total;
}

it.each([
  {flankBays: 1, depth: 12, roof: "hip"},
  {flankBays: 2, depth: 15, roof: "hip"},
  {flankBays: 3, depth: 11, roof: "hip"},
  {flankBays: 2, depth: 16, roof: "flat"},
  {flankBays: 2, depth: 16, roof: "gable"},
])("matches the actual $roof roof over a $depth m plan, including collapsed hips", async (pins) => {
  const p = decodeStalinka({...pins, repairs: 1, sections: 1, corner: "none", bayWidth: 3});
  const card = required(stalinkaCards[0]);
  for (const lod of ["near","mid","far"]) {
    const model = await card.build({...p, seed: 7193, lod});
    const m = required(model.meshes.find((q) => q.part === "roof"));
    expect(covered(m)).toBeCloseTo((p.flankBays*2 + 1)*p.bayWidth*p.depth, 3);
    expect(required(m.colors).length).toBe((m.positions.length/3)*4);
    expect(m.surfaceMap).toBeUndefined();
    expect(new Set(m.colors).size).toBeGreaterThan(3);
    if (lod === "far") expect(m.indices.length/3).toBeLessThan(4*22*2*4+10);
  }
});

it("keeps aperture IDs, silicate walls and real screen joinery across fabrication lots", async () => {
  const p = decodeBlock({sections:1, bays:2, frontRate:1, enclosure:1, finish:"brick",
    endFinish:"concrete", seam:0.04, endSeam:0.03, repairs:0.35, roof:"gable", roofing:"metal"});
  const parts = surveyKhrushchyovka(p,483,0).d.shapes.filter((s) => s.type === "PanelJoint");
  expect(parts.length).toBeGreaterThan(0);
  expect(parts.every((s) => /^(east|west)\./u.test(s.id))).toBe(true);
  const run = async (seed:number) => buildWalkUpStreet(p,seed);
  const m = await run(483);
  const surfaces = m.meshes.flatMap((q) => q.surfaces ?? []);
  expect(m.meshes.find((q) => q.part === "wall")?.stock).toBe("brick");
  expect(surfaces.some((s) => s.part.includes(".balcony.mullion"))).toBe(true);
  expect(surfaces.some((s) => s.partType === "russia:ChimneyCap")).toBe(true);
  expect(surfaces.every((s) => !s.windowOpening || s.partType === "russia:WindowPane")).toBe(true);
  const roof = async (seed:number) => required((await run(seed)).meshes.find((q) => q.part === "roof"));
  const first = await roof(483);
  expect(first).toEqual(await roof(483));
  expect(first.colors).not.toEqual((await roof(9998)).colors);
  expect(covered(first)).toBeCloseTo(((2*p.bays*p.bayWidth+p.coreWidth)*p.sections+2*p.overhang)
    *(p.depth+2*p.overhang),3);
});
