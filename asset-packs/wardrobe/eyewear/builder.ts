import {
  WearableMesh,
  wearableColor,
  type GalleryField,
  type WearableBuilder,
  type WearableFitContext,
  type WearableFinish,
  type WearablePoint,
  type WearableRing,
} from "@scenurgy/asset-sdk";
import { dial, dye, num, strip } from "../notions";

/** Rimless eyewear hung from the actual eye and ear sockets. There is no
 * hidden face replacement: expressions and the original corneas stay live. */
export class Glasses implements WearableBuilder {
  readonly id = "wardrobe.glasses";
  readonly name = "Transit • glasses";
  readonly description =
    "Tinted or clear lenses, brow bridge and individual temples fitted to eye and ear anchors.";
  readonly tags = ["eyewear", "sunglasses", "accessory", "glasses"];
  readonly slots = ["body:eyewear"];
  readonly category = "accessory";
  readonly strategy = "rigid-socket";
  readonly layer = "accessory";
  readonly coverage = [];
  readonly anchors = ["head", "leftEye", "rightEye", "leftEar", "rightEar"];
  readonly clearance = 0.004;
  readonly thickness = 0.002;
  readonly fields: readonly GalleryField[] = [
    {
      kind: "select",
      key: "cut",
      label: "Lens cut",
      options: [
        { value: "oval", label: "Oval" },
        { value: "square", label: "Square" },
        { value: "drop", label: "Aviator" },
      ],
    },
    dye("metal", "Frame"),
    dye("tint", "Glass"),
    dial("opacity", "Lens tint", 8, 100),
    dial("span", "Lens width", 68, 98),
    dial("rise", "Lens height", 38, 85),
    dial("offset", "Nose stand-off", 5, 22, "mm"),
    dial("lift", "Brow lift", -6, 7, "mm"),
    dial("frame", "Rim gauge", 1, 5, "mm"),
    dial("shine", "Polish", 0, 100),
    { kind: "toggle", key: "brow", label: "Full brow bar" },
  ];
  readonly defaults = {
    cut: "drop",
    metal: 0x202733,
    tint: 0x195161,
    opacity: 82,
    span: 92,
    rise: 64,
    offset: 11,
    lift: 0,
    frame: 3,
    shine: 65,
    brow: true,
  };
  readonly presets = [
    { name: "Sea glass", description: "Dark teal, drop lenses", values: this.defaults },
    {
      name: "Reading",
      description: "A light brushed wire and clear oval lenses",
      values: {
        ...this.defaults,
        cut: "oval",
        opacity: 12,
        tint: 0xc6e3eb,
        metal: 0xa46338,
        frame: 2,
        brow: false,
      },
    },
    {
      name: "Dusk",
      description: "Square smoke lenses with a graphite bar",
      values: {
        ...this.defaults,
        cut: "square",
        tint: 0x39152e,
        metal: 0x161520,
        opacity: 90,
        rise: 52,
        frame: 4,
      },
    },
  ];
  /** @param ctx - Admitted controls, bind anchors and current LOD.
   * @returns Rigid lens, hinge and temple ranges on one head joint. */
  build(ctx: WearableFitContext) {
    const { values: v } = ctx,
      mesh = new WearableMesh(ctx.body.level);
    const joint = ctx.joint(ctx.anchor("head").joint);
    const lens: WearableFinish = {
      material: "transit.glass",
      color: wearableColor(num(v, "tint")),
      opacity: num(v, "opacity") / 100,
      roughness: 0.13,
      clearFinish: 0.75,
    };
    const frame: WearableFinish = {
      material: "transit.frame",
      color: wearableColor(num(v, "metal")),
      metallic: 0.68,
      roughness: 0.81 - num(v, "shine") * 0.007,
    };
    const left = ctx.anchor("leftEye").at,
      right = ctx.anchor("rightEye").at;
    const pitch = left[0] - right[0];
    if (pitch < 0.01) throw RangeError("Paired eye anchors too close for Transit frames");
    // Leave a nasal bridge even at maximum aspect ratio. The lens spans are
    // fractions of measured interpupillary spacing, not a fixed human size.
    const radius = Math.min(0.49, num(v, "span") / 200) * pitch,
      h = (pitch * num(v, "rise")) / 200;
    const gauge = num(v, "frame") / 1000,
      z = Math.max(left[2], right[2]) + num(v, "offset") / 1000;
    const lift = num(v, "lift") / 1000,
      bx = (left[0] + right[0]) / 2;
    const bridge: WearablePoint = [bx, (left[1] + right[1]) / 2 + lift + h * 0.48, z + 0.004];
    for (const side of ["left", "right"]) {
      const dir = side === "left" ? 1 : -1;
      const [x, y] = ctx.anchor(side + "Eye").at;
      const ear = ctx.anchor(side + "Ear").at;
      // Use a short circumferential loft rather than a transparent box. At
      // coarser levels fewer latitude samples keep the full extrema intact.
      const rows: WearableRing[] = [];
      const count = mesh.level === 0 ? 12 : mesh.level === 1 ? 8 : 4;
      for (let i = 0; i <= count; i++) {
        const t = (i * 2) / count - 1;
        const r = v.cut === "square" ? 0.98 - 0.17 * Math.abs(t) ** 6 : Math.sqrt(1 - 0.97 * t * t);
        rows.push([
          h * t,
          radius * r,
          0.0018,
          v.cut === "drop" ? dir * radius * 0.16 * (1 - t) * 0.5 : 0,
        ]);
      }
      const hinge: WearablePoint = [x + dir * radius * 0.91, y + lift + h * 0.45, z];
      mesh.loft(side + ".lens", lens, joint, [x, y + lift, z], rows, 0.4);
      strip(
        mesh,
        side + ".bridge",
        frame,
        joint,
        bridge,
        [x - dir * radius * 0.78, y + lift + h * 0.31, z],
        gauge,
        gauge,
      );
      strip(
        mesh,
        side + ".temple",
        frame,
        joint,
        hinge,
        [ear[0] + dir * gauge, ear[1] + 0.009, ear[2] - 0.014],
        gauge * 1.3,
        gauge,
      );
      if (v.brow)
        strip(
          mesh,
          side + ".brow",
          frame,
          joint,
          [x - dir * 0.72 * radius, y + lift + h * 0.8, z + 0.0015],
          [hinge[0], y + lift + h * 0.78, z + 0.0015],
          gauge * 1.5,
          gauge,
        );
      if (mesh.level < 2)
        mesh.panel(side + ".hinge", frame, joint, hinge, [gauge * 2, h * 0.88, gauge * 2]);
    }
    return mesh.build();
  }
}
