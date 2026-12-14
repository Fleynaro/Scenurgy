import { GenerationGateway } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import {
  districtSitePack,
  strataSitePack,
  reachSitePack,
  installSiteProviders,
  siteDraft,
  siteAuthority,
} from "@scenurgy/settlement-pack/specialists/input";
import { promenadeSitePack } from "@scenurgy/settlement-pack/specialists/course";
import { createSiteParameter } from "../../apps/client/player/site-editor";
import { sketchVocabulary } from "../../apps/client/player/site-editor/vocabulary";
import { readSiteSketch } from "../../apps/client/player/site-editor/read";
import { clearing, nonce, treeSeed } from "../integration/player/live-field-input";
import { sample, seed, suffix } from "../integration/player/course-fields-input";

declare global {
  interface Window {
    inspectCourseField: () => Promise<{ text: string; expected: boolean }>;
  }
}

/** Only this isolated form host links the optional programs. No player
 * registration override, test-only operator or alternate field parser. */
async function open() {
  const root = document.getElementById("sketch");
  if (!root) throw Error("Missing sketch");
  const layered = location.hash === "#fields";
  const kit = await installSiteProviders([
    districtSitePack,
    promenadeSitePack,
    reachSitePack,
    ...(layered ? [strataSitePack] : []),
  ]);
  const vocabulary = sketchVocabulary(kit);
  const field = createSiteParameter(() => Promise.resolve(vocabulary));
  const initial = layered ? { ...clearing, zoneFields: [] } : { ...sample, decks: [], links: [] };
  const snapshot = field.control?.(root, JSON.stringify(initial));
  if (!snapshot) throw Error("Missing registered field");
  const head = playerGenesis(
    allocatePlayerDraft(layered ? treeSeed : seed, layered ? nonce : suffix),
    kit.metadata.lock,
  );
  const gateway = new GenerationGateway(kit.metadata, siteAuthority(head, kit));
  const expected = await gateway.admitDraft(siteDraft(head, layered ? clearing : sample));
  if (expected.kind !== "Admitted") throw Error("Failed to admit reference");
  window.inspectCourseField = async () => {
    const text = snapshot();
    const checked = await gateway.admitDraft(siteDraft(head, readSiteSketch(text, vocabulary)));
    return { text, expected: checked.kind === "Admitted" && checked.hash === expected.hash };
  };
}
void open();
