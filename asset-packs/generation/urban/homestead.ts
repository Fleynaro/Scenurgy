import { sideGarage } from "./garage";
import type { ContextAt } from "../contracts";
import { cottage } from "./regional";
import { orchardTree, berryBush } from "./grove";
import { dice } from "../core";
import type { Parcel } from "./frontage";
import { level } from "./terrace";
import { offset } from "./metric";
import { clearWalk, type Kind, type Slot } from "./pockets";
import { halfDrive, halfPath } from "./yard";

// The corridor is the local building tradition. Individual owners still
// choose masonry, trim, gutter line and the degree of modernisation.
const stucco = [0xe3d6b9, 0xe1bd93, 0xe2c7bb, 0xbdb4a2, 0xe6dfce, 0xcfb696];
const siding = [0x9fafa4, 0xd9cbab, 0x97acbf, 0xa09d93, 0xae7d6a, 0xdbddd4];
const tile = [0x974c36, 0x8d573b, 0x8b4733, 0xa7603a, 0x6d4736];
const weathered = [0x6d645b, 0x70594c, 0x766951, 0x544e4a, 0x605246];
const slate = [0x535a62, 0x605952, 0x485560, 0x684d44, 0x524f4a];

/** @param span - Width remaining after both gate exclusions.
 * @param wood - Regionally typical paling or masonry with railings.
 * @param low - Lower wall where residents have preserved a view.
 * @returns A fitted run. The opening is a physical omission, not a
 * transparent or collision-bearing "open" panel across a path. */
function gardenWall(span: number, wood: boolean, low: boolean): Kind {
  const bays = Math.min(5, Math.max(1, Math.ceil((span - 0.31) / 3.5)));
  const pitch = Math.min(3.8, Math.floor(((span - 0.31) * 20) / bays) / 20);
  return {
    classId: "fence",
    params: {
      survey: "[]",
      corner: 0,
      rise: 0,
      gate: false,
      opening: 0,
      bays,
      pitch,
      height: low ? 0.79 : 1.1,
      postStock: wood ? "wood" : "stone",
      picketStock: wood ? "wood" : "metal",
      railStock: wood ? "wood" : "metal",
      plinth: wood ? 0.1 : low ? 0.29 : 0.43,
      courses: wood ? 1 : 2,
      blocks: 3,
      pointed: 0,
      arch: 0,
      pickets: wood ? 9 : 7,
      fill: wood ? 0.48 : 0.19,
      trimRings: false,
      medallions: 0,
      damage: 0,
      braces: false,
    },
  };
}

/** @param seed - World drawing seed. @param id - Uncut site key.
 * @param depth - Private plot depth. @returns Shared front wall for
 * pre-construction bearing survey and the native building controls. */
export function houseDepth(seed: number, id: string, depth: number) {
  return Math.floor(90 + 10 * Math.min(6.8, depth - 20) * dice(seed, id + ":home:length")) / 10;
}

/** @param lot - Approved, freely accessible frontage.
 * @param seed - Global drawing seed.
 * @param step - Common finished grade.
 * @param local - Optional timber residence nominated for this private plot.
 * @param contextAt - Optional final regional check under a secondary building.
 * @returns A buildable detached garden home or no override on a shallow,
 * inaccessible, historic or urban plot. Keep the primary pivot unchanged
 * so even a garage across a page boundary belongs to its original owner. */
