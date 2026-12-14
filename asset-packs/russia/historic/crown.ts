import type { Draft, V } from "@scenurgy/buildings-pack/houses/draft";
import { Elevation } from "../elevation";
import type { Historic } from "./parameters";
import { glazing } from "./joinery";
import { turned } from "./relief";

/** Tangent charts on the visible drum facets. Each pane keeps the same
 * address when one more band is inserted into the metal profile. */
export function cupola(
  d: Draft,
  p: Historic,
  i: number,
  width: number,
  top: number,
  detail: number,
) {
  const x = i % 2 ? -1 : 1,
    z = i > 1 ? -1 : 1,
    r = Math.min(p.radius, width * 0.22, p.depth * 0.21, p.bayWidth * 0.77),
    oriel = i === 0 && !p.eastBays && p.orielStart <= p.floors ? p.oriel : 0,
    a = x * (width / 2 - r * (1.04 - oriel * 0.87)),
    b = z * (p.depth / 2 - r * (1.04 - oriel * 0.87)),
    id = "house.t" + String(i),
    start = p.orielStart - 1,
    base = oriel ? p.plinth + (start ? p.groundHeight + (start - 1) * p.storeyHeight : 0) : top,
    drum = top + p.drum,
    n = d.level === 2 ? 8 : d.level ? 12 : 12 + detail * 4;
  d.group(id, "Oriel", [a, base, b], "main");
  turned(
    d,
    id,
    id + ".shell",
    "Drum",
    "wall",
    [a, base, b],
    [
      [0, r * 0.84],
      [0.25, r],
      [drum - base, r],
    ],
    n,
  );
  const band = (key: string, y: number, height: number) => {
    turned(
      d,
      id,
      id + key,
      "BeltCourse",
      "stone",
      [a, y, b],
      [
        [0, r],
        [height * 0.55, r * 1.09],
        [height, r * 1.095],
      ],
      n,
    );
  };
  band(".cap", drum - 0.21, 0.22);
  if (oriel) {
    for (let f = start; f < p.floors; f++) {
      const y = p.plinth + (f ? p.groundHeight + (f - 1) * p.storeyHeight : 0),
        h = f ? p.storeyHeight : p.groundHeight;
      band(".belt" + String(f), y + 0.05, 0.26);
      for (let k = 0; k < 3; k++) {
        const angle = (Math.PI * (k + 0.12)) / 4.48,
          nx = Math.sin(angle),
          nz = Math.cos(angle),
          e = new Elevation(d, angle, a * nx + b * nz + r),
          u = a * nz - b * nx,
          key = id + ".f" + String(f) + ".w" + String(k),
          w = r * 0.5,
          mid = y + h * 0.5;
        d.group(key, "Window", e.at(u, mid), id);
        e.box(
          key,
          key + ".seat",
          "RevealTrim",
          "stone",
          u,
          mid,
          -r * 0.104,
          w + 0.065,
          0.57 * h,
          0.21 * r,
        );
        const absent = d.random(key + ".loss") < p.missing;
        glazing(
          e,
          p,
          key,
          u,
          mid,
          0.021,
          0.006,
          w,
          h * 0.57,
          detail > 0 && d.level === 0,
          absent,
          !absent && d.random(key + ".break") < p.shattered,
        );
        e.box(
          key,
          key + ".sill",
          "WindowSill",
          "stone",
          u,
          mid - h * 0.285,
          0.02,
          w + 0.23,
          0.09,
          0.22,
        );
        if (d.level === 2) continue;
        for (const s of [-1, 1])
          e.box(
            key,
            key + ".jamb" + String(s),
            "WindowFrame",
            "light",
            u + s * w * 0.5,
            mid,
            0.016,
            0.087,
            h * 0.57,
            0.13,
          );
        e.box(key, key + ".top", "Lintel", "light", u, mid + h * 0.285, 0.04, w + 0.17, 0.11, 0.16);
        e.box(key, key + ".bar", "WindowFrame", "wood", u, mid + h * 0.115, 0.049, w, 0.054, 0.04);
      }
    }
  }
  const rise = p.dome,
    dome = id + ".dome";
  d.group(dome, "Cupola", [a, drum, b], id);
  const rings = d.level === 2 ? 3 : d.level ? 5 : 4 + detail * 3;
  const shape = Array.from({ length: rings + 1 }, (_, i) => {
    const t = i / rings;
    return [
      rise * t,
      r *
        (0.14 + 0.93 * ((1 - p.bulge) * (1 - t) * (1 - t) + p.bulge * Math.cos(t * Math.PI * 0.5))),
    ] as const;
  });
  turned(d, dome, dome + ".skin", "DomeGore", "roof", [a, drum, b], shape, n);
  if (!d.level && detail > 0) {
    // Seams run along sampled vertices to avoid sinking through a chord.
    const m = Math.min(n, p.ribs);
    for (let j = 0; j < m; j++) {
      const angle = (2 * Math.PI * Math.floor((j * n) / m)) / n;
      let last: V | undefined;
      for (const [y, q] of shape) {
        const at: V = [a + Math.cos(angle) * q, drum + y, b + Math.sin(angle) * q];
        if (last)
          d.beam(dome + ".rib" + String(j), "RoofRib", "metal", last, at, 0.034, 0.034, {
            parent: dome,
          });
        last = at;
      }
    }
  }
  const y = drum + rise;
  if (p.lantern) {
    turned(
      d,
      dome,
      dome + ".lantern",
      "Lantern",
      "metal",
      [a, y, b],
      [
        [0, r * 0.17],
        [p.lantern * 0.76, r * 0.14],
        [p.lantern * 0.82, r * 0.235],
        [p.lantern, r * 0.116],
      ],
      n,
    );
  }
  if (p.spire)
    turned(
      d,
      dome,
      dome + ".needle",
      "Finial",
      "metal",
      [a, y + p.lantern, b],
      [
        [0, r * 0.106],
        [p.spire * 0.2, r * 0.065],
        [p.spire, 0.015],
      ],
      n,
    );
}
