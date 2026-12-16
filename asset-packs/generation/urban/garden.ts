import { walkFrame } from "./grove-loop";
import { regionalStock } from "./regional";
import type { ResolveRequest } from "../contracts";
import { dice } from "../core";
import type { Parcel } from "./frontage";
import { collectorWidth } from "./interchange";
import { offset } from "./metric";
import { doorHalfWidth, type Kind, type Slot } from "./pockets";

type Ground = NonNullable<ResolveRequest["frontage"]>;
export const plans = ["pocket", "walk", "square", "play", "private", "service"] as const;
export type Plan = (typeof plans)[number];
export type Plot = {
  x: number;
  z: number;
  width: number;
  depth: number;
  use: "lawn" | "path" | "rest" | "focus" | "gate" | "edge" | "rear";
};

/** @param lot - The access point, pedestrian context and surveyed street, not a building preset.
 * @param use - Candidate class; each fallback receives its own applicable use.
 * @param seed - Drawing seed. @returns The ground-level programme.
 * A local shopping street is a corridor with infrequent gaps, not a new shop
 * and a new architectural style rolled independently for every window. */
export function groundUse(lot: Parcel, use: string, seed: number): Ground {
  if (use === "industrial") return "service";
  if (use === "house") return "private";
  if (use === "tavern") return "hospitality";
  const frontage = dice(seed, lot.id + ":threshold");
  const trade =
    (lot.roadWidth >= collectorWidth ? 0.23 : 0) +
    0.45 * lot.centerScore * lot.density +
    0.2 * lot.urbanity +
    0.13 * dice(seed, lot.corridor + ":trade");
  const publicDoor = !!lot.kerbReach && !lot.court && !lot.exposed;
  if (
    publicDoor &&
    (use === "commercial" || trade > 0.48) &&
    frontage < trade * (use === "commercial" ? 0.74 : 0.55)
  )
    return dice(seed, lot.id + ":cafe") < 0.24 ? "hospitality" : "retail";
  if (use === "apartment") return "private";
  return !publicDoor && frontage < 0.46 ? "service" : "lobby";
}

/** @param lot - Confirmed constructible, setback-checked parcel.
 * @param seed - Immutable site addressing. @returns An actual land-use
 * reservation. This happens BEFORE stock: a park replaces the building.
 * Secondary courts and residual ramp plots have the strongest prior.
 * On unbroken commercial blocks, reserve small gaps at low frequency. */
export function openUse(lot: Parcel, seed: number): Plan | undefined {
  if (lot.village || lot.context.era === "medieval") return;
  const pick = (tag: string) => dice(seed, lot.id + ":" + tag);
  // A rear service court inside a detached-home enclave cannot become
  // an isolated office or slab block. Keep these small spaces communal.
  const local = regionalStock(lot.context);
  const gardenCourt = local?.cottage && lot.court && lot.density <= 0.53;
  const slack = 1 - lot.urbanity;
  const inner = lot.court || lot.exposed;
  const eligible = inner || lot.kerbReach > 0;
  const score = lot.court
    ? 0.48
    : lot.exposed
      ? lot.width < 25
        ? 0.84
        : 0.32
      : 0.037 + 0.19 * slack;
  if (!eligible || (!gardenCourt && pick("green-space") >= score)) return;
  if (lot.width < 21 || lot.depth < 19) return "pocket";
  const destinations = lot.centerScore * lot.density + (lot.roadWidth >= collectorWidth ? 0.24 : 0);
  if (
    (lot.court || lot.roadWidth < collectorWidth) &&
    !lot.exposed &&
    destinations < 0.65 &&
    pick("active") < (local?.playPairs ? 0.76 : 0.5)
  )
    return "play";
  if (destinations > 0.47 && pick("plaza") < 0.67) return "square";
  return lot.depth >= 22 || lot.width >= 26 ? "walk" : "pocket";
}

/** @param plan - Land use. @param width - Inner width, metres.
 * @param depth - Inner depth excluding the continuous sidewalk.
 * @returns A partition shared by the pavement mesh, reservations and
 * fitting anchors. The positive z edge is the clear pedestrian approach.
 * All cells are interior disjoint: there is no decal over a paved square. */
