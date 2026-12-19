import { regionalSkyline } from "./regional";
import { ruralRecipe } from "./rural";
import { snowCover, snowyRoof } from "../terrain/season";
import cards, { residentInteriors, streetHouse } from "@scenurgy/buildings-pack/gallery";
import { decodeHouse } from "@scenurgy/buildings-pack/houses/parameters";
import { decodeApartment } from "@scenurgy/buildings-pack/apartments/parameters";
import { masonryRecipe } from "./masonry";
import { timberRecipe } from "./timber";
import { decodeCommercial } from "@scenurgy/buildings-pack/commercial/parameters";
import { decodeIndustrial } from "@scenurgy/buildings-pack/industrial/parameters";
import { ContractFault } from "@scenurgy/contracts";
import { dice } from "../core/geometry";
import type { Provider, ResolveRequest, Values } from "../contracts";
import { officeGrid } from "./office";
import { publicHall, workplace, works } from "./civic";
import { assetResult, rejection } from "./assets";

interface Stock {
  /** Native family public key, used only inside the adapter. */
  key: keyof typeof residentInteriors;
  /** Class consumers need not know which native operation fulfils the request. */
  classes: readonly string[];
  /** Original pack admission; accepts real dimensions between GUI step marks. */
  decode: (params: unknown) => Values;
  /** Metre range of one section: min and max width then min and max depth. */
  range: readonly [number, number, number, number];
}

const unit = (n: number) => Math.min(1, Math.max(0, n));

/** @param a - First sRGB swatch. @param b - Second sRGB swatch.
 * @param amount - Fraction of the second pigment. @returns A packed native colour.
 * Interpolate channels individually. This is material colour, never baked lighting. */
function tint(a: number, b: number, amount: number) {
  const t = unit(amount);
  return [0, 8, 16].reduce((out, shift) => {
    const left = (a >>> shift) & 255,
      right = (b >>> shift) & 255;
    return out | (Math.round(left + t * (right - left)) << shift);
  }, 0);
}

/**
 * @param sample - Independent stable fabrication streams for the current lot.
 * @param cost - Quality of finishing, not a hue selector.
 * @param historic - Demand for masonry. @param royal - Warm, tooled ornament.
 * @param future - Preference for coated metals and cooler glazing.
 * @returns Compatible low-level stock for apartment and commercial builders.
 *
 * The same aggregate tint informs stone, panels and parapets. Tinted glass
 * ranges from warm bronze through smoke and sea green to desaturated blue.
 * Keep its transmission and the frame contrast independent: dark anodised
 * frames can surround either pale reflective glass or small inset panes.
 */
function envelope(
  sample: (channel: string) => number,
  cost: number,
  historic: number,
  royal: number,
  future: number,
) {
  const mineral = unit(
    sample("aggregate") + 0.18 * historic + 0.14 * royal - 0.19 * future,
  );
  const finish = unit(0.65 * sample("polish") + 0.35 * cost);
  const metal = sample("alloy") + 0.48 * future - 0.4 * historic > 0.73;
  const clay = !metal && sample("clay") + 0.28 * historic - 0.26 * future > 0.8;
  const cladding = metal
    ? "metal"
    : clay
      ? "brick"
      : mineral + 0.24 * royal > 0.55
        ? "stone"
        : "concrete";
  const depth = sample("body"),
    pale = tint(0xc9d1d0, 0xead7b8, mineral);
  const graphite = tint(0x38444e, 0x65544a, mineral);
  const wallColour = clay
    ? tint(0x754b40, 0xcb9974, depth)
    : tint(graphite, pale, 0.08 + 0.89 * depth);
  const trimColour = tint(graphite, pale, 0.2 * depth + 0.8 * sample("frame"));
  const panelColour = tint(graphite, wallColour, 0.28 + 0.34 * sample("panel"));
  const glass = unit(sample("coating") + 0.12 * future - 0.13 * historic);
  const isGreen = glass < 0.5;
  const oxide = isGreen
    ? tint(0x785749, 0x325754, glass * 2)
    : tint(0x325754, 0x34597a, glass * 2 - 1);
  return {
    customColours: true,
    cladding,
    wallColour,
    trimColour,
    panelColour,
    glassColour: tint(
      0x20282f,
      tint(oxide, 0xb6c1c7, 0.41 * sample("silver")),
      0.33 + 0.67 * sample("tint"),
    ),
    roofColour: tint(
      0x323841,
      tint(0x909b9c, 0x92796b, mineral),
      sample("flashing"),
    ),
    accentColour: tint(tint(0x966341, 0xd4ac69, royal), 0x6dadaf, future),
    glassOpacity: 0.76 + 0.2 * sample("glass"),
    wallRoughness:
      (metal ? 0.58 : clay ? 0.94 : 0.86) - (clay ? 0.12 : 0.26) * finish,
    metalness: 0.51 + 0.34 * finish,
  };
}

