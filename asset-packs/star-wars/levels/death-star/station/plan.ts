import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import type { AssetBounds, GalleryField } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

/** Form families choose construction algorithms, not fixed arrangements. The
 * two passages share the very same wall, aperture and lamp emitters. */
export const stationKinds = [
  "corridor",
  "stair",
  "spine",
  "briefing",
  "operations",
  "instrument",
  "control",
  "service",
  "shaft",
] as const;
export type StationKind = (typeof stationKinds)[number];
export type StationDetail = 0 | 1 | 2;
/** Scalar UI domains: low, high, slider step, nominal, label, group.
 * Arbitrary metric dimensions are allowed through the planner, so a
 * builder can close real scene seams without quantizing the last span. */
const stock = {
  width: [6, 36, 0.1, 6, "Clear envelope X (m)", "Envelope"],
  depth: [6, 36, 0.1, 12, "Through length Z (m)", "Envelope"],
  height: [4.5, 9, 0.1, 5, "Headroom (m)", "Envelope"],
  rise: [0.5, 9, 0.1, 4.8, "Deck difference (m)", "Stair"],
  pitch: [1.5, 4, 0.1, 2.4, "Plate pitch (m)", "Lining"],
  reveal: [0.04, 0.32, 0.01, 0.16, "Frame depth (m)", "Lining"],
  slats: [1, 6, 1, 4, "Vent blades", "Lining"],
  lamps: [0, 5, 1, 2, "Light banks per wall span", "Light"],
  cells: [2, 8, 1, 5, "Cells per lamp row", "Light"],
  warmth: [0, 1, 0.05, 0.65, "Amber fraction", "Light"],
  intensity: [0, 3, 0.05, 1.35, "Lamp output", "Light"],
  pipes: [1, 5, 1, 3, "Service conduits", "Plant"],
  consoles: [1, 6, 1, 4, "Display banks", "Stations"],
  radius: [1.4, 2.3, 0.05, 2, "Instrument radius (m)", "Stations"],
  steel: [0, 0xffffff, 1, 0x77808f, "Machined alloy", "Finish"],
  enamel: [0, 0xffffff, 1, 0x484d59, "Panel enamel", "Finish"],
  deck: [0, 0xffffff, 1, 0x393c47, "Deck coating", "Finish"],
  accent: [0, 0xffffff, 1, 0xd04532, "Service code", "Finish"],
  wear: [0, 1, 0.01, 0.22, "Surface wear", "Finish"],
  polish: [0, 1, 0.01, 0.43, "Floor polish", "Finish"],
  seed: [0, 65535, 1, 932, "Strip pattern seed", "Finish"],
  lod: [0, 2, 1, 0, "Visual detail", "View"],
} as const;
const flags = {
  left: "West passage",
  right: "East passage",
  forward: "Back passage",
  shutters: "Closed hatches on unused walls",
  channel: "Optical ports across the well",
  cutaway: "Open for inspection",
};
export type StationControls = { readonly [K in keyof typeof stock]: number } & {
  readonly [K in keyof typeof flags]: boolean;
};
export type StationEdits = Partial<StationControls>;

/** @param kind - Component algorithm. @returns Its lower dimensions,
 * keeping instrument footprints outside the centred 4.2 m pedestrian axes. */
