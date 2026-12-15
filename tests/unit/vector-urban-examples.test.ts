import { describe, expect, it } from "vitest";
import { featureWidth, validateMap } from "@scenurgy/generation-pack/authoring";
import { palette } from "../../apps/client/generation/vectors";
import { examples } from "../../apps/client/generation/examples";
import { urbanExamples } from "../../apps/client/generation/urban-examples";

describe("Urban Worlds editor sketches", () => {
  it.each(urbanExamples.map(({ name, map }) => [name, map] as const))(
    "preserves %s as an editable public vector request",
    (name, map) => {
      expect(examples.find((example) => example.name === name)?.map).toBe(map);
      const authored = validateMap(map);
      expect(authored.issues).toEqual([]);
      expect(authored.map?.features).toHaveLength(map.features.length);
      expect(authored.map?.context?.urbanDetail).toBe(1);
    },
  );

  it("keeps sea and tram exterior-only and preserves explicit zero context", () => {
    expect(palette.exterior.area).toContain("sea");
    expect(palette.exterior.area).toContain("land");
    expect(palette.exterior.line).toContain("tram");
    expect(palette.interior.area).not.toContain("sea");
    expect(palette.interior.area).not.toContain("land");
    expect(palette.interior.line).not.toContain("tram");
    const street = {
      kind: "line" as const,
      role: "tram" as const,
      id: "way",
      points: [
        { x: -250, z: 0 },
        { x: 250, z: 0 },
      ],
    };
    expect(featureWidth(street)).toBe(12);
    expect(featureWidth({ ...street, height: 7 })).toBe(20);
    const draft = {
      version: 1,
      seed: 1,
      mode: "exterior",
      context: { urbanDetail: 0, urbanSpread: 0 },
      features: [{ ...street, height: 0 }],
    };
    expect(validateMap(draft).map?.context).toMatchObject({ urbanDetail: 0, urbanSpread: 0 });
    expect(validateMap({ ...draft, mode: "interior" }).issues[0]?.code).toBe("unsupported");
    expect(validateMap({ ...draft, context: { urbanSpread: 1.1 } }).issues[0]?.code).toBe(
      "invalid",
    );
  });

  it("rejects an elevated rail deck too low or too narrow for the declared envelope", () => {
    const tram = {
      kind: "line",
      role: "tram",
      id: "viaduct",
      points: [
        { x: -250, z: 0 },
        { x: 250, z: 0 },
      ],
    };
    const admit = (height: number, width: number) =>
      validateMap({
        version: 1,
        seed: 1,
        mode: "exterior",
        features: [{ ...tram, height, width }],
      });
    expect(admit(7, 20).issues).toEqual([]);
    expect(admit(5, 20).issues[0]?.code).toBe("invalid");
    expect(admit(7, 13).issues[0]?.code).toBe("invalid");
  });
});
