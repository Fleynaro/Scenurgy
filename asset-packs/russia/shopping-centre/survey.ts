import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { Draft } from "@scenurgy/buildings-pack/houses/draft";
import { Elevation } from "../elevation";
import type { ShoppingCentre as P } from "./parameters";
import { atrium } from "./atrium";
import { datum, flank, frontage } from "./wings";
import { roof } from "./roof";
import { delivery } from "./entry";

import { retailFloor, returns, type Volume } from "./interior";

/** @param p - Measured tenant and entry controls. @param seed - Addressed variation.
 * @param level - Distance tier. @param interactive - Retain entrance mechanisms.
 * @param signal - Worker cancellation, checked between volumes.
 * @param quality - Independent fitting detail.
 * @returns Closed core or physical retail floors with the same outer envelope. */
export function surveyShoppingCentre(
  p: P,
  seed: number,
  level: number,
  interactive = false,
  signal?: AbortSignal,
  quality: GalleryGeometryQuality = "standard",
): BuildingSurvey {
  if (!Number.isInteger(level) || level < 0 || level > 2)
    throw RangeError("Unknown shopping centre LOD");
  const detail = { eco: 0, standard: 1, high: 2, ultra: 3 }[quality];
  const d = new Draft(level, seed, interactive);
  const bearings: BuildingSurvey["bearings"][number][] = [];
  const x = ((p.leftBays - p.rightBays) * p.bay) / 2,
    back = -p.depth / 2,
    spring = p.depth / 2 + p.projection;
  let area = 0;
  function volume({ id, centre, width, front, levels }: Volume) {
    signal?.throwIfAborted();
    const top = datum(p, levels),
      z = (back + front) / 2,
      depth = front - back,
      h = top - p.plinth;
    d.group(id, "RetailVolume", [centre, 0, z], "building");
    d.box(
      id + ".base",
      "Foundation",
      "stone",
      [centre, p.plinth / 2, z],
      [width, p.plinth, depth],
      { parent: id, solid: true },
    );
    if (p.interior) retailFloor(d, p, { id, centre, width, front, levels });
    else
      d.box(
        id + ".core",
        "ExteriorWall",
        "wall",
        [centre, p.plinth + h / 2, z],
        [width, h, depth],
        {
          parent: id,
        },
      );
    if (!p.interior)
      bearings.push({ id, center: [centre, p.plinth + h / 2, z], size: [width, h, depth] });
    area += width * depth * levels;
    roof(d, p, id, centre, width, back, front, top, detail);
    const rear = new Elevation(d, Math.PI, -back + 0.31);
    rear.box(
      id,
      id + ".yard",
      "FacadePanel",
      "panel",
      -centre,
      p.plinth + h / 2,
      -0.16,
      width,
      h,
      0.32,
    );
    if (level < 2) {
      const n = Math.min(26, Math.max(2, Math.round(width / 4)));
      for (let i = 0; i < n; i++) {
        const u = -centre + width * ((i + 0.5) / n - 0.5);
        if (h > 5)
          rear.box(
            id,
            id + ".air" + String(i),
            "VentilationSlot",
            "trim",
            u,
            top - 0.82,
            0.054,
            Math.min(1.5, (width / n) * 0.65),
            0.41,
            0.11,
          );
        if (level === 0 && detail > 0)
          rear.box(
            id,
            id + ".seam" + String(i),
            "PanelJoint",
            "trim",
            u,
            p.plinth + h / 2,
            0.009,
            0.026,
            h,
            0.021,
          );
      }
    }
  }
  const inner = spring - Math.max(1.82, p.reveal + 0.85);
  volume({ id: "hall", centre: x, width: p.span, front: inner, levels: p.levels });
  const { entries } = atrium(d, p, x, inner, spring, detail);
  // A conservative envelope over each section of the real gallery. Avoid
  // a rectangular proxy across curved setbacks or over the public plaza.
  const chord = d.shapes.filter(
    (s) => s.type === "GallerySlab" && s.outward?.[1] === 1 && s.center[1] <= p.plinth + 0.001,
  );
  for (const slab of p.interior ? [] : chord) {
    const a = slab.points?.[2],
      b = slab.points?.[3];
    if (!a || !b) continue;
    const edge = Math.max(a[2], b[2]);
    bearings.push({
      id: "hall",
      center: [(a[0] + b[0]) / 2, datum(p, p.levels) / 2, (inner + edge) / 2],
      size: [Math.abs(a[0] - b[0]), datum(p, p.levels), edge - inner],
    });
  }
  // Connect both sides to the main occupied stock, maintaining at least
  // 6 m of usable depth even when an edited setback exceeds the hall.
  for (const s of [-1, 1]) {
    const west = s < 0,
      id = west ? "west" : "east",
      count = west ? p.leftBays : p.rightBays;
    const levels = Math.min(8, Math.max(1, p.levels + (west ? p.leftStep : p.rightStep)));
    const width = count * p.bay,
      u = x + (s * (p.span + width)) / 2;
    const z = p.depth / 2 - Math.min(p.depth - 6, west ? p.westRecess : p.eastRecess);
    if (count) {
      volume({ id, centre: u, width, front: z - 0.32, levels });
      if (p.interior) returns(d, p, x + (s * p.span) / 2, z - 0.32, inner, levels, s);
      if (levels > 1 && p.cantilever > 0) {
        const y = datum(p, 1),
          h = datum(p, levels) - y;
        d.box(
          id + ".overhang",
          "ExteriorWall",
          "wall",
          [u, y + h / 2, z - 0.32 + p.cantilever / 2],
          [width, h, p.cantilever],
          { parent: id, solid: true },
        );
        d.box(
          id + ".soffit",
          "Spandrel",
          "rail",
          [u, y - 0.055, z + p.cantilever / 2],
          [width, 0.11, p.cantilever],
          { parent: id },
        );
      }
      frontage(d, p, id, u, width, z, count, levels, detail);
    }
    const edge = count ? z - 0.32 : inner,
      half = count ? u + (s * width) / 2 : x + (s * p.span) / 2;
    if (!count) d.group("hall" + (west ? "W" : "E"), "EndWall", [half, 0, 0], "hall");
    flank(
      new Elevation(d, (s * Math.PI) / 2, s * half + 0.31),
      p,
      count ? id : "hall" + (west ? "W" : "E"),
      (-s * (edge + back)) / 2,
      edge - back,
      count ? levels : p.levels,
      detail,
    );
  }
  // Plan allocation is explicit: service doors occupy the central warehouse,
  // never continue across a setback or disappear into an adjacent tenant.
  delivery(new Elevation(d, Math.PI, -back + 0.31), p, "hall", -x, p.span, detail);
  return { d, bearings, area, entries };
}
