import { expect, it } from "vitest";
import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import furniture from "@scenurgy/furniture-pack/site-stock";
import homeware from "@scenurgy/indoor-props-pack/site-stock";
import rooms from "@scenurgy/levels-pack/site-stock";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import {
  buildSiteGeometry,
  siteCardinalTurns,
  siteRangeBehavior,
  supportRelation,
  solveSite,
  type Cell,
  type SiteFacing,
  type SiteResult,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
  siteOrientationPack,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";

const id = (v: string) => parseDurableId(v, "");
const packs = [rooms, furniture, homeware, siteOrientationPack];
const signal = new AbortController().signal;
const cutoff = 130_000;
const size = 21;
const position: Cell = [12, 9];

interface Trial {
  readonly seed: number;
  readonly pitch: number;
  readonly turned?: boolean;
}
const first: Trial = { seed: 59481, pitch: 2.25 };
const second: Trial = { seed: 852719, pitch: 2.15, turned: true };
const rotate = ([x, z]: Cell, turned?: boolean): Cell => (turned ? [size - 1 - z, x] : [x, z]);
const clockwise = { south: "west", east: "south", north: "east", west: "north" } as const;

type Demand = "open" | "pinned" | "clash" | "obstructed" | "blocked-pin" | "missing";

/** @param trial - Scope, scale and orientation of a real Gallery.
 * @param demand - The Director's movable object or exact occupied choices.
 * @param small - Omit two objects for the smaller historical comparison.
 * @returns Ordinary module, floor support and object requirements. Neither
 * a fitted mesh, an invented clearance nor a solver order enters the source.
 */
function requested(trial: Trial, demand: Demand, small: boolean): SiteSketch {
  const point = (at: Cell) => rotate(at, trial.turned);
  const face = (normal: SiteFacing) => (trial.turned ? clockwise[normal] : normal);
  const block = demand === "obstructed" || demand === "blocked-pin";
  const pin =
    demand === "pinned" || demand === "blocked-pin" || demand === "missing"
      ? point(position)
      : demand === "clash"
        ? point([8, 9])
        : undefined;
  const extra: SiteSketch["items"] = small
    ? []
    : [
        { id: "member-0", form: "furnish:Stool" },
        { id: "member-1", form: "props:Pail" },
      ];
  const items: SiteSketch["items"] = [
    { id: "gallery", form: "rooms:Gallery", pin: point([10, 10]), facing: face("south") },
    { id: "pin", form: "furnish:SpindleChair", pin: point([8, 9]), facing: face("east") },
    {
      id: "new-seat",
      form: "props:Hamper",
      ...(pin && { pin }),
      ...(demand === "missing" && { facing: face("south") }),
    },
    ...extra,
    ...(block
      ? [
          {
            id: "exact-case",
            form: "furnish:Bookcase" as const,
            pin: point(position),
            facing: face("south"),
          },
        ]
      : []),
  ];
  return {
    size,
    cellSize: trial.pitch,
    relief: 0,
    vegetation: 0,
    lakes: 0,
    rivers: 0,
    style: { period: 0.63, hue: 238, richness: 0.42 },
    samples: [],
    items,
    links: [
      ...items.slice(1).map(({ id: to }) => ({ from: "gallery", kind: "servedBy" as const, to })),
      ...(demand !== "clash"
        ? [
            {
              kind: trial.turned ? ("north" as const) : ("west" as const),
              from: "pin",
              to: "new-seat",
              distance: 4,
            },
            { kind: "near" as const, from: "pin", to: "new-seat", distance: block ? 5 : 4 },
          ]
        : []),
    ],
  };
}

const noDatum = { kind: "Unresolved", reason: "IncompleteContext" } as const;

/** A separately installed physical survey cannot confirm aisle coverage.
 * It contributes no asset or guessed Boolean, and may not block positive
 * core verification by masquerading as an ordinary geometry collision. */
const absentSurvey: SiteProviderPack = {
  namespace: "aisle-reading",
  version: "1.0.0",
  symbols: [],
  recipes: [],
  assessments: [
    {
      id: "aisle-reading:inspect",
      version: "1",
      description: "Hold until an external aisle datum exists.",
      project() {
        const key = "aisle-reading:datum";
        return {
          goals: [key],
          methods: new Map([
            [
              key,
              [
                {
                  id: "aisle-reading:reader",
                  cost: 0,
                  propose: () => noDatum,
                  verify: () => noDatum,
                },
              ],
            ],
          ]),
          check: () => noDatum,
        };
      },
    },
  ],
};

/** @param trial - One independently authored survey and seed.
 * @param demand - Which pre-authored geometry and positions cannot change.
 * @param options - A small compatible control, or the explicit placement
 * allowance passed by the normal host operation (omission uses production).
 * @returns Actual World result plus the detached probe count, not a fake sink.
 */
async function run(
  trial: Trial,
  demand: Demand,
  { small = false, maxWork = cutoff }: { small?: boolean; maxWork?: number | "standard" } = {},
) {
  const installed = demand === "missing" ? [...packs, absentSurvey] : packs;
  const installation = await installSiteProviders(installed);
  const root = {
    world: id("placed:gallery"),
    timeline: id("placed:live"),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
    seed: parseWorldSeed(trial.seed),
    catalog: installation.metadata.lock,
  };
  const journal = new WorldJournal(root);
  const before = journal.snapshot();
  const realized: SiteResult[] = [];
  const registry = new InstalledLayoutRegistry([
    siteLayoutCapability(installation, (request, signal, observation) => {
      const result = solveSite(request, {
        stock: installation.stock,
        signal,
        ...(observation && { observation }),
        ...(typeof maxWork === "number" && { maxWork }),
      });
      realized.push(result);
      return Promise.resolve(result);
    }),
  ]);
  const sketch = requested(trial, demand, small);
  const result = await registry.handle(journal, canonicalJson(siteDraft(root, sketch)), signal);
  return { before, result, journal, installation, installed, realized, sketch, root };
}

/** @param out - Accepted execution. @param expected - Independently admissible room station.
 * @returns Cold physical boundary proof on the original exact stock + semantic grants. */
async function read(out: Awaited<ReturnType<typeof run>>, expected: Cell) {
  expect(out.result, canonicalJson(out.result)).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  const snapshot = out.journal.captureRootCheckpoint();
  expect(snapshot.batches).toHaveLength(1);
  const cold = WorldJournal.recover(out.root, structuredClone(snapshot));
  const installation = await installSiteProviders([...out.installed].reverse());
  expect(installation.metadata.lock).toBe(out.root.catalog);
  for (const detail of ["near", "far"] as const) {
    const { request, plan, edges, readback } = await restoreSite(
      cold,
      undefined,
      installation,
      undefined,
      { detail, maxBytes: 4 * 1024 * 1024, signal },
    );
    expect(plan.placed).toHaveLength(out.sketch.items.length);
    expect(edges).toHaveLength(out.sketch.items.length - 1);
    expect(plan.placed.find((p) => p.id === "new-seat")).toMatchObject({
      form: "props:Hamper",
      at: expected,
      bay: { owner: "gallery" },
    });
    for (const owner of out.sketch.items) {
      const actual = plan.placed.find((p) => p.id === owner.id);
      if (owner.pin) expect(actual?.at).toEqual(owner.pin);
      if (owner.facing) expect(actual?.turn).toBe(siteCardinalTurns[owner.facing]);
      if (owner.id !== "gallery")
        expect(edges).toContainEqual({
          relation: supportRelation,
          from: "site:gallery",
          to: "site:" + owner.id,
        });
      expect(
        cold
          .read()
          .asset(id("site:" + owner.id))
          ?.recipe.provider.split(":")[0],
      ).toBe(owner.form.split(":")[0]);
    }
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, installation.stock);
    const permit = readback?.open(request, plan, out.root.catalog, detail, signal);
    if (!permit) throw Error("Missing native readback");
    permit.accept(0, mesh);
    expect(permit.finish(mesh)).toBeGreaterThan(0);
    const bodies = mesh.owners.filter(({ id }) => id !== "gallery");
    expect(bodies).toHaveLength(plan.placed.length - 1);
    for (const [i, owner] of bodies.entries()) {
      const hasBearing = mesh.batches.some((batch) =>
        batch.parts.some((p) => p.owner === owner.id && siteRangeBehavior(batch, p).solid),
      );
      expect(hasBearing).toBe(true);
      expect(owner.bounds.min[1]).toBeCloseTo(0.09, 5);
      for (const other of bodies.slice(i + 1)) {
        // Independent indexed owner bounds, not a report from the worker's
        // placement verifier or the nominal dimensions of either supplier.
        expect(
          ([0, 2] as const).some(
            (axis) =>
              owner.bounds.min[axis] >= other.bounds.max[axis] ||
              other.bounds.min[axis] >= owner.bounds.max[axis],
          ),
        ).toBe(true);
      }
    }
  }
  expect(cold.captureRootCheckpoint()).toEqual(snapshot);
  return await canonicalHash(snapshot);
}

