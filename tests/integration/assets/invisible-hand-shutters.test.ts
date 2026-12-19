import { expect, it } from "vitest";
import { fixture } from "./starship-probes";

it("telescopes ten rigid leaves independently on each side, without gaps or changing physical width", async () => {
  const { prepare } = await fixture("providence");
  for (const setting of [0, 3, 25, 50, 75, 96, 100]) {
    const recipe = await prepare({ bayOpening: setting, length: 1000, beam: 100 });
    const shutters = recipe.construction.colliders.flatMap((c) =>
      c.part === "hangar" && c.response === "solid" && c.shape.kind === "box"
        ? [{ x: c.pose.position[0], z: c.pose.position[2], width: c.shape.size[2] }]
        : [],
    );
    for (const side of [-1, 1]) {
      const leaves = shutters.filter((s) => Math.sign(s.x) === side);
      expect(leaves).toHaveLength(10);
      expect(new Set(leaves.map((s) => s.x)).size).toBe(5);
      const gap = setting * 0.75;
      for (const leaf of leaves) expect(leaf.width).toBeCloseTo(16.36, 8);
      for (let j = -319; j <= 319; j++) {
        const sample = j / 4 + 0.011;
        expect(leaves.some((s) => Math.abs(-172 + sample - s.z) <= s.width / 2)).toBe(
          Math.abs(sample) >= gap,
        );
      }
    }
  }
}, 30000);
