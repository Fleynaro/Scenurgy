import { expect, it } from "vitest";
import { Draft } from "@scenurgy/buildings-pack/houses/draft";
import { mesh, slot, budget } from "@scenurgy/buildings-pack/houses/mesh";
import { form, crown, roofTypes } from "@scenurgy/buildings-pack/commercial/roof";
import { decodeCommercial } from "@scenurgy/buildings-pack/commercial/parameters";
import { towers } from "@scenurgy/buildings-pack/commercial/massing";
import { floorPlan, slab } from "@scenurgy/buildings-pack/commercial/interior";

const profiles = [
  "flat",
  "pediment",
  "pavilion",
  "mansard",
  "dome",
  "vault",
  "pyramid",
  "stepped",
  "spire",
];

/** @param d - Roof-only stock in the wing frame.
 * @param known - The slot set recorded at Near.
 * @returns Independent costs measured on indexed Float32 geometry. An inverted
 * triangle contributes nonpositive projected area on its assigned normal. */
function inspect(d: Draft, known: ReadonlySet<string>) {
  const batches = mesh(d);
  let triangles = 0,
    bytes = 0,
    alignment = Infinity;
  for (const { positions: p, indices: ix, normals: n, surfaces } of batches) {
    triangles += ix.length / 3;
    bytes += ix.byteLength + p.byteLength + n.byteLength;
    let end = 0;
    for (const part of surfaces) {
      if (end !== part.firstIndex || !known.has(part.slot))
        throw Error("Broken roof range " + part.slot);
      end += part.indexCount;
    }
    expect(end).toBe(ix.length);
    for (let k = 0; k < ix.length; k += 3) {
      const a = 3 * Number(ix[k]),
        b = 3 * Number(ix[k + 1]),
        c = 3 * Number(ix[k + 2]);
      const x = Number(p[b]) - Number(p[a]),
        y = Number(p[b + 1]) - Number(p[a + 1]),
        z = Number(p[b + 2]) - Number(p[a + 2]);
      const u = Number(p[c]) - Number(p[a]),
        v = Number(p[c + 1]) - Number(p[a + 1]),
        w = Number(p[c + 2]) - Number(p[a + 2]);
      alignment = Math.min(
        alignment,
        (y * w - z * v) * Number(n[a]) +
          (z * u - x * w) * Number(n[a + 1]) +
          (x * v - y * u) * Number(n[a + 2]),
      );
    }
  }
  expect(alignment).toBeGreaterThan(0);
  expect(triangles).toBe(budget(d).maxTriangles);
  expect(bytes).toBeLessThanOrEqual(budget(d).maxBytes);
  return { triangles, bytes };
}

it("fits and progressively simplifies all profiles on 108 independent moving terminal plates", () => {
  const types = new Set<string>(roofTypes);
  const outlines = ["rectangle", "chamfer", "soft", "round", "oval", "lens", "polygon"];
  for (let i = 0; i < 108; i++) {
    const roof = profiles[i % profiles.length];
    const p = decodeCommercial({
      roof,
      footprint: outlines[i % outlines.length],
      floors: 2 + ((i * 17) % 119),
      storeyHeight: i % 2 ? 5 : 3.2,
      width: 22 + ((i * 11) % 65),
      depth: 18 + ((i * 37) % 69),
      facets: 2 + (i % 6),
      twist: ((i * 67) % 451) - 225,
      driftX: (i % 45) - 22,
      driftZ: ((i * 7) % 45) - 22,
      taper: i % 2 ? -0.65 : 0.65,
      interior: i % 4 === 1,
      pitch: i % 2,
      roofGlazing: (i % 5) / 4,
      roofRibs: (i % 7) / 6,
      roofTiers: (i % 5) + 1,
      crownSpan: i % 2,
      artDeco: 1,
      roman: 1,
      scifi: 0.73,
      plant: 1,
      solar: 1,
      lantern: i % 3 ? 0.82 : 0,
      rooftopTerrace: (i % 8) / 7,
      antenna: i % 4 ? 1 : 0,
    });
    expect(form(p)).toBe(roof);
    const ring = towers(p)[0]?.rings.at(-1);
    if (!ring) throw Error("No terminal floor");
    const slots = new Set<string>();
    let last = { triangles: Infinity, bytes: Infinity };
    for (const lod of [0, 1, 2]) {
      const d = new Draft(lod, i);
      crown(d, p, "north", ring);
      const parts = new Set(["north", ...d.groups.keys(), ...d.shapes.map((s) => s.id)]);
      for (const s of d.shapes) {
        if (!types.has(s.type) || !parts.has(s.options.parent ?? ""))
          throw Error("Missing roof owner " + s.id);
        if (lod === 0) slots.add(slot(s));
        // Every skin point lies on or inside every supporting line. Projecting
        // metal trims are real stock and intentionally fall outside this check.
        for (const [x, , z] of s.points ?? []) {
          let a = ring.at(-1);
          if (!a) throw Error("Missing slab edge");
          for (const b of ring) {
            if ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) > 1e-7)
              throw Error("Overhanging panel " + s.id);
            a = b;
          }
        }
      }
      const actual = inspect(d, slots);
      expect(actual.triangles).toBeLessThan(last.triangles);
      expect(actual.bytes).toBeLessThan(last.bytes);
      last = actual;
    }
  }
});

