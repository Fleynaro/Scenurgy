import { expect, it } from "vitest";
import { openVectorGeneration } from "@scenurgy/generation-pack";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

it("streams both sides of the rural-to-settlement boundary without discarded aprons", async () => {
  const map = urbanExamples.find((example) => example.map.seed === 51719)?.map;
  if (!map) throw Error("Missing regional island example");
  const run = openVectorGeneration(map);
  const places = [
    { x: 0, z: 16 },
    { x: 1, z: 0 },
    { x: 0, z: 5 },
  ];
  for (const page of places) {
    // The wide explorer proxy crosses more declared scopes than a single
    // near chunk or the editor's independent input validation.
    for (const extent of [3, 5] as const) {
      const apron = await run.page({ page, lod: 2, apron: extent });
      expect(apron.issues).toEqual([]);
      expect(apron.instances.length).toBeGreaterThan(0);
    }
  }
}, 30000);
