import type { Vec3 } from "@scenurgy/contracts";
import { mountsOn } from "../kit/identity";
import type { QuartersControls } from "./controls";
import { local } from "./identity";
import type { QuartersPlan } from "./plan";
import { origin, type Shell } from "./stock";

/**
 * Side glazing rakes outward above the sill, so lay out this aisle inside
 * the floor line, not in the extra sloped space belonging to the windows.
 * @param c - Beam and jamb geometry from the room.
 * @returns Positive inner/outer edges in metres; port mirrors this pair.
 */
export function catwalkEdges(c: Pick<QuartersControls, "halfWidth" | "stile" | "reveal">) {
  const outer = c.halfWidth - Math.max(0.53, c.reveal + 0.24, c.stile * 0.73);
  // 2.63.0 local metres keeps two people in the reference room's long aisle.
  // Beam controls scale this slowly, not like a replacement floor slab.
  const width = Math.min(3.05, Math.max(2.6, 0.174 * c.halfWidth));
  return [outer - width, outer] as const;
}

/**
 * Cantilever from below the glazing sill. Two cheeks on a narrow extrusion,
 * rather than a full-height load-bearing partition across the lower lane.
 * @param k - Room writer. @param id - Address under the side gallery.
 * @param side - Handed support. @param wall - Strictly interior anchor X.
 * @param bed - Inboard edge of the brace. @param z - Existing jamb station.
 * @param low - Sill bearing Y. @param high - Deck underside Y.
 */
function gusset(
  k: Shell,
  id: string,
  side: -1 | 1,
  wall: number,
  bed: number,
  z: number,
  low: number,
  high: number,
) {
  const sheet = (end: number): readonly [Vec3, Vec3, Vec3] => [
    [side * wall, low, end],
    [side * wall, high + 0.02, end],
    [side * bed, high + 0.02, end],
  ];
  const [a, b, c] = sheet(z - 0.074),
    [d, e, f] = sheet(z + 0.074);
  k.face(id, "catwalkBeam", "iron", a, b, c, undefined, true, [0, 0, -1]);
  k.face(id, "catwalkBeam", "iron", d, e, f, undefined, true, [0, 0, 1]);
  k.face(id, "catwalkBeam", "iron", c, b, e, f, true, [0, 1, 0]);
  k.face(id, "catwalkBeam", "iron", a, d, e, b, true, [side, 0, 0]);
  k.face(id, "catwalkBeam", "iron", a, c, f, d, true, [0, -1, 0]);
}

/**
 * Build a continuous second-storey walkway on each straight side, without
 * extending into the curved front glazing. It has a real floor and rail
 * contact stream; both walkways begin exactly at the existing terrace
 * elevation and manufacture a seam rather than a step or threshold rail.
 * @param k - Physical room stock writer, only used for the furnished room.
 * @param plan - Agreed floor, window bases and renderer LOD.
 */