it("spans a real displaced opening with contact glass, clear of opaque slab or supports", () => {
  const p = decodeCommercial({
    roof: "flat",
    interior: true,
    atrium: true,
    atriumSize: 1,
    twist: 72,
    driftX: 5,
    rooftopTerrace: 1,
    lantern: 1,
    plant: 1,
    solar: 1,
    antenna: 1,
  });
  const wing = towers(p)[0],
    ring = wing?.rings.at(-1);
  if (!ring || !wing) throw Error("Missing profile");
  const well = floorPlan(p, p.floors - 1, ring, wing.core).atrium;
  if (!well) throw Error("No atrium");
  const d = new Draft(0);
  slab(d, p, "roof", p.floors, ring, [well]);
  crown(d, p, "roof", ring, well);
  // Probe an interior point away from all regular fractional seam lines.
  const x = well.x0 + 0.217 * (well.x1 - well.x0),
    z = well.z0 + 0.357 * (well.z1 - well.z0);
  const hits = new Set<string>();
  for (const { positions, indices, surfaces } of mesh(d)) {
    for (const range of surfaces)
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
        const turns = [];
        for (let k = 0; k < 3; k++) {
          const a = 3 * Number(indices[i + k]),
            b = 3 * Number(indices[i + ((k + 1) % 3)]);
          turns.push(
            (Number(positions[a]) - x) * (Number(positions[b + 2]) - z) -
              (Number(positions[b]) - x) * (Number(positions[a + 2]) - z),
          );
        }
        if (turns.every((v) => v > 0) || turns.every((v) => v < 0)) hits.add(range.slot);
      }
  }
  const panes = d.shapes.filter(
    (s) =>
      s.type === "SkylightPane" &&
      s.options.solid &&
      Math.abs(x - s.center[0]) < s.size[0] / 2 &&
      Math.abs(z - s.center[2]) < s.size[2] / 2,
  );
  expect(panes).toHaveLength(1);
  expect(panes[0]?.finish).toBe("glass");
  expect([...hits]).toEqual(panes.map(slot));
  expect(() => {
    crown(new Draft(0), p, "roof", ring, { ...well, z0: well.z1 });
  }).toThrow(/aperture/u);
});

it("retains a named roof over any automatic influence and does not create a phantom atrium", () => {
  expect(form(decodeCommercial({ baroque: 1 }))).toBe("dome");
  expect(form(decodeCommercial({ industrial: 1 }))).toBe("vault");
  const p = decodeCommercial({ roof: "flat", gothic: 1, scifi: 1, interior: false, atrium: true });
  const ring = towers(p)[0]?.rings.at(-1);
  if (!ring) throw Error("Missing roof");
  const d = new Draft(0);
  crown(d, p, "roof", ring);
  expect(d.shapes.some((s) => s.finish === "glass" || s.type === "RoofPlane")).toBe(false);
  expect(() => {
    crown(new Draft(0), p, "roof", [...ring].reverse());
  }).toThrow(/clockwise/u);
});

