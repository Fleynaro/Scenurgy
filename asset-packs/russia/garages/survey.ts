import { Draft, type Finish } from "@scenurgy/buildings-pack/houses/draft";
import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { garagePlan, type Garage } from "./parameters";
import { gates } from "./gate";
import { crown } from "./roof";

/** @param d - Survey. @param p - Garage controls. @param id - Wall identity.
 * @param key - Owning bay. @param x - Centre of each physical cross wall.
 * @param side - Outward orientation; zero means a hidden party wall.
 * @param detail - Device allowance after distance culling. One structural
 * divider at a zero seam, two walls at a real gap. The backing plates remain
 * full-depth when the flutes drop out. */
function divider(
  d: Draft,
  p: Garage,
  id: string,
  key: string,
  x: number,
  side: number,
  detail: number,
) {
  const h = p.height - p.slab;
  d.box(id, "ExteriorWall", "wall", [x, p.slab + h / 2, 0], [p.gauge, h, p.depth], {
    parent: key,
    solid: true,
  });
  if (p.shell !== "steel" || !side || !detail) return;
  const n = Math.ceil(p.depth / p.sidePitch);
  for (let j = 0; j < n; j++) {
    d.box(
      id + ".rib" + String(j),
      "CladdingRib",
      "wall",
      [x + (side * p.gauge) / 2, p.slab + h / 2, p.depth * ((j + 0.5) / n - 0.5)],
      [0.032, h - 0.03, 0.038],
      { parent: id },
    );
  }
}

/** @param p - Decoded geometry. @param seed - Stable variation independent of LOD.
 * @param level - Native Near, Mid or Far. @param interactive - Include live gallery gates.
 * @param signal - Optional cancellation checked per bay. @param quality - Near relief only.
 * @returns Independent empty rooms with optional open portals and workshop lining. */
export function surveyGarages(
  p: Garage,
  seed: number,
  level: number,
  interactive = false,
  signal?: AbortSignal,
  quality: GalleryGeometryQuality = "standard",
): BuildingSurvey {
  signal?.throwIfAborted();
  if (![0, 1, 2].includes(level)) throw RangeError("Unsupported garage LOD");
  const d = new Draft(level, seed, interactive),
    plan = garagePlan(p);
  const entries: BuildingSurvey["entries"][number][] = [];
  const detail = level ? 0 : { eco: 0, standard: 1, high: 2, ultra: 3 }[quality];
  const h = p.height - p.slab,
    w = plan.bay,
    g = p.gauge;
  // One continuous foundation under a shared block avoids coincident edges.
  // Detached shells receive individual pads with a through gap between them.
  if (!p.seam)
    d.box("base", "Foundation", "stone", [0, p.slab / 2, 0], [plan.span, p.slab, p.depth], {
      solid: true,
    });
  for (const [i, { x, z }] of plan.entries.entries()) {
    signal?.throwIfAborted();
    const key = "bay" + String(i + 1);
    d.group(key, "GarageBay", [x, 0, 0], "building");
    const solid = { parent: key, solid: true };
    if (p.seam)
      d.box(key + ".base", "Foundation", "stone", [x, p.slab / 2, 0], [w, p.slab, p.depth], solid);
    const left = i === 0 || p.seam > 0,
      right = i === p.bays - 1 || p.seam > 0;
    if (left) divider(d, p, key + ".leftWall", key, x - (w - g) / 2, i === 0 ? -1 : 0, detail);
    divider(
      d,
      p,
      key + ".rightWall",
      key,
      x + (w - (right ? g : 0)) / 2,
      i === p.bays - 1 ? 1 : 0,
      detail,
    );
    const l = x - w / 2 + (left ? g : g / 2),
      r = x + w / 2 - (right ? g : g / 2);
    d.box(
      key + ".rear",
      "ExteriorWall",
      "wall",
      [(l + r) / 2, p.slab + h / 2, -z + g / 2],
      [r - l, h, g],
      solid,
    );
    const head = h - plan.gateHeight;
    d.box(
      key + ".lintel",
      "DoorLintel",
      "wall",
      [(l + r) / 2, p.height - head / 2, z - g / 2],
      [r - l, head, g],
      solid,
    );
    for (const s of [-1, 1]) {
      const id = key + (s < 0 ? ".westPier" : ".eastPier");
      const edge = s < 0 ? l : r,
        hinge = x + (s * plan.clear) / 2;
      d.box(
        id,
        "WallPier",
        "wall",
        [(edge + hinge) / 2, p.slab + plan.gateHeight / 2, z - g / 2],
        [Math.abs(edge - hinge), plan.gateHeight, g],
        solid,
      );
      if (level < 2)
        d.box(
          id + ".angle",
          "DoorJamb",
          "trim",
          [hinge + s * 0.031, p.slab + plan.gateHeight / 2, z],
          [0.059, plan.gateHeight, 0.04],
          { parent: id },
        );
    }
    const enamel: Finish =
      d.random(key + ".paint") < p.scatter
        ? d.random(key + ".lot2") < 0.5
          ? "tile"
          : "accent"
        : "panel";
    if (!p.interior || interactive) gates(d, p, plan, i, detail, enamel);
    if (p.interior) {
      entries.push({ id: key + ".threshold", position: [x, p.slab, z], yaw: 0 });
      // Low concrete kerbs stop at the portal. The kick rail takes its
      // colour from the replacement enamel of this particular workshop.
      for (const s of [-1, 1]) {
        const edge = s < 0 ? l : r;
        const id = key + ".lining" + String(s);
        d.box(
          id,
          "Skirting",
          "floor",
          [edge - s * 0.044, p.slab + 0.076, 0],
          [0.088, 0.152, p.depth - 2 * g],
          solid,
        );
        if (level < 2) {
          d.box(
            id + ".strip",
            "GateAngle",
            enamel,
            [edge - s * 0.012, p.slab + 0.68, 0],
            [0.024, 0.095, p.depth - 2 * g],
            { parent: key },
          );
          const count = level === 0 ? Math.ceil(p.depth / 1.6) : 2;
          for (let k = 0; k < count; k++) {
            const along = (p.depth - 2 * g) * ((k + 0.5) / count - 0.5);
            d.box(
              id + ".stud" + String(k),
              "VerticalStud",
              "trim",
              [edge - s * 0.035, p.slab + (h + 0.152) / 2, along],
              [0.07, h - 0.152, 0.058],
              { parent: key },
            );
          }
        }
      }
      d.box(
        key + ".bumper",
        "Skirting",
        "floor",
        [(l + r) / 2, p.slab + 0.105, -z + g + 0.075],
        [r - l - 0.18, 0.21, 0.15],
        solid,
      );
    }
    if (level < 2 && d.random(key + ".vent") < p.vents) {
      const v = p.height - head / 2,
        hh = Math.min(0.19, head * 0.8);
      d.box(key + ".vent", "VentGrille", "dark", [x, v, z + 0.011], [0.36, hh, 0.033], {
        parent: key,
      });
      if (detail)
        for (let j = 0; j < 4; j++) {
          d.box(
            key + ".slat" + String(j),
            "VentSlat",
            "metal",
            [x, v + hh * ((j + 0.5) / 4 - 0.5), z + 0.03],
            [0.34, hh * 0.145, 0.023],
            { parent: key + ".vent", rotateX: 0.31 },
          );
        }
    }
    crown(d, p, x, w, key, p.shell === "steel" ? enamel : "wall", detail);
  }
  return { d, entries, bearings: [], area: w * p.depth * p.bays };
}
