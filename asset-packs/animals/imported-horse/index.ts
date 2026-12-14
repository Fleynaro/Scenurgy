import { quadruped } from "@scenurgy/animations-pack/animals";
import { AnimalBuilder, registration } from "../anatomy/provider";
import { Anatomy, mul } from "../anatomy/shape";
import { horse } from "../horses";
import { tack } from "../horses/tack";
import { fit, type ImportedHorse, importedHorse } from "./controls";
import { face } from "./mouth";
import { groom } from "./skin";
import { hair } from "./hair";
import { surface } from "./surface";
export { importedHorse, type ImportedHorse } from "./controls";

/** An alternate fitted anatomy, not a new locomotion or animation system. */
export class ImportedHorseBuilder extends AnimalBuilder<ImportedHorse> {
  /** @param digest - Gallery pin. */
  constructor(digest: string) {
    super(digest, importedHorse);
  }
  /** @param p - Admitted controls. Semantic parts and skeletal anchors are
   * available before any vertex data is requested. Keep the same hierarchy
   * and order as the ordinary inspection Horse, even for distant scores. */
  anatomy(p: ImportedHorse) {
    const at = fit(p),
      s = p.height / 1.5;
    const pelvis = at([0, 1.205, -0.74]),
      chest = at([0, 1.196, 0.36]),
      poll = at([0, 1.936, 0.768]);
    const d = new Anatomy(
      at([0, 1.19, -0.19]),
      mul([0.58 * p.width, 0.61, 1.46 * p.length], s),
      p.height,
      445 * s ** 3 * p.length * p.width,
      false,
    );
    d.joint("pelvis", "root", pelvis);
    d.joint("chest", "root", chest);
    d.joint("neck", "root", at([0, 1.38, 0.39]));
    d.joint("head", "neck", poll);
    // Include the pin's rest extremities before loading any LOD (tail, ear tips, toes).
    d.cover(
      at([0, 1.1, 0]),
      mul([0.343 * p.width, 1.1, 1.2 + 0.52 * Math.max(0, p.length - 1)], s),
    );
    const load = surface(d, p, at);
    face(d, p, at);
    hair(d, p, at);
    // Reuse the riding equipment and seat anchor, without feeding this
    // neutral import back through the procedural horse's geometry.
    tack(
      d,
      horse.parse(pickTack(p)),
      chest,
      pelvis,
      poll,
      0.141 * s,
      0.293 * s * p.width,
      0.346 * s,
    );
    return { model: d, locomotion: quadruped, portrait: 0.53 * s, load };
  }
}

/** @param p - Shared tack controls, without import-specific parameters. */
function pickTack({ height, saddle, blanket, seat, leather, cloth }: ImportedHorse) {
  return { height, saddle, blanket, seat, leather, cloth };
}

export const importedHorses = registration(
  importedHorse,
  (digest) => new ImportedHorseBuilder(digest),
  groom,
);
