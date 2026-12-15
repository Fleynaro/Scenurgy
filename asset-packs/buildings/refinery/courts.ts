import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Draft } from "../houses/draft";
import { pipe } from "../industrial/roundStock";
import { column } from "./drums";
import { lowTerrace } from "./communications";
import type { Refinery, RefineryChild } from "./parameters";

/** @param d - Site draft. @param p - Decoded stock brief.
 * @param lot - Entire scenic row. @param span - Clear bridge width.
 * A repeated transverse bent carries all lines together. Both portal feet
 * stand outside the lower band; the tall silhouettes get their own bays. */
export function bridge(d: Draft, p: Refinery, lot: RefineryChild, span: number) {
  const { x, z, width } = lot;
  const id = lot.id + ".bridge",
    opts = { parent: id };
  const run = width - 1,
    low = x - run / 2,
    h = p.rackHeight,
    step = span / p.pipeCount;
  const r = Math.min(0.25, step * 0.38),
    side = span / 2;
  const count = Math.max(2, Math.ceil(run / 11));
  d.group(id, "PipeRack", [x, 0, z], lot.id);
  for (let i = 0; i <= count; i++) {
    const at = low + (i * run) / count;
    const key = id + ".b" + String(i);
    for (const s of [-1, 1]) {
      const u = z + s * side;
      d.box(key + ".post" + String(s), "PipeBent", "panel", [at, h / 2, u], [0.24, h, 0.24], opts);
      if (!d.level) {
        d.box(
          key + ".foot" + String(s),
          "Foundation",
          "stone",
          [at, 0.25, u],
          [0.63, 0.5, 0.63],
          opts,
        );
        if (p.braces)
          d.beam(
            key + ".knee" + String(s),
            "KneeBrace",
            "metal",
            [at, h - 1.7, u],
            [at, h - 0.21, z + s * side * 0.32],
            0.17,
            0.16,
            opts,
          );
      }
      if (i < count && d.level < 2 && p.braces)
        d.beam(
          key + ".brace" + String(s),
          "TowerBrace",
          "metal",
          [at, i % 2 ? h - 0.32 : 0.42, u],
          [at + run / count, i % 2 ? 0.42 : h - 0.32, u],
          0.16,
          0.17,
          opts,
        );
    }
    if (d.level !== 2 && p.secondaryLines > 0)
      d.box(
        key + ".lowerSeat",
        "PipeShoe",
        "panel",
        [at, h * 0.5 - 0.11, z],
        [i === 0 || i === count ? 0.74 : 0.26, 0.22, span + 0.19],
        opts,
      );
    d.box(key + ".header", "PipeShoe", "panel", [at, h - 0.16, z], [0.35, 0.32, span + 0.35], opts);
  }
  lowTerrace(d, p, lot, id, span);
  if (d.level === 2) {
    // Preserve the principal silhouette in a single stock strip. It is
    // the same tray rail as Near; no new speculative batch owner at Far.
    d.box(id + ".tray", "PipeRun", "metal", [x, h + r, z], [run, 2 * r, span], opts);
    return;
  }
  d.box(id + ".tray", "PipeRun", "metal", [x, h - 0.19, z - side], [run, 0.3, 0.19], opts);
  // The lower tray fits inside the existing bents. It stays clear of
  // upper knees even on the shortest rack, and ends one bay foot short
  // of the vertical returns. Mid keeps cheap strips, Far only the skyline.
  if (p.secondaryLines > 0) {
    const pitch = Math.min(0.54, (0.69 * span) / p.secondaryLines);
    const radius = Math.min(0.159, pitch * 0.37);
    for (let j = 0; j < p.secondaryLines; j++) {
      const line = ".secondary" + String(j);
      const offset = z + (j + 0.5 - p.secondaryLines * 0.5) * pitch;
      const paint = j % 3 === 1 ? "panel" : "metal";
      if (d.level === 1)
        d.box(
          id + line,
          "PipeRun",
          paint,
          [x, h * 0.5 + radius, offset],
          [run - 0.62, 2 * radius, 2 * radius],
          opts,
        );
      else pipe(d, id, line, paint, [low + 0.31, h * 0.5 + radius, offset], run - 0.62, radius, 0);
    }
  }
  for (let i = 0; i < p.pipeCount; i++) {
    const key = ".line" + String(i),
      axis = z + (i + 0.5) * step - side;
    const paint = i % 4 === 0 ? "trim" : i % 4 === 2 ? "panel" : "metal";
    pipe(d, id, key, paint, [low, h + r, axis], run, r, 0);
    if (!d.level) {
      for (let j = 1; j < count; j += 2)
        pipe(
          d,
          id,
          key + ".joint" + String(j),
          "accent",
          [low + (j * run) / count - 0.066, h + r, axis],
          0.132,
          r * 1.17,
          0,
        );
      // Short downward returns break the skyline at the rack ends, but
      // deliberately do not encode a working process or connectivity model.
      const end = i % 2 ? low : low + run;
      pipe(d, id, key + ".end", paint, [end, 0, axis], h + r, r, 1);
    }
  }
}

