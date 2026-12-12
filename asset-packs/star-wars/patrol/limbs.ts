import { wrap } from "./sections";
import {
  fittedShell,
  wearableBounds,
  type GalleryMesh,
  type WearableFitContext,
  type WearableMesh,
  type WearableRing,
} from "@scenurgy/asset-sdk";
import { value, type Finishes } from "./finish";

/** @param ctx - Current body, selected plate style and rig.
 * @param mesh - Active rigid trim batch. @param p - Shared cosmetic finishes.
 * @param regions - Pairs of arm or leg surfaces. Rigid bands are shortened
 * near hinges so the dark, fully skinned backing remains visible in flexion.
 * @returns Nothing. The shape tapers according to its measured bind segment. */
export function plates(
  ctx: WearableFitContext,
  mesh: WearableMesh,
  p: Finishes,
  regions: readonly string[],
) {
  const relief = value(ctx.values, "fullness") / 100;
  for (const region of regions) {
    const b = wearableBounds(ctx.meshes(region)),
      joint = ctx.joint(ctx.anchor(region).joint);
    const cup = region.endsWith("UpperArm"),
      thigh = region.endsWith("Thigh"),
      shin = region.endsWith("Shin");
    const dir = region.startsWith("left") ? 1 : -1;
    const h = ((b.height * value(ctx.values, "length")) / 100) * (cup ? 0.58 : thigh ? 0.81 : 0.93);
    const offset = ctx.offset(region);
    const y = cup ? b.top + offset + 0.007 - h / 2 : b.y;
    // Forearm depth includes its sweep in Z from bent elbow to wrist.
    // A local centreline shift removes that extra width and follows the limb.
    const w = (b.width * (cup ? 0.49 : thigh ? 0.42 : 0.5) + offset) * relief;
    const d = (b.depth * (cup ? 0.5 : thigh ? 0.43 : shin ? 0.44 : 0.34) + offset) * relief;
    const x = cup ? b.x + dir * 0.012 : b.x,
      z = b.z;
    const curl = cup || thigh ? 0 : shin ? -0.08 * b.depth : 0.2 * b.depth;
    const lean = cup ? 0 : dir * (thigh ? 0.065 : 0.079) * b.width;
    const rows: WearableRing[] = cup
      ? [
          [-h * 0.5, 0.79 * w, 0.82 * d],
          [-h * 0.36, w, d],
          [h * 0.17, w, d],
          [h * 0.37, 0.87 * w, 0.86 * d],
          [h * 0.5, 0.52 * w, 0.48 * d],
        ]
      : [
          [-h * 0.5, 0.68 * w, 0.73 * d, lean, curl],
          [-h * 0.39, 0.74 * w, 0.83 * d, lean, curl],
          [h * 0.18, w, d, 0, -curl * 0.5],
          [h * 0.4, 0.92 * w, 0.94 * d, -lean, -curl],
          [h * 0.5, 0.74 * w, 0.79 * d, -lean, -curl],
        ];
    const wrapped = wrap(fittedShell(ctx, region), [x, y, z], rows, 0.78, mesh.level);
    mesh.loft(region + ".plate", p.shell, joint, [x, y, z], wrapped, 0.78);
    const stripe = wrapped.find(([dy]) => dy === h * (cup ? 0.17 : 0.18)),
      edge = wrapped[0];
    if (!stripe || !edge) throw RangeError("Missing panel station");
    if (ctx.values.band)
      mesh.panel(
        region + ".inlay",
        p.stripe,
        joint,
        [x + (stripe[3] ?? 0), y + stripe[0], z + (stripe[4] ?? 0)],
        [stripe[1] * 2.087, h * 0.071, stripe[2] * 2.087],
        0.78,
      );
    if (shin && ctx.values.knees)
      mesh.panel(
        region + ".knee",
        p.shell,
        joint,
        [x - lean, y + h * 0.49, z + d * 0.6 - curl],
        [w * 1.52, h * 0.29, d * 0.98],
        0.71,
      );
    if (mesh.level !== 2)
      mesh.panel(
        region + ".edge",
        p.alloy,
        joint,
        [x + (edge[3] ?? 0), y - h * 0.5, z + (edge[4] ?? 0)],
        [edge[1] * 2.031, 0.009, edge[2] * 2.031],
        0.81,
      );
  }
}

/** @param ctx - Hand regions retaining finger skin. @param mesh - Trim writer.
 * @param p - Shared finishes. @returns Nothing. A small plate rides on the
 * dorsum on each side, leaving all finger joints on the original knit. */
export function gloves(ctx: WearableFitContext, mesh: WearableMesh, p: Finishes) {
  for (const side of ["left", "right"]) {
    const region = side + "Hand",
      b = wearableBounds(ctx.meshes(region)),
      dir = side === "left" ? 1 : -1;
    const anchor = ctx.anchor(region),
      joint = ctx.joint(anchor.joint);
    const x = b.x + dir * b.width * 0.42,
      y = b.top - b.height * 0.25,
      z = b.z;
    const h = (b.height * value(ctx.values, "knuckle")) / 100;
    mesh.panel(
      side + ".gauntlet",
      p.shell,
      joint,
      [x, y, z],
      [0.021, h, b.depth * 0.73],
      0.64,
      [0.09, 0, 0],
    );
    mesh.panel(
      side + ".pip",
      p.stripe,
      joint,
      [x + dir * 0.011, y + h * 0.22, z],
      [0.004, h * 0.093, b.depth * 0.55],
    );
  }
}

