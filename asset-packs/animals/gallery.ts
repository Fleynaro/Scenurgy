import { families, animalsManifest } from "./index";
/** All examples go through ordinary recipe verification and transfer. */
export default families.map((f) => f.card(animalsManifest));
