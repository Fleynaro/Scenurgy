import type { AttachmentPort, GalleryField } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { Socket } from "@scenurgy/levels-pack";
import { berth, fit, local } from "./identity";

/** The shell supplies a rectangle at Y=0. An aperture is an edge of this
 * rectangle, not a reason for the deck to draw another doorway or wall. */
export interface HangarDeckLayout {
  /** Clear distance between side walls along X, metres (46–94). */
  readonly width: number;
  /** Flight mouth to rear wall along Z, metres (55–124). */
  readonly depth: number;
  /** Existing clear Levels passages, not the flight mouth or equipment. */
  readonly sockets: readonly Socket[];
}
/** A loose deck can be sampled without building a host or inventing doors. */
export const defaultHangarLayout: HangarDeckLayout = { width: 64, depth: 78, sockets: [] };
/** Near, middle and distant geometry, respectively. No collider LOD. */
export type HangarDeckLod = 0 | 1 | 2;
/** Minimum, maximum, step, default, label, group. Fractions are normalized
 * against the host cell; RGB parameters are integer sRGB8 colour triplets. */
export const deckDomains = {
  rows: [1, 5, 1, 3, "Berths in each rank", "Layout"],
  trunkRatio: [0.14, 0.25, 0.0025, 0.1875, "Centre lanes / beam", "Layout"],
  endInset: [0.5, 3, 0.05, 1.5, "End apron (m)", "Layout"],
  crossRatio: [0.09, 0.26, 0.01, 0.18, "Service crossing / pitch", "Layout"],
  guardRatio: [0.08, 0.21, 0.01, 0.14, "Panel gutter / berth", "Layout"],
  padFill: [0.54, 0.97, 0.01, 0.86, "Roundel / clear square", "Pad"],
  bandWidth: [0.055, 0.18, 0.005, 0.125, "Outer amber band / radius", "Pad"],
  gapWidth: [0.06, 0.17, 0.005, 0.125, "Slate gap / radius", "Pad"],
  hubRatio: [0.18, 0.39, 0.005, 0.305, "Hub / radius", "Pad"],
  keyCount: [2, 10, 1, 4, "Index notches", "Pad"],
  keyWidth: [0.12, 0.75, 0.01, 0.44, "Notch angular fraction", "Pad"],
  keyReach: [0.25, 0.85, 0.01, 0.48, "Notch reach", "Pad"],
  rotation: [-90, 90, 1, 0, "Index rotation (degrees)", "Pad"],
  keySweep: [-0.75, 0.75, 0.01, 0.46, "Index skew", "Pad"],
  pinWidth: [0.006, 0.022, 0.001, 0.011, "Fine border / radius", "Pad"],
  tilePitch: [3.5, 8, 0.05, 5.55, "Panel pitch (m)", "Track"],
  railRows: [1, 3, 1, 2, "Plates across a stripe", "Track"],
  whiteShare: [0.12, 0.42, 0.01, 0.26, "White end fraction", "Track"],
  laneSplit: [0.14, 0.32, 0.01, 0.22, "Centre rail fraction", "Track"],
  panelGap: [0.018, 0.09, 0.001, 0.043, "Frame / short axis", "Track"],
  corner: [0.025, 0.16, 0.005, 0.09, "Corner radius / width", "Track"],
  inkWidth: [0.035, 0.16, 0.005, 0.085, "Black edge / lane", "Track"],
  repeatBias: [0, 1, 0.01, 0.25, "Doublet frequency", "Track"],
  slateColor: [0, 0xffffff, 1, 0x8b97a5, "Carrier steel", "Palette"],
  amberColor: [0, 0xffffff, 1, 0xd29652, "Amber wayfinding", "Palette"],
  whiteColor: [0, 0xffffff, 1, 0xe4e1cc, "Porcelain white", "Palette"],
  lineColor: [0, 0xffffff, 1, 0x777469, "Frame metal", "Palette"],
  rimColor: [0, 0xffffff, 1, 0x6e7067, "Roundel outer enamel", "Palette"],
  coreColor: [0, 0xffffff, 1, 0xb4ae97, "Roundel inner enamel", "Palette"],
  finishGloss: [0, 1, 0.01, 0.58, "Alloy polish", "Palette"],
  scuff: [0, 1, 0.01, 0.38, "Mottled enamel", "Palette"],
  panelSeed: [0, 65535, 1, 13, "Panel grain seed", "Palette"],
} as const;
export type HangarDeckControls = { readonly [K in keyof typeof deckDomains]: number };
/** Both the room assembler and its isolated cards start from this recipe. */
export const deckDefaults = Object.fromEntries(
  Object.entries(deckDomains).map(([k, v]) => [k, v[3]]),
) as HangarDeckControls;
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
export type ApronKind = "pad" | "cluster" | "arm";
/** A candidate, not an assertion that the host actually installed a prop. */
export interface HangarFloorMount {
  /** Installation key; identity stays stable if a neighbour is filtered out. */
  readonly id: string;
  readonly kind: ApronKind;
  /** Centre of the reserved circle on the finished Y=0 plane, metres. */
  readonly at: Vec3;
  /** Radians, from +Z toward +X in the local equipment frame. */
  readonly yaw: number;
  /** SDK versioned joint, expressed in the untransformed deck basis. */
  readonly port: AttachmentPort;
  /** Radius of a conservative, reserved circular footprint in metres. */
  readonly clearRadius: number;
}
/** Standard SDK orientation: local +Z faces forward, positive yaw turns to
 * +X. This is not the Levels bearing convention, which begins at +X. */
