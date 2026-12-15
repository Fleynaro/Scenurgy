import type { GalleryValues } from "@scenurgy/asset-sdk";

export type LightKind = "wall-oil-lantern" | "sheltered-brazier";
export type PeriodLightMode = "auto" | "on" | "off";
/** Geometry control declarations; authored metric conversion lives in the SDK workshop. */
const millimetres = (lo: number, hi: number, initial: number, help: string) =>
  [lo, hi, initial, 1, "mm", help] as const;
const scalar = (lo: number, hi: number, initial: number, step: number, help: string) =>
  [lo, hi, initial, step, "", help] as const;
export const lanternDials = {
  width: millimetres(120, 236, 172, "Width of the protective glass cage."),
  depth: millimetres(106, 215, 147, "Depth of the case along the wall normal."),
  height: millimetres(165, 342, 228, "Height of the framed glazing."),
  post: millimetres(7, 15, 10, "Thickness of the four corner bars."),
  roof: millimetres(44, 112, 72, "Tapered weather cap."),
  crossbars: scalar(0, 3, 1, 1, "Independent horizontal pane guard count."),
  ventCount: scalar(4, 11, 6, 1, "Number of small cap relief marks."),
  arm: millimetres(45, 124, 84, "Clearance from wall plane to rear of cage."),
  plateWidth: millimetres(85, 162, 108, "Width of the wall bearing plate."),
  plateHeight: millimetres(185, 317, 254, "Height of the wall bearing plate."),
  strap: millimetres(12, 24, 17, "Arm and hanger metal stock."),
  flame: millimetres(19, 58, 33, "Visual height of a sheltered flame."),
};
export const brazierDials = {
  radius: millimetres(162, 337, 229, "Radius of the cast bowl at the rim."),
  stand: millimetres(117, 294, 167, "Stone-supported frame height."),
  bowl: millimetres(112, 187, 139, "Height of the hollow bowl."),
  rim: millimetres(12, 27, 17, "Section at the lip."),
  legs: scalar(3, 4, 3, 1, "Number of splayed supports."),
  vents: scalar(0, 9, 6, 1, "Decorative relief fasteners around the bowl."),
};
export const fireDials = {
  heat: scalar(0, 1, 0.54, 0.01, "Warmth of the flame tint, never a cool electrical setting."),
  brightness: scalar(0, 1, 0.56, 0.01, "Relative output, with zero extinguishing the flame."),
};

/** @param balance - Unit flame tint. @returns A bounded warm sRGB pigment,
 * not a calibrated black-body CCT or a white balance for the scene. */
export function fireColour(balance: number) {
  return 0xff0000 + Math.round(129 + balance * 78) * 0x100 + Math.round(48 + balance * 74);
}
/** @param mode - Explicit runtime policy. @param darkness - Host night
 * factor in [0,1]. @param brightness - Artist rating, not a light switch.
 * @returns Continuous relative output. Auto is dark by day, not baked per mesh. */
export function periodLightPower(mode: PeriodLightMode, darkness: number, brightness: number) {
  const unit = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
  const n = unit(darkness),
    power = n * n * (3 - 2 * n);
  return unit(brightness) * (mode === "on" ? 1 : mode === "auto" ? power : 0);
}
export type PeriodLightPoint = Readonly<{
  /** Optical centre local to the same pin, metres. +Z outwards from wall. */
  x: number;
  y: number;
  z: number;
  /** Maximum presentation distance, metres. Not permission to use more lights. */
  range: number;
  /** Cosmetic point intensity rating; scale by current policy once. */
  candela: number;
  /** Positive rated material emission for the selected owner. */
  emission: number;
  color: number;
  mode: PeriodLightMode;
  brightness: number;
  part: string;
}>;

/** @param p - Resolver-produced scalar metadata. @returns A small, checked
 * practical for a host's shared light pool, or none for unrelated placements. */
export function periodLightPoint(p: GalleryValues | undefined): PeriodLightPoint | undefined {
  if (!p || p.periodLight !== true) return;
  const {
    lampX: x,
    lampY: y,
    lampZ: z,
    lampRange: range,
    lampCandela: candela,
    lampEmission: emission,
    lightColor: color,
    lightMode: mode,
    brightness,
    lightPart: part,
  } = p;
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    typeof z !== "number" ||
    !Number.isFinite(x + y + z) ||
    typeof range !== "number" ||
    !(range > 0 && range <= 8) ||
    typeof candela !== "number" ||
    !(candela > 0 && candela <= 3) ||
    typeof emission !== "number" ||
    !(emission > 0 && emission <= 8) ||
    typeof color !== "number" ||
    !Number.isInteger(color) ||
    color < 0xff7830 ||
    color > 0xffd078 ||
    typeof brightness !== "number" ||
    !(brightness >= 0 && brightness <= 1) ||
    (part !== "fire.flame" && part !== "fire.coals") ||
    (mode !== "auto" && mode !== "on" && mode !== "off")
  )
    return;
  return { x, y, z, range, candela, emission, color, mode, brightness, part };
}

/** Geometry-independent attachment check inputs, in world projection metres.
 * The caller still has to measure the parent wall and verify the clear slab. */
export type LanternSeat = Readonly<{
  /** Optic and case projection start from a backing plane on +Z. */
  normal: readonly [0, 0, 1];
  /** Local bearing centre, metres above the instance grade. */
  center: readonly [number, number, 0];
  /** Half-width and half-height of the full flat rear cap. */
  half: readonly [number, number];
  /** Max occupied depth measured by the builder, in metres. */
  reach: number;
}>;

/** Static point coordinates in the raw millimetre workshop.
 * Keep these expressions single-source: mesh, gallery and vector agree. */
export const lampSurvey = {
  wall(
    p: Readonly<{ height: number; plateHeight: number; arm: number; depth: number; flame: number }>,
  ) {
    return {
      z: p.arm + p.depth * 0.5,
      y: 58 + p.flame * 0.39,
      plate: p.plateHeight * 0.5 + 26,
      range: 2.5,
      candela: 0.54,
      emission: 2.1,
      part: "fire.flame",
    } as const;
  },
  bowl(p: Readonly<{ stand: number; bowl: number }>) {
    const ash = p.stand + p.bowl * 0.54;
    return {
      z: 0,
      y: ash + 61,
      ash,
      range: 3.7,
      candela: 1.16,
      emission: 1.45,
      part: "fire.coals",
    } as const;
  },
};
