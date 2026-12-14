import { assert, expect, it } from "vitest";
import {
  author,
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import furniture from "@scenurgy/furniture-pack/site-stock";
import { InstalledLayoutRegistry, type SpecialistMethod } from "@scenurgy/generation";
import homeware from "@scenurgy/indoor-props-pack/site-stock";
import {
  stockExtents,
  verifySite,
  type SiteMeasuredTarget,
  type SiteSketch,
  type SurveyReading,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteLayoutCapability,
  type SiteInstallation,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { altered } from "../settlement/site-source";

const maximum = "handling:maximumWidth",
  minimum = "handling:minimumHeight",
  role = "dry-store",
  signal = new AbortController().signal;
const noReading = { kind: "Unresolved", reason: "IncompleteContext" } as const;
const rejected = { kind: "Unresolved", reason: "RejectedAssignment" } as const;

// These qualified read keys are the fixture's cooperation contract. The
// final authored predicate keys remain reserved to their installed owner.
const raw = (subject: string) => "handling/evidence/" + subject;
const range = (subject: string) => "handling/envelope/" + subject;
type Method = SpecialistMethod<SurveyReading>;
type Rect = readonly [number, number, number, number];
type Limits = readonly [number, number];
interface Observation {
  coarse: number[];
  measurements: Limits[];
  reads: number;
  wrongValue: number;
}

/** @param data - Detached evidence, never a persisted verdict.
 * @returns Valid finite dimensions in metres, or absent coverage. */
function dimensions(data: SurveyReading | undefined, count: number) {
  return typeof data === "object" &&
    data.length === count &&
    data.every((n) => Number.isFinite(n) && n > 0)
    ? data
    : undefined;
}

/** @param target - Exact observed native skin (not footprint metadata).
 * @returns Local [width, height] for near followed by far. */
function measured(target: SiteMeasuredTarget): Rect {
  const { near, far } = target.bounds;
  return [
    near.max[0] - near.min[0],
    near.max[1] - near.min[1],
    far.max[0] - far.min[0],
    far.max[1] - far.min[1],
  ];
}

/** @param profile - Independently observed near/far widths and heights.
 * @returns Safe upper width and lower height across both emitted streams. */
function joined([a, b, c, d]: Rect): Limits {
  return [Math.max(a, c), Math.min(b, d)];
}

function matches(data: readonly number[], expected: Limits) {
  return data[0] === expected[0] && data[1] === expected[1];
}

/** Own two authored predicates and publish their raw scope-local input.
 * Receiving code checks the independent method's claimed dimensions against
 * actual indexed bounds. No nominal or neighbor-provided Boolean can pass. */
function handling(log: Observation): SiteProviderPack {
  return {
    namespace: "handling",
    version: "1.0.0",
    recipes: [],
    symbols: [maximum, minimum].map((id) => ({
      id,
      kind: "operation",
      label: id === maximum ? "Maximum stock width" : "Minimum stock height",
      signature: {
        args: [{ kind: "entity" }, { kind: "number", dimension: "length" }],
        result: { kind: "boolean" },
      },
    })),
    assessments: [
      {
        id: "handling:scope",
        version: "1",
        description: "Use both native detail tiers to bound one retained storage envelope.",
        measures: [maximum, minimum].map((operation) => ({ operation, ownerType: "site:Storage" })),
        project(_, __, targets) {
          const methods = new Map<string, readonly Method[]>();
          for (const target of targets ?? []) {
            const evidence = raw(target.role),
              dependency = range(target.role),
              observed = measured(target),
              actual = joined(observed);
            if (!methods.has(evidence))
              methods.set(evidence, [
                {
                  id: "handling:body",
                  cost: 0,
                  propose() {
                    log.reads++;
                    return { kind: "Produced", value: observed };
                  },
                  verify: (output) => output === observed || rejected,
                },
              ]);
            const test = ([width, height]: Limits) =>
              target.operation === maximum ? width <= target.metres : height >= target.metres;
            methods.set(target.key, [
              {
                id: "handling:check",
                cost: 0,
                reads: [dependency],
                propose(inputs) {
                  const profile = dimensions(inputs.get(dependency), 2);
                  if (!profile) return noReading;
                  const [width, height] = profile;
                  if (width === undefined || height === undefined) return noReading;
                  return { kind: "Produced", value: test([width, height]) };
                },
                verify(value, inputs) {
                  const read = dimensions(inputs.get(dependency), 2);
                  if (!read) return noReading;
                  if (!matches(read, actual)) {
                    log.wrongValue++;
                    return rejected;
                  }
                  return value === test(actual) || rejected;
                },
              },
            ]);
          }
          return { goals: [], methods, check: () => true };
        },
      },
    ],
  };
}

/** @param name - Independently installed method's namespace.
 * @param log - Probe record outside World/history.
 * @param mode - Coarse survey coverage, exact native read or a forged span.
 * A dependency-only reader declares no Director predicate and no extra
 * roots. The selected Director action need not mention this pack at all. */
function witness(
  name: string,
  log: Observation,
  mode: "coarse" | "native" | "forged",
): SiteProviderPack {
  return {
    namespace: name,
    version: "1.0.0",
    recipes: [],
    symbols: [],
    assessments: [
      {
        id: name + ":envelope",
        version: mode,
        description: "Contribute a bounded method for the same scoped read.",
        project(request, plan) {
          const wanted = new Set(request.measurements?.map((m) => m.role));
          const methods = new Map<string, readonly Method[]>();
          for (const piece of plan.placed) {
            if (!wanted.has(piece.id)) continue;
            const source = raw(piece.id);
            methods.set(range(piece.id), [
              {
                id: name + ":measure",
                cost: mode === "coarse" ? 0 : 1,
                ...(mode !== "coarse" && { reads: [source] }),
                propose(inputs) {
                  if (mode === "coarse") {
                    // The reserved grid station says nothing about actual height
                    // or cladding/handles. Do not fabricate an empty body.
                    log.coarse.push(piece.width * request.cellSize);
                    return noReading;
                  }
                  const read = dimensions(inputs.get(source), 4);
                  if (!read) return noReading;
                  const [a, b, c, d] = read;
                  if (a === undefined || b === undefined || c === undefined || d === undefined)
                    return noReading;
                  const value: Limits = mode === "native" ? joined([a, b, c, d]) : [0.01, 10];
                  log.measurements.push(value);
                  return { kind: "Produced", value };
                },
                verify(output) {
                  return dimensions(output, 2) ? true : rejected;
                },
              },
            ]);
          }
          return { goals: [], methods, check: () => true };
        },
      },
    ],
  };
}

const observations = (): Observation => ({ coarse: [], measurements: [], reads: 0, wrongValue: 0 });

/** @param kit - Explicit linked layout recipient and all physical ports.
 * @param maxCm - Hard asset-local X envelope in centimetres.
 * @param input - Original World seed, abstract role and authored position,
 * not a particular builder or a provider method order. */
async function ordinary(
  kit: SiteInstallation,
  maxCm: number,
  {
    type = "site:Storage",
    seed = 40867,
    owner = role,
    pin = [4, 4],
  }: {
    type?: SiteSketch["items"][number]["form"];
    seed?: number;
    owner?: string;
    pin?: readonly [number, number];
  } = {},
) {
  const root = {
    world: parseDurableId("handling:survey", ""),
    timeline: parseDurableId("handling:main", ""),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(seed),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const draft = siteDraft(root, {
    size: 9,
    cellSize: 3,
    vegetation: 0.22,
    relief: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.69, richness: 0.31, hue: 133 },
    items: [{ id: owner, form: type, pin }],
    links: [],
    samples: [],
  });
  const command = {
    ...draft,
    constraints: [
      ...draft.constraints,
      author.require("intake-width", maximum, author.ref(owner), { value: maxCm, unit: "cm" }),
      author.require("storage-height", minimum, author.ref(owner), { value: 25, unit: "cm" }),
    ],
  };
  const journal = new WorldJournal(root),
    before = journal.snapshot();
  const host = new InstalledLayoutRegistry([siteLayoutCapability(kit)]);
  const result = await host.handle(journal, canonicalJson(command), signal);
  return { root, journal, before, result };
}

it.each([
  { max: 135, seed: 40867, owner: "return-stock", pin: [4, 4], form: "furnish:Bookcase" },
  { max: 45, seed: 75292, owner: "entry-store", pin: [3, 5], form: "props:Pail" },
] as const)(
  "shares an independent measured method across two typed needs ($max cm)",
  async ({ max, seed, owner, pin, form }) => {
    const log = observations();
    const independent = [
      furniture,
      homeware,
      handling(log),
      witness("coarse-fit", log, "coarse"),
      witness("indexed-fit", log, "native"),
    ];
    const writer = await installSiteProviders(independent);
    const attempt = await ordinary(writer, max, { seed, owner, pin });
    expect(attempt.result, canonicalJson(attempt.result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    expect(log.coarse.length).toBeGreaterThan(0);
    expect(log.coarse.every((reserve) => reserve >= 3)).toBe(true);
    expect(log.measurements.length).toBeGreaterThan(0);
    // Both hard predicates depend on the same scoped job; its raw body is
    // read once per explored native-method branch, not once per consumer.
    expect(log.reads).toBe(log.measurements.length);
    expect(log.wrongValue).toBe(0);

    const saved = attempt.journal.captureRootCheckpoint();
    expect(saved.batches).toHaveLength(1);
    const receiver = await installSiteProviders([...independent].reverse());
    expect(receiver.metadata.lock).toBe(writer.metadata.lock);
    const cold = WorldJournal.recover(attempt.root, structuredClone(saved));
    const extent = await restoreSite(cold, undefined, receiver);
    expect(extent.request.measurements).toEqual([
      { operation: maximum, role: owner, metres: max / 100 },
      { operation: minimum, role: owner, metres: 0.25 },
    ]);
    const piece = extent.plan.placed.find((item) => item.id === owner);
    assert(piece);
    expect(piece.at).toEqual(pin);
    expect(piece.form).toBe(form);
    if (max === 45) {
      expect(log.measurements.some(([width]) => width > max / 100)).toBe(true);
    }
    expect(
      writer.metadata.isSubtype(receiver.stock.form(piece.form)?.type ?? "", "site:Storage"),
    ).toBe(true);
    const spans = {
      near: [Infinity, Infinity, -Infinity, -Infinity],
      far: [Infinity, Infinity, -Infinity, -Infinity],
    };
    expect(
      stockExtents(
        piece,
        extent.request.cellSize,
        extent.request.seed,
        undefined,
        receiver.stock,
        (_part, points, tier, _material, approachOnly) => {
          if (approachOnly) return;
          for (const [x, y] of points) {
            const b = spans[tier];
            b[0] = Math.min(b[0] ?? Infinity, x);
            b[1] = Math.min(b[1] ?? Infinity, y);
            b[2] = Math.max(b[2] ?? -Infinity, x);
            b[3] = Math.max(b[3] ?? -Infinity, y);
          }
        },
      ),
    ).toBeDefined();
    for (const [left, low, right, high] of Object.values(spans)) {
      assert(left !== undefined && low !== undefined && right !== undefined && high !== undefined);
      expect(right - left).toBeLessThanOrEqual(max / 100);
      expect(high - low).toBeGreaterThanOrEqual(0.25);
    }
    expect(cold.read().asset(parseDurableId("site:" + owner, ""))?.recipe.provider).toBe(
      receiver.stock.form(piece.form)?.provider,
    );
    expect(cold.captureRootCheckpoint()).toEqual(saved);
    expect(await canonicalHash(await restoreSite(cold, undefined, receiver))).toBe(
      await canonicalHash(extent),
    );
    expect(log.reads).toBe(log.measurements.length);
    if (max === 45) {
      // The specimen still fits the remaining width bound. Physical success
      // alone cannot remove the independently satisfied height requirement
      // from the original normalized command.
      const counterfeit = await altered(saved, (record) => {
        const measurements = record.request.measurements?.filter((r) => r.operation === maximum);
        assert(measurements?.length === 1);
        const request = { ...record.request, measurements };
        expect(verifySite(request, record.plan, receiver.stock)).toBe(true);
        return { ...record, request };
      });
      await expect(
        restoreSite(WorldJournal.recover(attempt.root, counterfeit), undefined, receiver),
      ).rejects.toThrow("Unsupported");
      expect(cold.captureRootCheckpoint()).toEqual(saved);
    }
  },
  18_000,
);

it.each([
  ["none", "Unsupported"],
  ["coarse", "IncompleteContext"],
  ["forged", "SearchExhausted"],
  ["native", "SearchExhausted"],
] as const)(
  "does not publish a local owner with %s support evidence",
  async (mode, reason) => {
    const log = observations();
    const packs = [homeware, handling(log)];
    if (mode !== "none") packs.push(witness("alternate-fit", log, mode));
    const result = await ordinary(await installSiteProviders(packs), mode === "native" ? 10 : 72, {
      type: "props:Hamper",
      seed: 60818,
    });
    expect(result.result).toEqual({ kind: "Unresolved", reason });
    expect(result.journal.head()).toBe(result.before.head);
    expect(result.journal.read()).toBe(result.before.view);
    expect(result.journal.batches(undefined, 1)).toEqual([]);
    expect(result.journal.commandReceipts(undefined, 1)).toEqual([]);
    expect(log.wrongValue > 0).toBe(mode === "forged");
    expect(log.coarse.length > 0).toBe(mode === "coarse");
    if (mode === "native") {
      expect(log.measurements.length).toBeGreaterThan(0);
      expect(log.measurements.every((p) => p[0] > 0.1)).toBe(true);
    }
  },
  12_000,
);
