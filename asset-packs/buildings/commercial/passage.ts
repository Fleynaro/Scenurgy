/** A low rise canopy is a separate structural system, not a new facade mode
 * on an arbitrarily tall building. The survey, collision stream and distance
 * proxy all consume this little plan: do not serialise world-space boxes. */
export interface MarketRow {
  /** Stable bank and return of the crossing. */
  readonly side: number;
  readonly end: number;
  /** Footprint centre and extents in local metres. */
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
}

/**
 * @param p - Admitted commercial parameters (also available on a placed instance).
 * @returns Four trading banks, open at both ends of BOTH streets, or no
 * override of regular enclosed commercial stock. No dependence on observer,
 * seed, view quality, current streaming page or native material allocation.
 */
export function marketPlan(p: Readonly<Record<string, unknown>>) {
  if (
    p.purpose !== "market" ||
    p.floors !== 1 ||
    p.towers !== 1 ||
    p.composition !== "linear" ||
    (p.marketRoof !== "monitor" && p.marketRoof !== "butterfly")
  )
    return;
  const width = Number(p.width),
    depth = Number(p.depth),
    aisle = Number(p.marketAisle),
    eave = Number(p.storeyHeight),
    rise = Number(p.marketRise);
  if (
    !Number.isFinite(width + depth + aisle + eave + rise) ||
    width < 22 ||
    depth < 18 ||
    aisle < 3.2 ||
    aisle > 6 ||
    eave < 3.2 ||
    rise < 0.9
  )
    return;
  // Besides the two public axes, keep covered service streets outside the
  // counters. In large halls the extra width becomes shelter, not a single
  // implausibly deep display case. Every post stays in a paid trading bank.
  const half = aisle / 2,
    run = (depth - 3.2) / 2 - 1,
    span = Math.min(7, (width - aisle) / 2 - 1.9);
  const rows: MarketRow[] = [];
  for (const side of [-1, 1])
    for (const end of [-1, 1])
      rows.push({
        side,
        end,
        x: side * (half + span / 2),
        z: end * (1.6 + run / 2),
        width: span,
        depth: run,
      });
  // Every roof strip has an actual edge. A monitor has vertical glass at
  // the steps; a rain-collecting butterfly has one low central gutter.
  const top = eave + rise,
    fold = half + 0.38;
  const section: readonly (readonly [number, number])[] =
    p.marketRoof === "monitor"
      ? [
          [-width / 2, eave],
          [-fold, eave + rise * 0.36],
          [-fold, eave + rise * 0.78],
          [0, top],
          [fold, eave + rise * 0.78],
          [fold, eave + rise * 0.36],
          [width / 2, eave],
        ]
      : [
          [-width / 2, top],
          [0, eave],
          [width / 2, top],
        ];
  const bays = Math.min(Number(p.marketBays), Math.floor(run / 2.25));
  // The sign spans the valley below the eave. Leave 12cm behind its centre
  // line for the end plate, so neither folding leaf slices the typography.
  const roofRun = depth - 0.8;
  return { rows, section, bays, eave, top, aisle, width, depth, roofRun };
}
export type MarketPlan = NonNullable<ReturnType<typeof marketPlan>>;
