import {
  fittedShell,
  wearableBounds,
  type WearableFitContext,
  type WearableMesh,
  type WearablePoint,
  type WearableRing,
} from "@scenurgy/asset-sdk";
import { value, type Finishes } from "../patrol/finish";
import { plates } from "../patrol/limbs";
import { wrap } from "../patrol/sections";

/** @param ctx - Actual fitted body and attachment sockets. @param mesh - Requested LOD.
 * @param p - Enamel, trim, seals and metal. @returns Nothing.
 * Broad convex plastron over a stepped abdomen. Torso and ribs use different
 * joints: the lumbar panels remain able to articulate below the chest. */
export function breastplate(ctx: WearableFitContext, mesh: WearableMesh, p: Finishes) {
  const b = wearableBounds(ctx.meshes("chest")),
    a = wearableBounds(ctx.meshes("abdomen"));
  const joint = ctx.joint(ctx.anchor("chest").joint),
    gap = ctx.offset("chest");
  const w = b.width / 2 + gap,
    d = b.depth / 2 + gap,
    h = b.height,
    relief = value(ctx.values, "depth") / 100;
  const at: WearablePoint = [b.x, b.y, b.z];
  // These normalized stations outline the narrow neck, swept upper corners,
  // broad chest, and relieved lower rim. The fitting pass can only increase
  // a minimum radius when the actual wearer's liner needs more room.
  const shape: WearableRing[] = [
    [-0.514 * h, 0.893 * w, 0.93 * d],
    [-0.465 * h, 0.954 * w, relief * d],
    [-0.31 * h, w, relief * d],
    [0.005 * h, 0.997 * w, relief * d],
    [0.178 * h, 0.955 * w, 0.981 * d],
    [0.41 * h, 0.805 * w, 0.694 * d],
    [0.496 * h, 0.533 * w, 0.473 * d],
  ];
  const rows = wrap(fittedShell(ctx, "chest"), at, shape, 0.83, mesh.level);
  mesh.loft("carapace", p.shell, joint, at, rows, 0.83);
  // The front is intentionally uninterrupted lacquer, without an insignia.
  // An overlapping bevel broadens toward the lower edge and recedes at the neck.
  mesh.loft(
    "plastron",
    p.shell,
    joint,
    at,
    [
      [-0.498 * h, 0.48 * w, 0.292 * d, 0, 0.724 * d],
      [-0.426 * h, 0.884 * w, 0.429 * d, 0, 0.71 * d],
      [-0.302 * h, 0.914 * w, 0.538 * d, 0, 0.701 * d],
      [0.031 * h, 0.766 * w, 0.528 * d, 0, 0.653 * d],
      [0.279 * h, 0.586 * w, 0.398 * d, 0, 0.52 * d],
      [0.397 * h, 0.48 * w, 0.307 * d, 0, 0.375 * d],
    ],
    0.69,
  );
  for (const side of [-1, 1]) {
    const id = side > 0 ? "left" : "right";
    // These two short ridged straps bridge front and rear shells at the neck.
    mesh.panel(
      id + ".strap",
      p.stripe,
      joint,
      [b.x + side * 0.53 * w, b.y + 0.416 * h, b.z],
      [0.206 * w, 0.123 * h, 1.19 * d],
      0.5,
      [0, 0, -side * 0.19],
    );
    if (mesh.level === 0)
      for (let i = 0; i < 6; i++)
        mesh.panel(
          id + ".seam." + String(i),
          p.shell,
          joint,
          [b.x + side * 0.53 * w, b.y + 0.472 * h, b.z + d * (i - 2.5) * 0.139],
          [0.196 * w, 0.019 * h, 0.101 * d],
          0.51,
          [0, 0, -side * 0.19],
        );
  }
  if (ctx.body.regions.dorsalFin?.length) {
    const f = wearableBounds(ctx.meshes("dorsalFin"));
    mesh.panel(
      "fin.fairing",
      p.shell,
      joint,
      [f.x, f.y, f.z],
      [Math.max(0.3 * w, f.width + 0.031), f.height + 0.025, f.depth + 0.028],
      0.29,
    );
  } else {
    mesh.panel(
      "backplate",
      p.shell,
      joint,
      [b.x, b.y, b.z - d * 0.92],
      [1.06 * w, 0.51 * h, 0.398 * d],
      0.45,
    );
    mesh.panel(
      "backplate.recess",
      p.stripe,
      joint,
      [b.x, b.y, b.z - 1.104 * d],
      [0.874 * w, 0.397 * h, 0.057 * d],
      0.38,
    );
    mesh.panel(
      "backplate.disc",
      p.shell,
      joint,
      [b.x - 0.179 * w, b.y, b.z - 1.137 * d],
      [0.398 * w, 0.062 * d, 0.398 * w],
      1,
      [Math.PI / 2, 0, 0],
    );
    for (const side of [1, 2])
      mesh.panel(
        "backplate.bar." + String(side),
        p.shell,
        joint,
        [b.x + w * (0.047 + 0.129 * side), b.y, b.z - 1.137 * d],
        [0.084 * w, 0.26 * h, 0.058 * d],
      );
  }
  const n = value(ctx.values, "bands"),
    margin = ctx.offset("abdomen");
  const aw = a.width / 2 + margin,
    ad = a.depth / 2 + margin;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n,
      pivot = ctx.joint(ctx.anchor(t < 0.52 ? "spine" : "lumbar").joint);
    // Slight overlap avoids slivers of black at adjoining curved rim bevels.
    mesh.panel(
      "abdomen.band." + String(i),
      p.shell,
      pivot,
      [a.x, a.bottom + t * a.height, a.z],
      [aw * 2.01, (1.055 * a.height) / n, ad * (2.09 + 0.108 * t)],
      0.75,
    );
  }
  if (ctx.values.controls) {
    const pivot = ctx.joint(ctx.anchor("spine").joint);
    const front = a.z + 1.051 * ad;
    mesh.panel(
      "abdomen.panel",
      p.stripe,
      pivot,
      [a.x, a.y, front],
      [aw * 0.741, a.height * 0.761, 0.023],
    );
    mesh.panel(
      "abdomen.face",
      p.shell,
      pivot,
      [a.x, a.y, front + 0.012],
      [aw * 0.584, a.height * 0.697, 0.016],
    );
    for (const side of [-1, 1]) {
      const id = side === 1 ? "left" : "right";
      const x = a.x + side * 0.414 * aw;
      mesh.panel(
        id + ".switchboard",
        p.stripe,
        pivot,
        [x, a.y, front - 0.001],
        [0.191 * aw, 0.656 * a.height, 0.027],
      );
      if (mesh.level < 2)
        for (let k = 0; k < 4; k++)
          mesh.panel(
            id + ".switch." + String(k),
            k === 0 ? p.alloy : p.lining,
            pivot,
            [x, a.y + (k - 1.5) * a.height * 0.147, front + 0.014],
            [0.081 * aw, 0.009, 0.081 * aw],
            1,
            [Math.PI / 2, 0, 0],
          );
    }
  }
}

