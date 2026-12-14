import fc from "fast-check";
import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import type { Cell, SiteSketch, SiteSample, SiteTile, SitePlan } from "@scenurgy/settlement-pack";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../apps/client/composition/installed";
import { bundledSite } from "../../apps/client/composition/site-installation";
import { readSiteSketch } from "../../apps/client/player/site-editor/read";
import { sketchVocabulary } from "../../apps/client/player/site-editor/vocabulary";

const signal = new AbortController().signal;
const options = fc.record({
  seed: fc.integer({ min: 0, max: 0xffffffff }),
  size: fc.integer({ min: 19, max: 24 }),
  spacing: fc.constantFrom(2.1, 2.7, 3.125, 4.25),
  uses: fc.constantFrom(
    "trade" as const,
    "work" as const,
    "waterSource" as const,
    "sleep" as const,
  ),
  mate: fc.constantFrom("house" as const, "tower" as const, "tent" as const, "hall" as const),
  count: fc.integer({ min: 2, max: 4 }),
  hue: fc.integer({ min: 0, max: 359 }),
  flipOrder: fc.boolean(),
});
type Choices = typeof options extends fc.Arbitrary<infer T> ? T : never;

/** Metamorphic cases do not assume a specific winning layout. D4 symmetries
 * preserve feasibility, not the solver's tie order. Cell indices reflect about
 * N-1, but polygon CORNERS reflect about N. Off-by-one bugs can still pass a
 * centre test, so the inverse witness below checks the entire footprint. */
function district(c: Choices, d: number) {
  const n = c.size;
  function turn(x: number, z: number, end = n - 1): Cell {
    const u = d >= 4 ? end - x : x;
    switch (d % 4) {
      case 0:
        return [u, z];
      case 1:
        return [end - z, u];
      case 2:
        return [end - u, end - z];
      default:
        return [z, end - u];
    }
  }
  const index = ([x, z]: Cell) => z * n + x;
  const zone = (id: string, points: readonly Cell[]) => ({
    id,
    vertices: points.map(([x, z]) => turn(x, z, n)),
  });
  // A concave flood reserve intersected with a smaller precinct. The separate
  // integer-cell predicate never calls production polygon clipping or search.
  const allowed = new Set<number>();
  for (let z = 2; z < 13; z++)
    for (let x = 2; x < 8; x++) if (x < 6 || z < 7) allowed.add(index(turn(x, z)));
  const style = {
    hue: c.hue,
    period: (c.seed % 101) / 100,
    richness: ((c.seed >>> 8) % 101) / 100,
  };
  const focal = "f" + c.seed.toString(36);
  const m = Math.floor(n / 2);
  const samples: SiteSample[] = [
    { at: turn(0, n - 1), layer: "forest", value: 0.625 },
    { at: turn(n - 1, 0), layer: "exclude", value: 1 },
  ];
  const source: SiteSketch = {
    size: n,
    cellSize: c.spacing,
    style,
    relief: 0,
    vegetation: 0.12,
    rivers: 0,
    lakes: 0,
    zones: [
      zone("limit", [
        [1, 1],
        [8, 1],
        [8, 7],
        [6, 7],
        [6, 14],
        [1, 14],
      ]),
      zone("inner", [
        [2, 2],
        [8, 2],
        [8, 13],
        [2, 13],
      ]),
    ],
    courses: [
      {
        id: "inlet",
        layer: "water",
        vertices: [turn(m, 0), turn(m, 5), turn(m + 1, 5), turn(m + 1, n - 1)],
      },
    ],
    items: [
      { id: focal, form: c.uses, zones: ["limit", "inner"] },
      { id: "host", form: c.mate, pin: turn(n - 5, n - 5) },
      {
        id: "beacons",
        form: "light",
        amount: [c.count, c.count],
        include: ["eye"],
        zones: ["inner", "limit"],
      },
      { id: "eye", form: "lamp", pin: turn(3, 3), style: { ...style, hue: (c.hue + 151) % 360 } },
    ],
    samples,
    links: [{ kind: "connect", from: focal, to: "host", distance: 1 }],
  };
  const sketch = { ...source, items: c.flipOrder ? [...source.items].reverse() : source.items };
  // A direct field contradiction and a fully barred cut are different faults:
  // the latter leaves every requested object placeable in isolation.
  const conflict: SiteSample[] = c.flipOrder
    ? [{ at: turn(m, 2), layer: "water", value: 0 }]
    : Array.from({ length: n }, (_, z) => ({ at: turn(m - 1, z), layer: "road", value: 0 }));
  return {
    sketch,
    blocked: { ...sketch, samples: [...samples, ...conflict] },
    allowed,
    turn,
    index,
    focal,
    m,
  };
}

/** Walk the published road cells from the first requested frontage to the other
 * without consulting the planner, its station labels or its chosen route. A
 * disconnected decorative bridge or accidental wrap at column zero cannot pass.
 * Both frontages are outside the footprint, not necessarily inside its zone. */