/**
 * @param pick - Independent, immutable stock channels.
 * @param warmth - Controls shade projection and balcony screens.
 * @param historic - Bias toward masonry and pitched caps.
 * @param cost - Refinement of the painted frame and rail.
 * @returns A serviceable room bay, not a copy of one seafront building.
 * Less than one metre of balcony depth leaves the existing margin for
 * an outer rail on either side, even on a narrow commercial ribbon.
 */
function lodgingProfile(
  pick: (key: string) => number,
  warmth: number,
  historic: number,
  cost: number,
) {
  const terrace = pick("resort") < 0.32 + 0.51 * historic;
  const plaster = pick("washed");
  const deep = terrace ? 0x284456 : 0x166873;
  return {
    // Leave a sufficiently broad straight bay on a chamfered street face.
    roundness: 0.31,
    doorWidth: 1.35,
    cladding: "plaster",
    customColours: true,
    wallColour: tint(0xf8e9cc, terrace ? 0xebb995 : 0xaed9d0, plaster),
    panelColour: tint(deep, 0x512e42, pick("brass")),
    trimColour: terrace ? 0x355056 : 0xf7f3e5,
    accentColour: tint(0xe09c51, 0xed7054, pick("valance")),
    glassColour: tint(0x2d495f, 0x658894, pick("sea")),
    roofColour: terrace ? 0x505562 : 0x65837e,
    roof: terrace ? "mansard" : "flat",
    taper: 0,
    setbacks: 0,
    towerCap: 0,
    plant: 0,
    antenna: 0,
    artDeco: terrace ? 0.18 : 0.76,
    streamline: terrace ? 0 : 0.62,
    haussmann: terrace ? 0.63 : 0,
    tropical: warmth * 0.42,
    glazing: 0.45 + 0.2 * pick("room-glass"),
    curtainWall: 0,
    balconies: 0.65 + 0.27 * pick("balcony"),
    balconyDepth: 0.72 + 0.2 * warmth,
    loggias: terrace ? 0.04 : 0.32,
    balconyGlass: terrace ? 0 : 0.1 + cost * 0.48,
    bayWindows: 0,
    shutters: terrace ? 0.34 : 0.06,
    ledge: terrace ? 0.18 : 0.24 + 0.18 * warmth,
    bands: terrace ? 0.31 : 0.86,
    rhythm: 0.42 + 0.11 * pick("guest-bays"),
    railDensity: 0.37 + 0.38 * cost,
  };
}

/** @param params - Canonical physical recipe. @param key - Native family.
 * @param tier - Requested neighbourhood representation.
 * @returns A native tier bounded by facade work, not by triangles already allocated.
 * Apartment galleries keep deep projecting balconies at Mid. Commercial towers
 * use compact wall bands; curved sections still carry twice as many edge runs.
 * Preserve the physical design and all tier-independent glass/roof finishes. */
function projection(params: Values, key: string, tier: number) {
  if (tier === 2) return "far";
  const floors = Number(params.floors);
  const perimeter = 2 * (Number(params.width) + Number(params.depth));
  if (key === "apartments" || key === "commercial") {
    const flat = params.footprint === "bar" || params.footprint === "rectangle";
    const effort = ((floors * perimeter) / 3) * (flat ? 1 : 1.55);
    const allowance = key === "apartments" ? 185 : 810;
    if (effort > allowance || tier === 1) return "far";
    return "mid";
  }
  return tier === 1
    ? floors > 3
      ? "far"
      : "mid"
    : floors > 6
      ? "mid"
      : "near";
}

/** @param r - Hard pins and local context. @param stock - Native operation.
 * @returns Physical, reproducible dials. Defaults are a coherent single
 * frontage rather than a complete gallery campus squeezed into one lot. */
