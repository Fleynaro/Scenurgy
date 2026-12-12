import {
  wearableBounds,
  WearableMesh,
  wearableColor,
  type WearableFitContext,
  type WearableBuilder,
  type GalleryField,
  type WearableFinish,
  type WearablePoint,
} from "@scenurgy/asset-sdk";
import { dial, dye, num, textile, strip, frontAt } from "../notions";

/** The back pocket, flap and yoke belong to one portable wearable, not the
 * torso supplying its bind-space geometry. No cloth simulation is implied. */
export class Backpack implements WearableBuilder {
  readonly id = "wardrobe.backpack";
  readonly name = "Passage • daypack";
  readonly description =
    "Commuter daypack with articulated shoulder webbing, roll-top option and divided rear pockets.";
  readonly tags = ["bag", "travel", "backpack", "accessory"];
  readonly slots = ["body:back"];
  readonly category = "backpack";
  readonly strategy = "landmark";
  readonly layer = "accessory";
  readonly coverage = ["chest"];
  // The hold and all its fittings are rigid unless explicitly sewn to
  // the harness. A rear mount may compress its foam seat by at most 1 mm.
  readonly occupied = {
    region: "chest",
    required: ["hold", "lid"],
    mount: { axis: 2, sign: -1, reserve: ["dorsalFin"], seating: 0.001 },
    roles: {
      "carrier.pad": "seat",
      ...Object.fromEntries(
        ["left", "right"].flatMap((side) =>
          [
            "pad",
            "yoke",
            "side",
            "return",
            ...Array.from({ length: 7 }, (_, i) => "strap." + String(i + 1)),
          ].map((suffix) => [side + "." + suffix, "webbing"] as const),
        ),
      ),
    },
  } as const;
  readonly anchors = ["chest", "leftShoulder", "rightShoulder"];
  readonly clearance = 0.002;
  readonly thickness = 0.005;
  readonly fields: readonly GalleryField[] = [
    dye("canvas", "Canvas"),
    dye("webbing", "Webbing"),
    dye("cap", "Flap"),
    dye("buckle", "Clips"),
    dial("width", "Width", 48, 94),
    dial("height", "Height", 72, 132),
    dial("depth", "Depth", 65, 180, "mm"),
    dial("rise", "Lift", -50, 50, "mm"),
    dial("strap", "Shoulder width", 20, 50, "mm"),
    dial("pockets", "Cargo pockets", 0, 3, ""),
    dial("roughness", "Canvas roughness", 15, 99),
    { kind: "toggle", key: "roll", label: "Rolled mouth" },
    { kind: "toggle", key: "clips", label: "Twin buckles" },
  ];
  readonly defaults = {
    canvas: 0x38576a,
    webbing: 0x242b35,
    cap: 0xc48b50,
    buckle: 0xd6c7b2,
    width: 78,
    height: 110,
    depth: 103,
    rise: 0,
    strap: 32,
    pockets: 2,
    roughness: 79,
    roll: true,
    clips: true,
  };
  readonly presets = [
    { name: "Fjord", description: "Waxed fabric and a rolled ochre top", values: this.defaults },
    {
      name: "Day trip",
      description: "Compact bright travel pack",
      values: {
        ...this.defaults,
        canvas: 0xa03732,
        cap: 0x5a212d,
        height: 84,
        width: 60,
        pockets: 1,
        depth: 77,
        roll: false,
      },
    },
  ];
  /** @param ctx - Actual wearer profile and measured previous layer allowance.
   * @returns A rigid rear bag and a shaped shoulder harness on that rig. */
  build(ctx: WearableFitContext) {
    const { values: v } = ctx,
      mesh = new WearableMesh(ctx.body.level);
    const torso = ctx.meshes("chest"),
      b = wearableBounds(torso);
    const joint = ctx.joint(ctx.anchor("chest").joint),
      gap = ctx.offset("chest");
    const w = (b.width * num(v, "width")) / 100,
      h = (b.height * num(v, "height")) / 100,
      d = num(v, "depth") / 1000;
    // Retain the layered cloth allowance as a lower bound. The actual rear
    // support can project much further: a 2 mm clearance with 1 mm in
    // reserve for quantisation, or 9 mm for the rigid adapter's webbing.
    if (!ctx.mount) throw Error("Missing rear load support");
    const { plane, support } = ctx.mount;
    const front = Math.min(b.back - gap, plane - (support ? 0.009 : this.clearance + 0.001));
    const x = b.x,
      y = b.top - h * 0.54 + num(v, "rise") / 1000,
      z = front - d / 2;
    const rear = z - d / 2,
      strap = num(v, "strap") / 1000;
    const stock = textile(v, "canvas", num(v, "roughness") / 100, mesh.level);
    const cap = textile(v, "cap", 0.68, mesh.level),
      tape = textile(v, "webbing", 0.81, mesh.level);
    const buckle: WearableFinish = {
      color: wearableColor(num(v, "buckle")),
      material: "passage.buckle",
      roughness: 0.29,
      metallic: 0.68,
    };
    mesh.loft(
      "hold",
      stock,
      joint,
      [x, y, z],
      [
        [-0.5 * h, 0.38 * w, 0.42 * d],
        [-0.44 * h, 0.5 * w, 0.5 * d],
        [0.24 * h, 0.49 * w, 0.5 * d],
        [0.45 * h, 0.43 * w, 0.4 * d],
      ],
      0.47,
    );
    mesh.panel("lid", cap, joint, [x, y + h * 0.33, z - 0.035 * d], [0.94 * w, 0.27 * h, d], 0.52);
    if (v.roll)
      mesh.panel("roll", cap, joint, [x, y + h * 0.47, z], [0.54 * d, w, 0.54 * d], 1, [
        0,
        0,
        Math.PI / 2,
      ]);
    const count = num(v, "pockets");
    for (let i = 0; i < count; i++) {
      const pocket = (0.85 * w) / count,
        cx = x + pocket * (i + 0.5 - count / 2);
      mesh.panel(
        "pocket." + String(i),
        stock,
        joint,
        [cx, y - h * 0.21, rear],
        [pocket * 0.95, h * 0.39, 0.44 * d],
      );
      if (mesh.level < 2)
        mesh.panel(
          "pocket." + String(i) + ".flap",
          cap,
          joint,
          [cx, y - h * 0.065, rear - 0.163 * d],
          [pocket * 0.95, h * 0.101, 0.17 * d],
        );
    }
    // A rigid host takes a quick-release carrier rather than shoulder
    // straps routed through its plates. The support is a measured vertex:
    // put the centre of the soft seat there and embed just 0.75 mm. The
    // opposite end overlaps the straps by more than their half-thickness.
    if (support) {
      const end = plane + 0.00075,
        start = front - 0.009;
      mesh.panel(
        "carrier.pad",
        tape,
        joint,
        [support[0], support[1], (start + end) / 2],
        [strap * 1.25, h * 0.105, end - start],
        0.46,
      );
    }
    const fin =
      !support && ctx.body.regions.dorsalFin?.length
        ? wearableBounds(ctx.meshes("dorsalFin"))
        : undefined;
    for (const side of ["left", "right"]) {
      const dir = side === "left" ? 1 : -1;
      const sx = x + dir * w * 0.26;
      if (v.clips) {
        mesh.panel(
          side + ".tab",
          tape,
          joint,
          [sx, y + 0.189 * h, rear - 0.026 * d],
          [w * 0.09, 0.27 * h, 0.012],
        );
        mesh.panel(
          side + ".clasp",
          buckle,
          joint,
          [sx, y + 0.15 * h, rear - 0.009],
          [w * 0.122, 0.075 * h, 0.012],
        );
      }
      if (support) {
        // Crossed tapes share the load joint. Insert each tip 14 mm
        // inside the hold, past the faceted far-LOD side bevel. At the
        // seat end allow up to 6 mm for half-thickness and strip overlap.
        const seat: WearablePoint = [support[0], support[1], front + 0.002];
        strip(
          mesh,
          side + ".yoke",
          tape,
          joint,
          seat,
          [sx, y + h * 0.16, front - 0.014],
          strap,
          0.008,
        );
        strip(
          mesh,
          side + ".return",
          tape,
          joint,
          seat,
          [sx, y - h * 0.26, front - 0.014],
          strap,
          0.008,
        );
        continue;
      }
      // The two lateral spacers leave the midline free. A growth wider
      // than this aisle needs another carrier rather than a hidden mesh.
      if (fin && (dir > 0 ? fin.right >= sx - w * 0.09 : fin.left <= sx + w * 0.09))
        throw Error("No room beside dorsal growth for backpack webbing");
      const padBack = front - 0.019,
        padFront = b.back - gap + 0.023;
      // Spacer pads bridge the flat bag and the curved back on either side
      // of the spine; attach them to the same joint as the load.
      mesh.panel(
        side + ".pad",
        tape,
        joint,
        [sx, y + h * 0.025, (padBack + padFront) / 2],
        [w * 0.18, h * 0.68, padFront - padBack],
        0.76,
      );
      const shoulder = ctx.anchor(side + "Shoulder");
      const bone = ctx.joint(shoulder.joint);
      const ax = x + dir * b.width * 0.28;
      const shoulderY = b.top + gap - b.height * 0.053;
      const apex: WearablePoint = [ax, shoulderY, shoulder.at[2] - 0.011];
      strip(mesh, side + ".yoke", tape, bone, [sx, y + h * 0.28, z], apex, strap, 0.009);
      // The front webbing follows depth samples, rather than a straight chord
      // through the chest. Every sample still belongs to the same stable side.
      let from = apex;
      const steps = mesh.level === 0 ? 7 : mesh.level === 1 ? 5 : 3;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps,
          u = ax + dir * b.width * 0.06 * t;
        const py = b.top - b.height * (0.031 + 0.79 * t);
        const to: WearablePoint = [u, py, frontAt(torso, u, py, b.front * 0.58) + gap];
        strip(
          mesh,
          side + ".strap." + String(i),
          tape,
          i === 1 ? bone : joint,
          from,
          to,
          strap,
          0.009,
        );
        from = to;
      }
      const flank: WearablePoint = [x + dir * (b.width / 2 + gap), from[1] - h * 0.11, b.z];
      strip(mesh, side + ".side", tape, joint, from, flank, strap * 0.62, 0.007);
      strip(mesh, side + ".return", tape, joint, flank, [sx, y - h * 0.36, z], strap * 0.62, 0.007);
    }
    return mesh.build();
  }
}
