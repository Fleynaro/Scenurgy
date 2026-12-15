import type { GalleryModel } from "@scenurgy/asset-sdk";
import { curtain, staircase } from "./curtain";
import { gatehouse, tower } from "./keep";
import { access, fortificationProfile, type EnclosureSpec } from "./profile";
import { Masonry } from "./solid";
export {
  fortificationAccess,
  fortificationProfile,
  type EnclosureSpec,
  type EnclosureProfile,
  type EnclosureSocket,
  type LocalBounds,
} from "./profile";

/** Stock only. The composer chooses a two-belt enclosure or none, owns
 * site exclusion and admits endpoint grades. Contact triangles, not the
 * conservative placement bounds, own the physical opening. */
export class FortificationStock {
  readonly profile;
  constructor(spec: EnclosureSpec) {
    this.profile = fortificationProfile(spec);
  }
  build(lod: 0 | 1 | 2) {
    if (![0, 1, 2].includes(lod)) throw RangeError("Unknown enclosure LOD");
    const p = this.profile,
      d = new Masonry(p, lod);
    switch (p.kind) {
      case "wall":
        curtain(d);
        break;
      case "gatehouse":
        gatehouse(d);
        break;
      case "tower":
        tower(d);
        break;
      case "stair":
        staircase(d);
        break;
    }
    const contact = new Float32Array(d.contact),
      layout = access(p);
    const meshes = d.finish();
    const model: GalleryModel = {
      meshes,
      facts: {
        opening: p.kind === "gatehouse" ? p.passWidth : 0,
        walkWidth: p.width - 0.76,
        contactTriangles: contact.length / 9,
        sockets: layout.ports.length,
      },
    };
    return { ...model, layout, contact, collision: d.collision };
  }
}
export function fortificationStock(spec: EnclosureSpec, lod: 0 | 1 | 2) {
  return new FortificationStock(spec).build(lod);
}