function controls(r: ResolveRequest, stock: Stock): Values {
  const c = r.context ?? {},
    sample = (key: string) => dice(r.seed, stock.key + ":" + key);
  const cost = c.cost ?? 0.25 + 0.58 * sample("cost"),
    gothic = c.gothic ?? 0,
    royal = c.royal ?? 0;
  const future = c.scifi ?? (c.era === "scifi" ? 0.88 : 0);
  const medieval = c.era === "medieval" ? 0.82 : 0;
  const modern = medieval ? 0 : (1 - future) * (0.53 + 0.39 * sample("modern"));
  const historic = Math.max(medieval, gothic);
  const [w0, w1, d0, d1] = stock.range;
  // Leave a real offset for the facade relief, eaves and entrance canopy.
  // A candidate is still rejected if the built geometry exceeds either axis.
  const span = (
    lo: number,
    hi: number,
    room: number | undefined,
    key: string,
  ) =>
    Math.max(
      lo,
      Math.floor(
        10 *
          Math.min(
            hi,
            (room ?? lo + (hi - lo) * (0.12 + 0.23 * sample(key)) + 3) - 3,
          ),
      ) / 10,
    );
  const common = {
    width: span(w0, w1, r.maxWidth, "width"),
    depth: span(
      d0,
      d1,
      r.maxDepth === undefined
        ? undefined
        : r.maxDepth - (r.classId === "tavern" ? 1 : 0),
      "depth",
    ),
    interior: false,
    medieval,
    modern,
    gothic,
    scifi: future,
    ornament: Math.min(1, 0.06 + 0.38 * cost + 0.51 * royal + 0.18 * gothic),
    glazing: Math.max(
      0.12,
      Math.min(
        0.98,
        0.37 + modern * 0.32 + 0.33 * future + 0.21 * cost - 0.24 * historic,
      ),
    ),
    pitch: 0.18 + 0.38 * historic + 0.27 * sample("roof"),
    overhang: 0.21 + 0.25 * sample("eaves"),
    abandonment: 0.11 * (1 - cost) * sample("condition"),
  };
  // Use dimensionless shoulders and setbacks. Both are inward, so adding a
  // distinctive skyline need not steal ground coverage or intrude on a street.
  const high = unit((Number(r.params?.floors ?? 12) - 3) / 17);
  const weight = sample("shoulder");
  const shoulder = weight < 0.36 ? 0 : 0.18 + 0.23 * sample("taper");
  const steps = sample("steps");
  const glazed = unit(
    0.09 + 0.81 * sample("skin") + 0.14 * future - 0.28 * historic,
  );
  const stockFinish = envelope(sample, cost, historic, royal, future);
  // Shell glass must not reveal an empty floor plate when the observer
  // disables room shaders. A pinned transparency or modeled room still wins.
  const shell = r.params?.interior !== true;
  const shop =
    r.params?.purpose === "shop" ||
    r.params?.purpose === "mall" ||
    r.params?.purpose === "market" ||
    Number(r.params?.storefront) > 0;
  const streetUse = r.params?.groundUse ?? (shop ? "retail" : r.frontage);
  // A courtyard of flats and a bank can share masonry, but not window
  // proportions. One seeded exposure per property keeps the building legible
  // when demand order, observer tier or the number of visible floors changes.
  const street = unit(
    0.12 +
      0.67 * sample("exposure") +
      0.1 * cost +
      0.13 * future -
      0.19 * historic,
  );
  const picture = Math.max(0, street - 0.6) / 0.4;
  const vertical = {
    ...stockFinish,
    ...(shell && { glassOpacity: 1 }),
    taper: shoulder * (0.42 + 0.58 * high),
    setbacks: steps < 0.34 ? 0 : 2 + Math.floor(sample("tiers") * 4),
    roundness: 0.18 + 0.72 * sample("bevel"),
    ledge: 0.04 + 0.27 * sample("ledge"),
    rhythm: 0.13 + 0.76 * sample("bays"),
    mullions: 0.12 + 0.57 * sample("posts"),
    fins: 0.36 * sample("fins") + 0.46 * future,
    frameDepth: 0.14 + 0.6 * sample("reveal"),
    glazing: unit(0.16 + 0.77 * glazed + 0.07 * cost),
    curtainWall: 0.83 * glazed * glazed,
    parapet: 0.12 + 0.68 * sample("parapet"),
    solar: sample("power") > 0.76 ? 0.2 + 0.49 * sample("collectors") : 0,
    plant: sample("equipment") > 0.34 ? 0.23 + 0.68 * sample("plant") : 0,
  };
  const crown = sample("crown");
  const retainStyle = Math.max(historic, royal, future) > 0.45;
  let shape: Values;
  switch (stock.key) {
    case "houses": {
      const inn = r.classId === "tavern";
      shape = {
        // Stay in the same local pigment family but keep houses lighter;
        // historic limewash and fired clay read separately from exposed wood.
        customColours: true,
        cladding:
          historic > 0.45
            ? sample("frame-stock") < 0.5
              ? "wood"
              : "plaster"
            : stockFinish.cladding === "concrete"
              ? "plaster"
              : stockFinish.cladding,
        wallColour: tint(
          stockFinish.wallColour,
          0xe4d5ba,
          0.31 + 0.28 * historic,
        ),
        roofColour: tint(
          stockFinish.roofColour,
          0x984d38,
          sample("clay-tile") * (1 - future),
        ),
        beamColour: tint(0x443229, 0x89603c, sample("grain")),
        accentColour: stockFinish.accentColour,
        trimColour: stockFinish.trimColour,
        rhythm: 0.2 + 0.58 * sample("fenestration"),
        glazing: unit(0.12 + 0.49 * street + 0.12 * future),
        classical: royal,
        shutters: 0.77 * historic,
        chimney: 0.75 * historic,
        porch: inn ? 0.84 : 0.26,
        doorWidth: inn ? 1.6 : 1.2,
        balcony: inn ? 0.64 : 0.08,
        floors: inn ? 2 : 1 + Math.floor(3 * sample("height")),
        roof:
          historic > 0.35 ? (sample("ridge") < 0.5 ? "hip" : "gable") : "auto",
      };
      break;
    }
    case "apartments":
      shape = {
        ...vertical,
        classical: royal,
        groundUse: streetUse ?? "private",
        // Most homes have operable, punched lights. Reserve broader glass
        // and low sills for the high-exposure tail, not every modern lot.
        glazing: unit(0.06 + 0.55 * street + 0.09 * future),
        curtainWall: 0.45 * picture * picture,
        rhythm: 0.36 + 0.6 * sample("bays"),
        facets: 2,
        footprint:
          sample("corner") < 0.29
            ? "soft"
            : sample("curve") < 0.13
              ? "oval"
              : "bar",
        roof: retainStyle
          ? "auto"
          : crown < 0.13
            ? "hip"
            : crown < 0.29
              ? "mansard"
              : "flat",
        storeyHeight: 2.88 + 0.3 * sample("ceiling") + 0.25 * cost,
        floors: 3 + Math.floor(8 * sample("height")),
        balconies: 0.03 + 0.26 * sample("projection"),
        balconyDepth: 0.76,
        towerCap: 0.41 * royal,
        loggias: 0.21 * sample("loggia"),
        // Compare the restrained bands and eyebrow canopies of marine
        // guest houses with the deeper iron balcony stacks in cooler ports.
        // A narrow mixed-use lease retains its local envelope and floor count.
        ...(Number(r.params?.guestFloors) > 0
          ? lodgingProfile(sample, unit(c.warmth ?? 0.5), historic, cost)
          : {}),
      };
      break;
    case "commercial": {
      const corner = sample("corner");
      const groundUse = streetUse ?? "lobby";
      const display = groundUse === "retail" || groundUse === "hospitality";
      const purpose =
        r.params?.purpose ??
        workplace(
          groundUse,
          Number(r.params?.floors ?? 12),
          common.width,
          sample,
        );
      const warmth = unit(c.warmth ?? 0.5);
      // The public hall of a civic block reads as masonry; an office tower
      // can still choose either a ribbon screen or individually framed bays.
      const fullHeight = purpose === "office" || purpose === "bank";
      const transparent = unit(
        (fullHeight ? 0.84 : 0.42) * glazed + 0.12 * future + 0.09 * cost,
      );
      const storeyHeight = 3.33 + 0.68 * sample("ceiling") + 0.3 * cost;
      // The planner supplies a height on a measured street. A named
      // purpose, custom facade or gallery request keeps its exact recipe.
      const office =
        purpose === "office" &&
        r.frontage !== undefined &&
        r.providerId === undefined &&
        r.maxWidth !== undefined &&
        r.maxDepth !== undefined &&
        !retainStyle &&
        (c.era === undefined || c.era === "modern") &&
        typeof r.params?.floors === "number" &&
        Object.keys(r.params).length === 1
          ? officeGrid(common, r.params.floors, storeyHeight, vertical.rhythm, transparent)
          : {};
      shape = {
        ...vertical,
        purpose,
        groundUse,
        // Localise a real admitted public frontage, not every building in a
        // Russian zone. Pins and galleries retain their old default, and an
        // explicit lettering choice always wins when native controls merge.
        ...(display && c.region === "russia" && (c.era === undefined || c.era === "modern") &&
          r.frontage !== undefined && r.maxWidth !== undefined && r.maxDepth !== undefined &&
          { signScript: "cyrillic" }),
        storefront: display ? 0.68 + 0.28 * sample("shopfront") : 0,
        // Sheltered eating fronts take a deeper valance; retain a shade-free
        // tail for colder shopfronts. Never dress the service wall.
        awnings:
          display &&
          (groundUse === "hospitality" ||
            sample("shelter") < 0.38 + 0.46 * warmth)
            ? 0.19 + 0.25 * warmth + 0.28 * sample("awning")
            : 0,
        ...(display && {
          panelColour:
            groundUse === "hospitality"
              ? tint(0x5e2229, 0x173e40, sample("restaurant"))
              : tint(0x253449, 0x594128, sample("retail")),
          accentColour: tint(0xbb6543, 0xdcb460, sample("canvas")),
        }),
        signage: display
          ? 0.68 + 0.29 * sample("nameplate")
          : groundUse === "lobby" && purpose !== "office"
            ? 0.46
            : 0,
        glazing: unit(0.19 + 0.74 * transparent),
        curtainWall: fullHeight
          ? 0.91 * transparent * transparent
          : 0.15 * transparent,
        baroque: royal,
        columns: 0,
        luxury: cost,
        facets: 2,
        footprint:
          corner < 0.24
            ? "chamfer"
            : corner < 0.36
              ? "oval"
              : corner < 0.46
                ? "soft"
                : "rectangle",
        roof: retainStyle
          ? "auto"
          : crown < 0.16
            ? "stepped"
            : crown < 0.29
              ? "pyramid"
              : crown < 0.38
                ? "vault"
                : crown < 0.43
                  ? "spire"
                  : "flat",
        roofTiers: 2 + Math.floor(sample("roof-steps") * 3),
        roofGlazing: 0.2 + 0.67 * glazed,
        crownSpan: 0.57 + 0.42 * sample("pavilion"),
        storeyHeight,
        ...office,
        belly: -0.52 * sample("pinch") * high,
        windowStyle:
          transparent < 0.36
            ? "punched"
            : transparent > 0.7
              ? "ribbon"
              : "auto",
        floors: 4 + Math.floor(23 * sample("height")),
        // Admit a 260 mm wall and the 120 mm fascia inside the 1.5 m
        // half-lot margin; deeper porticoes reserve a separate setback.
        canopy: display ? 0.26 : 0.09 + 0.18 * sample("foredoor"),
        doorWidth: 1.84 + 0.85 * sample("public-door"),
        technology: 0.2 + 0.56 * future + 0.15 * cost,
        antenna: sample("mast") > 0.62 ? 0.24 + 0.72 * sample("antenna") : 0,
        // A small independent store needs neither a mast nor setbacks.
        ...(purpose === "shop" || purpose === "market"
          ? {
              footprint: "rectangle",
              roof:
                purpose === "market"
                  ? "vault"
                  : historic > 0.5
                    ? "pediment"
                    : "flat",
              antenna: 0,
              taper: 0,
              setbacks: 0,
              plant: 0,
              storeyHeight: 4 + 0.51 * sample("ceiling"),
              glazing: 0.49,
              rhythm: 0.48,
              fins: 0,
            }
          : {}),
        ...(purpose === "market" &&
        (r.params?.marketRoof === "monitor" ||
          r.params?.marketRoof === "butterfly")
          ? {
              interior: true,
              doorWidth: 3.2,
              marketAisle: 3.9 + 1.8 * sample("public-walk"),
              marketBays: 2 + Math.floor(2 * sample("retail-unit")),
              marketLoad: 0.7 + 0.3 * sample("occupancy"),
              marketRise: 1.8 + 1.9 * sample("vent"),
              glassOpacity: 0.28 + 0.1 * sample("daylight"),
              trimColour: tint(0xd8c5a1, 0xfff7dd, sample("sign")),
              panelColour: tint(0x143f37, 0x1e344d, sample("frame-paint")),
              accentColour: tint(0xb63422, 0xd18520, sample("fabric")),
              awnings: 0.5 + 0.5 * sample("shelter"),
              signage: 0.89,
              roof: r.params.marketRoof === "monitor" ? "vault" : "flat",
            }
          : {}),
        ...(purpose === "sports" && r.params?.floors === 1
          ? {
              footprint: "rectangle",
              roof: r.params.sportRoof === "vault" ? "vault" : "flat",
              taper: 0,
              setbacks: 0,
              antenna: 0,
              plant: 0,
              storeyHeight: 3.8 + 0.64 * sample("court-height"),
              sportRise:
                1.85 +
                1.04 * sample("court-rise") +
                Number(r.params.sportRoof === "vault") * 0.85,
              glassColour: tint(0x3b6176, 0x72989c, sample("celestial")),
              highLights: 0.31 + 0.58 * sample("sky"),
              lighting: 0.56 + 0.4 * sample("sconce"),
              cladding: sample("shell") < 0.54 ? "brick" : "concrete",
              wallColour: tint(0xa76248, 0xdfd4ba, sample("cladding")),
              trimColour: tint(0xf5d8af, 0xfff9ec, sample("trims")),
              panelColour: tint(0x163448, 0x38505c, sample("screen")),
              accentColour: sample("league") < 0.5 ? 0xd74b29 : 0x0d8396,
              glazing: 0.5,
              canopy: 0.64,
              signage: 0.92,
            }
          : {}),
        ...publicHall(purpose, sample, common.depth, historic, warmth),
      };
      break;
    }
    default:
      shape = {
        ...stockFinish,
        stacks: 0,
        pipes: 0,
        escape: false,
        ...(shell && { glassOpacity: 1 }),
        ...works(
          common.width,
          common.depth,
          sample,
          historic,
          unit(c.warmth ?? 0.5),
          r.params?.purpose,
        ),
        technology: 0.2 + 0.5 * future + 0.2 * cost,
      };
  }
  const native = stock.decode({ ...common, ...shape, ...r.params });
  if (r.strictEra === "medieval" && stock.key === "houses") {
    const fault = incompatibleHouse(native);
    if (fault) throw new RangeError("Incompatible medieval house controls: " + fault);
  }
  const season = r.context?.snow ?? 0;
  if (
    season <= 0 ||
    typeof native.roofColour !== "number" ||
    native.roof === "none"
  )
    return native;
  // The same owner seed and native roof pitch colour the skyline and
  // inspectable asset. Steep roofs and exposed groups shed a partial coat
  // faster than broad terraces. No extra surface or baked light is allocated.
  const slope =
    native.roof === "flat" ? 0 : Math.min(1, Number(native.pitch ?? 0.46));
  const cover = snowCover(
    season,
    0.18 + 0.31 * slope + 0.33 * dice(r.seed, "roof-snow"),
  );
  return cover > 0
    ? { ...native, roofColour: snowyRoof(native.roofColour, cover) }
    : native;
}