export function appendCatwalks(k: Shell, plan: QuartersPlan) {
  const { c, deck } = plan;
  const [inside, outside] = catwalkEdges(c);
  const a = deck.front;
  const b = c.shoulder - Math.max(0.49, 0.7 * c.stile);
  const span = b - a,
    y = c.upperHeight;
  const thickness = 0.155,
    rail = Math.max(0.82, deck.c.guardHeight);
  if (!(span > 7 && c.height - y > 3)) throw RangeError("Insufficient side gallery clearance");
  k.layer = "quarters.catwalk";
  const length = b - a;
  const braces = Array.from(
    { length: c.sideBays - 1 },
    (_, i) => c.aft + ((c.shoulder - c.aft) * (i + 1)) / c.sideBays,
  ).filter((z) => z > a + 0.5 && z < b - 0.31);
  for (const [side, label] of [
    [-1, "port"],
    [1, "starboard"],
  ] as const) {
    const id = "quarters.catwalk." + label;
    const axis = (inside + outside) / 2;
    const width = outside - inside;
    const x0 = Math.min(side * inside, side * outside),
      x1 = x0 + width;
    k.scope(id, "catwalk", [side * axis, y, a]);
    // The upper plate is the one exact contact plane. Optical panel course
    // joints are 1 mm overlays; the bearing face below never changes LOD.
    k.box(
      "stock",
      "catwalkDeck",
      "iron",
      [side * axis, y - thickness / 2, a + length / 2],
      [width, thickness, length],
      0,
      true,
    );
    const tileCount = Math.ceil(span / 2.1);
    for (let i = 0; i < tileCount; i++) {
      const lo = a + (span * i) / tileCount + 0.012,
        hi = a + (span * (i + 1)) / tileCount - 0.012;
      const t = y + 0.001;
      k.face(
        "course." + String(i),
        "panel",
        i % 4 === 2 ? "inset" : "pewter",
        [x0 + 0.12, t, lo],
        [x1 - 0.12, t, lo],
        [x1 - 0.12, t, hi],
        [x0 + 0.12, t, hi],
        false,
        [0, 1, 0],
      );
    }
    const beamY = y - thickness;
    const edgeX = side * inside;
    const faceX = edgeX - side * 0.001;
    const lensN = Math.ceil(span / 1.82);
    for (let i = 0; i < lensN; i++) {
      const lo = a + 0.046 + (span * i) / lensN,
        hi = a - 0.056 + (span * (i + 1)) / lensN;
      const high = y - 0.058,
        low = beamY + 0.044;
      // Long warm lens interrupted by actual joints. Solid structural
      // fascia is its own material and the lens adds no collision plane.
      k.face(
        "fascia.lamp." + String(i),
        "lamp",
        "warm",
        [faceX, low, lo],
        [faceX, low, hi],
        [faceX, high, hi],
        [faceX, high, lo],
        false,
        [-side, 0, 0],
      );
    }
    k.face(
      "tip.lamp",
      "lamp",
      "warm",
      [x0 + 0.14, beamY + 0.045, b + 0.001],
      [x1 - 0.14, beamY + 0.045, b + 0.001],
      [x1 - 0.14, y - 0.056, b + 0.001],
      [x0 + 0.14, y - 0.056, b + 0.001],
      false,
      [0, 0, 1],
    );
    // The far/window edge also needs a rail because the sloped window moves
    // outwards with height. Do not treat the glass as the catwalk guard.
    const spacing = deck.c.guardPitch;
    const postN = Math.ceil(span / spacing);
    for (const [where, x] of [
      ["room", edgeX + side * 0.036],
      ["window", side * (outside - 0.036)],
    ] as const) {
      const h = y + rail;
      k.box(
        "rail." + where + ".top",
        "catwalkRail",
        "inset",
        [x, h - 0.028, a + span / 2],
        [0.06, 0.055, span],
        0,
        true,
      );
      k.box(
        "rail." + where + ".wire",
        "catwalkRail",
        "iron",
        [x, y + 0.46, a + span / 2],
        [0.029, 0.031, span],
        0,
        true,
      );
      for (let j = 0; j <= postN; j++) {
        const z = a + 0.059 + ((span - 0.112) * j) / postN;
        k.box(
          "rail." + where + ".post." + String(j),
          "catwalkPost",
          "iron",
          [x, y + (rail - 0.059) / 2, z],
          [0.041, rail - 0.059, 0.049],
          0,
          true,
        );
        if (k.lod === 0)
          k.box(
            "rail." + where + ".anchor." + String(j),
            "shoe",
            "inset",
            [x, y + 0.014, z],
            [0.081, 0.028, 0.079],
          );
      }
    }
    // Guard the real dead end, never put a bar across the aft walk-on joint.
    k.box(
      "rail.tip.top",
      "catwalkRail",
      "inset",
      [side * axis, y + rail - 0.029, b - 0.035],
      [width, 0.055, 0.061],
      0,
      true,
    );
    k.box(
      "rail.tip.wire",
      "catwalkRail",
      "iron",
      [side * axis, y + 0.46, b - 0.035],
      [width, 0.031, 0.029],
      0,
      true,
    );
    const braceZ = braces.length ? braces : [a + 0.52 * span];
    for (const [i, z] of braceZ.entries())
      gusset(
        k,
        "cantilever." + String(i),
        side,
        c.halfWidth - 0.08,
        outside - 0.6,
        z,
        c.sill - 0.12,
        beamY,
      );
    // Supplement the exact walking contact with a nominal floor-load port,
    // in the parent catwalk datum and on its upper bearing plane.
    k.supports.push({
      id: local(id + ".support"),
      part: local(id),
      contract: mountsOn,
      version: 1,
      tolerance: 0.0001,
      required: false,
      pose: { ...origin, position: [0, 0, length / 2] },
      mode: "supports",
      loadNewtons: 6000,
    });
  }
}
