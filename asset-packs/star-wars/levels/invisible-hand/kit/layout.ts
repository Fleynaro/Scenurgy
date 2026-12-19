import type { AttachmentPort, GalleryField } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { local, mountsOn, sym } from "./identity";

/** Room-level dimensions come from the host. +Y is up, +Z looks through
 * the bow windows. The aft datum is a signed negative Z in metres. */
export interface DeckLayout {
  readonly halfWidth: number;
  readonly aft: number;
  readonly shoulder: number;
  readonly bowRadius: number;
  readonly bays: number;
  readonly upperHeight: number;
  readonly portalWidth: number;
  readonly portalX?: number;
  /** Admit two real access treads at each aft console. Omitted on legacy decks. */
  readonly consoleAccess?: boolean;
  /** Render the load-bearing stringers and separate step plates, not a closed flight. */
  readonly openTreads?: boolean;
  /** Positive local-X limits of each equal-height extension; mirrored at the port side. */
  readonly sideWalkEdges?: readonly [inner: number, outer: number];
}
export const defaultDeckLayout: DeckLayout = {
  halfWidth: 16,
  aft: -14,
  shoulder: 3,
  bowRadius: 14,
  bays: 7,
  upperHeight: 2.6,
  portalWidth: 4.2,
};
export type DeckLod = 0 | 1 | 2;
/** [min,max,step,initial,label,inspector group]. The groups describe
 * independent manufacturing operations rather than named room styles. */
export const deckDomains = {
  deckPitch: [1.25, 3.4, 0.05, 2.2, "Hull plate pitch (m)", "Plating"],
  deckSeam: [0.006, 0.047, 0.001, 0.019, "Panel gap (m)", "Plating"],
  deckVeer: [0, 1, 0.01, 0.33, "Stagger adjacent courses", "Plating"],
  deckAccents: [0, 1, 0.001, 0.018, "Ochre plate fraction", "Plating"],
  deckSeed: [0, 65535, 1, 72, "Plate variation seed", "Plating"],
  daisOffset: [0.5, 0.565, 1 / 1400, 7.6 / 14, "Dais datum / bow length", "Dais"],
  daisExtent: [0.32, 0.39, 0.005, 0.38, "Dais radius / bow length", "Dais"],
  daisRatio: [0.7, 0.86, 0.01, 0.76, "Upper tier / radius", "Dais"],
  daisStep: [0.08, 0.2, 0.005, 0.145, "Rise per tier (m)", "Dais"],
  daisHub: [1.29, 1.68, 0.01, 1.47, "Seat disc radius (m)", "Dais"],
  daisLamps: [6, 42, 1, 25, "Edge beacons", "Dais"],
  padOffset: [0.375, 0.47, 0.000625, 6.25 / 16, "Station spacing / beam", "Stations"],
  padLength: [2.13, 2.82, 0.01, 2.45, "Pillar to console (m)", "Stations"],
  padRadius: [1.02, 1.39, 0.01, 1.23, "Terminal radius (m)", "Stations"],
  padLift: [0.15, 0.36, 0.005, 0.26, "Platform rise (m)", "Stations"],
  padSlots: [8, 36, 1, 21, "Portholes per end", "Stations"],
  wellDepth: [0.075, 0.19, 0.005, 0.15, "Recess depth (m)", "Stations"],
  walkBars: [3, 10, 1, 6, "Light banks per lane", "Light lanes"],
  walkSlots: [12, 54, 1, 36, "Slots per row", "Light lanes"],
  walkRows: [1, 5, 1, 3, "Rows per bank", "Light lanes"],
  walkFill: [0.32, 0.86, 0.01, 0.65, "Diffuser fill", "Light lanes"],
  walkCoverage: [0.16, 0.47, 0.01, 0.3, "Bank depth / pitch", "Light lanes"],
  upperDepth: [2.65, 3.65, 0.05, 3.15, "Gallery depth (m)", "Transfer"],
  stairLength: [3.15, 5.15, 0.05, 4.25, "Preferred flight run (m)", "Transfer"],
  stairWidth: [2.8, 4.8, 0.05, 3.85, "Clear flight width (m)", "Transfer"],
  stairCount: [12, 21, 1, 14, "Treads per flight", "Transfer"],
  stairSkirt: [0.27, 0.96, 0.01, 0.48, "Tread thickness / rise", "Transfer"],
  guardHeight: [0.64, 1.18, 0.01, 0.83, "Gallery rail height (m)", "Transfer"],
  guardPitch: [1.24, 2.85, 0.01, 1.86, "Rail stanchion pitch (m)", "Transfer"],
  plateTint: [0, 0xffffff, 1, 0x83868b, "Brushed plating", "Deck finish"],
  frameTint: [0, 0xffffff, 1, 0x344451, "Gunmetal", "Deck finish"],
  inlayTint: [0, 0xffffff, 1, 0xb9874d, "Ceramic insert", "Deck finish"],
  laneTint: [0, 0xffffff, 1, 0x8edbff, "Grille light", "Deck finish"],
  lampTint: [0, 0xffffff, 1, 0xffedbd, "Edge light", "Deck finish"],
  deckGloss: [0, 1, 0.01, 0.48, "Alloy polish", "Deck finish"],
} as const;
export type DeckControls = { readonly [K in keyof typeof deckDomains]: number };
export const deckDefaults = Object.fromEntries(
  Object.entries(deckDomains).map(([k, v]) => [k, v[3]]),
) as DeckControls;
export const deckFields: readonly GalleryField[] = Object.entries(deckDomains).map(
  ([key, [min, max, step, , label, group]]): GalleryField => ({
    key,
    min,
    max,
    step,
    label,
    group,
    kind: "range",
    ...(max === 0xffffff ? { display: "color" } : {}),
  }),
);
/** Inclusive limits ensure a disjoint row of openings for every supported
 * hull, without assuming that a caller used a Gallery slider. */
