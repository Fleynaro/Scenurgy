import type { Vec3 } from "@scenurgy/contracts";
import { arc, block, mapProfile, medallion, slab, turned } from "../../../shared/profiles";
import { dressCasing } from "./trim";
import { ornamentSeat, workshop } from "../workshop";

/** Static set dressing. The contours are a visual study of a silhouette,
 * not a mechanism. Every projecting form is closed, including the end of
 * the ribbed relief. The small deck lights are just material swatches. */
export const display = workshop(
  "station",
  "Broadside · armoured display",
  "Rounded industrial silhouette on a stepped, illuminated plinth.",
  {
    breadth: [3.46, 2.8, 4.4, 0.02, "Casing breadth (m)"],
    crownHeight: [4.71, 4.31, 5.41, 0.01, "Outer crown height (m)"],
    face: [2.72, 1.8, 3.55, 0.01, "Crown overhang (m)"],
    border: [0.46, 0.33, 0.57, 0.01, "Outer border depth (m)"],
    layers: [3, 2, 4, 1, "Recessed fascias"],
    ribs: [9, 3, 14, 1, "Inset grille ribs"],
    trim: [true, "Raised top fins"],
    baseLength: [10.8, 9.8, 11.6, 0.1, "Deck plinth length (m)"],
    corner: [0.7, 0.12, 0.92, 0.01, "Foot corner cut"],
    panel: [true, "Enamel side inserts"],
    markers: [9, 0, 16, 1, "White skirt marks per side"],
    wash: [true, "Perimeter light strips"],
    vent: [true, "Spiral case relief"],
    grooves: [6, 3, 10, 1, "Relief grooves"],
  },
  {
    enamel: 0x40434a,
    steel: 0x69686b,
    lip: 0x98938c,
    shadow: 0x151721,
    dull: 0x2c2c33,
    brass: 0x786152,
    lamp: 0xffefdb,
    glass: 0xb2c93b,
  },
  [
    ["Graphite crown", "Stepped layers, inlaid side discs and cool silver trim.", {}],
    [
      "Ribbed oxblood",
      "Tall warm casing with additional grille work.",
      {
        layers: 4,
        breadth: 3.92,
        crownHeight: 5.19,
        face: 3.28,
        ribs: 14,
        enamel: 0x773c35,
        steel: 0x73615b,
        markers: 14,
        lip: 0xb29567,
        grooves: 9,
      },
    ],
    [
      "Ceramic arch",
      "Pale two-layer shroud with minimal insets and square base.",
      {
        crownHeight: 4.43,
        layers: 2,
        ribs: 5,
        trim: false,
        panel: false,
        corner: 0.17,
        vent: false,
        enamel: 0x8eabb4,
        steel: 0xb9c7c5,
        lamp: 0x80d7ef,
        markers: 3,
        wear: 0.24,
      },
    ],
  ],
  (d, p) => {
    const b = p.breadth / 2,
      h = p.crownHeight,
      edge = p.baseLength / 2;
    // Keep the steel and paint registration exact: stacked silhouettes share
    // identical angular stations; a small inset does not need a full arch budget.
    const sweep = d.samples(24, 36, 64),
      rim = d.samples(24, 64, 128),
      button = d.samples(24, 36, 56);
    const slabFoot = (l: number, y: number, dy: number, w: number) =>
      block(0.17, y, 0, l, dy, w, p.corner);
    d.group("foot", "plinth");
    // The dark wide shoe touches the floor; every visible step above it has
    // its own trim and optical part, not a separate renderer draw.
    d.add("foot.sole", "foot", "shadow", slabFoot(p.baseLength, 0.115, 0.23, 2 * b + 1.61), {
      solid: true,
      foot: [0.17, 0, 301],
    });
    d.add("foot.band", "edge", "steel", slabFoot(p.baseLength - 0.12, 0.265, 0.07, 2 * b + 1.52));
    d.add("foot.step", "pad", "dull", slabFoot(p.baseLength - 0.35, 0.359, 0.13, 2 * b + 1.34), {
      solid: true,
    });
    d.add("foot.stage", "plinth", "enamel", slabFoot(7.91, 0.581, 0.32, 2 * b + 0.95), {
      solid: true,
    });
    d.add("foot.plinth", "base", "shadow", slabFoot(7.34, 0.92, 0.41, 2 * b + 0.57), {
      solid: true,
    });
    for (const s of [-1, 1]) {
      const sign = String(s),
        z = s * (b + 0.66);
      d.add(
        "foot.apron" + sign,
        "panel",
        "steel",
        slab(
          [
            [-3.72, 0.351],
            [3.71, 0.351],
            [3.09, 0.773],
            [-3.12, 0.773],
          ],
          z - 0.083,
          z + 0.083,
        ),
      );
      d.add(
        "foot.recess" + sign,
        "inset",
        "shadow",
        slab(
          [
            [-3.43, 0.401],
            [3.42, 0.401],
            [2.98, 0.702],
            [-2.99, 0.702],
          ],
          z - 0.091,
          z + 0.091,
        ),
      );
      if (p.wash)
        d.add(
          "foot.strip" + sign,
          "light",
          "lamp",
          block(0, 0.422, z + s * 0.098, 5.57, 0.037, 0.02),
        );
      for (let j = 0; j < p.markers; j++) {
        const x = ((j + 0.5) / p.markers - 0.5) * 5.3;
        d.add(
          "foot.marker" + sign + "x" + String(j),
          "marker",
          "lip",
          block(x, 0.58, z + s * 0.098, 0.12, 0.108, 0.02, 0.16),
          { last: 1 },
        );
      }
    }
    for (const end of [-1, 1]) {
      const x = 0.17 + end * (edge - 0.86);
      d.add(
        "foot.toe" + String(end),
        "pad",
        "steel",
        block(x, 0.56, 0, 0.87, 0.31, b * 1.13, 0.5),
        { solid: true },
      );
      d.add(
        "foot.toeTrim" + String(end),
        "inlay",
        "dull",
        block(x, 0.712, 0, 0.64, 0.09, b * 0.93, 0.45),
        { last: 1 },
      );
    }
    // Outer elbow and lower lip meet on the same analytic tangent. A quarter
    // ellipse rather than a stack of boxes preserves the broad curved crown.
    const cx = 1.59,
      cy = 1.89,
      rx = 2.24,
      ry = h - cy;
    d.group("hood", "cover", [cx, cy, 0]);
    for (let i = 0; i < p.layers; i++) {
      const a = i / Math.max(1, p.layers - 1);
      const sx = rx - 0.62 * a,
        sy = ry - 0.69 * a,
        dx = p.border * (1 - 0.19 * a),
        j = String(i),
        side = b * (1 - 0.74 * a),
        inset = 1 - dx / sy,
        front = -p.face - 0.49 * a;
      const finish = i === 0 ? "enamel" : i % 2 === 0 ? "steel" : "dull";
      d.add(
        "hood.curve" + j,
        "cover",
        finish,
        arc("front", [cx, cy], [sx, sy], [0, Math.PI / 2], inset, -side, side, sweep),
        { solid: i === 0 },
      );
      d.add(
        "hood.brow" + j,
        "crest",
        finish,
        slab(
          [
            [front, cy + sy - dx],
            [cx, cy + sy - dx],
            [cx, cy + sy],
            [front + dx * 1.34, cy + sy],
          ],
          -side,
          side,
        ),
        { solid: i === 0 },
      );
      d.add(
        "hood.tail" + j,
        "panel",
        finish,
        block(
          cx + (sx * (1 + inset)) / 2,
          (cy + 0.78) / 2,
          0,
          sx * (1 - inset),
          cy - 0.78,
          2 * side,
        ),
        { solid: i === 0 },
      );
      if (i === 0) {
        for (const s of [-1, 1]) {
          const z = s * side;
          d.add(
            "hood.hem" + String(s),
            "edge",
            "lip",
            arc("front", [cx, cy], [sx, sy], [0, Math.PI / 2], 0.979, z - 0.018, z + 0.018, sweep),
            { last: 1 },
          );
          d.add(
            "hood.ledge" + String(s),
            "edge",
            "steel",
            block((cx + front + dx) / 2, cy + sy - 0.03, z, cx - front - dx, 0.06, 0.035),
            { last: 1 },
          );
        }
      }
    }
    if (p.trim) {
      for (const s of [-1, 1]) {
        const z = s * b * 0.57;
        d.add(
          "hood.ridge" + String(s),
          "ridge",
          "dull",
          slab(
            [
              [-0.51, h - 0.005],
              [2.08, h - 0.005],
              [1.8, h + 0.26],
              [-0.12, h + 0.26],
            ],
            z - 0.143,
            z + 0.143,
          ),
        );
        for (let j = 0; j < 6; j++)
          d.add(
            "hood.batten" + String(s) + "x" + String(j),
            "rib",
            "steel",
            block(0.12 + j * 0.23, h + 0.267, z, 0.11, 0.047, 0.308),
            { last: 0 },
          );
      }
    }
    // A blind, rounded side relief and two concentric dark enamel rings.
    // The slit between the fascia and the body is a real shadow gap.
    const ring = 1.29;
    d.add("hood.spine", "base", "dull", block(0.37, 2.3, 0, 5.04, 2.39, 2 * b - 0.44, 0.34), {
      solid: true,
    });
    for (const s of [-1, 1]) {
      const id = s > 0 ? "near" : "far",
        side = s * (b - 0.18);
      d.group(id, "panel", [0, 2.33, side]);
      d.add(
        id + ".border",
        "ring",
        "steel",
        medallion(-0.24, 2.33, ring * 1.57, ring, side, side + s * 0.16, rim),
        { solid: true },
      );
      d.add(
        id + ".recess",
        "inset",
        "shadow",
        medallion(-0.24, 2.33, ring * 1.49, ring * 0.925, side + s * 0.155, side + s * 0.201, rim),
      );
      d.add(
        id + ".colonnade",
        "rib",
        "dull",
        arc(
          "front",
          [-0.24, 2.33],
          [ring * 1.34, ring * 0.835],
          [0, Math.PI],
          0.85,
          side + s * 0.195,
          side + s * 0.279,
          d.samples(24, 36, 64),
        ),
      );
      for (let j = 0; j < p.ribs; j++) {
        const angle = ((j + 0.5) * Math.PI) / p.ribs;
        d.add(
          id + ".rib" + String(j),
          "rib",
          "steel",
          arc(
            "front",
            [-0.24, 2.33],
            [ring * 1.33, ring * 0.821],
            [angle - 0.027, angle + 0.027],
            0.89,
            side + s * 0.278,
            side + s * 0.308,
            4,
          ),
          { last: 1 },
        );
      }
      for (const [k, x, y, r] of [
        [0, -1.52, 2.49, 0.28],
        [1, 0.86, 2.91, 0.32],
        [2, 1.62, 1.57, 0.181],
      ] as const) {
        d.add(
          id + ".boss" + String(k),
          "boss",
          "brass",
          medallion(x, y, r, r, side + s * 0.201, side + s * 0.36, button),
        );
        d.add(
          id + ".plug" + String(k),
          "inset",
          "shadow",
          medallion(x, y, r * 0.7, r * 0.7, side + s * 0.36, side + s * 0.392, button),
          { last: 1 },
        );
      }
      d.add(
        id + ".chevron",
        "stripe",
        "steel",
        slab(
          [
            [-1.58, 2.39],
            [0.9, 2.82],
            [0.86, 2.94],
            [-1.56, 2.52],
          ],
          side + s * 0.295,
          side + s * 0.31,
        ),
      );
      d.add(
        id + ".brace",
        "stripe",
        "steel",
        slab(
          [
            [0.8, 2.9],
            [1.56, 1.5],
            [1.71, 1.53],
            [0.94, 2.99],
          ],
          side + s * 0.296,
          side + s * 0.312,
        ),
      );
      if (p.panel) {
        d.add(
          id + ".trim",
          "inset",
          "enamel",
          block(0.08, 1.69, side + s * 0.283, 1.26, 0.65, 0.2, 0.13),
        );
        for (let j = 0; j < 3; j++)
          d.add(
            id + ".pip" + String(j),
            "marker",
            "glass",
            block(-0.2 + j * 0.26, 1.79, side + s * 0.405, 0.186, 0.16, 0.058, 0.1),
            { last: 1 },
          );
      }
    }
    // Horizontal stepped forms read as one dark display silhouette in the long
    // perspective. Its front is deliberately capped with a solid polygon.
    d.group("relief", "relief", [-3, 2.48, 0]);
    const rail = (
      x: number,
      y: number,
      z: number,
      length: number,
      r: number,
      n = d.samples(20, 48, 96),
    ) =>
      mapProfile(
        turned(
          [
            [-length / 2, r, r],
            [length / 2, r, r],
          ],
          n,
        ),
        ([a, t, u]) => [x + t, y + a, z + u],
      );
    d.add("relief.case", "case", "steel", rail(-3.38, 2.46, 0, 3.15, 0.508), { solid: true });
    d.add("relief.root", "inset", "dull", rail(-2.32, 2.46, 0, 0.89, 0.714), { solid: true });
    d.add("relief.rim", "edge", "dull", rail(-4.89, 2.46, 0, 0.51, 0.56), { solid: true });
    d.add("relief.tip", "end", "enamel", rail(-5.2, 2.46, 0, 0.14, 0.49), { solid: true });
    d.add("relief.border", "edge", "lip", rail(-4.783, 2.46, 0, 0.04, 0.57), { last: 1 });
    if (p.vent)
      for (let i = 0; i < p.grooves; i++) {
        const shift = (2 * Math.PI * i) / p.grooves;
        // A closed strip follows the decorative helical scoring on the casing.
        // Uniform stations let far geometry discard three in four rings.
        const intervals = d.samples(12, 20, 32);
        const rows = Array.from({ length: intervals + 1 }, (_, k) => {
          const a = shift + (1.47 * k) / intervals;
          return [
            [-0.081, 0.493],
            [0.081, 0.493],
            [0.081, 0.538],
            [-0.081, 0.538],
          ].map(
            ([v = 0, r = 0]): Vec3 => [
              -4.68 + ((k * 12) / intervals) * 0.164,
              2.46 + r * Math.cos(a + v),
              r * Math.sin(a + v),
            ],
          );
        });
        d.add("relief.line" + String(i), "coil", "shadow", { rows, bend: true }, { last: 1 });
      }
    d.add("relief.fin", "ridge", "dull", block(-3.53, 3.439, 0, 4.67, 0.154, 0.16, 0.27), {
      solid: true,
    });
    d.add("relief.badge", "cap", "steel", block(-5.66, 3.442, 0, 0.61, 0.21, 0.22, 0.25));
    // A separate end bracket remains at a stable point while the crown varies.
    // The strip at the ceiling is optional and does not have to be baked in.
    const [sx, sy] = ornamentSeat;
    d.add("hood.boss", "boss", "steel", block(sx - 0.55, sy, 0, 1.1, 0.98, 1.68, 0.16), {
      solid: true,
    });
    d.add("hood.catch", "edge", "brass", block(sx - 0.12, sy, 0, 0.11, 1.06, 1.75), { last: 1 });
    if (d.detailed) dressCasing(d, p, ring, cx, cy, rx, ry);
    d.seat();
  },
);
