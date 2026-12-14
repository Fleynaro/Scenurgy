import {
  checkedGalleryValues,
  type AssetBounds,
  type AttachmentPort,
  type GalleryField,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { passageAttachment, profiles, type Profile, type Socket } from "@scenurgy/levels-pack";

/** Inspector records are [min, max, suggested step, reference value, label, group].
 * A corridor can supply a non-quantized, already solved outside cross-section;
 * step sizes apply to the knobs, never to a seam copied from another pack. */
const ranges = {
  portalWidth: [2, 9, 0.05, 4.2, "Passage width (m)", "Connection"],
  portalHeight: [2.3, 7, 0.05, 3.8, "Passage height (m)", "Connection"],
  bays: [1, 5, 1, 3, "Shafts per landing", "Bank"],
  dockedBay: [-1, 5, 1, -1, "Docked bay (−1 last, 0 absent)", "Bank"],
  landingCount: [1, 3, 1, 1, "Landings", "Bank"],
  dockedLevel: [1, 3, 1, 1, "Occupied landing", "Bank"],
  deckRise: [8.4, 24, 0.1, 10, "Storey spacing (m)", "Bank"],
  tail: [0, 14, 0.1, 1.8, "Shaft below lowest deck (m)", "Bank"],
  lobbyDepth: [4, 12, 0.1, 6.8, "Landing depth (m)", "Bank"],
  headroom: [1.9, 4, 0.05, 2.75, "Header above bay (m)", "Bank"],
  spacing: [0.4, 1.8, 0.01, 0.78, "Between cars (m)", "Bank"],
  doorWidth: [2, 3.2, 0.05, 2.35, "Bay aperture width (m)", "Doors"],
  doorHeight: [2.3, 3.7, 0.05, 2.85, "Bay aperture height (m)", "Doors"],
  doorRadius: [0.03, 0.24, 0.01, 0.15, "Bay corner / aperture width", "Doors"],
  reveal: [0.19, 0.55, 0.01, 0.34, "Portal collar projection (m)", "Doors"],
  grilleCount: [3, 14, 1, 9, "Header louver leaves", "Doors"],
  arrows: [2, 8, 1, 5, "Indicator chevrons", "Doors"],
  carDepth: [3.4, 7, 0.1, 4.3, "Car depth (m)", "Car"],
  returnWidth: [0.8, 1.4, 0.01, 0.98, "Each console return (m)", "Car"],
  overhead: [0.42, 1.4, 0.01, 0.66, "Above threshold (m)", "Car"],
  rows: [1, 4, 1, 3, "Horizontal lamp banks", "Car"],
  slats: [2, 8, 1, 6, "Slats per bank", "Car"],
  fanScale: [0.4, 0.95, 0.01, 0.7, "Ceiling light diameter / width", "Car"],
  ringScale: [0.34, 0.94, 0.01, 0.73, "Ring diameter / floor", "Plating"],
  pitch: [0.7, 2.6, 0.05, 1.35, "Deck seam pitch (m)", "Plating"],
  strokes: [0, 42, 1, 26, "Hazard line density", "Plating"],
  seed: [0, 65535, 1, 67, "Plate tint seed", "Plating"],
  panelTint: [0, 0xffffff, 1, 0x758491, "Wall plating", "Finish"],
  frameTint: [0, 0xffffff, 1, 0x334451, "Frame alloy", "Finish"],
  deckTint: [0, 0xffffff, 1, 0x8998aa, "Deck plating", "Finish"],
  lampTint: [0, 0xffffff, 1, 0xe3b375, "Guide lamps", "Finish"],
  statusTint: [0, 0xffffff, 1, 0x48b7cc, "Status indicators", "Finish"],
  codeTint: [0, 0xffffff, 1, 0xe42e20, "Control legends", "Finish"],
  glow: [0, 2.5, 0.05, 1.05, "Luminous intensity", "Finish"],
  wear: [0, 1, 0.01, 0.3, "Surface wear", "Finish"],
  gloss: [0, 1, 0.01, 0.39, "Metal polish", "Finish"],
  lod: [0, 2, 1, 0, "Detail level", "Inspection"],
} as const;
const flags = {
  dockedOpen: [true, "Open docked hatch", "Bank"],
  cylinders: [true, "Bay service cylinders", "Doors"],
  legends: [true, "Car level and activation legends", "Car"],
  cutaway: [false, "Inspection cutaway", "Inspection"],
} as const;
export type TurboliftControls = { readonly [K in keyof typeof ranges]: number } & {
  readonly [K in keyof typeof flags]: boolean;
} & { readonly profile: Profile };
export type LiftLod = 0 | 1 | 2;
export type ModuleKind = "lobby" | "cabin" | "shaft";
const allFields: GalleryField[] = [
  ...Object.entries(ranges).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
    key,
    min,
    max,
    step,
    label,
    group,
    kind: "range",
    ...(max === 0xffffff ? { display: "color" } : {}),
  })),
  ...Object.entries(flags).map<GalleryField>(([key, [, label, group]]) => ({
    key,
    label,
    group,
    kind: "toggle",
  })),
  {
    kind: "select",
    key: "profile",
    group: "Connection",
    label: "External cross-section",
    options: profiles.map((value) => ({ label: value, value })),
  },
];
/** No dead bank controls on the independent car card. Each car is generated
 * by the same recipe whether its entry opens onto a lobby or a Levels run. */
