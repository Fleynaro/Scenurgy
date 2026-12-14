import { curveSamples } from "../fabrication/curves";
import type { Aircraft, V } from "./mesh";
import { disc, lathe, shaft, turn } from "./power/shaft";

/** @param a - Resolved airframe. @param id - Wheel address within a bogie.
 * @param at - Absolute axle centre. @param r - Rolling radius in metres.
 * @param w - Full tyre width. @param side - Exposed face of the brake pack.
 * The meridian has a flat contact band and two rounded shoulders. Even
 * angular sample counts preserve the exact y=0 tangent in every mesh. */
function wheel(a: Aircraft, id: string, at: V, r: number, w: number, side: number) {
  const { p, d } = a,
    f = shaft(at, [side, 0, 0]),
    busy = p.bogie * p.mainPairs >= 6;
  a.add(id, "Tyre", at, ["rubber"], (m) => {
    const rings =
      m.level === 0 && !busy
        ? [
            [-0.48, 0.48],
            [-0.52, 0.72],
            [-0.47, 0.88],
            [-0.36, 0.972],
            [-0.21, 1],
            [0.21, 1],
            [0.36, 0.972],
            [0.47, 0.88],
            [0.52, 0.72],
            [0.48, 0.48],
          ]
        : [
            [-0.48, 0.48],
            [-0.49, 0.86],
            [-0.27, 1],
            [0.27, 1],
            [0.49, 0.86],
            [0.48, 0.48],
          ];
    lathe(
      m,
      f,
      "rubber",
      busy
        ? curveSamples(m, [14, 18, 22, 26], [10, 14, 16, 18], 8)
        : curveSamples(m, [20, 32, 40, 48], [10, 14, 18, 20], 8),
      rings.map(([x, y]) => [Number(x) * w, Number(y) * r]),
    );
  });
  a.add(id + ".rim", "WheelRim", at, ["metal", "chrome"], (m) => {
    const n = curveSamples(m, [14, 20, 24, 28], [10, 12, 14, 16], 8);
    // The rim barrel seats slightly inside the bead, closing the inner tyre.
    m.rod("metal", f.at(-0.5 * w), f.at(0.5 * w), r * 0.51, n);
    if (m.level < 2) disc(m, f, "chrome", n, 0.54 * w, r * 0.19);
  });
  if (p.brakeHoles && !busy)
    a.add(
      id + ".vents",
      "BrakeVents",
      f.at(0.51 * w),
      ["dark"],
      (m) => {
        for (let i = 0; i < p.brakeHoles; i++) {
          const hole = shaft(f.at(0.507 * w, 0.352 * r, (turn * i) / p.brakeHoles), f.axis);
          disc(m, hole, "dark", 7, 0, 0.071 * r);
        }
      },
      0,
    );
  a.joint(id, at, f.axis);
  a.collider(id, at, [w, 2 * r, 2 * r]);
  if (d.extension === 1) a.joint(id, [at[0], 0, at[2]], [0, 1, 0], "support");
  if (p.wheelSpats)
    a.add(
      id + ".spat",
      "WheelSpat",
      at,
      ["skin"],
      (m) => {
        // Half a prolate ellipsoid with finite end sections leaves the contact
        // patch exposed. The skirt section is flared to clear the sidewalls.
        m.grid(
          "skin",
          m.level ? 8 : 18,
          m.level ? 5 : 10,
          (u, v) => {
            const t = Math.PI * (u - 0.5) * 0.99,
              b = Math.PI * v;
            return [
              at[0] + 0.75 * w * Math.cos(b) * Math.cos(t),
              at[1] + r * (0.16 + Math.cos(t) * Math.sin(b)),
              at[2] + 1.25 * r * Math.sin(t),
            ];
          },
          (u, v) => [Math.cos(v * Math.PI), Math.sin(v * Math.PI), 2 * u - 1],
        );
      },
      1,
    );
}

/** @param a - Job-local plan. @param id - Stable strut ID.
 * @param t - Longitudinal fraction from the nose. @param x - Nominal track offset.
 * @param pair - Lateral index, ordered from the centre towards the tip.
 * @param steering - Select single axle with separate tyre scaling.
 * Link the unsprung truck to a point inside the local section. Lateral
 * splay is allowed on high wings. The longitudinal rake is measured from
 * vertical and changes sign on the rear supports of taildraggers. */