/** @param ctx - Hip cut including prior layers. @param mesh - LOD batch writer.
 * @param p - Item finishes. @returns Nothing. A continuous narrow strap and
 * independent tangent tiles form the belt; both drop tabs clear the centre. */
export function classicBelt(ctx: WearableFitContext, mesh: WearableMesh, p: Finishes) {
  const b = wearableBounds(ctx.meshes("pelvis")),
    joint = ctx.joint(ctx.anchor("hips").joint);
  const gap = ctx.offset("pelvis"),
    w = b.width / 2 + gap,
    d = b.depth / 2 + gap;
  const h = value(ctx.values, "height") / 1000,
    y = b.top - h * 0.228;
  // This continuous webbing flexes under the tiles. Keep its authored dye
  // but read yarn from the immutable bind chart, not the deformed position.
  // The tiles and tabs remain smooth enamel in their original draw.
  const webbing = { ...p.stripe, detail: { kind: "weave" as const, strength: 0.48 } };
  mesh.panel("strap", webbing, joint, [b.x, y, b.z], [2.046 * w, h, 2.089 * d], 0.87);
  const count = value(ctx.values, "tiles"),
    step = 2.72 / count;
  for (let i = 0; i < count; i++) {
    const theta = (i - (count - 1) / 2) * step,
      s = Math.sin(theta),
      c = Math.cos(theta);
    // d/dθ of the ellipse gives the true width per radian, which decreases
    // toward the hips. The tangent rotation also depends on its aspect ratio.
    const width = Math.hypot(w * c, d * s) * step * 0.88;
    mesh.panel(
      "tile." + String(i),
      p.shell,
      joint,
      [b.x + w * s * 1.041, y, b.z + d * c * 1.096],
      [width, h * 1.071, 0.221 * d],
      0.34,
      [0, Math.atan2(d * s, w * c), 0],
    );
  }
  if (ctx.values.drops)
    for (const dir of [-1, 1]) {
      const id = dir === 1 ? "left" : "right";
      mesh.panel(
        id + ".drop",
        p.shell,
        joint,
        [b.x + dir * 0.96 * w, y - h * 1.15, b.z + 0.391 * d],
        [0.218 * w, h * 1.247, 0.293 * d],
        0.38,
        [0, dir * 0.693, dir * 0.146],
      );
    }
}

