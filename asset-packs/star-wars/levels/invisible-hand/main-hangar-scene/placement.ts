import {
  applyPose,
  composePoses,
  type AssetBounds,
  type AttachmentPort,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import { decodeStrictJson, parseLocalId, type Vec3 } from "@scenurgy/contracts";

/** Architectural mounting syntax stays separate from the vehicle inventory.
 * A bank selector follows edited coordinates; a named mount is a hard identity. */
export type Berth =
  | { readonly id: string }
  | { readonly bank: "port" | "starboard"; readonly index: number };
export type CraftKind = "eta-2" | "vulture" | "mtt";
export interface ParkingOrder {
  readonly id: string;
  readonly craft: CraftKind;
  readonly berth: Berth;
  /** Clockwise bearing in degrees from the hangar's +Z datum. */
  readonly heading: number;
  /** Uniform metre scale for a parked exhibit. Only models supporting it may differ from 1. */
  readonly scale?: number;
  /** Editable paint baseline for the Eta-2; later per-vehicle controls remain independent. */
  readonly livery?: "anakin" | "obi-wan";
}
export interface DeckMount {
  readonly id: string;
  readonly kind: string;
  readonly at: Vec3;
  readonly port: AttachmentPort;
}
export interface ParkingPlacement {
  readonly order: ParkingOrder;
  readonly mount: DeckMount;
  readonly pose: LocalPose;
}

/** Identifiable film vehicles. Positions are authored for this procedural
 * bay, not presented as a measured canonical parking diagram. */
export const storyParking: readonly ParkingOrder[] = [
  {
    id: "anakin",
    craft: "eta-2",
    berth: { bank: "port", index: 0 },
    heading: 145,
    livery: "anakin",
  },
  {
    id: "obi-wan",
    craft: "eta-2",
    berth: { bank: "port", index: 1 },
    heading: 205,
    livery: "obi-wan",
  },
  {
    id: "transport",
    craft: "mtt",
    berth: { bank: "starboard", index: 0 },
    heading: 180,
    scale: 0.5,
  },
];
/** Additional parked equipment from the supplied mod references. This is
 * deliberately separate from the film-oriented set dressing. */
export const mapParking: readonly ParkingOrder[] = [
  ...storyParking,
  { id: "vulture", craft: "vulture", berth: { bank: "starboard", index: 1 }, heading: 153 },
];

/** Raw editor budget is small even on a busy regional client. Vessel-specific
 * settings are handled by their respective public builders, after placement. */
export const parkingWireBudget = {
  maxBytes: 8192,
  maxDepth: 5,
  maxNodes: 320,
  maxArrayItems: 24,
  maxObjectFields: 7,
};

function record(value: unknown, keys: readonly string[]): Readonly<Record<string, unknown>> {
  if (typeof value !== "object" || !value || Array.isArray(value))
    throw RangeError("Invalid parking object");
  if (Object.keys(value).some((k) => !keys.includes(k)))
    throw RangeError("Unsupported parking field");
  return value as Readonly<Record<string, unknown>>;
}

/** @param input - User-defined vessel list in Models. @returns A bounded
 * set of exact IDs, berth selectors, positions and editable livery defaults.
 * Physics and model compatibility are checked again by the consuming builder. */
export function decodeParking(input: string): readonly ParkingOrder[] {
  const raw: unknown = decodeStrictJson(input, parkingWireBudget);
  if (!Array.isArray(raw)) throw RangeError("Parking inventory must be an array");
  return raw.map((value: unknown): ParkingOrder => {
    const { id, craft, berth, heading, livery, scale } = record(value, [
      "id",
      "craft",
      "berth",
      "heading",
      "livery",
      "scale",
    ]);
    if (
      typeof id !== "string" ||
      (craft !== "eta-2" && craft !== "mtt" && craft !== "vulture") ||
      typeof heading !== "number" ||
      (scale !== undefined && typeof scale !== "number") ||
      (livery !== undefined && livery !== "anakin" && livery !== "obi-wan")
    )
      throw RangeError("Invalid parked vessel");
    const b = record(berth, ["id", "bank", "index"]);
    let mount: Berth;
    if (typeof b.id === "string" && b.bank === undefined && b.index === undefined) {
      parseLocalId(b.id, "/main-hangar/berth");
      mount = { id: b.id };
    } else if (
      b.id === undefined &&
      (b.bank === "port" || b.bank === "starboard") &&
      typeof b.index === "number" &&
      Number.isInteger(b.index) &&
      b.index >= 0
    ) {
      mount = { bank: b.bank, index: b.index };
    } else throw RangeError("Invalid berth selector");
    return {
      id: parseLocalId(id, "/main-hangar/vessel"),
      craft,
      heading,
      berth: mount,
      ...(livery === undefined ? {} : { livery }),
      ...(scale === undefined ? {} : { scale }),
    };
  });
}

/** @param position - Actual metres. @param yaw - Right-handed Y rotation in
 * radians, rotating the child's +Z bow toward +X. @returns No hidden scale. */
export const upright = (position: Vec3, yaw = 0): LocalPose => ({
  position,
  rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
});

/** @param mounts - Verified coordinate frames from the independent deck recipe.
 * @param orders - Finite explicit inventory. @returns A stable peer assignment
 * before any geometry work. Reject missing or multiply claimed pads. */
export function planParking(
  mounts: readonly DeckMount[],
  orders: readonly ParkingOrder[],
): readonly ParkingPlacement[] {
  if (orders.length > 24) throw RangeError("Too many hangar parking orders");
  const pads = mounts.filter((m) => m.kind === "pad");
  const byId = new Map(pads.map((m) => [m.id, m]));
  if (byId.size !== pads.length) throw RangeError("Duplicate hangar berths");
  const banks = {
    port: pads.filter((m) => m.at[0] < 0),
    starboard: pads.filter((m) => m.at[0] > 0),
  };
  // The indexing order is aft to fore in either wing. Use local key order for
  // ties so an input list reordered by a batching implementation cannot move a ship.
  for (const bank of Object.values(banks))
    bank.sort(
      (a, b) => b.at[2] - a.at[2] || a.at[0] - b.at[0] || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  const used = new Set<string>();
  const ids = new Set<string>();
  return orders.map((order) => {
    parseLocalId(order.id, "/main-hangar/parking");
    if (ids.has(order.id)) throw RangeError("Duplicate hangar craft " + order.id);
    ids.add(order.id);
    const { berth, heading, scale = 1, livery } = order;
    if (
      !Number.isFinite(heading) ||
      Math.abs(heading) > 360 ||
      !Number.isFinite(scale) ||
      scale < 0.2 ||
      scale > 2 ||
      (order.craft === "eta-2" && scale !== 1) ||
      (livery !== undefined && order.craft !== "eta-2")
    )
      throw RangeError("Invalid hangar parking recipe " + order.id);
    if (!("id" in berth) && (!Number.isInteger(berth.index) || berth.index < 0))
      throw RangeError("Invalid hangar bank position");
    const mount = "id" in berth ? byId.get(berth.id) : banks[berth.bank][berth.index];
    if (!mount || used.has(mount.id))
      throw RangeError("Missing or occupied hangar berth for " + order.id);
    const { position } = mount.port.pose;
    if (
      mount.port.version !== 1 ||
      mount.port.contract !== "star-wars:hand.deckMount" ||
      !mount.at.every(Number.isFinite) ||
      Math.hypot(position[0] - mount.at[0], position[1] - mount.at[1], position[2] - mount.at[2]) >
        mount.port.tolerance
    )
      throw RangeError("Invalid deck attachment for " + order.id);
    used.add(mount.id);
    return { order, mount, pose: upright(position, (heading * Math.PI) / 180) };
  });
}

/** @param local - Local asset envelope including any extended foils or landing gear.
 * @param pose - Exact solved pose. @returns Conservative world-axis reservation
 * from all eight corners. A yaw can enlarge the projection in both axes. */
export function parkedBounds(local: AssetBounds, pose: LocalPose): AssetBounds {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const x of [local.min[0], local.max[0]])
    for (const y of [local.min[1], local.max[1]])
      for (const z of [local.min[2], local.max[2]]) {
        const world = applyPose([x, y, z], pose);
        for (const a of [0, 1, 2] as const) {
          min[a] = Math.min(min[a], world[a]);
          max[a] = Math.max(max[a], world[a]);
        }
      }
  if (!min.every(Number.isFinite) || !max.every(Number.isFinite))
    throw RangeError("Invalid parked envelope");
  return { min, max };
}

/** Reject hidden body conflicts in the common coordinate space; never
 * infer that two craft fit simply because their anchor points differ. */
export function assertParkingClear(
  id: string,
  box: AssetBounds,
  deck: AssetBounds,
  occupied: readonly AssetBounds[],
) {
  const axes = [0, 1, 2] as const;
  if (axes.some((a) => box.min[a] < deck.min[a] - 0.0001 || box.max[a] > deck.max[a] + 0.0001))
    throw RangeError("Parked body exceeds the hangar: " + id);
  for (const peer of occupied)
    if (axes.every((a) => box.max[a] > peer.min[a] + 0.02 && peer.max[a] > box.min[a] + 0.02))
      throw RangeError("Parked body overlaps another craft: " + id);
}

/** Match an actual published child attachment in physical space. Some providers
 * build at origin and others return an already placed witness. Compose once. */
export function verifyHangarMount(
  host: AttachmentPort,
  child: AttachmentPort,
  required: LocalPose,
  parent?: LocalPose,
) {
  const p = parent ? composePoses(parent, child.pose) : child.pose;
  const at = p.position,
    to = required.position;
  const q = p.rotation,
    r = required.rotation;
  const dot = q[0] * r[0] + q[1] * r[1] + q[2] * r[2] + q[3] * r[3];
  const mount = host.pose.position;
  const d = Math.hypot(at[0] - to[0], at[1] - to[1], at[2] - to[2]);
  const anchor = Math.hypot(mount[0] - to[0], mount[1] - to[1], mount[2] - to[2]);
  const tolerance = Math.min(host.tolerance, child.tolerance);
  if (
    host.contract !== child.contract ||
    host.version !== child.version ||
    !Number.isFinite(dot + d + anchor + tolerance) ||
    d > tolerance ||
    anchor > host.tolerance ||
    Math.abs(Math.hypot(...q) - 1) > 1e-7 ||
    Math.abs(Math.hypot(...r) - 1) > 1e-7 ||
    Math.abs(dot) < 1 - 1e-8
  )
    throw RangeError("Hangar placement didn't fit mount " + host.id);
}
