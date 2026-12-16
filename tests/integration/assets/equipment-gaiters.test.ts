import { describe, expect, it } from "vitest";
import { composeOutfit } from "@scenurgy/asset-runtime";
import cards from "@scenurgy/characters-deprecated-pack/gallery";
import { buildEquipmentBody } from "@scenurgy/characters-deprecated-pack/equipment";
import type { GalleryMesh, GalleryModel, WearablePoint } from "@scenurgy/asset-sdk";
import wardrobe, { outfits } from "@scenurgy/wardrobe-deprecated-pack/wearables";
import armor from "@scenurgy/star-wars-pack/wearables";

const id = "wardrobe.gaiters";
const trail =
  outfits
    .find(({ name }) => name === "Alpine trail")
    ?.providers.map((provider) => ({ provider })) ?? [];
const hybrid = { drake: 0.25, reef: 0.35, lynx: 0.4, legLength: 0.24, height: 1.79, fat: 0.41 };
const bodies = [
  ["standard", "human", {}],
  ["lean", "human", { calfSize: 0, fat: 0.03, muscle: 0.15, height: 1.55 }],
  ["heavy", "human", { calfSize: 0.96, fat: 0.9, muscle: 0.5, height: 1.9 }],
  ["hybrid", "species", hybrid],
] as const;

/** @param model - Body or completed outfit, deliberately not the fit callback.
 * @param accept - Exact owner selection independent of material and draw order.
 * @returns Triangle windows over the original indexed buffers. */
function windows(model: GalleryModel, accept: (part: string) => boolean) {
  return model.meshes.flatMap((m) =>
    (m.surfaces ?? [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }])
      .filter((s) => accept(s.part))
      .map((s) => ({
        ...m,
        part: s.part,
        indices: m.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount),
      })),
  );
}

/** @param draw - Emitted triangle range. @param i - Index-stream position.
 * @returns One indexed point in common bind metres. */
function point(draw: GalleryMesh, i: number): WearablePoint {
  const j = 3 * (draw.indices[i] ?? -1),
    p = draw.positions;
  return [p[j] ?? NaN, p[j + 1] ?? NaN, p[j + 2] ?? NaN];
}

/** Clip original triangle polygons against the two actual face elevations.
 * @param poly - Triangle or its surviving convex portion.
 * @param y - Horizontal clipping plane. @param sign - Keep above (+1) or below (-1).
 * @returns Boundary of the in-slab polygon, including any newly cut corners. */
function clip(poly: readonly WearablePoint[], y: number, sign: number) {
  const out: WearablePoint[] = [];
  let a = poly.at(-1);
  if (!a) return out;
  for (const b of poly) {
    const da = sign * (a[1] - y),
      db = sign * (b[1] - y);
    if (da < 0 !== db < 0) {
      const t = da / (da - db);
      out.push([a[0] + t * (b[0] - a[0]), y, a[2] + t * (b[2] - a[2])]);
    }
    if (db >= 0) out.push(b);
    a = b;
  }
  return out;
}

/** Signed horizontal support distance to every outward triangle plane.
 * No assumed radius, circle, joint, field value or vertex correspondence.
 * Within each height slab a linear plane reaches its lowest clearance at
 * a corner of the clipped source. A cap, missing witness or inversion fails.
 * @param source - Real body or independent trouser triangles.
 * @param shell - Actual garment triangles on that leg.
 * @returns Minimum horizontal separation in metres, not a 3D cloth certificate. */
