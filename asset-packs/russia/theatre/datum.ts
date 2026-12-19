import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Draft, V } from "@scenurgy/buildings-pack/houses/draft";
import type { Theatre } from "./parameters";

/** @param d - Native schedule and distance class. @param p - Resolved controls.
 * @param quality - Local inspection tier; signed editions retain Standard.
 * @returns Common metre datums. The street plane is z=0, its porch lies at +Z.
 * A paired shaft must leave a positive width beneath the lintel even when
 * the user shrinks the hall and increases support count in the same edit. */
export function datum(d: Draft, p: Theatre, quality: GalleryGeometryQuality) {
  const rank =
    d.level === 2
      ? -2
      : d.level === 1
        ? -1
        : ({ eco: 0, standard: 1, high: 2, ultra: 3 } as const)[quality];
  const base = p.plinth,
    top = base + p.height,
    wingTop = base + p.height * p.flank;
  const span = p.width * p.span,
    axes = Math.min(p.axes, Math.floor(span / 2.35) + 1),
    pitch = span / axes;
  const gap = (span - pitch * 0.65) / (axes - 1);
  const diameter = Math.min(p.shaft, gap * (p.pair === 2 ? 0.245 : 0.48), p.porch * 0.5);
  const landing = Math.min(p.baseHeight, p.height * 0.44);
  // A raised gallery must clear the door's actual height, lintel and deck.
  // Very low non-zero settings otherwise cross a swinging door halfway up.
  const clearStorey = Math.min(landing - 0.31, p.doorHeight) + 0.72;
  const lower = base + (p.spring ? Math.max(clearStorey, p.spring * p.height) : 0);
  const cap = base + p.rise * p.height;
  const band = Math.min(p.fascia, (cap - lower) * 0.34);
  const axis = (i: number) => gap * (i - (axes - 1) / 2);
  const offset = (u: number) => p.porch + p.bow * Math.max(0, 1 - ((2 * u) / span) ** 2);
  const arc = Math.min(p.fan * Math.max(0, top - cap - 0.35), 0.49 * span);
  // Store facade apertures at survey time. Their world sill centres
  // disambiguate recessed and projecting wings with identical normals.
  const openings: { at: V; yaw: number; w: number; h: number; entry?: string }[] = [];
  return {
    openings,
    p,
    d,
    rank,
    base,
    top,
    wingTop,
    span,
    axes,
    gap,
    diameter,
    lower,
    cap,
    band,
    landing,
    axis,
    offset,
    arc,
  };
}
export type Datum = ReturnType<typeof datum>;
