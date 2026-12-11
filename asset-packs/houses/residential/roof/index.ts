import type { Draft, Finish, V } from "../draft";
import type { House } from "../parameters";
import { slope, chimney, rows, type Plane } from "./slopes";
import { gable } from "./gable";
import { dormerCut } from "./dormer";

/** House vocabulary contributed by the construction pass, including detail-only parts. */
export const roofTypes = [
  "Roof",
  "RoofDeck",
  "RoofSlope",
  "RoofCourse",
  "RoofSeam",
  "RoofRidge",
  "HipRafter",
  "Fascia",
  "Bargeboard",
  "Cornice",
  "RafterTail",
  "Parapet",
  "Coping",
  "WallPlate",
  "Gable",
  "GableWall",
  "Clapboard",
  "Truss",
  "AtticWindow",
  "WindowGlass",
  "WindowFrame",
  "WindowSill",
  "Boarding",
  "Dormer",
  "DormerCheek",
  "Chimney",
  "ChimneyStack",
  "ChimneyCrown",
  "ChimneyPot",
  "ChimneyFlashing",
] as const;

/**
 * Append the requested roof in house coordinates. Width and depth are exterior spans in metres.
 * @param d - Caller-owned construction draft at the requested level.
 * @param p - Admitted house recipe. Style scores are independent and need not sum to one.
 */
export function roof(d: Draft, p: House): void {
  const base = p.plinth + p.floors * p.storeyHeight;
  d.group("roof", "Roof", [0, base, 0]);
  // Choose a topology only once. Independent material and section scores below can still
  // put a standing seam on a timber gable or a heavy wood cornice on a flat parapet.
  const modern = Math.max(p.modern, p.scifi, p.industrial * 0.85);
  const hip = Math.max(p.japanese, p.mediterranean, p.classical * 0.9);
  const steep = Math.max(p.medieval, p.gothic, p.russian * 0.75, p.alpine * 0.6);
  const pitched = Math.max(0.25, p.russian, p.alpine, steep);
  const form =
    p.roof !== "auto"
      ? p.roof
      : modern > Math.max(hip, pitched)
        ? "flat"
        : hip > pitched
          ? "hip"
          : "gable";
  const trim = modern > 0.5 ? "trim" : "beam";
  const x = p.width / 2 + p.overhang;
  const z = p.depth / 2 + p.overhang;
  if (form === "flat") {
    flat(d, p, x, z, base, trim);
    return;
  }

  // A unit pitch dial spans 30 degrees. Contemporary and low tile roofs lose up to six
  // degrees, steep timber and Gothic roofs gain up to twelve. Even the shallowest 13°
  // section has over one metre of headroom at the centre of the narrowest gable.
  const degrees = Math.max(13, 12 + 30 * p.pitch + 12 * steep - 6 * Math.max(modern, hip));
  const k = Math.tan((degrees * Math.PI) / 180);
  // A hip is the lower envelope of four planes. Offset each eave inward by the shorter
  // half-span until opposite faces meet. Collapse a ridge shorter than a 16 cm cap into
  // a pyramid, varying the two pitches slightly so there are no Float32 sliver faces.
  const hipped = form === "hip";
  const run = hipped ? Math.min(x, z) : x;
  const rise = run * k;
  const rx = hipped && x - run > 0.08 ? x - run : 0;
  const rz = hipped ? (z - run > 0.08 ? z - run : 0) : z;
  // Limit eave drop for top-storey openings. Extra rise under a deep projection becomes
  // a raised wall plate, never a reduction in the director's requested overhang.
  const eave = base + 0.075 - Math.min(0.18, p.overhang * k);
  const peak = eave + rise;
  const gauge = 0.145; // Vertical deck thickness. A common value closes all mitered joints.
  const parent = "roof";

  for (const side of [-1, 1] as const) {
    for (const end of [false, true]) {
      const label = end ? (side > 0 ? "front" : "back") : side > 0 ? "right" : "left";
      const id = "roof." + label;
      const radius = end ? z : x;
      const span = end ? x : z;
      const distance = end ? z - rz : x - rx;
      const wall = end && !hipped ? eave + p.overhang * k : eave + (p.overhang * rise) / distance;
      // End plates run through the corners. Return plates abut their 16 cm inner edges.
      const length = 2 * (span - p.overhang) - (end ? 0 : 0.32);
      const at = side * (radius - p.overhang - 0.08);
      d.box(
        id + ".plate",
        "WallPlate",
        wall - base > 0.25 ? "wall" : trim,
        end ? [0, (base + wall) / 2, at] : [at, (base + wall) / 2, 0],
        end ? [length, wall - base, 0.16] : [0.16, wall - base, length],
        { parent },
      );
      if (end && !hipped) {
        gable(d, p, id, side, wall, peak, trim, gauge);
        continue;
      }
      // u follows an eave, r is horizontal inward run, lift is a *vertical* offset.
      // Every cut (including the dormer) uses the same transform as its supporting face.
      const point = (u: number, r: number, lift = 0): V => {
        const y = eave + (r / distance) * rise + lift;
        const v = side * (radius - r);
        return end ? [u, y, v] : [v, y, u];
      };
      const facet: Plane = { id, span, top: end ? rx : rz, distance, point, gauge, rise, trim };
      // The shed faces +X. Keeping the stack opposite it avoids installation conflicts
      // independently of dormer size or house depth.
      slope(d, p, facet, !hipped && side > 0 ? dormerCut(p, facet, rows(facet)) : undefined);
      if (hipped && !end) {
        for (const edge of [-1, 1]) {
          d.beam(
            id + ".hip." + String(edge),
            "HipRafter",
            "roof",
            point(edge * span, 0, gauge),
            point(edge * rz, distance, gauge),
            0.16,
            0.2,
            { parent },
          );
        }
      }
    }
  }
  if (rx + rz > 0) {
    d.beam(
      "roof.ridge",
      "RoofRidge",
      "roof",
      [-rx, peak + gauge, -rz],
      [rx, peak + gauge, rz],
      0.18,
      0.24,
      { parent },
    );
  } else {
    d.box("roof.crown", "RoofRidge", "roof", [0, peak + gauge, 0], [0.23, 0.18, 0.23], { parent });
  }
  // At z=0 the negative X slope is visible beyond the ridge endpoint rx, even on a
  // very wide hip. Its local derivative also gives the flashing angle.
  const slopeX = rise / (x - rx);
  const stackX = rx + 0.31 * (x - rx);
  chimney(d, p, -stackX, 0, peak + gauge - (stackX - rx) * slopeX, slopeX);
}

