import type { Values } from "../contracts";

/** Channels address independent architectural decisions, not facade indices. */
type Sample = (channel: string) => number;

/**
 * @param use - Street-level programme, independent of upper floors.
 * @param floors - Admitted planner height; never collapse an office to a shop.
 * @param width - Usable frontage in metres after street clearance.
 * @param sample - Stable supplier streams.
 * @returns A host use compatible with the scale and the public frontage.
 *
 * Keep small tenancies below offices. A bank, market or shop can occupy
 * the entire building at modest heights, never a 25-storey market hall.
 * Museums and theatres need an explicit civic reservation from planning.
 */
export function workplace(use: Values[string], floors: number, width: number, sample: Sample) {
  const publicUse = sample("public");
  if (use === "service") return sample("laboratory") > 0.46 ? "laboratory" : "office";
  if (use === "hospitality") return floors >= 4 ? "hotel" : "shop";
  if (use === "retail" && floors <= 5)
    return width >= 26 && floors <= 3 && publicUse < 0.46 ? "market" : "shop";
  if (use === "retail" && width >= 29 && floors <= 7 && publicUse < 0.46) return "mall";
  if (use === "lobby" && floors <= 9 && publicUse < 0.27) return "civic";
  if (use === "lobby" && floors <= 12 && publicUse > 0.72) return "bank";
  return "office";
}

/**
 * @param purpose - Selected use, including an explicit author pin.
 * @param sample - Independent architectural streams for this building.
 * @param depth - Nominal inner depth in metres with a 1.5 m margin per end.
 * @param heritage - Historic influence in [0,1]; shifts proportions, not zoning.
 * @param warmth - Climatic axis; outdoor shade becomes deeper in a warm city.
 * @returns A bounded overlay on normal tower controls, or no changes for
 * an ordinary workplace. The caller applies all explicit pins last.
 */
export function publicHall(
  purpose: Values[string],
  sample: Sample,
  depth: number,
  heritage: number,
  warmth: number,
): Values {
  if (!["museum", "library", "exhibition", "theatre"].includes(String(purpose))) return {};
  const reading = purpose === "library";
  const stage = purpose === "theatre";
  const profile = sample("gallery-form");
  const classical = profile < 0.17 + 0.38 * heritage;
  const vault = !classical && profile < 0.59;
  const drum = !classical && !vault && profile < 0.78;
  const screen = !classical && !vault && !drum;
  // The arcade projects up to 2.51 m plus the skin and nameplate. Reserve
  // ~3 m on each end except on shallow authored sites, where the physical
  // fit check still owns rejection. The plan and horizon share this depth.
  const arcade = (classical || vault) && depth >= 21;
  const trim = sample("stone");
  return {
    depth: arcade ? depth - 3 : depth,
    floors: 2 + Math.floor(2 * sample("height")),
    storeyHeight: 4.3 + 0.64 * sample("galleries"),
    footprint: drum ? "polygon" : classical ? "chamfer" : "rectangle",
    facets: drum ? 4 : 2,
    roundness: classical ? 0.12 : 0.58,
    roof: drum ? "dome" : vault ? "vault" : classical ? "pediment" : "flat",
    crownSpan: 0.86 + 0.12 * sample("lantern"),
    roofRibs: 0.72,
    roofGlazing: stage ? 0 : 0.36 + 0.35 * sample("roof-light"),
    lantern: drum ? 0.47 : 0,
    // Keep industrial plant off a rooflight and the upper wall continuous
    // over the proscenium, even when adjacent towers are fully glazed.
    antenna: 0,
    solar: 0,
    plant: 0,
    setbacks: 0,
    taper: 0,
    belly: 0,
    cladding: screen && trim < 0.5 ? "metal" : "stone",
    wallColour: trim < 0.5 ? 0xcbbda3 : 0xe4e1d8,
    trimColour: screen ? 0xd4ccc1 : 0x665548,
    panelColour: stage ? 0x631e2e : 0x313d43,
    accentColour: stage ? 0xd5a45f : 0x9e6c49,
    neoclassical: classical ? 0.82 : 0,
    ledge: classical ? 0.37 : 0.13,
    columns: arcade ? 0.45 + 0.46 * sample("colonnade") : 0,
    canopy: arcade ? 0.64 + 0.31 * warmth : 0.26,
    doorWidth: 2.68 + 0.48 * sample("entrance"),
    signage: 0.92,
    awnings: 0,
    storefront: 0,
    windowStyle: classical ? "arched" : screen ? "ribbon" : "punched",
    glazing: reading ? 0.62 : stage ? 0.14 : screen ? 0.69 : 0.31,
    curtainWall: screen ? 0.71 : 0.07,
    fins: reading && !screen ? 0.28 + 0.48 * warmth : 0,
    galleryVeil: screen ? 0.58 + 0.4 * sample("aperture") : 0,
  };
}

