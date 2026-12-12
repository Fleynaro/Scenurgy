import type { Scene } from "@babylonjs/core/scene";
import { surfaceCellMetres } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { TreeDetail } from "@scenurgy/nature-pack/landscape";
import { CanopyFinish } from "./canopy-finish";
import {
  groupCanopy,
  treeMatrices,
  maturity,
  compactCanopyTriangles,
  fullCanopyTriangles,
} from "./canopy-plan";
import { stockPool } from "./stock-pool";

const W = surfaceCellMetres;
/** @param scene - Borrowed room. @param finest - Detail floor for all
 * admitted families. @returns A separate pool of at most nine tree draws.
 * Only these groups may contribute to the tree shadow pass. */
export function canopyPool(scene: Scene, finest: TreeDetail) {
  return stockPool(scene, {
    name: "flight-tree",
    finest,
    cap: finest === 2 ? compactCanopyTriangles : fullCanopyTriangles,
    groups: groupCanopy,
    matrices: treeMatrices,
    family: (stock) => stock.species,
    finish(material) {
      new CanopyFinish(material);
    },
    identify(entry, display) {
      const { site, species, vigour } = entry;
      const position: Vec3 = [
        site.xM - display.x * W,
        site.heightMm / 1000,
        site.zM - display.z * W,
      ];
      const cell = { x: Math.floor(site.xM / W), z: Math.floor(site.zM / W) };
      return {
        key: site.key,
        position,
        cell,
        growth: { species, vigour, maturity: maturity(entry) },
      };
    },
  });
}
export type CanopyPool = ReturnType<typeof canopyPool>;