/** @param ctx - Current body and actual palette. @param side - One leg.
 * @returns A two-joint transfer for the ankle loop, sampled from the
 * instep at precisely the height where the boot shaft begins. The indexed
 * owner cuts exclude hidden neighbours in the same material batch. */
function ankleSeam(ctx: WearableFitContext, side: string) {
  const region = side + "Foot",
    foot = ctx.joint(ctx.anchor(region).joint),
    shin = ctx.joint(ctx.anchor(side + "Shin").joint),
    draws = ctx.meshes(region),
    top = wearableBounds(draws).top;
  let distal = 0,
    proximal = 0;
  for (const { positions, indices, skin } of draws) {
    if (!skin) throw Error("Missing instep skin " + region);
    // top is an extremum of these same Float32 streams. Use the actual
    // rim, not an arbitrary distance band that could also include toes.
    for (const vertex of indices) {
      if (positions[3 * vertex + 1] !== top) continue;
      for (let lane = 4 * vertex; lane < 4 * vertex + 4; lane++) {
        const bone = skin.indices[lane],
          weight = skin.weights[lane] ?? 0;
        if (bone === foot) distal += weight;
        else if (bone === shin) proximal += weight;
      }
    }
  }
  if (shin === foot || !(distal + proximal > 0)) throw Error("Missing ankle binding " + region);
  return { foot, shin, top, fraction: proximal / (distal + proximal) };
}

/** @param ctx - Fitting data of this specific wearer and representation.
 * @param draws - Unshared boot batches emitted by the local trim writer.
 * @returns Nothing. The tread, toe box and lower vamp remain foot-rigid.
 * The ankle ring inherits the instep's blend. Both top rings, including
 * the duplicated cap vertices, follow the lower leg as the foot flexes.
 * GPU interpolation spans the two adjacent bands without adding vertices. */
export function bindBoots(ctx: WearableFitContext, draws: readonly GalleryMesh[]) {
  const left = ankleSeam(ctx, "left"),
    right = ankleSeam(ctx, "right");
  if (left.foot === right.foot) throw Error("Ambiguous boot anchors");
  for (const { positions, skin } of draws) {
    if (!skin) throw Error("Missing boot skin");
    for (let vertex = 0; vertex < positions.length / 3; vertex++) {
      const base = 4 * vertex;
      const carrier = skin.indices[base];
      const seam = carrier === left.foot ? left : carrier === right.foot ? right : undefined;
      if (!seam) throw Error("Unknown boot palette");
      const y = positions[3 * vertex + 1] ?? NaN;
      if (y < seam.top) continue;
      const fraction = y === seam.top ? seam.fraction : 1;
      skin.indices[base + 1] = seam.shin;
      skin.weights[base] = 1 - fraction;
      skin.weights[base + 1] = fraction;
    }
  }
}

/** @param ctx - Measured foot extent and ankle socket. @param mesh - Active
 * trim writer. @param p - Enamel, rubber and trim finishes.
 * @returns Nothing. Raise the top of the boot from the actual floor datum;
 * do not inflate a fitted shell below the sole plane or keep visible claws. */
export function boots(ctx: WearableFitContext, mesh: WearableMesh, p: Finishes) {
  for (const region of ["leftFoot", "rightFoot"]) {
    const b = wearableBounds(ctx.meshes(region)),
      a = ctx.anchor(region),
      joint = ctx.joint(a.joint);
    const w = b.width / 2 + ctx.offset(region),
      d = b.depth / 2 + ctx.offset(region),
      h = b.height,
      rise = value(ctx.values, "rise") / 1000;
    const dx = a.at[0] - b.x,
      dz = a.at[2] - b.z;
    mesh.panel(
      region + ".tread",
      p.lining,
      joint,
      [b.x, b.bottom + 0.098 * h, b.z],
      [w * 2, 0.196 * h, d * 2],
      0.57,
    );
    mesh.loft(
      region + ".shoe",
      p.shell,
      joint,
      [b.x, b.bottom, b.z],
      [
        [0.16 * h, w * 0.97, d * 0.98],
        [0.54 * h, w * 0.97, d * 0.91],
        [0.74 * h, w * 0.89, d * 0.78, dx * 0.25, dz * 0.38],
        [h, w * 0.74, d * 0.47, dx, dz],
        [h + rise, w * 0.81, d * 0.44, dx, dz],
      ],
      0.78,
    );
    mesh.panel(
      region + ".cuff",
      p.stripe,
      joint,
      [a.at[0], b.top + rise * 0.91, a.at[2]],
      [w * 1.67, rise * 0.18, d * 0.94],
      0.75,
    );
  }
}