function validate(l: DeckLayout) {
  const bounds: Record<
    Exclude<keyof DeckLayout, "portalX" | "consoleAccess" | "openTreads" | "sideWalkEdges">,
    [number, number]
  > = {
    halfWidth: [14, 21],
    aft: [-18, -11],
    shoulder: [2, 5],
    bowRadius: [12, 17],
    bays: [5, 11],
    upperHeight: [2.3, 3.2],
    portalWidth: [3.2, 5.2],
  };
  for (const [k, [a, b]] of Object.entries(bounds)) {
    const v = l[k as keyof typeof bounds];
    if (!(Number.isFinite(v) && v >= a && v <= b))
      throw RangeError("Unsupported deck envelope: " + k);
  }
  if (l.consoleAccess !== undefined && typeof l.consoleAccess !== "boolean")
    throw RangeError("Invalid console access flag");
  if (l.openTreads !== undefined && typeof l.openTreads !== "boolean")
    throw RangeError("Invalid stair detail");
  if (l.sideWalkEdges) {
    const [inner, outer] = l.sideWalkEdges;
    if (
      !(
        Number.isFinite(inner) &&
        Number.isFinite(outer) &&
        inner > 0 &&
        outer > inner &&
        outer <= l.halfWidth - 0.28
      )
    )
      throw RangeError("Invalid transfer gallery width");
  }
  if (l.portalX !== undefined && (!Number.isFinite(l.portalX) || Math.abs(l.portalX) > 2.5))
    throw RangeError("Invalid threshold offset");
  if (!Number.isInteger(l.bays) || l.bays % 2 !== 1)
    throw RangeError("A centred bow requires an odd number of bays");
}
/** Walk counter-clockwise in XZ, with both transom corners first. The last
 * edge returns to the negative-X transom corner; no duplicated end vertex. */
export function deckFootprint(l = defaultDeckLayout): readonly Vec3[] {
  validate(l);
  const { halfWidth: w, aft, shoulder: s, bowRadius: r, bays } = l;
  const pts: Vec3[] = [
    [-w, 0, aft],
    [w, 0, aft],
    [w, 0, s],
  ];
  for (let i = 1; i < bays; i++) {
    const a = (Math.PI * i) / bays;
    pts.push([w * Math.cos(a), 0, s + r * Math.sin(a)]);
  }
  pts.push([-w, 0, s]);
  return pts;
}
/** Seat the interface on a measured deck plane. The owner is the assembly
 * datum at the origin, so the SDK pose is also usable by loose child props. */