export function mount(
  id: string,
  kind: ApronKind,
  x: number,
  z: number,
  yaw: number,
  clearRadius: number,
): HangarFloorMount {
  const at: Vec3 = [x, 0, z];
  const port: AttachmentPort = {
    id: local("floor." + id),
    part: local("apron"),
    contract: berth,
    version: 1,
    required: false,
    tolerance: 0.0001,
    pose: { position: at, rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] },
  };
  return { kind, id, at, yaw, port, clearRadius };
}
/** Reject malformed requests before allocating atlas pixels. Width limits
 * belong to the rectangular host envelope, while the independent cards
 * have their own smaller range. Angles may wrap by full revolutions. */
function checkDeck(c: HangarDeckControls, l: HangarDeckLayout) {
  if (
    !(
      Number.isFinite(l.width) &&
      l.width >= 46 &&
      l.width <= 94 &&
      Number.isFinite(l.depth) &&
      l.depth >= 55 &&
      l.depth <= 124
    )
  )
    throw RangeError("Unsupported flight deck dimensions");
  if (!Array.isArray(l.sockets) || l.sockets.length > 48) throw RangeError("Invalid floor sockets");
  const seen = new Set<string>();
  for (const s of l.sockets as readonly Socket[]) {
    const [x, y, z] = s.at,
      w = l.width / 2,
      d = l.depth / 2;
    // A Levels bearing begins at +X. Validate its outward normal here;
    // shell authors should never need to flip the sign of a blocking test.
    const nx = Math.cos(s.yaw),
      nz = Math.sin(s.yaw);
    if (
      !s.via ||
      seen.has(s.via) ||
      ![x, y, z, s.width, s.height, s.yaw].every(Number.isFinite) ||
      Math.abs(y) > 1e-5 ||
      s.width <= 0 ||
      s.height <= 0 ||
      !(
        (Math.abs(Math.abs(x) - w) < 1e-4 &&
          Math.abs(nx - Math.sign(x)) < 1e-6 &&
          Math.abs(z) + s.width / 2 <= d + 0.0001) ||
        (Math.abs(Math.abs(z) - d) < 1e-4 &&
          Math.abs(nz - Math.sign(z)) < 1e-6 &&
          Math.abs(x) + s.width / 2 <= w + 0.0001)
      )
    )
      throw RangeError("Unseated hangar threshold");
    seen.add(s.via);
  }
  for (const [k, v] of Object.entries(c)) {
    if (!Object.hasOwn(deckDomains, k)) throw RangeError("Unknown hangar deck channel " + k);
    const [lo, hi, step] = deckDomains[k as keyof HangarDeckControls];
    if (!Number.isFinite(v) || v < lo || v > hi || (step === 1 && !Number.isInteger(v)))
      throw RangeError("Hangar deck control outside domain: " + k);
  }
}
/** Expose equipment footprints even while names and detailed props remain
 * in sibling packages. Door widths reserve clear walkways along side walls.
 * The painted roundels do not block passages; parked props are optional. */
