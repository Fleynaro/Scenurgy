import {landmarkProviders} from "./landmarks";
import { garageProvider, garageSilhouette } from "./regional-garage";
import { ContractFault } from "@scenurgy/contracts";
import {
  decodeBlock,
  type Block,
  panelEntrances,
  walkUpGrocery,
  decodeBrezhnevka,
  decodeStalinka,
  decodeHistoric,
  decodeCivic,
  decodeChurch,
  decodeIzba,
  izbaRoofSection,
  type Izba,
} from "@scenurgy/russia-pack/urban/parameters";
import type { Provider, ResolveRequest, Values } from "../contracts";
import { dice } from "../core/geometry";
import { assetResult, rejection } from "./assets";
import { design, type Form } from "./regional-stock";

import type * as regionalCards from "@scenurgy/russia-pack/urban";
type Catalog = typeof regionalCards;
type Stock = {
  form: Form;
  id: string;
  classId: string;
  decode: (pins: unknown) => Values;
  cards: (catalog: Catalog) => Catalog["khrushchyovkaCards"];
};

// Keep only the scalar decoders in a planning worker. No gallery, automobile,
// survey or mesher should run merely because a map *could* contain this region.
const catalog: readonly Stock[] = [
  { form: "walk-up", id: "russia.khrushchyovka", classId: "apartment", decode: decodeBlock, cards: (c) => c.khrushchyovkaCards },
  { form: "lift-slab", id: "russia.brezhnevka", classId: "apartment", decode: decodeBrezhnevka, cards: (c) => c.brezhnevkaCards },
  { form: "masonry-block", id: "russia.stalinka", classId: "apartment", decode: decodeStalinka, cards: (c) => c.stalinkaCards },
  { form: "historic-row", id: "russia.historic", classId: "commercial", decode: decodeHistoric, cards: (c) => c.historicCards },
  { form: "civic", id: "russia.civic-commercial", classId: "commercial", decode: decodeCivic, cards: (c) => c.civicCards },
  { form: "parish", id: "russia.church", classId: "church", decode: decodeChurch, cards: (c) => c.churchCards },
  { form: "timber-home", id: "russia.izba", classId: "house", decode: decodeIzba, cards: (c) => c.izbaCards },
];

const byForm = new Map(catalog.map((stock) => [stock.form, stock]));
const byId = new Map(catalog.map((stock) => [stock.id, stock]));

/** @param form - Programme nominated on an eligible serviced plot.
 * @returns A pinned class demand; ordinary offers remain available separately. */
export function regionalOffer(form: Form) {
  const stock = byForm.get(form);
  if (!stock) throw Error("Unknown regional stock: " + form);
  return { classId: stock.classId, providerId: stock.id };
}

/** @param stock - Installed typed decoder. @param r - One lease or authored pin.
 * @returns Full native controls, with authored settings always taking priority. */
function controls(stock: Stock, r: ResolveRequest) {
  return stock.decode({ ...design(r, stock.form), ...r.params });
}

/** @param p - Complete controls. @param stock - Known site programme.
 * @returns Native street bar, corner and wing spans; one common anchor
 * survives a change in roof projection, pitch, balcony or observer. */
function frame(stock: Stock, p: Values) {
  const module = Number(p.bayWidth);
  const stairs = stock.form === "walk-up" || stock.form === "lift-slab";
  const masonry = stock.form === "masonry-block";
  const width = stairs
    ? (2 * Number(p.bays) * module + Number(p.coreWidth)) * Number(p.sections)
    : masonry
      ? (2 * Number(p.flankBays) + 1) * module * Number(p.sections)
      : Number(p.width ?? Number(p.bays) * module);
  const side = !masonry || p.corner === "none" ? 0 : p.corner === "left" ? -1 : 1;
  const wingWidth = side ? Number(p.pavilionBays) * module : 0;
  const wingDepth = side ? Number(p.wingBays) * module : 0;
  const anchor = { x: side * wingWidth / 2, y: 0, z: -wingDepth / 2 };
  return { width, side, wingWidth, wingDepth, anchor };
}