export function garden(plan: Plan, width: number, depth: number): Plot[] {
  const x = width / 2,
    z = depth / 2;
  const out: Plot[] = [];
  function add(use: Plot["use"], left: number, right: number, back: number, front: number) {
    out.push({
      use,
      x: (left + right) / 2,
      z: (back + front) / 2,
      width: right - left,
      depth: front - back,
    });
  }
  function pair(use: Plot["use"], inner: number, outer: number, back: number, front: number) {
    add(use, -outer, -inner, back, front);
    add(use, inner, outer, back, front);
  }
  function access(back: number, front: number, half = doorHalfWidth) {
    add("gate", -half, half, back, front);
    pair("lawn", half, x, back, front);
  }
  if (plan === "private" || plan === "service") {
    // Opposing gates never cross the pavement or the building envelope.
    const opening = plan === "service" ? 3.5 : doorHalfWidth;
    add("rear", -x, x, -z, z - 1.7);
    add("gate", -opening, opening, z - 1.7, z);
    pair("edge", opening, x, z - 1.7, z);
  } else if (plan === "pocket") {
    const seat = -z + 2.3;
    add("rest", -x, x, -z, seat);
    add("path", -x, x, seat, seat + 2.5);
    access(seat + 2.5, z, 1.45);
  } else if (plan === "walk") {
    // A shaded U promenade with two separate entrances, one on each side
    // of the central bed. Both connect to the same clear through walk.
    const { bed, outer, start } = walkFrame(width, depth);
    add("rest", -x, x, -z, -z + 2.35);
    add("path", -x, x, -z + 2.35, start);
    pair("path", bed, outer, start, z);
    add("lawn", -bed, bed, start, z);
    pair("lawn", outer, x, start, z);
  } else {
    // The focus is its own reserved island surrounded by >2 m of paved
    // clearance. The court has a wider gate for play and service access.
    const band = Math.min(z - 2.55, 6.4),
      focus = band - 2.55;
    const square = Math.min(x - 2.6, band + 0.25);
    const side = Math.min(focus, square - 2.25);
    add("focus", -side, side, -focus, focus);
    pair("path", side, square, -focus, focus);
    add("path", -square, square, -band, -focus);
    add("path", -square, square, focus, band);
    pair("lawn", square, x, -band, band);
    add("rest", -square, square, -band - 2.2, -band);
    pair("lawn", square, x, -z, -band);
    add("lawn", -square, square, -z, -band - 2.2);
    if (plan === "play") {
      add("gate", -2.65, 2.65, band, z);
      pair("edge", 2.65, x, band, z);
    } else access(band, z);
  }
  return out;
}

/** @param spreads - Broad lime-like form or a more upright birch-like companion.
 * @param radius - Nursery envelope in metres, rounded to a native decimetre.
 * @param plaza - A stockier crown for the open sides of a public court.
 * Feeder gardens retain their surveyed tall pair and smaller fan spread.
 * @returns Two related leaf spans, not a bypass of the signed bed clearance:
 * both must still pass the resolver's measured all-LOD envelope check.
 * Keep these cohorts shared with the feeder walks so a single urban planting
 * campaign does not introduce a new material atlas per stem. */
