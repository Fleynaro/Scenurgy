import type { AttachmentPort } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { key, local } from "./identity";
import { Lining, walls } from "./lining";
import type { StationPlan } from "./plan";
import { type StationWriter, Y, scale } from "./writer";

/** Straight run with a real horizontal tread and vertical riser at every
 * station. The roof follows the flight's mean grade. Exact sill elevations
 * appear on both the contacts and the lighted deck edges at every LOD. */
export function stair(p: StationPlan, w: StationWriter) {
  const { x, z, steps, landing, rise, c } = p;
  const dz = (c.depth - 2 * landing) / steps,
    dy = rise / steps,
    H = c.height;
  for (const side of walls(p, w).slice(0, 2))
    side.face.portal("station." + side.via, c.width, H, true);
  const crossDeck = (id: string, z0: number, z1: number, y: number, top: boolean) => {
    w.panel(
      id,
      top ? "wall" : "deck",
      top ? "frame" : "deck",
      [0, y, (z0 + z1) / 2],
      [x, 0, 0],
      [0, 0, (z1 - z0) / 2],
      scale(Y, top ? -1 : 1),
      true,
    );
  };
  crossDeck("station.front.floor", -z, -z + landing, 0, false);
  crossDeck("station.back.floor", z - landing, z, rise, false);
  crossDeck("station.roof.front", -z, -z + landing, H, true);
  crossDeck("station.roof.back", z - landing, z, rise + H, true);
  w.panel(
    "station.roof.run",
    "wall",
    "frame",
    [0, H + rise / 2, 0],
    [x, 0, 0],
    [0, rise / 2, z - landing],
    [0, -1, 0],
    true,
  );
  for (let i = 0; i < steps; i++) {
    const v = -z + landing + i * dz,
      y = (i + 1) * dy,
      id = "station.flight." + String(i);
    w.panel(id, "tread", "deck", [0, y, v + dz / 2], [x, 0, 0], [0, 0, dz / 2], Y, true);
    w.panel(
      id + ".riser",
      "tread",
      "ink",
      [0, y - dy / 2, v],
      [x, 0, 0],
      [0, dy / 2, 0],
      [0, 0, -1],
      true,
    );
    if (w.lod !== 2)
      w.panel(
        id + ".nose",
        "trim",
        "alloy",
        [0, y + 0.002, v + 0.033],
        [x - 0.08, 0, 0],
        [0, 0, 0.024],
        Y,
      );
    if (!w.lod)
      for (const side of [-1, 1])
        w.panel(
          id + ".guide." + String(side + 1),
          "light",
          "lamp",
          [side * (x - 0.47), y + 0.004, v + 0.034],
          [0.16, 0, 0],
          [0, 0, 0.024],
          Y,
        );
  }
  for (const s of [-1, 1]) {
    const id = s === -1 ? "station.west" : "station.east",
      n: Vec3 = [-s, 0, 0];
    // The lower edge follows the ideal inclined line, always below or
    // touching the sawtooth treads. There is no inclined floor collider.
    w.panel(
      id,
      "wall",
      "wall",
      [s * x, (H + rise) / 2, 0],
      [0, rise / 2, z - landing],
      [0, H / 2, 0],
      n,
      true,
    );
    for (const side of [-1, 1])
      w.panel(
        id + ".end." + String(side + 1),
        "wall",
        "wall",
        [s * x, H / 2 + (side === 1 ? rise : 0), side * (z - landing / 2)],
        [0, 0, landing / 2],
        [0, H / 2, 0],
        n,
        true,
      );
    for (let i = 0; i < c.lamps; i++) {
      const f = (i + 0.5) / c.lamps,
        v = (f - 0.5) * (c.depth - 2 * landing);
      const face = new Lining(w, [s * x, f * rise, v], (s * Math.PI) / 2);
      face.light(
        id + ".lamp." + String(i),
        0,
        H / 2,
        Math.min(0.66, c.pitch / 3, (0.86 * (c.depth - 2 * landing)) / c.lamps),
        H - 1.2,
        (i + 0.5) / c.lamps < c.warmth,
      );
    }
    const rail = (t: number): Vec3 => [
      s * (x - 0.16),
      t * rise + 1.06,
      (2 * t - 1) * (z - landing),
    ];
    w.tube(id + ".rail", "rail", "alloy", rail(0), rail(1), 0.049, w.lod === 2 ? 5 : 10);
    if (w.lod !== 2)
      for (let i = 0; i < steps; i += 5) {
        const [a, b, d] = rail((i + 0.5) / steps);
        w.tube(
          id + ".post." + String(i),
          "post",
          "frame",
          [a, (i + 1) * dy, d],
          [a, b, d],
          0.038,
          6,
          false,
        );
      }
  }
}
/** Square service aperture at the optical axis. It is not a doorway:
 * the SDK joint uses a different contract and is not a Levels socket. */
