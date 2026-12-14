import type { Vec3 } from "@scenurgy/contracts";
import { across, add, front, mid, mul, sub, tau, up } from "../../shared/panel-writer";
import type { Box } from "../../shared/tie/construction";
import { unit, type Put } from "../../shared/tie/drawing";
import { stations, type BomberControls } from "./parameters";

/** @param a - Angle about the longitudinal +Z axis (radians).
 * @returns Unit radius of an axial section, not a light direction. */
const radial = (a: number): Vec3 => [Math.cos(a), Math.sin(a), 0];

/** Build the auxiliary end as a body of revolution with a physical setback,
 * not another canopy. The raised tabs straddle the recess; the end of that
 * recess is closed metal, never a lens. @param p - Bounded hull controls.
 * @param put - Shared TIE fabrication plan, one owner per visible element. */
function noseCap(p: BomberControls, put: Put) {
  const { q, pitch, cy, nose, shoulder } = stations(p),
    depth = nose - shoulder;
  const axis = (z: number): Vec3 => [pitch, cy, z];
  const bore = p.recess / 100;
  // The cap is a shallow quarter-ellipse. At normalised radius 1 the skin
  // meets the longitudinal barrel tangentially; stop at the recessed plate.
  const at = (r: number) => shoulder + depth * Math.sqrt(Math.max(0, 1 - r * r));
  const rim = at(bore),
    plate = axis(rim - 0.16);
  put("cap", "dome", "aux", axis(shoulder), "hull", (w) => {
    const steps = w.n(7, 4, 2),
      n = w.n(48, 32, 16);
    const point = (i: number, j: number) => {
      const t = (Math.acos(bore) * j) / steps;
      return add(axis(shoulder + depth * Math.sin(t)), mul(radial((tau * i) / n), q * Math.cos(t)));
    };
    const normal = (v: Vec3): Vec3 => [
      (v[0] - pitch) / (q * q),
      (v[1] - cy) / (q * q),
      (v[2] - shoulder) / (depth * depth),
    ];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < steps; j++) {
        const a = point(i, j);
        w.sheet(normal(a), a, point(i + 1, j), point(i + 1, j + 1), point(i, j + 1), normal);
      }
  });
  put("cap.well", "socket", "cap", plate, "joint", (w) => {
    const count = w.n(48, 32, 16);
    for (let i = 0; i < count; i++) {
      const a = mul(radial((tau * i) / count), q * bore),
        b = mul(radial((tau * (i + 1)) / count), q * bore);
      w.sheet(mul(a, -1), add(plate, a), add(axis(rim), a), add(axis(rim), b), add(plate, b));
    }
    w.ring(plate, across, up, q * bore, 0, count);
  });
  put(
    "cap.seal",
    "trim",
    "cap",
    axis(rim),
    "metal",
    (w) => {
      w.ring(axis(rim + 0.002), across, up, q * bore + 0.025, q * bore, w.n(48, 32, 16));
    },
    1,
  );
  // Each ribbed insert lives on the tangent plane at 77% radius. Its depth
  // follows the dome derivative; changing crown therefore tilts the insets
  // rather than letting one end cut through or float off the curved plating.
  for (let i = 0; i < p.vents; i++) {
    const a = (tau * i) / p.vents,
      ray = radial(a),
      lateral = radial(a + tau / 4),
      f = 0.77;
    const slope = (depth * f) / (q * Math.sqrt(1 - f * f));
    const tangent = unit(sub(ray, mul(front, slope))),
      normal = unit(add(front, mul(ray, slope)));
    const origin = add(axis(at(f)), mul(ray, q * f)),
      width = Math.min(q * 0.237, (q * 2.36) / p.vents);
    const run = 0.32 * q,
      id = "cap.grille" + String(i);
    const pos = (u: number, d: number) => add(origin, add(mul(tangent, u * run), mul(normal, d)));
    put(id, "vent", "cap", origin, "joint", (w) => {
      w.beam(pos(-0.5, -0.04), pos(0.5, -0.04), mul(lateral, width * 0.5), mul(normal, 0.054));
    });
    // Contacts are actual facets; the finish remains neutral when the rig moves.
    put(
      id + ".fins",
      "fin",
      id,
      origin,
      "edge",
      (w) => {
        for (let j = 0; j < p.blades; j++) {
          const u = (j + 0.5) / p.blades - 0.5,
            v = width * 0.455;
          const start = pos(u - 0.35 / p.blades, 0.016),
            end = pos(u + 0.35 / p.blades, 0.026);
          w.sheet(
            normal,
            add(start, mul(lateral, -v)),
            add(end, mul(lateral, -v)),
            add(end, mul(lateral, v)),
            add(start, mul(lateral, v)),
          );
        }
      },
      0,
    );
    put(
      id + ".shoe",
      "plate",
      id,
      pos(0.48, 0.022),
      "edge",
      (w) => {
        w.beam(pos(0.42, 0.009), pos(0.58, 0.009), mul(lateral, width * 0.57), mul(normal, 0.034));
      },
      1,
    );
  }
  if (p.clasps)
    for (const side of [-1, 1]) {
      const id = side < 0 ? "cap.left" : "cap.right",
        x = q * bore;
      const tab = (f: number, y = 0, z = 0.085): Vec3 => [pitch + side * (x + f), cy + y, rim + z];
      put(id, "latch", "cap", tab(0.09), "metal", (w) => {
        w.box(tab(0.138, 0, -0.018), [0.094, 0.306, 0.22]);
        for (const y of [-0.118, 0.118])
          w.beam(tab(0.16, y, 0.062), tab(-0.09, y, 0.105), mul(up, 0.052), mul(front, 0.068));
      });
      put(
        id + ".lip",
        "plate",
        id,
        tab(-0.05),
        "edge",
        (w) => {
          for (const y of [-0.118, 0.118]) w.box(tab(-0.054, y, 0.179), [0.08, 0.091, 0.018]);
        },
        1,
      );
    }
}

