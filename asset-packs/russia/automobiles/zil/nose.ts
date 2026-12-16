import { type Truck, type V } from "@scenurgy/vehicles-pack/trucks/coachbuilder";
import { sides, type Plan } from "./plan";
import { press, turns } from "./press";
import { slopingBonnet, sweptWing } from "./sloping";

/** Build a tapered, rounded bonnet on straight longitudinal dies. Two sides
 * of the same blank meet the cowl and mask; the top radius is tangential at
 * the shoulder. The side cheeks remain in place when opening the engine bay.
 * @param t - Owning truck. @param a - Cab stations and bonnet measurements. */
function bonnet(t: Truck, a: Plan) {
  const { p, deck, cowl, head, mask, cap, square } = a;
  const length = -0.218 - cowl;
  const at = (u: number) => ({
    z: -0.218 - u * length,
    w: mask + (cap - mask) * u,
    h: head + u * 0.059,
  });
  const depth = square ? 0.113 : 0.163;
  t.add("cab.hood", "Bonnet", [0, head + 0.059, cowl], ["cab"], (m) => {
    const n = turns(m) / 4;
    const point = (u: number, s: number, j: number): V => {
      const { w, h, z } = at(u);
      const angle = (j * Math.PI) / (2 * n),
        r = square ? 0.04 : depth * 0.93;
      return [s * (w - r + Math.sin(angle) * r), h - r + Math.cos(angle) * r, z];
    };
    const normal = (s: number, j: number): V => [
      s * Math.sin((j * Math.PI) / (2 * n)),
      Math.cos((j * Math.PI) / (2 * n)),
      0.059 / length,
    ];
    for (const { s } of sides) {
      for (let j = -1; j <= n; j++) {
        const edge = (u: number, i: number): V =>
          i < 0
            ? [0, at(u).h, at(u).z]
            : i > n
              ? [s * at(u).w, at(u).h - depth, at(u).z]
              : point(u, s, i);
        const A = edge(0, j),
          B = edge(0, j + 1),
          C = edge(1, j + 1),
          D = edge(1, j);
        const from = normal(s, Math.max(0, j)),
          to = normal(s, Math.min(n, j + 1));
        m.face("cab", from, A, B, C, D, (v) => (v === A || v === D ? from : to));
        m.face("cab", [-from[0], -from[1], -from[2]], A, B, C, D);
        for (const u of [0, 1])
          m.face(
            "cab",
            [0, 0, u ? -1 : 1],
            [0, at(u).h - depth, at(u).z],
            edge(u, j),
            edge(u, j + 1),
          );
      }
    }
  });
  // The leading edge rolls down into the mask; its pivot and paint stay
  // with the lid instead of leaving a detached strip in service poses.
  t.add("cab.hood.roll", "Bonnet", [0, head - depth / 2, -0.15], ["cab"], (m) => {
    press(
      m,
      "cab",
      [0, head - depth / 2, -0.151],
      [2 * mask, depth, 0.163],
      depth * 0.48,
      2,
      depth * 0.427,
    );
  });
  for (const { s, name } of sides) {
    const id = "cab." + name + ".bonnetSide";
    const z = cowl + length / 2;
    t.add(id, "CabPanel", [s * mask, deck + 0.16, z], ["cab"], (m) => {
      const low = deck - 0.22;
      const corners = (u: number, inset: number) => {
        const { w, h, z } = at(u);
        const x = s * (w - inset);
        return { hi: [x, h - depth - 0.005, z] as V, lo: [x, low, z] as V };
      };
      const f = corners(0, 0),
        b = corners(1, 0),
        fi = corners(0, 0.036),
        bi = corners(1, 0.036);
      m.face("cab", [s, 0, 0], f.lo, b.lo, b.hi, f.hi);
      m.face("cab", [-s, 0, 0], fi.lo, bi.lo, bi.hi, fi.hi);
      m.face("cab", [0, 1, 0], f.hi, b.hi, bi.hi, fi.hi);
    });
    if (p.vents)
      t.add(
        id + ".louvres",
        "HoodVent",
        [s * cap, deck + 0.248, z],
        ["void", "cab"],
        (m) => {
          if (p.vents <= 5) {
            // Long horizontal pressed gills toward the scuttle, including
            // the early three-slot tooling. Both lips share the hood taper.
            for (let i = 0; i < p.vents; i++) {
              const P = at(0.59),
                Q = at(0.894),
                drop = depth + 0.061 + i * 0.042;
              for (const lip of [false, true]) {
                const point = (v: typeof P): V => [
                  s * (v.w + (lip ? 0.013 : 0.006)),
                  v.h - drop + (lip ? 0.012 : 0),
                  v.z,
                ];
                m.beam(
                  lip ? "cab" : "void",
                  point(P),
                  point(Q),
                  lip ? 0.025 : 0.016,
                  lip ? 0.016 : 0.019,
                );
              }
            }
            return;
          }
          const spacing = Math.min(0.049, (0.43 * length) / p.vents);
          for (let i = 0; i < p.vents; i++) {
            const q = at(0.87 - (i * spacing) / length);
            const h = q.h - depth - 0.132;
            m.box("void", [s * (q.w + 0.004), h, q.z], [0.012, 0.173, 0.48 * spacing]);
            m.beam(
              "cab",
              [s * (q.w + 0.017), h - 0.086, q.z + 0.007],
              [s * (q.w + 0.017), h + 0.086, q.z + 0.007],
              0.012,
              0.012,
            );
          }
        },
        1,
      );
    t.box(
      id + ".catch",
      "BonnetLatch",
      "gunmetal",
      [s * (mask * 0.82 + cap * 0.18 + 0.013), head - depth + 0.006, at(0.18).z],
      [0.038, 0.091, 0.039],
      1,
    );
  }
  if (p.stripe)
    for (const { s, name } of sides)
      t.add("cab.hood." + name + "Flash", "Pinstripe", [s * 0.31, head, cowl], ["white"], (m) => {
        m.beam(
          "white",
          [s * 0.315, head + 0.002, -0.22],
          [s * 0.315, head + 0.061, cowl],
          0.128,
          0.004,
        );
      });
}

