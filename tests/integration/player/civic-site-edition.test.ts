import { assert, expect, it } from "vitest";
import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  bundledSite,
  installPinnedSiteProviders,
  retainedSites,
  siteForLock,
} from "../../../apps/client/composition/site-installation";
import { plazaTargetCatalog } from "../../../apps/client/composition/site/plaza-target.edition";
import {
  authoringTools,
  playerCapabilities,
} from "../../../apps/client/player/capabilities/registry";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import { continueSaved } from "../spatial/signed-companion-continue";
import input from "../../../apps/client/player/examples/plaza-target.json?raw";

// Captured with the released resolver before adding any optional Civic version
// to its available stock. The historical list is oldest first; later appended
// releases do not change this exact prefix, no matter which supplier is active.
const originalCount = 35;
const originalCensus = "98593e7b34680fe04fd4e9184081f3f36732ff3c40f97786079cd353086f711b";
const firstOutdoor = "024a0fda8d0a8b8f0d9ee1462cb7cd684c54cac4720451199268f98f7251b4fe";
const firstCivicPin = "1.0.0-2d4dea779c06163e0477f5e57b67d4d0bb42f5427978f9318dc852a84b268eb4";

it("retains every old Site lock when Civic 1.0 and its opt-in successor are both linked", async () => {
  const [retained, standard, current, standalone, old] = await Promise.all([
    retainedSites(),
    bundledSite(),
    siteForLock(plazaTargetCatalog),
    installPinnedSiteProviders([["civic-fixtures", "1.2.0"]]),
    siteForLock(firstOutdoor),
  ]);
  expect(retained.length).toBeGreaterThanOrEqual(originalCount);
  const oldReaders = retained.slice(0, originalCount);
  expect(await canonicalHash(oldReaders.map((kit) => kit.metadata.lock).sort())).toBe(
    originalCensus,
  );
  expect(old.metadata.lock).toBe(firstOutdoor);
  expect(old.metadata.packPin("civic-fixtures")?.version).toBe(firstCivicPin);
  expect(standard.metadata.packPin("civic-fixtures")?.version).toBe(firstCivicPin);
  expect(current.metadata.packPin("civic-fixtures")).toEqual(
    standalone.metadata.packPin("civic-fixtures"),
  );
  expect(current.metadata.packPin("civic-fixtures")?.version).toMatch(/^1\.2\.0-/u);
  expect(oldReaders.some((kit) => kit.metadata.lock === plazaTargetCatalog)).toBe(false);
  await expect(installPinnedSiteProviders([["civic-fixtures", "1.9.0"]])).rejects.toThrow(
    "Unlinked exact Site supplier: civic-fixtures",
  );
}, 30_000);

it("opens the exact optional plaza from the public preset, issues the normal author command, and continues", async () => {
  const editor = await rebindPlayerPreset(input);
  expect(playerCapabilities).not.toContain(editor.capability);
  expect(authoringTools(editor.capability)).toBeUndefined();
  const reviewed = await editor.capability.review(editor.request, editor.request.command);
  const fields = await editor.capability.editFields?.recover(reviewed);
  assert(fields);
  const authored = await editor.capability.author(
    reviewed.seed,
    "16736df3-72ab-4f5a-8e8d-c41c6d9d8b54",
    fields,
  );
  const { metadata, authority } = await editor.capability.admission(authored);
  expect(metadata.lock).toBe(plazaTargetCatalog);
  expect(JSON.parse(await exportGenerationPreset(authored.command, metadata, authority))).toEqual(
    JSON.parse(input),
  );
  const root = await editor.capability.genesis(authored);
  const world = new WorldJournal(root);
  const host = await installedWorldGeneration();
  const result = await host.handle(world, authored.command, new AbortController().signal);
  assert(result.kind === "Committed", canonicalJson(result));
  const saved = world.captureRootCheckpoint();
  expect(saved.head.catalog).toBe(plazaTargetCatalog);
  const { capability, journal } = await continueSaved(saved);
  expect(capability).toBe(editor.capability);
  const { plan } = await restoreSite(journal, undefined, await siteForLock(root.catalog));
  expect(plan.placed.map(({ form }) => form).sort()).toEqual([
    "built:Shop",
    "civic-fixtures:BasketballHoop",
    "street-fixtures:WaitingSeats",
  ]);
  expect(journal.head().parent?.revision).toBe(1);
  expect(world.captureRootCheckpoint()).toEqual(saved);
}, 30_000);
