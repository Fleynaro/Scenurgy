import { describe, expect, it } from "vitest";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import gallery from "@scenurgy/levels-pack/gallery";
import { buildModule, decodeLevel, mountGateControl, planLevel } from "@scenurgy/levels-pack";

const cross = ([a, b, c]: Vec3, [x, y, z]: Vec3): Vec3 => [
  b * z - c * y,
  c * x - a * z,
  a * y - b * x,
];
const shift = ([a, b, c]: Vec3, [x, y, z]: Vec3, scale = 1): Vec3 => [
  a + x * scale,
  b + y * scale,
  c + z * scale,
];

function card(id: string) {
  const builder = gallery.find((value) => value.id === id);
  if (!builder) throw new RangeError("Missing Levels Gallery card");
  return builder;
}

function manifest(model: GalleryModel) {
  const owners = new Set<string>();
  for (const mesh of model.meshes)
    for (const surface of mesh.surfaces ?? []) owners.add(surface.part);
  validateMechanismManifest(model.mechanisms, owners);
  return { manifest: model.mechanisms, owners };
}

describe("Levels Gallery reusable gate", () => {
  it.each([0, 1, 2])("moves one of two mounted copies at LOD %i", async (lod) => {
    const builder = card("layout");
    const preset = builder.presets.find((value) => value.name === "Independent bulkheads");
    if (!preset) throw new Error("Missing independent gate example");
    const model = await builder.build({ ...preset.values, lod });
    const { manifest: binding, owners } = manifest(model);
    expect(binding.controls).toHaveLength(2);
    const [first, second] = binding.controls;
    if (!first || !second) throw new Error("Missing expected bulkheads");
    expect(first.path).toEqual(["link", "alpha", "gate"]);
    expect(second.path).toEqual(["link", "beta", "gate"]);
    expect(first.id).toBe(second.id);
    expect(first.outputs).toHaveLength(4);
    expect(second.outputs).toHaveLength(4);
    expect(owners.has("link.alpha.control.-1.button")).toBe(true);
    const runtime = createMechanismState(binding);
    const before = runtime.poses(0);
    runtime.setTarget(first, 1, 5);
    const after = runtime.poses(5 + first.durationTicks);
    const moved = after.filter((pose, i) => JSON.stringify(pose) !== JSON.stringify(before[i]));
    expect(moved.map((pose) => pose.part)).toEqual(first.outputs.map((output) => output.part));
    expect(
      after.some((pose) => pose.part.includes(".control.") || pose.part.includes(".jamb.")),
    ).toBe(false);
    expect(runtime.read(second, 100)).toEqual({ current: 0, target: 0, moving: false });
    expect(runtime.read(first, 100)).toEqual({ current: 1, target: 1, moving: false });
    // Each child travels in its own transverse frame. A 90-degree mount
    // exchanges the horizontal axes and leaves the Y coordinate invariant.
    const one = first.outputs[0],
      two = second.outputs[0];
    if (one?.kind !== "translate" || two?.kind !== "translate") throw new Error("Not split gates");
    expect(Math.abs(one.delta[0])).toBeCloseTo(Math.abs(two.delta[2]));
    expect(Math.abs(one.delta[2])).toBeCloseTo(Math.abs(two.delta[0]));
  });

  it.each(["split", "shutter", "swing", "iris"])(
    "checks all %s owners and restores the closed bind from an initially-open model",
    async (mode) => {
      const builder = card("gate");
      const preset = builder.presets.find((v) => v.name === mode + " door");
      if (!preset) throw new Error("Missing gate preset");
      const shut = await builder.build({ ...preset.values, open: false });
      const opened = await builder.build({ ...preset.values, open: true });
      const { manifest: binding } = manifest(opened);
      expect(binding.controls[0]?.initial).toBe(1);
      const control = binding.controls[0];
      if (!control) throw new Error("Missing control");
      const runtime = createMechanismState(binding);
      runtime.setTarget(control, 0, 0);
      const motion = runtime.poses(control.durationTicks);
      for (const pose of motion) {
        const first = (model: GalleryModel) => {
          for (const draw of model.meshes) {
            const surface = draw.surfaces?.find(({ part }) => part === pose.part);
            if (!surface) continue;
            const p = draw.indices[surface.firstIndex];
            if (p !== undefined)
              return [
                draw.positions[3 * p] ?? NaN,
                draw.positions[3 * p + 1] ?? NaN,
                draw.positions[3 * p + 2] ?? NaN,
              ] as const;
          }
          throw new RangeError("Missing posed geometry");
        };
        const q = first(opened);
        const closed = first(shut);
        const [x, y, z, w] = pose.rotation;
        // Quaternion rotation without an intermediate renderer or mutable matrix.
        const axis: Vec3 = [x, y, z];
        const twice = shift([0, 0, 0], cross(axis, q), 2);
        const rotated = shift(shift(q, twice, w), cross(axis, twice));
        const restored = shift(rotated, pose.translation);
        for (const n of [0, 1, 2] as const) expect(restored[n]).toBeCloseTo(closed[n], 3);
      }
    },
  );

  it("rotates hinge points and axes without translating vectors", () => {
    const control = mountGateControl(
      {
        id: "open",
        path: ["hinge"],
        label: "Swing",
        initial: 0,
        durationTicks: 30,
        outputs: [{ part: "leaf", kind: "hinge", pivot: [2, 1, 3], axis: [0, 0, 1], radians: 1 }],
      },
      { origin: [10, 4, -7], yaw: Math.PI / 2, owner: "cell.room", path: ["gate", "second"] },
    );
    expect(control.path).toEqual(["gate", "second", "hinge"]);
    const output = control.outputs[0];
    if (output?.kind !== "hinge") throw new Error("Expected a hinge");
    expect(output.part).toBe("cell.room.leaf");
    expect(output.pivot).toEqual([7, 5, -5]);
    expect(output.axis[0]).toBeCloseTo(-1);
    expect(output.axis[1]).toBe(0);
    expect(output.axis[2]).toBeCloseTo(0);
  });

  it("does not add runtime movement to retained World modules", async () => {
    const builder = card("layout");
    const preset = builder.presets.find((v) => v.name === "Independent bulkheads");
    if (!preset) throw new Error("Missing test graph");
    const planned = planLevel(decodeLevel(String(preset.values.layout)));
    const module = planned.links[0];
    if (!module) throw new Error("Missing test bulkhead");
    const old = await buildModule(module, planned.seed, 2);
    const runtime = await buildModule(module, planned.seed, 2, undefined, true);
    expect(old.mechanism).toBeUndefined();
    expect(runtime.mechanism).toBeDefined();
    // No permanent static collider on a movable leaf in the preview. The
    // original signed static edition still generates its closed-leaf contact.
    expect(runtime.contact.length).toBeLessThan(old.contact.length);
  });

  it("materializes exact three-field historical worker settings without preview geometry", async () => {
    const builder = card("layout"),
      preset = builder.presets.find((v) => v.name === "Independent bulkheads");
    if (!preset) throw new RangeError("Missing test graph");
    const { layout } = preset.values;
    if (typeof layout !== "string") throw new Error("Missing Director intent");
    const fixed = await builder.build({ layout, lod: 2, cut: 1 });
    const interactive = await builder.build({ layout, lod: 2, cut: 1, gateMotion: true });
    expect(fixed.mechanisms).toBeUndefined();
    expect(interactive.mechanisms?.controls).toHaveLength(2);
    expect(fixed.meshes.flatMap((draw) => draw.surfaces?.map((face) => face.part))).toContain(
      "link.alpha.door.split.0",
    );
  });
});
