import { choice, range } from "../fields";

/**
 * The wire decoder and the inspector both read these controls. Except for the
 * discrete structure and count, values are dimensionless design weights in
 * [0, 1]. The fitter converts them to metres on the actual last floor, after
 * any changes in orientation, scale or displacement along the shaft.
 */
export const roofControls = {
  /** Choose the load-bearing silhouette directly or infer it from the style weights. */
  roof: choice(
    "Roof profile",
    "auto",
    "flat",
    "pediment",
    "pavilion",
    "mansard",
    "dome",
    "vault",
    "pyramid",
    "stepped",
    "spire",
  ),
  /** Increasing the rise steepens a dome, gable or taper without moving its feet. */
  pitch: range("Crown rise", 0.45),
  /** Projection of the cornice beyond the outer face of the wall. */
  overhang: range("Cornice projection", 0.25),
  /** Height of the continuous rim around the roof plate. */
  parapet: range("Parapet height", 0.38),
  /** Width of a raised crown relative to the space left between the perimeter fittings. */
  crownSpan: range("Crown spread", 0.77),
  /** Coverage of glass on eligible roofs, from standing seam metal to a glazed enclosure. */
  roofGlazing: range("Glazed roof coverage", 0.78),
  /** Primary rib density. The same structural axes survive simplification. */
  roofRibs: range("Roof rib density", 0.5),
  /** Number of diminishing eaves or setbacks on pavilion and stepped crowns. */
  roofTiers: range("Crown tiers", 3, 1, 5, 1),
  /** Raise a lantern on a level seat. Zero removes both lantern and reservation. */
  lantern: range("Roof lantern", 0),
  /** Depth of the perimeter terrace and guard. Zero releases the reserved strip. */
  rooftopTerrace: range("Roof terrace", 0),
  /** Amount of roof equipment along the service edge. Zero omits it entirely. */
  plant: range("Mechanical plant", 0),
  /** Coverage of the tilted collector bank. Zero leaves the space free. */
  solar: range("Solar array", 0),
  /** Height of the central radio mast, with zero meaning no mast. */
  antenna: range("Aerial height", 0),
};
