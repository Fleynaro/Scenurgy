import { siteAuthority } from "@scenurgy/settlement-pack/specialists";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { bundledSite } from "../../apps/client/composition/site-installation";
import { scopeFixture } from "../integration/generation/director-translation/scoped-contexts";

/** Returns only a portable checked draft. The normal browser UI owns interpreting and saving it. */
export async function scopedPreset() {
  const kit = await bundledSite();
  const { root, original } = scopeFixture(kit);
  return exportGenerationPreset(original, kit.metadata, siteAuthority(root, kit));
}
