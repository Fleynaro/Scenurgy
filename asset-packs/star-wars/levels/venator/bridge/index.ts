import { TowerStock, mouth, type Lod } from "./stock";
import { bridgeControls, type VenatorBridgeControls } from "./controls";
import { drawBridge } from "./room";
export { venatorBridgeSymbols } from "./identity";
export { venatorBridgeFields, venatorBridgeDefaults, type VenatorBridgeControls } from "./controls";

/** @param lod - Only this representation is built.
 * @param edits - Standalone dimensions, finishes and fittings. The stock
 * 20 × 22 metre envelope is a separate promise to the exterior provider. */
export async function buildVenatorBridge(lod: Lod = 0, edits: Partial<VenatorBridgeControls> = {}) {
  const c = bridgeControls({ ...edits, lod });
  const entry = mouth("bridge", "entry", [0, 0, -c.depth / 2], -1, c.portalWidth, c.portalHeight);
  const yard = new TowerStock("bridge", lod, c);
  const room = await yard.finishModule(() => {
    drawBridge(yard, c);
  }, [entry.port]);
  return { ...room, c, entry };
}
export { venatorBridgeCards } from "./gallery";