export const liftFields = (kind: ModuleKind) =>
  kind === "cabin"
    ? allFields.filter(
        (f) =>
          f.group !== "Doors" &&
          f.group !== "Bank" &&
          !["pitch", "strokes", "seed", "statusTint"].includes(f.key),
      )
    : allFields;
export function liftDefaults(kind: ModuleKind): TurboliftControls {
  return {
    ...Object.fromEntries(Object.entries(ranges).map(([k, r]) => [k, r[3]])),
    ...Object.fromEntries(Object.entries(flags).map(([k, r]) => [k, r[0]])),
    profile: kind === "cabin" ? "square" : "chamfer",
    ...(kind === "cabin"
      ? { portalWidth: 2.35, portalHeight: 2.85 }
      : kind === "shaft"
        ? { landingCount: 2 }
        : {}),
  } as TurboliftControls;
}
export interface LiftMouth {
  readonly socket: Socket;
  readonly port: AttachmentPort;
}
export interface LiftBay {
  readonly id: string;
  readonly level: number;
  readonly bay: number;
  /** Each bay is specified in the bank frame before the parent socket transform. */
  readonly x: number;
  readonly floor: number;
  readonly docked: boolean;
  readonly open: boolean;
}
export interface LiftPlan {
  readonly kind: ModuleKind;
  readonly c: TurboliftControls;
  readonly entry: LiftMouth;
  readonly mouths: readonly LiftMouth[];
  readonly bays: readonly LiftBay[];
  readonly bounds: AssetBounds;
  readonly half: number;
  readonly height: number;
  readonly carWidth: number;
  readonly pitch: number;
  readonly depth: number;
  readonly sill: number;
  readonly crown: number;
}
/** Rotate about +Y so local +Z becomes the Levels outward direction. This
 * rotation is proper: local +X points right looking into a bank from its inlet. */
export function place(s: Socket, p: Vec3, direction = false): Vec3 {
  const c = Math.cos(s.yaw),
    d = Math.sin(s.yaw),
    [x, y, z] = p;
  return [
    (direction ? 0 : s.at[0]) + d * x + c * z,
    (direction ? 0 : s.at[1]) + y,
    (direction ? 0 : s.at[2]) - c * x + d * z,
  ];
}
/** @param kind - Standalone module or composition. @param patch - Edited dimensions.
 * @param origin - Finished Levels *room* frame, e.g. corridor.run.b.
 * @returns A pure measured bank, before creating a single mesh. Reject rather
 * than stretch an explicit director assignment to fit a different neighbour. */
