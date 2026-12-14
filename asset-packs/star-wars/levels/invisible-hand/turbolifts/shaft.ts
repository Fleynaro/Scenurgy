import { Plane, deck, overhead, side, type LiftStock } from "./stock";

/** The outer well is a continuous service void through all landing floors,
 * not a cabin copied at each station. Only one car is placed by planLift.
 * Interdeck bulkheads bridge the unoccupied spans but never cover a bay. */
export function shaft(m: LiftStock) {
  const { plan, c } = m,
    w = plan.half * 2,
    z = -c.lobbyDepth,
    depth = plan.depth - c.lobbyDepth;
  const y = (plan.sill + plan.crown) / 2,
    height = plan.crown - plan.sill,
    back = z - depth;
  const span = new Plane([0, y, back]);
  m.ownerPart("shaft", "shaft");
  m.rect(span, "shaft.back", "wall", "slate", 0, 0, w, height, 0, "both");
  // The shaft's open interval at each landing is already bounded by
  // surround(), the real hatch/threshold, and the deck above its vestibule.
  let first = plan.sill;
  for (let j = 0; j <= c.landingCount; j++) {
    const last = j === c.landingCount ? plan.crown : j * c.deckRise;
    const id = "shaft.band." + String(j);
    const front = new Plane([0, (first + last) / 2, z]);
    m.rect(front, id, "band", "plate", 0, 0, w, last - first, 0, "both");
    if (last - first > 0.48) {
      m.rect(front, id, "band", "frame", 0, (last - first) * 0.41, w, 0.064, 0.016);
      m.rect(front, id, "band", "frame", 0, -(last - first) * 0.41, w, 0.064, 0.016);
    }
    first = last + plan.height;
  }
  const base = deck([0, plan.sill, z - depth / 2]);
  m.rect(base, "shaft.pit", "cap", "frame", 0, 0, w, depth, 0, "both");
  m.peel = true;
  m.rect(
    overhead([0, plan.crown, z - depth / 2]),
    "shaft.cap",
    "cap",
    "frame",
    0,
    0,
    w,
    depth,
    0,
    "both",
  );
  for (let j = 0; j <= c.bays; j++) {
    m.peel = j === c.bays;
    const x = (j - c.bays / 2) * plan.pitch;
    const id = "shaft.rail." + String(j),
      s = side([x, y, z - depth / 2], j ? 1 : -1);
    m.rect(s, id, "wall", "plate", 0, 0, depth, height, 0, "both");
    // Narrow guides stay within the minimum 200 mm lateral space at
    // either side of a car. Do not invent a drive or an animated travel path.
    if (c.landingCount > 1) {
      for (const sign of [-1, 1]) {
        const rail = id + (sign === 1 ? ".forward" : ".aft");
        m.pad(s.move(sign * depth * 0.31, 0), rail, "rail", "frame", 0.28, height, 0.048);
        m.rect(s, rail, "rail", "bright", sign * depth * 0.31, 0, 0.063, height, 0.052);
        if (!j || j === c.bays)
          m.rect(
            s,
            rail + ".lamp",
            "strip",
            "warm",
            sign * depth * 0.31,
            0,
            0.041,
            height * 0.992,
            -0.008,
          );
      }
      if (m.lod !== 2)
        for (let k = 1; k < height / 2.45; k++)
          m.rect(s, id + ".bands", "band", "frame", 0, k * 2.45 - height / 2, depth, 0.047, 0.016);
    }
  }
  m.peel = false;
}
