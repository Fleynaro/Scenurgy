import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryModel, GalleryGeometryQuality, GalleryValues } from "@scenurgy/asset-sdk";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { buildTiePod, tieHatchControlId } from "@scenurgy/star-wars-pack/spacecraft/tie-pod";
import cards from "@scenurgy/star-wars-pack/gallery";
import { axisHit } from "./starship-probes";

/** Compare the same evaluated inspection product, after the material, stage,
 * mechanism and damage wrappers. Changing vertex counts reindexes ranges;
 * it must not rename, drop or duplicate the physical part or coating. */
function sample(id: string) {
  const card = cards.find((c) => c.id === id);
  const geometry = card?.buildGeometry?.bind(card);
  const p = card?.presets[0]?.values;
  if (!card || !p || !geometry) throw Error("Missing TIE option: " + id);
  const values = { ...p, view: "pilot", opening: 31 };
  const maximum = Object.fromEntries(
    card.fields.flatMap((f) => {
      if (f.kind === "range") return [[f.key, f.max] as const];
      return [];
    }),
  );
  return {
    stock: (changes: GalleryValues = {}) => card.build({ ...values, ...changes }),
    build: (geometryQuality: GalleryGeometryQuality, changes: GalleryValues = {}) =>
      geometry({ ...values, ...changes }, { geometryQuality }),
    maximum,
  };
}
function snapshot(model: GalleryModel) {
  const h = createHash("sha256");
  for (const m of model.meshes) {
    h.update(m.positions);
    if (m.normals) h.update(m.normals);
    h.update(m.indices);
    h.update(JSON.stringify([m.part, m.surfaces]));
  }
  return h.digest("hex");
}
const triangles = (model: GalleryModel) =>
  model.meshes.reduce((s, m) => s + m.indices.length / 3, 0);
const bindings = (model: GalleryModel) =>
  model.meshes.map((m) => [
    m.part,
    m.stock,
    m.emission,
    m.color,
    m.surfaces?.map((r) => [r.part, r.slot, r.sourcePart]),
  ]);

for (const id of ["tie-fighter", "tie-interceptor", "tie-bomber"]) {
  it(
    id + " preserves the live hatch and every stock slot across the four cockpit budgets",
    async () => {
      const card = sample(id);
      const baseline = await card.stock();
      let previous = 0;
      for (const quality of ["eco", "standard", "high", "ultra"] as const) {
        const model = await card.build(quality);
        expect(triangles(model)).toBeGreaterThan(previous);
        previous = triangles(model);
        expect(bindings(model)).toEqual(bindings(baseline));
        expect(model.stage).toEqual(baseline.stage);
        expect(model.emissionControls).toEqual(baseline.emissionControls);
        expect(model.mechanisms).toEqual(baseline.mechanisms);
        if (quality === "standard") expect(snapshot(model)).toEqual(snapshot(baseline));
        if (quality === "ultra") {
          const manifest = model.mechanisms;
          const hatch = manifest?.controls.find((c) => c.id === tieHatchControlId);
          if (!manifest || !hatch) throw Error("Lost lid");
          const state = createMechanismState(manifest);
          state.setTarget(hatch, 1, 0);
          const movement = state.poses(hatch.durationTicks);
          expect(movement.some((p) => p.part === "lid" && Math.abs(p.rotation[0]) > 0.1)).toBe(
            true,
          );
          expect(movement.some((p) => p.part.startsWith("column"))).toBe(false);
          const damaged = await card.build(quality, { destructible: true });
          expect(damaged.fracture).toBeDefined();
          expect(snapshot(damaged)).toBe(snapshot(model));
        }
      }
    },
    20000,
  );
  it(
    id + " bounds dense assignments and leaves Mid, Far and unfitted pods untouched",
    async () => {
      const card = sample(id);
      const high = await card.build("ultra", { ...card.maximum, parked: true });
      expect(triangles(high)).toBeLessThanOrEqual(29000);
      expect(
        high.meshes.every(
          (m) => m.positions.every(Number.isFinite) && m.normals?.every(Number.isFinite),
        ),
      ).toBe(true);
      for (const patch of [{ lod: "mid" }, { lod: "far" }, { interior: false }]) {
        const baseline = snapshot(await card.stock(patch));
        expect(snapshot(await card.build("eco", patch))).toBe(baseline);
        expect(snapshot(await card.build("ultra", patch))).toBe(baseline);
      }
    },
    20000,
  );
}
it("places pressed front registers outside the real sightline and keeps the detached pilot anchors", async () => {
  const base = await buildTiePod(0, { opening: 104 });
  const model = await buildTiePod(0, { opening: 104 }, "ultra");
  expect(model.anchors).toEqual(base.anchors);
  expect(model.construction).toEqual(base.construction);
  const eye = model.anchors.eye;
  if (!eye) throw Error("Missing eye");
  const indexed = model.meshes.flatMap((mesh) =>
    (mesh.surfaces ?? []).map((range) => ({
      range,
      mesh,
      part: range.part,
      appearance: range.slot,
    })),
  );
  expect(axisHit(indexed, eye[0], eye[1], 2, -1, eye[2])?.part).toEqual("window.centre");
  // Probe the centre of two opposed independently addressable lit cells,
  // not the backing sheet or a mesh-level approximation of an entire wall.
  for (const side of [-1, 1]) {
    const hit = axisHit(indexed, side * 0.548, 4.2 + 0.169 + 0.014, 2, -1, eye[2]);
    expect(hit?.part).toEqual((side < 0 ? "wallL" : "wallR") + ".front.high2");
  }
}, 10000);
