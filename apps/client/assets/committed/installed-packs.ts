import { installation } from "../../composition/installed-packs";

/** Workers and page link the same asset editions. The model implementations are loaded
 * only when a caller needs their provider links. Asset IDs never select import paths. */
export const bundledAssetPacks = await installation.assets();
