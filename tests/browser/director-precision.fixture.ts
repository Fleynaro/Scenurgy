import { siteAuthority } from "@scenurgy/settlement-pack/specialists";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { bundledSite } from "../../apps/client/composition/site-installation";
import { precisionDraft } from "../integration/player/director-precision-input";

/** Build a portable Director document through the installed grant. This
 * fixture never creates a World journal, modifies the slot, or starts a view. */
export async function precisePreset() {
  const kit = await bundledSite();
  const { command, root } = precisionDraft(kit);
  return exportGenerationPreset(command, kit.metadata, siteAuthority(root, kit));
}
