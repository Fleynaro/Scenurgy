import { openVectorGeneration } from "@scenurgy/generation-pack";
import { examples } from "../../../apps/client/generation/examples";
import { describe, expect, it } from "vitest";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";

describe("regional authoring examples", () => {
  it.each(russiaWorldExamples)("admits and round-trips $name", ({ map }) => {
    const admitted = validateMap(map);
    expect(admitted.issues).toEqual([]);
    expect(admitted.map?.context?.region).toBe("russia");
    expect(validateMap(JSON.parse(JSON.stringify(admitted.map)))).toEqual(
      admitted,
    );
  });

  it("uses the same streets and seed for the independent winter comparison", () => {
    const warm = russiaWorldExamples[0]?.map;
    const winter = russiaWorldExamples[1]?.map;
    expect(warm).toBeDefined();
    expect(winter?.features).toEqual(warm?.features);
    expect(winter?.seed).toBe(warm?.seed);
    expect(winter?.context?.warmth).toBe(warm?.context?.warmth);
    expect(winter?.context).toMatchObject({ winter: 1, snow: 0.78 });
    expect(warm?.context?.winter).toBeUndefined();
  });

  it("preserves an explicit dry centre beside a wet road district", () => {
    const mixed = russiaWorldExamples[2]?.map;
    const accepted = validateMap(mixed).map;
    expect(
      accepted?.features.find((f) => f.id === "American-bank")?.context?.region,
    ).toBe("american");
    expect(
      accepted?.features.find((f) => f.id === "Restored-centre")?.context,
    ).toEqual({
      wetness: 0,
      roadWear: 0,
    });
    expect(
      accepted?.features.find((f) => f.id === "Wet-workyards")?.context,
    ).toEqual({
      wetness: 0.76,
      roadWear: 0.72,
    });
  });
});

// Two separate sketches deliberately use the same seed. Round-trip the
// one actually registered in the editor, then admit its native hillside.
it("keeps the photographed hillside selectable independently of the mixed city", async () => {
  const label = "Russian city · Kama hillside gardens";
  const entries = examples.filter(e => e.name === label);
  expect(entries).toHaveLength(1);
  const { map, issues } = validateMap(entries[0]?.map);
  expect(issues).toEqual([]);
  if (!map) throw Error("Missing hillside plan");
  expect(map.seed).toBe(30691);
  expect(map.context).toMatchObject({ region: "russia", urbanRelief: 1, urbanSpread: 0.08 });
  // The editor displays authored order. Validation canonicalises by ID
  // before constructing the worker input; both must preserve all features.
  expect(entries[0]?.map.features.map(f => f.id)).toEqual(["Kama", "Hill-district", "North-road"]);
  expect(map.features.map(f => f.id)).toEqual(["Hill-district", "Kama", "North-road"]);
  expect(russiaWorldExamples.find(e => e.map.seed === map.seed)?.name).toBe(
    "Mixed city · American and Russian districts",
  );
  const { instances, issues: nativeIssues } = await openVectorGeneration(map).page({
    page: { x: 2, z: 1 }, lod: 1,
  });
  expect(nativeIssues).toEqual([]);
  for (const [x, z] of [[320.75, 149.97], [305.41, 181.96]] as const) {
    const home = instances.find(i => i.classId === "house" && Math.hypot(i.at.x - x, i.at.z - z) < 0.02);
    if (!home) throw Error("Missing hillside home");
    const garden = instances.find(i => i.id === home.id + ":paving");
    expect(garden?.params).toMatchObject({ layout: "garden-home", landing: 2.65 });
  }
  expect(instances.some(i => i.providerId === "generation:edge-flora")).toBe(true);
}, 15000);