it("seats each lantern on the roof and its aerial on the lantern, even on a displaced lens", () => {
  for (const roof of profiles) {
    const p = decodeCommercial({
      roof,
      footprint: "lens",
      facets: 6,
      interior: false,
      floors: 19,
      depth: 18,
      width: 22,
      taper: 0.58,
      twist: 116,
      driftX: 17,
      driftZ: -21,
      roofTiers: 5,
      rooftopTerrace: 1,
      solar: 1,
      plant: 1,
      antenna: 1,
      lantern: 1,
      crownSpan: 0.07,
    });
    const ring = towers(p)[0]?.rings.at(-1);
    if (!ring) throw Error("No roof plate");
    const y = p.floors * p.storeyHeight;
    let mastTop = 0;
    for (const level of [0, 1, 2]) {
      const d = new Draft(level, 119);
      crown(d, p, "roof", ring);
      const base = d.shapes.filter((s) => s.type === "LanternBase");
      const mast = d.shapes.find((s) => s.type === "Aerial");
      const lampCap = d.shapes.find((s) => s.id === "roof.lantern.cap")?.points;
      const mounting =
        roof === "flat"
          ? ring.map(([x, z]) => [x, y, z] as const)
          : d.shapes.find((s) => s.id === "roof.cap")?.points;
      if (!mast || !lampCap || !mounting || !base.length) throw Error("Missing bearing");
      // The base of every sill must touch the top plane and stay strictly
      // inside each edge. Convexity extends that check to all eight panels.
      for (const s of base) {
        const foot = s.points?.[0];
        if (!foot) throw Error("Missing lantern sill");
        let a = mounting.at(-1);
        if (!a) throw Error("Missing lantern deck");
        for (const b of mounting) {
          if (
            Math.abs(foot[1] - b[1]) > 1e-9 ||
            (foot[0] - a[0]) * (b[2] - a[2]) - (foot[2] - a[2]) * (b[0] - a[0]) <= 0
          )
            throw Error("Lantern hangs off its " + roof + " support");
          a = b;
        }
      }
      const foot = mast.center[1] - mast.size[1] / 2;
      expect(lampCap[0]?.[1]).toBeCloseTo(foot, 8);
      if (!level) mastTop = foot + mast.size[1];
      else expect(foot + mast.size[1]).toBeCloseTo(mastTop, 8);
      const cases = d.shapes.filter((s) => s.type === "MechanicalPlant");
      const racks = d.shapes.filter((s) => s.type === "CollectorRack");
      expect(cases.length).toBe(3);
      expect(racks.length).toBe(8);
      for (const item of [...cases, ...racks])
        expect(item.center[1] - item.size[1] / 2).toBeCloseTo(y, 8);
      if (!level) {
        const repeat = new Draft(0, 119);
        crown(repeat, p, "roof", ring);
        expect(repeat.shapes).toEqual(d.shapes);
      }
    }
  }
});

it("attaches a pitched-roof detail only to its supported profile", () => {
  for (const [roof, role] of [
    ["pediment", "PedimentRelief"],
    ["pyramid", "RoofRib"],
    ["mansard", "RoofVent"],
  ] as const) {
    const p = decodeCommercial({
      roof,
      ornament: 1,
      roofRibs: 1,
      lantern: 0.65,
      twist: -25,
      interior: false,
    });
    const ring = towers(p)[0]?.rings.at(-1);
    if (!ring) throw Error("Missing terminal floor");
    const counts = [0, 1, 2].map((level) => {
      const d = new Draft(level);
      crown(d, p, "roof", ring);
      return d.shapes.filter((s) => s.type === role).length;
    });
    expect(counts[0]).toBeGreaterThan(0);
    expect(counts[1]).toBeGreaterThan(0);
    expect(counts[2]).toBe(0);
    if (roof === "pyramid") continue;
    const smooth = new Draft(0);
    crown(smooth, { ...p, ornament: 0 }, "roof", ring);
    expect(smooth.shapes.some((s) => s.type === role)).toBe(false);
  }
});