/** The crew tube is open at its forward rim. A solid end here would hide the
 * pilot seat or slice through the viewport. The rim contracts exactly to
 * the spherical skin and sets back farther near +Y to clear the moving lid.
 * @param aux - Which physical axis; only the secondary barrel has a dome.
 * @param put - Family drawing queue shared with the independent cockpit. */
function casing(p: BomberControls, put: Put, aux: boolean) {
  const { r, q, pitch, cy, shoulder, end } = stations(p);
  const radius = aux ? q : r,
    x = aux ? pitch : 0,
    id = aux ? "aux" : "sleeve";
  const centre = (z: number): Vec3 => [x, cy, z];
  const start = aux ? shoulder : -0.13;
  const at = (a: number, z: number, d = 0) => add(centre(z), mul(radial(a), radius + d));
  const aft = end + 0.34,
    close = end + (aux ? 0.137 : 0.115);
  put(id, "barrel", aux ? "bridge" : "pod", centre((start + aft) / 2), "hull", (w) => {
    const n = w.n(48, 32, 16);
    const rim = (a: number, inner: boolean) => {
      const t = Math.sin(a);
      const z = aux
        ? start
        : start - (p.hatch / 2 + 0.13) * Math.max(0, Math.min(1, (t - 0.66) / 0.18));
      return at(a, z, inner ? Math.sqrt(radius * radius - z * z) - radius - 0.012 : 0);
    };
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n,
        b = ((i + 1) * tau) / n;
      w.sheet(radial(a), rim(a, false), rim(b, false), at(b, aft), at(a, aft), (v) => [
        v[0] - x,
        v[1] - cy,
        0,
      ]);
      if (!aux) w.sheet(front, rim(a, false), rim(a, true), rim(b, true), rim(b, false));
    }
    // The coaming tapers to a shallow closed end. Leave the family aft
    // grille and twin indicator faces proud of it, never inside this barrel.
    w.tube(centre(aft), centre(close), radius, radius * 0.74, n, false);
    w.ring(centre(close), up, across, radius * 0.74, 0, n);
  });
  // A raised segmented shell with longitudinal panel seams. Near-only inset
  // ventilation panels use actual offsets from cylindrical coordinates.
  for (let i = 0; i < p.strips; i++) {
    const a = (tau * (i + 0.5)) / p.strips,
      ray = radial(a);
    const z = aux ? start - 0.042 : Math.sin(a) > 0.56 ? -0.99 : start - 0.085,
      b = aft + 0.23;
    const key = id + ".seam" + String(i);
    put(
      key,
      "seam",
      id,
      at(a, (z + b) / 2),
      "metal",
      (w) => {
        for (const offset of [-0.009, 0.009]) {
          const lo = a + offset - 0.004,
            hi = a + offset + 0.004;
          w.sheet(ray, at(lo, z, 0.003), at(hi, z, 0.003), at(hi, b, 0.003), at(lo, b, 0.003));
        }
      },
      1,
    );
    if (i % 2 === 0) {
      const c = at(a, b + (z - b) * 0.28, 0.015),
        u = radial(a + tau / 4);
      const width = (radius * 1.46) / p.strips;
      put(
        id + ".rib" + String(i),
        "plate",
        id,
        c,
        "edge",
        (w) => {
          w.beam(
            add(c, mul(front, -0.175)),
            add(c, mul(front, 0.175)),
            mul(u, width),
            mul(ray, 0.033),
            mul(u, width * 0.78),
            mul(ray, 0.033),
          );
        },
        1,
      );
      put(
        id + ".rib" + String(i) + ".vent",
        "vent",
        id + ".rib" + String(i),
        c,
        "joint",
        (w) => {
          for (let j = -2; j <= 2; j++) {
            const v = add(c, add(mul(front, j * 0.05), mul(ray, 0.035)));
            w.bar(add(v, mul(u, -width * 0.62)), add(v, mul(u, width * 0.62)), ray, 0.028, 0.011);
          }
        },
        0,
      );
    }
  }
  for (let i = 0; i < p.bands; i++) {
    // Reserve 0.9 m of clear roof for the dorsal hatch pivot. A second band
    // always lies inside the barrel, even on the shortest permitted hull.
    const z = aft + 0.072 + ((Math.min(-1.04, start - 0.23) - aft - 0.072) * i) / p.bands;
    put(
      id + ".hoop" + String(i),
      "collar",
      id,
      centre(z),
      "edge",
      (w) => {
        const n = w.n(32, 24, 16);
        w.tube(centre(z - 0.039), centre(z + 0.039), radius + 0.024, radius + 0.024, n, false);
        for (const k of [-1, 1])
          w.ring(
            centre(z + 0.039 * k),
            k > 0 ? across : up,
            k > 0 ? up : across,
            radius + 0.024,
            radius,
            n,
          );
      },
      i === 0 ? 2 : 0,
    );
  }
  // The long cap strips are clear of the open hinge. Their stepped cross
  // section gives the overhead view a real raised profile, not painted shade.
  const z0 = aft + 0.21,
    z1 = aux ? start - 0.1 : -0.99;
  for (const side of [-1, 1]) {
    const name = id + (side < 0 ? ".port" : ".starboard"),
      lateral = 0.285 * radius;
    const anchor: Vec3 = [x + side * lateral, cy + radius * 0.954, (z0 + z1) / 2];
    put(
      name,
      "plate",
      id,
      anchor,
      "edge",
      (w) => {
        const u = unit([side * 0.954, -0.285, 0]),
          normal = unit([side * 0.285, 0.954, 0]);
        w.beam(
          add(anchor, mul(front, (z0 - z1) / 2)),
          add(anchor, mul(front, (z1 - z0) / 2)),
          mul(u, 0.165),
          mul(normal, 0.043),
          mul(u, 0.122),
          mul(normal, 0.038),
        );
      },
      1,
    );
    put(
      name + ".lock",
      "trim",
      name,
      anchor,
      "metal",
      (w) => {
        for (let k = 0; k < 3; k++) {
          const y = cy + radius * 0.954 + 0.044;
          w.box([x + side * (lateral + 0.014), y, z1 - 0.068 - k * 0.075], [0.125, 0.047, 0.04]);
        }
      },
      0,
    );
  }
  if (!aux) return;
  const a = centre(end + 0.1);
  put("aux.end", "plate", "aux", a, "metal", (w) => {
    w.tube(centre(end + 0.14), centre(end + 0.072), q * 0.72, q * 0.63, w.n(36, 24, 12));
  });
  put("aux.service", "socket", "aux", a, "joint", (w) => {
    w.tube(centre(end + 0.072), centre(end + 0.03), q * 0.52, q * 0.48, w.n(36, 24, 12));
  });
  put(
    "aux.rim",
    "collar",
    "aux",
    centre(end + 0.025),
    "hull",
    (w) => {
      w.ring(centre(end + 0.025), up, across, q * 0.44, q * 0.35, w.n(32, 20, 12));
    },
    1,
  );
  put("aux.centre", "hub", "aux", centre(end + 0.017), "metal", (w) => {
    w.tube(centre(end + 0.03), centre(end), q * 0.31, q * 0.26, 8);
  });
}