function gap(source: readonly GalleryMesh[], shell: readonly GalleryMesh[]) {
  const slabs = new Map<string, WearablePoint[]>();
  let min = Infinity;
  for (const m of shell)
    for (let i = 0; i < m.indices.length; i += 3) {
      const [x, y, z] = point(m, i),
        b = point(m, i + 1),
        c = point(m, i + 2);
      const lo = Math.min(y, b[1], c[1]),
        hi = Math.max(y, b[1], c[1]);
      const ux = b[0] - x,
        uy = b[1] - y,
        uz = b[2] - z,
        vx = c[0] - x,
        vy = c[1] - y,
        vz = c[2] - z;
      const nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      const length = Math.hypot(nx, nz);
      if (!(hi > lo && length > 0)) throw Error("Cap or collapsed face through the leg");
      const key = String(lo) + ":" + String(hi);
      let points = slabs.get(key);
      if (!points) {
        points = [];
        for (const draw of source)
          for (let j = 0; j < draw.indices.length; j += 3) {
            const tri = [point(draw, j), point(draw, j + 1), point(draw, j + 2)];
            points.push(...clip(clip(tri, lo, 1), hi, -1));
          }
        if (!points.length) throw Error("Missing support under sleeve");
        slabs.set(key, points);
      }
      let lowest = Infinity;
      for (const q of points)
        lowest = Math.min(lowest, nx * (x - q[0]) + ny * (y - q[1]) + nz * (z - q[2]));
      min = Math.min(min, lowest / length);
    }
  if (!Number.isFinite(min)) throw Error("Empty sleeve");
  return min;
}

