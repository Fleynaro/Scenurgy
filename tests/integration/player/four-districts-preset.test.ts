import { expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { readGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { examples } from "../../../apps/client/player/examples/catalog";

it("opens the portable four-district example with its actual exact Standard installation", async () => {
  const pick = examples.find(({ id }) => id === "four-districts");
  if (!pick) throw Error("Missing four-district example");
  const preset = readGenerationPreset(pick.source);
  const context = allocatePlayerDraft(preset.seed, "b287e703-c3ad-48d3-b93d-55a774b95962");
  const { capability, genesis } = await resolvePlayerCatalog(preset.lock, context);
  const grant = await capability.admission(context);
  const { command } = await preset.rebind(
    grant.metadata,
    grant.authority,
    parseDurableId("site:generate", ""),
  );
  const world = new WorldJournal(genesis);
  const result = await (
    await installedWorldGeneration()
  ).handle(world, command, new AbortController().signal);
  expect(result, JSON.stringify(result)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  const cold = WorldJournal.recover(genesis, structuredClone(world.captureRootCheckpoint()));
  const { plan } = await restoreSite(cold, undefined, await siteForLock(preset.lock));
  expect(plan.districts).toHaveLength(110);
  expect(plan.blockStreets).toHaveLength(4);
}, 30000);