/** @param ctx - Actual upper arm segments. @param mesh - Batched output.
 * @param p - Item finishes. @param regions - Declared rigid sockets.
 * @returns Nothing. The joint-facing edge and lower bicep are two separate
 * stamps; the soft elbow is left uncovered for real articulated motion. */
function sleeves(
  ctx: WearableFitContext,
  mesh: WearableMesh,
  p: Finishes,
  regions: readonly string[],
) {
  plates(ctx, mesh, p, regions);
  for (const region of regions) {
    const b = wearableBounds(ctx.meshes(region)),
      joint = ctx.joint(ctx.anchor(region).joint);
    const at: WearablePoint = [b.x, b.bottom + b.height * 0.258, b.z];
    const h = b.height * 0.186,
      w = b.width * 0.39,
      d = b.depth * 0.411;
    const cuts: WearableRing[] = [
      [-h, w * 0.79, d * 0.824],
      [-0.819 * h, w * 0.839, d * 0.867],
      [0.61 * h, w, d],
      [h, w * 0.982, d * 0.97],
    ];
    mesh.loft(
      region + ".bicep",
      p.shell,
      joint,
      at,
      wrap(fittedShell(ctx, region), at, cuts, 0.897, mesh.level),
      0.897,
    );
  }
}

/** @param ctx - Leg and hip sections. @param mesh - Rigid trim writer.
 * @param p - Finishes. @returns Nothing. An asymmetric knee design: a
 * faceted cap on the left shin and a strip on the opposite thigh. They
 * are not on the same joint and must not be mirrored as an identical pair. */
function knees(ctx: WearableFitContext, mesh: WearableMesh, p: Finishes) {
  const leg = wearableBounds(ctx.meshes("leftShin")),
    knee = ctx.anchor("leftShin");
  const w = 0.532 * leg.width,
    h = 0.159 * leg.height,
    d = 0.219 * leg.depth;
  mesh.loft(
    "left.knee",
    p.shell,
    ctx.joint(knee.joint),
    [knee.at[0], leg.top - h * 0.331, leg.front],
    [
      [-0.78 * h, 0.616 * w, 0.387 * d],
      [-0.412 * h, 1.013 * w, 0.696 * d],
      [0.186 * h, 0.88 * w, d],
      [0.73 * h, 0.523 * w, 0.827 * d],
      [0.942 * h, 0.248 * w, 0.68 * d],
    ],
    0.643,
  );
  const b = wearableBounds(ctx.meshes("rightThigh")),
    joint = ctx.joint(ctx.anchor("rightThigh").joint);
  const at: WearablePoint = [b.x, b.bottom + b.height * 0.197, b.z];
  const row = wrap(
    fittedShell(ctx, "rightThigh"),
    at,
    [[0, 0.392 * b.width, 0.374 * b.depth]],
    0.82,
    mesh.level,
  )[0];
  if (!row) throw RangeError("Missing thigh");
  const x = at[0] + (row[3] ?? 0),
    z = at[2] + (row[4] ?? 0);
  const rx = row[1] * 1.054,
    rz = row[2] * 1.077;
  mesh.panel(
    "right.knee.strap",
    p.stripe,
    joint,
    [x, at[1], z],
    [rx * 2, b.height * 0.164, rz * 2],
    0.814,
  );
  for (let i = 0; i < 6; i++) {
    const t = (i - 2.5) * 0.418;
    mesh.panel(
      "right.knee.tile." + String(i),
      p.shell,
      joint,
      [x + rx * Math.sin(t), at[1], z + rz * Math.cos(t)],
      [rx * 0.381, b.height * 0.17, rz * 0.225],
      0.37,
      [0, t, 0],
    );
  }
}

/** @param ctx - Actual hip cut. @param mesh - LOD batch writer. @param p - Shell finish.
 * @returns Nothing. The narrow front skirt terminates between the two thighs;
 * it belongs to the greaves and is not respawned by the separate belt. */
