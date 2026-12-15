import type { ResolveRequest, Values } from "../contracts";

/**
 * Map the purpose of a *site*, not a preset title, to independent controls.
 * These values apply only to the installed street stock. Foreign offers may
 * use the same setting without implementing any of these private knobs.
 * @param r - Immutable demand including the local district context.
 * @returns Sparse physical controls; explicit edits always take priority.
 */
export function streetFinish(r: ResolveRequest): Values {
  const site = r.streetside;
  if (!site) return {};
  const c = r.context ?? {};
  const future = c.scifi ?? (c.era === "scifi" ? 0.8 : 0);
  const heritage = Math.max(c.gothic ?? 0, c.royal ?? 0, site === "rural" ? 1 : 0);
  const cast = heritage > 0.5 && heritage > future;
  const cost = c.cost ?? 0.55;
  const metal = cast ? 0x323836 : future > 0.6 ? 0x364553 : cost > 0.6 ? 0x343d43 : 0x566165;
  const trim = cast ? 0x96774d : future > 0.6 ? 0x8abcc3 : 0x76848a;
  const wood = cast ? 0x935733 : cost > 0.6 ? 0xae7240 : 0x996640;
  const coating = { metal, trim };
  const boulevard = site === "avenue";
  const square = site === "square";
  switch (r.classId) {
    case "street-light":
      // Local +Z points towards the kerb. Keep the whole lens within the
      // allocated band; even the maintenance envelope misses the clear walk.
      return {
        ...coating,
        height: cast ? 3.75 : boulevard ? 6.75 : square ? 3.65 : 5.05,
        radius: boulevard ? 0.087 : 0.071,
        base: cast ? 0.18 : 0.06,
        shaft: "metal",
        flutes: cast ? 6 : 0,
        collars: cast ? 2 : 0,
        arms: cast || square ? 0 : 1,
        central: cast || square,
        reach: 0.25,
        lift: 0.22,
        bow: 0.03,
        spread: 90,
        pendant: true,
        braces: false,
        width: cast ? 0.37 : 0.31,
        depth: cast || square ? 1 : 1.5,
        chamber: cast ? 0.42 : 0.09,
        flare: cast ? 1.17 : 1,
        round: square || cast,
        bars: cast ? 4 : 0,
        hood: cast ? 0.115 : 0.055,
        crest: cast ? 0.06 : 0,
        light: cast ? 0xffdfad : future > 0.6 ? 0xbfeaff : 0xfff3df,
        emission: future > 0.6 ? 0.45 : 0.15,
      };
    case "fence":
      return { ...coating, wood, stone: cast ? 0x8c8279 : 0x888b89 };
    case "bench":
      return {
        ...coating,
        wood,
        shell: "wood",
        gap: 0,
        places: cast || square ? 4 : 3,
        width: 0.56,
        depth: 0.47,
        rake: cast ? 14 : 10,
        armEnds: cast,
        armStep: 0,
        back: 0.41,
        slats: cast ? 5 : 4,
        open: 0.14,
      };
    case "litter-bin":
      return {
        ...coating,
        wood,
        hood: false,
        paint: metal,
        wallStock: cast ? "wood" : "metal",
        walls: cast ? 12 : 10,
        rings: cast ? 1 : 0,
        liner: cast,
        seams: cast ? 0.13 : 0,
        radius: 0.21,
        height: 0.76,
      };
    case "planter":
      return {
        ...coating,
        wood,
        round: cast,
        wall: cast ? "wood" : "stone",
        stone: cost > 0.6 ? 0xa4a49d : 0x878e8e,
        height: 0.36,
        width: 1.85,
        depth: 0.83,
        ribs: 0,
        bands: 0,
        clumps: 9,
        blades: 4,
        flowering: 0.18,
        bloom: cast ? 0xe1b594 : 0xe2dedd,
        leaf: 0x557543,
      };
    case "cycle-rack":
      return {
        ...coating,
        hoops: 3,
        spacing: 0.78,
        stripe: 0,
        tie: 0,
        depth: 0.72,
      };
    case "shelter":
      return {
        ...coating,
        bays: 3,
        pitch: 1.28,
        depth: 1.42,
        crown: 0,
        lean: 0.08,
        overhang: 0.1,
        roof: "metal",
        glazing: "glass",
        back: true,
        left: true,
        right: false,
        leanRail: false,
        markers: 1,
        canopyLights: 0,
        glass: 0x96bac4,
      };
    case "traffic-sign":
    case "traffic-signal":
      return { mount: "post", size: 0.7 };
    default:
      return {};
  }
}