function replayCrossing(plan: SitePlan, first: string, second: string) {
  const n = plan.size;
  const address = (x: number, z: number) => (x < 0 || z < 0 || x >= n || z >= n ? -1 : z * n + x);
  const port = (id: string) => {
    const body = plan.placed.find((i) => i.id === id);
    if (!body) throw Error("Missing station " + id);
    const offset = (body.depth + 1) / 2;
    const [x, z] = body.at;
    switch (body.turn) {
      case 0:
        return address(x, z + offset);
      case 1:
        return address(x + offset, z);
      case 2:
        return address(x, z - offset);
      case 3:
        return address(x - offset, z);
    }
  };
  const start = port(first),
    end = port(second);
  const pending = [start],
    seen = new Set(pending);
  let crossed = false;
  for (const here of pending) {
    const t = plan.tiles[here];
    if (!t?.road || t.excluded || t.bridge !== t.water)
      throw Error("Invalid crossing station " + String(here));
    crossed ||= t.bridge;
    const x = here % n,
      z = Math.floor(here / n);
    for (const next of [
      address(x - 1, z),
      address(x + 1, z),
      address(x, z - 1),
      address(x, z + 1),
    ]) {
      if (!seen.has(next) && plan.tiles[next]?.road) {
        seen.add(next);
        pending.push(next);
      }
    }
  }
  expect(crossed && seen.has(end)).toBe(true);
}

it.each([0, 1, 2, 3, 4, 5, 6, 7])(
  "resolves intersecting zones, named stock and a bent wet cut only when a crossing is possible, orientation %i",
  async (d) => {
    const kit = await bundledSite(),
      registry = await installedWorldGeneration();
    await fc.assert(
      fc.asyncProperty(options, async (c) => {
        const { sketch, blocked, allowed, turn, index, focal, m } = district(c, d);
        const root = {
          world: parseDurableId("challenge:world", ""),
          timeline: parseDurableId("challenge:timeline", ""),
          seed: parseWorldSeed(c.seed),
          catalog: kit.metadata.lock,
          writerEpoch: 1,
          revision: 0,
          nextSequence: 1,
        };
        const command = (input: SiteSketch) =>
          canonicalJson(
            siteDraft(root, readSiteSketch(JSON.stringify(input), sketchVocabulary(kit))),
          );
        const rejected = new WorldJournal(root),
          before = rejected.read();
        const denied = await registry.handle(rejected, command(blocked), signal);
        expect(denied.kind).toBe("Unresolved");
        // A retired planner attempt may still own its retry identity. That is not a
        // transaction or a terminal receipt; never erase it by saving an empty root.
        expect(rejected.read()).toBe(before);
        expect(rejected.batches(undefined, 1)).toEqual([]);
        expect(rejected.commandReceipts(undefined, 1)).toEqual([]);
        const journal = new WorldJournal(root),
          text = command(sketch);
        const outcome = await registry.handle(journal, text, signal);
        if (outcome.kind !== "Committed") throw Error(canonicalJson(outcome));
        const saved = structuredClone(journal.captureRootCheckpoint()),
          cold = WorldJournal.recover(root, saved);
        const { plan, request } = await restoreSite(cold, undefined, kit);
        const group = request.populations?.find((p) => p.role === "beacons");
        if (!group) throw Error("Missing scoped population");
        expect(group.ids).toContain("eye");
        expect(new Set(group.ids).size).toBe(c.count);
        for (const id of [...group.ids, focal]) {
          const p = plan.placed.find((item) => item.id === id);
          if (!p) throw Error("Missing installed role " + id);
          const [w, h] = p.turn % 2 ? [p.depth, p.width] : [p.width, p.depth];
          for (let dx = -(w - 1) / 2; dx <= (w - 1) / 2; dx++)
            for (let dz = -(h - 1) / 2; dz <= (h - 1) / 2; dz++)
              expect(allowed.has(index([p.at[0] + dx, p.at[1] + dz]))).toBe(true);
          expect(p.style.hue).toBe(id === "eye" ? (c.hue + 151) % 360 : c.hue);
        }
        const tile = (x: number, z: number): SiteTile => {
          const t = plan.tiles[index(turn(x, z))];
          if (!t) throw Error("Lost a surveyed cell");
          return t;
        };
        expect(tile(0, c.size - 1).vegetation).toBeCloseTo(0.625);
        expect(tile(c.size - 1, 0)).toMatchObject({ excluded: true, road: false });
        for (let z = 0; z < c.size; z++) expect(tile(z <= 5 ? m : m + 1, z).water).toBe(true);
        expect(tile(m + 1, 5).water).toBe(true);
        replayCrossing(plan, focal, "host");
        expect((await registry.handle(cold, text, signal)).kind).toBe("GenerationFinalized");
        expect(cold.captureRootCheckpoint()).toEqual(saved);
      }),
      { seed: 75193 + d * 101, numRuns: 8, verbose: true },
    );
  },
  30000,
);
