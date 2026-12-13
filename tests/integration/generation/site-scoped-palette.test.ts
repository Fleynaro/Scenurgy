import { expect, it } from "vitest";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import {
  author,
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { ConstraintDraft, ParameterContextDraft } from "@scenurgy/contracts";
import { InstalledLayoutRegistry, type GenerationDecision } from "@scenurgy/generation";
import { buildSiteGeometry } from "@scenurgy/settlement-pack";
import type { SiteSketch, SiteStyle } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  scopedPaletteSitePack,
  siteDraft,
  siteLayoutCapability,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";

const id = (name: string) => parseDurableId(name, "");
const signal = new AbortController().signal;
const globalStyle: SiteStyle = { period: 0.59, richness: 0.23, hue: 94 };
const localStyle: SiteStyle = { period: 0.96, richness: 0.01, hue: 29 };

/** @param name - Polygon key in an ordinary Composer draft.
 * @param axis - Independent parameter. @param value - Scalar, not a preset key.
 * @param label - Stable declaration identity. @returns A typed scoped palette constraint. */
const zone = (name: string, axis: keyof SiteStyle, value: number, label = name + "." + axis) =>
  author.require(label, "palette:" + axis + "In", author.shape("zone." + name), value);
const build = (reverse = false) =>
  installSiteProviders(
    reverse ? [scopedPaletteSitePack, siteBuildings] : [siteBuildings, scopedPaletteSitePack],
  );

/** @param sketch - The ordinary site authoring input.
 * @param extra - The same structured constraints available to the Director.
 * @param seed - Independent World seed. @param contexts - Optional named parameter scopes.
 * @param reverse - Exercise reversed declaration and installation order.
 * @returns Same authenticated World path as Standard, with the extension explicitly linked. */
async function deliver(
  sketch: SiteSketch,
  extra: readonly ConstraintDraft[],
  seed: number,
  contexts?: readonly ParameterContextDraft[],
  reverse = false,
) {
  const kit = await build(reverse);
  const root = {
    world: id("palette:independent-world"),
    timeline: id("palette:branch"),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
  };
  const draft = siteDraft(root, sketch);
  const constraints = [...draft.constraints, ...extra];
  const journal = new WorldJournal(root),
    before = journal.snapshot(),
    trace: GenerationDecision[] = [];
  const registry = new InstalledLayoutRegistry([siteLayoutCapability(kit)], {
    trace: (event) => trace.push(event),
  });
  const result = await registry.handle(
    journal,
    canonicalJson({
      ...draft,
      constraints: reverse ? constraints.reverse() : constraints,
      ...(contexts && { contexts: reverse ? [...contexts].reverse() : contexts }),
    }),
    signal,
  );
  return { root, journal, before, kit, result, trace };
}

const settlement: SiteSketch = {
  size: 23,
  cellSize: 4,
  style: globalStyle,
  relief: 0,
  rivers: 0,
  lakes: 0,
  vegetation: 0,
  zones: [
    {
      id: "whole",
      vertices: [
        [0, 0],
        [23, 0],
        [23, 23],
        [0, 23],
      ],
    },
    {
      id: "west",
      vertices: [
        [1, 1],
        [12, 1],
        [12, 22],
        [1, 22],
      ],
    },
    {
      id: "hill",
      vertices: [
        [2, 2],
        [11, 2],
        [11, 12],
        [2, 12],
      ],
    },
  ],
  items: [
    { id: "street-stock", form: "built:Dwelling", zones: ["hill"], amount: [2, 2], floors: 2 },
    { id: "east-house", form: "built:Dwelling", pin: [17, 8] },
    { id: "bench", form: "bench", pin: [5, 16] },
    { id: "landmark", form: "shelter", pin: [6, 18], floors: 1, style: localStyle },
  ],
  samples: [],
  links: [],
};
const styleRules = [
  zone("whole", "period", 0.67),
  zone("whole", "richness", 0.18),
  zone("west", "period", 0.22),
  zone("west", "hue", 144),
  zone("hill", "richness", 0.8),
  author.require("pin.bench.richness", "palette:richness", author.ref("bench"), 0.4),
];
const scopes = [
  {
    id: "family",
    roles: [],
    defaults: [
      { op: "palette:hue", value: 271 },
      { op: "palette:richness", value: 0.91 },
    ],
  },
  { id: "bench-scope", parent: "family", roles: ["bench"], defaults: [] },
  {
    id: "landmark-scope",
    parent: "family",
    roles: ["landmark"],
    defaults: [{ op: "palette:period", value: 0.5 }],
  },
];

it.each([
  [7704, false],
  [23712, true],
] as const)(
  "uses inherited axes for real unpinned lots and preserves exact exceptions on seed %i",
  async (seed, reverse) => {
    const { kit, root, journal, result, trace } = await deliver(
      settlement,
      styleRules,
      seed,
      scopes,
      reverse,
    );
    expect(result, canonicalJson(trace.slice(-8))).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    const physical = await restoreSite(journal, undefined, kit);
    const record = journal.captureRootCheckpoint();
    const cold = WorldJournal.recover(root, structuredClone(record));
    const reader = await build(!reverse);
    const { plan } = await restoreSite(cold, undefined, reader);
    expect(plan).toEqual(physical.plan);
    expect(await canonicalHash(cold.captureRootCheckpoint())).toBe(await canonicalHash(record));
    const styleOf = (name: string) => plan.placed.find(({ id }) => id === name)?.style;
    expect(styleOf("bench")).toEqual({ period: 0.22, richness: 0.4, hue: 271 });
    expect(styleOf("east-house")).toEqual({ period: 0.67, richness: 0.18, hue: 94 });
    expect(styleOf("landmark")).toEqual(localStyle);
    const houses = plan.placed.filter(
      ({ id, form }) => form === "built:Dwelling" && id !== "east-house" && id !== "landmark",
    );
    expect(houses).toHaveLength(2);
    for (const {
      style,
      at: [x, z],
      id: role,
    } of houses) {
      expect(style).toEqual({ period: 0.22, richness: 0.8, hue: 144 });
      expect(x).toBeGreaterThan(2);
      expect(x).toBeLessThan(10);
      expect(z).toBeGreaterThan(2);
      expect(z).toBeLessThan(11);
      expect(cold.read().asset(id("site:" + role))?.recipe.provider).toBe("built:build.Dwelling");
    }
    const geometry = buildSiteGeometry(plan, "near", 0, plan.size, undefined, reader.stock);
    const parts = geometry.batches.flatMap(({ parts }) => parts);
    for (const { id: role } of houses)
      expect(parts.filter(({ owner }) => owner === role).length).toBeGreaterThan(30);
  },
);

const one: SiteSketch = {
  ...settlement,
  items: [{ id: "premise", form: "built:Dwelling", pin: [7, 7] }],
  zones: [
    {
      id: "a",
      vertices: [
        [1, 1],
        [15, 1],
        [15, 12],
        [1, 12],
      ],
    },
    {
      id: "b",
      vertices: [
        [4, 4],
        [17, 4],
        [17, 17],
        [4, 17],
      ],
    },
  ],
};
const overlap = [zone("a", "period", 0.2), zone("b", "period", 0.6)];
it("refuses an incomparable local default, but a direct axis value resolves only its object", async () => {
  const stopped = await deliver(one, overlap, 31467);
  expect(stopped.result).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(stopped.journal.head()).toBe(stopped.before.head);
  expect(stopped.journal.read()).toBe(stopped.before.view);
  expect(stopped.journal.batches(undefined, 1)).toEqual([]);
  const accepted = await deliver(
    one,
    [...overlap, author.require("period.pin", "palette:period", author.ref("premise"), 0)],
    31467,
  );
  expect(accepted.result.kind).toBe("Committed");
  const restored = await restoreSite(accepted.journal, undefined, accepted.kit);
  expect(restored.plan.placed.find(({ id }) => id === "premise")?.style).toEqual({
    ...globalStyle,
    period: 0,
  });
});

it("does not silently guess an era for a mixed domain or overwrite conflicting hard parameters", async () => {
  const mixed = await deliver(
    { ...one, items: [{ id: "premise", form: "built:Dwelling" }] },
    [zone("a", "period", 0.2)],
    614,
  );
  expect(mixed.result).toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
  expect(mixed.journal.head()).toBe(mixed.before.head);
  expect(mixed.journal.batches(undefined, 1)).toEqual([]);
  const conflict = await deliver(
    { ...one, items: [{ id: "premise", form: "built:Dwelling", pin: [7, 7], style: localStyle }] },
    [author.require("period.pin", "palette:period", author.ref("premise"), 0)],
    716,
  );
  expect(conflict.result).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(conflict.journal.head()).toBe(conflict.before.head);
  expect(conflict.journal.batches(undefined, 1)).toEqual([]);
});
