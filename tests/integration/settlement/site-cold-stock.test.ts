import { hashAssetRecipe } from "@scenurgy/asset-sdk";
import { canonicalHash, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { siteStockRegistry, type SiteSketch } from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft, type SiteRecord } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal, type WorldReplayCheckpoint } from "@scenurgy/world";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";

const sketch: SiteSketch = {
  size: 23,
  cellSize: 7.5,
  relief: 1.2,
  vegetation: 0.4,
  lakes: 0,
  rivers: 0,
  style: { hue: 192, period: 0.8, richness: 0.4 },
  items: [{ id: "local-marker", form: "rock", pin: [7, 6] }],
  links: [],
  samples: [],
  courses: [
    {
      id: "public",
      layer: "road",
      vertices: [
        [0, 11],
        [22, 11],
      ],
    },
  ],
  frontages: [
    {
      id: "dwellers",
      type: "built:MultiFamily",
      min: [-50, -12],
      end: [-2, 34],
      count: [11, 13],
      floors: [3, 8],
    },
    { id: "trade", type: "built:Shop", min: [-50, -12], end: [-2, 34], count: [4, 6] },
  ],
};

/** @param saved - Successful detached archive. @param edit - One corruption of the plan.
 * @returns A new body digest while leaving the original command and lock independently retained. */
async function recook(
  saved: WorldReplayCheckpoint,
  edit: (record: SiteRecord) => SiteRecord,
): Promise<WorldReplayCheckpoint> {
  const batch = saved.batches[0];
  if (!batch) throw Error("No regional birth");
  let done = 0;
  const events = await Promise.all(
    batch.events.map(async (e) => {
      if (e.kind !== "Asset.Bind" || e.binding.recipe.outputType !== "site:Surface") return e;
      ++done;
      const { digest, ...prior } = e.binding.recipe;
      const recipe = { ...prior, construction: edit(prior.construction as SiteRecord) };
      const altered = await hashAssetRecipe(recipe);
      expect(altered).not.toBe(digest);
      return { ...e, binding: { ...e.binding, recipe: { ...recipe, digest: altered } } };
    }),
  );
  expect(done).toBe(1);
  return { ...saved, batches: [{ ...batch, events }] };
}

it("repeats independent physical proof on every reopen and rejects changed signed geometry even after a successful read", async () => {
  const kit = await bundledSite();
  const head = {
    world: parseDurableId("readback:stock", ""),
    timeline: parseDurableId("readback:tested", ""),
    seed: parseWorldSeed(11902),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const journal = new WorldJournal(head);
  const writer = await installedWorldGeneration();
  expect(
    await writer.handle(journal, siteDraft(head, sketch), new AbortController().signal),
  ).toMatchObject({ kind: "Committed" });
  const saved = journal.captureRootCheckpoint();
  const good = WorldJournal.recover(head, structuredClone(saved));
  const result = await restoreSite(good, undefined, kit);
  expect(result.plan.blockStreets).toHaveLength(1);
  expect(result.plan.districts?.length).toBeGreaterThanOrEqual(15);
  const snapshot = await canonicalHash(result);
  expect(await canonicalHash(await restoreSite(good, undefined, kit))).toBe(snapshot);
  expect(good.captureRootCheckpoint()).toEqual(saved);

  // This reads the same owner and provider under the original lock, but the
  // independently derived road grade can no longer support it.
  const raised = await recook(saved, (record) => {
    const { districts } = record.plan;
    if (!districts) throw Error("Missing original district");
    return {
      ...record,
      plan: {
        ...record.plan,
        districts: districts.map((p, i) =>
          i === 0 ? { ...p, item: { ...p.item, y: p.item.y + 0.25 } } : p,
        ),
      },
    };
  });
  const bad = WorldJournal.recover(head, raised);
  await expect(restoreSite(bad, undefined, kit)).rejects.toThrow("Invalid site survey");

  // An embedding cannot exchange even one pinned executable stock recipe
  // for an empty constructor and inherit a proof from a prior read.
  const first = result.plan.districts?.[0];
  if (!first) throw Error("Missing verified facade");
  let calls = 0;
  const stock = siteStockRegistry(
    kit.stock.rows.map((r) =>
      r.form === first.item.form
        ? {
            ...r,
            build() {
              calls++;
            },
          }
        : r,
    ),
    kit.stock.assessments,
    kit.stock.policy,
    kit.stock.landscape,
    kit.stock.roadProfile,
    kit.metadata,
  );
  await expect(restoreSite(good, undefined, { ...kit, stock })).rejects.toThrow(
    "Invalid site survey",
  );
  expect(calls).toBe(0);
  expect(await canonicalHash(await restoreSite(good, undefined, kit))).toBe(snapshot);
}, 20_000);
