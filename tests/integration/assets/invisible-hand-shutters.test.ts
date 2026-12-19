import { expect, it } from "vitest";
import { fixture } from "./starship-probes";

it("slides all ten rigid leaves into the stern pocket without projected gaps or changing physical width", async () => {
  const { prepare } = await fixture("providence");
  const leavesAt = async (position: number) => {
    const recipe = await prepare({ bayOpening: position, length: 1000, beam: 100 });
    return recipe.construction.colliders.flatMap((c) =>
      c.part === "hangar" && c.response === "solid" && c.shape.kind === "box"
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
