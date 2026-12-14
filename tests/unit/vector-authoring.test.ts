import { describe, expect, it } from "vitest";
import { LIMITS, owner, pageBounds, validateMap } from "@scenurgy/generation-pack/authoring";
import { dice, inBounds, pointInPolygon, segmentDistance } from "../../asset-packs/generation/core";

const example = { version: 1, mode: "exterior", seed: 13, features: [] };

describe("Vector World cold authoring", () => {
  it("accepts omission and zero without rewriting either as a placeholder", () => {
    const value = {
      ...example,
      context: { era: "medieval", gothic: 0.9, royal: 1 },
      features: [
        {
          kind: "point",
          role: "object",
          id: "gallery",
          at: { x: -0.0114999, z: 3 },
          yaw: 0,
          need: {
            classId: "building",
            context: { gothic: 0 },
            params: { balconyDepth: 0 },
          },
        },
      ],
    };
    const r = validateMap(value);
    expect(r.issues).toEqual([]);
    expect(r.map?.features[0]).toMatchObject({
      at: { x: -0.011, z: 3 },
      yaw: 0,
      need: { context: { gothic: 0 }, params: { balconyDepth: 0 } },
    });
    expect(r.map?.features[0]?.context).toBeUndefined();
    expect(Object.isFrozen(r.map?.features)).toBe(true);
  });

  it("finds distinct, half-open owners at signed boundaries", () => {
    const samples = [-128.001, -128, -0.001, 0, 127.999, 128];
    expect(samples.map((x) => owner({ x, z: -x }).x)).toEqual([-2, -1, -1, 0, 0, 1]);
    for (const x of samples) {
      const p = { x, z: 0 };
      expect(inBounds(pageBounds(owner(p)), p)).toBe(true);
    }
    expect(dice(4, "area:pine")).toBe(dice(4, "area:pine"));
    expect(dice(4 + 2 ** 32, "area:pine")).not.toBe(dice(4, "area:pine"));
  });

  it("handles a closed ring and refuses a pin from the reserved derivation namespace", () => {
    const ring = [
      { x: 0, z: 0 },
      { x: 9, z: 0 },
      { x: 7, z: 5 },
      { x: 0, z: 0 },
    ];
    expect(pointInPolygon({ x: 7, z: 0 }, ring)).toBe(true);
    expect(segmentDistance({ x: 1, z: -2 }, ring[0]!, ring[1]!)).toBe(2);
    const result = validateMap({
      ...example,
      features: [{ id: "orchard", kind: "area", role: "forest", points: ring }],
    });
    expect(result.issues).toEqual([]);
    expect(result.map?.features[0]).toMatchObject({ points: ring.slice(0, 3) });
    expect(
      validateMap({
        ...example,
        features: [{ id: "~auto:fake", kind: "point", role: "cave", at: ring[0] }],
      }).issues[0]?.code,
    ).toBe("invalid");
  });

  it.each([
    [
      {
        kind: "line",
        role: "road",
        points: [
          { x: 0, z: 0 },
          { x: 1, z: 1 },
        ],
        height: 4,
      },
      "unsupported",
    ],
    [
      {
        kind: "line",
        role: "river",
        points: [
          { x: 0, z: 0 },
          { x: 1, z: 1 },
        ],
        width: 0,
      },
      "invalid",
    ],
    [{ kind: "point", role: "cave", at: { x: LIMITS.coordinate + 1, z: 0 } }, "invalid"],
    [
      {
        kind: "point",
        role: "object",
        at: { x: 0, z: 0 },
        yaw: 0,
        need: { classId: "tree", yaw: 1 },
      },
      "conflict",
    ],
    [{ kind: "point", role: "cave", at: { x: 0, z: 0 }, near: "house" }, "unsupported"],
  ] as const)("returns a source-specific diagnostic for %j", (feature, code) => {
    const result = validateMap({ ...example, features: [{ id: "specified", ...feature }] });
    expect(result.map).toBeUndefined();
    expect(result.issues).toMatchObject([{ source: "specified", code }]);
  });
});
