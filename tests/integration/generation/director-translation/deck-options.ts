import type { Cell, SiteSample, SiteSketch } from "@scenurgy/settlement-pack";

/** Frozen, unrelated surveys. Coordinates below use (across, downstream);
 * the second river actually runs along X, and the nearer slot changes ends.
 * The solver never receives the slot list, only positive roles and exclusions. */
export const banks = [
  {
    size: 15,
    pitch: 2.93,
    wet: 6,
    slots: [3, 11],
    tap: 5,
    seat: 7,
    seed: 49271503,
    transpose: false,
  },
  {
    size: 14,
    pitch: 3.37,
    wet: 7,
    slots: [2, 9],
    tap: 9,
    seat: 7,
    seed: 934010101,
    transpose: true,
  },
] as const;
export type Banks = (typeof banks)[number];
export type Slot = 0 | 1;
export const names = ["mist", "flare"] as const;
export const address =
  ({ transpose }: Banks) =>
  (across: number, downstream: number): Cell =>
    transpose ? [downstream, across] : [across, downstream];

/** @param bank - Fixed land, terminals and stream alignment.
 * @param assigned - Absent means one shared river crossing, NOT two named decks.
 * @param barred - Close only these additional stations to paving.
 * @returns A new hand-authored sketch without roads, courses or chosen approaches.
 * Water-negative masks constrain a river the generator still has to build;
 * no wet point or bank-to-bank route is supplied as an answer. */
export function crossing(bank: Banks, assigned?: Slot, barred: readonly Slot[] = []): SiteSketch {
  const { size, wet, slots, tap, seat } = bank;
  const at = address(bank);
  const samples: SiteSample[] = [];
  for (let v = 0; v < size; v++) {
    for (let u = 0; u < size; u++)
      if (u !== wet) samples.push({ at: at(u, v), layer: "water", value: 0 });
    if (v !== slots[0] && v !== slots[1]) samples.push({ at: at(wet, v), layer: "road", value: 0 });
  }
  // Keep the true service ports identical across the counterfactuals,
  // independently of provider enumeration and first turn selected.
  for (const c of [
    at(1, tap),
    at(2, tap - 1),
    at(2, tap + 1),
    at(size - 2, seat),
    at(size - 3, seat - 1),
    at(size - 3, seat + 1),
  ])
    samples.push({ at: c, layer: "road", value: 0 });
  for (const index of barred) samples.push({ at: at(wet, slots[index]), layer: "road", value: 0 });

  const zone = (id: string, low: number, high: number) => ({
    id,
    vertices: [at(wet - 2, low), at(wet + 3, low), at(wet + 3, high), at(wet - 2, high)],
  });
  const zones = [zone("belt", 1, size - 1)];
  if (assigned !== undefined) zones.push(zone("bay", slots[assigned], slots[assigned] + 1));
  return {
    size,
    cellSize: bank.pitch,
    relief: 0.31,
    vegetation: 0.12,
    rivers: 0,
    lakes: 0,
    style: { period: 0.43, richness: 0.65, hue: 175 },
    zones,
    samples,
    features: [
      {
        id: "thread",
        kind: "river",
        zones: ["belt"],
        ...(assigned === undefined && { crossing: true as const }),
      },
    ],
    ...(assigned !== undefined && {
      decks: [{ id: names[assigned], river: "thread", zones: ["bay"] }],
    }),
    items: [
      { id: "tap", form: "well", uses: ["waterSource"], pin: at(2, tap) },
      { id: "chair", form: "bench", uses: ["rest"], pin: at(size - 3, seat) },
    ],
    links: [
      {
        from: "tap",
        to: "chair",
        kind: "connect",
        via: assigned === undefined ? "thread" : names[assigned],
        distance: 1,
      },
    ],
  };
}