/** @param p - Fully decoded house, including implicit builder defaults.
 * @returns The first conflicting component. A positive architectural
 * declaration does not legalise a garage attached by a hard override. */
function incompatibleHouse(p: Values) {
  for (const key of ["modern", "scifi", "industrial", "unfinished"] as const)
    if (Number(p[key]) > 0) return key;
  if (p.cladding === "metal") return "cladding";
  if (p.roof === "flat") return "roof";
  if (p.annex === "garage" || p.annex === "carport") return "annex";
  if (p.interior) return "interior";
  return;
}

/** @param stock - One public building builder and its scalar constraints.
 * @returns A local producer, never a cached preset mesh. */
function building(stock: Stock): Provider {
  const id = "buildings." + stock.key;
  return {
    id,
    classes: stock.classes,
    variableFootprint: (request) => request.params?.interior === true,
    ...(stock.key === "houses" && { eras: ["medieval"] }),
    async build(r) {
      const card = cards.find((c) => c.id === stock.key);
      if (!card)
        return rejection(r, "failed", "Missing registered stock " + id);
      let params: Values;
      try {
        params = controls(r, stock);
      } catch (error) {
        return rejection(
          r,
          "unsupported",
          id +
            ": " +
            (error instanceof Error ? error.message : "invalid dimensions"),
        );
      }
      // Urban LOD describes *a neighbourhood*. Do not realize every tower as
      // near inspection furniture, even when the camera approaches one block.
      const lod = projection(params, stock.key, r.lod);
      const seed = 1 + Math.floor(dice(r.seed, "building-variation") * 99999);
      try {
        const values = { ...params, seed, lod, cutaway: 0 };
        // Only compact residential infill opts into continuous wall and
        // roof sheets. Individual gallery assets keep their full relief.
        if (r.params?.interior === true && params.unfinished)
          return rejection(r, "unsupported", id + ": occupied rooms require a finished building");
        const { meshes } = r.params?.interior === true
          ? await residentInteriors[stock.key](params, seed, r.lod)
          : stock.key === "houses" && r.classId === "house" && r.sheetCourses
            ? await streetHouse(values) : await card.build(values);
        return assetResult(r, id, params, meshes, 0, { x: 0, y: 0, z: 0 });
      } catch (error) {
        if (error instanceof ContractFault && error.code === "BudgetExceeded")
          return rejection(r, "budget", id + ": " + error.message);
        throw error;
      }
    },
  };
}

