import { expect, it } from "vitest";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { buildTempleLift, templeLiftCard } from "@scenurgy/star-wars-pack/levels/jedi-temple/lift";
import { templeAssemblyCard } from "@scenurgy/star-wars-pack/levels/jedi-temple/assembly";

const defaultLift = templeLiftCard.presets[0]?.values ?? {};
const defaultTemple = templeAssemblyCard.presets[0]?.values ?? {};

it.each([0, 1, 2] as const)(
  "moves only the closed Council car in both directions at LOD %i",
  async (lod) => {
    const car = await templeLiftCard.build({ ...defaultLift, lod, rise: 12.5, landing: 2 });
    const manifest = car.mechanisms;
    const control = manifest?.controls[0];
    if (!control || !manifest) throw Error("Missing closed-door travel");
    const pose = createMechanismState(manifest);
    expect(control.initial).toBe(1);
    expect(control.stops?.map(({ id }) => id)).toEqual(["lower", "upper"]);
    expect(control.outputs.some(({ part }) => part === "hall.cabin.floor")).toBe(true);
    expect(control.outputs.every(({ part }) => part.startsWith("hall.cabin."))).toBe(true);
    pose.setTarget(control, 0, 0);
    expect(pose.poses(125).every(({ translation }) => translation[1] === -12.5)).toBe(true);
    pose.setTarget(control, 1, 125);
    expect(pose.poses(250).every(({ translation }) => translation[1] === 0)).toBe(true);
    const open = await templeLiftCard.build({ ...defaultLift, lod, openParked: true });
    expect(open.mechanisms?.controls.map(({ id }) => id)).toEqual(["docked-doors"]);
    const historical = await buildTempleLift(lod);
    expect(historical.transfer.mode).toBe("static");
    expect(historical.mechanisms).toBeUndefined();
  },
  15000,
);

it("composes the lift as a separately addressed occurrence", async () => {
  const temple = await templeAssemblyCard.build({ ...defaultTemple, lod: 2 });
  const control = temple.mechanisms?.controls.find(({ id }) => id === "travel");
  if (!control) throw Error("Missing mounted lift");
  expect(control.path).toEqual(["council-lift"]);
  expect(control.outputs.some(({ part }) => part === "council-lift.hall.cabin.floor")).toBe(true);
  expect(control.outputs.every(({ part }) => part.startsWith("council-lift.hall.cabin."))).toBe(
    true,
  );
}, 30000);

function horizontalExtent(model: GalleryModel, id: string) {
  let min = Infinity;
  let max = -Infinity;
  for (const mesh of model.meshes)
    for (const r of mesh.surfaces ?? []) {
      if (r.part !== id) continue;
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
        const x = mesh.positions[3 * (mesh.indices[i] ?? NaN)] ?? NaN;
        min = Math.min(min, x);
        max = Math.max(max, x);
      }
    }
  return [min, max];
}
it.each([0, 1, 2] as const)(
  "closes only the actual paired lobby and car apertures at both parked stops, LOD %i",
  async (lod) => {
    for (const landing of [1, 2] as const) {
      const initial = { lod, landing, cutaway: false, doorWidth: 2.3 };
      const open = await templeLiftCard.build({ ...defaultLift, ...initial, openParked: true });
      const closed = await buildTempleLift(lod, { ...initial, openParked: false });
      const mechanism = open.mechanisms;
      const c = mechanism?.controls[0];
      if (!mechanism || !c) throw Error("Missing actual docked-door control");
      const stop = landing === 1 ? "lower" : "upper";
      expect(c.id).toBe("docked-doors");
      expect(c.initial).toBe(1);
      expect(c.path).toEqual([stop]);
      expect(c.outputs).toHaveLength(lod === 2 ? 12 : 16);
      const state = createMechanismState(mechanism);
      state.setTarget(c, 0, 0);
      for (const { part, translation } of state.poses(c.durationTicks)) {
        expect(
          part.startsWith("hall." + stop + ".threshold.leaves.") ||
            part.startsWith("hall.cabin." + stop + ".leaves."),
        ).toBe(true);
        expect(translation[1]).toBe(0);
        expect(translation[2]).toBe(0);
        const a = horizontalExtent(open, part);
        const b = horizontalExtent(closed, part);
        expect((a[0] ?? NaN) + translation[0]).toBeCloseTo(b[0] ?? NaN, 5);
        expect((a[1] ?? NaN) + translation[0]).toBeCloseTo(b[1] ?? NaN, 5);
      }
      state.setTarget(c, 1, c.durationTicks);
      expect(
        state
          .poses(2 * c.durationTicks)
          .every(({ translation }) => translation.every((v) => v === 0)),
      ).toBe(true);
    }
  },
  15000,
);
