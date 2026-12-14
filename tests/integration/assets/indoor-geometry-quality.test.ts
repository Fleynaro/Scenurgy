import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import type { GalleryBuilder, GalleryGeometryQuality, GalleryModel } from "@scenurgy/asset-sdk";
import indoor from "@scenurgy/indoor-props-pack/gallery";

const tiers = ["eco", "standard", "high", "ultra"] as const;
function card(id: string) {
  const found = indoor.find((b) => b.id === id);
  if (!found) throw Error("Missing prop: " + id);
  return found;
}
function inspect(builder: GalleryBuilder, geometryQuality: GalleryGeometryQuality, lod = 0) {
  const base = builder.presets[0]?.values;
  if (!base || !builder.buildGeometry) throw Error("Missing geometry: " + builder.id);
  const values = { ...base, [Object.hasOwn(base, "detail") ? "detail" : "lod"]: lod };
  return builder.buildGeometry(values, { geometryQuality });
}
function digest(model: GalleryModel) {
  const h = createHash("sha256");
  for (const m of model.meshes) {
    if (!m.normals) throw Error("Missing stock normals");
    h.update(m.positions).update(m.indices).update(m.normals);
  }
  return h.digest("hex");
}
function identity(model: GalleryModel) {
  return {
    motion: model.mechanisms,
    power: model.lightControls,
    stage: model.stage,
    draws: model.meshes.map((m) => [
      m.material,
      m.color,
      m.stock,
      m.roughness,
      m.opacity,
      m.metallic,
      m.emission,
      m.surfaces?.map(({ part, slot }) => [part, slot]),
    ]),
  };
}

test("the staged indoor catalog preserves owners, live controls and finishes at every tool budget", async () => {
  for (const b of indoor) {
    const first = b.presets[0];
    if (!first) throw Error("No preset " + b.id);
    const base = await b.build(first.values);
    const shape = digest(base);
    let previous = 0;
    for (const tier of tiers) {
      const m = await inspect(b, tier);
      if (tier === "standard") expect(digest(m), b.id).toBe(shape);
      expect(identity(m), b.id).toEqual(identity(base));
      const triangles = m.meshes.reduce((n, g) => n + g.indices.length / 3, 0);
      expect(triangles, b.id).toBeGreaterThanOrEqual(previous);
      if (tier === "ultra" && m.facts?.["Geometry (budget limit)"] !== "standard")
        expect(digest(m), b.id).not.toBe(shape);
      expect(triangles, b.id).toBeLessThanOrEqual(24000);
      previous = triangles;
    }
  }
}, 60000);

test.each(["kettle", "wineglass", "blender", "washing-machine"])(
  "%s: quality is not distance and cannot inflate a distant mesh",
  async (id) => {
    const b = card(id);
    for (const level of [0, 1, 2]) {
      const shapes = new Set<string>();
      for (const q of tiers) shapes.add(digest(await inspect(b, q, level)));
      expect(shapes.size).toBe(level === 0 ? 4 : 1);
    }
  },
);

test("both seams of the turned bowl lip close by shared indices, not coincident end caps", async () => {
  const m = await inspect(card("bowl"), "ultra");
  const edges = new Map<string, number>();
  for (const mesh of m.meshes)
    for (const r of mesh.surfaces ?? []) {
      if (r.part !== "lip") continue;
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i += 3) {
        for (let k = 0; k < 3; k++) {
          const a = mesh.indices[i + k],
            b = mesh.indices[i + ((k + 1) % 3)];
          if (a === undefined || b === undefined || a === b) throw Error("Degenerate rim");
          const key = String(Math.min(a, b)) + ":" + String(Math.max(a, b));
          edges.set(key, (edges.get(key) ?? 0) + 1);
        }
      }
    }
  expect(edges.size).toBeGreaterThan(0);
  expect(new Set(edges.values())).toEqual(new Set([2]));
});

test("transparent tapered jug has a real smooth, sloped outer wall and opposite inner glass", async () => {
  const m = await inspect(card("blender"), "ultra");
  const glass = m.meshes.find((mesh) => mesh.surfaces?.some((s) => s.part === "jug.glass"));
  if (!glass?.normals) throw Error("Missing jug");
  const normals = new Set<string>();
  for (let i = 0; i < glass.normals.length; i += 3) {
    const x = glass.normals[i] ?? 0,
      y = glass.normals[i + 1] ?? 0,
      z = glass.normals[i + 2] ?? 0;
    if (Math.abs(y) < 0.999) normals.add([x.toFixed(3), y.toFixed(3), z.toFixed(3)].join(","));
  }
  expect(normals.size).toBeGreaterThan(100);
});

test("a dense edit reduces tool sampling without deleting a coil or a tie", async () => {
  const b = card("placemat");
  const base = b.presets[0]?.values;
  if (!base || !b.buildGeometry) throw Error("Missing editable placemat");
  const edited = { ...base, coils: 22, ties: 23, braid: 87 };
  const inspected = await b.buildGeometry(edited, { geometryQuality: "ultra" });
  const regular = await b.build(edited);
  expect(inspected.facts?.["Geometry (budget limit)"]).toMatch(/^(high|standard)$/);
  expect(identity(inspected)).toEqual(identity(regular));
  expect(inspected.meshes.reduce((n, m) => n + m.indices.length / 3, 0)).toBeLessThanOrEqual(24000);
});