export function courtTrees(spreads: boolean, radius: number, plaza = false): Kind[] {
  const shape = {
    // Same two trunk families, same anatomy and season channels.
    // A longer fan fills more of the existing low-detail boughs
    // without replacing them or increasing the number of cards.
    height: spreads ? 10.5 : 12.2, radius, depth: spreads ? 0.88 : 0.71,
    crownBase: spreads ? 0.37 : 0.48, peak: spreads ? 0.48 : 0.59,
    leader: spreads ? 0.5 : 0.92, upper: spreads ? 0.51 : 0.74,
    trunkRadius: spreads ? 0.29 : 0.19, tiers: spreads ? 6 : 7,
    barkBands: spreads ? 0.08 : 0.72, pendant: spreads ? 0.15 : 0.31,
    bark: spreads ? 0x6b6558 : 0xb8b7a5, foliage: spreads ? 0x537135 : 0x6e8037,
    needle: 0, pinnate: 0, rootCount: 0, rootExposure: 0, lean: 0, windsweep: 0,
    whorl: 2, forks: 3, leafDensity: 0.86, irregularity: 0.46, cluster: 0.48, leafSize: 0.78,
  };
  if (plaza) {
    // Taller trunks did not help an eight-metre bed. Keep the widest
    // scaffold just inside the bed instead, give it more branching tiers,
    // and fill their gaps with large, broad native compound leaf sprays.
    // Narrow pockets receive a shorter, pruned tree of the same habit.
    const compact = {
      ...shape,
      depth: spreads ? 0.9 : 0.79, crownBase: spreads ? 0.3 : 0.36,
      trunkRadius: spreads ? 0.21 : 0.17,
      tiers: spreads ? 7 : 8, whorl: 4, forks: 2, lower: 0.18,
      foliage: spreads ? 0x536e36 : 0x71873c,
      irregularity: 0.24, branchDensity: 1, leafDensity: 1,
      leafWidth: 0.96, leafSize: 1.65, leafPoint: 0.19,
      lift: 0.39, bend: 0.14, droop: 0.15, forkSpread: 0.42, breakage: 0, infection: 0,
    };
    return [
      { classId: "tree", params: { ...compact, height: spreads ? 7.8 : 9.2,
        radius: Math.round(radius * 9) / 10, cluster: 1.12 } },
      { classId: "tree", params: { ...compact, height: spreads ? 6.2 : 7.1,
        radius: Math.round(radius * 7.1) / 10, cluster: 0.91 } },
    ];
  }
  return [
    { classId: "tree", params: { ...shape, cluster: spreads ? 0.76 : 0.57 } },
    { classId: "tree", params: shape },
  ];
}

/** @param lot - Metric lot; every occurrence is later owned by its pivot.
 * @param plan - Site partition. @param seed - Drawing seed. @param step - Grade.
 * @returns Tree sockets, benches, boundary segments and a single optional
 * focus. No objects go on path/gate cells; the empty areas do actual work. */