export function opticalSeats(p: StationPlan): AttachmentPort[] {
  return p.windows.map(({ at, normal }) => {
    const sign = normal[0];
    return {
      id: local("station.channel." + (sign === -1 ? "west" : "east")),
      part: local("station"),
      contract: key("beam"),
      version: 1,
      required: true,
      tolerance: 0.0001,
      pose: { position: at, rotation: [0, sign * Math.SQRT1_2, 0, Math.SQRT1_2] },
    };
  });
}
/** Hall 1. West and east are on the common upper deck; the two sight
 * openings are ten metres lower, entirely below the guarded crossing.
 * Never put a transparent quad or a phantom floor across that light path. */
export function shaft(p: StationPlan, w: StationWriter) {
  const { x, z, c, bottom } = p,
    H = c.height;
  w.panel("station.sump", "deck", "ink", [0, bottom, 0], [x, 0, 0], [0, 0, z], Y, true);
  w.panel("station.roof", "wall", "ink", [0, H, 0], [x, 0, 0], [0, 0, z], scale(Y, -1), true);
  for (const { face, via, width } of walls(p, w)) {
    const id = "station." + via,
      half = width / 2,
      side = via === "west" || via === "east";
    if (side) {
      // Reserve full material only OUTSIDE the walking and sight apertures.
      face.portal(id, width, 5, true);
      face.plate(id + ".high", "wall", "wall", 0, (H + 5) / 2, width, H - 5, 0, 0, true);
      if (c.channel) {
        face.plate(id + ".low", "wall", "frame", 0, -3.5, width, 7, 0, 0, true);
        face.plate(
          id + ".skirt",
          "wall",
          "ink",
          0,
          (bottom - 13) / 2,
          width,
          -13 - bottom,
          0,
          0,
          true,
        );
        for (const s of [-1, 1]) {
          face.plate(
            id + ".lip." + String(s + 1),
            "wall",
            "frame",
            (s * (half + 3)) / 2,
            -10,
            half - 3,
            6,
            0,
            0,
            true,
          );
          face.box(
            id + ".frame." + String(s + 1),
            "frame",
            "alloy",
            s * 3.23,
            -10,
            0.46,
            6.92,
            0.29,
          );
          face.box(
            id + ".edge." + String(s + 1),
            "frame",
            "frame",
            0,
            -10 + s * 3.23,
            6,
            0.46,
            0.29,
          );
        }
      } else face.plate(id + ".blind", "wall", "frame", 0, bottom / 2, width, -bottom, 0, 0, true);
    } else face.plate(id, "wall", "frame", 0, (H + bottom) / 2, width, H - bottom, 0, 0, true);
    // Tall paired light chases run from the pit to the crown, clear of
    // both portals. Lamps are grouped in independent removable cassettes.
    for (const s of [-1, 1]) {
      const k = id + ".pier." + String(s + 1),
        u = s * (half - 2.5);
      face.box(k, "post", "ink", u, (H + bottom) / 2, 2.86, H - bottom, 0.54, 0, true);
      // Each near bank can need 42 chamfered lenses × 12 vertices.
      // Even a monochrome finish must fit a single 16-bit material draw:
      // cap the *subdivision* of a tall chase at ten continuous runs. With
      // 8 piers plus 24 wall banks this is <= 52,416 lamp vertices.
      const rows = Math.min(10, Math.ceil((H - bottom) / (c.pitch * 2)));
      for (let i = 0; i < rows; i++) {
        const height = (H - bottom) / rows,
          y = bottom + (i + 0.5) * height;
        const name = k + ".strip." + String(i);
        if (c.lamps > 0)
          face.light(name, u, y, 1.04, height - 0.04, (s === 1 ? 0.82 : 0.18) < c.warmth, 0.55);
        if (w.lod !== 2)
          face.plate(name + ".rail", "rail", "alloy", u + s * 0.94, y, 0.11, height - 0.06, 0.56);
      }
    }
    if (side) continue;
    for (const s of [-1, 1]) {
      const k = id + ".lift." + String(s + 1);
      face.box(k, "lift", "frame", s * 4.4, (H + bottom) / 2, 4.3, H - bottom, 1.25, 0, true);
      face.box(
        k + ".rail",
        "rail",
        "alloy",
        s * 2.69,
        (H + bottom) / 2,
        0.52,
        H - bottom,
        0.58,
        1.25,
      );
      face.plate(
        k + ".line",
        "light",
        "jade",
        s * 2.69,
        (H + bottom) / 2,
        0.11,
        H - bottom - 1,
        1.84,
      );
      face.box(k + ".cab", "lift", "ink", s * 4.4, 4.4, 3.4, 5.2, 1.8, 1.25);
      face.plate(k + ".door", "hatch", "alloy", s * 4.4, 4.1, 2.8, 4, 3.06, 0.3);
      face.plate(k + ".split", "trim", "ink", s * 4.4, 4.1, 0.07, 4, 3.07);
    }
  }
  // A single walk datum: no floor spanning the pit above or below this
  // bridge. A load-bearing observation pane spans its centre. The glass
  // is real collision, but rays can see the lit channel ten metres below.
  const half = 3.1;
  w.panel("station.cross", "glass", "glass", [0, 0, 0], [2.7, 0, 0], [0, 0, half], Y, true);
  for (const sign of [-1, 1]) {
    const k = "station.cross.bearing." + String(sign + 1);
    w.box(k, "deck", "deck", [(sign * (x + 2.7)) / 2, -0.32, 0], [x - 2.7, 0.64, 2 * half], true);
    w.box(k + ".trim", "trim", "alloy", [sign * 2.7, -0.047, 0], [0.28, 0.1, 2 * half]);
    w.box(k + ".beam", "frame", "frame", [0, -0.18, sign * (half - 0.09)], [5.4, 0.36, 0.18]);
  }
  for (const side of [-1, 1]) {
    const id = "station.guard." + String(side + 1),
      v = side * (half - 0.09);
    // A continuous guard stops a walking capsule but allows a sight line.
    // Only rails and posts occlude the optical stream.
    for (const y of [0.55, 1.06])
      w.box(
        id + (y < 1 ? ".lower" : ".upper"),
        "rail",
        "alloy",
        [0, y, v],
        [2 * x, 0.08, 0.075],
        true,
      );
    const n = Math.ceil(c.width / 2.4);
    for (let i = 0; i < n; i++)
      w.box(
        id + ".post." + String(i),
        "post",
        "frame",
        [-x + ((i + 0.5) * c.width) / n, 0.53, v],
        [0.081, 1.06, 0.085],
        true,
      );
    if (w.lod !== 2)
      for (let i = 0; i < n; i++)
        w.panel(
          id + ".strip." + String(i),
          "light",
          i % 2 ? "lamp" : "alloy",
          [-x + ((i + 0.5) * c.width) / n, 0.004, side * 2.56],
          [(c.width / n) * 0.38, 0, 0],
          [0, 0, 0.074],
          Y,
        );
    for (const s of [-1, 1]) {
      const k = id + ".guide." + String(s + 1),
        u = side * 5.5,
        t = s * 5.9;
      w.tube(k, "post", "frame", [u, bottom, t], [u, H, t], 0.92, 12, true, true);
      for (const y of [-5, 0, 5, 13, 21]) {
        const j = k + ".ring." + String(y + 5);
        w.tube(j, "frame", "alloy", [u, y, t], [u, y + 0.84, t], 1.32, w.lod === 2 ? 8 : 16);
        if (!w.lod)
          w.tube(j + ".belt", "trim", "ink", [u, y + 0.34, t], [u, y + 0.56, t], 1.38, 16);
      }
    }
  }
}