describe("open measured calf sleeves", () => {
  for (const [label, kind, values] of bodies)
    for (const [lod, count, bytes] of [
      ["near", 2304, 97152],
      ["mid", 960, 45184],
      ["far", 320, 17152],
    ] as const)
      it(
        label + " / " + lod + " retains both shins and clears real skin and separate trousers",
        async () => {
          const body = await buildEquipmentBody(kind, { ...values, lod });
          const bare = composeOutfit(body, wardrobe, [{ provider: id }]);
          expect(bare.facts?.["Hidden body parts"]).toBe(0);
          expect(bare.rig).toBe(body.model.rig);
          for (const [i, m] of body.model.meshes.entries()) expect(bare.meshes[i]).toBe(m);
          const draws = bare.meshes.filter((m) => m.part.startsWith(id + "/"));
          expect(draws).toHaveLength(3);
          expect(draws.reduce((n, m) => n + m.indices.length / 3, 0)).toBe(count);
          expect(
            draws.reduce(
              (n, m) =>
                n +
                m.positions.byteLength +
                m.indices.byteLength +
                (m.normals?.byteLength ?? 0) +
                (m.skin?.weights.byteLength ?? 0) +
                (m.skin?.indices.byteLength ?? 0),
              0,
            ),
          ).toBe(bytes);
          const layered = composeOutfit(body, wardrobe, [...trail].reverse());
          for (const side of ["left", "right"]) {
            const region = side + "Shin",
              prefix = id + "/" + side + ".";
            const skin = windows(body.model, (part) => !!body.regions[region]?.includes(part));
            const fabric = layered.meshes.filter(
              (m) => m.part.startsWith("wardrobe.trousers/") && m.fitRegion === region,
            );
            const shell = windows(bare, (part) => part.startsWith(prefix));
            const outer = windows(layered, (part) => part.startsWith(prefix));
            expect(shell.map((m) => m.part.slice(prefix.length)).sort()).toEqual([
              "cuff",
              "flash.0",
              "flash.1",
              "hem",
              "inset.0",
              "inset.1",
              "shaft",
            ]);
            const joint = body.model.rig.joints.findIndex(
              (j) => j.id === body.anchors[region]?.joint,
            );
            expect(
              shell.every((m) =>
                m.indices.every(
                  (i) => m.skin?.indices[4 * i] === joint && m.skin.weights[4 * i] === 1,
                ),
              ),
            ).toBe(true);
            // One micrometre tolerance for the uploaded positions and cross products.
            const direct = gap(skin, shell),
              covered = gap(fabric, outer);
            expect(direct).toBeGreaterThan(0.004499);
            expect(covered).toBeGreaterThan(0.00349);
            expect(gap(skin, outer)).toBeGreaterThan(0.009999);
          }
        },
      );

  it("detects an independently translated panel and refuses incompatible or missing support", async () => {
    const body = await buildEquipmentBody("human", { lod: "mid" });
    const pin = { provider: id };
    const model = composeOutfit(body, wardrobe, [pin]);
    const skin = windows(body.model, (p) => !!body.regions.leftShin?.includes(p));
    const broken = windows(model, (p) => p === id + "/left.shaft").map((m) => ({
      ...m,
      positions: m.positions.map((x, i) => (i % 3 === 0 ? x - 0.025 : x)),
    }));
    expect(gap(skin, broken)).toBeLessThan(0);
    const provider = wardrobe.find((item) => item.id === id);
    if (!provider) throw Error("Missing gaiter provider");
    // A compatible supplier requiring too much space cannot shrink or
    // erase the shin to force an otherwise admissible fit.
    const bulky = {
      ...provider,
      id: "alternate.bulk",
      provider: "alternate.bulk",
      thickness: 0.15,
    };
    expect(() => composeOutfit(body, [bulky], [{ provider: bulky.id }])).toThrow(
      /overlapping gaiter/iu,
    );
    expect(() =>
      composeOutfit(body, [...armor, ...wardrobe], [pin, { provider: "star-wars.patrol.greaves" }]),
    ).toThrow(/conflict|legs/iu);
    expect(() =>
      composeOutfit(
        { ...body, regions: { ...body.regions, leftShin: body.regions.leftHand ?? [] } },
        wardrobe,
        [pin],
      ),
    ).toThrow(/section/iu);
    expect(() => composeOutfit(body, wardrobe, [{ ...pin, values: { ease: 9 } }])).toThrow(
      /room/iu,
    );
  });

  for (const [name, lod] of [
    ["Saurian", "near"],
    ["Nightwing", "far"],
  ] as const)
    it("allows outward anatomy without inflating the inseam: " + name + " " + lod, async () => {
      const card = cards.find((c) => c.id === "species");
      const preset = card?.presets.find((p) => p.name === name);
      if (!preset) throw Error("Missing public morphology");
      const body = await buildEquipmentBody("species", { ...preset.values, lod });
      const dressed = composeOutfit(body, wardrobe, trail);
      for (const side of ["left", "right"]) {
        const skin = windows(body.model, (part) => !!body.regions[side + "Shin"]?.includes(part));
        const outer = windows(dressed, (part) => part.startsWith(id + "/" + side + "."));
        const trousers = dressed.meshes.filter(
          (m) => m.part.startsWith("wardrobe.trousers/") && m.fitRegion === side + "Shin",
        );
        expect(gap(skin, outer)).toBeGreaterThan(0.009999);
        expect(gap(trousers, outer)).toBeGreaterThan(0.002);
      }
    });

  it("smooths an irregular lateral growth on a short cuff and omits disabled flash strips", async () => {
    const body = await buildEquipmentBody("species", { ...hybrid, lod: "near" });
    const values = { ease: 8, upper: 60, lower: 42, width: 2, stripes: 0, border: 15, roll: 3 };
    const pins = [{ provider: id, values }];
    const a = composeOutfit(body, wardrobe, pins);
    const b = composeOutfit(body, [...wardrobe].reverse(), pins);
    const pick = (m: GalleryModel) => windows(m, (p) => p.startsWith(id + "/"));
    expect(pick(a)).toHaveLength(6);
    expect(pick(a).some((m) => m.part.includes("flash"))).toBe(false);
    expect(pick(a).map((m) => m.positions)).toEqual(pick(b).map((m) => m.positions));
    expect(
      gap(
        windows(body.model, (p) => !!body.regions.leftShin?.includes(p)),
        pick(a).filter((m) => m.part.startsWith(id + "/left.")),
      ),
    ).toBeGreaterThan(0.011499);
  });
});
