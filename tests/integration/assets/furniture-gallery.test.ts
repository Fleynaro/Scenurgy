import { createHash } from "node:crypto";
import { it, expect } from "vitest";
import { furnitureManifest } from "@scenurgy/furniture-pack";
import cards from "@scenurgy/furniture-pack/gallery";
import type { GalleryModel } from "@scenurgy/asset-sdk";

const roles = new Set<string>(furnitureManifest.symbols.map((s) => s.id));
/** @param model - Actual SDK projection.
 * @returns Geometry-only fingerprint, costs and visible components. Finishes
 * are excluded deliberately: a recolour must not count as a geometric variant. */
function inspect(model: GalleryModel) {
  let triangles = 0,
    bytes = 0,
    base = Infinity;
  const hash = createHash("sha256"),
    owners = new Set<string>();
  for (const m of model.meshes) {
    const n = m.normals;
    if (!n || n.length !== m.positions.length || !roles.has(m.material))
      throw Error("Unmapped finish or normal");
    hash.update(m.positions).update(n).update(m.indices);
    triangles += m.indices.length / 3;
    bytes += m.positions.byteLength + n.byteLength + m.indices.byteLength;
    let first = 0;
    for (const part of m.surfaces ?? [
      { part: m.part, firstIndex: 0, indexCount: m.indices.length, slot: m.part },
    ]) {
      if (
        part.slot !== part.part ||
        part.firstIndex !== first ||
        !part.indexCount ||
        part.indexCount % 3 !== 0
      )
        throw Error("Ambiguous hit interval");
      first += part.indexCount;
      const role = part.part.split(".")[0];
      if (!role || !roles.has("furniture:part." + role) || owners.has(part.part))
        throw Error("Unregistered or duplicated " + part.part);
      owners.add(part.part);
    }
    if (first !== m.indices.length) throw Error("Unattributed triangles");
    for (let i = 1; i < m.positions.length; i += 3) base = Math.min(base, m.positions[i] ?? NaN);
  }
  return { hash: hash.digest("hex"), owners, triangles, bytes, base };
}
/** @param model - Geometry to query independently of the declared part centre.
 * @param x - Ray offset in metres. @param z - Ray depth in metres.
 * @returns First visible hit from above. Project each face to XZ, interpolate
 * Y barycentrically, skip edge-on projections and choose the nearest surface. */
function top(model: GalleryModel, x: number, z: number) {
  let highest = -Infinity,
    owner = "";
  for (const { positions: p, indices: t, surfaces, part } of model.meshes) {
    const q = (i: number, k: number) => p[(t[i] ?? NaN) * 3 + k] ?? NaN;
    for (let i = 0; i < t.length; i += 3) {
      const x0 = q(i, 0),
        z0 = q(i, 2),
        ux = q(i + 1, 0) - x0,
        uz = q(i + 1, 2) - z0,
        vx = q(i + 2, 0) - x0,
        vz = q(i + 2, 2) - z0;
      const area = ux * vz - uz * vx;
      if (Math.abs(area) < 1e-12) continue;
      const s = ((x - x0) * vz - (z - z0) * vx) / area,
        r = (ux * (z - z0) - uz * (x - x0)) / area;
      if (s < 0 || r < 0 || s + r > 1) continue;
      const y = (1 - s - r) * q(i, 1) + s * q(i + 1, 1) + r * q(i + 2, 1);
      if (y > highest) {
        highest = y;
        owner =
          surfaces?.find((k) => k.firstIndex <= i && i < k.firstIndex + k.indexCount)?.part ?? part;
      }
    }
  }
  return owner;
}

