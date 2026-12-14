import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { expect, it } from "vitest";
import cards from "@scenurgy/star-wars-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";

it.each(["near", "mid", "far"])(
  "CR90 %s delivers a complete retained receiver revolution",
  async (lod) => {
    const card = cards.find((item) => item.id === "cr90");
    if (!card) throw Error("Expected CR90");
    const mounted = bindMechanisms(
      await card.build({ ...card.presets[0]?.values, receiver: true, lod }),
    );
    const manifest = mounted.mechanisms;
    const turn = manifest?.controls.find(({ id }) => id === "receiver");
    if (!manifest || !turn) throw Error("Expected fitted receiver");
    const output = turn.outputs.find((op) => op.kind === "hinge");
    if (!output || output.kind !== "hinge") throw Error("Expected actual rotation");
    expect(output.radians).toBeCloseTo(2 * Math.PI, 10);
    const player = createMechanismState(manifest);
    player.setTarget(turn, 1, 0);
    for (const [index, degrees] of [0, 90, 180, 270, 360].entries()) {
      const tick = (index * turn.durationTicks) / 4;
      const pose = player.poses(tick).find(({ part }) => part === output.part);
      if (!pose) throw Error("Missing retained rotating frame");
      const [, y, , w] = pose.rotation;
      const angle = (degrees * Math.PI) / 180;
      // Compare a rotated witness, not q and -q, which are the same pose.
      expect(1 - 2 * y * y).toBeCloseTo(Math.cos(angle), 7);
      expect(2 * y * w).toBeCloseTo(Math.sin(angle), 7);
    }
  },
  18000,
);
