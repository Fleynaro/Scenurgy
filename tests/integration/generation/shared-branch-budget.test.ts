import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { InstalledLayoutRegistry, type GenerationDecision } from "@scenurgy/generation";
import type { Cell } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";

const id = (raw: string) => parseDurableId(raw, "");
const signal = new AbortController().signal;
const size = 16;

/** One independently pinned annex and a count range. The four exclusion
 * points independently eliminate every wide stock at the annex, leaving
 * its doorway approaches free. The whole field has ample dry room. */
async function survey(seed: number, pin: Cell, cells: number, named = "z-annex") {
  const kit = await installSiteProviders([siteBuildings]);
  const root = {
    world: id("quota:buildings"),
    timeline: id("quota:live"),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
  };
  const journal = new WorldJournal(root);
  const before = journal.snapshot();
  const request = siteDraft(root, {
    size,
    cellSize: 3,
    style: { period: 0.31, richness: 0.57, hue: (seed * 37) % 360 },
    relief: 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0,
    items: [
      {
        id: "camp",
        form: "shelter",
        amount: [1, 2],
        coverage: [cells / (size * size), cells / (size * size)],
        include: [named],
      },
      { id: named, form: "shelter", pin },
    ],
    links: [],
    samples: [-1, 1].flatMap((dx) =>
      [-1, 1].map((dz) => ({
        at: [pin[0] + dx, pin[1] + dz] as const,
        layer: "exclude",
        value: 1,
      })),
    ),
  });
  const trace: GenerationDecision[] = [];
  const open = new InstalledLayoutRegistry([siteLayoutCapability(kit)], {
    trace(event) {
      if (event.phase === "providers") trace.push(event);
    },
  });
  const result = await open.handle(journal, canonicalJson(request), signal);
  return { journal, before, root, result, trace, kit, named };
}

it.each([
  [381, [4, 4]],
  [2200, [11, 9]],
] as const)(
  "resumes a viable provider tuple after a shorter sibling on seed %i",
  async (seed, pin) => {
    const { journal, root, result, trace, kit, named } = await survey(seed, pin, 26);
    const keys = trace.map(({ detail, offers }) => canonicalJson({ detail, offers }));
    expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
    expect(new Set(keys).size).toBe(keys.length);
    expect(trace.map(({ detail }) => detail)).toEqual([
      ...Array.from({ length: 16 }, () => ({ alternative: 1, retained: false })),
      ...Array.from({ length: 7 }, () => ({ alternative: 2, retained: false })),
      ...Array.from({ length: 4 }, () => ({ alternative: 1, retained: false })),
    ]);
    const saved = journal.captureRootCheckpoint();
    const cold = WorldJournal.recover(root, structuredClone(saved));
    const { plan } = await restoreSite(cold, undefined, kit);
    expect(saved.batches).toHaveLength(1);
    const annex = plan.placed.find(({ id }) => id === named);
    const main = plan.placed.find(({ id }) => id !== named);
    expect(annex).toMatchObject({ at: pin, width: 1, depth: 1, form: "tent" });
    expect(main).toMatchObject({ width: 5, depth: 5 });
    expect(plan.placed.reduce((area, placed) => area + placed.width * placed.depth, 0)).toBe(26);
    if (!main) throw Error("No primary shelter");
    expect(cold.read().asset(id("site:" + main.id))?.recipe).toMatchObject({
      provider: "built:build.Dwelling",
      outputType: "built:Dwelling",
      packageDigest: kit.metadata.packPin("built")?.digest,
    });
  },
);

it("leaves a physically unfit variation unresolved after the full shared budget", async () => {
  const { journal, before, result, trace } = await survey(107, [9, 10], 27);
  const trials = trace.map(({ detail, offers }) => canonicalJson({ detail, offers }));
  expect(result).toEqual({ kind: "Unresolved", reason: "BudgetExceeded" });
  expect(trials).toHaveLength(32);
  expect(new Set(trials).size).toBe(32);
  expect(journal.head()).toBe(before.head);
  expect(journal.read()).toBe(before.view);
  expect(journal.batches(undefined, 1)).toEqual([]);
  expect(journal.receipt(id("site:generate"))).toBeUndefined();
});
