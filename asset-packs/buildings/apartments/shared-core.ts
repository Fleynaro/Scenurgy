import { platePitch } from "../houses/open-slab";
import type { SiteStepSeat, SiteCoreCut, SiteDeckStack } from "@scenurgy/settlement-pack/fit-out";
import {
  projectSiteAsset,
  roadSection,
  sitePathLiftM,
  type SitePoint,
  type SiteStyle,
  type SiteStockFrame,
} from "@scenurgy/settlement-pack";
import { buildingEntry, buildingSlot } from "../construction";
import { mesh } from "../houses/mesh";
import { houses } from "../houses/symbols";
import { design } from "../site";
import { deck } from "./interior/plan";
import { palette, substances } from "./materials";
import { decodeApartment, type Apartment } from "./parameters";
import { survey } from "./survey";

/** @param style - Inherited dimensional, material and era controls.
 * @param seed - Variation for façade details and reflected plans, never the contract dimensions.
 * @param steps - Optional aligned step count.
 * @param floors - Authored occupied levels. @returns One empty, straight wing.
 * At most four 26 × 20 m floors keep the exterior in a volumetric tier of
 * the native facade even on distant requests. Never use its high-rise sheet
 * proxy as a room wall. A broader wing allows two independent room banks
 * and space for a common landing on either side of the connecting well. */
export function sharedWing(
  style: SiteStyle,
  seed: number,
  floors: number,
  steps?: number,
): Apartment {
  if (!Number.isSafeInteger(floors) || floors < 2 || floors > 4)
    throw RangeError("Unsupported storey schedule");
  const { architecture, variation, richness } = design(style, seed);
  return decodeApartment({
    ...architecture,
    interior: true,
    floors,
    width: 23 + 3 * richness,
    depth: 18 + 2 * richness,
    storeyHeight: platePitch(richness, steps),
    doorWidth: 1.28 + 0.44 * richness,
    hallWidth: 1.8 + 0.3 * richness,
    stairWidth: 1.09 + 0.18 * richness,
    // The same plan can be reversed without flipping the public door.
    stairSide: variation < 0.5 ? "left" : "right",
    apartmentsPerFloor: richness < 0.63 ? 4 : 2,
    roomBias: 2 * style.period - 1,
    roomsPerApartment: 1,
    elevator: false,
    panel: (1 - richness) * architecture.modern,
    balconies: 0.2 + 0.5 * variation,
    glazing: 0.25 + 0.48 * style.period,
    ornament: richness,
    solar: architecture.scifi,
    fins: richness * architecture.scifi,
    shutters: architecture.medieval,
    rhythm: 0.42 * variation,
    // Projecting or recessed bays would change the inside finish of the
    // reserved wall. Ordinary projecting balconies preserve that finish.
    loggias: 0,
    bayWindows: 0,
  });
}

/** @param p - One straight residential section in its native local frame.
 * @param depth - Depth of the graded parcel, NOT the facade.
 * @param seat - Explicit request for end panels on the retained plate.
 * @returns The public SDK port, granted bearing, and clear piers.
 * The native slab starts at y=0. Translate by the path lift as a rigid
 * body, not by moving the first floor independently of the door. */
export function sharedSection(p: Apartment, depth: number, seat?: SiteStepSeat): SiteDeckStack {
  const halfWidth = p.width / 2,
    halfDepth = p.depth / 2;
  const mouth = halfDepth + p.wallThickness;
  const entry = buildingEntry(p, { id: "w0.entry", position: [0, sitePathLiftM, mouth], yaw: 0 });
  const height = p.storeyHeight - deck;
  const inner = Math.max(2.3, p.doorWidth + 0.6);
  // Keep two 200 mm bearing strips inside the shaft and one full clear
  // hall beside its outer rim. Neither may project into a private entrance.
  const outer = inner + 2 * p.stairWidth + 0.4;
  const far = outer + p.hallWidth + 0.32;
  const left = p.stairSide === "left";
  const surfaces = Array.from(
    { length: p.floors },
    (_, i) => "w0.f" + String(i) + ".slab." + (i ? "floor" : "stone"),
  );
  const first = surfaces[0];
  if (!first) throw RangeError("No ground-floor slab");
  return {
    ownership: "host-decks",
    ...(seat && {
      seat: {
        ...seat,
        ends: surfaces.map((_, i) => halfDepth + p.wallThickness + (i ? p.ledge : 0.08)),
      },
    }),
    socket: houses.key("entry"),
    entry,
    halfWidth,
    halfDepth,
    height,
    surfaces,
    banks: left ? [-far, inner] : [-inner, far],
    stations: p.apartmentsPerFloor === 4 ? [halfDepth * p.roomBias * 0.17] : [],
    wells: [left ? [-outer, -inner] : [inner, outer]],
    storeys: surfaces.map((_, i) => [sitePathLiftM + i * p.storeyHeight, height]),
    approach: [
      [first, halfDepth, mouth + 0.08],
      ["frontage.walk", mouth + 0.08, depth / 2],
    ],
  };
}