/** @param out - Refused ordinary application call. @param reason - Expected solver distinction. */
function noWrite(out: Awaited<ReturnType<typeof run>>, reason: string) {
  expect(out.result).toMatchObject({ kind: "Unresolved", reason });
  expect(out.journal.head()).toBe(out.before.head);
  expect(out.journal.read()).toBe(out.before.view);
  expect(out.journal.batches(undefined, 1)).toEqual([]);
  expect(out.journal.receipt(id("site:generate"))).toBeUndefined();
}

it("recovers the free choice whose fixed-peer bounds used to exhaust the ordinary probe allowance", async () => {
  const scene = await run(first, "open", { maxWork: cutoff });
  expect(await read(scene, position)).toBe(
    "f6f20a9aa453c1cf499bea285e3c68f5fffd822d0999573d40c255c3e745accd",
  );
  expect(scene.realized).toHaveLength(1);
  const production = await run(first, "open", { maxWork: "standard" });
  expect(production.result).toEqual(scene.result);
  expect(production.journal.captureRootCheckpoint()).toEqual(scene.journal.captureRootCheckpoint());
  const offer = scene.realized[0];
  if (offer?.kind !== "Witness") throw Error("Missing fitted gallery trial");
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
    console.info("Occupied gallery charged probes:", offer.work);
  expect(offer.work).toBeLessThan(17_000);
});

it("keeps two previously feasible archives byte-exact", async () => {
  expect(await read(await run(first, "pinned"), position)).toBe(
    "f272290da3d84b17b7fdc319929c4e7e2271d4600274e9573ce89fdb5c360080",
  );
  expect(await read(await run(first, "open", { small: true }), position)).toBe(
    "28d8bebaf0b0a909ed757d1646ca0c49baf5f7f6be0c1e01e77a0a145bd9d0fb",
  );
});

it("chooses another real placement when the first feasible authored station is physically occupied", async () => {
  // Both the qualified relation and the metre frame are turned. The exact
  // spindle chair and different exact bookcase cannot be used as free space.
  const scene = await run(second, "obstructed");
  await read(scene, rotate([12, 10], second.turned));
  noWrite(await run(second, "blocked-pin"), "SearchExhausted");
});

it("never treats exact collision, missing measurement and a work cutoff as equivalent", async () => {
  noWrite(await run(first, "clash", { small: true }), "SearchExhausted");
  noWrite(await run(first, "missing", { small: true }), "IncompleteContext");
  noWrite(await run(first, "open", { maxWork: 1 }), "BudgetExceeded");
});
