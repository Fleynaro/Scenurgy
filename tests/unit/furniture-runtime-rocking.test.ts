import { expect, it } from "vitest";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import type { MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import gallery from "@scenurgy/furniture-pack/gallery";

// Read the geometry in the same coordinate frame as the actor, not the
// analytical guide or the bounds declared by the workshop. Every member of
// a rocker moves as one assembly, even its trim and soft furnishings.
function contacts(model: GalleryModel, poses: readonly MechanismPose[]) {
  const lead = poses[0];
  if (!lead) throw Error("No visible rolling assembly");
  const [s, x, z, c] = lead.rotation;
  const [u, v, w] = lead.translation;
  if (x !== 0 || z !== 0 || u !== 0 || lead.linear)
    throw Error("Expected transverse-axis rolling only");
  for (const pose of poses)
    if (
      pose.linear ||
      pose.rotation.some((q, i) => q !== lead.rotation[i]) ||
      pose.translation.some((t, i) => t !== lead.translation[i])
    )
      throw Error("A member detached from the rocking frame");
  const cos = 1 - 2 * s * s,
    sin = 2 * c * s;
  let max = -Infinity,
    min = Infinity,
    left = Infinity,
    right = Infinity;
  // Read each vertex once, including points belonging to the upper frame:
  // an upswept arm passing through the ground must not be missed here.
  for (const { positions: p } of model.meshes) {
    for (let i = 0; i < p.length; i += 3) {
      const a = p[i] ?? NaN,
        b = p[i + 1] ?? NaN,
        d = p[i + 2] ?? NaN;
      const height = cos * b - sin * d + v;
      if (a < 0) left = Math.min(left, height);
      else right = Math.min(right, height);
      if (Math.abs(height) <= 1e-6) {
        const depth = sin * b + cos * d + w;
        min = Math.min(min, depth);
        max = Math.max(max, depth);
      }
    }
  }
  expect(left).toBeCloseTo(0, 5);
  expect(right).toBeCloseTo(0, 5);
  return (min + max) * 0.5;
}

for (const id of ["rocking-chair", "rocking-cradle"]) {
  it.each(["near", "mid", "far"])(
    "rolls " + id + " continuously on both soles at %s, without slip, lift or penetration",
    async (lod) => {
      const card = gallery.find((item) => item.id === id);
      const base = card?.presets[0]?.values;
      if (!card || !base) throw Error("Missing rolling fixture");
      for (const edits of [
        {},
        id === "rocking-chair"
          ? { depth: 1.46, height: 0.75, width: 0.85, rise: 0.16, gauge: 1.35, lean: 0.39 }
          : { depth: 1.54, height: 0.54, width: 0.93, rise: 0.17, gauge: 0.06, deck: 0.35 },
      ]) {
        const model = await card.build({ ...base, ...edits, lod });
        const manifest = model.mechanisms;
        const rocking = manifest?.controls[0];
        if (!manifest || !rocking) throw Error("Missing rocker");
        const owners = new Set(
          model.meshes.flatMap((draw) => draw.surfaces?.map((s) => s.part) ?? [draw.part]),
        );
        expect(new Set(rocking.outputs.map((o) => o.part))).toEqual(owners);
        expect(rocking.initial).toBe(0.5);
        const state = createMechanismState(manifest);
        state.setTarget(rocking, 0, 0);
        const half = rocking.durationTicks / 2;
        state.setTarget(rocking, 1, half);
        // In every interval the *same point* on the moving solid remains
        // on the ground. The contact advances only at true tangent changes.
        const hinges = rocking.outputs.filter((o) => o.part === rocking.outputs[0]?.part);
        const used = new Set<number>();
        for (let i = 0; i <= rocking.durationTicks; i++) {
          const z = contacts(model, state.poses(half + i));
          const fraction = i / rocking.durationTicks;
          const hinge = hinges.find(
            (o) => o.phase && fraction > o.phase[0] + 0.002 && fraction < o.phase[1] - 0.002,
          );
          if (hinge?.kind === "hinge") {
            expect(z).toBeCloseTo(hinge.pivot[2], 5);
            used.add(hinge.pivot[2]);
          }
        }
        expect(used.size).toBe(8);
        state.setTarget(rocking, 0.5, half * 3);
        expect(contacts(model, state.poses(half * 4))).toBeCloseTo(0, 6);
      }
    },
  );
}