function extents(kind: StationKind) {
  const tower = kind === "shaft",
    small = kind === "corridor" || kind === "spine" || kind === "stair";
  const min = tower ? 28 : small ? 6 : 16;
  return { width: min, depth: min, height: tower ? 26 : 4.5 };
}
/** Independent defaults; the stair and shaft have prescribed topology. */
function defaults(kind: StationKind): StationControls {
  const min = extents(kind);
  return {
    ...Object.fromEntries(Object.entries(stock).map(([key, v]) => [key, v[3]])),
    width: min.width,
    depth: Math.max(min.depth, 12),
    height: Math.max(min.height, 5),
    warmth: kind === "spine" || kind === "stair" ? 0 : 0.65,
    left: kind === "shaft",
    right: kind === "shaft",
    forward: kind !== "shaft",
    shutters: kind === "corridor",
    channel: false,
    cutaway: false,
  } as StationControls;
}
/** @param kind - Individual card. @returns Only relevant editable primitives. */
export function stationFields(kind: StationKind): GalleryField[] {
  const min = extents(kind);
  const relevant = (key: string) => {
    if (key === "channel") return kind === "shaft";
    if (key === "left" || key === "right" || key === "forward")
      return kind !== "stair" && kind !== "shaft";
    if (key === "shutters") return kind !== "stair" && kind !== "shaft";
    if (key === "pipes") return kind === "service" || kind === "control";
    if (key === "radius") return kind === "briefing" || kind === "control";
    if (key === "consoles")
      return (
        kind === "operations" || kind === "control" || kind === "instrument" || kind === "briefing"
      );
    if (key === "rise") return kind === "stair";
    return true;
  };
  const fields: GalleryField[] = [];
  for (const [key, [lo, hi, step, , label, group]] of Object.entries(stock)) {
    if (!relevant(key)) continue;
    // A 6 m flight carries at most 2.88 m vertical travel with its landings.
    // The all-high corner is safe because its matching depth is 36 m.
    fields.push({
      kind: "range",
      key,
      label,
      group,
      step,
      min:
        key === "width"
          ? min.width
          : key === "depth"
            ? min.depth
            : key === "height"
              ? min.height
              : lo,
      max: key === "height" && kind === "shaft" ? 44 : hi,
      ...(hi === 0xffffff ? { display: "color" } : {}),
    });
  }
  for (const [key, label] of Object.entries(flags))
    if (relevant(key))
      fields.push({
        kind: "toggle",
        key,
        label,
        group: key === "cutaway" ? "View" : "Connections",
      });
  return fields;
}
/** @param kind - Module identity. @param edits - Hard overrides, never clipped.
 * @returns Local Y-up reservation, outward Levels openings and segregated
 * optical apertures. Front is −Z, positive turn towards +X in plan view.
 * Both stair landings are 0.75 m deep; every step has at most 180 mm
 * rise and at least 280 mm run, including the shortest permitted flight. */
export function planStationModule(kind: StationKind, edits: StationEdits = {}) {
  if (!stationKinds.includes(kind)) throw RangeError("Unknown station module");
  const c = { ...defaults(kind), ...edits };
  const min = extents(kind);
  for (const [k, v] of Object.entries(c)) {
    if (Object.hasOwn(flags, k)) {
      if (typeof v !== "boolean") throw RangeError("Invalid station switch: " + k);
      continue;
    }
    if (!Object.hasOwn(stock, k)) throw RangeError("Unknown station control: " + k);
    const [low, high, step] = stock[k as keyof typeof stock];
    if (
      typeof v !== "number" ||
      !Number.isFinite(v) ||
      v < (Object.hasOwn(min, k) ? min[k as keyof typeof min] : low) ||
      v > (k === "height" && kind === "shaft" ? 44 : high) ||
      (step === 1 && !Number.isInteger(v))
    )
      throw RangeError("Invalid station dimension: " + k);
  }
  const shaft = kind === "shaft",
    stair = kind === "stair";
  if (shaft && (!c.left || !c.right || c.forward))
    throw RangeError("Shaft needs opposing west/east thresholds");
  if (!shaft && c.channel) throw RangeError("The optical channel belongs below the shaft");
  if (stair && (c.left || c.right || !c.forward))
    throw RangeError("Use a landing to branch off the stair");
  const x = c.width / 2,
    z = c.depth / 2,
    rise = stair ? c.rise : 0,
    bottom = shaft ? -16 : 0;
  const steps = Math.ceil(rise / 0.18),
    landing = 0.75;
  if (steps * 0.28 > c.depth - 2 * landing + 1e-6)
    throw RangeError("Increase stair length to leave at least 280 mm on each tread");
  const ports: Socket[] = [];
  const open = (via: string, at: Vec3, yaw: number) => {
    ports.push({ via, at, yaw, width: 4.2, height: 3.8, profile: "square" });
  };
  if (!shaft) open("front", [0, 0, -z], -Math.PI / 2);
  if (c.forward) open("back", [0, rise, z], Math.PI / 2);
  if (c.left) open("west", [-x, 0, 0], Math.PI);
  if (c.right) open("east", [x, 0, 0], 0);
  const bounds: AssetBounds = { min: [-x, bottom, -z], max: [x, c.height + rise, z] };
  const windows = c.channel
    ? ([-1, 1] as const).map((sign) => ({
        at: [sign * x, -10, 0] as Vec3,
        normal: [sign, 0, 0] as Vec3,
        width: 6,
        height: 6,
      }))
    : [];
  return {
    kind,
    c,
    ports,
    bounds,
    x,
    z,
    steps,
    landing,
    rise,
    bottom,
    windows,
    attachments: ports.map((s) => passageAttachment("station", "station." + s.via, s)),
  };
}
export type StationPlan = ReturnType<typeof planStationModule>;
