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
