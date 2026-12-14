import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { buildSiteGeometry, type SiteSketch } from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";

const session = "a71eaf7c-c5b4-4c73-81c7-f24e0d6a1e79";
const signal = new AbortController().signal;

it("admits and reopens a real underground entrance in the ordinary highland Composer", async () => {
  const authored: SiteSketch = {
    size: 24,
    cellSize: 4,
    relief: 21,
    vegetation: 0.64,
    rivers: 0,
    lakes: 0,
    style: { period: 0.36, richness: 0.18, hue: 115 },
    samples: [],
    links: [],
    items: [{ id: "deep", form: "fold:LowerGallery" }],
  };
  const context = allocatePlayerDraft(parseWorldSeed(88031), session);
  const current = await bundledSite();
  const { capability, genesis } = await resolvePlayerCatalog(current.metadata.lock, context);
  const draft = await capability.author(
    context.seed,
    session,
    new Map([["sketch", canonicalJson(authored)]]),
  );
  const writer = await installedWorldGeneration();
  const journal = new WorldJournal(genesis);
  const result = await writer.handle(journal, draft.command, signal);
  expect(result, canonicalJson(result)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const kit = await siteForLock(cold.head().catalog);
  const { plan } = await restoreSite(cold, undefined, kit);
  const cave = plan.placed.find(({ id }) => id === "deep");
  expect(cave).toMatchObject({ form: "fold:Sink" });
  expect(cave?.pin).toBeUndefined();
  const tops = plan.tiles.map(({ y }) => y);
  expect(Math.max(...tops) - Math.min(...tops)).toBeGreaterThan(5);
  const geometry = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
  const faces = geometry.batches.flatMap(({ parts }) => parts);
  expect(
    faces.some(
      ({ owner, part, faceCount }) =>
        owner === "deep" && part === "descent:3:endwall" && faceCount > 0,
    ),
  ).toBe(true);
}, 20000);
