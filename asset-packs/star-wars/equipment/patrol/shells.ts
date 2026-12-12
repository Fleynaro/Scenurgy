import { wrap } from "./sections";
import {
  fittedShell,
  wearableBounds,
  wearableColor,
  type WearableFinish,
  type WearableFitContext,
  type WearableMesh,
  type WearableRing,
} from "@scenurgy/asset-sdk";
import { value, type Finishes } from "./finish";

/** @param ctx - Body regions and measured sockets. @param mesh - Active LOD writer.
 * @param p - Cosmetic finishes. @returns Nothing. A single sapphire panoramic
 * visor, folded brow and independent ear discs give this original patrol suit
 * its silhouette. No authored game meshes or face textures are sampled. */
export function helmet(ctx: WearableFitContext, mesh: WearableMesh, p: Finishes) {
  const v = ctx.values,
    head = wearableBounds(ctx.meshes("head")),
    joint = ctx.joint(ctx.anchor("head").joint);
  // The optic centre follows the corneas, not a fixed percentage of stature.
  // The unscaled margin fits folds over wider orbital and jaw morphs.
  // Fit small crowns and rear crests *before* building the helmet. The head
  // and its appendages stay distinct on the rig. A long trailing or sideways
  // growth is not a plausible fully enclosed helmet: reject rather than
  // stretching a shell over a whole tail or silently hiding the anatomy.
  const envelope = ctx.body.regions.crown?.length
    ? wearableBounds([...ctx.meshes("head"), ...ctx.meshes("crown")])
    : head;
  if (
    envelope.height > 1.56 * head.height ||
    envelope.width > 1.5 * head.width ||
    envelope.depth > 1.55 * head.depth
  )
    throw RangeError("This closed helmet cannot clear the crown; use the open patrol outfit.");
  const gap = ctx.offset("head") + head.width * 0.069,
    w = envelope.width / 2 + gap,
    d = envelope.depth / 2 + gap,
    h = envelope.height + gap * 1.48;
  const x = head.x,
    z = envelope.z,
    y = envelope.bottom - gap * 0.4;
  const eye = (ctx.anchor("leftEye").at[1] + ctx.anchor("rightEye").at[1]) * 0.5;
  const lens: WearableFinish = {
    material: "patrol.optic",
    metallic: 0.26,
    roughness: 0.12,
    clearFinish: 0.95,
    color: wearableColor(value(v, "visor")),
  };
  const tall = v.helmetType === "highline",
    open = v.helmetType === "panorama";
  const crown = tall ? 1.1 : 1;
  const dome: WearableRing[] = [
    [0, 0.71 * w, 0.75 * d, 0, 0.04 * d],
    [0.065 * h, 0.89 * w, 0.88 * d, 0, 0.09 * d],
    [0.29 * h, w, 0.98 * d, 0, 0.015 * d],
    [0.58 * h, w, d],
    [0.72 * h * crown, 0.945 * w, 0.93 * d],
    [0.86 * h * crown, 0.8 * w, 0.76 * d],
    [0.966 * h * crown, 0.48 * w, 0.46 * d],
    [h * crown, 0.24 * w, 0.2 * d],
  ];
  // A thicker rear hemisphere accommodates sloped crest tips away from
  // the cap centre. Only high appendages affect its aft silhouette.
  if (envelope !== head) {
    const ext = wearableBounds(ctx.meshes("crown"));
    const rear = Math.max(0, head.back - ext.back);
    for (const [i, row] of dome.entries()) {
      const depth = rear * Math.min(1, (row[0] / h) * 1.7);
      dome[i] = [row[0], row[1], row[2] + depth / 2, 0, (row[4] ?? 0) - depth / 2];
    }
  }
  mesh.loft("dome", p.shell, joint, [x, y, z], dome, 0.81);
  mesh.panel(
    "neck.seal",
    p.lining,
    joint,
    [x, y + 0.013 * h, z],
    [1.53 * w, 0.085 * h, 1.6 * d],
    0.88,
  );
  const depth = z + d,
    lensH = (h * (open ? 0.34 : 0.25) * value(v, "visorRise")) / 100;
  const width = open ? 0.978 : 0.918;
  // Extrude from behind the forehead so side views reveal a supported visor
  // rather than a floating planar label. Width varies down the faceted chin.
  mesh.loft(
    "screen",
    lens,
    joint,
    [x, eye, z + d * 0.77],
    [
      [-0.51 * lensH, 0.45 * w, 0.28 * d],
      [-0.33 * lensH, 0.78 * w, 0.355 * d],
      [0.11 * lensH, width * w, 0.375 * d],
      [0.42 * lensH, width * w, 0.335 * d],
      [0.5 * lensH, 0.86 * w, 0.29 * d],
    ],
    0.64,
  );
  mesh.panel(
    "brow",
    p.stripe,
    joint,
    [x, eye + 0.48 * lensH, z + d * 0.79],
    [1.79 * w, 0.045 * h, 0.61 * d],
    0.63,
  );
  mesh.panel(
    "lower.cowl",
    p.shell,
    joint,
    [x, y + h * 0.173, z + 0.81 * d],
    [w * 1.21, h * 0.225, 0.48 * d],
    0.51,
  );
  mesh.panel(
    "lower.inlay",
    p.stripe,
    joint,
    [x, y + h * 0.148, depth + 0.051 * d],
    [0.53 * w, h * 0.048, 0.027 * d],
    0.51,
  );
  p.scuffs(mesh, joint, [x, y + 0.217 * h, depth + 0.05 * d], 0.8 * w, 0.07 * h);
  if (v.pods)
    for (const side of [-1, 1]) {
      const tab = side === 1 ? "left.ear" : "right.ear";
      mesh.panel(
        tab + ".band",
        p.lining,
        joint,
        [x + side * w * 0.966, eye, z],
        [0.35 * h, 0.22 * w, 0.35 * h],
        1,
        [0, 0, Math.PI / 2],
      );
      mesh.panel(
        tab + ".tile",
        p.shell,
        joint,
        [x + side * 1.061 * w, eye, z],
        [0.3 * h, 0.13 * w, 0.3 * h],
        1,
        [0, 0, Math.PI / 2],
      );
      if (mesh.level < 2)
        mesh.panel(
          tab + ".inlay",
          p.stripe,
          joint,
          [x + side * 1.126 * w, eye, z],
          [0.018 * w, 0.13 * h, 0.055 * h],
          0.46,
          [0.4, 0, 0],
        );
    }
}