/** @param h - Host's exact support grant. @param cut - Candidate request.
 * @returns True for a bounded hole strictly within one permitted strip.
 * The 2 m landings are mandatory, including for a foreign provider that
 * may not agree with Levels about the appropriate rise and run. */
export function acceptsCut(h: SiteDeckStack, cut: SiteCoreCut): boolean {
  if (!Array.isArray(cut) || !Object.is(cut.length, 4) || !cut.every(Number.isFinite)) return false;
  const [a, b, c, d] = cut;
  return (
    b - a >= 1.5 &&
    d - c >= 2 &&
    c >= 2 - h.halfDepth &&
    d <= h.halfDepth - 2 &&
    h.wells.some(([u, v]) => a >= u && b <= v)
  );
}

/** @param frame - Single owner. @param p - Admitted apartment.
 * @param h - Socket and surface grants. @param cut - Accepted circulation void.
 * @param seed - Native variation key. @param pitch - Metric path cell width.
 * @param access - Emit only a proven connection to a neighbouring dry street.
 * The wall chart reserves masonry behind every partition before estimating
 * glazing. FloorSlab sheets are the authoritative bearing after the split,
 * not a box collider spanning the open part of the core. */
export function mountWing(
  frame: SiteStockFrame,
  p: Apartment,
  h: SiteDeckStack,
  cut: SiteCoreCut,
  seed: number,
  pitch: number,
  access: boolean,
) {
  if (!acceptsCut(h, cut)) throw RangeError("Outside deck grant");
  const [x0, x1, z0, z1] = cut;
  const stops = h.banks.flatMap((x) => [-h.halfDepth, h.halfDepth].map((z) => [x, z] as const));
  for (const z of h.stations) stops.push([-h.halfWidth, z], [h.halfWidth, z]);
  const { d, entries } = survey(p, seed, frame.fine ? 1 : 2, 0, undefined, {
    stops,
    cut: { x0, x1, z0, z1 },
    ...(h.seat && { seat: h.seat }),
  });
  const e = entries[0];
  if (
    entries.length !== 1 ||
    !e ||
    e.id !== h.entry.id ||
    e.yaw !== 0 ||
    e.position[0] !== 0 ||
    e.position[1] !== 0 ||
    e.position[2] !== h.entry.pose.position[2] ||
    d.shapes.some((s) => s.id.includes(".inside."))
  )
    throw RangeError("Unmatched public approach");
  const material = substances(p);
  projectSiteAsset(
    frame,
    {
      geometry: mesh(d),
      palette: palette(p),
      substances: material,
      finishPrefix: "buildings:finish.",
      offset: [0, sitePathLiftM, 0],
      solidParts: new Set(
        d.shapes.filter((s) => s.type === "FloorSlab" || s.options.solid).map((s) => s.id),
      ),
      *slots() {
        const seen = new Set<string>();
        for (const shape of d.shapes) {
          const slot = buildingSlot(shape, p, material);
          if (!seen.has(slot.id)) {
            seen.add(slot.id);
            yield slot;
          }
        }
      },
    },
    "buildings",
  );
  if (!access) return;
  const lip = h.approach.at(-1);
  if (!lip || lip[1] >= lip[2]) throw RangeError("Absent registered frontage");
  const [name, from, to] = lip;
  const lane = roadSection(pitch).pathHalf;
  const throat = Math.min(p.doorWidth / 2, lane);
  const strip: SitePoint[] = [
    [-throat, sitePathLiftM, from],
    [-lane, sitePathLiftM, to],
    [lane, sitePathLiftM, to],
    [throat, sitePathLiftM, from],
  ];
  frame.mesh.face(
    frame.owner,
    name,
    "stone",
    0xb3aca2,
    strip.map((v) => frame.point(v)),
    undefined,
    undefined,
    true,
    { kind: "opaque" },
    true,
  );
}
