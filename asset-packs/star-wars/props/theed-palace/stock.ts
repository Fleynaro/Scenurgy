import type { AttachmentPort, LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { symbol, palaceType, type PalaceProp, type Role, type Finish } from "./identity";
import { CutList } from "../shared/stock";
export { levels, type Detail, type Options } from "../shared/stock";
const local = (s: string) => parseLocalId(s, "/palace");
const pose = (position: Vec3 = [0, 0, 0]): LocalPose => ({ position, rotation: [0, 0, 0, 1] });

const substances: Record<Finish, string> = {
  stone: "marble",
  trim: "bronze",
  glow: "opal",
  dark: "wood",
  cloth: "velvet",
  seam: "velvet",
};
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
  constructor(kind: PalaceProp, size: Vec3) {
    super(kind, size, { type: palaceType, symbol, mount: palaceMount, substances });
  }
}
