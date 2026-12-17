import type { ResolveRequest, Values } from "../contracts";
import { dice } from "../core/geometry";
import { snowCover, snowyRoof } from "../terrain/season";
import { housingFinish } from "./regional-housing-finish";
import { loggiaProgramme } from "./regional-loggia";
import { timberProgramme } from "./regional-timber";

const panel = [0xc7c2b5, 0xc1bec1, 0xcab99f, 0xbfb8a3, 0xd2cbba, 0xb6b2a8];
const refaced = [0xeddcb8, 0xc3d1ce, 0xe3c4a8, 0xe5d8bf, 0xd7c9aa];
const accents = [0x836a57, 0x8c4940, 0x77a0a3, 0xadb37c, 0xa98d6f, 0x6a8594];
const stockBrick = [0xb96648, 0xc78065, 0xcdad83, 0x8f5744, 0xad7159];
const limeBrick = [...stockBrick, 0xd2c8ac, 0xc1b9a3];
const plaster = [0xe4cba1, 0xd8aa8b, 0xe7d4b7, 0xb8c9bd, 0x9fbbca, 0xe4ba79];
const plantMembrane = [0x464c50, 0x535453, 0x575c5a, 0x62615c, 0x52545a];
const walkupMetal = [0x545b5b, 0x5d6262, 0x64615b, 0x55646b, 0x646c68];
const roofs = [0x626365, 0x51575c, 0x5f6a6d, 0x655c59];

// A few refurbished roofs retain painted standing-seam metal. Sample the
// paint before snow cover; it may disappear under a continuous winter cap.
const metal = [0x456d65, 0x45818a, 0x736257, 0x94574d, 0xb0b4b3, 0xa4a098];

/** A physical programme independent of builder names. */
export type Form =
  | "walk-up"
  | "lift-slab"
  | "masonry-block"
  | "historic-row"
  | "civic"
  | "parish"
  | "timber-home";

/**
 * @param r - Surveyed address in metres; unbounded inspection uses a modest lot.
 * @param form - Serviceable dwelling or public use, not a preset.
 * @returns Sparse native metre and manufacture inputs. Wall span is bought
 * in whole stair/lift sections. Leave real metres for entry treads, eaves,
 * hanging balconies and end-wall relief, then still verify every vertex.
 * Separate finishing lots preserve streets of the same series while letting
 * maintenance, retrofits and shutters change between neighbours.
 */
