import { fixtures, publicSpaceManifest } from "./index";
/** Trusted Models discovery only; selecting a card never grants World placement. */
export default fixtures.map((f) => f.card(publicSpaceManifest));
