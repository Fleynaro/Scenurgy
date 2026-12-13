import chair from "./builders/chair/gallery";
import table from "./builders/table/gallery";
import { stagedGallery } from "@scenurgy/asset-sdk";

/** Viewer discovery entry point. Runtime manifests do not import these examples. */
export default stagedGallery([chair, table], { profile: "deck", floor: "matte" });
