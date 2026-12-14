import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { palaceGallery } from "@scenurgy/star-wars-pack/props/theed-palace";
import { axisHit } from "./starship-probes";

const models = palaceGallery({ namespace: "star-wars", version: "1.0.0" });
const tiers = ["eco", "standard", "high", "ultra"] as const;

/** Include visible range boundaries, so accidentally retaining the new
 * relief at distance cannot hide behind the original draw count. */
function digest(m: GalleryModel, normals = true, rebate?: string) {
  const h = createHash("sha256");
  for (const mesh of m.meshes) {
    // Standard has the same topology. Only the two rebated seats are
    // intentionally thinner than the signed stock, to avoid coplanar faces.
    if (!rebate || !mesh.surfaces?.some((r) => r.part === rebate)) h.update(mesh.positions);
    h.update(mesh.indices);
    if (normals && mesh.normals) h.update(mesh.normals);
    h.update(JSON.stringify([mesh.part, mesh.surfaces]));
  }
  return h.digest("hex");
}
const parts = (m: GalleryModel) =>
  m.meshes.map((mesh) => [
    mesh.part,
    mesh.material,
    mesh.surfaces?.map((r) => [r.part, r.slot, r.substance]),
  ]);

/** Independently cast against the final Models buffers, not a collider or
 * recipe box. Verify access to negative space and optional face ownership. */
function checkVisible(id: string, m: GalleryModel) {
  const draws = m.meshes.flatMap((mesh) =>
    (mesh.surfaces ?? [{ firstIndex: 0, indexCount: mesh.indices.length, part: mesh.part }]).map(
      (range) => ({
        mesh,
        part: range.part,
        range,
        appearance: mesh.material,
      }),
    ),
  );
  const front = (x: number, y: number) => axisHit(draws, x, y, 2, 1);
  switch (id) {
    case "theed-throne":
      expect(front(0.012, 0.545)?.part).toBe("throne.quilt");
      expect(front(0.008, 1.696)?.part).toBe("throne.bow3");
      break;
    case "theed-high-back-chair":
      expect(front(0.003, 0.1465 * 1.78)?.part).toBe("high-back-chair.welt1");
      expect(front(0.003, 1.34)?.part).toBe("high-back-chair.backPad");
      expect(front(0.003, 0.06)).toBeUndefined();
      break;
    case "theed-council-desk":
      expect(axisHit(draws, 0.011, -0.334, 1, 1)).toBeUndefined();
      expect(front(0.011, 0.43)?.part).toBe("council-desk.apron");
      break;
    case "theed-urn":
      expect(front(0.01, 0.3)?.part).toBe("urn.vessel");
      break;
    case "theed-statue":
      expect(front(0.058, 2.18)?.part).toBe("statue.shadow");
      break;
    case "theed-sconce":
      expect(front(0.001, 0.356)?.part).toBe("sconce.upper");
      expect(axisHit(draws, 0.007, 0.005, 2, -1)?.height).toBeCloseTo(0, 6);
      break;
    default:
      throw Error("Add a visible inspection probe for " + id);
  }
}

for (const model of models) {
  it(
    "preserves " + model.name + " stock and picks across four independent geometry tiers",
    async () => {
      const geometry = model.buildGeometry?.bind(model);
      if (!geometry) throw Error("Missing geometry callback");
      for (const preset of model.presets) {
        const original = await model.build(preset.values);
        let previous = 0;
        for (const geometryQuality of tiers) {
          const m = await geometry(preset.values, { geometryQuality });
          const cost = m.meshes.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0);
          expect(parts(m)).toEqual(parts(original));
          expect(m.facts).toMatchObject(original.facts ?? {});
          expect(cost).toBeGreaterThan(previous);
          expect(cost).toBeLessThanOrEqual(50_000);
          previous = cost;
          if (geometryQuality === "standard") {
            const rebate =
              model.id === "theed-throne"
                ? "throne.seat"
                : model.id === "theed-high-back-chair"
                  ? "high-back-chair.squab"
                  : undefined;
            expect(digest(m, false, rebate)).toBe(digest(original, false, rebate));
          }
          if (preset === model.presets[0]) checkVisible(model.id, m);
        }
        for (const lod of ["mid", "far"]) {
          const values = { ...preset.values, lod };
          expect(digest(await geometry(values, { geometryQuality: "ultra" }))).toBe(
            digest(await model.build(values)),
          );
        }
      }
    },
    30000,
  );
  it(
    "bounds " + model.name + " relief at both design extremes and replays deterministically",
    async () => {
      const preset = model.presets[0]?.values;
      if (!preset || !model.buildGeometry) throw Error("No default inspection");
      for (const upper of [false, true]) {
        const config: GalleryValues = Object.fromEntries(
          model.fields
            .filter((f) => f.kind !== "select")
            .map((f) => [f.key, f.kind === "range" ? (upper ? f.max : f.min) : upper]),
        );
        const values = { ...preset, ...config };
        const make = () => model.buildGeometry?.(values, { geometryQuality: "ultra" });
        const m = await make(),
          replay = await make();
        if (!m || !replay) throw Error("Missing inspection");
        expect(digest(m)).toBe(digest(replay));
        expect(m.meshes.reduce((a, b) => a + b.indices.length / 3, 0)).toBeLessThanOrEqual(50_000);
        for (const mesh of m.meshes) {
          expect(mesh.positions.length / 3).toBeLessThan(65536);
          if (!mesh.normals) throw Error("Missing geometry normals");
          const n = mesh.normals;
          let deviation = 0;
          for (let i = 0; i < n.length; i += 3)
            deviation = Math.max(
              deviation,
              Math.abs(1 - Math.hypot(Number(n[i]), Number(n[i + 1]), Number(n[i + 2]))),
            );
          expect(deviation).toBeLessThan(0.00001);
        }
      }
    },
    30000,
  );
}
