import { describe, expect, it } from "vitest";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import { escapePodCards } from "@scenurgy/star-wars-pack/props/invisible-hand/escape-pod-hatch";
import { shipLayoutGallery } from "@scenurgy/star-wars-pack/levels/invisible-hand/ship-layout";
import { escapePodSceneGallery } from "@scenurgy/star-wars-pack/levels/invisible-hand/escape-pod-gallery/scene/gallery";

const [hatch, cabin] = escapePodCards({ namespace: "star-wars", version: "1.0.0" });
if (!hatch || !cabin) throw Error("Missing real escape pod cards");

type Bounds = { min: number[]; max: number[] };
/** Independently survey the actual indexed surface, not the part's declaration.
 * Keep all three axes to catch an accidentally unrotated mounted slide. */
function bounds(model: GalleryModel) {
  const parts = new Map<string, Bounds>();
  for (const mesh of model.meshes)
    for (const r of mesh.surfaces ?? []) {
      const box = parts.get(r.part) ?? {
        min: [Infinity, Infinity, Infinity],
        max: [-Infinity, -Infinity, -Infinity],
      };
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
        const at = (mesh.indices[i] ?? NaN) * 3;
        for (const axis of [0, 1, 2]) {
          const coord = mesh.positions[at + axis] ?? NaN;
          box.min[axis] = Math.min(box.min[axis] ?? NaN, coord);
          box.max[axis] = Math.max(box.max[axis] ?? NaN, coord);
        }
      }
      parts.set(r.part, box);
    }
  return parts;
}
function checkStroke(
  bind: GalleryModel,
  actual: GalleryModel,
  control: MechanismControl,
  to: number,
) {
  const a = bounds(bind);
  const b = bounds(actual);
  expect([...a.keys()].sort()).toEqual([...b.keys()].sort());
  const byOwner = new Map(control.outputs.map((x) => [x.part, x]));
  for (const [owner, box] of a) {
    const next = b.get(owner);
    const stroke = byOwner.get(owner);
    if (!next) throw Error("Missing surveyed surface " + owner);
    if (stroke && stroke.kind !== "translate") throw Error("Unexpected nonrigid escape hatch");
    let error = 0;
    for (const axis of [0, 1, 2]) {
      const delta = (stroke?.delta[axis] ?? 0) * (to - control.initial);
      for (const face of ["min", "max"] as const)
        error = Math.max(
          error,
          Math.abs((box[face][axis] ?? NaN) + delta - (next[face][axis] ?? NaN)),
        );
    }
    if (!(error < 0.00002)) throw Error(owner + " deviates by " + String(error) + " m");
  }
}
describe("retained Invisible Hand escape hatch", () => {
  it.each(["near", "mid", "far"])(
    "matches every inspected initial and end leaf at %s",
    async (lod) => {
      const initial = 0.41;
      const raw = { ...hatch.presets[0]?.values, lod, diameter: 1.83, openFraction: initial };
      const bind = await hatch.build(raw);
      const first = bind.mechanisms?.controls[0];
      if (!first) throw Error("Missing hatch control");
      expect(first.initial).toBe(initial);
      const owners = first.outputs.map((x) => x.part);
      expect(owners.filter((x) => !x.endsWith(".joint"))).toHaveLength(4);
      expect(owners.some((x) => x.includes(".pocket") || x.includes(".cabin"))).toBe(false);
      if (lod === "near") expect(owners.filter((x) => x.endsWith(".joint"))).toHaveLength(4);
      for (const target of [0, 0.71, 1])
        checkStroke(bind, await hatch.build({ ...raw, openFraction: target }), first, target);
      expect((await cabin.build({ ...cabin.presets[0]?.values, lod })).mechanisms).toBeUndefined();
    },
  );

  it("moves only the addressed pod, on real rotated mounting axes", async () => {
    const raw = { ...escapePodSceneGallery.presets[0]?.values, lod: 2, bays: 2, cutaway: false };
    const bind = await escapePodSceneGallery.build({
      ...raw,
      openings: '{"port-2":0.13,"starboard-2":0.6}',
    });
    const acts = bind.mechanisms?.controls ?? [];
    expect(acts).toHaveLength(4);
    expect(new Set(acts.flatMap((x) => x.outputs.map(({ part }) => part))).size).toBe(16);
    for (const station of ["port-2", "starboard-2"]) {
      const control = acts.find((x) => x.path?.[0] === "pod." + station);
      if (!control) throw Error("Missing independent pod " + station);
      const pose = { "port-2": 0.13, "starboard-2": 0.6, [station]: 1 };
      checkStroke(
        bind,
        await escapePodSceneGallery.build({ ...raw, openings: JSON.stringify(pose) }),
        control,
        1,
      );
    }
    const survey = await escapePodSceneGallery.build({ ...raw, cutaway: true });
    expect(survey.mechanisms?.controls.map((x) => x.path?.[0])).toEqual([
      "pod.port-1",
      "pod.port-2",
    ]);
  });

  it.each([false, true])(
    "mounts retained hatch geometry on the complete ship (cutaway %s)",
    async (cutaway) => {
      const raw = { ...shipLayoutGallery.presets[0]?.values, lod: 2, podPairs: 2, cutaway };
      const initial = 0.45;
      const bind = await shipLayoutGallery.build({ ...raw, hatchOpening: initial });
      const controls = bind.mechanisms?.controls ?? [];
      expect(controls.map(({ id, initial: pose }) => [id, pose])).toEqual(
        Array.from({ length: cutaway ? 2 : 4 }, () => ["hatch", initial]),
      );
      expect(
        controls.every(({ path }) => path?.[0] === "pods" && path[1]?.startsWith("pod.")),
      ).toBe(true);
      const outputs = controls.flatMap((x) => x.outputs);
      expect(new Set(outputs.map(({ part }) => part)).size).toBe(outputs.length);
      // The construction preset changes all hatches at once. Overlay their
      // independently addressed disjoint sets to compare the actual geometry.
      const all = { id: "comparison", label: "Comparison", initial, durationTicks: 1, outputs };
      checkStroke(bind, await shipLayoutGallery.build({ ...raw, hatchOpening: 1 }), all, 1);
    },
    // Each case assembles two complete ships and surveys every indexed
    // face, not just the moving leaves. Keep the deadline local to that pair.
    15_000,
  );
});