/** Tie both casings with a service spine touching each skin along its
 * mid-line. @param put - Shared LOD and semantic occurrence sink. */
export function casings(p: BomberControls, put: Put) {
  const { r, q, pitch, cy, end, nose } = stations(p);
  const x = r + p.gap / 2,
    a = end + 0.44,
    b = 0.32,
    run = b - a,
    width = p.gap + 0.37;
  const centre: Vec3 = [x, cy, (a + b) / 2],
    root: Vec3 = [x, cy + 0.56, (a + b) / 2];
  put("bridge", "saddle", "pod", centre, "metal", (w) => {
    w.box(centre, [width, 1.26, run]);
  });
  put("bridge.plate", "plate", "bridge", root, "edge", (w) => {
    w.box(root, [width + 0.26, 0.39, run - 0.12]);
    w.box(add(root, [0, 0.218, 0]), [width - 0.096, 0.059, run - 0.18]);
  });
  for (let i = 0; i < p.spine; i++) {
    const at: Vec3 = [x, cy + 0.81, a + 0.31 + ((run - 0.62) * (i + 0.5)) / p.spine];
    put(
      "bridge.strip" + String(i),
      "rib",
      "bridge",
      at,
      "hull",
      (w) => {
        w.box(at, [width * 0.75, 0.093, 0.078]);
      },
      1,
    );
  }
  for (const k of [-1, 1]) {
    const id = "bridge.lug" + String(k + 1),
      v: Vec3 = [x + k * p.gap * 0.26, cy + 0.125, b + 0.085];
    put(id, "brace", "bridge", v, "hull", (w) => {
      w.box(v, [0.14, 0.42, 0.19]);
    });
    put(
      id + ".cap",
      "bolt",
      id,
      v,
      "joint",
      (w) => {
        for (const y of [-0.12, 0.12])
          w.tube(add(v, [0, y, 0.094]), add(v, [0, y, 0.136]), 0.047, 0.042, 8);
      },
      1,
    );
  }
  put("bridge.beam", "brace", "bridge", [x, cy - 0.42, b + 0.08], "edge", (w) => {
    w.box([x, cy - 0.42, b + 0.052], [width * 0.78, 0.2, 0.16]);
    w.box([x, cy - 0.28, b + 0.095], [p.gap * 0.52, 0.14, 0.16]);
  });
  put(
    "bridge.ribs",
    "vent",
    "bridge",
    [x, cy - 0.425, b + 0.14],
    "joint",
    (w) => {
      for (let k = -2; k <= 2; k++)
        w.box([x + k * width * 0.119, cy - 0.425, b + 0.143], [width * 0.056, 0.128, 0.027]);
    },
    1,
  );
  // A removable silver outer bezel sits on the common pressure seal. It
  // follows the pod's exact opening; no paint or ribs cross the optical path.
  const ring: Vec3 = [0, cy, Math.sqrt(r * r - p.port * p.port) + 0.055];
  put("window.guard", "trim", "window", ring, "hull", (w) => {
    w.ring(ring, across, up, p.port + 0.046, p.port - 0.012, w.n(48, 32, 16));
  });
  casing(p, put, false);
  casing(p, put, true);
  noseCap(p, put);
  if (p.chin) {
    const top: Vec3 = [pitch, cy - 0.82 * q, -0.62],
      foot: Vec3 = [pitch, cy - q - p.drop + 0.072, nose - 0.44];
    put("aux.chin", "brace", "aux", mid(top, foot), "edge", (w) => {
      w.beam(
        top,
        foot,
        mul(across, 0.214),
        mul(front, 0.352),
        mul(across, 0.148),
        mul(front, 0.223),
      );
    });
    put("aux.chin.shoe", "plate", "aux.chin", foot, "metal", (w) => {
      w.box(foot, [0.55, 0.144, 0.62]);
    });
    put(
      "aux.chin.lip",
      "vent",
      "aux.chin",
      foot,
      "joint",
      (w) => {
        for (let i = -3; i <= 3; i++)
          w.box(add(foot, [i * 0.056, -0.076, 0]), [0.026, 0.012, 0.45]);
      },
      1,
    );
  }
}

/** @param box - Contact model independent of tessellation. Never put the
 * rear proxy in the habitable part of the spherical module. Faceted,
 * inscribed rectangular bands separate the empty space between cylinders. */
export function casingContacts(p: BomberControls, box: Box) {
  const { r, q, pitch, cy, end, nose } = stations(p);
  box("bridge", "spine", [r + p.gap / 2, cy, (end + 0.76) / 2], [p.gap + 0.37, 1.26, -end - 0.12]);
  for (const aux of [false, true]) {
    const z = aux ? nose : -r + 0.02,
      radius = aux ? q : r,
      x = aux ? pitch : 0;
    for (let i = -2; i <= 2; i++) {
      const reach = Math.sqrt(1 - (i * 0.4) ** 2) * radius;
      box(
        aux ? "aux" : "sleeve",
        "contact" + String(i + 2),
        [x, cy + i * radius * 0.4, (end + z) / 2],
        [2 * reach, 0.4 * radius, z - end],
      );
    }
  }
  if (p.chin)
    box("aux.chin", "heel", [pitch, cy - q - p.drop / 2, nose - 0.44], [0.55, p.drop, 0.62]);
}