function skirt(ctx: WearableFitContext, mesh: WearableMesh, p: Finishes) {
  const b = wearableBounds(ctx.meshes("pelvis")),
    joint = ctx.joint(ctx.anchor("hips").joint);
  const w = b.width / 2 + ctx.offset("pelvis"),
    d = b.depth / 2 + ctx.offset("pelvis"),
    h = b.height;
  mesh.loft(
    "pelvic.plate",
    p.shell,
    joint,
    [b.x, b.bottom, b.z],
    [
      [-0.279 * h, 0.146 * w, 0.145 * d, 0, 0.684 * d],
      [-0.066 * h, 0.236 * w, 0.285 * d, 0, 0.776 * d],
      [0.317 * h, 0.365 * w, 0.329 * d, 0, 0.79 * d],
      [0.688 * h, 0.568 * w, 0.37 * d, 0, 0.749 * d],
      [0.964 * h, 0.829 * w, 0.416 * d, 0, 0.643 * d],
    ],
    0.675,
  );
  // The leg liner ends below the hip. Flaring each thigh separately
  // gives the pelvis a V-shaped flexure instead of a horizontal gap.
  for (const side of [-1, 1]) {
    const region = side === 1 ? "leftThigh" : "rightThigh";
    const thigh = wearableBounds(ctx.meshes(region));
    const y = thigh.y + (0.39 * thigh.height * value(ctx.values, "length")) / 100;
    const lift = b.bottom + 0.589 * h - y;
    mesh.loft(
      region + ".flange",
      p.shell,
      ctx.joint(ctx.anchor(region).joint),
      [b.x, y, b.z],
      [
        [-0.094 * lift, 0.448 * w, 0.923 * d, side * 0.53 * w, 0],
        [0.061 * lift, 0.51 * w, 0.993 * d, side * 0.537 * w, 0],
        [0.55 * lift, 0.368 * w, 0.871 * d, side * 0.665 * w, 0.068 * d],
        [0.889 * lift, 0.25 * w, 0.673 * d, side * 0.734 * w, 0.123 * d],
        [lift, 0.14 * w, 0.45 * d, side * 0.764 * w, 0.209 * d],
      ],
      0.804,
    );
  }
}

/** @param ctx - Actual measurements. @param mesh - Batched enamel.
 * @param p - Livery. @param regions - Rigid sockets; not a list of skin masks.
 * @returns Nothing. Reuse the measured sleeve, thigh and shin enclosures;
 * only the Classic closures and trim are specific to this collection. */
export function classicLimbs(
  ctx: WearableFitContext,
  mesh: WearableMesh,
  p: Finishes,
  regions: readonly string[],
) {
  const leg = regions.includes("hips");
  if (regions.some((id) => id.endsWith("UpperArm"))) {
    sleeves(ctx, mesh, p, regions);
    return;
  }
  plates(
    { ...ctx, values: { ...ctx.values, knees: false } },
    mesh,
    p,
    regions.filter((r) => r !== "hips"),
  );
  if (leg) {
    skirt(ctx, mesh, p);
    if (ctx.values.knees) knees(ctx, mesh, p);
  } else if (mesh.level < 2)
    for (const region of regions) {
      // Tangent raised ridge and interrupted ribs down the outer forearm.
      const b = wearableBounds(ctx.meshes(region)),
        joint = ctx.joint(ctx.anchor(region).joint);
      const side = b.x < 0 ? -1 : 1,
        length = (b.height * value(ctx.values, "length")) / 100;
      const x = b.x + side * b.width * 0.465;
      mesh.panel(
        region + ".rail",
        p.stripe,
        joint,
        [x, b.y, b.z],
        [b.width * 0.255, length * 0.714, b.depth * 0.363],
        0.42,
        [0.196, 0, side * 0.07],
      );
      if (mesh.level === 0)
        for (let i = 0; i < 8; i++) {
          const t = (i - 3.5) / 8;
          mesh.panel(
            region + ".rib." + String(i),
            p.shell,
            joint,
            [
              x + side * b.width * (0.126 - 0.094 * t),
              b.y + t * 0.633 * length,
              b.z + 0.122 * t * length,
            ],
            [b.width * 0.059, 0.037 * length, b.depth * 0.298],
            0.4,
            [0.196, 0, side * 0.07],
          );
        }
    }
}
