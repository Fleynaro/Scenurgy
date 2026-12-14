import { expect, it } from "vitest";
import { applyPose } from "@scenurgy/asset-sdk";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import gallery from "@scenurgy/streetscape-pack/gallery";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

const card = gallery.find(({ id }) => id === "fence");
if (!card) throw Error("Missing installed fence");

function points(meshes: readonly GalleryMesh[], owners: ReadonlySet<string>): Map<string, Vec3[]> {
  const found = new Map<string, Vec3[]>();
  for (const m of meshes)
    for (const { part, firstIndex, indexCount } of m.surfaces ?? [
      { part: m.part, firstIndex: 0, indexCount: m.indices.length },
    ]) {
      if (!owners.has(part)) continue;
      const list = found.get(part) ?? [];
      for (const i of m.indices.subarray(firstIndex, firstIndex + indexCount))
        list.push([
          m.positions[3 * i] ?? NaN,
          m.positions[3 * i + 1] ?? NaN,
          m.positions[3 * i + 2] ?? NaN,
        ]);
      found.set(part, list);
    }
  return found;
}

it.each(["near", "mid", "far"])(
  "swings only the surveyed sloping gate (%s)",
  async (lod) => {
    const params = {
      ...card.presets[0]?.values,
      lod,
      gate: true,
      gateAt: 0.64,
      survey: "[[-2,0,-1],[0,0.2,-1],[1.7,0.5,0.6],[2.8,0.81,2],[4.3,1.04,2.8]]",
    };
    const from = await card.build({ ...params, opening: -27 });
    const to = await card.build({ ...params, opening: 76 });
    const passive = await card.build({ ...params, gate: false });
    expect(passive.mechanisms).toBeUndefined();
    const manifest = from.mechanisms;
    const gate = manifest?.controls[0];
    if (!gate || !manifest) throw Error("No live gate");
    expect(manifest.controls).toHaveLength(1);
    expect(gate.path).toEqual(["gate.2"]);
    const ids = new Set(gate.outputs.map(({ part }) => part));
    expect(ids.size).toBeGreaterThanOrEqual(10);
    expect([...ids].every((id) => id.startsWith("gate.2.") && !id.includes(".hinge."))).toBe(true);
    const state = createMechanismState(manifest);
    state.setTarget(gate, (76 + 95) / 190, 0);
    const posed = new Map(state.poses(100).map((pose) => [pose.part, pose]));
    const start = points(from.meshes, ids),
      end = points(to.meshes, ids);
    let distance = 0;
    for (const id of ids) {
      const before = start.get(id),
        after = end.get(id),
        pose = posed.get(id);
      if (!before || !after || !pose) throw Error("Unresolved gate part");
      expect(before.length).toBe(after.length);
      const centroid: [number, number, number] = [0, 0, 0];
      for (const [i, v] of before.entries()) {
        const b = after[i];
        if (!b) throw Error("Mismatched gate stock");
        const q = applyPose(v, { position: pose.translation, rotation: pose.rotation });
        // Axially symmetric upright rods have an arbitrary angular reference
        // in archived tessellation. Compare their centres, and exact rails.
        centroid[0] += q[0] - b[0];
        centroid[1] += q[1] - b[1];
        centroid[2] += q[2] - b[2];
        if (id.includes(".rail.") || id.includes(".stile."))
          expect(Math.hypot(q[0] - b[0], q[1] - b[1], q[2] - b[2]), id).toBeLessThan(0.0001);
        distance = Math.max(distance, Math.hypot(v[0] - b[0], v[2] - b[2]));
      }
      expect(Math.hypot(...centroid) / before.length, id).toBeLessThan(0.0001);
    }
    expect(distance).toBeGreaterThan(1);
  },
  20000,
);
