import { bundledSite } from "../../apps/client/composition/site-installation";
import { volumeIntent } from "../integration/player/director-precise-volume-input";

/** Local test transport response; this creates neither a World nor a saved draft. */
export async function standardVolumeReply() {
  const { root, reply } = volumeIntent(await bundledSite());
  return { seed: root.seed, reply };
}
