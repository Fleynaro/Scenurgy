import { expect, it } from "vitest";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import type { GalleryBuilder, GalleryMesh } from "@scenurgy/asset-sdk";
import hand from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/gallery";
import { fixture } from "./starship-probes";

it("slides all ten rigid leaves into the stern pocket without projected gaps or changing physical width", async () => {
  const { prepare } = await fixture("providence");
  const leavesAt = async (position: number) => {
    const recipe = await prepare({ bayOpening: position, length: 1000, beam: 100 });
    return recipe.construction.colliders.flatMap((c) =>
      c.part.startsWith("hangar.") && c.response === "solid" && c.shape.kind === "box"
        ? [{ x: c.pose.position[0], z: c.pose.position[2], width: c.shape.size[2] }]
        : [],
    );
  };
  const closed = await leavesAt(0);
  const parked = await leavesAt(100);
  for (const leaf of closed) {
    const match = parked.find((p) => p.x === leaf.x);
    expect(match?.z).toBeLessThan(leaf.z);
    expect(match && match.z + match.width / 2).toBeLessThanOrEqual(-252 + 1e-8);
  }
  for (const setting of [0, 3, 25, 50, 75, 96, 100]) {
    const shutters = await leavesAt(setting);
    const edge = -92 - 1.6 * setting;
    for (const side of [-1, 1]) {
      const leaves = shutters.filter((leaf) => Math.sign(leaf.x) === side);
      expect(leaves).toHaveLength(10);
      expect(new Set(leaves.map((s) => s.x)).size).toBe(10);
      for (const leaf of leaves) expect(leaf.width).toBeCloseTo(16.82, 8);
      for (let j = 0; j < 640; j++) {
        const z = -252 + j / 4 + 0.011;
        expect(leaves.some((s) => Math.abs(z - s.z) <= s.width / 2)).toBe(z < edge);
      }
    }
  }
}, 30000);

it.each(["near", "mid", "far"])(
  "operates all twenty as-built plates and preserves a matching physical aperture at %s",
  async (lod) => {
    const card: GalleryBuilder = hand;
    const settings = { ...card.presets[0]!.values, length: 950, beam: 90, lod };
    const rendered = await card.build({ ...settings, bayOpening: 37 });
    const control = rendered.mechanisms?.controls.find((c) => c.id === "hangarDoors");
    if (!control || !rendered.mechanisms) throw Error("No hangar drive installed");
    const runtime = createMechanismState(rendered.mechanisms);
    const { prepare } = await fixture("providence");
    function plateCentres(meshes: readonly GalleryMesh[]) {
      const bounds = new Map<string, [number, number]>();
      for (const mesh of meshes)
        for (const r of mesh.surfaces ?? [
          { part: mesh.part, firstIndex: 0, indexCount: mesh.indices.length },
        ]) {
          if (!/^hangar\.(port|starboard)\.leaf\d+$/.test(r.part)) continue;
          const b = bounds.get(r.part) ?? [Infinity, -Infinity];
          for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
            const z = mesh.positions[mesh.indices[i]! * 3 + 2]!;
            b[0] = Math.min(b[0], z);
            b[1] = Math.max(b[1], z);
          }
          bounds.set(r.part, b);
        }
      return new Map([...bounds].map(([part, [a, b]]) => [part, (a + b) / 2]));
    }
    const centres = plateCentres(rendered.meshes);
    expect(centres.size).toBe(20);
    let tick = 0;
    for (const target of [1, 0.5, 0]) {
      runtime.setTarget(control, target, tick);
      tick += control.durationTicks;
      const poses = runtime.poses(tick);
      expect(poses).toHaveLength(20);
      const stock = await prepare({ length: 950, beam: 90, bayOpening: 100 * target });
      for (const pose of poses) {
        expect(pose.translation.slice(0, 2)).toEqual([0, 0]);
        const collider = stock.construction.colliders.find((c) => c.part === pose.part);
        if (!collider || collider.response !== "solid") throw Error("Missing solid door collider");
        expect(centres.get(pose.part)! + pose.translation[2]).toBeCloseTo(
          collider.pose.position[2],
          3,
        );
      }
    }
  },
  30000,
);
