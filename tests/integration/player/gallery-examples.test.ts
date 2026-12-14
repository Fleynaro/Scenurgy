import { expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import { buildSiteGeometry } from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { readGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { allocatePlayerDraft } from "../../../apps/client/player/capabilities/contract";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { examples } from "../../../apps/client/player/examples/catalog";
import { walkGalleries } from "../settlement/gallery-walk";

// A committed exploration goal used to accept an exterior arch. A resolved
// role count alone cannot tell us whether the terrain now has an aperture.
it.each([
  ["divide", 1, 322],
  ["hollows", 3, 720],
] as const)(
  "descends through the restored survey of %s and returns on foot",
  async (id, count, steps) => {
    const example = examples.find((e) => e.id === id);
    if (!example) throw Error("Missing gallery example");
    expect(example.source).not.toMatch(/hollow:(Cavern|cut)/u);
    const preset = readGenerationPreset(example.source);
    const ctx = allocatePlayerDraft(preset.seed, "00000000-0000-4000-8000-000000000956");
    const { capability, genesis } = await resolvePlayerCatalog(preset.lock, ctx);
    const { metadata, authority } = await capability.admission(ctx);
    const { command, hash } = await preset.rebind(
      metadata,
      authority,
      parseDurableId("test:link", ""),
    );
    expect((await capability.review(ctx, command)).hash).toBe(hash);
    const writer = new WorldJournal(genesis),
      host = await installedWorldGeneration(),
      stop = new AbortController().signal;
    expect(await host.handle(writer, command, stop)).toMatchObject({ kind: "Committed" });
    const cold = WorldJournal.recover(genesis, structuredClone(writer.captureRootCheckpoint()));
    const kit = await siteForLock(cold.head().catalog);
    const { plan } = await restoreSite(cold, undefined, kit);
    expect(plan.placed.filter((p) => p.form === "hollow:Cavern")).toHaveLength(count);
    expect(plan.placed.some((p) => p.form === "cave")).toBe(false);
    const mesh = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
    expect(await walkGalleries(plan, mesh)).toBe(steps);
    expect(await host.handle(cold, command, stop)).toMatchObject({ kind: "GenerationFinalized" });
  },
  30000,
);
