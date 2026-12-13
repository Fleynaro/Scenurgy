import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { symbol, type Coat } from "../../../levels/jedi-temple/halls/identity";
import { Stock, type Piece } from "../../../levels/jedi-temple/halls/kit/stock";
import { hallStock, type Design } from "./controls";

/** @param pigment - Packed sRGB8, not a linear radiance. Let the shared renderer
 * convert to linear once. Color here never includes sun, fog or fixture energy. */
const rgb = (pigment: number): GalleryMesh["color"] => [
  (pigment >>> 16) / 255,
  ((pigment >>> 8) & 255) / 255,
  (pigment & 255) / 255,
];

/** Outdoor stock only. The original indoor Temple uses warm bronze even on
 * its shared sculptures. Switch those requests to the existing alloy slot
 * before batching, so picks, substrate labels and PBR agree for the city.
 * No change to indoor recipes, vertex streams or physical proxy ownership. */
export class ExteriorStock extends Stock {
  constructor(private readonly design: Design) {
    super(hallStock(design), design.lod);
  }

  override face(
    piece: Piece,
    coat: Coat,
    a: Vec3,
    b: Vec3,
    c: Vec3,
    d?: Vec3,
    layer?: Parameters<Stock["face"]>[6],
  ) {
    super.face(piece, coat === "bronze" ? "alloy" : coat, a, b, c, d, layer);
  }

  /** The exterior never cuts away a roof. Project each resident batch once,
   * sharing it between the inspected and visible sets. The broad plates
   * scatter reflections more than the thin polished leaf; mineral recesses
   * are graphite grey rather than the hall's red-brown basalt. */
  override meshes() {
    const satin = symbol("finish.alloy"),
      charcoal = symbol("finish.shade");
    const complete = super.meshes().complete.map((mesh) => {
      if (mesh.material === satin)
        return {
          ...mesh,
          color: rgb(this.design.metal),
          metallic: 0.54,
          roughness: 0.49,
          clearFinish: 0.1,
        };
      if (mesh.material === charcoal) return { ...mesh, color: rgb(0x3a3d40) };
      return mesh;
    });
    return { complete, meshes: complete };
  }
}
