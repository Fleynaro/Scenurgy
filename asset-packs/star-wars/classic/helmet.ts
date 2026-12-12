import {
  wearableBounds,
  wearableColor,
  type WearableFinish,
  type WearableFitContext,
  type WearableMesh,
  type WearablePoint,
  type WearableRing,
} from "@scenurgy/asset-sdk";
import { value, type Finishes } from "../patrol/finish";

/** @param ctx - Fitted head and eye sockets. @param mesh - Batched trim.
 * @param p - White enamel, seals and metal. @returns Nothing.
 * The supplied costume reference has separate sloping lenses, a narrow
 * black brow and a flared lower skirt. Coordinates below use fractions
 * of half-width X, full height above the neck Y and half-depth Z. */
export function classicHelmet(ctx: WearableFitContext, mesh: WearableMesh, p: Finishes) {
  const v = ctx.values,
    joint = ctx.joint(ctx.anchor("head").joint);
  const head = wearableBounds(ctx.meshes("head"));
  const gap = ctx.offset("head"),
    eye = (ctx.anchor("leftEye").at[1] + ctx.anchor("rightEye").at[1]) / 2;
  // Locate the visor at actual eye height with room for the forehead above.
  const h = Math.max(1.13 * head.height, (head.top - eye + gap) / 0.44);
  const w = Math.max(head.width * 0.75, h * 0.397) + gap,
    d = Math.max(head.depth * 0.54, h * 0.402) + gap;
  const x = head.x,
    y = eye - 0.56 * h,
    z = head.z - h * 0.027;
  if (ctx.body.regions.crown?.length) {
    const crest = wearableBounds(ctx.meshes("crown"));
    if (crest.top > y + h || crest.width > 1.65 * w || crest.back < z - d || crest.front > z + d)
      throw RangeError("The classic closed helmet cannot clear the crown. Remove the helmet.");
  }
  const shell = p.shell;
  const seal: WearableFinish = { ...p.lining, material: "classic.rubber", roughness: 0.62 };
  const lens: WearableFinish = {
    ...p.shell,
    material: "classic.lens",
    color: wearableColor(value(v, "visor")),
    roughness: 0.1,
    clearFinish: 0.98,
  };
  const recess: WearableFinish = {
    ...p.alloy,
    color: wearableColor(0x707680),
    metallic: 0.28,
    roughness: 0.53,
  };
  // Unique surface IDs share material batches even for the tiny vents.
  const at = (a: number, b: number, c: number): WearablePoint => [x + a * w, y + b * h, z + c * d];
  const panel = (
    name: string,
    finish: WearableFinish,
    a: number,
    b: number,
    c: number,
    sx: number,
    sy: number,
    sz: number,
    turns?: WearablePoint,
    power = 0.48,
  ) => {
    mesh.panel(name, finish, joint, at(a, b, c), [sx * w, sy * h, sz * d], power, turns);
  };
  const station = (b: number, rx: number, rz: number, dc = 0): WearableRing => [
    b * h,
    rx * w,
    rz * d,
    0,
    dc * d,
  ];
  mesh.loft(
    "dome",
    shell,
    joint,
    [x, y, z],
    [
      station(0.055, 0.69, 0.79, -0.05),
      station(0.164, 0.98, 0.94, -0.045),
      station(0.245, 0.985, 0.98, -0.053),
      station(0.425, 0.903, 0.968, -0.075),
      station(0.58, 0.886, 0.99, -0.071),
      station(0.685, 0.911, 1.008, -0.032),
      station(0.775, 0.846, 0.921, -0.071),
      station(0.859, 0.741, 0.818, -0.09),
      station(0.928, 0.592, 0.655, -0.1),
      station(0.973, 0.394, 0.436, -0.1),
      station(1, 0.123, 0.146, -0.099),
    ],
    0.93,
  );
  mesh.loft(
    "neck.seal",
    seal,
    joint,
    [x, y, z],
    [station(0.008, 0.61, 0.76), station(0.038, 0.834, 0.864), station(0.079, 0.835, 0.881)],
    0.9,
  );
  // The brow overlaps the dome, curving toward both temples as one lip.
  mesh.loft(
    "brow",
    seal,
    joint,
    [x, y, z],
    [
      station(0.638, 0.926, 1.045, 0.017),
      station(0.651, 0.93, 1.06, 0.018),
      station(0.688, 0.908, 1.053, 0.016),
    ],
    0.86,
  );
  mesh.loft(
    "mask",
    shell,
    joint,
    [x, y, z],
    [
      station(0.019, 0.26, 0.36, 0.48),
      station(0.077, 0.629, 0.63, 0.44),
      station(0.206, 0.876, 0.642, 0.453),
      station(0.275, 0.84, 0.56, 0.573),
      station(0.406, 0.765, 0.45, 0.572),
      station(0.531, 0.827, 0.404, 0.576),
      station(0.636, 0.855, 0.418, 0.576),
    ],
    0.69,
  );
  mesh.loft(
    "bridge",
    shell,
    joint,
    [x, y, z],
    [
      station(0.328, 0.52, 0.2, 1.013),
      station(0.444, 0.215, 0.178, 1.057),
      station(0.494, 0.117, 0.117, 0.983),
      station(0.624, 0.066, 0.064, 0.941),
    ],
    0.66,
  );
  const rake = (value(v, "lensTilt") * Math.PI) / 180;
  for (const side of [-1, 1]) {
    const id = side < 0 ? "right." : "left.";
    const yaw = side * 0.34;
    // Pointed inner corner and dropped outer corner. Reflect the station
    // centre rather than reversing CCW triangle order.
    const optic = (name: string, finish: WearableFinish, depth: number, scale: number) => {
      const row = (a: number, b: number, c: number): WearableRing => [
        a * h * scale,
        b * w * scale,
        0.071 * d,
        side * c * w,
        0,
      ];
      mesh.loft(
        id + name,
        finish,
        joint,
        at(side * 0.425, 0.564, depth),
        [
          row(-0.067, 0.13, 0.103),
          row(-0.049, 0.235, 0.062),
          row(0.011, 0.342, 0),
          row(0.052, 0.331, -0.014),
          row(0.067, 0.232, -0.04),
        ],
        0.52,
        [0, yaw, -side * rake],
      );
    };
    optic("socket", recess, 0.893, 1.11);
    optic("lens", lens, 0.944, 1);
    panel(
      id + "cheek.well",
      recess,
      side * 0.585,
      0.424,
      0.85,
      0.493,
      0.149,
      0.198,
      [0, yaw, -side * 0.16],
      0.67,
    );
    mesh.loft(
      id + "cheek",
      shell,
      joint,
      at(side * 0.583, 0.39, 0.803),
      [
        [-0.081 * h, 0.173 * w, 0.123 * d],
        [-0.018 * h, 0.277 * w, 0.196 * d],
        [0.042 * h, 0.242 * w, 0.185 * d],
        [0.065 * h, 0.174 * w, 0.162 * d],
      ],
      0.69,
      [0, yaw, -side * 0.24],
    );
    panel(id + "cheek.rim", shell, side * 0.814, 0.513, 0.628, 0.124, 0.206, 0.264, [
      0,
      side * 0.62,
      -side * 0.13,
    ]);
    // A sloped grille with individual teeth flush against each side.
    const slope = side * 0.612;
    panel(
      id + "frown",
      seal,
      side * 0.266,
      0.361,
      1.167,
      0.739,
      0.034,
      0.112,
      [0, side * 0.34, -slope],
      0.32,
    );
    const count = value(v, "teeth");
    if (mesh.level < 2)
      for (let i = 0; i < count; i++) {
        const f = (i + 0.5) / count;
        // Evaluate the sloped rail itself, so bars stay embedded when a
        // different head aspect ratio changes the projected Y and Z.
        const run = 0.739 * (f - 0.5),
          across = run * Math.cos(0.34);
        panel(
          id + "tooth." + String(i),
          p.alloy,
          side * (0.266 + across * Math.cos(slope)),
          0.361 - (across * Math.sin(Math.abs(slope)) * w) / h,
          1.212 - (run * Math.sin(0.34) * w) / d,
          0.057,
          0.034,
          0.053,
          [0, side * 0.34, -slope],
          0.46,
        );
      }
    // Flared tubes sweep backward to the independently fitted ear discs.
    // Longitudinal loft: rotate Y into Z; the changing X offset sweeps
    // from the temple past the cheek toward the inset terminal bezel.
    const sweep = (c: number, a: number, b: number, r: number): WearableRing => [
      c * d,
      r * w,
      r * 0.426 * h,
      side * a * w,
      -b * h,
    ];
    mesh.loft(
      id + "tube",
      shell,
      joint,
      at(0, 0, 0),
      [
        sweep(-0.244, 0.786, 0.282, 0.108),
        sweep(-0.07, 0.863, 0.261, 0.169),
        sweep(0.297, 0.823, 0.243, 0.206),
        sweep(0.641, 0.764, 0.21, 0.212),
        sweep(0.855, 0.631, 0.178, 0.232),
        sweep(1.006, 0.504, 0.151, 0.259),
        sweep(1.118, 0.447, 0.145, 0.237),
        sweep(1.196, 0.41, 0.146, 0.178),
      ],
      1,
      [Math.PI / 2, 0, 0],
    );
    mesh.loft(
      id + "jaw",
      shell,
      joint,
      at(side * 0.458, 0.167, 0.883),
      [
        [-0.111 * h, 0.139 * w, 0.158 * d],
        [-0.083 * h, 0.241 * w, 0.209 * d],
        [-0.023 * h, 0.306 * w, 0.264 * d],
        [0.061 * h, 0.277 * w, 0.232 * d],
        [0.104 * h, 0.172 * w, 0.15 * d],
      ],
      0.91,
      [0.098, side * 0.32, -side * 0.05],
    );
    const vents = value(v, "slots");
    if (mesh.level < 2)
      for (let i = 0; i < vents; i++) {
        const t = (i + 0.5) / vents;
        panel(
          id + "vent." + String(i),
          seal,
          side * (0.858 + 0.142 * t + 0.125 * t * (1 - t)),
          0.215 + 0.032 * t,
          0.786 - 0.388 * t,
          0.063,
          0.054,
          0.022,
          [0.095, -side * 0.29, -side * 0.22],
        );
      }
    // Rotate the cylinder axis from Y to +Z for the two lower terminals.
    const terminal = (
      name: string,
      finish: WearableFinish,
      r: number,
      c: number,
      depth: number,
    ) => {
      mesh.panel(
        id + name,
        finish,
        joint,
        at(side * 0.417, 0.147, c),
        [2 * r * w, depth * d, 2 * r * w],
        1,
        [Math.PI / 2, side * 0.13, 0],
      );
    };
    terminal("rim", recess, 0.15, 1.166, 0.122);
    terminal("port", seal, 0.125, 1.203, 0.099);
    if (mesh.level < 2) terminal("insert", p.alloy, 0.071, 1.25, 0.016);
    // Embed the largest ring below the side wall, leaving only the
    // shallow domed ear cap exposed instead of a separate cylinder.
    mesh.loft(
      id + "ear",
      shell,
      joint,
      at(side * 0.83, 0.426, -0.014),
      [
        [-0.12 * w, 0.308 * w, 0.279 * d],
        [0.045 * w, 0.288 * w, 0.289 * d],
        [0.107 * w, 0.232 * w, 0.226 * d],
        [0.135 * w, 0.166 * w, 0.175 * d],
        [0.14 * w, 0.147 * w, 0.156 * d],
      ],
      1,
      [0, 0, (-side * Math.PI) / 2],
    );
    panel(id + "ear.tab", recess, side * 0.969, 0.46, 0.013, 0.044, 0.077, 0.295);
    if (mesh.level === 0)
      for (let i = 0; i < 4; i++)
        panel(
          id + "ear.mark." + String(i),
          seal,
          side * 0.993,
          0.46,
          0.115 - 0.067 * i,
          0.011,
          0.061,
          0.016,
        );
    panel(id + "temple", recess, side * 0.85, 0.732, 0.168, 0.034, 0.074, 0.314, [
      0,
      side * 0.14,
      side * 0.347,
    ]);
  }
  mesh.loft(
    "vocoder",
    seal,
    joint,
    [x, y, z],
    [
      station(0.037, 0.218, 0.113, 1.01),
      station(0.091, 0.245, 0.145, 1.135),
      station(0.197, 0.177, 0.132, 1.167),
      station(0.283, 0.099, 0.085, 1.124),
    ],
    0.53,
  );
  if (mesh.level < 2)
    for (let i = -2; i <= 2; i++)
      panel(
        "vocoder.rib." + String(i + 2),
        seal,
        0.058 * i,
        0.157,
        1.285,
        0.044,
        0.195 - 0.019 * Math.abs(i),
        0.041,
        [0.086, 0, -i * 0.04],
        0.57,
      );
}
