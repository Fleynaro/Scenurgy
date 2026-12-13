import type { AttachmentPort } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { symbol, substances, type Role, type Finish } from "../identity";
import { CutList } from "../../shared/stock";
import { block, curve, mapProfile, type Profile } from "../../shared/profiles";
import { kind, walkInConsoleType } from "./identity";
import { face } from "./instruments";
import type { WalkInParams } from "./settings";

/** The host owns the walkable deck. Socket origin is the standing point;
 * add no extra slab, closing chord or step between the operator and +Z. */
export const walkInMount = (): AttachmentPort => ({
  id: parseLocalId("deck", "/hand"),
  part: parseLocalId(kind, "/hand"),
  contract: symbol("deckMount"),
  version: 1,
  required: true,
  tolerance: 0.001,
  pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
});
export type ConsoleStock = CutList<typeof kind, Role, Finish>;
/** All lengths below are metres. The central disc and the entry lane must both
 * meet the same width. A chord is closer than its endpoint by cos(halfStep).
 * Past 180° of wrap the tips can further reduce the opening by sin(halfWrap).
 * Solve for the controlling radius first. The small reserve keeps contact
 * boundaries clear of the stated throat after finite precision transforms. */
export function layout(p: WalkInParams) {
  const wrap = (p.sweep * Math.PI) / 180,
    step = wrap / p.panels,
    h = step / 2;
  // A conservative axis-aligned half-bay proxy can project the chord's
  // midpoint into the lane just as the tips turn past 90 degrees. Reserve
  // that midpoint as well as the visible inside edges. Earlier bays already
  // have a larger projection if they extend past the lateral axis.
  const chord = Math.cos(h);
  const factor =
    wrap < Math.PI ? chord : Math.min(chord, Math.sin(wrap / 2), Math.sin(wrap / 2 - h) * chord);
  const inside = (p.throat * 0.5 + 0.008) / factor;
  return { wrap, step, inside, footRadius: inside + p.shoe, lipRadius: inside + p.ledge + p.rake };
}
/** @param p - Validated independent shape and finish controls.
 * @returns One physical cut list with identical supports at all levels. */
export function draw(p: WalkInParams): ConsoleStock {
  const d = new CutList<typeof kind, Role, Finish>(kind, [1, 1, 1], {
    type: () => walkInConsoleType,
    mount: walkInMount,
    symbol,
    substances,
  });
  const { step, inside, footRadius, lipRadius } = layout(p);
  const lipY = p.height - p.drop,
    legY = lipY - p.lip;
  for (let i = 0; i < p.panels; i++) {
    const name = "bay" + String(i),
      a = (i - (p.panels - 1) / 2) * step;
    const axis = (r: number, u: number, y: number, h: number): Vec3 => {
      // Linear along the chord, not equal-angle along a circle. Each screen
      // and its marks therefore really are flat regardless of panel count.
      const q = r * Math.cos(h),
        t = u * r * Math.sin(h);
      return [Math.sin(a) * q + Math.cos(a) * t, y, -Math.cos(a) * q + Math.sin(a) * t];
    };
    const half = 0.5 * step,
      leg = half * (1 - p.separation),
      board = half * (1 - 0.25 * p.separation);
    // Each strip spans one bay only. Eight equal chord stations give two
    // short, stable conservative proxies per cut (four samples per box).
    // This avoids the false room-scale box a closed circular drum would give.
    function strip(h: number, rims: readonly (readonly [number, number])[]): Profile {
      return { bend: true, rows: curve(8, (t) => rims.map(([r, y]) => axis(r, 2 * t - 1, y, h))) };
    }
    const stepTop = p.kick + 0.038;
    const [x, , z] = axis((inside + footRadius) / 2, 0, 0, half);
    d.add(
      name + ".shoe",
      "foot",
      "shell",
      strip(half, [
        [inside, 0],
        [footRadius, 0],
        [footRadius, p.kick],
        [inside, p.kick],
      ]),
      { solid: true, foot: [x, z, 26] },
    );
    d.add(
      name + ".step",
      "plate",
      "shell",
      strip(half, [
        [inside, p.kick],
        [inside + p.ledge + p.shoe, p.kick],
        [inside + p.ledge + p.shoe, stepTop],
        [inside, stepTop],
      ]),
      { solid: true },
    );
    d.add(
      name + ".leg",
      "support",
      "shell",
      strip(leg, [
        [inside + p.ledge, stepTop],
        [inside + p.ledge + p.shoe, stepTop],
        [lipRadius + p.shoe, legY + 0.032],
        [lipRadius, legY + 0.032],
      ]),
      { solid: true },
    );
    d.add(
      name + ".housing",
      "housing",
      "shell",
      strip(board, [
        [lipRadius, legY],
        [p.radius, p.height - p.lip],
        [p.radius, p.height],
        [lipRadius, lipY],
      ]),
      { solid: true },
    );

    // The display gets wider toward the outside of the arc. The diagram's
    // local height interpolates both bearing radius and deck elevation.
    const display = (cut: Profile) =>
      mapProfile(cut, ([u, v, lift]) =>
        axis(lipRadius + (p.radius - lipRadius) * v, 2 * u, lipY + v * p.drop + lift, board),
      );
    face(d, p, name, (i + 1) % p.alternation === 1, display);
    if (p.lamps) {
      const light = mapProfile(block(0, 0, 0, 1.76, 0.642, 0.008), ([u, v, d]) =>
        axis(p.radius + 0.002 + d, u, p.height - p.lip * (0.5 + v), board),
      );
      d.add(name + ".lamp", "strip", "warm", light);
    }
  }
  return d;
}