export function planLift(
  kind: ModuleKind,
  patch: Partial<TurboliftControls> = {},
  origin?: Socket,
): LiftPlan {
  const defaults = liftDefaults(kind);
  // Width/height in a measured frame need not be quantized to the inspector
  // step. Replaying its actual solved controls must not snap an oblique seam.
  const raw = {
    ...defaults,
    ...patch,
    ...(origin ? { portalWidth: defaults.portalWidth, portalHeight: defaults.portalHeight } : {}),
  };
  const values = checkedGalleryValues({ fields: allFields }, raw) as TurboliftControls;
  if (origin) {
    const { width: w, height: h, profile, yaw, at } = origin;
    if (
      !(w >= 2 && w <= 9 && h >= 2.3 && h <= 7) ||
      ![w, h, yaw, ...at].every(Number.isFinite) ||
      !profiles.includes(profile) ||
      at.some((v) => Math.abs(v) > 4096) ||
      (patch.portalWidth !== undefined && !(Math.abs(patch.portalWidth - w) <= 1e-6)) ||
      (patch.portalHeight !== undefined && !(Math.abs(patch.portalHeight - h) <= 1e-6)) ||
      (patch.profile !== undefined && patch.profile !== profile)
    )
      throw RangeError("Incompatible turbolift socket: use a Levels adapter");
  }
  const c = origin
    ? { ...values, portalWidth: origin.width, portalHeight: origin.height, profile: origin.profile }
    : values;
  const car = kind === "cabin",
    count = car ? 1 : c.landingCount,
    n = car ? 1 : c.bays;
  if (!car && (c.dockedBay > n || c.dockedLevel > count))
    throw RangeError("Car must be docked at an existing landing and bay");
  const carWidth = (car ? c.portalWidth : c.doorWidth) + 2 * c.returnWidth,
    pitch = Math.max(carWidth + c.spacing, (c.portalWidth + 0.9) / n);
  // Leave a wall shoulder even for the widest single-bay entry. All shaft
  // rails are behind the landing so no piece protrudes through the approach.
  const half = car ? carWidth / 2 : Math.max((pitch * n) / 2, c.portalWidth / 2 + 0.45);
  const height = car
    ? c.portalHeight + c.overhead
    : Math.max(c.portalHeight + 0.42, c.doorHeight + c.headroom);
  const depth = car ? c.carDepth : c.lobbyDepth + c.reveal + c.carDepth + 0.65;
  const sill = count > 1 ? -c.tail - 0.24 : -0.22,
    crown = (count - 1) * c.deckRise + height + 0.28;
  const socket: Socket = origin ?? {
    at: [0, 0, 0],
    profile: c.profile,
    yaw: Math.PI / 2,
    width: c.portalWidth,
    height: c.portalHeight,
    via: "lift",
  };
  const mouths: LiftMouth[] = [],
    bays: LiftBay[] = [];
  for (let i = 0; i < count; i++) {
    const owner = "landing." + String(i + 1),
      floor = i * c.deckRise;
    const s: Socket =
      i === 0
        ? { ...socket, at: [...socket.at] }
        : { ...socket, at: [socket.at[0], socket.at[1] + floor, socket.at[2]], via: owner };
    mouths.push({ socket: s, port: passageAttachment(owner, owner + ".entry", s) });
    for (let k = 1; k <= n; k++) {
      const docked = car || (i + 1 === c.dockedLevel && k === (c.dockedBay < 0 ? n : c.dockedBay));
      bays.push({
        id: owner + ".bay." + String(k),
        level: i + 1,
        bay: k,
        x: (k - (n + 1) / 2) * pitch,
        floor,
        docked,
        open: docked && (car || c.dockedOpen),
      });
    }
  }
  const entry = mouths[0];
  if (!entry) throw RangeError("An entry is required");
  const corners = [-half - 0.22, half + 0.22].flatMap((x) =>
    [0, -depth - 0.28].flatMap((z) => [sill, crown].map((y) => place(socket, [x, y, z]))),
  );
  const bound = (i: 0 | 1 | 2, extrema: typeof Math.min) => extrema(...corners.map((p) => p[i]));
  return {
    kind,
    c,
    entry,
    mouths,
    bays,
    carWidth,
    pitch,
    half,
    height,
    depth,
    sill,
    crown,
    bounds: {
      min: [bound(0, Math.min), bound(1, Math.min), bound(2, Math.min)],
      max: [bound(0, Math.max), bound(1, Math.max), bound(2, Math.max)],
    },
  };
}
export const planTurboliftLobby = (overrides?: Partial<TurboliftControls>, origin?: Socket) =>
  planLift("lobby", overrides, origin);
export const planTurboliftCabin = (overrides?: Partial<TurboliftControls>, origin?: Socket) =>
  planLift("cabin", overrides, origin);
export const planTurboliftShaft = (overrides?: Partial<TurboliftControls>, origin?: Socket) =>
  planLift("shaft", overrides, origin);
