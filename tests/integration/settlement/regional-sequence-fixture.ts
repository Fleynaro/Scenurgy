import { assert, expect } from "vitest";
import { parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { regionalSequenceCatalog } from "../../../apps/client/composition/site/regional-sequence.edition";
import { registration } from "../../../apps/client/player/capabilities/site.player";

export const near: Cell = [64_100, -86_000],
  next: Cell = [64_108, -86_000];
const metres = (n: number) => n * 72 - 54;
export const eye = ([x, z]: Cell): Vec3 => [metres(x + 0.5), 86, metres(z + 0.5)];

/** Use the installed Composer recipient and ordinary World.Generate. No
 * exact path, pad, plot, provider or known geometry is in the original survey. */
export async function openSequenceSurvey() {
  const kit = await siteForLock(regionalSequenceCatalog);
  const uuid = "06cbb94c-094a-4c46-99b1-325f528af387";
  const root = {
    world: parseDurableId("player:world-" + uuid, ""),
    timeline: parseDurableId("player:root-" + uuid, ""),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(472913),
    catalog: kit.metadata.lock,
  };
  const registered = registration.tools.alternatives.filter(
    ({ catalog }) => catalog === regionalSequenceCatalog,
  );
  expect(registered).toHaveLength(1);
  const [tool] = registered;
  assert(tool);
  expect(
    await tool.capability.genesis({
      seed: root.seed,
      identity: { world: root.world, timeline: root.timeline },
    }),
  ).toMatchObject(root);
  expect(await registration.retained(regionalSequenceCatalog)).toEqual([]);
  const world = new WorldJournal(root);
  const signal = new AbortController().signal;
  const host = await siteGeneration(world, undefined, { installation: kit });
  const initial = siteDraft(root, {
    size: 24,
    cellSize: 4.5,
    relief: 0.53,
    vegetation: 0,
    style: { hue: 48, period: 0.27, richness: 0.45 },
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [],
    links: [],
  });
  const created = await host.handle(
    {
      ...initial,
      shapes: {
        ...initial.shapes,
        country: {
          kind: "volume",
          min: [metres(near[0]), -64, metres(near[1])],
          max: [metres(near[0] + 12), 256, metres(near[1] + 12)],
        },
      },
      constraints: [
        ...initial.constraints,
        {
          id: "continue.housing",
          op: "continuation:region",
          args: [{ shape: "country" }, "built:Housing", 2, 2, 1, 2, 2500],
        },
        { id: "continue.retaining", op: "continuation:retaining", args: [750, 750, 750, 750, 150] },
      ],
    },
    signal,
  );
  assert(created.kind === "Committed", JSON.stringify(created));
  return { world, kit, root, signal, tool };
}