export function gardenStock(lot: Parcel, plan: Plan, seed: number, step: number): Slot[] {
  const slots: Slot[] = [];
  const features = garden(plan, lot.pavingWidth, lot.depth);
  const pick = (tag: string) => dice(seed, lot.id + ":" + tag);
  const detail = lot.context.urbanDetail ?? 1;
  const localBed = (plan === "play" || plan === "square") &&
    regionalStock(lot.context)?.playPairs && detail >= 0.52 && lot.context.density !== 0;
  const sunny = (lot.context.warmth ?? 0.53) > 0.44;
  // Keep colour decisions common to an entire gathering place, while
  // number of seats, opening and shade belong to individual tables.
  const fabric = pick("awning") < 0.4 ? 0x287667 : pick("canvas") < 0.5 ? 0xbc5537 : 0xe9c06d;
  const bloom = pick("florist") < 0.46 ? 0xe7b04b : 0xc65b58;
  const canopy = plan === "walk" ? 8.4 : plan === "pocket" ? 5.6 : 7.2;
  for (const [i, c] of features.entries()) {
    const key = "garden:" + String(i);
    const place = (
      tag: string,
      x: number,
      z: number,
      w: number,
      d: number,
      options: Kind[],
      turn = 0,
    ) => {
      slots.push({
        id: lot.id + ":" + key + ":" + tag,
        at: offset(lot.at, lot.yaw, x, z),
        width: w,
        depth: d,
        options,
        step,
        turn,
        streetside: "square",
      });
    };
    const w = c.width - 0.35,
      d = c.depth - 0.35;
    if (c.use === "rest") {
      // Short benches at the rear face the activity, with an unobstructed
      // 2.5 m walk between the benches and the nearest focus.
      const n = w > 17 ? 3 : w > 9 ? 2 : 1;
      for (let j = 0; j < n; j++) {
        const centre = c.x + w * ((j + 0.5) / n - 0.5);
        const pitch = w / n;
        const span = Math.min(3, pitch);
        place("bench" + String(j), centre, c.z, span, d, [{ classId: "bench" }]);
        // A 3 m seat gets a distinct service bay on either side, not a bin
        // in front of the knees. At both ends, a pedestal lamp overlooks
        // the activity. Other gaps alternate litter baskets with bedding.
        const gap = (pitch - span) / 2;
        if (gap < 0.94) continue;
        for (const side of [-1, 1]) {
          const name = String(j) + (side > 0 ? ".east" : ".west");
          if (pick(key + ":amenity:" + name) >= detail) continue;
          const end = side < 0 ? j === 0 : j === n - 1;
          const x = centre + (side * (span + gap)) / 2;
          const plant = gap >= 1.47 && (side === 1 || pick("planter" + name) < 0.37);
          if (end) place("lamp" + name, x, c.z, gap, d, [{ classId: "street-light" }]);
          else if (plant)
            place("border" + name, x, c.z, gap, d, [
              {
                classId: "planter",
                params: {
                  width: 1.04,
                  depth: 0.87,
                  growth: 0.38,
                  spread: 0.13,
                  flowering: 0.84,
                  bloom,
                },
              },
              { classId: "litter-bin" },
            ]);
          else if (side < 0) place("bin" + name, x, c.z, gap, d, [{ classId: "litter-bin" }]);
        }
      }
    } else if (c.use === "focus") {
      // Deduplicated public courts keep their original ring, gate and bench
      // margins. Only the leased equipment island gets a different use.
      if (plan === "play" && lot.quietCourtFocus && w >= 6.4 && d >= 5.5) {
        const hand = pick("quiet-seat") < 0.5 ? -1 : 1;
        const leafOff = Math.max(lot.context.winter ?? 0, lot.context.snow ?? 0);
        place("quiet-island", c.x + hand * 0.62, c.z - 0.92, 3.52, 2.5, [{
          classId: "planter",
          params: {
            wall: "stone", width: 2.95, depth: 1.86, height: 0.42, round: true,
            bands: 1, ribs: 0, clumps: 10, growth: 0.58 - leafOff * 0.16,
            spread: 0.12, flowering: 0.52 * (1 - leafOff), density: 0.78, bloom,
          },
        }]);
        place("quiet-seat", c.x - hand * 0.86, c.z + 1.15, 2.65, 1.08, [{
          classId: "bench", params: { shell: "wood", places: 3, armEnds: true, gap: 0 },
        }], Math.PI);
        continue;
      }
      // Four related, independently addressable tables around a central
      // cross. The uninterrupted promenade remains outside the focus.
      if (
        plan === "square" &&
        detail > 0.25 &&
        pick("terrace") < 0.32 * detail &&
        w >= 7.2 &&
        d >= 7.2
      ) {
        for (const i of [-1, 1])
          for (const j of [-1, 1]) {
            const name = (i > 0 ? "east" : "west") + (j > 0 ? "front" : "back");
            place("terrace." + name, c.x + i * w * 0.284, c.z + j * d * 0.284, 3.02, 3.02, [
              {
                classId: "park-table",
                params: {
                  radius: 0.54,
                  seats: 2 + Math.floor(3 * pick(name)),
                  seatGap: 0.36,
                  spread: 1.35,
                  shade: sunny && (i === j || pick(name + ":shade") > 0.5),
                  paint: fabric,
                },
              },
            ]);
          }
        continue;
      }
      // A formal crossing is a place for a landmark, never a spawned
      // actor. The statue has its own native base; keep the whole group
      // in the central island and leave the four through paths untouched.
      if (plan === "square" && detail > 0 && pick("sculpture") < 0.52 * detail) {
        const reading = pick("reading") < 0.36;
        const dressed = pick("finish");
        const borders = w >= 7 && d >= 6.2 && detail >= 0.64;
        // Two formal flower boxes belong *inside* the reserved focus.
        // Keep the pedestrian ring and the steps fully accessible.
        if (borders) {
          for (const sign of [-1, 1]) {
            place(
              "offering." + String(sign),
              c.x + sign * 2.78,
              c.z,
              1.39,
              3.56,
              [
                {
                  classId: "planter",
                  params: {
                    wall: "stone",
                    width: 3.08,
                    depth: 1.02,
                    taper: 0.95,
                    height: 0.45,
                    round: false,
                    ribs: 0,
                    bands: 1,
                    clumps: 11,
                    growth: 0.48,
                    spread: 0.15,
                    flowering: 0.94,
                    density: 0.83,
                    bloom,
                  },
                },
              ],
              Math.PI / 2,
            );
          }
        }
        place("statue", c.x, c.z, borders ? 3.86 : w, d, [
          {
            classId: "statue",
            params: {
              reading,
              staff: !reading && pick("staff") < 0.48,
              cloak: pick("drape") < 0.76,
              folds: 5 + Math.floor(7 * pick("folds")),
              figure: dressed < 0.28 ? "stone" : dressed < 0.53 ? "trim" : "metal",
              stature: (232 + Math.floor(121 * pick("stature"))) / 100,
              gesture: Math.floor(99 * pick("gesture")) / 100,
              build: Math.floor(97 * pick("build")) / 100,
              round: pick("plinth") < 0.5,
              steps: 2 + Math.floor(3 * pick("steps")),
              width: 3.16,
              metal: 0x31544f,
              trim: 0x946942,
              stone: dressed < 0.28 ? 0xccbaa0 : 0xb8b0a3,
            },
          },
          { classId: "memorial" },
        ]);
        continue;
      }
      if (plan === "play" && regionalStock(lot.context)?.playPairs && w >= 6.4 && d >= 5.5 && detail >= 0.52) {
        // Two separate equipment envelopes and no obstacle in the ring,
        // side lawns or parent bench bays. Swing travel stays parallel
        // to the centreline. Use coloured re-enamelled or faded steel from
        // the common stock, not an unrelated catalogue showcase.
        const maintained = pick("maintenance") < 0.27 + 0.59 * (lot.context.cost ?? 0.44);
        const metal = maintained ? 0x32649b : 0x567480;
        const trim = maintained ? 0xe6b33e : 0xb5995d;
        const pad = maintained ? 0xc53b30 : 0x905547;
        const finish = { frame: "metal", metal, trim, pad, wear: maintained ? 0.09 : 0.47 };
        const x = (pick("swing-side") < 0.5 ? -1 : 1) * w * 0.268;
        place("swing", c.x + x, c.z, 2.5, 4.8, [{
          classId: "swing",
          params: { ...finish, seats: 1, width: 0.53, gap: 0.52, height: 2.35, spread: 0.89,
            back: 0.25, swing: 0, seatStock: maintained ? "pad" : "timber" },
        }]);
        place("dome", c.x - x, c.z - 0.33, 2.85, 2.85, [{
          classId: "climbing-frame",
          params: { ...finish, radius: 1.18, height: 1.54, sides: 8, tiers: 3, alternate: true },
        }]);
        continue;
      }
      const civic =
        pick("amenity") < 0.48 ? "fountain" : pick("ceremonial") < 0.47 ? "memorial" : "pergola";
      const anchor = plan === "play" ? (pick("game") < 0.73 ? "swing" : "climbing-frame") : civic;
      place("destination", c.x, c.z, w, d, [
        { classId: anchor },
        { classId: plan === "play" ? "swing" : "street-clock" },
      ]);
    } else if (c.use === "edge") {
      if (w < 2.2) continue;
      const count = Math.max(1, Math.min(5, Math.floor((w - 0.28) / 2.5 + 0.5)));
      const pitch = Math.min(3.8, Math.floor((100 * (w - 0.28)) / count) / 100);
      const closed = plan === "service";
      const warm = plan === "private" && (lot.context.gothic ?? 0) < 0.5 && lot.urbanity < 0.67;
      place("boundary", c.x, c.z, w, d, [
        {
          classId: "fence",
          params: {
            survey: "[]",
            corner: 0,
            rise: 0,
            gate: false,
            opening: 0,
            bays: count,
            pitch,
            height: closed ? 1.78 : plan === "play" ? 0.9 : 1.02,
            postStock: closed ? "metal" : warm ? "wood" : "stone",
            picketStock: warm ? "wood" : "metal",
            railStock: warm ? "wood" : "metal",
            plinth: closed ? 0.36 : 0.12,
            courses: closed ? 2 : 1,
            blocks: closed ? 3 : 2,
            pointed: 0,
            arch: 0,
            pickets: closed ? 9 : 7,
            fill: closed ? 0.79 : 0.24,
            trimRings: false,
            medallions: 0,
            damage: 0,
            braces: false,
          },
        },
      ]);
    } else if (c.use === "lawn" && w > 2 && d > 2) {
      const along = w > d;
      const run = along ? w : d;
      const shaded = plan === "walk" || plan === "pocket";
      const n = Math.min(
        3 + Math.round(2 * detail),
        Math.max(1, Math.floor(run / ((shaded ? 7 : 8.6) - detail * 2.32))),
      );
      const target = Math.min(run / n, along ? d : w);
      // Nursery cohorts are shared across skew lots rather than baking
      // one tree or atlas for every centimetre of parcel width.
      const radius = target > 6.5 ? 1.9 : target > 4.4 ? 1.3 : 0.9;
      for (let j = 0; j < n; j++) {
        const at = run * ((j + 0.5) / n - 0.5);
        const px = c.x + (along ? at : 0),
          pz = c.z + (along ? 0 : at);
        const cellWidth = along ? run / n : w,
          cellDepth = along ? d : run / n;
        // Reserve one adjacent-to-path chair group in flanking meadows.
        // Do not replace the median canopy of an avenue with café tables.
        if (
          shaded &&
          Math.abs(c.x) > 3 &&
          target >= 4 &&
          j === Math.floor(n / 2) &&
          pick(key + ":rest") < 0.84 * detail &&
          (plan === "pocket" || n >= 2)
        ) {
          const shift = Math.sign(c.x) * (cellWidth / 2 - 1.92);
          place("table" + String(j), px - shift, pz, 3.64, 3.64, [
            {
              classId: "park-table",
              params: {
                seats: 3 + Math.floor(3 * pick(key + ":company")),
                spread: 1.55,
                shade: sunny,
                paint: fabric,
              },
            },
          ]);
          if (cellWidth >= 6.7)
            place(
              "border" + String(j),
              px + Math.sign(c.x) * (cellWidth / 2 - 1.41),
              pz,
              2.6,
              cellDepth,
              [{ classId: "shrub", params: { height: 0.93, radius: 0.82, depth: 0.76 } }],
            );
          continue;
        }
        const plant: Kind[] = [];
        // Use already leased planting cells, never the play or gate envelope.
        // A few deliberately low gaps keep the view across a civic island.
        // Quantise the stock to share native meshes across neighbouring lots.
        if (localBed && target >= 4.15 && pick(key + ":opening:" + String(j)) < (plan === "play" ? 0.93 : 0.76)) {
          const broad = pick(key + ":habit:" + String(j)) < 0.64;
          const size = target >= 8 ? 2.5 : target >= 6 ? 1.9 : target >= 5 ? 1.5 : 1.2;
          plant.push(...courtTrees(broad, size, true));
        } else if (target >= 3.1 && (plan === "walk" || pick(key + ":" + String(j)) > 0.23))
          plant.push({
            classId: "tree",
            params: {
              height: canopy,
              radius,
              depth: 0.85,
              lean: 0,
              windsweep: 0,
              trunkRadius: 0.19,
              crownBase: 0.39,
              rootExposure: 0,
              rootCount: 0,
            },
          });
        plant.push({
          classId: "shrub",
          params: {
            height: 0.82,
            radius: 0.85,
            depth: 0.79,
            canes: 7,
            forks: 3,
            leaves: 8,
            density: 0.95,
            bladeLength: 156,
            flowers: 0.05,
            berries: 0,
            lean: 0.04,
            variation: 0.17,
          },
        });
        place(
          "shade" + String(j),
          c.x + (along ? at : 0),
          c.z + (along ? 0 : at),
          along ? run / n : w,
          along ? d : run / n,
          plant,
        );
      }
    }
  }
  return slots;
}