/**
 * A shallow roof has a projecting deck and four independent parapets. Keeping the field
 * below the coping leaves a visible recess even when the finer metal joins are omitted.
 * @param d - Output draft.
 * @param p - Admitted recipe, including abandonment of the exposed metalwork.
 * @param x - Half-span including overhang on X, in metres.
 * @param z - Half-span including overhang on Z, in metres.
 * @param base - Supporting elevation in metres.
 * @param trim - Material selected for the recessed shadow line.
 */
function flat(d: Draft, p: House, x: number, z: number, base: number, trim: Finish): void {
  const options = { parent: "roof" };
  const deck = base + 0.2;
  const height = 0.32 + p.classical * 0.25 + p.scifi * 0.12;
  d.box("roof.deck", "RoofDeck", "roof", [0, base + 0.1, 0], [2 * x, 0.2, 2 * z], {
    ...options,
    solid: true,
  });
  for (const side of [-1, 1])
    for (const end of [true, false]) {
      const key = "roof." + (end ? "z" : "x") + String(side);
      // A ring is split between full-width front/back rails and shorter side returns.
      // Each layer computes its own corner cut so adjacent outward faces never coincide.
      /** @param name - Stable layer suffix. @param type - Local part vocabulary entry.
       * @param finish - Appearance role. @param low - Base elevation in metres.
       * @param h - Layer height. @param depth - Horizontal section depth.
       * @param outset - Projection beyond the nominal deck perimeter in metres. */
      function ring(
        name: string,
        type: string,
        finish: Finish,
        low: number,
        h: number,
        depth: number,
        outset: number,
      ): void {
        const length = 2 * ((end ? x : z) + outset - (end ? 0 : depth));
        const at = side * ((end ? z : x) + outset - depth / 2);
        const y = low + h / 2;
        d.box(
          key + "." + name,
          type,
          finish,
          end ? [0, y, at] : [at, y, 0],
          end ? [length, h, depth] : [depth, h, length],
          options,
        );
      }
      ring("wall", "Parapet", "wall", deck, height, 0.24, 0);
      ring("cap", "Coping", "metal", deck + height, 0.05, 0.3, 0.03);
      if (d.level < 2) ring("cornice", "Cornice", trim, base + 0.055, 0.14, 0.09, 0.014);
      if (d.level === 0)
        ring(
          "edge",
          "Fascia",
          p.scifi > 0.45 ? "accent" : "dark",
          base + 0.018,
          0.036,
          0.065,
          0.006,
        );
    }
  if (d.level === 0) {
    // Folded metal joints at roughly one-metre centres leave a service strip at the edge.
    const count = Math.ceil(2 * x);
    for (let i = 1; i < count; i++) {
      const id = "roof.seam." + String(i);
      d.box(
        id,
        "RoofSeam",
        d.random(id) < p.abandonment * 0.55 ? "worn" : "metal",
        [((2 * i) / count - 1) * (x - 0.3), deck + 0.016, 0],
        [0.045, 0.032, 2 * z - 0.6],
        options,
      );
    }
  }
  chimney(d, p, -x * 0.41, -z * 0.32, deck, 0);
}
