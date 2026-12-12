import { siteAuthority } from "@scenurgy/settlement-pack/specialists";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { bundledSite } from "../../apps/client/composition/site-installation";
import { coarse, shiftedDraft } from "../integration/player/director-shifted-field-input";

/** Portable typed input only; no World or storage is written by this fixture. */
export async function coarsePreset() {
  const kit = await bundledSite();
  const { root, command } = shiftedDraft(kit, coarse);
  return exportGenerationPreset(command, kit.metadata, siteAuthority(root, kit));
}
