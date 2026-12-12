import { siteAuthority } from "@scenurgy/settlement-pack/specialists";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { bundledSite } from "../../apps/client/composition/site-installation";
import { linkedPopulation } from "../integration/player/linked-population-input";

/** @returns Only portable typed input for ordinary import, no runtime authority or geometry. */
export async function populationPreset() {
  const kit = await bundledSite();
  const { command, root } = linkedPopulation(kit);
  return exportGenerationPreset(command, kit.metadata, siteAuthority(root, kit));
}
