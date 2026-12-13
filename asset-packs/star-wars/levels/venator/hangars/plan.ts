import {
  checkedGalleryValues,
  type GalleryField,
  type AssetBounds,
  type AttachmentPort,
} from "@scenurgy/asset-sdk";
import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import { key, local } from "../../invisible-hand/main-hangar/identity";

/** Both interior frames use metres: +Y up, +Z from the crew route toward the far end.
 * At the rear socket the layout rotates that same frame into the ship's starboard side. */
export type Berth = "main" | "aft";
export type HangarLod = 0 | 1 | 2;

/** [minimum,maximum,increment,dorsal default,side default,editor label,group].
 * The two first recipes are estimates from the reference views, scaled to the
 * existing ship model's 1,000-unit drawing, not claims about canon dimensions.
 * Absolute wall thicknesses are in metres; normalized controls scale with the shell. */
const ranges = {
  width: [36, 96, 0.25, 52, 64, "Outside width (m)", "Envelope"],
  length: [48, 520, 0.25, 400, 74, "Outside length (m)", "Envelope"],
  height: [14, 32, 0.1, 24, 18.5, "Deckhead (m)", "Envelope"],
  doorWidth: [1.8, 6, 0.1, 2.4, 2.4, "Crew passage width (m)", "Crew"],
  doorHeight: [2.2, 5, 0.1, 2.8, 2.8, "Crew headroom (m)", "Crew"],
  doorShift: [-0.28, 0.28, 0.01, 0, 0, "Door offset / width", "Crew"],
  reveal: [0.2, 1.2, 0.05, 0.5, 0.6, "Pressure wall (m)", "Crew"],
  bays: [2, 24, 1, 16, 4, "Repair bays per wall", "Walls"],
  recess: [0.06, 0.2, 0.005, 0.1, 0.075, "Bay depth / span", "Walls"],
  bayHeight: [0.45, 0.78, 0.01, 0.63, 0.62, "Access height / room", "Walls"],
  bayWidth: [0.54, 0.92, 0.01, 0.91, 0.79, "Clear span / repeat", "Walls"],
  rake: [0, 0.23, 0.01, 0, 0.18, "Jamb rake / mouth", "Walls"],
  braces: [0, 6, 1, 3, 4, "Service risers per bay", "Walls"],
  rails: [0, 5, 1, 3, 2, "Trunk lines", "Walls"],
  strip: [0.06, 0.34, 0.01, 0.24, 0.22, "Lamp strip (m)", "Walls"],
  pads: [0, 18, 1, 12, 2, "Landing stations per row", "Apron"],
  padLength: [0.48, 0.94, 0.01, 0.83, 0.81, "Apron length / station", "Apron"],
  padWidth: [0.27, 0.78, 0.01, 0.73, 0.47, "Apron width / row", "Apron"],
  padRise: [0, 0.16, 0.01, 0, 0.11, "Apron ramp rise (m)", "Apron"],
  beacons: [0, 8, 1, 4, 3, "Edge guides per station", "Apron"],
  dashRows: [0, 5, 1, 3, 0, "Runway centre rows", "Apron"],
  repeat: [2, 10, 0.25, 5, 4, "Deck tile pitch (m)", "Apron"],
  lampBanks: [1, 6, 1, 2, 4, "Lamp banks per span", "Roof"],
  hatchWidth: [0.45, 0.88, 0.01, 0.75, 0.75, "Flight gate / width", "Flight gate"],
  cut: [0.05, 0.23, 0.01, 0.12, 0.18, "Chamfer / height", "Flight gate"],
  opacity: [0.01, 0.4, 0.005, 0.07, 0.07, "Membrane opacity", "Flight gate"],
  railWidth: [2, 10, 0.25, 6, 6, "Dorsal ledge (m)", "Roof"],
  opening: [0, 1, 0.001, 1, 1, "Shutter separation", "Shutter"],
  red: [0, 0xffffff, 1, 0xa62a24, 0xa62a24, "Shutter lacquer", "Shutter"],
  paint: [0, 0xffffff, 1, 0x78828c, 0x72747a, "Wall enamel", "Finish"],
  frame: [0, 0xffffff, 1, 0x394653, 0x44444a, "Rib coating", "Finish"],
  soffit: [0, 0xffffff, 1, 0x3e4855, 0x404349, "Deck plates", "Finish"],
  steel: [0, 0xffffff, 1, 0xa1a6ac, 0xa69f98, "Apron paint", "Finish"],
  line: [0, 0xffffff, 1, 0xbae2ff, 0x55b9ff, "Guide optics", "Emitters"],
  lamp: [0, 0xffffff, 1, 0xe6f2ff, 0xfff3d8, "Work lights", "Emitters"],
  signal: [0, 0xffffff, 1, 0xff6530, 0xff9b4e, "Locator lenses", "Emitters"],
  gain: [0, 3, 0.01, 1.26, 1.15, "Emitter gain", "Emitters"],
  wear: [0, 1, 0.01, 0.57, 0.38, "Grain and abrasion", "Finish"],
  gloss: [0, 1, 0.01, 0.53, 0.51, "Metal polish", "Finish"],
  seed: [0, 65535, 1, 731, 86, "Plate seed", "Finish"],
  lod: [0, 2, 1, 0, 0, "Detail", "View"],
} as const;
const flags = {
  shutters: [false, false, "Supply stand-alone shutters", "Shutter"],
  atmosphere: [false, true, "Transparent atmosphere field", "Flight gate"],
  paired: [true, false, "Paired apron rows", "Apron"],
  cutaway: [false, false, "Peel roof and near wall", "View"],
} as const;
type Controls = { readonly [K in keyof typeof ranges]: number } & {
  readonly [K in keyof typeof flags]: boolean;
};
export type HangarEdits = Partial<Controls>;