it("registers a furniture operation for every distinct editor entry", () => {
  expect(cards).toHaveLength(50);
  expect(new Set(cards.map((c) => c.id)).size).toEqual(cards.length);
  for (const { id, fields, presets } of cards) {
    expect(roles.has("furniture:make." + id)).toBe(true);
    expect(fields.filter((f) => f.kind === "select").map((f) => f.key)).toEqual(["lod"]);
    expect(fields.length).toBeGreaterThanOrEqual(13);
    expect(presets.length).toBeGreaterThanOrEqual(3);
  }
});
for (const card of cards) {
  it(card.id + " preserves picked parts and floor contacts through three real LODs", async () => {
    const base = card.presets[0]?.values;
    if (!base) throw Error("Missing default");
    const extremes = ["min", "max"].map((_, i) =>
      Object.fromEntries(
        card.fields.flatMap((f, j) =>
          f.kind === "range" ? [[f.key, (j + i) % 2 === 0 ? f.min : f.max]] : [],
        ),
      ),
    );
    const shapes = new Set<string>();
    for (const [index, params] of [...card.presets.map((p) => p.values), ...extremes].entries()) {
      let previous: ReturnType<typeof inspect> | undefined, reference: GalleryModel["facts"];
      for (const [level, lod] of ["near", "mid", "far"].entries()) {
        const model = await card.build({ ...params, lod }),
          m = inspect(model);
        expect(model.facts?.LOD).toEqual(level);
        if (!["wall-shelf", "coat-rail"].includes(card.id))
          expect(Math.abs(m.base)).toBeLessThan(0.002);
        expect(model.meshes.length).toBeLessThanOrEqual(7);
        expect(m.triangles).toBeLessThan(48001);
        expect(m.bytes).toBeLessThan(6000000);
        if (previous) {
          expect(m.triangles).toBeLessThan(previous.triangles);
          expect(m.bytes).toBeLessThan(previous.bytes);
          for (const id of m.owners)
            if (!previous.owners.has(id)) throw Error("Part appeared only at lower detail: " + id);
          for (const key of ["Parts", "Attachments", "Supports", "Colliders"])
            expect(model.facts?.[key]).toEqual(reference?.[key]);
        } else {
          reference = model.facts;
          if (index < card.presets.length) shapes.add(m.hash);
          if (index === 0) expect(inspect(await card.build(base)).hash).toEqual(m.hash);
        }
        previous = m;
      }
    }
    expect(shapes.size).toEqual(card.presets.length);
    await expect(card.build({ ...base, width: Number.NaN })).rejects.toThrow();
    await expect(card.build({ ...base, style: "royal" })).rejects.toThrow();
  });
}
it("resolves the seat before its frame, independent of tint, and removes disabled hardware", async () => {
  const chair = cards.find((c) => c.id === "armchair");
  if (!chair) throw Error("Unknown armchair");
  const preset = chair.presets[0]?.values;
  for (const lod of ["near", "mid", "far"]) {
    const model = await chair.build({
      ...preset,
      lod,
      wood: 0x101010,
      trim: 0x101010,
      fabric: 0x101010,
    });
    expect(top(model, 0.02, 0.09)).toBe("seat.cushion");
    expect(top(model, 0.02, -0.34)).toBe("back.panel");
    expect(top(model, 3, 3)).toBe("");
    expect([...inspect(model).owners].some((id) => id.startsWith("button."))).toBe(lod === "near");
  }
  const untrimmed = await chair.build({ ...preset, buttons: 0 });
  expect([...inspect(untrimmed).owners].some((id) => id.startsWith("button."))).toBe(false);
});
it("mirrors the sectional, separates bunk rails and keeps a drape-free canopy honest", async () => {
  const sectional = cards.find((c) => c.id === "sectional"),
    bed = cards.find((c) => c.id === "bunk-bed"),
    canopy = cards.find((c) => c.id === "canopy-bed");
  if (!sectional || !bed || !canopy) throw Error("Missing lounge design");
  for (const lod of ["near", "mid", "far"]) {
    for (const end of [0, 1]) {
      const model = await sectional.build({ ...sectional.presets[0]?.values, lod, end });
      const x = end === 0 ? -0.85 : 0.85;
      expect(top(model, x, 0.84)).toBe("seat.return.0");
      expect(top(model, -x, 0.84)).toBe("");
    }
    const beds = await bed.build({ ...bed.presets[0]?.values, lod, steps: 7 });
    const hits = [...inspect(beds).owners];
    expect(hits.filter((id) => id.startsWith("rung."))).toHaveLength(7);
    expect(hits.filter((id) => id.startsWith("mattress."))).toHaveLength(2);
    const open = await canopy.build({ ...canopy.presets[0]?.values, lod, drape: 0, roof: 0 });
    expect(
      [...inspect(open).owners].some(
        (id) => id.startsWith("curtain.") || id.startsWith("valance."),
      ),
    ).toBe(false);
  }
});
it("measures real centre leaves, transparent panels and independently moving drawers", async () => {
  const glass = cards.find((c) => c.id === "coffee-table"),
    leaf = cards.find((c) => c.id === "leaf-table"),
    desk = cards.find((c) => c.id === "writing-desk");
  if (!glass || !leaf || !desk) throw Error("Missing work surface");
  for (const lod of ["near", "mid", "far"]) {
    const clear = await glass.build({ ...glass.presets[0]?.values, lod, shelf: 0 });
    expect(top(clear, 0.02, 0.01)).toBe("pane.center");
    expect(clear.meshes.find((m) => m.part === "pane.center")?.opacity).toBeLessThan(1);
    const table = await leaf.build({ ...leaf.presets[0]?.values, lod, leaves: 3, extension: 0.5 });
    expect(top(table, 0.02, 0.01)).toBe("insert.1");
    const shut = await leaf.build({ ...leaf.presets[0]?.values, lod, leaves: 3, extension: 0 });
    expect(top(shut, 0.02, 0.01)).toBe("leaf.right");
    const opened = await desk.build({ ...desk.presets[0]?.values, lod, open: 0.6 });
    const closed = await desk.build({ ...desk.presets[0]?.values, lod, open: 0 });
    // The rear runner and sides must already exist when shut: the same
    // physical tray slides out at runtime. Probe visibility, not absence.
    expect(inspect(opened).owners).toEqual(inspect(closed).owners);
    expect(inspect(closed).owners).toContain("liner.pedestal.0.back");
    expect(top(closed, 0.44, 0.45)).toBe("");
    expect(top(opened, 0.44, 0.45)).toBe("bottom.pedestal.0");
  }
});
it("opens an actual linen well and distinguishes transmissive cabinet doors from silvered stock", async () => {
  const chest = cards.find((c) => c.id === "linen-chest"),
    casework = cards.find((c) => c.id === "china-cabinet"),
    mirror = cards.find((c) => c.id === "dressing-table");
  if (!chest || !casework || !mirror) throw Error("Missing storage");
  for (const lod of ["near", "mid", "far"]) {
    const params = { ...chest.presets[0]?.values, lod, bands: 0 };
    expect(top(await chest.build({ ...params, opening: 0 }), 0.11, 0.04)).toBe("lid.panel");
    expect(top(await chest.build({ ...params, opening: 93 }), 0.11, 0.04)).toBe("bottom.well");
    const panes = await casework.build({ ...casework.presets[0]?.values, lod });
    expect(
      panes.meshes.some((m) => m.material === "furniture:finish.glass" && m.opacity === 0.22),
    ).toBe(true);
    const silver = await mirror.build({ ...mirror.presets[0]?.values, lod });
    expect(silver.meshes.find((m) => m.material === "furniture:finish.mirror")?.opacity ?? 1).toBe(
      1,
    );
  }
});
it("keeps wall mounts on their mounting plane and changes the folding-screen footprint", async () => {
  for (const id of ["wall-shelf", "coat-rail"]) {
    const wall = cards.find((c) => c.id === id);
    if (!wall) throw Error("Missing wall fixture");
    for (const lod of ["near", "mid", "far"]) {
      const model = await wall.build({ ...wall.presets[0]?.values, lod });
      let min = Infinity;
      for (const mesh of model.meshes)
        for (let i = 2; i < mesh.positions.length; i += 3)
          min = Math.min(min, mesh.positions[i] ?? NaN);
      expect(min).toBeCloseTo(0, 5);
    }
  }
  const screen = cards.find((c) => c.id === "room-divider");
  if (!screen) throw Error("Missing divider");
  const depth = async (angle: number) => {
    const model = await screen.build({ ...screen.presets[0]?.values, angle });
    let max = 0;
    for (const m of model.meshes)
      for (let j = 2; j < m.positions.length; j += 3)
        max = Math.max(max, Math.abs(m.positions[j] ?? NaN));
    return max;
  };
  expect(await depth(53)).toBeGreaterThan(await depth(11));
});
it("keeps secondary stain and independent edge controls observable", async () => {
  const arm = cards.find((c) => c.id === "armchair");
  if (!arm) throw Error("Missing chair");
  const rail = await arm.build({ ...arm.presets[0]?.values, inset: 0xff0000 });
  expect(rail.meshes.find((m) => m.part === "rail.apron")?.color).toEqual([1, 0, 0]);
  for (const id of ["milking-stool", "coat-tree"]) {
    const item = cards.find((c) => c.id === id);
    if (!item) throw Error(id);
    const params = item.presets[0]?.values;
    const low = inspect(await item.build({ ...params, rounding: 0 })),
      high = inspect(await item.build({ ...params, rounding: 1 }));
    expect(low.hash).not.toEqual(high.hash);
    expect(low.owners).toEqual(high.owners);
  }
});
