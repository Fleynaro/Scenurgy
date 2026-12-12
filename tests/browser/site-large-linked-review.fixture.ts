import { siteAuthority } from "@scenurgy/settlement-pack/specialists";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { bundledSite } from "../../apps/client/composition/site-installation";
import { largeLinkedDraft } from "../integration/player/large-linked-review-input";

/** Checked portable input only; nothing in the fixture installs fields or writes a World. */
export async function linkedPreset() {
  const kit = await bundledSite();
  const { root, command } = largeLinkedDraft(kit);
  return exportGenerationPreset(command, kit.metadata, siteAuthority(root, kit));
}
