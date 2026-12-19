import { expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { ResolveRequest } from "@scenurgy/generation-pack";
import { buildWalkUpStreet, decodeBlock, decodeBrezhnevka, surveyBrezhnevka, surveyKhrushchyovka } from "@scenurgy/russia-pack/urban";
// eslint-disable-next-line no-restricted-imports -- Audit the regional roof selection without expanding the public API.
import { design } from "../../../asset-packs/generation/resolver/regional-stock";

function witnessed<T>(value: T | undefined) {
  if (value === undefined) throw Error("Missing roof witness");
  return value;
}

/** Count only the continuous weather face, not the box underside or its returns. */
function area(mesh: GalleryMesh) {
  let area = 0;
  const at = (i: number) => 3 * witnessed(mesh.indices[i]);
  const x = (i: number) => witnessed(mesh.positions[at(i)]);
  const z = (i: number) => witnessed(mesh.positions[at(i) + 2]);
  for (let i = 0; i < mesh.indices.length; i += 3) {
    if (witnessed(mesh.normals?.[at(i) + 1]) < 0.5) continue;
    const length = (z(i + 1) - z(i)) * (x(i + 2) - x(i)) - (x(i + 1) - x(i)) * (z(i + 2) - z(i));
    expect(length).toBeGreaterThan(0);
    area += length / 2;
  }
  return area;
}

it("keeps all four flashings at Far and preserves the exact membrane area", async () => {
  const p = decodeBlock({ sections: 1, roof: "flat", roofing: "membrane", repairs: 1, vents: 4 });
  const d = surveyKhrushchyovka(p, 348, 2).d;
  const coping = d.shapes.filter((s) => s.type === "Coping");
  const deck = witnessed(d.shapes.find((s) => s.id === "roof.deck"));
  expect(coping).toHaveLength(4);
  for (const s of coping) {
    expect(Math.abs(s.center[0]) + s.size[0] / 2).toBeLessThanOrEqual(deck.size[0] / 2);
    expect(Math.abs(s.center[2]) + s.size[2] / 2).toBeLessThanOrEqual(deck.size[2] / 2);
  }
  const caps = d.shapes.filter((s) => s.type === "ChimneyCap").map((s) => [s.center[0], s.size[0]]);
  expect(caps).toHaveLength(4);
  for (let i = 1; i < caps.length; i++) {
    const [a, aw] = witnessed(caps[i - 1]), [b, bw] = witnessed(caps[i]);
    expect(witnessed(b) - witnessed(a)).toBeGreaterThan((witnessed(aw) + witnessed(bw)) / 2);
  }
  const run = async (seed: number) => witnessed((await buildWalkUpStreet(p, seed)).meshes.find((s) => s.part === "roof"));
  const first = await run(348);
  expect(first).toEqual(await run(348));
  expect(first.colors).not.toEqual((await run(615)).colors);
  expect(area(first)).toBeCloseTo((2 * p.bayWidth * p.bays + p.coreWidth) * p.depth, 4);
});

it("fits each lift block overrun, vent and cap on its own section at all LODs", () => {
  const p = decodeBrezhnevka({ sections: 2, bays: 1, coreWidth: 2.7, bayWidth: 2.9,
    liftWidth: 5.5, depth: 10, roof: "flat", liftRise: 1.91, ventilation: 3, stagger: -2.2 });
  for (const lod of [0, 1, 2]) {
    const shapes = surveyBrezhnevka(p, 5318, lod).d.shapes;
    for (const i of [1, 2]) {
      const id = "section" + String(i) + ".roof";
      const parent = (s: { id: string }) => s.id.startsWith(id + ".");
      const membrane = witnessed(shapes.find((s) => s.id === id + ".membrane"));
      const hoods = shapes.filter((s) => parent(s) && s.type === "ChimneyCap");
      expect(hoods).toHaveLength(6);
      expect(new Set(hoods.map((s) => s.center[1])).size).toBeGreaterThan(2);
      expect(shapes.filter((s) => parent(s) && s.type === "Coping")).toHaveLength(5);
      expect(shapes.filter((s) => s.id.startsWith(id + ".lift.fan") && s.type === "VentilationSlot")).toHaveLength(2);
      for (const hood of hoods) {
        expect(Math.abs(hood.center[0] - membrane.center[0]) + hood.size[0] / 2)
          .toBeLessThan(membrane.size[0] / 2);
        expect(Math.abs(hood.center[2] - membrane.center[2]) + hood.size[2] / 2)
          .toBeLessThan(membrane.size[2] / 2);
      }
    }
  }
});

it("uses the existing editable canopy and plant pins by district without changing the warm-weather plan", () => {
  const r: ResolveRequest = { id: "court-a", seed: 348, classId: "apartment", lod: 1,
    frontage: "private", maxWidth: 34, maxDepth: 25, context: { region: "russia", density: 0.86, era: "modern" } };
  const lots = Array.from({length: 64}, (_, seed) => ({ ...r, seed: seed + 1 }));
  const walks = lots.map((q) => decodeBlock(design(q, "walk-up")));
  const lifts = lots.map((q) => decodeBrezhnevka(design(q, "lift-slab")));
  expect(new Set(walks.map((p) => p.vents)).size).toBe(3);
  expect(new Set(walks.filter((p) => p.roof === "gable").map((p) => p.pitch)).size).toBeGreaterThan(2);
  expect(new Set(lifts.map((p) => p.liftRise)).size).toBeGreaterThan(12);
  expect(new Set(lifts.map((p) => p.roofColour)).size).toBe(5);
  const { frontage, ...noFrontage } = r;
  expect(frontage).toBe("private");
  for (const form of ["walk-up", "lift-slab"] as const) {
    expect(design({...r, lod: 2}, form)).toEqual(design(r, form));
    const bare = design(noFrontage, form);
    const detailed = design(r, form);
    for (const name of ["depth", "floors", "plinth", "roof"])
      expect(detailed[name]).toEqual(bare[name]);
    expect(design({...r, context: {...r.context, snow: 1}}, form).roofColour).not.toBe(detailed.roofColour);
  }
});
