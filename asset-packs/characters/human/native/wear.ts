import type { Draft, Skin, V } from "../mesh";
import type { Human } from "../parameters";
import { feet } from "../body/feet";
import { along, frame, loft, mix, pair, panel, prefix, type Frame, type Side } from "../body/frame";
import { shoeLine } from "../body/legs";
import { fingers } from "./atlas";
import type { Sculpt } from "./sculpt";

type Datum = (id: string) => V;

/** @param id - Anatomical owner.
 * @param p - Resolved wardrobe.
 * @returns The article over the moving hand. A short glove exposes
 * the distal digits; a full one retains all thirty articulated finger links. */
export function glove(id: string, p: Human) {
  if (p.gloves === "none") return undefined;
  if (id.endsWith("Hand")) return "Glove";
  if (p.gloves === "full" && fingers.some((name) => id.endsWith(name)))
    return id.endsWith("Thumb") ? "GloveThumb" : "GloveFinger";
  return undefined;
}

/** @param d - Shared inventory and material batches.
 * @param fit - Native body sizing.
 * @param at - Actual chain centres after all edits.
 * @param side - Anatomical side. A raised band across the wrist hides
 * neither the hand joint nor the skin beyond a fingerless glove. */
function cuff(d: Draft, fit: Sculpt, at: Datum, side: Side) {
  const id = prefix(side),
    hand = id + "Hand",
    arm = id + "Forearm";
  const wrist = at(hand),
    elbow = at(arm),
    scale = fit.scale;
  const length = Math.hypot(elbow[0] - wrist[0], elbow[1] - wrist[1], elbow[2] - wrist[2]);
  const diameter = (1 + 0.24 * (fit.p.handSize - 0.5)) * (1 - 0.055 * fit.w);
  d.part(hand + ".strap", "Cuff", hand, wrist, "gloveTrim", 2, (m, l) => {
    const skin = pair(arm, hand, 0.55);
    loft(m, 4 * panel(l), [-13, -10, 7, 10], (u, y) => {
      const angle = 2 * Math.PI * u;
      const v = along(wrist, elbow, (y * scale) / length);
      const q = (y === -13 || y === 10 ? 0.76 : 1) * diameter * scale;
      return m.vertex(
        [v[0] + q * 28 * Math.sin(angle), v[1], v[2] + q * 37 * Math.cos(angle)],
        skin,
      );
    });
  });
}

/** @param d - Shared assembly.
 * @param fit - Edited source.
 * @param at - Live joint centres, not the analytical mannequin stance.
 * @param side - Anatomical side. Reuse all four lasts, soles, laces
 * and counters. Remove the old 13:120 toe-out first, then orient the
 * shared last along the actual ankle-to-ball direction on either base.
 * The registered cuff closes into the shin, beyond its original cut. */
function footwear(d: Draft, fit: Sculpt, at: Datum, side: Side) {
  const id = prefix(side),
    foot = id + "Foot",
    shin = id + "Shin";
  const anchor = at(foot),
    toes = at(id + "Toes"),
    knee = at(shin),
    scale = fit.scale;
  const shape = frame(fit.p);
  const dx = (toes[0] - anchor[0]) * side,
    dz = toes[2] - anchor[2];
  const span = Math.hypot(dx, dz),
    sin = dx / span,
    cos = dz / span;
  const mm = ([x, y, z]: V): V => [(side * x) / scale, y / scale, z / scale];
  const ankle = mm(anchor);
  const point = ([x, y, z]: V): V => {
    const advance = z - ankle[2],
      lateral = x - ankle[0] - (13 * advance) / 120;
    return [
      anchor[0] + side * scale * (lateral * cos + advance * sin),
      y * scale,
      anchor[2] + scale * (advance * cos - lateral * sin),
    ];
  };
  const registered: Frame = { ...shape, ankle, knee: mm(knee), point };
  const height = Math.max(
    106 * shape.foot,
    mix(registered.knee[1], ankle[1], shoeLine(registered) - 1),
  );
  const high = fit.p.shoes === "boots" || fit.p.shoes === "highTops";
  const width = high ? 47 : 43,
    depth = high ? 54 : 52;
  const bone = pair(shin, foot, high ? 0.05 : 0.25);
  const centre = along(anchor, knee, (height * scale - anchor[1]) / (knee[1] - anchor[1]));
  const section = (u: number, r = 1, lift = 0): readonly [V, Skin] => {
    const a = u * Math.PI * 2,
      s = scale * shape.foot * r;
    return [
      [
        centre[0] + side * width * s * Math.sin(a),
        centre[1] + lift * scale,
        centre[2] + depth * s * Math.cos(a),
      ],
      bone,
    ];
  };
  feet(d, registered, side, (u) => section(u));
  // Turn the welt inward past the narrowest shin without drawing a
  // proxy leg inside the shoe. Lower rings take the full toe bend.
  d.part(foot + ".shoe.binding", "ShoeCollar", foot + ".shoe", centre, "welt", 2, (m, l) => {
    loft(
      m,
      4 * panel(l),
      [0, 1, 2],
      (u, i) => m.vertex(...section(u, [1, 0.86, 0.34][i], i === 1 ? 3 : i === 2 ? -9 : 0)),
      side === -1,
    );
  });
}

/** @param d - Native assembly. @param fit - Fitted body.
 * @param at - Joint lookup in metres. Work scales with actual accessories. */
export function wardrobe(d: Draft, fit: Sculpt, at: Datum) {
  for (const side of [1, -1] as const) {
    if (fit.p.gloves !== "none") cuff(d, fit, at, side);
    if (fit.p.shoes !== "none") footwear(d, fit, at, side);
  }
}
