import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import {
  exportGenerationPreset,
  readGenerationPreset,
} from "@scenurgy/world-host/generation-presets";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import {
  densePageAuthorCatalog,
  densePageCatalog,
} from "../../../apps/client/composition/site/dense-page.edition";
import {
  authoringTools,
  playerCapabilities,
  promptCapabilities,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";

it("carries an explicitly selected dense edition from Composer map and requirements through preset, generation and cold recovery", async () => {
  const suffix = "2537ec53-94b5-4466-aece-03f48b82db9c";
  const context = allocatePlayerDraft(parseWorldSeed(832071), suffix);
  const active = await bundledSite();
  const standard = await site.genesis(context);
  expect(standard.catalog).toBe(active.metadata.lock);
  const tools = authoringTools(site);
  expect(tools?.[0]).toEqual({ label: "Standard", capability: site });
  const tool = tools?.find(({ label }) => label === "Dense signed districts");
  if (!tool) throw Error("New World composer has no explicitly installed dense tool");
  const { capability } = tool;
  expect(capability === site).toBe(false);
  expect(playerCapabilities.filter(({ id }) => id === "site")).toEqual([site]);
  expect(promptCapabilities(capability).filter(({ id }) => id === "site")).toEqual([capability]);
  expect(promptCapabilities(site).filter(({ id }) => id === "site")).toEqual([site]);
  const head = await capability.genesis(context);
  expect(head.catalog).toBe(densePageAuthorCatalog);
  const kit = await siteForLock(head.catalog);
  const sketch: SiteSketch = {
    size: 19,
    cellSize: 4.25,
    relief: 0,
    vegetation: 0,
    lakes: 0,
    rivers: 0,
    style: { period: 0.44, richness: 0.31, hue: 145 },
    items: [{ id: "lantern", form: "light", pin: [7, 7] }],
    links: [],
    samples: [],
    courses: [
      {
        id: "spine",
        layer: "road",
        vertices: [
          [16, 1],
          [16, 17],
        ],
      },
      {
        id: "trade",
        layer: "road",
        vertices: [
          [16, 5],
          [18, 5],
        ],
      },
      {
        id: "homes",
        layer: "road",
        vertices: [
          [16, 8],
          [18, 8],
        ],
      },
    ],
    frontages: [
      { id: "quarters", type: "built:Dwelling", min: [23, 8], end: [33, 13], count: [2, 2] },
    ],
  };
  const authored = await capability.author(
    context.seed,
    suffix,
    new Map([["sketch", canonicalJson(sketch)]]),
  );
  expect(authored.ir?.catalog).toBe(densePageAuthorCatalog);
  const fields = await capability.editFields?.recover(authored);
  if (!fields) throw Error("Dense map did not reopen under its own edition");
  expect((await capability.author(context.seed, suffix, fields)).hash).toBe(authored.hash);
  await expect(site.review(context, authored.command)).rejects.toThrow();

  // This 3-D containment is deliberately not reducible to the sketch's
  // whole-station polygons, so its exact shape must stay linked beside it.
  const volume = { kind: "volume", min: [25.1, -64, 26.3], max: [40.9, 256, 40.5] } as const;
  const keep = author.require(
    "keep-lantern",
    "site:inside",
    author.ref("lantern"),
    author.shape("courtyard-volume"),
  );
  const base = siteDraft(head, readSiteSketch(fields.get("sketch") ?? "", sketchVocabulary(kit)));
  const advanced = await capability.review(
    context,
    canonicalJson({
      ...base,
      shapes: { ...base.shapes, "courtyard-volume": volume },
      constraints: [...base.constraints, keep],
    }),
  );
  expect(await capability.editFields?.recover(advanced)).toBeUndefined();
  const linked = await capability.editFields?.link?.(advanced);
  if (!linked) throw Error("Lost the exact linked map and Director requirements");
  expect(linked.descriptors.map(({ name }) => name)).toContain("keep-lantern · site:inside");
  expect((await linked.author(context.seed, suffix, linked.fields)).hash).toBe(advanced.hash);
  const map = readSiteSketch(linked.fields.get("sketch") ?? "", sketchVocabulary(kit));
  expect(map.courses).toEqual(sketch.courses);
  expect(map.frontages).toEqual(sketch.frontages);
  const changed = await linked.author(
    context.seed,
    suffix,
    new Map([
      [
        "sketch",
        canonicalJson({
          ...map,
          style: { ...map.style, hue: 173 },
        }),
      ],
    ]),
  );
  expect(changed.ir?.catalog).toBe(densePageAuthorCatalog);
  expect(changed.command).toContain("26.3");
  expect(changed.command).toContain("keep-lantern");

  const approved = await capability.admission(changed);
  const bytes = await exportGenerationPreset(
    changed.command,
    approved.metadata,
    approved.authority,
  );
  const preset = readGenerationPreset(bytes);
  expect(preset.lock).toBe(densePageAuthorCatalog);
  const fresh = allocatePlayerDraft(preset.seed, "0a22a9dc-fba8-4d07-b649-d83e58266591");
  await expect(resolvePlayerCatalog(preset.lock, fresh, [site])).rejects.toThrow(/unavailable/u);
  await expect(resolvePlayerCatalog(densePageCatalog, fresh)).rejects.toThrow(/unavailable/u);
  const resolved = await resolvePlayerCatalog(preset.lock, fresh);
  expect(resolved.capability === capability).toBe(true);
  const { metadata, authority } = await resolved.capability.admission(fresh);
  const rebound = await preset.rebind(
    metadata,
    authority,
    parseDurableId("test:dense-district-preset", ""),
  );
  const review = await capability.review(fresh, rebound.command);
  expect(await exportGenerationPreset(review.command, metadata, authority)).toBe(bytes);
  expect((await capability.editFields?.link?.(review))?.descriptors).toEqual(linked.descriptors);

  const writer = new WorldJournal(resolved.genesis),
    host = await installedWorldGeneration();
  const committed = await host.handle(writer, review.command, new AbortController().signal);
  expect(committed, canonicalJson(committed)).toMatchObject({
    kind: "Committed",
    outcome: { hash: review.hash },
  });
  const checkpoint = structuredClone(writer.captureRootCheckpoint());
  const continued = await resolvePlayerCatalog(writer.head().catalog, fresh);
  expect(continued.capability === capability).toBe(true);
  const journal = WorldJournal.recover(continued.genesis, checkpoint).fork(
    parseDurableId("test:dense-district-continue", ""),
  );
  const cold = await restoreSite(journal, undefined, await siteForLock(journal.head().catalog));
  expect(journal.head()).toMatchObject({ catalog: densePageAuthorCatalog, revision: 1 });
  expect(journal.head().parent).toBeDefined();
  expect(cold.request.frontages).toEqual(map.frontages);
  expect(cold.plan.placed).toEqual([expect.objectContaining({ id: "lantern", at: [7, 7] })]);
  expect(cold.plan.districts?.map(({ item }) => item.at).sort((a, b) => a[0] - b[0])).toEqual([
    [25, 10],
    [30, 10],
  ]);
  expect(cold.plan.districts?.every(({ item }) => item.style.hue === 173)).toBe(true);
  expect((await site.genesis(fresh)).catalog).toBe(standard.catalog);
}, 20_000);