export function planHangarDeck(
  input: Partial<HangarDeckControls> = {},
  layout: HangarDeckLayout = defaultHangarLayout,
) {
  const c: HangarDeckControls = { ...deckDefaults, ...input };
  checkDeck(c, layout);
  const { width, depth, sockets } = layout,
    w = width / 2,
    d = depth / 2;
  // The centre strip has two half-width siblings along the hull walls.
  // After subtracting these three lanes, each landing rank occupies one
  // half of what remains. Hence each rank is centred at ±width/4. The
  // inset at either end is additional to half a transverse crossing.
  const trunk = width * c.trunkRatio,
    rank = w - trunk,
    pitch = (depth - 2 * c.endInset) / c.rows;
  const gutter = rank * c.guardRatio,
    cut = pitch * c.crossRatio;
  const padWidth = rank - gutter,
    padDepth = pitch - cut,
    radius = (Math.min(padWidth, padDepth) * c.padFill) / 2;
  // Rotating local +Z by +π/2 around X gives −Y: this is the floor's
  // underside joint, opposite the host's +Y socket, at its shared datum.
  const seat: AttachmentPort = {
    id: local("floor.seat"),
    part: local("apron"),
    contract: fit,
    version: 1,
    required: true,
    tolerance: 0.0001,
    pose: { position: [0, 0, 0], rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2] },
  };
  const pads: HangarFloorMount[] = [],
    arms: HangarFloorMount[] = [],
    clusters: HangarFloorMount[] = [];
  const laneCentre = w / 2;
  for (let i = 0; i < c.rows; i++)
    for (const side of [-1, 1]) {
      const z = (i - (c.rows - 1) / 2) * pitch,
        id = (side < 0 ? "L" : "R") + String(i);
      pads.push(mount("pad." + id, "pad", side * laneCentre, z, Math.PI, radius));
    }
  // Reserve roundels before utilities. Discs permit an arbitrary equipment
  // yaw; a rack tucked away at one bearing must stay clear if turned.
  const occupied = [...pads];
  const reserve = (m: HangarFloorMount) => {
    const [x, , z] = m.at,
      r = m.clearRadius;
    // Design allowances in metres: 1.45 at wall feet, 1.30 at the rear
    // shutter, a 2.50-wide spine, .56 outside each jamb, 5.0 landing
    // depth at end doors, and .25 separation between optional mounts.
    // These are layout margins, not estimates of crew movement or AI.
    if (Math.abs(x) + r > w - 1.45 || Math.abs(z) + r > d - 1.3 || Math.abs(x) < r + 1.25) return;
    if (
      sockets.some((s) =>
        Math.abs(s.at[0]) - w > -0.001
          ? Math.abs(z - s.at[2]) < s.width / 2 + r + 0.56 && s.at[0] * x > 0
          : Math.abs(x - s.at[0]) < s.width / 2 + r + 0.56 &&
            s.at[2] * z > 0 &&
            Math.abs(z) > d - 5 - r,
      )
    )
      return;
    if (occupied.some((s) => Math.hypot(x - s.at[0], z - s.at[2]) < r + s.clearRadius + 0.25))
      return;
    occupied.push(m);
    (m.kind === "arm" ? arms : clusters).push(m);
  };
  // Give the arms first pick of the inner 14% of each berth gap. Put
  // racks a quarter-pitch either side of each berth, lightly staggered
  // (.245 and .269), rather than aligning all props on a rigid grid.
  // Wall rack centres are pulled in by at least 3.7 m and the inner
  // rack centres keep at least 3.25 m from the centre of the spine.
  // A compact floor arm occupies a 1.8 m safety disc, including its rear
  // shoe. A six-cylinder rack fits the 1.74 m circle at any installation yaw.
  for (const side of [-1, 1]) {
    const key = side < 0 ? "L" : "R";
    for (let i = 1; i < c.rows; i++) {
      const z = (i - c.rows / 2) * pitch;
      reserve(
        mount(
          "arm." + key + String(i),
          "arm",
          side * (trunk / 2 + rank * 0.14),
          z,
          (-side * Math.PI) / 2,
          1.82,
        ),
      );
    }
    for (let i = 0; i < c.rows; i++) {
      const z = (i - (c.rows - 1) / 2) * pitch;
      for (const dir of [-1, 1]) {
        const id = key + String(i) + (dir < 0 ? "a" : "b");
        reserve(
          mount(
            "rack." + id,
            "cluster",
            side * (w - Math.max(3.7, trunk / 4)),
            z + dir * pitch * 0.245,
            (-side * Math.PI) / 2,
            1.74,
          ),
        );
        reserve(
          mount(
            "locker." + id,
            "cluster",
            side * Math.max(3.25, trunk * 0.355),
            z + dir * pitch * 0.269,
            dir < 0 ? 0 : Math.PI,
            1.74,
          ),
        );
      }
    }
  }
  const mounts = [...pads, ...arms, ...clusters];
  return {
    c,
    layout,
    seat,
    pads,
    arms,
    clusters,
    mounts,
    w,
    d,
    trunk,
    rank,
    pitch,
    gutter,
    cut,
    padWidth,
    padDepth,
    radius,
    laneCentre,
  };
}
export type HangarDeckPlan = ReturnType<typeof planHangarDeck>;