/** @param r - Entire surveyed housing request (the same seed as native
 * realization, not a re-sampled building on the pavement's owner).
 * @returns Closed-door approach axes, in site coordinates. */
export function panelDoors(r: ResolveRequest) {
  const stock = r.providerId && byId.get(r.providerId);
  if (!stock) return;
  if (stock.form === "walk-up")
    return panelEntrances({ kind: "khrushchyovka",
      params: decodeBlock({ ...design(r, stock.form), ...r.params }) });
  if (stock.form === "lift-slab")
    return panelEntrances({ kind: "brezhnevka",
      params: decodeBrezhnevka({ ...design(r, stock.form), ...r.params }) });
  return;
}

/** @param r - Native housing lease with an explicitly chosen ground wing.
 * @returns The same commercial door for geometry and its approach. */
export function walkUpRetail(r: ResolveRequest) {
  if (r.providerId !== "russia.khrushchyovka" ||
      (r.params?.groundShop !== "left" && r.params?.groundShop !== "right")) return;
  return walkUpGrocery(decodeBlock({ ...design(r, "walk-up"), ...r.params }));
}

/** @param stock - Installed building-only producer. @returns Opt-in
 * registration. An unpinned house query must not sample these suppliers. */
function provider(stock: Stock): Provider {
  const { id, form } = stock;
  return {
    id, classes: [stock.classId], eras: ["modern"], pinnedOnly: true,
    // Shallow lintels, condensers and rails can project past the closed
    // envelope. Reserve their measured union for an occupied placement.
    variableFootprint: (request) => request.params?.interior === true,
    async build(r) {
      let p: Values;
      try {
        p = controls(stock, r);
      } catch (error) {
        if (!(error instanceof ContractFault)) throw error;
        return rejection(r, "unsupported", id + ": " + error.message);
      }
      const { anchor, width, wingWidth, wingDepth } = frame(stock, p);
      if (width + wingWidth > (r.maxWidth ?? Infinity) ||
        Number(p.depth) + wingDepth > (r.maxDepth ?? Infinity))
        return rejection(r, "conflict", id + ": structural plan exceeds available space");
      const galleries = await import("@scenurgy/russia-pack/urban");
      const card = stock.cards(galleries)[0];
      if (!card) return rejection(r, "failed", "Missing registered stock " + id);
      if (r.signal?.aborted) return rejection(r, "cancelled", "Cancelled before native survey");
      const seed = 1 + Math.floor(dice(r.seed, "building-variation") * 99999);
      try {
        // Occupied sections keep physical stock across distance tiers.
        // Ordinary closed leases retain the compact Far street envelope.
        // "private" comes from the lot planner, never an authored stock pin.
        const privateFront = r.frontage === "private" && r.context?.region === "russia" &&
          (r.context.era === undefined || r.context.era === "modern");
        const { meshes } = form === "walk-up"
          ? await galleries.buildWalkUpWorld(p, seed, r.lod < 2, privateFront)
          : await card.build({
              ...p, seed, lod: p.interior ? ["near","mid","far"][r.lod] ?? "far" : "far", ...(form === "parish" && { destructible: false }),
            });
        // Compact regional recipes omit disabled optional controls. Keep the
        // admitted explicit defaults in the occurrence receipt so the registry
        // can still verify front/rear and opt-out requests independently.
        const effective = form === "walk-up" && r.params ? {
          ...p,
          ...(r.params.entranceSide === "front" && { entranceSide: "front" }),
          ...(r.params.groundShop === "none" && { groundShop: "none" }),
          ...(r.params.interior === false && { interior: false }),
        } : r.params?.interior === false ? { ...p, interior: false } : p;
        return assetResult(r, id, effective, meshes, 0, anchor);
      } catch (error) {
        if (error instanceof ContractFault && error.code === "BudgetExceeded")
          return rejection(r, "budget", id + ": " + error.message);
        throw error;
      }
    },
  };
}

export const regionalProviders: readonly Provider[] = [...catalog.map(provider), garageProvider,...landmarkProviders];

