import { expect, it } from "vitest";
import type { ResolveRequest } from "@scenurgy/generation-pack";
import { decodeBlock, decodeBrezhnevka } from "@scenurgy/russia-pack/urban/parameters";
import { panelDoors, regionalSkyline } from "@scenurgy/generation-pack/providers";
// eslint-disable-next-line no-restricted-imports -- Check the private facade authoring policy without exporting it for production.
import { design } from "../../../asset-packs/generation/resolver/regional-stock";

const sample = (seed: number): ResolveRequest => ({
  id: "c", classId: "apartment", seed, lod: 1, maxWidth: 29, maxDepth: 24,
  frontage: "private", context: { region: "russia", era: "modern", density: 0.92, cost: 0.42 },
});

it("uses real window and joinery controls to distinguish seed variants across both panel types", () => {
  const cases = Array.from({length: 96}, (_, seed) => sample(seed + 1));
  const short = cases.map((r) => decodeBlock(design(r, "walk-up")));
  const tall = cases.map((r) => decodeBrezhnevka(design(r, "lift-slab")));
  expect(new Set(short.map((r) => r.wallColour)).size).toBeGreaterThan(13);
  expect(new Set(tall.map((r) => r.wallColour)).size).toBeGreaterThan(13);
  expect(new Set(short.map((r) => r.repairs)).size).toBeGreaterThan(12);
  expect(new Set(tall.map((r) => r.repairs)).size).toBeGreaterThan(12);
  expect(new Set(short.map((r) => r.openingWidth)).size).toBeGreaterThan(8);
  expect(new Set(tall.map((r) => r.opening)).size).toBeGreaterThan(8);
  expect(new Set(tall.map((r) => r.endLights)).size).toBe(3);
  expect(new Set(tall.map((r) => r.colourBands))).toEqual(new Set([0, 1, 2]));
  expect(tall.some((r) => r.finish === "brick" && r.colourBands === 1)).toBe(true);
  expect(tall.some((r) => r.finish === "brick" && r.colourBands === 0)).toBe(true);
  expect(short.every((r) => r.glassColour !== r.wallColour && r.openingWidth < 1.78)).toBe(true);
});

it("keeps native leases, roof geometry and all approaches independent of facade work orders", () => {
  for (const form of ["walk-up", "lift-slab"] as const)
    for (const seed of [1, 5, 18, 38, 50, 59]) {
      const r = sample(seed);
      const providerId = form === "walk-up" ? "russia.khrushchyovka" : "russia.brezhnevka";
      const same = design({...r, lod: 2}, form);
      const painted = design(r, form);
      expect(same).toEqual(painted);
      const disabled = {...r, context: {...r.context, urbanDetail: 0}};
      const original = design(disabled, form);
      for (const k of ["floors", "plinth", "roof", "depth", "canopyDepth", "porchDepth"])
        expect(painted[k]).toBe(original[k]);
      // Equal lot dimensions isolate different colour/geometry picks from
      // the base resolver's already existing dense-section fitting.
      const pins = {sections: 1, bays: 2, coreWidth: 3.1, depth: 10.5, bayWidth: 3.2};
      expect(panelDoors({...r, params: pins, providerId})).toEqual(panelDoors({...disabled, params: pins, providerId}));
      expect(regionalSkyline({...r, providerId, params: pins})?.width)
        .toBe(regionalSkyline({...disabled, providerId, params: pins})?.width);
      const set = regionalSkyline({...r, providerId, params: {...pins, wallColour: 0x3e3731}});
      expect(set?.wallColour).toBe(0x3e3731);
      const american = {...r, context: {...r.context, region: "american" as const}};
      expect(design(american, form)).toEqual(original);
    }
});
