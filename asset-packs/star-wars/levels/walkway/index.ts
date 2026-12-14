import { ownership } from "./builder";
import type { GalleryMesh, AssetPart, SurfaceSlot } from "@scenurgy/asset-sdk";
import {
  moduleStrip,
  orbitStrips,
  type Strip,
  type WalkwayOrbit,
  type WalkwaySpec,
} from "./layout";
import { openPorts, orbitJoins } from "./ports";
export { assertWalkwayJoin, attachWalkway, type WalkwayPort, type WalkwayJoin } from "./ports";
import { deckContact, draw, features, gallery } from "./shape";

export type { WalkwaySpec, WalkwayOrbit } from "./layout";
export { walkwayDesign, walkwayProvider, walkwaySymbols } from "./identity";
export { decodeWalkwayParameters, defaults, type WalkwayParameters } from "./parameters";

/** @param meshes - Existing owner draw list. @param lod - Only this representation is emitted.
 * @param id - Stable instance prefix. @param pieces - Joined unit or tier.
 * @returns Fixed contact triangles, not a computed physics shape from decorative geometry. */
function append(meshes: GalleryMesh[], lod: number, id: string, pieces: readonly Strip[]) {
  if (lod !== 0 && lod !== 1 && lod !== 2) throw new RangeError("Unknown deck representation");
  const staged: GalleryMesh[] = [],
    parts: AssetPart[] = [],
    slots: SurfaceSlot[] = [];
  // Four node/link pairs per writer keep worst-case repeated patterns under
  // the shared 16-bit batch limit. The common eight-shaft tier gets two sets
  // of draws; adding a stripe never adds a draw per occurrence.
  for (let i = 0; i < pieces.length; i += 8) {
    const first = pieces[i];
    if (!first) throw Error("Empty deck group");
    const charts = pieces.slice(i, i + 8),
      specs = charts.flatMap(features),
      data = ownership(charts, specs);
    parts.push(...data.parts);
    slots.push(...data.slots);
    staged.push(...gallery(draw(id + ".batch." + String(i), specs, lod), id, first.p));
  }
  const contact = deckContact(pieces);
  meshes.push(...staged);
  return { contact, parts, slots };
}
/** @param meshes - Local draw destination. @param lod - 0 near, 1 mid, 2 far.
 * @param spec - Positioned span, arc, annulus or closed pad. @returns Physical walking faces. */
export function appendWalkway(meshes: GalleryMesh[], lod: number, spec: WalkwaySpec) {
  const s = moduleStrip(spec),
    ports = openPorts(s);
  return { ...append(meshes, lod, spec.id, [s]), ports };
}
/** @param meshes - Local draw destination. @param lod - Requested representation.
 * @param spec - Annular node cycle. @returns One non-overlapping tread mesh for this tier. */
export function appendWalkwayOrbit(meshes: GalleryMesh[], lod: number, spec: WalkwayOrbit) {
  const tracks = orbitStrips(spec),
    joins = orbitJoins(tracks);
  return { ...append(meshes, lod, spec.id, tracks), joins };
}
export {
  WalkwayBuilder,
  linkWalkway,
  decodeWalkwayRecipe,
  walkwayContact,
  type WalkwayRecipe,
} from "./builder";
