import { parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import { siteAuthority, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { bundledSite } from "../../apps/client/composition/site-installation";
import { largeSeed, largeSketch } from "../integration/player/large-standard-sketch";

/** Portable input only; the browser owns normal authoring, generation and persistence. */
export async function largePreset() {
  const kit = await bundledSite();
  const root = playerGenesis(
    allocatePlayerDraft(parseWorldSeed(largeSeed), "21fbcb60-550e-459d-b4c2-559b7e56b2b7"),
    kit.metadata.lock,
  );
  return exportGenerationPreset(
    JSON.stringify(siteDraft(root, largeSketch)),
    kit.metadata,
    siteAuthority(root, kit),
  );
}