export function homestead(lot: Parcel, seed: number, step: number, local?: Kind, contextAt?: ContextAt): Slot[] | undefined {
  const { id, at, yaw, width, depth, context, verge, kerbReach } = lot;
  if (
    lot.village ||
    lot.court ||
    lot.exposed ||
    !kerbReach ||
    context.era === "medieval" ||
    width < 14 ||
    depth < 20 ||
    (!lot.bench && lot.urbanity >= 0.75 && lot.density >= 0.6 && lot.centerScore >= 0.23)
  )
    return;
  const detail = context.urbanDetail ?? 1;
  const pick = (key: string) => dice(seed, id + ":home:" + key);
  const district = dice(seed, lot.corridor + ":craft");
  const warm = (context.warmth ?? 0.51) * 0.62 + district * 0.28 + pick("sun") * 0.1 > 0.57;
  const modern =
    (context.scifi ?? (context.era === "scifi" ? 1 : 0)) > 0.44 ||
    pick("period") < (warm ? 0.24 : 0.095) * (1 - (context.gothic ?? 0));
  const wood = !modern && !warm && pick("siding") > 0.29;
  // Roofers finish pairs of adjoining addresses before the next phase.
  // Both phases belong to this street, but a whole row of red tiles should
  // not follow solely from the district temperature. Use the complete
  // station number (not local order after rejected parcels or a page cut).
  const shift = Math.floor(6 * dice(seed, lot.corridor + ":roofs:" + String(lot.block)));
  const phase = (((lot.station + shift) % 6) + 6) % 6;
  const clay = warm && phase < 3;
  const roof = modern ? slate : clay ? tile : phase < 5 ? weathered : slate;
  const wall = warm ? stucco : siding;
  const hip = phase === 2 || phase === 5 ? false : pick("ridge") < (warm ? 0.74 : 0.32);

  // The native builder pivots on the main volume, not the asymmetric
  // envelope. Reserve the full wing plus 55 cm on either side for eaves.
  const wing = width >= 21 && pick("bay") > 0.5 ? 4.1 : 3.65;
  const timber = !lot.bench && local?.classId === "house" && !!local.providerId;
  const finishes = cottage(lot, seed);
  const garage = !timber && width >= 9 + 2 * (wing + 0.55) && pick("garage") < 0.83;
  const hand = pick("hand") < 0.5 ? -1 : 1;
  const maxWidth = Math.min(15.2, width - 2 * (garage ? wing + 0.55 : 1.35));
  const main = Math.floor(90 + 10 * (maxWidth - 9) * (0.28 + 0.72 * pick("span"))) / 10;
  const length = houseDepth(seed, id, depth);
  const offer = finishes && !garage ? sideGarage(lot, seed, hand, main, length, step) : undefined;
  const address = offer && contextAt?.(offer.slot.at);
  const shed = offer && address?.region === context.region &&
    (address?.era === "modern" || address?.era === undefined) ? offer : undefined;
  const drive = shed?.drive ?? (garage ? (hand * (main + wing)) / 2 : 0);
  const apron = verge + kerbReach;
  const garden = (depth - length) / 2 + 0.5;
  const floors = pick("storeys") < (warm ? 0.44 : 0.3) ? 1 : 2;
  const house: Kind = {
    classId: "house",
    params: {
      width: main,
      depth: length,
      floors,
      storeyHeight: 2.87 + 0.32 * pick("height"),
      cladding: wood ? "wood" : warm || modern ? "plaster" : "brick",
      customColours: true,
      wallColour: wall[Math.floor(wall.length * pick("paint"))] ?? 0xd2c4bb,
      roofColour: roof[Math.floor(roof.length * pick("roof"))] ?? 0x784234,
      trimColour: modern ? 0x464344 : pick("trim") < 0.8 ? 0xf5eddb : 0x644538,
      roof: modern ? "flat" : hip ? "hip" : "gable",
      modern: modern ? 0.92 : 0.15 + pick("new") * 0.28,
      mediterranean: warm && !modern ? 0.46 + 0.41 * pick("clay") : 0,
      overhang: 0.33 + 0.38 * pick("shade"),
      pitch: modern ? 0 : (warm ? 0.18 : 0.43) + 0.31 * pick("pitch"),
      porch: 0.16 + 0.65 * pick("patio"),
      balcony: floors > 1 && pick("balcony") < 0.36 ? 0.54 : 0,
      chimney: modern ? 0 : pick("chimney"),
      shutters: modern ? 0 : pick("shutter") ** 2,
      dormer: modern || warm ? 0 : pick("attic"),
      plinth: 0.12 + 0.24 * pick("base"),
      ...finishes,
      ...(finishes && { mediterranean: 0 }),
      annex: garage ? (warm && pick("cover") < 0.4 ? "carport" : "garage") : "none",
      annexSide: hand === 1 ? "right" : "left",
      annexWidth: wing,
      annexDepth: Math.max(0.5, (5.9 + 1.8 * pick("run")) / length),
      annexPitch: modern ? 0 : 0.24,
    },
  };
  // Snow is a separate seasonal pass on the common house. Its pigment
  // must be free to change, not treated as an author's exact paint pin:
  // otherwise a settled snowfall could silently evict this whole lease.
  if (finishes && context.snow && house.params) {
    const pins = { ...house.params };
    delete pins.roofColour;
    house.params = pins;
  }
  const slots: Slot[] = [
    { id, at, width: shed?.room ?? width, depth,
      options: timber
        ? [{ ...local, params: { ...local.params, depth: length, doorPosition: 0.5 } }, house]
        : [house], step, ...(lot.bench && { y: lot.bench.deck }) },
    {
      id: id + ":paving",
      at: offset(at, yaw, 0, apron / 2),
      width: lot.pavingWidth,
      depth: depth + apron,
      options: [
        {
          classId: "public-paving",
          params: {
            width: lot.pavingWidth,
            depth: depth + apron,
            rise: step,
            layout: "garden-home",
            ...(lot.isolatedWalk && { isolatedWalk: true }),
            apron,
            drive,
            garden,
            ...(lot.bench && { landing: 2.65 }),
          },
        },
      ],
    },
  ];
  if (shed) slots.push(shed.slot);
  const place = (tag: string, x: number, z: number, span: number, run: number, options: Kind[]) => {
    slots.push({
      id: id + ":" + tag,
      at: offset(at, yaw, x, z),
      width: span,
      depth: run,
      options,
      step,
      ...(lot.bench && { y: level(lot.bench, x, z) }),
      streetside: "local",
    });
  };
  // A back orchard breaks up opposing blank gardens. Its whole growth
  // envelope stays behind the eaves; no shadow or collision proxy is used.
  // Height, clearance and shades vary by bed. Blossom remains part of
  // the common nursery stock: overriding it for every spot would reroll
  // the alpha pattern and duplicate an entire texture for a few petals.
  const back = (depth - length) / 2 - 1.6;
  if (back >= 4.6 && detail > 0 && pick("orchard") < 0.86 * detail) {
    const crown = back >= 6.3 ? 1.8 : 1.3;
    place(
      "orchard",
      -hand * width * 0.23,
      -depth / 2 + 1.06 + back * 0.5,
      width * 0.46,
      back - 0.32,
      [orchardTree(warm, crown)],
    );
  }
  // Share the calm, ungraded space behind the eaves between a fruit
  // tree and a family table. The terrace must not block the front path,
  // driveway, rear hedge, or the orchard on the opposite half.
  if (back >= 5.95 && detail > 0 && pick("dining") < 0.52 * detail && (context.snow ?? 0) < 0.74) {
    // A different cloth is cheaper than another model, but four adjacent
    // sunshades in identical fabric still read as a cafe, not family yards.
    const shade = warm && phase !== 2 && pick("parasol") < 0.67;
    const cloth = [0x416c63, 0xaa6248, 0xc6b898, 0x626d84];
    place("dining", hand * width * 0.23, -depth / 2 + 1.35 + back * 0.5, 3.85, 3.85, [
      {
        classId: "park-table",
        params: {
          radius: 0.54,
          seats: pick("family") < 0.57 ? 4 : 3,
          seatGap: 0.36,
          spread: 1.35,
          shade,
          paint: cloth[Math.floor(4 * pick("canopy"))] ?? 0x416c63,
        },
      },
    ]);
  }
  const fenced = pick("edge") < detail * (finishes ? 0.88 : warm ? 0.73 : 0.48);
  for (const s of [-1, 1]) {
    const tag = s < 0 ? "west" : "east";
    const inner = halfPath + 0.09;
    const outer = s * drive > 0 ? Math.abs(drive) - halfDrive - 0.1 : width / 2 - 0.1;
    const span = outer - inner;
    const x = (s * (inner + outer)) / 2;
    if (fenced && span > 2.4)
      place("front-" + tag, x, depth / 2 - 0.36, span, 0.67, [
        gardenWall(span, wood, pick("wall") < 0.5),
      ]);
    // Trees stay in private lawn, behind the gate and away from the
    // outermost porch tread. Shrubs take small beds or failed tree fits.
    const run = garden - 3.53;
    if (run > 2.2 && span > 2.26 && pick("plant-" + tag) < detail * 0.94) {
      const space = Math.min(span, run);
      const plants: Kind[] = [];
      if (space >= 3.6 && pick("tree-" + tag) < 0.76)
        plants.push({
          classId: "tree",
          params: {
            height: warm ? 5.7 : 6.4,
            radius: space >= 6 ? 1.8 : space >= 4.75 ? 1.4 : 1.1,
            depth: 0.88,
            lean: 0,
            windsweep: 0,
            trunkRadius: 0.16,
            crownBase: 0.36,
            bark: warm ? 0x80654a : 0x716253,
            foliage: warm ? 0x617d35 : 0x45672e,
            leafDensity: 0.94,
            branchDensity: 0.92,
            rootExposure: 0,
            rootCount: 0,
          },
        });
      plants.push(berryBush(warm));
      place("lawn-" + tag, x, depth / 2 - 0.74 - run / 2, span, run, plants);
    }
  }
  const band = apron - clearWalk - 0.28;
  if (detail > 0 && lot.station % 2 === 0)
    place("light", -hand * (width / 2 - 1.21), depth / 2 + clearWalk + band / 2, 1.7, band, [
      { classId: "street-light" },
    ]);
  return slots;
}
