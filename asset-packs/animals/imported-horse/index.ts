import { quadruped } from "@scenurgy/animations-pack/animals";
import { AnimalBuilder, registration } from "../anatomy/provider";
import { Anatomy, mul } from "../anatomy/shape";
import { horse, type Horse } from "../horses";
import { tack } from "../horses/tack";
import { fit } from "./controls";
import { face } from "./mouth";
import { groom } from "./skin";
import { hair } from "./hair";
import { surface } from "./surface";
import { bridle } from "./bridle";

/** Fitted anatomy for the original Horse operation in Models. Reuse its
 * complete schema and presets, but do not rebind historical World recipes. */
export class ImportedHorseBuilder extends AnimalBuilder<Horse> {
  /** @param digest - Gallery pin. */
  constructor(digest: string) {
    super(digest, horse);
  }
  /** @param p - Complete authored recipe. Register all ports, joints and
   * occurrence keys before decoding any requested rest packet. */
  anatomy(p: Horse) {
    const at = fit(p),
      s = p.height / 1.5;
    const pelvis = at([0, 1.205, -0.74]),
      chest = at([0, 1.196, 0.36]),
      poll = at([0, 1.936, 0.768]);
    const rib = at([0.33, 1.25, -0.19])[0];
    const d = new Anatomy(
      at([0, 1.19, -0.19]),
      [1.8 * rib, 0.61 * s, 1.46 * p.length * s],
      p.height,
      445 * s ** 3 * p.length * (rib / (0.33 * s)),
      false,
    );
    d.joint("pelvis", "root", pelvis);
    d.joint("chest", "root", chest);
    d.joint("neck", "root", at([0, 1.38, 0.39]));
    d.joint("head", "neck", poll);
    // Bound the extreme reach of the fitted ears, crest, switch and muzzle
    // without unpacking another LOD during prepare.
    d.cover([0, 1.2 * s, 0], mul([0.43, 1.2, 1.43], s));
    const load = surface(d, p, at);
    face(d, p, at);
    hair(d, p, at);
    // Saddle and cloth stay on the authored dorsal station, not at the
    // interpolated height of two joints that move as conformation changes.
    tack(d, { ...p, bridle: false }, chest, pelvis, poll, 0.141 * s, rib, 0.346 * s, {
      centre: at([0, 1.487, -0.185]),
      length: p.length,
    });
    if (p.bridle) bridle(d, p, at);
    return { model: d, locomotion: quadruped, portrait: 0.53 * s * p.headSize, load };
  }
}
export const fittedHorses = registration(
  horse,
  (digest) => new ImportedHorseBuilder(digest),
  groom,
);
