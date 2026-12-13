import { expect, it } from "vitest";
import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { buildSiteGeometry, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { front, route } from "../settlement/site-footpath";

const session = "c013a883-6c7a-4a93-b108-2ae59ba1f962";
const signal = new AbortController().signal;
const size = 31;

/** The same production editor must honor a precise premises request and leave
 * another property, its supplier and all road stations for the engine to choose. */
async function generate(seed: number, transpose: boolean, blocked: boolean) {
  const pose = ([x, z]: Cell): Cell => (transpose ? [z, x] : [x, z]);
  const item = { period: 0.18, richness: 0.82, hue: 33 };
  const location = pose([8, 10]);
  const sketch: SiteSketch = {
    size,
    cellSize: 6.2,
    relief: 3.2,
    vegetation: 0.31,
    rivers: 0,
    lakes: 0,
    style: { period: 0.79, richness: 0.46, hue: 186 },
    items: [
      { id: "retained", form: "built:Apartments", pin: location, floors: 4, style: item },
      { id: "neighbor", form: "built:MultiFamily", floors: 3, zones: ["growth"] },
    ],
    zones: [
      {
        id: "growth",
        vertices: (
          [
            [17, 7],
            [28, 7],
            [28, 24],
            [17, 24],
          ] satisfies Cell[]
        ).map(pose),
      },
    ],
    samples: blocked ? [{ at: location, layer: "water", value: 1 }] : [],
    links: [{ from: "retained", to: "neighbor", kind: "connect", distance: 1 }],
  };
  const kit = await bundledSite();
  const context = allocatePlayerDraft(parseWorldSeed(seed), session);
  const { capability, genesis } = await resolvePlayerCatalog(kit.metadata.lock, context);
  const draft = await capability.author(
    context.seed,
    session,
    new Map([["sketch", canonicalJson(sketch)]]),
  );
  const writer = await installedWorldGeneration();
  const journal = new WorldJournal(genesis);
  const before = journal.snapshot();
  const result = await writer.handle(journal, draft.command, signal);
  return { draft, writer, journal, before, genesis, result, location, item, sketch };
}

it.each([
  [87412, false],
  [307451, true],
] as const)(
  "keeps an exact authored property while fitting the unpinned district around it, seed %i transpose %s",
  async (seed, transpose) => {
    const { result, genesis, journal, location, item, sketch, writer, draft } = await generate(
      seed,
      transpose,
      false,
    );
    expect(result, canonicalJson(result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1, hash: draft.hash },
    });
    const saved = journal.captureRootCheckpoint();
    const cold = WorldJournal.recover(genesis, structuredClone(saved));
    expect(await writer.handle(cold, draft.command, signal)).toMatchObject({
      kind: "GenerationFinalized",
    });
    expect(canonicalJson(cold.captureRootCheckpoint())).toBe(canonicalJson(saved));

    const kit = await siteForLock(cold.head().catalog);
    const { plan } = await restoreSite(cold, undefined, kit);
    const a = plan.placed.find((p) => p.id === "retained");
    const b = plan.placed.find((p) => p.id === "neighbor");
    if (!a || !b) throw Error("Missing concrete premises");
    expect(a).toMatchObject({
      at: location,
      floors: 4,
      form: "built:Apartments",
      style: item,
      pin: location,
    });
    expect(b).toMatchObject({ floors: 3, form: "built:Apartments", style: sketch.style });
    expect(b.pin).toBeUndefined();
    expect(route(plan, front(a), front(b)).length).toBeGreaterThan(3);
    const actual = buildSiteGeometry(plan, "near", 0, size, undefined, kit.stock);
    for (const owner of [a.id, b.id]) {
      const faces = actual.batches.flatMap(({ parts }) => parts).filter((p) => p.owner === owner);
      expect(faces.some((p) => p.part === "frontage.walk" && p.faceCount > 0)).toBe(true);
      expect(faces.reduce((count, p) => count + p.faceCount, 0)).toBeGreaterThan(100);
    }
  },
  15000,
);

it("does not replace, move or write a precisely located premises when its fixed footprint conflicts", async () => {
  const { result, journal, before } = await generate(307451, true, true);
  expect(result.kind).not.toBe("Committed");
  expect(journal.snapshot().head).toBe(before.head);
  expect(journal.snapshot().view).toBe(before.view);
  expect(journal.batches(undefined, 1)).toHaveLength(0);
});