/**
 * @param width - Usable hall width in metres.
 * @param depth - Usable depth in metres.
 * @param sample - Seeded local supplier streams, independent of visual LOD.
 * @param historic - Pressure for reused masonry rather than coated sheds.
 * @param warmth - Hotter workshops favour higher strips and shaded clerestories.
 * @param purpose - Optional explicit use; never invent a rail station or
 * shipyard without their own transport contracts.
 * @returns Single-hall industrial stock. A rear tank yard and loading ramp
 * both need extra land; a normal street plot cannot support either by fiat.
 */
export function works(
  width: number,
  depth: number,
  sample: Sample,
  historic: number,
  warmth: number,
  purpose?: Values[string],
): Values {
  const supply = sample("works"),
    wide = width >= 24 && depth >= 22;
  const use =
    purpose ??
    (wide
      ? supply < 0.28
        ? "warehouse"
        : supply < 0.51
          ? "fabrication"
          : supply < 0.76
            ? "depot"
            : "factory"
      : supply < 0.42
        ? "workshop"
        : supply < 0.73
          ? "utility"
          : "laboratory");
  const freight = use === "warehouse" || use === "depot";
  const lab = use === "laboratory";
  const craft = use === "workshop" || use === "fabrication";
  const ridge = sample("ridge");
  const masonry = !lab && (historic > 0.4 || sample("brickworks") < 0.22);
  // Each extra opening needs a usable frontage. Loading gates face outward
  // and closed shutters never enlarge the reserved site with parked leaves.
  return {
    purpose: use,
    profile: lab ? "soft" : !freight && ridge > 0.68 ? "chamfer" : "rect",
    corner: 0.26,
    facets: 2,
    gates: lab ? 0 : freight ? Math.floor(width / 9) : 1,
    // A folded guard projects 1.6 m from a 280 mm skin plus a
    // 90 mm half-width. Four metres of total clearance in the centred
    // lot keeps the outer shoulder inside, including the narrowest hall.
    ...(craft && depth >= 19 ? { depth: depth - 1 } : {}),
    gateSystem: freight ? "sectional" : craft && depth >= 19 ? "folding" : "roller",
    openGates: 0,
    canopy: 0.12 + 0.16 * warmth,
    storeyHeight: lab ? 4.2 : freight ? 7.2 : 5.4 + 1.3 * sample("headroom"),
    floors: lab ? 2 : 1,
    roof: lab
      ? "flat"
      : craft
        ? ridge < 0.63
          ? "sawtooth"
          : "monitor"
        : freight
          ? ridge < 0.44
            ? "barrel"
            : "gable"
          : ridge < 0.5
            ? "shed"
            : "folded",
    roofBays: Math.min(6, Math.max(2, Math.round(width / 7))),
    skylights: craft ? 0.78 : lab ? 0.04 : 0.33,
    windowSystem: lab ? "curtain" : masonry ? "arched" : freight ? "strip" : "grid",
    glazing: lab ? 0.63 : freight ? 0.18 : 0.36 + 0.24 * sample("daylight"),
    clerestory: freight ? 0.87 : lab ? 0.08 : 0.29 + 0.26 * warmth,
    ribs: masonry ? 0.04 : 0.26 + 0.54 * sample("ribs"),
    ...(masonry
      ? { cladding: "brick", wallColour: 0x9b5a42, victorian: 0.56 }
      : { cladding: lab ? "concrete" : "metal" }),
  };
}
