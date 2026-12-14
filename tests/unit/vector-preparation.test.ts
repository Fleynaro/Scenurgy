import { describe, expect, it } from "vitest";
import type { XZ } from "@scenurgy/generation-pack/authoring";
import { owner } from "@scenurgy/generation-pack/authoring";
import { pointInPolygon } from "../../asset-packs/generation/core";
import { prepareMap } from "../../asset-packs/generation/core/prepare";

const empty = { version: 1, mode: "exterior", seed: 93846, features: [] };
const box = (x: number, z: number, width: number, depth: number) => [
  { x, z },
  { x: x + width, z },
  { x: x + width, z: z + depth },
  { x, z: z + depth },
];
const ready = (raw: unknown) => {
  const reply = prepareMap(raw);
  expect(reply.issues).toEqual([]);
  return reply.prepared!;
};

describe("source-scoped Vector World preparation", () => {
  it("recomputes the same sources on signed neighboring pages without shared PRNG", () => {
    const compiled = ready(empty);
    const a = { x: -47, z: 85 },
      b = { x: -46, z: 85 };
    const original = compiled.forPage(a).features;
    const neighbor = compiled.forPage(b).features;
    expect(original.length).toBeGreaterThan(0);
    const matching = neighbor.filter((f) => original.some((g) => g.id === f.id));
    expect(matching.length).toBeGreaterThan(0);
    expect(original.filter((f) => matching.some((g) => g.id === f.id))).toEqual(matching);
    expect(ready(empty).forPage(a).features).toEqual(original);
    expect(ready({ ...empty, seed: empty.seed + 1 }).forPage(a).features).not.toEqual(original);
  });

  it("indexes a remote area by its geometry and generates its area quota only once", () => {
    const x = -33000,
      z = 155059;
    const corners = [
      { x, z },
      { x: x + 420, z },
      { x: x + 420, z: z + 65 },
      { x: x + 120, z: z + 65 },
      { x: x + 120, z: z + 86 },
      { x, z: z + 86 },
    ];
    const features = [
      {
        id: "long",
        kind: "area",
        role: "field",
        points: corners,
        required: [{ id: "trail", classId: "fence", count: 3 }],
      },
    ];
    const compiled = ready({ ...empty, features });
    expect(
      compiled.forPage(owner({ x: x + 418, z: z + 3 })).features.some((f) => f.id === "long"),
    ).toBe(true);
    expect(compiled.forPage({ x: 0, z: 0 }).features.some((f) => f.id === "long")).toBe(false);
    expect(new Set(compiled.obligations.map((o) => o.id)).size).toBe(3);
    for (const o of compiled.obligations) {
      expect(o.points).toHaveLength(64);
      expect(o.points.every((p) => pointInPolygon(p, corners))).toBe(true);
    }
    expect(ready({ ...empty, features }).obligations).toEqual(compiled.obligations);
  });

  it("extends a road towards settlements on both sides without moving a drawn vertex", () => {
    const vertices: XZ[] = [
      { x: -35, z: 9 },
      { x: 1, z: 11 },
      { x: 38, z: 13 },
    ];
    const left = box(-115, -50, 64, 94);
    const right = box(66, -42, 45, 84);
    const features = [
      { id: "road", kind: "line", role: "road", points: vertices },
      { id: "east", kind: "area", role: "city", points: right },
      { id: "west", kind: "area", role: "settlement", points: left },
    ];
    const compiled = ready({ ...empty, features });
    const road = compiled.map.features.find((f) => f.id === "road");
    expect(road?.kind).toBe("line");
    if (road?.kind !== "line") throw Error("no road");
    expect(road.points.slice(1, -1)).toEqual(vertices);
    expect(pointInPolygon(road.points[0]!, left)).toBe(true);
    expect(pointInPolygon(road.points.at(-1)!, right)).toBe(true);
    expect(ready({ ...empty, features: [...features].reverse() }).map.features).toEqual(
      compiled.map.features,
    );
  });

  it("inherits context at multiple scopes without overriding an explicit zero", () => {
    const p = { x: 12, z: 13 };
    const features = [
      {
        id: "floor0",
        kind: "area",
        role: "context",
        floor: 0,
        context: { royal: 0.3, gothic: 1 },
        points: box(0, 0, 30, 30),
      },
      {
        id: "floor1",
        kind: "area",
        role: "context",
        floor: 1,
        context: { cost: 0.99 },
        points: box(0, 0, 30, 30),
      },
      { id: "detail", kind: "point", role: "room", at: p, context: { gothic: 0, royal: 0.9 } },
    ];
    const compiled = ready({
      ...empty,
      mode: "interior",
      context: { scifi: 0.72, gothic: 0.64 },
      features,
    });
    expect(compiled.contextAt(p)).toEqual({ scifi: 0.72, gothic: 0, royal: 0.9 });
    expect(compiled.contextAt(p, 1)).toEqual({
      scifi: 0.72,
      gothic: 0.64,
      cost: 0.99,
    });
  });
  it("completes an otherwise unhosted district once and retains nested authored overlays", () => {
    const district = {
      kind: "area",
      role: "district",
      id: "estates",
      points: box(-140, 1, 320, 280),
      context: { era: "medieval", density: 0.7 },
      required: [{ id: "well", classId: "draw-well" }],
    };
    const a = ready({ ...empty, features: [district] });
    const region = a.map.features.find((f) => f.id === "~auto:district:estates");
    expect(region).toMatchObject({ kind: "area", role: "city", points: district.points });
    expect(region).not.toHaveProperty("required");
    expect(a.obligations).toHaveLength(1);
    const city = { kind: "area", role: "city", id: "city", points: box(-200, -20, 430, 350) };
    const b = ready({ ...empty, features: [district, city] });
    expect(b.map.features.map((f) => f.id)).toEqual(["city", "estates"]);
    expect(b.contextAt({ x: 0, z: 40 }).era).toBe("medieval");
  });

  it("reports incompatible partial zoning even on collinear edges and allows a true common border", () => {
    const d = { kind: "area", role: "district", id: "estates", points: box(6, 4, 80, 110) };
    const adjacent = { kind: "area", role: "city", id: "city", points: box(86, 4, 280, 110) };
    const shifted = { ...adjacent, points: box(76, 4, 280, 110) };
    const at = { min: { x: 0, z: 0 }, max: { x: 128, z: 128 } };
    const a = ready({ ...empty, features: [d, adjacent] });
    expect(a.zoningIssues(at)).toEqual([]);
    expect(a.map.features.some((f) => f.id === "~auto:district:estates")).toBe(true);
    const b = ready({ ...empty, features: [d, shifted] });
    expect(b.zoningIssues(at)).toMatchObject([{ code: "conflict", source: "estates" }]);
    expect(b.zoningIssues({ min: { x: 1000, z: 1000 }, max: { x: 1128, z: 1128 } })).toEqual([]);
  });
});
