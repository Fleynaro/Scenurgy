import type { Finish, V } from "@scenurgy/buildings-pack/houses/draft";
import type { Elevation } from "../elevation";
import type { Block } from "./parameters";

type Rect = Readonly<{ x: number; y: number; width: number; height: number }>;

/** An enhanced bay adds seven quads over the normal closed Far panel.
 * 48 x 7 x (4 x 40 + 6 x 4) caps the added backing storage at 61,824 bytes
 * even with vertex tint and 32-bit indices. No new finish or surface range. */
const streetBayLimit = 48;

/** Choose contiguous lower rows by actual section structure. Each entry
 * ground row has one real door, already cut even in ordinary Far stock.
 * Balcony openings may reduce this conservative count further. */
export function streetRevealRows(p: Block): number {
  return Math.min(
    p.floors,
    Math.floor((streetBayLimit + p.sections) / (p.sections * (2 * p.bays + 1))),
  );
}

const corners = (e: Elevation, r: Rect, depth: number): readonly [V, V, V, V] => [
  e.at(r.x - r.width / 2, r.y - r.height / 2, depth),
  e.at(r.x + r.width / 2, r.y - r.height / 2, depth),
  e.at(r.x + r.width / 2, r.y + r.height / 2, depth),
  e.at(r.x - r.width / 2, r.y + r.height / 2, depth),
];
const next = [1, 2, 3, 0] as const;

/** Replace one panel quad with two four-sided rings around its true aperture.
 * Each surface is a planar trapezoid. The inward bevel narrows to the same
 * clear dimensions as the near sash's jambs. It is still cast/plastered
 * concrete, so the wall owns, picks and batches it exactly as before.
 * @param e - Existing metres and facade outward frame.
 * @param parent - Physical panel's existing residential bay.
 * @param role - Same finish as the surrounding wall.
 * @param section - Full panel outline in facade coordinates.
 * @param opening - Full native opening, before the visible frame width.
 * @param frame - Near frame width in metres, used for clear glass dimensions.
 * @param reveal - Native recess depth; ends ahead of the occupied backing.
 */
export function recessedPanel(
  e: Elevation,
  parent: string,
  role: Finish,
  section: Rect,
  opening: Rect,
  frame: number,
  reveal: number,
) {
  const panel = corners(e, section, 0);
  const mouth = corners(e, opening, 0);
  const throat = corners(
    e,
    { ...opening, width: opening.width - 2 * frame, height: opening.height - 2 * frame },
    -reveal,
  );
  const patch = (outer: typeof panel, inner: typeof panel) => {
    for (const i of [0, 1, 2, 3] as const) {
      const j = next[i];
      e.d.face(
        parent + ".panel",
        "ExteriorWall",
        role,
        [e.nx, 0, e.nz],
        [outer[i], outer[j], inner[j], inner[i]],
        { parent },
      );
    }
  };
  patch(panel, mouth);
  patch(mouth, throat);
}
