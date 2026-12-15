import type { GalleryBuilder, GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { cabinControls, type CabinSettings } from "./layout";
export { cabinControls, atStCabinSymbols, roundHatch, type CabinSettings } from "./layout";

/** Construct the host instance, including parked access and liner contact triangles. */
export async function buildAtStInstance(
  patch: Partial<CabinSettings> = {},
  quality: GalleryGeometryQuality = "standard",
) {
  const p = cabinControls.decode(patch);
  const { assembleAtSt } = await import("./assembly");
  return assembleAtSt(p, quality);
}
/** Gallery projection intentionally transfers no duplicate contact triangles. */
export async function buildAtSt(
  patch: Partial<CabinSettings> = {},
  quality: GalleryGeometryQuality = "standard",
) {
  return (await buildAtStInstance(patch, quality)).model;
}
/** Optional host access helpers load on demand, not during pack discovery. */
export const atStAccess = () => import("./access");
export const atStSource = () => import("./rig");
export const atStGallery: GalleryBuilder = {
  id: "at-st",
  name: "Imperial AT-ST Walker",
  category: "Vehicles",
  rigged: true,
  geometryQuality: true,
  description:
    "Walk uses the source track. Park for the roof control, or board through the hatch in the open-roof preset.",
  tags: ["AT-ST", "walker", "шагаход", "бипед", "Imperial", "cockpit", "кабина", "люк", "Walk"],
  fields: cabinControls.fields,
  presets: (
    [
      ["Walk", "The source rig and Walk timeline. Press Animate to inspect.", {}],
      ["Parked", "Exterior with live round roof hatch.", { view: 1, hatch: 0 }],
      [
        "Roof access",
        "Round hatch open. Adjust Boarding to descend along its centreline.",
        { view: 2, hatch: 1, boarding: 0 },
      ],
      [
        "Crew compartment",
        "Twin seats, switches, inlaid displays and quilted wall liner.",
        { view: 3 },
      ],
      [
        "Boarded · left",
        "Seated sight line of the left occupant.",
        { view: 2, hatch: 1, boarding: 1 },
      ],
      [
        "Boarded · right",
        "Seated sight line of the right occupant.",
        { view: 2, hatch: 1, boarding: 1, rightSeat: 1 },
      ],
      [
        "Weathered walk",
        "Scuffed ochre panels over charcoal fittings.",
        { hullTint: 0xb2a891, wear: 0.89, railTint: 0x57544f, gloss: 0.11 },
      ],
    ] satisfies [string, string, Partial<CabinSettings>][]
  ).map(([name, description, values]) => ({
    name,
    description,
    values: { ...cabinControls.decode(values) },
  })),
  build: (values) => buildAtSt(values as Partial<CabinSettings>),
  buildGeometry: (values, ctx) => buildAtSt(values as Partial<CabinSettings>, ctx.geometryQuality),
};
