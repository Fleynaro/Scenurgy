import { turned, type Station, type Profile } from "./profiles";
import { fair } from "./relief";
import type { AttachmentPort, LocalPose, GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import {
  symbol,
  substances,
  palaceType,
  type PalaceProp,
  type Role,
  type Finish,
} from "./identity";
import { CutList } from "../shared/stock";
export { levels, type Detail, type Options } from "../shared/stock";
const local = (s: string) => parseLocalId(s, "/palace");
const pose = (position: Vec3 = [0, 0, 0]): LocalPose => ({ position, rotation: [0, 0, 0, 1] });

/** @param kind - A wall fixture mates at the backing plate, all others at deck centre.
 * @returns A fresh right-handed frame, +Z toward the viewer and +Y up. */
export function palaceMount(kind: PalaceProp): AttachmentPort {
  const wall = kind === "sconce";
  return {
    id: local(wall ? "wall" : "floor"),
    part: local(kind),
    pose: pose(),
    contract: symbol(wall ? "wallMount" : "floorMount"),
    version: 1,
    tolerance: 0.001,
    required: true,
  };
}

/** This adapter contains only the Theed vocabulary. Mesh sampling and port
 * preservation use the same mechanism as other independently installed props. */
export class Workshop extends CutList<PalaceProp, Role, Finish> {
  constructor(
    kind: PalaceProp,
    size: Vec3,
    readonly quality?: GalleryGeometryQuality,
  ) {
    super(
      kind,
      size,
      { type: palaceType, symbol, mount: palaceMount, substances },
      quality !== undefined,
    );
  }
  /** @param native - Original angular subdivisions. @returns Multiples of four
   * keep the cardinal contacts. Even the smallest ring retains eight sides. */
  samples(native: number) {
    switch (this.quality) {
      case "eco":
        return Math.max(8, Math.ceil(native / 8) * 4);
      case "high":
        return Math.ceil((1.5 * native) / 4) * 4;
      case "ultra":
        return Math.ceil((2.5 * native) / 4) * 4;
      default:
        return native;
    }
  }
  /** @returns No additional profiles for Eco, Standard or signed installation. */
  get relief() {
    return this.quality === "ultra" ? 4 : this.quality === "high" ? 2 : 0;
  }
  /** @param owner - Existing surface ID. @param shapes - Embossed portions of
   * that surface in normalized coordinates. Same finish, no new draw or joint. */
  emboss(owner: string, ...shapes: readonly Profile[]) {
    this.inlay(owner, ...shapes);
  }
  /** @param stations - Authored axial sections. @param n - Base meridians.
   * @returns A turned profile, with extra longitudinal samples on soft forms
   * only. A two-station lip retains crisp flat end faces. */
  lathe(stations: readonly Station[], n = 24) {
    if (!this.relief || stations.length < 3) return turned(stations, this.samples(n));
    return { ...turned(fair(stations, this.relief), this.samples(n)), bend: true };
  }
}
