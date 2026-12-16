import { describe, expect, it } from "vitest";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { buildEquipmentBody } from "@scenurgy/characters-deprecated-pack/equipment";
import { wearableBounds, type GalleryMesh, type GalleryModel } from "@scenurgy/asset-sdk";
import fleet, { outfits } from "@scenurgy/star-wars-pack/wearables";

const id = "star-wars.patrol.crest";
const preset = outfits.find((set) => set.name === "Patrol • crest carrier");
if (!preset) throw Error("Missing opt-in crest carrier");
const pins = preset.providers.map((provider) => ({ provider }));
const regions = ["head", "crown", "ears", "hair", "beard"];
const cases = [
  ["pure Drake", { drake: 1 }],
  ["Human", {}],
  ["hybrid", { saurian: 0.35, lynx: 0.3, reef: 0.35 }],
] as const;

/** @param model - Admitted wearer. @returns Only the six shell panels. */
function carrier(model: GalleryModel) {
  return model.meshes.filter((m) => m.part.startsWith(id + "/"));
}

/** @param model - Actual indexed input. @param ids - Named face and appendage
 * surfaces, which may share mesh buffers with the chest or neck.
 * @returns Packed coordinates of referenced vertices only, in bind metres. */
function points(model: GalleryModel, ids: ReadonlySet<string>) {
  const coordinates: number[] = [];
  for (const m of model.meshes) {
    const seen = new Set<number>();
    const ranges = m.surfaces ?? [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }];
    for (const r of ranges)
      if (ids.has(r.part)) {
        for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
          const vertex = m.indices[i] ?? -1;
          if (seen.has(vertex)) continue;
          seen.add(vertex);
          const k = vertex * 3;
          coordinates.push(
            m.positions[k] ?? NaN,
            m.positions[k + 1] ?? NaN,
            m.positions[k + 2] ?? NaN,
          );
        }
      }
  }
  if (!coordinates.length || !coordinates.every(Number.isFinite))
    throw Error("Invalid head sample");
  return new Float64Array(coordinates);
}

/** @param source - Every referenced source point, including both corneas.
 * @returns Independently sampled unit directions and actual extreme
 * projections. Neither the builder's latitude grid, support tensors nor
 * its rounding are used. A finite sampling may understate clearance; it
 * cannot certify a false positive for even one face of an intersecting hull. */
function planesFor(source: Float64Array) {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const count = 1597;
  return Array.from({ length: count }, (_, i) => {
    const y = (2 * (i + 0.5)) / count - 1,
      r = Math.sqrt(1 - y * y);
    const x = Math.sin(i * goldenAngle) * r,
      z = Math.cos(i * goldenAngle) * r;
    let high = -Infinity;
    for (let k = 0; k < source.length; k += 3) {
      high = Math.max(
        high,
        x * (source[k] ?? NaN) + y * (source[k + 1] ?? NaN) + z * (source[k + 2] ?? NaN),
      );
    }
    return { x, y, z, high };
  });
}

/** @param source - Unmodified anatomy. @param panels - Real composed shell.
 * @returns Conservative minimum gap, number of faces and angular winding.
 * For each shell triangle there must be a plane with all three corners
 * beyond every input point. A linear inequality contains their entire convex
 * hull, not merely a finite set of sample rays. Paired directed edges verify
 * that all panel seams are closed. The signed solid angle at one real input
 * vertex then distinguishes containment from a separate, disjoint helmet. */
function certify(source: Float64Array, panels: readonly GalleryMesh[]) {
  const p = panels[0]?.positions;
  if (!p || panels.some((m) => m.positions !== p)) throw Error("Disconnected helmet streams");
  const edges = new Set<number>();
  const planes = planesFor(source);
  let min = Infinity,
    area = 0,
    faces = 0;
  const n = p.length / 3;
  const x = source[0] ?? NaN,
    y = source[1] ?? NaN,
    z = source[2] ?? NaN;
  for (const { indices } of panels)
    for (let i = 0; i < indices.length; i += 3) {
      faces++;
      for (let j = 0; j < 3; j++) {
        const u = indices[i + j] ?? -1,
          v = indices[i + ((j + 1) % 3)] ?? -1;
        const e = u * n + v;
        if (edges.has(e) || u === v) throw Error("Duplicate membrane face");
        edges.add(e);
      }
      const a = 3 * (indices[i] ?? -1),
        b = 3 * (indices[i + 1] ?? -1),
        c = 3 * (indices[i + 2] ?? -1);
      const ax = (p[a] ?? NaN) - x,
        ay = (p[a + 1] ?? NaN) - y,
        az = (p[a + 2] ?? NaN) - z;
      const bx = (p[b] ?? NaN) - x,
        by = (p[b + 1] ?? NaN) - y,
        bz = (p[b + 2] ?? NaN) - z;
      const cx = (p[c] ?? NaN) - x,
        cy = (p[c + 1] ?? NaN) - y,
        cz = (p[c + 2] ?? NaN) - z;
      let gap = -Infinity;
      for (const q of planes) {
        const lowest = Math.min(
          ax * q.x + ay * q.y + az * q.z,
          bx * q.x + by * q.y + bz * q.z,
          cx * q.x + cy * q.y + cz * q.z,
        );
        gap = Math.max(gap, lowest + q.x * x + q.y * y + q.z * z - q.high);
      }
      min = Math.min(min, gap);
      const la = Math.hypot(ax, ay, az),
        lb = Math.hypot(bx, by, bz),
        lc = Math.hypot(cx, cy, cz);
      const det = ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
      const den =
        la * lb * lc +
        la * (bx * cx + by * cy + bz * cz) +
        lb * (ax * cx + ay * cy + az * cz) +
        lc * (ax * bx + ay * by + az * bz);
      area += 2 * Math.atan2(det, den);
    }
  for (const edge of edges)
    if (!edges.has((edge % n) * n + Math.floor(edge / n))) throw Error("Open panel seam");
  return { min, faces, turns: area / (4 * Math.PI), euler: n - edges.size / 2 + faces };
}