/** @param d - Schedule. @param p - Admitted appearance.
 * @param c - A single framed module. @param parent - Containing row.
 * Offset upper boxes leave light through the open steelwork. A sparse
 * row still has a rhythm of legs rather than a single implausible span. */
function frame(d: Draft, p: Refinery, c: RefineryChild, parent: string) {
  const { id, width, x, z, depth } = c;
  const h = 6.2 + p.framing * (7 + 10 * d.random(id + ".frame"));
  const run = width - 1,
    half = depth * 0.4,
    opts = { parent: id };
  const bays = Math.ceil(run / 11);
  d.group(id, "ServiceTower", [x, 0, z], parent);
  for (let i = 0; i <= bays; i++) {
    const line = x - run / 2 + (i * run) / bays;
    for (const sign of [-1, 1]) {
      const at = z + sign * half;
      const key = id + ".leg" + String(i) + "." + String(sign);
      d.box(key, "TowerLeg", "panel", [line, h / 2, at], [0.24, h, 0.24], opts);
      if (!d.level && p.braces && i < bays)
        d.beam(
          key + ".sway",
          "TowerBrace",
          "metal",
          [line, 0.08, at],
          [line + run / bays, h - 0.22, at],
          0.15,
          0.15,
          opts,
        );
    }
  }
  d.box(
    id + ".deck",
    "TowerFloor",
    "panel",
    [x, h - 0.17, z],
    [run + 0.4, 0.34, 2 * half + 0.36],
    opts,
  );
  // Set the main hood and a smaller return on a common outline. A zero
  // variety dial restores a straight, unbroken roof. Random addresses
  // depend on the bay, not the tank count or the viewing tier.
  const mix = p.hoodVariation;
  const side = d.random(id + ".side") < 0.5 ? -1 : 1;
  const spare = run * mix * (0.13 + 0.34 * d.random(id + ".notch"));
  const hoodWidth = run * 0.8 - spare;
  const axis = x - (side * spare) / 2;
  const crown = Math.min(4, h * 0.22) * (1 - mix * 0.39 * d.random(id + ".crown"));
  const returnWidth = spare - 0.29;
  const returnX = x + side * (0.4 * run - returnWidth / 2);
  const returnH = crown * (0.36 + d.random(id + ".return") * 0.44);
  const coat = d.random(id + ".coat") < mix * 0.66 ? "metal" : "trim";
  d.box(
    id + ".hood",
    "CladdingPanel",
    coat,
    [axis, h + crown / 2, z],
    [hoodWidth, crown, 1.64 * half],
    opts,
  );
  if (returnWidth > 1.4)
    d.box(
      id + ".return",
      "CladdingPanel",
      "panel",
      [returnX, h + returnH / 2, z + side * half * 0.21],
      [returnWidth, returnH, half * 1.03],
      opts,
    );
  if (d.level === 2) return;
  for (const sign of [-1, 1])
    d.box(
      id + ".band" + String(sign),
      "CladdingPanel",
      coat === "metal" ? "panel" : "metal",
      [axis, h + 0.6 * crown, z + sign * 0.82 * half],
      [hoodWidth, 0.42 * crown, 0.075],
      opts,
    );
  d.box(
    id + ".mid",
    "TowerFloor",
    "panel",
    [x, h * 0.47, z],
    [run + 0.3, 0.24, 2 * half + 0.28],
    opts,
  );
  if (d.level) return;
  // Guardwork is seated on the supported, open middle deck. Posts
  // remain cheap and addressable; longer runs add supports, not meshes.
  const front = z + half - 0.27,
    foot = h * 0.47 + 0.12;
  const stem = id + ".walk";
  d.box(stem + ".rail", "Handrail", "accent", [x, foot + 0.96, front], [run, 0.067, 0.067], opts);
  const feet = Math.ceil(run / 3.6);
  for (let i = 0; i <= feet; i++)
    d.box(
      stem + ".post" + String(i),
      "GuardPost",
      "rail",
      [x + run * (i / feet - 0.5), foot + 0.48, front],
      [0.062, 0.96, 0.062],
      opts,
    );
  if (returnWidth > 1.4) {
    // Add longitudinal seams to the smaller hood, not speculative clutter
    // placed on the larger one. The ridges terminate inside its roof.
    for (const s of [-1, 1])
      d.box(
        id + ".ridge" + String(s),
        "CladdingPanel",
        "metal",
        [returnX, h + returnH + 0.045, z + (side * 0.21 + s * 0.25) * half],
        [returnWidth - 0.3, 0.09, 0.105],
        opts,
      );
  }
  const n = Math.max(2, Math.ceil(hoodWidth / 3.6));
  for (let i = 0; i < n; i++) {
    const rib = axis + hoodWidth * ((i + 0.5) / n - 0.5);
    d.box(
      id + ".rib" + String(i),
      "Column",
      "rail",
      [rib, h + crown * 0.5, z + 0.82 * half + 0.06],
      [0.13, crown, 0.13],
      opts,
    );
  }
  // A separate suspended tray under the frame should visibly sit on
  // cross members. Clamps and pipes cost nothing beyond the Near pass.
  for (const sign of [-1, 1])
    pipe(
      d,
      id,
      ".low" + String(sign),
      "metal",
      [x - run / 2, h * 0.47 + 0.39, z + sign * half * 0.45],
      run,
      0.27,
      0,
    );
}

/** @param d - Requested projection. @param p - Site controls.
 * @param c - Pre-reserved row. Its three depth bands never cross a road
 * or borrow space from the next row. Local variation addresses stay
 * stable even when the storage yard is rearranged.
 * @param quality - Meridian density on close-ups. */
export function processCourt(
  d: Draft,
  p: Refinery,
  c: RefineryChild,
  quality: GalleryGeometryQuality,
) {
  d.group(c.id, "IndustrialHall", [c.x, 0, c.z], "building");
  const span = Math.min(c.depth * 0.24, p.rackWidth),
    band = (c.depth - span - 1.2) / 2;
  const step = c.width / p.columns;
  bridge(d, p, c, span);
  for (let i = 0; i < p.columns; i++) {
    const x = c.x + (i + 0.5 - p.columns / 2) * step;
    const z = (band + span) / 2 + 0.45;
    const cell = { ...c, width: step, depth: band, x };
    column(d, p, { ...cell, id: c.id + ".tower" + String(i), z: c.z - z }, c.id, quality);
    frame(d, p, { ...cell, id: c.id + ".frame" + String(i), z: c.z + z }, c.id);
  }
}
