import type { GalleryStage } from "@scenurgy/asset-sdk";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import { beam, column, slab } from "./solids";
import { Extent, type SitePoint, type Stock } from "./stream";

/** Fit a tiller and, only if the observed hull was rigged, its own sail.
 * Receive the real transom and cloth in the same origin-centred card frame;
 * the survey's period threshold and dimensions stay owned by outdoor.ts.
 * @param stock - Isolated Models emitter; never the signed stock manifest.
 * @returns A per-occurrence observer and a late assembly after the hull closes. */
export function boatRig(stock: Stock) {
  const stems = new Extent();
  let canvas: MechanismControl | undefined;
  let wood: number | undefined;
  return {
    observe(part: string, points: readonly SitePoint[], color: number) {
      if (part === "stem") {
        for (const p of points) stems.add(p);
        wood = color;
      }
      if (part !== "sail") return false;
      if (canvas) throw Error("Duplicate skiff sail");
      canvas = furlingSail(stock, points, color);
      return true;
    },
    /** Keep the shared dry display deck, but view across the sail instead of
     * down its chord. The stern remains visible at all three rudder stops. */
    stage(): GalleryStage {
      const length = stems.max[2] - stems.min[2];
      const target = stems.max[1] * (canvas ? 1.22 : 0.58);
      return {
        profile: "deck",
        floor: "matte",
        camera: [-1.44 * length, target + 0.63 * length, 0.84 * length, 0, target, 0, 0.63],
      };
    },
    finish() {
      if (wood === undefined) throw Error("No stem for rudder");
      const helm = tiller(stock, stems.max[1], stems.max[2], wood);
      return canvas ? [helm, canvas] : [helm];
    },
  };
}

/** The aft stem is the end toward which the sail's clew points (+Z).
 * Make fixed gudgeons on the transom; only the stock, blade and tiller
 * turn. The handle sweeps *above* the rail while the blade clears the
 * stern throughout its complete stroke, even without a sail fitted.
 * @param s - Origin-centred inspection stock.
 * @param h - Measured height of the transom above the waterline.
 * @param stern - Aft-most measured stem face.
 * @param wood - Matching timber from the end board.
 * @returns A three-stop, centre-parked linkage, not a movement simulation. */
function tiller(s: Stock, h: number, stern: number, wood: number): MechanismControl {
  if (!(h > 0 && stern > 0)) throw Error("Missing transom");
  const z = stern + 0.103 * h;
  const angle = (35 * Math.PI) / 180;
  const pivot: SitePoint = [0, 0, z];
  const sides = s.fine ? 10 : 6;
  for (const y of [0.38, 0.86]) {
    // Two cantilevered straps penetrate the transom slightly; terminating
    // in the surface would leave a hairline seam at grazing camera angles.
    beam(
      s,
      "gudgeon",
      "metal",
      0x564e44,
      [0, y * h, stern - 0.008 * h],
      [0, y * h, z],
      0.069 * h,
      0.047 * h,
    );
    column(
      s,
      "gudgeon",
      "metal",
      0x716351,
      [0, (y - 0.04) * h, z],
      0.08 * h,
      0.065 * h,
      0.065 * h,
      sides,
    );
  }
  // The runtime applies the difference from the authored initial pose.
  // Emit the neutral rudder here: the 70° stroke around 0.5 then gives
  // a symmetric ±35° without an initial offset or a startup transform.
  const moving = s.child(pivot);
  column(
    moving,
    "rudder-stock",
    "metal",
    0x483f37,
    [0, -0.32 * h, 0],
    1.5 * h,
    0.039 * h,
    0.039 * h,
    sides,
  );
  slab(
    moving,
    "rudder-blade",
    "wood",
    wood,
    [0, -0.49 * h, 0.143 * h],
    0.058 * h,
    0.75 * h,
    0.32 * h,
    0.019 * h,
  );
  beam(
    moving,
    "tiller",
    "wood",
    wood,
    [0, 1.157 * h, 0],
    [0, 1.238 * h, -0.98 * h],
    0.066 * h,
    0.078 * h,
  );
  return {
    id: "helm",
    path: ["rudder"],
    label: "Rudder angle",
    initial: 0.5,
    durationTicks: 54,
    stops: [
      { id: "port", label: "Port", value: 0 },
      { id: "centre", label: "Amidships", value: 0.5 },
      { id: "starboard", label: "Starboard", value: 1 },
    ],
    outputs: ["rudder-stock", "rudder-blade", "tiller"].map((part) => ({
      part: "boat / " + part,
      kind: "hinge",
      axis: [0, 1, 0],
      pivot,
      radians: angle * 2,
    })),
  };
}

/** Draw the clew toward the fixed vertical luff. Narrow alternating folds
 * provide a visible gathered edge instead of scaling the whole sail to zero.
 * The chord may run diagonally across the hull: neither X nor Z alone works.
 * @param s - Independent skiff stock.
 * @param points - Original head, tack and clew, in that order.
 * @param color - Canvas pigment from the authored triangular sail.
 * @returns The sail's own control; a bare launch never receives one. */
function furlingSail(s: Stock, points: readonly SitePoint[], color: number): MechanismControl {
  const [head, tack, clew] = points;
  if (!head || !tack || !clew || points.length !== 3 || head[0] !== tack[0] || head[2] !== tack[2])
    throw Error("Expected a single upright sail");
  const x = clew[0] - tack[0],
    z = clew[2] - tack[2];
  const chord = Math.hypot(x, z);
  if (!(chord > 0)) throw Error("Missing sail foot");
  const count = s.fine ? 8 : 4;
  let previous = tack;
  for (let i = 1; i <= count; i++) {
    const f = i / count;
    // Pleats run from the head to the foot. Do not displace either fixed
    // corner or the original far tip; only redistribute the interior strip.
    const tuck = i === count ? 0 : i & 1 ? 0.008 : -0.008;
    const edge: SitePoint = [
      tack[0] + f * x - tuck * z,
      tack[1] + f * (clew[1] - tack[1]),
      tack[2] + f * z + tuck * x,
    ];
    s.face("sail", "cloth", color, head, previous, edge);
    previous = edge;
  }
  return {
    id: "furl",
    path: ["sail"],
    label: "Mainsail",
    initial: 0,
    durationTicks: 80,
    stops: [
      { id: "set", label: "Set", value: 0 },
      { id: "reef", label: "Partly furled", value: 0.5 },
      { id: "stow", label: "Furled", value: 1 },
    ],
    outputs: [
      {
        kind: "axialScale",
        part: "boat / sail",
        anchor: tack,
        axis: [x / chord, 0, z / chord],
        initialScale: 1,
        finalScale: 0.055,
      },
    ],
  };
}