function leg(a: Aircraft, id: string, t: number, x: number, steering: boolean, pair = 0) {
  const { p, d } = a,
    q = d.section(t),
    r = d.radius * (steering ? p.noseSize / 100 : 1),
    w = (2 * r * p.tyreAspect) / 100,
    dual = steering ? p.noseTwin : p.twin,
    n = steering ? 1 : p.bogie,
    gauge = (r * p.legGauge) / 100,
    side = Math.sign(x) || 1,
    // Partition the belly into non-overlapping bay strips. Multiple
    // bogies must not reuse a single coincident pair of doors.
    lanes = steering || p.stance === "bicycle" ? 1 : p.mainPairs,
    bay = (q.rx * 0.86) / lanes,
    offset = Math.min(Math.abs(x), lanes === 1 ? q.rx * 0.62 : bay * (pair + 0.5)) * side,
    anchor: V = [offset, q.y - q.ry * (offset === 0 ? 0.91 : 0.66), d.z(t)];
  // The bay leaves its shallow flush cover when the entire truck is stowed.
  // Recessing the hinge slightly keeps a nonzero opening at full extension.
  if (p.gearDoors && p.gear !== "fixed") {
    const bayY = q.y - q.ry * Math.sqrt(Math.max(0, 1 - (offset / q.rx) ** 2)),
      reach = Math.min(w * (dual ? 1.27 : 0.86), bay * 0.46);
    for (const s of [-1, 1]) {
      const leaf = id + (s === 1 ? "DoorR" : "DoorL"),
        pivot: V = [offset + s * reach, bayY, d.z(t)];
      const angle = 1.4 * d.extension,
        end: V = [pivot[0] - s * reach * Math.cos(angle), bayY - reach * Math.sin(angle), pivot[2]];
      a.add(
        leaf,
        "GearDoor",
        pivot,
        ["belly"],
        (m) => {
          m.beam("belly", pivot, end, 2.32 * n * r, 0.067 * r);
        },
        1,
      );
      a.joint(leaf, pivot, [0, 0, 1]);
    }
  }
  if (d.extension === 0) return;
  const z =
      anchor[2] -
      (steering && p.stance === "taildragger" ? -1 : 1) *
        (anchor[1] - r) *
        Math.tan((p.rake * Math.PI) / 180) *
        d.extension,
    bottom: V = [offset + (x - offset) * d.extension, anchor[1] + (r - anchor[1]) * d.extension, z];
  /** @param u - Fraction along the oleo. @returns Brake-side interpolant. */
  const along = (u: number): V => [
    anchor[0] + u * (bottom[0] - anchor[0]),
    anchor[1] + u * (bottom[1] - anchor[1]),
    anchor[2] + u * (z - anchor[2]),
  ];
  a.add(id, "LandingStrut", anchor, ["metal", "chrome"], (m) => {
    m.rod("metal", anchor, along(0.63), gauge * 1.25, m.level ? 6 : 12);
    m.rod("chrome", along(0.61), bottom, gauge, m.level ? 6 : 12);
  });
  a.joint(id, anchor, [1, 0, 0]);
  const brace: V = [offset * 0.9, anchor[1], anchor[2] + Math.min(p.length * 0.036, r * 1.8)];
  a.add(
    id + ".stay",
    "DragBrace",
    brace,
    ["metal"],
    (m) => {
      m.rod("metal", brace, along(0.62), gauge * 0.62);
    },
    1,
  );
  if (steering && p.landingLights) {
    const lamp = along(0.49);
    a.add(
      id + ".lamp",
      "TaxiLight",
      lamp,
      ["light", "dark"],
      (m) => {
        m.rod("dark", lamp, [lamp[0], lamp[1], lamp[2] + 2 * gauge], 1.3 * gauge, 12);
        disc(m, shaft(lamp, [0, 0, 1]), "light", 12, 2.02 * gauge, gauge);
      },
      1,
    );
  }
  const pitch = 2.26 * r;
  if (n > 1)
    a.box(id + ".truck", "WheelTruck", "metal", bottom, [
      0.74 * w,
      0.34 * r,
      pitch * (n - 1) + r * 0.25,
    ]);
  for (let i = 0; i < n; i++) {
    const axle = id + ".axle" + String(i),
      hub: V = [bottom[0], bottom[1], z + (i - (n - 1) / 2) * pitch],
      half = w * (dual ? 1.23 : 0.62);
    a.add(axle, "WheelAxle", hub, ["metal"], (m) => {
      m.rod("metal", [hub[0] - half, hub[1], hub[2]], [hub[0] + half, hub[1], hub[2]], r * 0.14);
    });
    for (const s of dual ? [-1, 1] : [0])
      wheel(
        a,
        axle + (s < 0 ? ".inner" : ".outer"),
        [hub[0] + s * side * w * 0.635, hub[1], hub[2]],
        r,
        w,
        s * side || side,
      );
  }
}

/** @param a - Resolved plan. @param sign - Lateral mirror.
 * A single envelope places two struts on the curved keel of each float
 * or the straight run of a tubular skid. A smooth bow lifts clear of the
 * support line at the forward end so the contact port remains amidships. */
