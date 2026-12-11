import { describe, it, expect } from "vitest";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type ConstraintDraft,
} from "@scenurgy/contracts";
import { solveSite, verifySite, siteType, type Cell } from "@scenurgy/settlement-pack";
import {
  installedSite,
  siteDraft,
  siteGeneration,
  restoreSite,
  type SiteOperation,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { sitePromptField } from "../../../apps/client/player/site-editor/prompt";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";

/** @param field - Data shared by description, manual editor and public admission.
 * @param seed - Host world seed. @param operation - Optional adversarial worker.
 * @param extra - Additional public constraints beyond the compact field.
 * @returns The actual writer, untouched draft and host result. */
async function submit(
  field: unknown,
  seed = 380,
  operation?: SiteOperation,
  extra: ConstraintDraft[] = [],
) {
  const root = {
    world: parseDurableId("test:outdoor", ""),
    timeline: parseDurableId("test:root", ""),
    seed: parseWorldSeed(seed),
    catalog: (await installedSite()).metadata.lock,
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const journal = new WorldJournal(root);
  const draft = siteDraft(root, readSiteSketch(sitePromptField.encode(field)));
  const host = await siteGeneration(journal, operation);
  const result = await host.handle(
    canonicalJson({ ...draft, constraints: [...draft.constraints, ...extra] }),
    new AbortController().signal,
  );
  return { root, journal, result, draft };
}

/** @param outcome - Result from the normal public protocol.
 * @returns Only durable, cold-verified facts. */
async function reopen({ root, journal, result }: Awaited<ReturnType<typeof submit>>) {
  expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
  return restoreSite(WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint())));
}

/** @param x - Foundation centre column. @param z - Foundation centre row.
 * @param cells - A single recovered watercourse. @param half - Square foundation half-span.
 * @returns Distance calculated without using the provider's distance image. */
function nearest(x: number, z: number, cells: readonly Cell[], half = 0) {
  return Math.min(
    ...cells.map(
      ([u, v]) => Math.max(0, Math.abs(u - x) - half) + Math.max(0, Math.abs(v - z) - half),
    ),
  );
}

