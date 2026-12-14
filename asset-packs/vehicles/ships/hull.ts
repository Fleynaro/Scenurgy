import { mix } from "./layout";
import { sides, sideID, steps, tag, type Ship, type V, type Paint } from "./mesh";

type FloatPlan = Ship["d"]["floats"][number];
/** @param ship - Complete preflighted assembly. The right and left sides
 * share stations exactly; independently sampling the deck and shell creates
 * hairline background slits when approaching a strongly flared bow. */
export function hull(ship: Ship) {
  const { p, d } = ship;
  for (const f of d.floats) float(ship, f);
  // Catamarans and trimarans need material spanning the actual air gap. Use
  // end-clipped bridge plates, not an invisible mono-hull between their keels.
  ship.add(
    "deck",
    "WeatherDeck",
    [0, p.freeboard, 0],
    ["deck", ...(p.hulls === "mono" ? [] : ["hull" as const])],
    (m) => {
      const n = steps(m.level, 60, 30, 10),
        divided = p.hulls !== "mono";
      const edge = (i: number, s: number, h = 0): V => [
        s * d.edge(i / n),
        d.top(i / n) - h,
        d.z(i / n),
      ];
      for (let i = divided ? n / 10 : 0; i < (divided ? 0.9 * n : n); i++) {
        m.face("deck", [0, 1, 0], edge(i, -1), edge(i + 1, -1), edge(i + 1, 1), edge(i, 1));
        if (!divided) continue;
        const h = Math.min(p.freeboard * 0.28, p.beam * 0.025);
        m.face(
          "hull",
          [0, -1, 0],
          edge(i, -1, h),
          edge(i, 1, h),
          edge(i + 1, 1, h),
          edge(i + 1, -1, h),
        );
        for (const s of sides)
          m.face("hull", [s, 0, 0], edge(i, s), edge(i, s, h), edge(i + 1, s, h), edge(i + 1, s));
        for (const s of sides) {
          const end = s < 0 ? i : i + 1;
          if (end !== (s < 0 ? n / 10 : 0.9 * n)) continue;
          m.face("hull", [0, 0, s], edge(end, 1), edge(end, -1), edge(end, -1, h), edge(end, 1, h));
        }
      }
    },
  );
  // A static box compound is supported by the actual Havok adapter. Use a
  // shared flat top datum for adjoining stations: no threshold lip, gap or
  // fictitious object spanning an opening. The outer sheer is decorative.
  // Havok can miss a vertical ray that is tangent to *both* adjoining boxes.
  // Overlap each internal boundary by 20 mm on either side, safely above
  // Float32 rounding even at 420 m; recompute each width at the longer ends.
  const overlap = 0.02 / p.length;
  for (let i = 0; i < 16; i++) {
    const lo = Math.max(0.1, 0.1 + i * 0.05 - overlap),
      hi = Math.min(0.9, 0.1 + (i + 1) * 0.05 + overlap),
      width = 2 * Math.min(d.edge(lo), d.edge(hi));
    ship.solid(
      "deck",
      [0, p.freeboard - 0.06, d.z((lo + hi) / 2)],
      [width, 0.12, p.length * (hi - lo)],
    );
  }
  ship.ports.push({ id: "deck", kind: "deckSupport", axis: 0, at: [0, p.freeboard, 0] });
}
/** @param ship - Shared datum and stock. @param f - One independently closed keel.
 * The waterline is a mandatory station in the vertical direction. Neither
 * its paint threshold nor the sheer band can drift with tessellation. */