const stockFamilies = [
  {
    key: "houses",
    classes: ["house", "tavern", "building"],
    range: [9, 20, 9, 18],
    decode: decodeHouse,
  },
  {
    key: "apartments",
    classes: ["apartment", "building"],
    range: [17, 44, 13, 30],
    decode: decodeApartment,
  },
  {
    key: "commercial",
    classes: ["commercial", "building"],
    range: [22, 86, 18, 86],
    decode: decodeCommercial,
  },
  {
    key: "industrial",
    classes: ["industrial", "building"],
    range: [16, 96, 18, 144],
    decode: decodeIndustrial,
  },
] as const satisfies readonly Stock[];

/** @param request - Signed lot inputs, from the same planning pass as detail.
 * @returns The first deterministic compatible native recipe, without geometry.
 *
 * The horizon may draw a distant silhouette from these physical inputs.
 * It is not a proof of fit, a registered occurrence, or permission to replace
 * detail. In particular, the real resolver still measures and may reject a
 * tight footprint; the silhouette must never serve as collision or picking.
 */
export function skylineRecipe(request: ResolveRequest): Values | undefined {
  if (
    request.signal?.aborted ||
    [request.maxWidth, request.maxDepth].some(
      (value) => value !== undefined && (!Number.isFinite(value) || value <= 0),
    )
  )
    return;
  if (request.providerId) {
    const local = regionalSkyline(request);
    if (local) return local;
  }
  if (
    request.classId === "masonry-house" ||
    request.classId === "masonry-court" ||
    request.classId === "masonry-loggia"
  )
    return masonryRecipe(request);
  if (request.classId === "longhouse" || request.classId === "byre") return ruralRecipe(request);
  if (request.classId === "merchant-house" || request.classId === "coaching-inn")
    return timberRecipe(request);
  if (request.context?.era === "medieval")
    request = { ...request, strictEra: "medieval", context: { ...request.context, scifi: 0 } };
  const rank = (stock: Stock) =>
    dice(
      request.seed,
      JSON.stringify([request.classId, "buildings." + stock.key]),
    );
  const candidates = stockFamilies
    .filter(
      (stock: Stock) =>
        (request.context?.era !== "medieval" || stock.key === "houses") &&
        stock.classes.includes(request.classId) &&
        (request.providerId === undefined ||
          request.providerId === "buildings." + stock.key),
    )
    .sort((a, b) => rank(b) - rank(a) || (a.key < b.key ? -1 : 1));
  for (const stock of candidates) {
    try {
      const params = controls(request, stock);
      if (
        Object.entries(request.params ?? {}).every(
          ([key, value]) => params[key] === value,
        )
      )
        return params;
    } catch {
      // A bounded renderer may omit the silhouette; the real resolver reports
      // validity and physical fit when the more detailed page is requested.
    }
  }
  return undefined;
}

export const buildingProviders: readonly Provider[] =
  stockFamilies.map(building);