/** @param r - The same lease used by native realization, including exact pins.
 * @returns Minimal metre and colour inputs only. Never build geometry to
 * preview a distant address. A malformed hard pin does not invite substitution. */
export function regionalSkyline(r: ResolveRequest): Values | undefined {
  if (r.providerId === garageProvider.id) return garageSilhouette(r);
  const stock = r.providerId && byId.get(r.providerId);
  if (!stock || r.classId !== stock.classId || (r.context?.era !== undefined && r.context.era !== "modern")) return;
  let p: Values;
  try {
    p = controls(stock, r);
  } catch (e) {
    if (e instanceof ContractFault) return;
    throw e;
  }
  const { width, side, wingWidth, wingDepth, anchor } = frame(stock, p);
  const depth = Number(p.depth);
  if (width + wingWidth > (r.maxWidth ?? Infinity) ||
      depth + wingDepth > (r.maxDepth ?? Infinity)) return;
  const floors = Number(p.floors ?? 1);
  const rise = Number(p.storeyHeight ?? p.height);
  const pitch = Number(p.bayWidth ?? width / Number(p.front ?? 3));
  const timber = stock.form === "timber-home";
  const section = timber ? izbaRoofSection(p as Izba) : undefined;
  const parish = stock.form === "parish";
  const cap = parish ? Math.min(width, depth) * Number(p.radius) : 0;
  // Only automatically planned Russian walk-ups receive this distant optical mask.
  // Reuse actual entrance axes instead of assuming every regional facade repeats.
  // Normal Near/Mid/Far construction never sees these transient planning scalars.
  const block = stock.form === "walk-up" && r.frontage !== undefined && r.context?.region === "russia"
    ? p as Block : undefined;
  const entries = block && panelEntrances({ kind: "khrushchyovka", params: block });
  const panelSectionWidth = block ? width / block.sections : 0;
  const entryMask = !!(entries && entries.length === block.sections &&
    block.doorWidth <= block.coreWidth && entries.every((door, index) =>
      Math.abs(door.threshold[0] - (index + 0.5 - entries.length / 2) * panelSectionWidth) < 1e-7 &&
      door.normal[0] === 0 && door.normal[1] === 1));
  return {
    width, depth, floors,
    storeyHeight: rise + (Number(p.groundHeight ?? rise) - rise) / floors,
    wallColour: Number(timber ? p.cut === "lap" ? p.sidingColour : p.logColour : p.wallColour),
    roofColour: Number(p.roofColour),
    glassColour: Number(p.glassColour),
    roof: timber ? "gable" : String(p.roof ?? "flat"),
    // A private log house and a masonry cottage are independent suppliers.
    // Snapshot the real timber eave and both ends, never a generic ridge.
    ...(section && {
      timberX: section.x, timberZ: section.z, timberRidge: section.ridge,
      timberEave: section.edge + section.skin, timberPeak: section.top + section.skin,
      timberHip: section.hip,
    }),
    pitch: Math.tan(Number(p.pitch ?? 0) * Math.PI / 180),
    raisedBase: Number(p.plinth), aperturePitch: pitch,
    apertureSill: Number(p.sill ?? p.sillHeight ?? rise * 0.2),
    apertureHeight: parish ? rise * Number(p.windowRise) : Number(p.openingHeight ?? p.height),
    apertureWidth: parish ? pitch * Number(p.windows) : Number(p.openingWidth ?? p.opening),
    ...(entryMask && { panelEntryCount: block.sections, panelEntryShare: block.coreWidth / panelSectionWidth }),
    ...(cap && {
      cap, capColour: Number(p.crownColour),
      drumHeight: cap * Number(p.drum), capHeight: cap * Number(p.crownHeight),
    }),
    ...(side && {
      wingWidth, wingDepth, wingSide: side, extraFloors: Number(p.extraFloors),
      shiftX: r.frontage ? -anchor.x : 0, shiftZ: r.frontage ? -anchor.z : 0,
    }),
  };
}
