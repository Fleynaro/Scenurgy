import type { DurableId } from "@scenurgy/contracts";
import { readFaces } from "./mesh";
import type { Axis, Face, Point, RouteMesh } from "./mesh";
import { inspectRouteStrip } from "./strip";
import type { RouteStripRefusal } from "./strip";

/** An already measured opening in a pinned frame, not a builder's nominal door label.
 * Values use frame millimetres; direction is the direction *out of* this part. */
export interface WalkMouth {
  readonly frame: DurableId;
  readonly axis: "x" | "z";
  readonly direction: -1 | 1;
  readonly at: readonly [xMm: number, floorMm: number, zMm: number];
  readonly widthMm: number;
  readonly geometry: RouteMesh;
  readonly collision: RouteMesh;
}

export interface JointWalker {
  readonly widthMm: number;
  readonly heightMm: number;
  readonly reachMm: number;
}

type Stream = "geometry" | "collision";
type Side = "source" | "destination";
export type WalkJointResult =
  | { readonly kind: "Verified" }
  | {
      readonly kind: "Rejected";
      readonly reason: "InvalidProfile" | "MisalignedMouths" | "InvalidMesh" | RouteStripRefusal;
      readonly stream?: Stream;
      readonly side?: Side;
    };

const maxFrameMm = 65_536_000;
const localMm = (n: number) => Number.isSafeInteger(n * 2) && Math.abs(n) <= maxFrameMm;
const isCardinal = (axis: unknown, direction: unknown) =>
  (axis === "x" || axis === "z") && (direction === -1 || direction === 1);

/**
 * Measure a direct, level butt joint on the actual triangles. Caller must obtain both mouths
 * within the current installed grant; equal coordinates are no evidence in different frames.
 * The requested walker must have its own supported half on every stream and both providers
 * must leave the *entire* shared clearance prism open, including its central plane.
 * @param source - Departure mouth, with its outward orientation.
 * @param destination - Facing arrival mouth in the same physical frame.
 * @param walker - Positive rectangular body and usable approach length, in millimetres.
 * @param signal - Cancellation between independent reads; cancellation never certifies access.
 * @returns A measured static joint or a classified refusal; not runtime traversal readiness.
 */
export function verifyWalkJoint(
  source: WalkMouth,
  destination: WalkMouth,
  walker: JointWalker,
  signal?: AbortSignal,
): WalkJointResult {
  signal?.throwIfAborted();
  // Full width is split in half; it must therefore be integral in millimetres to leave
  // realizable half-mm tick coordinates. The decoder validates the local fit independently.
  if (
    !Number.isSafeInteger(walker.widthMm) ||
    ![walker.widthMm, walker.heightMm, walker.reachMm].every((n) => n > 0 && localMm(n))
  )
    return { kind: "Rejected", reason: "InvalidProfile" };
  if (
    !source.frame ||
    source.frame !== destination.frame ||
    !isCardinal(source.axis, source.direction) ||
    source.axis !== destination.axis ||
    destination.direction !== -source.direction ||
    !source.at.every((n, i) => localMm(n) && n === destination.at[i]) ||
    ![source.widthMm, destination.widthMm].every((n) => localMm(n) && n >= walker.widthMm)
  )
    return { kind: "Rejected", reason: "MisalignedMouths" };

  const along: Axis = source.axis === "x" ? 0 : 2;
  const across: Axis = along === 0 ? 2 : 0;
  const origin: Point = [source.at[0] * 2, source.at[1] * 2, source.at[2] * 2];
  const reach = 2 * walker.reachMm;
  const half = walker.widthMm;
  const clearance = {
    min: (along === 0 ? [-reach, 0, -half] : [-half, 0, -reach]) as Point,
    max: (along === 0
      ? [reach, 2 * walker.heightMm, half]
      : [half, 2 * walker.heightMm, reach]) as Point,
    alongAxis: along,
    omitUpperX: false,
  };
  for (const stream of ["geometry", "collision"] as const) {
    signal?.throwIfAborted();
    const left = readFaces(source[stream], origin);
    if (typeof left === "string") return { kind: "Rejected", reason: left, stream, side: "source" };
    const right = readFaces(destination[stream], origin);
    if (typeof right === "string")
      return { kind: "Rejected", reason: right, stream, side: "destination" };
    const surfaces = new Map<Side, readonly Face[]>([
      ["source", left],
      ["destination", right],
    ]);
    const sides = [
      ["source", -source.direction],
      ["destination", source.direction],
    ] as const;
    for (const [side, sign] of sides) {
      const reason = inspectRouteStrip(surfaces, {
        support: {
          owner: side,
          patch: {
            normal: 1,
            sign: 1,
            plane: 0,
            u: along,
            v: across,
            u0: sign < 0 ? -reach : 0,
            u1: sign < 0 ? 0 : reach,
            v0: -half,
            v1: half,
          },
        },
        clearance,
      });
      if (reason) return { kind: "Rejected", reason, stream, side };
    }
  }
  return { kind: "Verified" };
}
