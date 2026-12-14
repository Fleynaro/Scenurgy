import { curveSamples } from "../fabrication/curves";
import { PanelWriter, type Panel, type V } from "../fabrication/panels";
import type { ProviderBudget, GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { layout } from "./layout";
import type { ShipParameters } from "./parameters";
import type { Component } from "./catalog";
import type { Paint } from "./materials";

export type { V, Paint };
export type Pen = PanelWriter<Paint>;
/** Each half has a named address. Never derive identity from draw order. */
export const sides = [-1, 1] as const;
/** @param sign - Port -1 or starboard +1. @returns Semantic suffix. */
export const sideID = (sign: number) => (sign < 0 ? "port" : "starboard");
/** @param i - Ordered instance within a component. @returns Stable ordinal. */
export const tag = (i: number) => String(i);
/** @param m - Active representation. @returns Common longitudinal
 * stations for planking, deck landings and trim. Multiples of ten retain
 * the exact bridge deck joins at one tenth and nine tenths of the hull. */
export const hullStations = (m: Pen) => curveSamples(m, [40, 60, 80, 100], [20, 30, 40, 50], 10);
/** @param lod - Requested level. @param near - Inspection count.
 * @param mid - Medium count. @param far - Horizon count.
 * @returns Only one tessellation count; no hidden near sampling for coarse builds. */
export const steps = (lod: number, near: number, mid: number, far: number) =>
  lod === 0 ? near : lod === 1 ? mid : far;
/** @param a - First endpoint. @param b - Last endpoint. @returns Stock centre. */
export const middle = (a: V, b: V): V => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

/** A worker-local set of fabrication declarations. Only the receiver owns
 * these closures; saved recipes contain the complete numeric pins and poses. */
export class Ship {
  /** Ordered semantic components relative to "vessel". */
  readonly parts: Panel<Paint>[] = [];
  /** Static proxy boxes; unlike render surfaces these never vary by LOD. */
  readonly solids: { id: string; at: V; size: V }[] = [];
  /** Interface normals: toward the room on entry and upward for support. */
  readonly ports: {
    id: string;
    at: V;
    axis: -1 | 0 | 1;
    kind: "entry" | "deckSupport" | "mooring";
  }[] = [];
  /** Shared analytic stations. */
  readonly d: ReturnType<typeof layout>;
  /** @param p - Validated assignment. @param seed - Independent keyed cargo variation. */
  constructor(
    readonly p: ShipParameters,
    readonly seed: number,
  ) {
    this.d = layout(p);
  }
  /** @param id - Stable path. @param type - Catalog component. @param at - Asset datum in metres.
   * @param paints - All possible surfaces. @param draw - Deterministic count/emit function.
   * @param last - Coarsest visible representation. Groups have no draw and use -1. */
  add(
    id: string,
    type: Component,
    at: V,
    paints: readonly Paint[] = [],
    draw: (m: Pen) => void = () => {},
    last = paints.length ? 2 : -1,
  ) {
    this.parts.push({ id, type, at, paints, draw, last });
  }
  /** @param id - Semantic owner. @param type - Stock type. @param paint - Finish.
   * @param at - Centre. @param size - Positive full extents. @param last - Coarsest visible LOD. */
  box(id: string, type: Component, paint: Paint, at: V, size: V, last = 2) {
    this.add(
      id,
      type,
      at,
      [paint],
      (m) => {
        m.box(paint, at, size);
      },
      last,
    );
  }
  /** @param id - Semantic owner. @param type - Stock type. @param paint - Finish.
   * @param a - First end. @param b - Last end. @param radius - Metres.
   * @param last - Last visible level. Small wires do not need round end caps at distance. */
  rod(id: string, type: Component, paint: Paint, a: V, b: V, radius: number, last = 2) {
    this.add(
      id,
      type,
      middle(a, b),
      [paint],
      (m) => {
        m.rod(
          paint,
          a,
          b,
          radius,
          steps(m.level, radius > 0.08 ? 12 : 6, 5, 4),
          m.level === 0 || radius > 0.08,
        );
      },
      last,
    );
  }
  /** @param id - Owner relative to root. @param at - Centre. @param size - Solid extents. */
  solid(id: string, at: V, size: V) {
    this.solids.push({ id, at, size });
  }
  /** @param level - Representation. @param signal - Cancellation fence. @param budget - Host-limited lease.
   * @param geometryQuality - Independent sampling of the shared sheer line.
   * @returns Measured material batches, or undefined before allocation if over budget. */
  render(
    level: number,
    signal: AbortSignal,
    budget: ProviderBudget,
    geometryQuality?: GalleryGeometryQuality,
  ) {
    return new PanelWriter<Paint>(level, geometryQuality).render(
      [
        {
          d: { id: "vessel", yaw: 0, origin: [0, 0, 0] },
          p: { scale: 1 },
          parts: this.parts,
          finish: (paint) => paint,
        },
      ],
      signal,
      budget,
    );
  }
}