export function deckPort(
  id: string,
  at: Vec3,
  yaw: number,
  contract: AttachmentPort["contract"] = mountsOn,
): AttachmentPort {
  return {
    id: local("deck." + id),
    part: local("deck"),
    contract,
    required: false,
    version: 1,
    tolerance: 0.0001,
    pose: { position: at, rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] },
  };
}
function socket(id: string, at: Vec3, yaw: number) {
  return { id: "deck." + id, at, yaw, port: deckPort(id, at, yaw) };
}
/** No meshing to query the eight prop frames. Dimensional rules reserve the
 * table rectangle, lamp feet, access lanes and two unobstructed stair toes.
 * Only the requested longitudinal flight length is a preference: shorten it
 * on compact hulls rather than encroach on a recessed console. */
export function planObservationDeck(
  input: Partial<DeckControls> = {},
  layout: DeckLayout = defaultDeckLayout,
) {
  const outline = deckFootprint(layout),
    c: DeckControls = { ...deckDefaults, ...input };
  for (const [k, v] of Object.entries(c)) {
    if (!Object.hasOwn(deckDomains, k)) throw RangeError("Unknown deck control " + k);
    const [lo, hi, step] = deckDomains[k as keyof DeckControls];
    if (!Number.isFinite(v) || v < lo || v > hi || (step === 1 && !Number.isInteger(v)))
      throw RangeError("Deck control outside domain: " + k);
  }
  const { halfWidth: w, aft, shoulder, bowRadius, upperHeight } = layout;
  const z = shoulder + bowRadius * c.daisOffset;
  // Keep the aft tangent clear of the table, the forward arc under the
  // straight window chords and the beacon shoes entirely on the upper tier.
  const radius = Math.min(c.daisExtent * bowRadius, z - 3.74, shoulder + 0.935 * bowRadius - z);
  const topRadius = radius * c.daisRatio,
    beaconX = Math.min(topRadius - 0.72, Math.max(c.daisHub + 0.75, 2.32));
  if (beaconX < c.daisHub + 0.67)
    throw RangeError("Beacon footprint conflicts with seat; widen the upper tier");
  const sx = w * c.padOffset,
    sz = -c.padLength;
  const recess = Math.min(c.padRadius + 0.82, sx - 3.27);
  const front = aft + c.upperDepth,
    run = Math.min(c.stairLength, -front - c.padLength - recess - 0.32);
  if (run < 2.68 || upperHeight / c.stairCount > 0.24)
    throw RangeError("Stair run or riser clearance");
  const dx = Math.max(0.34375 * w, (layout.portalWidth + c.stairWidth) / 2 + 0.58);
  if (layout.sideWalkEdges && dx + c.stairWidth / 2 + 0.16 >= layout.sideWalkEdges[0])
    throw RangeError("Side gallery overlaps a stair");
  const mounts = {
    leftPost: socket("leftPost", [-sx, c.padLift, 0], 0),
    rightPost: socket("rightPost", [sx, c.padLift, 0], 0),
    leftConsole: socket("leftConsole", [-sx, c.padLift, sz], Math.PI),
    rightConsole: socket("rightConsole", [sx, c.padLift, sz], Math.PI),
    table: socket("table", [0, -c.wellDepth, 0], 0),
    chair: socket("chair", [0, 2 * c.daisStep + 0.115, z], Math.PI),
    leftLight: socket("leftLight", [-beaconX, 2 * c.daisStep, z], Math.PI),
    rightLight: socket("rightLight", [beaconX, 2 * c.daisStep, z], Math.PI),
  };
  const threshold = deckPort(
    "threshold",
    [layout.portalX ?? 0, upperHeight, aft],
    Math.PI,
    sym("threshold"),
  );
  return {
    layout,
    c,
    outline,
    mounts,
    threshold,
    z,
    radius,
    topRadius,
    sx,
    sz,
    recess,
    front,
    run,
    dx,
  };
}
export type DeckPlan = ReturnType<typeof planObservationDeck>;