/** @param ctx - Current measured body. @param mesh - Batch writer.
 * @param p - Material roles. @returns Nothing. Ribcage and lower lames
 * have separate joints, so bending does not drag a plate across the pelvis. */
export function cuirass(ctx: WearableFitContext, mesh: WearableMesh, p: Finishes) {
  const chest = wearableBounds(ctx.meshes("chest")),
    abd = wearableBounds(ctx.meshes("abdomen"));
  const joint = ctx.joint(ctx.anchor("chest").joint),
    gap = ctx.offset("chest");
  const x = chest.x,
    y = chest.y,
    z = chest.z,
    w = chest.width / 2 + gap,
    d = chest.depth / 2 + gap,
    h = chest.height;
  mesh.loft(
    "carapace",
    p.shell,
    joint,
    [x, y, z],
    wrap(
      fittedShell(ctx, "chest"),
      [x, y, z],
      [
        [-0.49 * h, 0.81 * w, 0.87 * d],
        [-0.39 * h, 0.93 * w, 0.97 * d],
        [-0.13 * h, 0.97 * w, d],
        [0.17 * h, w, 1.05 * d],
        [0.27 * h, 0.98 * w, 0.94 * d],
        [0.41 * h, 0.84 * w, 0.73 * d],
        [0.52 * h, 0.46 * w, 0.48 * d, 0, -0.18 * d],
      ],
      0.76,
      mesh.level,
    ),
    0.76,
  );
  // A recessed colour band sits under an independent hexagonal breast panel.
  const front = z + d + 0.008;
  mesh.panel(
    "yoke",
    p.stripe,
    joint,
    [x, y + h * 0.202, front - d * 0.101],
    [1.53 * w, h * 0.095, 0.319 * d],
    0.59,
  );
  mesh.loft(
    "plastron",
    p.shell,
    joint,
    [x, y, front - d * 0.036],
    [
      [-0.279 * h, 0.31 * w, 0.061 * d],
      [-0.16 * h, 0.65 * w, 0.107 * d],
      [0.12 * h, 0.68 * w, 0.168 * d],
      [0.171 * h, 0.56 * w, 0.153 * d],
    ],
    0.41,
  );
  p.scuffs(mesh, joint, [x, y + h * 0.113, front + 0.132 * d], 0.89 * w, 0.098 * h);
  const count = value(ctx.values, "bands"),
    a = ctx.offset("abdomen");
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const socket = ctx.anchor(t < 0.52 ? "spine" : "lumbar");
    mesh.panel(
      "rib." + String(i),
      p.shell,
      ctx.joint(socket.joint),
      [abd.x, abd.bottom + t * abd.height, abd.z],
      [abd.width + 2.6 * a, (abd.height * 0.9) / count, abd.depth + 2 * a + 0.019],
      0.63,
    );
  }
  if (ctx.values.emblem) {
    mesh.panel(
      "crest",
      p.stripe,
      joint,
      [x, y + 0.09 * h, front + 0.14 * d],
      [0.226 * w, 0.226 * w, 0.011],
      0.42,
      [0, 0, Math.PI / 4],
    );
    if (mesh.level === 0)
      mesh.panel(
        "crest.pin",
        p.alloy,
        joint,
        [x, y + 0.09 * h, front + 0.14 * d + 0.007],
        [0.08 * w, 0.08 * w, 0.006],
        0.42,
        [0, 0, Math.PI / 4],
      );
  }
  if (ctx.body.regions.dorsalFin?.length) {
    // A raised rear fairing leaves the appendage alive, with its own
    // actual rig and local shape. It replaces (not intersects) the flat
    // optional plate. Its sagittal extent explicitly contains the measured
    // fin envelope; a central stripe marks the deeper relief on the back.
    const fin = wearableBounds(ctx.meshes("dorsalFin")),
      height = fin.height + 0.025;
    const depth = fin.depth + 0.028,
      width = Math.max(fin.width + 0.031, 0.3 * w);
    mesh.panel("fin.fairing", p.shell, joint, [fin.x, fin.y, fin.z], [width, height, depth], 0.29);
    if (ctx.values.spine)
      mesh.panel(
        "fin.inlay",
        p.stripe,
        joint,
        [fin.x, fin.y, fin.z - depth / 2],
        [width * 0.29, fin.height * 0.71, 0.007],
      );
  } else if (ctx.values.spine)
    mesh.panel(
      "backplate",
      p.shell,
      joint,
      [x, y, z - 0.94 * d],
      [0.87 * w, 0.46 * h, 0.41 * d],
      0.67,
    );
}

