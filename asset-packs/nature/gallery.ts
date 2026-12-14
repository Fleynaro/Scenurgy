import { treeDamage } from "./builders/tree/fracture";
import { grass, rosette, shrub, rock } from "./builders/understory";
import { BranchingTreeBuilder } from "./builders/tree/growth/gallery";
import terrain from "./terrain/gallery";
import evergreen from "./builders/tree/gallery";
import volume from "./volumetric/gallery";
import lake from "./hydrology/gallery-lake";
import river from "./hydrology/gallery-river";
import vegetation from "./vegetation/gallery";
import { stagedGallery, withGalleryFracture, type GalleryBuilder } from "@scenurgy/asset-sdk";

/** Viewer discovery entry point. Runtime manifests do not import these examples. */
const cards = [
  withGalleryFracture(new BranchingTreeBuilder(), treeDamage),
  withGalleryFracture(evergreen, treeDamage),
  terrain,
  volume,
  lake,
  river,
  withGalleryFracture(vegetation, treeDamage),
  grass.gallery,
  rosette.gallery,
  shrub.gallery,
  rock.gallery,
] satisfies readonly GalleryBuilder[];

export default stagedGallery(cards, { profile: "landscape" });