describe("measured opt-in crest carrier", () => {
  it("does not change the selected helmet or other pieces in any existing outfit", () => {
    const polar = outfits[0]?.providers;
    expect(polar?.length).toBe(9);
    expect(outfits.slice(0, 3).some((p) => p.providers.includes(id))).toBe(false);
    expect(pins.map((item) => item.provider)).toEqual(
      polar?.map((p) => (p === "star-wars.patrol.helmet" ? id : p)),
    );
    expect(fleet.find((p) => p.id === id)?.hiddenRegions).toEqual([]);
  });

  for (const [name, options] of cases)
    for (const [lod, expected] of [
      ["near", 832],
      ["mid", 528],
      ["far", 288],
    ] as const)
      it(
        name + " " + lod + " encloses real face, hair, ears and crest without masking",
        async () => {
          const body = await buildEquipmentBody(name === "Human" ? "human" : "species", {
            ...options,
            lod,
          });
          const ids = new Set(regions.flatMap((key) => body.regions[key] ?? []));
          const full = composeOutfit(body, fleet, pins);
          const exposed = new Set(
            full.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]),
          );
          for (const part of ids) expect(exposed.has(part), part).toBe(true);
          if (name !== "Human") expect(body.regions.crown?.length).toBeGreaterThan(0);
          const shell = carrier(full);
          expect(shell.map((m) => m.part)).toEqual(
            ["dome", "screen", "brow", "seal", "keel", "vent"].map((key) => id + "/" + key),
          );
          const source = points(body.model, ids);
          const proof = certify(source, shell);
          expect(proof.faces).toBe(expected);
          expect(proof.euler).toBe(2);
          expect(proof.turns).toBeCloseTo(1, 6);
          expect(proof.min).toBeGreaterThan(0.007);
          // The live neck crosses the closing seal by design. Neither shoulder
          // cups nor the breastplate should reach the lower edge of that seal.
          const plates = full.meshes.filter(
            (m) =>
              m.part.startsWith("star-wars.patrol.cuirass/") ||
              m.part.startsWith("star-wars.patrol.pauldrons/"),
          );
          expect(wearableBounds(shell).bottom).toBeGreaterThan(wearableBounds(plates).top);
        },
      );

  it("refuses the original closed masks and excessive growth; detects a single displaced seam", async () => {
    const body = await buildEquipmentBody("species", { drake: 1, lod: "near" });
    for (const provider of ["star-wars.patrol.helmet", "star-wars.classic.helmet"])
      expect(() => composeOutfit(body, fleet, [{ provider }])).toThrow(/crown/iu);
    // A pathological trailing crest reaches the tail. Reuse real, valid
    // indexed surfaces instead of poisoning one float to trip a schema error.
    const long = {
      ...body,
      regions: {
        ...body.regions,
        crown: [...(body.regions.crown ?? []), ...(body.regions.tail ?? [])],
      },
    };
    expect(() => composeOutfit(long, fleet, [{ provider: id }])).toThrow(
      /exceeds the closed crest carrier/iu,
    );
    const ids = new Set(regions.flatMap((key) => body.regions[key] ?? []));
    const source = points(body.model, ids);
    const narrow = composeOutfit(body, fleet, [
      { provider: id, values: { visorArc: 90, visorRise: 73, relief: 2 } },
    ]);
    const wide = composeOutfit(body, fleet, [
      { provider: id, values: { visorArc: 164, visorRise: 122, relief: 14 } },
    ]);
    expect(wide.facts?.["Hidden body parts"]).toBe(0);
    expect(narrow.facts?.["Hidden body parts"]).toBe(0);
    expect(certify(source, carrier(narrow)).min).toBeGreaterThan(0.003);
    const shell = carrier(wide);
    expect(certify(source, shell).min).toBeGreaterThan(0.014);
    const corrupt = shell[0]?.positions.slice();
    if (!corrupt) throw Error("Missing crest shell");
    // Pull one shared point inside the actual face without changing the
    // body, visible owners, index topology, finiteness or material roles.
    corrupt.set(source.subarray(0, 3), 0);
    expect(
      certify(
        source,
        shell.map((m) => ({ ...m, positions: corrupt })),
      ).min,
    ).toBeLessThan(1e-6);
  });
});