describe("Autonomous populations on the installed site", () => {
  it("keeps exact sparse intent as one variable and invents no other buildings", async () => {
    const attempt = await submit({ items: [{ id: "pair", form: "house", amount: [2, 2] }] });
    expect(attempt.draft.entities).toHaveLength(1);
    expect(canonicalJson(attempt.draft)).not.toContain("site:at");
    const { plan, request } = await reopen(attempt);
    expect(plan.placed.map((p) => p.form)).toEqual(["house", "house"]);
    expect(request.populations).toMatchObject([{ role: "pair", min: 2, max: 2 }]);
    expect(new Set(request.populations?.[0]?.ids)).toEqual(new Set(plan.placed.map((p) => p.id)));
  });
  it("shrinks a free range on physical feedback, but never a mandatory lower bound", async () => {
    const trials: number[] = [];
    const plot = (min: number) => ({
      size: 10,
      items: [{ form: "house", id: "camp", region: [2, 2, 4, 4], amount: [min, 4] }],
    });
    const run = await submit(plot(1), 380, (r) => {
      trials.push(r.items.length);
      return Promise.resolve(solveSite(r));
    });
    const { plan } = await reopen(run);
    expect(trials[0]).toBeGreaterThan(1);
    expect(trials.at(-1)).toBe(1);
    expect(plan.placed).toMatchObject([{ at: [3, 3] }]);
    const blocked = await submit(plot(2));
    expect(blocked.result.kind).toBe("Unresolved");
    expect(blocked.journal.head().revision).toBe(0);
  });
  it("scales density with gross parcel area and intersects coverage with physical dimensions", async () => {
    for (const width of [10, 20]) {
      const { plan } = await reopen(
        await submit({
          size: 20,
          cellSize: 5,
          items: [{ form: "tree", density: [10, 12], region: [0, 0, width - 1, 19] }],
        }),
      );
      expect(plan.placed.length).toBeGreaterThanOrEqual(width / 2);
      expect(plan.placed.length).toBeLessThanOrEqual(width * 0.6);
      expect(plan.placed.every((p) => p.at[0] < width)).toBe(true);
    }
    const { request, plan } = await reopen(
      await submit({ size: 10, items: [{ form: "house", coverage: [0.2, 0.3] }] }),
    );
    expect(plan.placed).toHaveLength(3);
    expect(request.populations?.[0]?.occupied).toEqual([20, 30]);
    expect(
      verifySite(
        {
          ...request,
          populations:
            request.populations?.map((g) => ({ ...g, occupied: [20, 26] as const })) ?? [],
        },
        plan,
      ),
    ).toBe(false);
  });
  it("counts a pinned named member once and propagates the use, region and directed links", async () => {
    const { request, plan, edges } = await reopen(
      await submit({
        size: 17,
        items: [
          { form: "work", id: "class", amount: [2, 2], include: ["solo"], region: [4, 4, 13, 13] },
          { form: "table", id: "solo", pin: [9, 10], style: { hue: 256 } },
          { form: "well", id: "source", pin: [2, 2] },
        ],
        links: [{ from: "source", to: "class", kind: "west", distance: 1 }],
      }),
    );
    const group = request.populations?.[0];
    expect(group?.members).toEqual(["solo"]);
    expect(group?.ids).toHaveLength(2);
    expect(plan.placed.filter((p) => p.form === "table")).toHaveLength(2);
    expect(plan.placed.find((p) => p.id === "solo")).toMatchObject({
      at: [9, 10],
      style: { hue: 256 },
    });
    const { metadata } = await installedSite();
    const helpers = plan.placed.filter((p) =>
      metadata.isSubtype(siteType(p.form), siteType("rest")),
    );
    expect(helpers).toHaveLength(2);
    expect(new Set(edges.map((e) => e.to.slice(5)))).toEqual(new Set(helpers.map((p) => p.id)));
    expect(new Set(edges.map((e) => e.from.slice(5)))).toEqual(new Set(group?.ids));
    expect(request.links.filter((l) => l.kind === "west")).toHaveLength(2);
  });
  it("applies zero and subtype caps to derived and incidental supplies before publication", async () => {
    for (const field of [
      { items: ["work"], limits: [{ form: "rest", max: 0 }] },
      { items: ["tower", "tent"], limits: [{ form: "shelter", max: 1 }] },
      { size: 10, items: [{ form: "house", coverage: [0.31, 0.33] }] },
      {
        items: [
          { form: "work", amount: [1, 1], include: ["b"] },
          { id: "b", form: "boat" },
        ],
      },
    ]) {
      const { result, journal } = await submit(field);
      expect(result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
      expect(journal.head().revision).toBe(0);
    }
    const conflict = await submit(
      { items: [{ id: "unit", form: "house", amount: [1, 1] }] },
      380,
      undefined,
      [author.require("other", "site:count", author.ref("unit"), 2, 2)],
    );
    expect(conflict.result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(conflict.journal.head().revision).toBe(0);
  });
  it("distinguishes finite capacity from an unsupported feature operation", async () => {
    const large = await submit({
      items: [{ id: "cluster", form: "tree", amount: [80, 80] }, "well"],
    });
    expect(large.result).toMatchObject({ kind: "Unresolved", reason: "BudgetExceeded" });
    const missing = await submit({ items: [{ id: "pin", form: "tree" }] }, 380, undefined, [
      author.require("bad", "site:by", author.ref("pin"), "missing", 2),
    ]);
    expect(missing.result).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
    expect([large, missing].map((a) => a.journal.head().revision)).toEqual([0, 0]);
  });
});

const wetEdge = {
  vegetation: 0.82,
  features: [
    { id: "meadow", kind: "clearing", near: { feature: "bend" } },
    { id: "bend", kind: "river" },
  ],
  items: [
    {
      form: "house",
      terrain: [
        { kind: "near", feature: "bend" },
        { kind: "inside", feature: "meadow" },
      ],
    },
  ],
};
describe("Named coverage on the committed ground", () => {
  it("contains all nine foundation cells in the glade, exactly one step from the river", async () => {
    const { plan } = await reopen(await submit(wetEdge));
    const home = plan.placed[0],
      stream = plan.rivers[0],
      patch = plan.patches?.find((p) => p.id === "meadow");
    if (!home || !stream || !patch) throw Error("Missing landscape");
    const [x, z] = home.at;
    expect(nearest(x, z, stream, 1)).toBe(1);
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const cell = (z + dz) * plan.size + x + dx;
        expect(patch.cells).toContain(cell);
        expect(plan.tiles[cell]).toMatchObject({ water: false, vegetation: 0, rock: 0 });
      }
    expect(plan.tiles.some((t) => t.vegetation > 0.5)).toBe(true);
  });
  it("chooses the requested watercourse even when declaration order is reversed", async () => {
    const { plan, request } = await reopen(
      await submit({
        features: [
          { id: "river2", kind: "river" },
          { id: "river1", kind: "river" },
        ],
        items: [
          {
            form: "waterSource",
            terrain: [
              { feature: "river2", kind: "near" },
              { feature: "river1", kind: "apart", distance: 5 },
            ],
          },
        ],
      }),
    );
    const p = plan.placed[0],
      [first, second] = plan.rivers;
    if (!first || !second || !p) throw Error("Missing courses");
    expect(nearest(...p.at, second)).toBe(1);
    expect(nearest(...p.at, first)).toBeGreaterThanOrEqual(5);
    expect(verifySite(request, { ...plan, rivers: [second, first] })).toBe(false);
  });
  it("conditions free terrain on a fixed foundation over 100 independent placement seeds", async () => {
    const { request } = await reopen(
      await submit({
        size: 32,
        features: [{ id: "pass", kind: "river" }],
        items: [
          { id: "guide", form: "house", pin: [4, 4], terrain: [{ feature: "pass", kind: "near" }] },
        ],
      }),
    );
    for (let i = 0; i < 100; i++) {
      const branch = { ...request, seed: i * 907 + 123 };
      const result = solveSite(branch);
      if (result.kind !== "Witness" || !result.plan.rivers[0])
        throw Error("Lost contact at seed " + String(branch.seed));
      expect(result.plan.placed[0]?.at).toEqual([4, 4]);
      expect(nearest(4, 4, result.plan.rivers[0], 1)).toBe(1);
      expect(verifySite(branch, result.plan)).toBe(true);
    }
  }, 30000);
  it("never accepts lost coverage, dry buildings in a lake or dangling references", async () => {
    const corrupt = await submit(wetEdge, 380, (r) => {
      const result = solveSite(r);
      if (result.kind !== "Witness") throw Error("Missing control");
      return Promise.resolve({ ...result, plan: { ...result.plan, patches: [] } });
    });
    expect(corrupt.result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    const impossible = await submit({
      features: [{ id: "pool", kind: "lake" }],
      items: [{ form: "house", terrain: [{ kind: "inside", feature: "pool" }] }],
    });
    expect(impossible.result.kind).toBe("Unresolved");
    expect([impossible, corrupt].map((a) => a.journal.head().revision)).toEqual([0, 0]);
    for (const data of [
      { items: [{ form: "table", terrain: [{ kind: "near", feature: "ghost" }] }] },
      { features: [{ kind: "lake", id: "a", area: 8 }] },
      { items: [{ form: "house", amount: [8, 3] }] },
      { items: [{ form: "tree", coverage: [0, 2] }] },
    ])
      expect(() => sitePromptField.encode(data)).toThrow();
  });
});
