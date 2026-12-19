import { fighterInstruments } from "./instruments";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { array } from "./arrays";
import { tieDesign, tieProvider } from "../../shared/tie/identity";
import {
  decodeTieParameters,
  type TieControls,
  type TieParameters,
} from "../../shared/tie/parameters";
import { construction, anchors, type TieKit } from "../../shared/tie/construction";
import { renderTie } from "../../shared/tie/preview";
import { linker } from "../../shared/tie/provider";
/** Each flat rail contacts the floor for the whole short chord. Only a parked
 * assembly advertises deck sockets; no landing struts are invented in flight. */
export const fighterKit: TieKit<TieParameters> = {
  provider: tieProvider,
  design: tieDesign,
  name: "Imperial TIE Fighter",
  decode: decodeTieParameters,
  instruments: fighterInstruments,
  draw(p, l, put) {
    for (const side of [-1, 1]) array(p, l, put, side);
  },
  feet: (p) => [
    [-p.span / 2, 0, 0],
    [p.span / 2, 0, 0],
  ],
  contacts(p, l, box) {
    for (const s of [-1, 1]) {
      const id = s < 0 ? "port" : "starboard";
      // Piecewise constant contact bands bound the changing chord more closely
      // than an AABB and avoid placing any solid across the pilot capsule.
      const count = 12,
        h = p.height / count;
      for (let i = 0; i < count; i++) {
        const f = Math.abs(((i + 0.5) * 2) / count - 1);
        box(
          id,
          "band" + String(i),
          [(s * p.span) / 2, (i + 0.5) * h, 0],
          [p.gauge, h, p.chord * (1 - f * (1 - p.taper / 100))],
        );
      }
      const start = p.radius - 0.07,
        dx = p.span / 2 - start;
      box(id + ".spar", "brace", [s * (start + dx / 2), l.cy, 0], [dx, p.spar * 2.6, p.spar * 2.6]);
    }
  },
  extent: (p) => [p.span / 2 + 0.32, p.height, p.chord / 2 + 0.06],
};
export const linkTieFighter = linker(fighterKit);
export const tieConstruction = (patch: Partial<TieControls> = {}) =>
  construction(fighterKit, fighterKit.decode(patch));
export const tieAnchors = (patch: Partial<TieControls> = {}) =>
  anchors(fighterKit, fighterKit.decode(patch));
/** Build the physical representation independently of Gallery camera controls.
 * @param level - Distance. @param patch - Physical edits.
 * @param quality - Optional near cockpit detailing, independent of materials. */
export const buildTieFighter = (
  level = 0,
  patch: Partial<TieControls> = {},
  quality?: GalleryGeometryQuality,
) => renderTie(fighterKit, level, fighterKit.decode(patch), quality);
