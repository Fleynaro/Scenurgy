import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  LIMITS,
  PAGE_SIZE,
  owner,
  pageBounds,
  validateMap,
} from "@scenurgy/generation-pack/authoring";
import type { XZ } from "@scenurgy/generation-pack/authoring";

const xz = (x: number, z: number): XZ => ({ x, z });
const exterior = (...features: unknown[]) => ({
  version: 1,
  seed: 712687,
  mode: "exterior",
  features,
});
const pin = {
  kind: "point",
  id: "pinned",
  role: "object",
  at: xz(-0.001, 128),
  need: { classId: "house" },
};
const ring = (points: readonly XZ[]) => ({
  kind: "area",
  id: "uneven",
  role: "district",
  points,
});

// The user can drag over the origin and save/restore a drawing. Exercise the
// public admission boundary, not an internal geometry helper or a fixture loader.
describe("Vector input invariants", () => {
  it("retains explicit zero independently of an inherited mixed context", () => {
    const input = {
      ...exterior({
        ...pin,
        at: xz(-0.00091, 127.99993),
        yaw: 0,
        need: { ...pin.need, yaw: 0, context: { royal: 0, cost: 0 } },
      }),
      context: { gothic: 0.5, royal: 0.9, scifi: 0.7, cost: 1 },
    };
    const original = structuredClone(input);
    const result = validateMap(input);
    expect(result.issues).toEqual([]);
    expect(result.map?.context).toMatchObject(input.context);
    expect(result.map?.features[0]).toMatchObject({
      at: pin.at,
      need: { context: { royal: 0, cost: 0 } },
    });
    expect(input).toEqual(original);
    expect(validateMap(JSON.parse(JSON.stringify(result.map)))).toEqual(result);
  });

  it("round-trips regional and seasonal overrides without stamping defaults", () => {
    const districtContext = { region: "american", centrality: 0, winter: 0, cost: 0, wetness: 0 };
    const input = {
      ...exterior({
        ...ring([xz(0, 0), xz(100, 0), xz(100, 80), xz(0, 80)]),
        context: districtContext,
      }),
      context: {
        era: "modern", region: "russia", cost: 0.2, winter: 0.9, snow: 0.6,
        roadWear: 0.7, wetness: 0.8,
      },
    };
    const result = validateMap(input);
    expect(result.issues).toEqual([]);
    expect(result.map?.context).toEqual(input.context);
    expect(result.map?.features[0]?.context).toEqual(districtContext);
    expect(validateMap(JSON.parse(JSON.stringify(result.map)))).toEqual(result);
    const old = validateMap({ ...exterior(pin), context: { cost: 0 } });
    expect(old.map?.context).toEqual({ cost: 0 });
  });

  it.each([
    { region: "unknown" }, { centrality: -0.01 }, { winter: 1.01 },
    { roadWear: -0.01 }, { wetness: 1.01 },
  ])(
    "refuses invalid local regional controls: %j",
    (context) => {
      const result = validateMap(exterior({ ...pin, context }));
      expect(result.map).toBeUndefined();
      expect(result.issues[0]?.source).toBe("pinned");
    },
  );

  it("keeps signed, half-open ownership at both sides of a border", () => {
    expect(PAGE_SIZE).toBe(128);
    const samples = [-128.001, -128, -0.001, 0, 127.999, 128];
    expect(samples.map((x) => owner(xz(x, 0)).x)).toEqual([-2, -1, -1, 0, 0, 1]);
    fc.assert(
      fc.property(
        fc.integer({ min: -8000, max: 8000 }),
        fc.integer({ min: -8000, max: 8000 }),
        (i, j) => {
          const page = xz(i, j);
          const { min, max } = pageBounds(page);
          expect(owner(min)).toEqual(page);
          expect(owner(max)).toEqual(xz(i + 1, j + 1));
          expect(owner(xz(max.x - 0.001, min.z - 0.001))).toEqual(xz(i, j - 1));
        },
      ),
      { seed: 58192, numRuns: 128 },
    );
  });

  it("distinguishes one millimetre of motion on a nearly collinear continental ring", () => {
    // AB × AC is -1 or +2 square mm. Computing products as doubles in
    // integer millimetres rounds *both* determinants to zero. Do not expand
    // the interior into pages: this is deliberately a huge authoring polygon.
    const a = xz(-1_000_000, -1_000_000);
    const b = xz(1_000_000, 999_999.997);
    const c = xz(333_333.333, 333_333.331);
    const d = xz(1_000_000, -1_000_000);
    for (const sequence of [
      [a, b, c, d],
      [d, c, b, a],
    ]) {
      const result = validateMap(exterior(ring(sequence)));
      expect(result.issues).toEqual([]);
      expect(result.map).toBeDefined();
    }
    const crossing = validateMap(exterior(ring([a, b, xz(c.x + 0.001, c.z + 0.001), d])));
    expect(crossing.map).toBeUndefined();
    expect(crossing.issues.some((issue) => issue.source === "uneven")).toBe(true);
  });

  it.each([
    ["contradictory yaw", { ...pin, yaw: 0, need: { ...pin.need, yaw: 1 } }],
    ["relation", { ...pin, near: "other" }],
    ["non-finite control", { ...pin, need: { ...pin.need, params: { width: Infinity } } }],
    ["unknown dimension", { ...pin, context: { inheritedTheme: 0.4 } }],
    ["out-of-domain blend", { ...pin, context: { royal: 1.001 } }],
    ["incompatible mode", { ...pin, role: "entry" }],
    ["signed bound", { ...pin, at: xz(-LIMITS.coordinate - 1, 0) }],
    ["zero edge after admission", ring([xz(0, 0), xz(0, 0.0002), xz(100, 5), xz(0, 33)])],
    [
      "invalid count",
      {
        ...ring([xz(0, 0), xz(0, 60), xz(60, 0)]),
        required: [{ id: "sites", classId: "tree", count: -1 }],
      },
    ],
  ] as const)("diagnoses %s at its source without publishing a substitute", (_, item) => {
    const bad = validateMap(exterior(item));
    expect(bad.map).toBeUndefined();
    expect(bad.issues.some((issue) => issue.source === item.id && issue.message.length > 0)).toBe(
      true,
    );
  });

  it("rejects collisions and excess source-wide obligations before any page is requested", () => {
    for (const invalid of [
      exterior(pin, { ...pin, at: xz(12, 32) }),
      exterior({ ...pin, id: "~auto:reserved" }),
    ]) {
      const result = validateMap(invalid);
      expect(result.map).toBeUndefined();
      expect(result.issues.length).toBeGreaterThan(0);
    }
    const count = Math.floor(LIMITS.required / 2) + 1;
    const failed = validateMap(
      exterior({
        ...ring([xz(-400, -400), xz(400, -400), xz(400, 400), xz(-400, 400)]),
        required: [
          { id: "canopy", classId: "tree", count },
          { id: "hedges", classId: "shrub", count },
        ],
      }),
    );
    expect(failed.map).toBeUndefined();
    expect(failed.issues.some((issue) => issue.code === "budget")).toBe(true);
  });
});
