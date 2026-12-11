import { expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import type { GenerationDecision } from "@scenurgy/generation";
import { furnishingCapability, installedFurnishing } from "@scenurgy/interior-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { readGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { allocatePlayerDraft } from "../../../apps/client/player/capabilities/contract";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { examples } from "../../../apps/client/player/examples/catalog";
import { floorFixture } from "../generation/floor-fixture";

const stop = new AbortController().signal;

/** The two joinery editions require a host measurement port. Everything else, including
 * the choice of recipient, comes from the installed manifests and the public preset codec. */
async function headless(trace: (event: GenerationDecision) => void) {
  const links = await Promise.all(
    [true, false].map(async (historical) => {
      const edition = await installedFurnishing(historical);
      const { operations } = await floorFixture(edition);
      return furnishingCapability(edition, operations);
    }),
  );
  return installedWorldGeneration({ trace }, links);
}

const history: GenerationDecision[] = [];
const host = headless((event) => history.push(event));
it.each(examples)(
  "delivers $title through the same installed registry, with idempotent re-admission",
  async ({ source }) => {
    const preset = readGenerationPreset(source);
    const context = allocatePlayerDraft(preset.seed, "00000000-0000-4000-8000-000000000001");
    const { genesis, capability } = await resolvePlayerCatalog(preset.lock, context);
    const { metadata, authority } = await capability.admission(context);
    const command = await preset.rebind(metadata, authority, parseDurableId("test:example", ""));
    const reviewed = await capability.review(context, command.command);
    expect(reviewed.hash).toEqual(command.hash);
    const writer = new WorldJournal(genesis);
    const gateway = await host;
    history.length = 0;
    const outcome = await gateway.handle(writer, reviewed.command, stop);
    expect(outcome).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1, hash: reviewed.hash },
    });
    expect(history.slice(-2).map((e) => [e.phase, e.outcome])).toEqual([
      ["verification", "verified"],
      ["resolution", "accepted"],
    ]);
    const size = history.length;
    expect(await gateway.handle(writer, reviewed.command, stop)).toMatchObject({
      kind: "GenerationFinalized",
    });
    expect(history).toHaveLength(size);
    expect(writer.batches(undefined, 2)).toHaveLength(1);
  },
  20000,
);