/** @param ctx - Pelvic surface and hip joint. @param mesh - Current writer.
 * @param p - Buckle and canvas finishes. @returns Nothing. Every optional
 * pouch sits along the front arc, leaving the rear centre clear for a tail. */
export function belt(ctx: WearableFitContext, mesh: WearableMesh, p: Finishes) {
  const b = wearableBounds(ctx.meshes("pelvis")),
    joint = ctx.joint(ctx.anchor("hips").joint);
  const a = ctx.offset("pelvis"),
    w = b.width / 2 + a,
    d = b.depth / 2 + a,
    h = value(ctx.values, "height") / 1000;
  const y = b.top - h * 0.33;
  mesh.panel("belt", p.lining, joint, [b.x, y, b.z], [2 * w, h, 2 * d], 0.84);
  mesh.panel("buckle", p.shell, joint, [b.x, y, b.z + d], [w * 0.51, h * 1.13, 0.029]);
  mesh.panel(
    "buckle.inlay",
    p.stripe,
    joint,
    [b.x, y, b.z + d + 0.014],
    [w * 0.31, h * 0.29, 0.006],
  );
  p.scuffs(mesh, joint, [b.x, y + h * 0.31, b.z + d + 0.014], 0.41 * w, h * 0.31);
  const count = value(ctx.values, "pouches");
  for (let i = 0; i < count; i++) {
    const angle = (i % 2 === 0 ? 1 : -1) * (0.47 + Math.floor(i / 2) * 0.39);
    const x = b.x + w * Math.sin(angle),
      z = b.z + d * Math.cos(angle),
      breadth = w * 0.31;
    mesh.panel(
      "pouch." + String(i),
      p.shell,
      joint,
      [x, y - h * 0.15, z],
      [breadth, h * 1.24, d * 0.32],
      0.42,
      [0, angle, 0],
    );
    if (mesh.level < 2)
      mesh.panel(
        "pouch." + String(i) + ".flap",
        p.stripe,
        joint,
        [x + d * 0.14 * Math.sin(angle), y + h * 0.19, z + d * 0.14 * Math.cos(angle)],
        [breadth, h * 0.26, d * 0.08],
        0.47,
        [0, angle, 0],
      );
  }
}
