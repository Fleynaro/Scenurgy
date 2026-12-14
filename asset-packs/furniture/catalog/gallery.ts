import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { designs, furnitureManifest } from "./index";
/** Gallery IDs are local. The parent pack contributes the furniture/ prefix. */
const cards: readonly GalleryBuilder[] = designs.map((design) => design.card(furnitureManifest));
export default cards;
