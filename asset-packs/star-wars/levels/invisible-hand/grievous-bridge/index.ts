import { buildGrievousBridgeExterior } from "./exterior";
import { buildGrievousFittings, type GrievousFittingStyle } from "./fittings";
import { buildGrievousStructure } from "./structure";

type Lod = 0 | 1 | 2;

/** Weather shell and the original surveyed aperture frames, mullions and
 * transparent panes, in room-local metres. Installed in both ship modes at
 * the same physical datum. Never append this envelope twice.
 * @param lod - The common Near / Mid / Far tier, from 0 to 2.
 * @returns Metal cladding and exactly one set of surveyed glazing. */
export function buildGrievousEnvelope(lod: Lod) {
  return { meshes: [...buildGrievousBridgeExterior(lod), ...buildGrievousStructure(lod, "envelope")] };
}

/** Internal deck, ceilings, hatch, closures and room furniture, without the
 * exterior weather shell or its original panes. This is the only piece the
 * ship's optional embedded-interior setting may add or remove.
 * @param lod - The same distance tier as the mounted envelope.
 * @param style - Optional room finish overrides; positions and apertures are unchanged.
 * @returns Non-overlapping complement of the envelope within the Levels build. */
export function buildGrievousCabin(lod: Lod, style?: GrievousFittingStyle) {
  return { meshes: [...buildGrievousStructure(lod, "cabin"), ...buildGrievousFittings(lod, style)] };
}

/** Standalone Levels card. Use the same two builders and coordinate frame
 * as the mounted ship, so the standalone cabin cannot develop its own
 * incompatible exterior or a second window belt.
 * @param lod - The common Near / Mid / Far tier.
 * @param style - Optional room finish overrides.
 * @returns Complete room, with the original glass represented exactly once. */
export function buildGrievousBridge(lod: Lod, style?: GrievousFittingStyle) {
  return { meshes: [...buildGrievousEnvelope(lod).meshes, ...buildGrievousCabin(lod, style).meshes] };
}
