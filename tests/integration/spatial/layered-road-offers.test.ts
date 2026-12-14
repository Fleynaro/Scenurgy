import { expect, it } from "vitest";
import { restoreRoadGroup } from "../../../apps/client/rendering/site/transport/source";
import { installedRoad } from "./layered-road-install";
import { id } from "./frontier-road-source";

const signal = new AbortController().signal;
const profiles = [
  { seed: 154718201, yaw: 0 },
  { seed: 39715227, yaw: 3 },
] as const;

it.each(profiles)(
  "installs and binds independently nominated supports on signed ground: $seed",
  async (profile) => {
    const { cold, ports, scope, saved } = await installedRoad(profile, false, true);
    const world = cold();
    expect(world.head().revision).toBe(2);
    await expect(restoreRoadGroup(world, ports, scope, signal, { maxLookups: 2 })).resolves.toEqual(
      {
        kind: "Rejected",
        reason: "BudgetExceeded",
      },
    );
    expect(world.captureRootCheckpoint()).toEqual(saved);
    const reopened = await restoreRoadGroup(world, ports, scope, signal, { maxLookups: 3 });
    if (reopened.kind !== "Ready") throw Error(reopened.reason);
    expect(reopened.stock).toHaveLength(5);
    const minY = (part: (typeof reopened.stock)[number]) => {
      let y = Infinity;
      for (const index of part.collision.indices) {
        const i = index * 3 + 1;
        y = Math.min(y, Number(part.collision.positions[i]) + part.pose.position[1]);
      }
      return y;
    };
    const feet = new Map(
      reopened.stock
        .filter(({ kind }) => kind === "bearing")
        .map((item) => [item.owner, minY(item)]),
    );
    expect(feet).toEqual(
      new Map([
        [id("birch"), 1],
        [id("larch"), 0.625],
        [id("cairn"), 0.625],
      ]),
    );
    expect(world.captureRootCheckpoint()).toEqual(saved);
  },
);
