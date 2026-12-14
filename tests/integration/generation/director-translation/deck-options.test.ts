import { expect, it } from "vitest";
import { canonicalHash, canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { observeRiverSpans, type Cell, type SitePlan } from "@scenurgy/settlement-pack";
import { installSiteProviders } from "@scenurgy/settlement-pack/specialists";
import { siteForLock } from "../../../../apps/client/composition/site-installation";
import { siteAuthoring } from "../../../../apps/client/player/capabilities/site.player";
import { suffix } from "../../player/course-fields-input";
import { front, route } from "../../settlement/site-footpath";
import { suppliers } from "./broad-survey";
import { address, banks, crossing, names, type Banks, type Slot } from "./deck-options";
import { mixedSurvey, type Inspect, type WorkerRejection } from "./mixed-survey";

const diagnostic = "fc39daffac905e11963fc11b9fff98ef7b6b418e64dea0915312ceea362072ad";

it("admits either a river-scoped trip or a single nominated deck, never both", async () => {
  const kit = await installSiteProviders([...suppliers].reverse());
  expect(kit.metadata.lock).toBe(diagnostic);
  await expect(siteForLock(kit.metadata.lock)).rejects.toThrow(/Unlinked/u);
  // These two operation-only manifests have no custom recipe dependencies.
  // The exact edition includes usage bytes and the foundation, not simply
  // a human-readable semver or a matching namespace in the symbol table.
  for (const namespace of ["reach", "traverse"]) {
    const pack = suppliers.find((p) => p.namespace === namespace);
    if (!pack) throw Error("No such provider");
    const version = "1.0.0-" + (await canonicalHash({ recipes: [], usage: pack.usage }));
    const digest = await canonicalHash({
      schemaVersion: 1,
      namespace,
      version,
      symbols: pack.symbols,
      dependencies: [kit.pin],
    });
    expect(kit.metadata.packPin(namespace)).toEqual({ namespace, version, digest });
  }
  const editor = siteAuthoring(() => Promise.resolve(kit));
  for (const bank of banks) {
    const hashes = new Set<string>();
    for (const slot of [undefined, 0, 1] as const) {
      const sketch = crossing(bank, slot);
      const admitted = await editor.author(
        parseWorldSeed(bank.seed),
        suffix,
        new Map([["sketch", canonicalJson(sketch)]]),
      );
      const { ir } = admitted;
      if (!ir) throw Error("Missing typed source");
      expect(ir.catalog).toBe(diagnostic);
      hashes.add(admitted.hash);
      // Inspect the typed, normalized hard obligations, not snippets of
      // descriptive text from a catalog or names from a successful result.
      const calls = ir.constraints.flatMap(({ strength, expression }) => {
        if (expression.kind !== "call" || !/^(?:reach|district|traverse):/u.test(expression.op))
          return [];
        expect(strength).toBe("hard");
        return [expression];
      });
      const shared = slot === undefined;
      expect(calls.map((call) => call.op).sort()).toEqual(
        shared
          ? ["district:cross", "traverse:via"]
          : ["district:through", "reach:cross", "reach:via"],
      );
      expect(calls.find((call) => call.op.endsWith(":via"))?.args).toMatchObject([
        { kind: "role", ref: "tap" },
        { kind: "role", ref: "chair" },
        { kind: "literal", value: shared ? "thread" : names[slot] },
      ]);
      if (shared) expect(sketch.decks).toBeUndefined();
      else
        expect(calls.find((call) => call.op === "reach:cross")?.args).toMatchObject([
          { kind: "literal", value: names[slot] },
          { kind: "literal", value: "thread" },
          { kind: "shape", shape: "zone.bay" },
        ]);
    }
    expect(hashes.size).toBe(3);
  }
});

/** @param plan - Recovered original, including the selected supplier turns.
 * @param id - Pinned service role. @param anchor - Its required centre.
 * @returns Its physical transfer station independently of any solver path. */
function approach(plan: SitePlan, id: string, anchor: Cell) {
  const placed = plan.placed.find((p) => p.id === id);
  if (!placed) throw Error("Missing endpoint " + id);
  expect(placed.at).toEqual(anchor);
  expect(placed.entrance).toBe(true);
  return front(placed);
}

/** @param bank - Independent survey, unchanged between the sibling requests.
 * @param assigned - Enforce the exact declared name only when one exists.
 * @param closed - Extra forbidden station; must not become a road.
 * @returns A fresh measurement on the actual cold worker-generated surfaces. */
function measure(bank: Banks, assigned?: Slot, closed?: Slot): Inspect {
  const { size, wet, slots, tap, seat } = bank;
  const at = address(bank);
  return async (request, plan, walk) => {
    const key = assigned === undefined ? "thread" : names[assigned];
    expect(request.links.filter((l) => l.via)).toMatchObject([
      { from: "tap", to: "chair", via: key },
    ]);
    if (assigned === undefined) {
      expect(request.crossings).toBeUndefined();
      expect(plan.crossings).toBeUndefined();
    } else {
      expect(request.crossings).toMatchObject([{ id: key, river: "thread" }]);
      expect(plan.crossings).toMatchObject([{ id: key, river: "thread" }]);
    }
    const line = Array.from({ length: size }, (_, i) => at(wet, i));
    expect(plan.rivers).toHaveLength(1);
    expect(plan.rivers[0]).toHaveLength(size);
    expect(plan.rivers[0]).toEqual(expect.arrayContaining(line));
    const start = approach(plan, "tap", at(2, tap)),
      end = approach(plan, "chair", at(size - 3, seat));
    expect(start).toEqual(at(3, tap));
    expect(end).toEqual(at(size - 4, seat));
    const spans = observeRiverSpans(request, plan);
    expect(spans?.size).toBe(1);
    const span = spans?.get(key);
    if (!span) throw Error("No measured crossing");
    expect(span.routes).toBe(1);
    const station = span.channel[bank.transpose ? 0 : 1];
    expect(slots).toContain(station);
    if (assigned !== undefined) expect(station).toBe(slots[assigned]);
    if (closed !== undefined) {
      const [x, z] = at(wet, slots[closed]);
      expect(plan.tiles[x + z * size]).toMatchObject({ water: true, road: false, bridge: false });
    }
    expect(span.stations).toEqual([at(wet - 1, station), at(wet, station), at(wet + 1, station)]);
    // Eliminate *all* wet roads in a disposable graph, not just the
    // expected bridge. A dry bypass would make the positive ambiguous.
    const dry = { ...plan, tiles: plan.tiles.map((t) => (t.water ? { ...t, road: false } : t)) };
    expect(() => route(dry, start, end)).toThrow(/No continuous path/u);
    const west = at(wet - 1, station),
      east = at(wet + 1, station);
    const path = [start, ...route(dry, start, west), span.channel, east, ...route(dry, east, end)];
    const ticks = await walk(path, span.channel);
    expect(ticks).toBeGreaterThan(0);
  };
}

/** @param bank - The same survey as the two positive assignments.
 * @param blocked - Close one assigned slot, or the full channel if absent.
 * @returns An independent cut check using the actual worker input. This
 * classifies the observed stage, not all search failures as proofs. */
function denial(bank: Banks, blocked?: Slot): WorkerRejection {
  const { size, wet, slots, tap, seat } = bank;
  const at = address(bank);
  const index = ([x, z]: Cell) => x + z * size;
  const axis = Array.from({ length: size }, (_, i) => i);
  return {
    reason: blocked === undefined ? "RejectedAssignment" : "SearchExhausted",
    inspect(request, detail) {
      const denied = (layer: "water" | "road") =>
        new Set(
          request.samples.filter((s) => s.layer === layer && s.value === 0).map((s) => index(s.at)),
        );
      const dry = denied("water"),
        noRoad = denied("road");
      const line = axis.map((i) => index(at(wet, i)));
      // Exactly one possible channel: no free turn around either end.
      expect(dry.size).toBe(size * (size - 1));
      expect(line.every((i) => !dry.has(i))).toBe(true);
      expect(request.items.find((p) => p.id === "tap")?.pin).toEqual(at(2, tap));
      expect(request.items.find((p) => p.id === "chair")?.pin).toEqual(at(size - 3, seat));
      const open = line.filter((i) => !noRoad.has(i));
      if (blocked === undefined) {
        expect(open).toEqual([]);
        expect(request.crossings).toBeUndefined();
        expect(request.links).toMatchObject([{ via: "thread" }]);
        expect(detail).toContain("route components");
      } else {
        const other = blocked === 0 ? 1 : 0;
        expect(open).toEqual([index(at(wet, slots[other]))]);
        expect(request.links).toMatchObject([{ via: names[blocked] }]);
        expect(request.crossings).toMatchObject([{ id: names[blocked], river: "thread" }]);
        const allowed = request.crossings?.[0]?.allowedCells;
        expect(line.filter((i) => allowed?.includes(i))).toEqual([index(at(wet, slots[blocked]))]);
        expect(detail).toContain("searched alternatives");
      }
    },
  };
}

for (const bank of banks) {
  const seed = parseWorldSeed(bank.seed);
  const goal = (slot?: Slot) =>
    "Пешком от колодца до скамьи через " +
    (slot === undefined ? "реку thread." : "мост " + names[slot] + ".");
  for (const i of [0, 1] as const) {
    it(
      "actually walks the assigned " + names[i] + " on " + String(bank.seed),
      async () => {
        await mixedSurvey(crossing(bank, i), seed, goal(i), measure(bank, i));
      },
      30000,
    );
    it(
      "retains the river goal when only " + names[i] + " is barred on " + String(bank.seed),
      async () => {
        await mixedSurvey(
          crossing(bank, undefined, [i]),
          seed,
          goal(),
          measure(bank, undefined, i),
        );
      },
      30000,
    );
    it(
      "does not substitute a free slot for barred " + names[i] + " on " + String(bank.seed),
      async () => {
        await mixedSurvey(crossing(bank, i, [i]), seed, goal(i), denial(bank, i));
      },
      30000,
    );
  }
  it(
    "delegates between both physically supported stations on " + String(bank.seed),
    async () => {
      await mixedSurvey(crossing(bank), seed, goal(), measure(bank));
    },
    30000,
  );
  it(
    "has no river-only solution when both are barred on " + String(bank.seed),
    async () => {
      await mixedSurvey(crossing(bank, undefined, [0, 1]), seed, goal(), denial(bank));
    },
    30000,
  );
}
