import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import type { Socket } from "@scenurgy/levels-pack";
import { controls, type HallDetail } from "../halls/controls";

/** Independent measures in metres. Two opposed landings face a through-car.
 * Keep the same admission rules and material alphabet as other Temple halls. */
const profile = controls(
  {
    width: [6.6, 8.8, 0.1, 6.8, "Outer width (m)", "Landings"],
    depth: [3.8, 6, 0.1, 4, "Shaft depth (m)", "Well"],
    height: [4.3, 6, 0.1, 4.8, "Lobby height (m)", "Landings"],
    approach: [3.4, 7, 0.1, 4, "Lobby length (m)", "Landings"],
    rise: [7, 40, 0.05, 18.9, "Distance between stops (m)", "Well"],
    pit: [0.6, 2, 0.1, 1, "Pit depth (m)", "Well"],
    bands: [3, 20, 1, 8, "Shaft courses", "Well"],
    doorWidth: [1.6, 2.4, 0.05, 2.1, "Car door width (m)", "Car"],
    doorHeight: [2.2, 2.9, 0.05, 2.6, "Car door height (m)", "Car"],
    landing: [1, 2, 1, 1, "Parked at (1 low, 2 high)", "Car"],
    ribs: [3, 14, 1, 7, "Cabin ceiling ribs", "Car"],
    flutes: [6, 16, 1, 10, "Pilaster fluting", "Landings"],
    stripe: [0.5, 1, 0.05, 0.85, "Runner / entry width", "Landings"],
  },
  {
    wall: 0xa7947d,
    floor: 0xb3a18a,
    trim: 0xd5c6ad,
    stone: 0x65534c,
    fabric: 0x244fa9,
    gold: 0xc4a16b,
    inlay: 0x393544,
    grain: 0.14,
    softLight: 0xffe2b0,
    coolLight: 0x77d6ed,
  },
);

// The second landing is structural, not an optional exterior view.
type Internal = typeof profile.defaults;
export type LiftSettings = Omit<Internal, "rearExit" | "nightSky" | "glass" | "opacity"> & {
  readonly openParked: boolean;
};
export const liftFields = profile.fields.filter(
  (f) => !["rearExit", "nightSky", "glass", "opacity"].includes(f.key),
);
const initial = Object.fromEntries(
  liftFields.map(({ key }) => [key, profile.defaults[key as keyof Internal]]),
);
liftFields.push({
  key: "openParked",
  kind: "toggle",
  label: "Open only at parked car",
  group: "Car",
});
/** @param edits - Sparse dimension, ornament, material and stop edits.
 * @returns A bounded complete Models draft without room-only switches. */
export function liftSettings(edits: Partial<LiftSettings> = {}): LiftSettings {
  return checkedGalleryValues(
    { fields: liftFields },
    { ...initial, cutaway: false, openParked: true, ...edits },
  ) as LiftSettings;
}
/** @param lod - Resident tier. @param edits - Script or Gallery controls.
 * @returns A floor-centred plan. The service stop and the walking mouth
 * are intentionally different frames: no Levels agent can enter the void. */
export function planTempleLift(lod: HallDetail, edits: Partial<LiftSettings> = {}) {
  const c = liftSettings({ ...edits, lod });
  const half = c.width / 2,
    well = c.depth / 2,
    end = well + c.approach;
  const stops = ([-1, 1] as const).map((side, i) => {
    const y = i * c.rise;
    const id = side < 0 ? "lower" : "upper";
    const mouth: Socket = {
      via: id,
      at: [0, y, side * end],
      yaw: (side * Math.PI) / 2,
      width: c.portalWidth,
      height: c.portalHeight,
      profile: "square",
    };
    return {
      id,
      side,
      floor: y,
      level: i + 1,
      parked: i + 1 === c.landing,
      closed: i + 1 !== c.landing || !c.openParked,
      mouth,
    };
  });
  return {
    c,
    half,
    well,
    end,
    stops,
    // Fixed radial clearances leave both guide rails outside the car.
    carX: half - 0.68,
    carZ: well - 0.18,
    carY: c.doorHeight + 0.43,
    // Only used as the painter and contact writer's shared palette.
    stock: profile.resolve({
      ...Object.fromEntries(Object.keys(initial).map((k) => [k, c[k as keyof LiftSettings]])),
      rearExit: false,
      nightSky: false,
    }),
  };
}
export type LiftPlan = ReturnType<typeof planTempleLift>;
export type LiftStop = LiftPlan["stops"][number];