/** Keep the arch outside the wheel even at maximum spring compression.
 * The early return meets the step; a flat wing has a pressed horizontal
 * ledge over a circular cutout. A skirt occupies only the metal above that
 * cutout; the visible wheels are never painted onto a solid rectangle.
 * @param t - Shared truck. @param a - Axle and body coordinates. */
function wings(t: Truck, a: Plan) {
  const { p, front, deck, mask, cap } = a,
    r = p.radius,
    R = r + 0.109;
  const flat = p.wings === "flat",
    old = p.wings === "separate",
    outer = p.width / 2 + 0.014;
  for (const { s, name } of sides) {
    const root = "cab." + name + ".wing";
    if (a.swept) sweptWing(t, a, s, name);
    else
      t.add(root, "Fender", [s * outer, deck, -front], ["cab"], (m) => {
        const n = turns(m) / 2;
        const inner = (z: number) =>
          s * (mask + (cap - mask) * Math.min(1, (-z - 0.216) / (-a.cowl - 0.216)) - 0.014);
        const cheek = (q: number) => {
          const z = -front + R * Math.cos(q),
            low = r + R * Math.sin(q);
          const y = flat
            ? deck + 0.07
            : old
              ? low + 0.071
              : Math.max(low + 0.14, deck + 0.054 + 0.143 * Math.cos(q));
          return { z, y, low };
        };
        const profile = (q: number): V[] => {
          const { z, y, low } = cheek(q);
          return [
            [inner(z), y + (flat || old ? 0 : 0.073), z],
            [s * (outer - 0.052), y, z],
            [s * (outer - 0.012), y - 0.012, z],
            [s * outer, y - 0.04, z],
            [s * outer, low, z],
            [s * (outer - 0.028), low, z],
            [s * (outer - 0.028), y - 0.048, z],
            [inner(z), y - 0.048, z],
          ];
        };
        let previous = profile(0);
        for (let i = 1; i <= n; i++) {
          const angle = ((i - 0.5) * Math.PI) / n;
          const current = profile((i * Math.PI) / n);
          for (let j = 0; j < 7; j++) {
            const v = previous[j],
              w = previous[j + 1],
              x = current[j + 1],
              y = current[j];
            if (!v || !w || !x || !y) throw Error("Broken wing section");
            const factor = j === 0 ? 0 : j === 1 ? 0.36 : j === 2 ? 0.85 : 1;
            const hint: V =
              j >= 4
                ? j === 5
                  ? [-s, 0, 0]
                  : [0, -Math.sin(angle), -Math.cos(angle)]
                : [s * factor, 1 - factor, old ? Math.cos(angle) * (1 - factor) : 0];
            m.face("cab", hint, v, w, x, y);
          }
          previous = current;
        }
        const frontZ = -front + R;
        if (!old) {
          const end = flat ? -0.249 : -0.162;
          const w = outer - mask + 0.017;
          const top = cheek(0).y;
          const low = Math.max(r, deck - 0.464);
          press(
            m,
            "cab",
            [s * (outer - w * 0.5), (top + low) / 2, (frontZ + end) / 2],
            [w, top - low, Math.abs(end - frontZ) + 0.03],
            flat ? 0.047 : 0.129,
            2,
            flat ? 0.024 : 0.097,
          );
          if (!flat) {
            // Close the shoulder out to the round wing on the wide mask.
            press(
              m,
              "cab",
              [s * (mask + w * 0.45), top + 0.026, (frontZ + end) * 0.5 - 0.062],
              [w * 0.96, 0.21, Math.abs(end - frontZ) + 0.108],
              0.089,
              2,
              0.067,
            );
          }
        }
      });
    // Step and anti-slip grooves run under both door leaves on a crew cab.
    const start = -front - R - 0.012,
      end = a.rear + 0.018,
      z = (start + end) / 2;
    t.add(
      "cab." + name + ".board",
      "CabStep",
      [s * (outer - 0.14), deck - 0.408, z],
      ["gear", "frame", "rubber"],
      (m) => {
        const y = deck - 0.408;
        m.box("gear", [s * (outer - 0.19), y, z], [0.382, 0.074, start - end]);
        for (const q of [-1, 1])
          m.box(
            "frame",
            [s * 0.915, y + 0.142, z + q * (start - end) * 0.32],
            [0.094, 0.29, 0.074],
          );
        if (!m.level)
          for (let k = 0; k < 5; k++)
            m.box(
              "rubber",
              [s * (outer - 0.045 - 0.053 * k), y + 0.04, z],
              [0.019, 0.009, start - end - 0.06],
            );
      },
    );
  }
}