export function design(r: ResolveRequest, form: Form): Values {
  const sample = (key: string) => dice(r.seed, form + ":" + key);
  const pick = (key: string, colors: readonly number[]) =>
    colors[Math.floor(colors.length * sample(key))] ?? 0xada99d;
  const w = r.maxWidth ?? 34,
    d = r.maxDepth ?? 26;
  const cost = r.context?.cost ?? 0.44;
  const restored = sample("repairs") < 0.09 + 0.64 * cost;
  const localPanel = (form === "walk-up" || form === "lift-slab") &&
    r.context?.region === "russia" && (r.context.era === undefined || r.context.era === "modern");
  // Original construction age is not a measure of upkeep. Let work orders,
  // orientation-independent deposits and owner-by-owner maintenance overlap
  // across district budgets. Keep the old recipe for non-regional stock.
  const wear = Math.round((localPanel ?
    Math.max(0, 0.075 + 0.60 * sample("upkeep") + 0.10 * (1 - cost) -
      (restored ? 0.13 + 0.06 * sample("repaint-age") : 0)) :
    0.06 + (1 - cost) * 0.45 + 0.17 * sample("upkeep")) * 100) / 100;
  const age = Math.round((0.27 + 0.61 * sample("patina")) * 100) / 100;
  const grime = Math.round((localPanel ?
    0.04 + 0.55 * wear + 0.20 * age + 0.12 * sample("local-deposits") :
    wear * 0.7 + age * 0.21) * 100) / 100;
  const maintenance = { wear, age, grime };
  const wet = snowCover(r.context?.snow ?? 0, 0.21 + 0.33 * sample("shedding"));
  const dense = r.frontage !== undefined && r.context?.region === "russia" &&
    (r.context.era === undefined || r.context.era === "modern") &&
    (r.context.density ?? 0.9) > 0.53 && (r.context.urbanDetail ?? 1) > 0 &&
    (r.context.industry ?? 0) < 0.45;
  const masonry = dense ? limeBrick : stockBrick;
  const painted = dense && (form === "historic-row" || form === "masonry-block") &&
    sample("sheet-metal") < 0.45;
  const roofColour = snowyRoof(pick("roofing", painted ? metal : roofs), wet);
  const brick = sample("stock") < 0.23;
  const finish = brick ? "brick" : restored ? "plaster" : "concrete";
  const facing = pick("cover", brick ? masonry : restored ? refaced : panel);
  const accent = pick("trim", accents);
  const pitch = (base: number, key: string) => base + Math.floor(sample(key) * 6) * 0.05;
  const retail = r.frontage === "retail" || r.frontage === "hospitality";
  const height = sample("lift");
  switch (form) {
    case "walk-up":
    case "lift-slab": {
      const lift = form === "lift-slab";
      const coreWidth = lift ? 3.1 : 2.8;
      let bayWidth = pitch(lift ? 3.2 : 3, "pitch");
      const available = w - 1.6;
      const double = available >= 2 * (coreWidth + 2 * bayWidth);
      let sections = double && sample("stairs") < (available >= 2 * (coreWidth + 4 * bayWidth) ? 0.86 : 0.43) ? 2 : 1;
      let bays = Math.min(
        4,
        Math.max(1, Math.floor((available / sections - coreWidth) / (2 * bayWidth))),
      );
      if (dense) {
        // Quantising a 30 m wall to two stairs before matching bay sizes
        // can strand 10 m. Evaluate at most eight whole, achievable spans.
        // Margins for stair landings/end returns remain untouched. A small
        // supplier preference preserves typology when dimensions are close.
        const nominal = bayWidth, preferred = sections;
        let best = -Infinity;
        for (const cores of [1, 2])
          for (let flank = 1; flank <= 4; flank++) {
            const room = (available / cores - coreWidth) / (2 * flank);
            const module = Math.min(lift ? 3.9 : 3.7, Math.floor(room * 20 + 1e-8) / 20);
            if (module < (lift ? 3 : 2.9)) continue;
            const score = cores * (coreWidth + 2 * flank * module) -
              Math.abs(module - nominal) * 1.6 + (cores === preferred ? 0.52 : 0);
            if (score > best) {
              best = score;
              bays = flank;
              sections = cores;
              bayWidth = module;
            }
          }
      }
      const rhythm = {
        ...maintenance, roofColour, finish, wallColour: facing, sections, bays, coreWidth,
        bayWidth: Number(bayWidth.toFixed(2)),
        endColour: brick || restored ? facing : pick("end", panel),
        balconyColour: accent,
        replacement: Math.round(100 * (0.22 + 0.65 * cost)) / 100,
      };
      if (lift) {
        const floors = height < 0.12 ? 5 : height < 0.82 ? 9 : 12;
        const depth = Math.min(13, Math.max(10, Math.floor(d - 7)));
        const stagger = sections > 1 && d >= 21 ? 0.64 : 0;
        return {
          ...rhythm,
          ...(dense && {
            roofColour: snowyRoof(pick("membrane", plantMembrane), wet),
            liftRise: 1.62 + 0.02 * Math.floor(sample("overrun") * 45),
            ventilation: sample("air-orders") < 0.52 ? 1 : sample("air-orders") < 0.90 ? 2 : 3,
            ventRise: 0.68 + 0.02 * Math.floor(sample("air-gauge") * 31),
            parapetHeight: 0.24 + 0.02 * Math.floor(sample("upstand") * 12),
          }),
          floors, depth, endFinish: finish, stagger,
          coreColour: accent, accentColour: accent,
          plinth: 0.6, entryColour: pick("porch", [0x37657c, 0x385457, 0x5b656b, 0x405b69]), coreStep: -0.28,
          frontRate: 0.94, backRate: 0.83,
          phase: Math.min(bays - 1, Math.floor(sample("phase") * 2)),
          stride: sample("continuous") < 0.35 ? 2 : 3,
          glazing: Math.round(100 * (0.29 + 0.58 * sample("glazing"))) / 100,
          // Leave five metres at street level for projected shop fronts,
          // stair treads and the offset section's independent landing.
          annexDepth: retail && d >= 24 ? 1.3 : 0,
          colourBands: brick ? 0 : 1 + Math.floor(sample("belt") * 4),
          ...(dense && housingFinish("lift-slab", finish, cost, sample)),
          ...(dense && loggiaProgramme(r, { floors, depth, stagger, sections, bays, bayWidth }, sample)),
        };
      }
      const roof = sample("ridge") < 0.29 ? "gable" : "flat";
      return {
        ...rhythm, roof, roofing: roof === "gable" ? "metal" : "membrane",
        ...(dense && {
          roofColour: snowyRoof(pick(roof === "gable" ? "zinc" : "membrane",
            roof === "gable" ? walkupMetal : plantMembrane), wet),
          ...(roof === "gable" ? { pitch: 11 + Math.floor(sample("rise") * 8) } :
            { parapetHeight: 0.19 + 0.01 * Math.floor(sample("upstand") * 23) }),
          vents: sample("air-orders") < 0.29 ? 1 : sample("air-orders") < 0.83 ? 2 : 3,
          ventRise: 0.60 + 0.02 * Math.floor(sample("air-gauge") * 24),
        }),
        depth: Math.max(9, Math.min(11.4, Math.floor(d - 6))),
        floors: height < 0.12 ? 4 : 5, plinth: 0.6,
        entryColour: pick("door", [0x426b80, 0x25516e, 0x457271, 0x505a66]), endFinish: finish, seam: brick || restored ? 0 : 0.043,
        endSeam: brick || restored ? 0 : 0.032,
        offset: bays >= 2 && sample("alignment") < 0.53 ? 1 : 0,
        interval: sample("stacks") < 0.34 ? 3 : 2,
        endWindows: Math.floor(sample("gable-light") * 3),
        enclosure: Math.round(100 * (0.22 + 0.61 * sample("glazing"))) / 100,
        ...(dense && housingFinish("walk-up", finish, cost, sample)),
      };
    }
    case "masonry-block": {
      const stockPitch = Number(pitch(3.1, "pitch").toFixed(2));
      const wall = pick("cover", brick ? masonry : plaster);
      // True masonry turns only. The wing is disjoint in plan from the
      // street bar and meets its pavilion at a closed party wall.
      const turn = w >= 7 * stockPitch + 4 && d >= 24 && sample("bend") < 0.57;
      const flankBays = turn ? 2 : Math.min(4, Math.max(1, Math.floor(((w - 3) / stockPitch - 1) / 2)));
      const span = turn ? 7 : 2 * flankBays + 1;
      const bayWidth = dense ? Math.min(4, Math.max(stockPitch, Math.floor((w - 3) * 20 / span) / 20)) : stockPitch;
      const wingBays = turn ? Math.min(5, Math.floor((d - 16) / bayWidth)) : 0;
      const stock = {
        ...maintenance, roofColour, sections: 1, bayWidth, flankBays,
        depth: Math.min(dense && !turn ? 14.5 : 11, Math.max(10, Math.floor(d - 6))),
        floors: 4 + Math.floor(4 * height), plinth: 0.35,
        corner: turn ? (sample("side") < 0.5 ? "left" : "right") : "none",
        wingBays, pavilionBays: 2, extraFloors: 1,
        ...(dense && {
          stackOffset: 1, stackSpacing: sample("stacks") < 0.4 ? 3 : 2,
          streetRate: 0.96, yardRate: 0.58, startFloor: 2, endFloor: 7,
        }),
        wallColour: wall, upperColour: wall, baseColour: pick("socle", plaster),
        finish: brick ? "brick" : "plaster", shopRate: retail ? 0.8 : 0.08,
        roof: sample("ridge") < 0.33 ? "flat" : "hip",
        orderSpacing: sample("colonnade") < 0.55 ? 2 : 0,
        portico: sample("order") < 0.4 ? 0.74 : 0,
      };
      if (!dense || r.maxWidth === undefined || r.maxDepth === undefined ||
          r.params?.chimneys !== undefined) return stock;

      // Nominal roof services follow the occupied street block,
      // not the maintenance/wealth sample. The low-rise stock shares two
      // riser banks; taller stock may divide those services into three.
      // A corner/return repeats the supply programme on a shorter run.
      // Check the actual authored override for that run before assigning
      // the count, because a fitted wing can be narrower than the street.
      const intent = { ...stock, ...r.params };
      const module = Number(intent.bayWidth), floors = Number(intent.floors);
      const front = (2 * Number(intent.flankBays) + 1) * Number(intent.sections) * module;
      const bearing = intent.corner === "none" ? front : Math.min(front, module * Number(intent.pavilionBays));
      if (!Number.isFinite(bearing + floors) || bearing <= 0 || floors <= 0) return stock;

      // Stalinka places the stack axes in the inner 85% of a roof. Its
      // largest hood is 1.27 m wide. At 1.55 m between axes the caps
      // stay separated, and the existing inset keeps the outer ones on deck.
      const capacity = Math.floor(0.85 * bearing / 1.55);
      return { ...stock, chimneys: Math.min(capacity, floors >= 5 ? 3 : 2) };
    }
    case "historic-row":
    case "civic": {
      const office = form === "civic";
      const stockPitch = Number(pitch(office ? 3.5 : 3.05, "pitch").toFixed(2));
      const bays = Math.max(3, Math.min(11, Math.floor((w - 3) / stockPitch)));
      const bayWidth = dense ? Math.min(office ? 4.5 : 3.9, Math.max(stockPitch,
        Math.floor((w - 2.5) * 20 / bays) / 20)) : stockPitch;
      const wall = pick("cover", brick ? masonry : office ? refaced : plaster);
      const shared = {
        ...maintenance, roofColour, bayWidth,
        bays,
        depth: Math.max(11, Math.min((office ? 17 : 15) + (dense ? 3 : 0), Math.floor(d - 7))),
        plinth: 0.4, wallColour: wall, upperColour: wall,
        baseColour: pick("base", panel),
        streetUse: retail ? "retail" : "civic",
        finish: brick ? "brick" : office ? "stone" : "plaster",
        abandonment: 0, cracks: 0,
      };
      // Treat a retail lease below occupied homes as an insert in the old
      // bay rhythm, not a separate modern shop or a widened platform. Take
      // at most 59% of a broad bay and 1.08 m less than its full structural
      // span. Automatic procurement only fits a useful 2.10 m display;
      // narrower buildings retain the smaller divided original windows.
      const upperUse = sample("programme") < 0.51 ? "residential" : "civic";
      const displayWidth = Math.floor(Math.min(0.59 * bayWidth, bayWidth - 1.08) * 20 + 1e-8) / 20;
      const retrofit = !office && dense && r.frontage === "retail" && upperUse === "residential" &&
        r.params?.groundWidth === undefined && displayWidth >= 2.10;
      return office ? {
        ...shared, floors: 4 + Math.floor(5 * height), forecourt: 0, yard: 0,
        westBays: 0, eastBays: 0, canopy: 1.75, upperUse: "office",
        screenWidth: sample("shutters") < 0.5 ? 2 : 0,
        header: sample("rent") < 0.35 ? "ОФИС" : "none",
        enamelColour: accent,
      } : {
        ...shared, floors: 2 + Math.floor(3 * height),
        upperUse,
        ...(retrofit && { displayWidth }),
        storeyHeight: 3.85, openingHeight: 2.2,
        pedimentRise: sample("gable") < 0.7 ? 1.15 : 0,
        orderSpacing: sample("moulding") < 0.64 ? 2 : 0,
        roof: sample("ridge") < 0.6 ? "hip" : "gable",
      };
    }
    case "timber-home": {
      const stain = pick("stain", [0x856046, 0x918273, 0x7b573d, 0x8e6c4c, 0xab8a64]);
      const plan = {
        floors: height < 0.82 ? 1 : 2, width: 7 + Math.floor(3 * sample("shop")),
        depth: Math.max(6, Math.min(10, Math.floor(d - 6))),
      };
      return {
        ...maintenance, roofColour, entrance: "front", plinth: 0.4,
        ...plan,
        cut: sample("woodwork") < 0.53 ? "lap" : "round",
        logColour: stain, sidingColour: pick("clapboard", accents), gableColour: stain,
        shutters: sample("shutters") < 0.68 ? 0.73 : 0.13,
        ...timberProgramme(r, plan, sample),
        damage: 0, boarding: 0, abandonment: 0,
      };
    }
    case "parish":
      return {
        ...maintenance, roofColour, width: 12, depth: 13, height: 10.5, plinth: 0.6,
        doorWidth: 2.1, doorHeight: 2.65, sideBays: 3, bays: 1,
        apsePairs: 1, corners: sample("caps") < 0.5 ? 0 : 4,
        wallColour: pick("lime", [0xf1ecdc, 0xdad7bf, 0x9ec2ce, 0xedd7a9]),
        finish: "plaster", crownColour: sample("cap") < 0.5 ? 0xe1a62d : 0x3a8195,
      };
  }
}