function float(ship: Ship, f: FloatPlan) {
  const { p, d } = ship,
    root = f.id;
  ship.add(root, "Hull", [f.x, 0, 0]);
  type Sample = (t: number, s: number) => V;
  const at =
    (v: number): Sample =>
    (t, s) =>
      d.skin(t, v < 0 ? v * p.draft : v * d.top(t), f, s);
  const low = p.bootTop / 100,
    high = 1 - p.stripe / 100;
  for (const s of sides) {
    const owner = root + "." + sideID(s);
    ship.add(owner, "Topsides", at((low + high) / 2)(0.5, s), ["hull"], (m) => {
      const n = steps(m.level, 60, 30, 10);
      for (let i = 0; i < n; i++)
        m.face(
          "hull",
          [s, 0, 0],
          at(low)(i / n, s),
          at(high)(i / n, s),
          at(high)((i + 1) / n, s),
          at(low)((i + 1) / n, s),
        );
    });
    // Keep the turn of bilge and the plank breaks independently addressable.
    // Remove vertical samples first: the lateral silhouette survives longer
    // than close-up highlights around a rounded keel.
    ship.add(owner + ".bottom", "Bilge", at(-0.5)(0.5, s), ["bottom"], (m) => {
      const n = steps(m.level, 60, 30, 10),
        q = steps(m.level, 8, 4, 2);
      for (let j = 0; j < q; j++) {
        const a = at(-j / q),
          b = at(-(j + 1) / q);
        for (let i = 0; i < n; i++)
          m.face(
            "bottom",
            [s, -0.05, 0],
            a(i / n, s),
            a((i + 1) / n, s),
            b((i + 1) / n, s),
            b(i / n, s),
          );
      }
    });
    const strip = (id: string, material: "stripe" | "band", v: number, w: number) => {
      if (w <= v) return;
      const a = at(v),
        b = at(w);
      ship.add(
        owner + id,
        material === "stripe" ? "SheerStripe" : "BootTop",
        a(0.5, s),
        [material],
        (m) => {
          const n = steps(m.level, 60, 30, 10);
          for (let i = 0; i < n; i++)
            m.face(
              material,
              [s, 0, 0],
              a(i / n, s),
              b(i / n, s),
              b((i + 1) / n, s),
              a((i + 1) / n, s),
            );
        },
      );
    };
    strip(".stripe", "stripe", high, 1);
    strip(".band", "band", 0, low);
    // Raised strakes trace the same analytical section. A rod on each small
    // interval would produce thousands of far-away triangles, so extrude only
    // a narrow three-sided brightwork ribbon, sharing a single optical owner.
    for (let j = 0; j < p.strakes; j++) {
      const v = mix(0.08, 0.98, (j + 1) / p.strakes),
        h = Math.min(0.025, 0.066 / p.strakes),
        reach = Math.min(0.07, f.width * 0.012);
      const edge = (t: number, dy: number): V => {
        const [x, y, z] = at(v + dy)(t, s);
        return [x + s * reach, y, z];
      };
      ship.add(
        owner + ".strake" + tag(j),
        "Strake",
        edge(0.5, 0),
        ["trim"],
        (m) => {
          const n = steps(m.level, 60, 30, 10);
          for (let i = 0; i < n; i++) {
            const a = i / n,
              b = (i + 1) / n;
            m.face("trim", [s, 0, 0], edge(a, -h), edge(b, -h), edge(b, 0), edge(a, 0));
            for (const dy of [0, -h])
              m.face(
                "trim",
                [0, dy < 0 ? -1 : 1, 0],
                at(v + dy)(a, s),
                at(v + dy)(b, s),
                edge(b, dy),
                edge(a, dy),
              );
          }
        },
        1,
      );
    }
    for (let j = 0; j < p.ribs; j++) {
      const t = 0.045 + (0.91 * (j + 0.5)) / p.ribs;
      ship.rod(
        owner + ".frame" + tag(j),
        "Frame",
        "spar",
        at(0.04)(t, s),
        at(1)(t, s),
        Math.min(0.15, p.freeboard * 0.03),
        0,
      );
    }
    deadlights(ship, owner, s, f);
  }
  ship.add(root + ".keel", "Keel", [f.x, -p.draft, 0], ["bottom"], (m) => {
    const n = steps(m.level, 60, 30, 10),
      a = at(-1);
    for (let i = 0; i < n; i++)
      m.face(
        "bottom",
        [0, -1, 0],
        a(i / n, -1),
        a(i / n, 1),
        a((i + 1) / n, 1),
        a((i + 1) / n, -1),
      );
  });
  for (const end of sides) {
    const t = end < 0 ? 0 : 1;
    ship.add(
      root + (end < 0 ? ".aft" : ".fore"),
      end < 0 ? "Transom" : "Stem",
      [f.x, 0, d.z(t) * f.run],
      [
        "bottom",
        "hull",
        ...(low ? ["band" as const] : []),
        ...(high < 1 ? ["stripe" as const] : []),
      ],
      (m) => {
        const q = steps(m.level, 8, 4, 2);
        const cap = (paint: Paint, v: number, w: number) => {
          if (w <= v) return;
          m.face(paint, [0, 0, end], at(v)(t, -1), at(v)(t, 1), at(w)(t, 1), at(w)(t, -1));
        };
        for (let j = 0; j < q; j++) cap("bottom", -1 + j / q, -1 + (j + 1) / q);
        cap("band", 0, low);
        cap("hull", low, high);
        cap("stripe", high, 1);
      },
    );
  }
  if (p.hulls !== "mono") {
    // End caps remain visible beyond the central bridge plate. The small
    // vertical step avoids coplanar overlap with the deck's top material.
    ship.add(root + ".cap", "WeatherDeck", [f.x, p.freeboard, 0], ["deck"], (m) => {
      const n = steps(m.level, 60, 30, 10);
      const cap = (t: number, s: number): V => {
        const [x, y, z] = at(1)(t, s);
        return [x, y - 0.012, z];
      };
      for (let i = 0; i < n; i++)
        m.face(
          "deck",
          [0, 1, 0],
          cap(i / n, -1),
          cap(i / n, 1),
          cap((i + 1) / n, 1),
          cap((i + 1) / n, -1),
        );
    });
  }
}
/** @param ship - Vessel. @param owner - Side identifier. @param s - Side sign.
 * @param f - Float. Blank deadlights follow the sloped shell. The brass rim
 * and the dark insert have separate optical stock, not holes through steel. */