/** @param t - Truck. @param a - Survey. The service bay is real, not a
 * closed cube: filter, manifolds, battery and radiator sit below the lid. */
function power(t: Truck, a: Plan) {
  const { p, cowl, deck, head } = a;
  const z = (cowl - 0.27) / 2,
    y = deck + 0.068;
  t.box("cab.motor", "Motor", "gear", [0, y, z], [0.389, 0.3, 0.72], 1);
  t.box("cab.motor.pan", "Panel", "frame", [0, deck - 0.032, z], [0.94, 0.061, -cowl - 0.29], 1);
  t.box("cab.motor.cooler", "Cooler", "gunmetal", [0, y, -0.307], [0.808, 0.415, 0.076], 1);
  t.add(
    "cab.motor.filter",
    "AirIntake",
    [0, head - 0.103, z],
    ["black", "chrome"],
    (m) => {
      m.rod("black", [0, head - 0.208, z], [0, head - 0.067, z], 0.176, turns(m), true, true);
      m.rod("chrome", [0, head - 0.066, z], [0, head - 0.057, z], 0.021, 8);
    },
    1,
  );
  for (const { s, name } of sides)
    t.add(
      "cab.motor." + name,
      "Casting",
      [s * 0.234, y, z],
      ["steel", "gear", "black"],
      (m) => {
        const count = p.engine === "V8" ? 4 : 6;
        if (s > 0 || p.engine === "V8")
          press(
            m,
            "steel",
            [s * (p.engine === "V8" ? 0.201 : 0.022), y + 0.188, z],
            [0.151, 0.071, 0.703],
            0.032,
            1,
          );
        for (let i = 0; i < count; i++) {
          const axis = z + (i / (count - 1) - 0.5) * 0.6;
          m.rod("gear", [s * 0.159, y + 0.11, axis], [s * 0.308, y, axis], 0.026, 8);
        }
        m.rod("steel", [s * 0.302, y, z - 0.35], [s * 0.302, y, z + 0.35], 0.028);
        m.rod("black", [s * 0.302, y, z + 0.35], [s * 0.28, y + 0.091, -0.343], 0.026);
      },
      0,
    );
  t.box(
    "cab.motor.battery",
    "BatteryBox",
    "black",
    [-0.38, y + 0.074, cowl + 0.208],
    [0.18, 0.223, 0.26],
    1,
  );
  if (p.engine === "diesel")
    t.box(
      "cab.motor.turbo",
      "AirIntake",
      "steel",
      [0.382, y + 0.075, cowl + 0.183],
      [0.16, 0.2, 0.225],
      1,
    );
}

export function nose(t: Truck, a: Plan) {
  if (a.rolled) slopingBonnet(t, a);
  else bonnet(t, a);
  wings(t, a);
  power(t, a);
}