/** Only topology-relevant fields appear in the editor. For example, an aft
 * gate has no red leaves; its flight opening is through the end, not the top. */
export function hangarFields(berth: Berth) {
  const fields: GalleryField[] = [
    ...Object.entries(ranges).map<GalleryField>(([key, [min, max, step, , , label, group]]) => ({
      key,
      label,
      group,
      kind: "range",
      min,
      max,
      step,
      ...(max === 0xffffff ? { display: "color" } : {}),
    })),
    ...Object.entries(flags).map<GalleryField>(([key, [, , label, group]]) => ({
      key,
      label,
      group,
      kind: "toggle",
    })),
  ];
  return fields.filter((f) =>
    berth === "main" ? f.group !== "Flight gate" : f.group !== "Shutter" && f.key !== "railWidth",
  );
}
const defaults = (i: 0 | 1) =>
  ({
    ...Object.fromEntries(Object.entries(ranges).map(([k, v]) => [k, v[3 + i]])),
    ...Object.fromEntries(Object.entries(flags).map(([k, v]) => [k, v[i]])),
  }) as Controls;
const recipes = { main: defaults(0), aft: defaults(1) };

/** Admit edits once, before allocating stock. Integer channels never accept
 * fractional repeats, even from callers that do not go through the browser. */
export function planVenatorHangar(berth: Berth, edits: HangarEdits = {}) {
  if (!Object.hasOwn(recipes, berth)) throw RangeError("Unknown hangar socket");
  const c = { ...recipes[berth], ...edits };
  for (const [k, v] of Object.entries(c)) {
    if (Object.hasOwn(ranges, k)) {
      const [min, max, step] = ranges[k as keyof typeof ranges];
      if (
        typeof v !== "number" ||
        !Number.isFinite(v) ||
        v < min ||
        v > max ||
        (step === 1 && !Number.isInteger(v))
      )
        throw RangeError("Invalid hangar dimension: " + k);
    } else if (!Object.hasOwn(flags, k) || typeof v !== "boolean")
      throw RangeError("Unknown hangar setting: " + k);
  }
  const x = c.width / 2,
    z = c.length / 2,
    h = c.height,
    main = berth === "main";
  // Keep the fin tops inside the roof ledge and protect the lateral
  // opening, even when changing the skin depth and flight width together.
  const pocket = main ? c.railWidth - 0.6 : x * (1 - c.hatchWidth) - 0.8;
  const wall = x - Math.min(c.recess * c.width, pocket);
  // A sill or a decorative rim must never take space from the declared
  // human passage, even on a custom narrow shell with an off-centre access.
  const dx = c.width * c.doorShift;
  if (Math.abs(dx) + c.doorWidth / 2 + 1.25 > wall) throw RangeError("Crew jamb meets a side bay");
  const pitch = (c.length - 2 * (c.reveal + 1)) / c.bays;
  if (pitch < 6) throw RangeError("Repair bays need at least six metres each");
  const crew: Socket = {
    at: [dx, 0, -z],
    yaw: -Math.PI / 2,
    width: c.doorWidth,
    height: c.doorHeight,
    via: "crew",
    profile: "square",
  };
  const port = passageAttachment("main", "crew", crew);
  const limits: AssetBounds = { min: [-x, -0.24, -z], max: [x, h, z] };
  // Main leaves retract into the armour pockets. The aft aperture is a
  // clipped rectangle: advertise its full-height **inscribed** clearance,
  // not a rectangular pass through the cropped corners or the sill.
  const lip = x - c.railWidth;
  const flightHalf = main ? lip * (c.shutters ? c.opening : 1) : x * c.hatchWidth;
  const flightTop = h - 0.5;
  const bevel = Math.min(flightTop * c.cut, flightHalf * 0.35);
  const clear = main ? flightHalf : flightHalf - bevel - 0.48;
  const flight: AttachmentPort | undefined =
    clear > 0.001
      ? {
          id: local("flight"),
          part: local("main"),
          contract: key("flight-mouth"),
          version: 1,
          required: false,
          tolerance: 0.0001,
          pose: main
            ? { position: [0, h, 0], rotation: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2] }
            : { position: [0, flightTop / 2, z], rotation: [0, 0, 0, 1] },
          clearance: {
            min: [-clear, main ? -z + c.reveal : -flightTop / 2 + 0.48, -0.04],
            max: [clear, main ? z - c.reveal : flightTop / 2 - 0.48, 0.04],
          },
        }
      : undefined;
  return {
    berth,
    c,
    x,
    z,
    h,
    pitch,
    wall,
    crew,
    port,
    limits,
    main,
    lip,
    flightHalf,
    flightTop,
    bevel,
    flight,
  };
}
export type HangarPlan = ReturnType<typeof planVenatorHangar>;

/** @returns A complete gallery entry, with no hidden cross-berth fields. */
export function galleryRecipe(berth: Berth, edits: HangarEdits) {
  const { c } = planVenatorHangar(berth, edits),
    fields = hangarFields(berth);
  return checkedGalleryValues(
    { fields },
    Object.fromEntries(fields.map((f) => [f.key, c[f.key as keyof Controls]])),
  );
}