function deadlights(ship: Ship, owner: string, s: number, f: FloatPlan) {
  const { p, d } = ship;
  if (p.hulls !== "mono" && s * f.x <= 0) return;
  for (let row = 0; row < p.portRows; row++)
    for (let i = 0; i < p.portholes; i++) {
      const t = 0.17 + (0.64 * (i + 0.5)) / p.portholes,
        v = 0.18 + (0.58 * (row + 0.5)) / p.portRows,
        centre = d.skin(t, v * p.freeboard, f, s),
        pitch = Math.min(
          (0.58 * p.freeboard) / p.portRows,
          (0.64 * f.run * p.length) / p.portholes,
        ),
        r = (pitch * p.portSize) / 200,
        id = owner + ".light" + tag(row) + "x" + tag(i);
      ship.add(
        id,
        "Deadlight",
        centre,
        ["deadlight", "trim"],
        (m) => {
          const round = p.portShape === "round",
            n = round ? steps(m.level, 10, 6, 4) : 4;
          const point = (j: number, q: number): V => {
            const a = ((j + (round ? 0 : 0.5)) * 2 * Math.PI) / n,
              dz = r * q * Math.cos(a) * (round ? 1 : 1.4),
              dy = r * q * Math.sin(a) * (p.portShape === "slot" ? 0.65 : round ? 1 : 1.4);
            const [x, y, z] = d.skin(t + dz / (f.run * p.length), v * p.freeboard + dy, f, s);
            return [x + s * Math.max(0.012, f.width * 0.0015), y, z];
          };
          for (let j = 0; j < n; j++) {
            m.face("deadlight", [s, 0, 0], point(0, 0), point(j, 0.82), point(j + 1, 0.82));
            m.face(
              "trim",
              [s, 0, 0],
              point(j, 0.82),
              point(j, 1),
              point(j + 1, 1),
              point(j + 1, 0.82),
            );
          }
        },
        1,
      );
    }
}