function runner(a: Aircraft, sign: number) {
  const { p, d } = a,
    { floats, beam } = d,
    x = sign * (floats ? d.floatX : (p.width * p.skidTrack) / 200),
    length = (p.length * (floats ? p.floatLength : p.skidLength)) / 100,
    y = floats ? d.floatBottom + beam * 0.31 : (p.height * p.skidGauge) / 200,
    id = (floats ? "float" : "skid") + (sign < 0 ? "L" : "R");
  const centre: V = [x, y, 0];
  if (floats) {
    a.add(id, "Pontoon", centre, ["belly", "accent"], (m) => {
      const n = m.level === 0 ? 28 : m.level === 1 ? 16 : 8;
      /** @param u - Fraction aft to forward. @param v - Radial turn.
       * @returns A soft chine with a flat middle run and a tapered raised bow. */
      const pos = (u: number, v: number): V => {
        const t = v * turn,
          k = Math.max(0, (u - 0.62) / 0.38),
          stern = Math.max(0, (0.3 - u) / 0.3);
        const f = 1 - 0.91 * k * k - 0.64 * stern * stern;
        return [
          x + beam * 0.5 * f * Math.cos(t),
          y + beam * (0.31 * f * Math.sin(t) + p.floatBow * 0.01 * k * k),
          length * (u - 0.5),
        ];
      };
      m.grid("belly", m.level === 0 ? 20 : m.level === 1 ? 12 : 6, n, pos, (_, v) => [
        Math.cos(turn * v),
        Math.sin(turn * v),
        0,
      ]);
      for (const end of [0, 1]) {
        const c = pos(end, 0);
        for (let i = 0; i < n; i++)
          m.face(
            "accent",
            [0, 0, end * 2 - 1],
            [x, c[1], c[2]],
            pos(end, i / n),
            pos(end, (i + 1) / n),
          );
      }
    });
    a.collider(id, centre, [beam, 0.62 * beam, length * 0.83]);
    if (p.gear === "floats") a.joint(id, [x, 0, 0], [0, 1, 0], "support");
  } else {
    const back: V = [x, y, -length * 0.5],
      toe: V = [x, y, length * 0.35];
    a.add(id, "LandingSkid", centre, ["dark"], (m) => {
      m.rod("dark", back, toe, y, m.level ? 8 : 16);
      m.rod("dark", toe, [x, 4 * y, 0.5 * length], y, m.level ? 8 : 16);
    });
    a.collider(id, centre, [2 * y, 2 * y, length * 0.78]);
    a.joint(id, [x, 0, 0], [0, 1, 0], "support");
  }
  for (const s of [-1, 1]) {
    const z = s * length * 0.21,
      q = d.section(0.5 - z / p.length),
      foot: V = [x, y, z],
      top: V = [sign * q.rx * 0.53, q.y - 0.68 * q.ry, z];
    const brace = id + (s < 0 ? ".aft" : ".fore");
    a.add(brace, "LandingBrace", top, ["metal"], (m) => {
      m.rod("metal", top, foot, p.height * 0.018, m.level ? 6 : 12);
    });
    a.joint(brace, top, [1, 0, 0], "mount");
  }
}

/** @param a - Assembly with a fixed landing envelope. All support points
 * follow actual deployed hardware. A retracted leg cannot carry a load. */
export function gear(a: Aircraft) {
  const { p, d } = a;
  if (d.floats || p.gear === "skids") for (const side of [-1, 1]) runner(a, side);
  if (!d.wheels) return;
  const aft = p.stance === "taildragger",
    quad = p.stance === "quad",
    bicycle = p.stance === "bicycle";
  const track = d.floats ? d.floatX : (p.width * p.track) / 200;
  const main = aft
    ? Math.min(0.43, p.mainStation / 100)
    : Math.max(p.mainStation / 100, p.noseStation / 100 + 0.1);
  const forward = aft ? 1 - p.noseStation / 100 : p.noseStation / 100;
  if (quad)
    for (const s of [-1, 1]) leg(a, s < 0 ? "foreL" : "foreR", forward, s * track * 0.78, true);
  else leg(a, "steer", forward, 0, true);
  // A second lateral pair must leave room for two half-trucks and a
  // gap. Start the innermost wheels far enough apart to clear the centre.
  const gap = Math.max(0.34 * track, d.radius * p.tyreAspect * 0.06);
  for (let i = 0; i < (bicycle ? 1 : p.mainPairs); i++) {
    const spread = Math.max(track - (p.mainPairs - 1) * gap * 0.5, gap * 0.58) + i * gap;
    for (const s of bicycle ? [0] : [-1, 1])
      leg(a, "main" + (s < 0 ? "L" : s > 0 ? "R" : "C") + String(i), main, s * spread, false, i);
  }
}
