import { describe, expect, it } from "vitest";
import {
  Catalog,
  GenerationGateway,
  canonicalHash,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { GenerationAuthority, LocalId } from "@scenurgy/contracts";
import {
  accessPolicyIds as ids,
  accessPolicySymbols,
  accessPrograms,
} from "@scenurgy/settlement-pack";
import { LogicalSession, known, unknown } from "@scenurgy/solver";
import type { LogicalReadPort, OperationEvaluator } from "@scenurgy/solver";
import { WorldJournal } from "@scenurgy/world";

/** The test supplies facts, not a scene type or the rule conclusion for an entire layout. */
interface PassageReading {
  readonly id: string;
  readonly water?: boolean;
  readonly support?: boolean;
  readonly crossing?: boolean;
}

const area = parseDurableId("area:one", "");
const world = parseDurableId("world:one", "");
const timeline = parseDurableId("timeline:one", "");
const seed = parseWorldSeed(23);

/**
 * Admit a requirement that mentions no rule or physical algorithm. A catalog invariant must
 * still apply to all correctly typed members of the bound area, including provisional ones.
 * @param roleName - Deliberately opaque director role spelling.
 * @returns The installed catalog plus a solver adapter for independently supplied test readings.
 */
async function fixture(roleName: string) {
  const role = parseLocalId(roleName, "");
  // Changing a guard is a material policy change even if its registration still lists the same
  // effect. Pin the rule template itself alongside its vocabulary, independently of this role.
  const pin = {
    namespace: "access",
    version: "1.0.0",
    digest: await canonicalHash({
      symbols: accessPolicySymbols,
      rules: accessPrograms(parseLocalId("scope", "")),
    }),
  };
  const otherPin = { namespace: "other", version: "1.0.0", digest: "4".repeat(64) };
  const catalog = await Catalog.open(
    [pin, otherPin],
    [
      { ...pin, symbols: accessPolicySymbols },
      { ...otherPin, symbols: [{ id: "other:setting", kind: "setting", label: "Unrelated" }] },
    ],
  );
  const context = { setting: ids.setting, continuity: parseDurableId("continuity:one", "") };
  const authority: GenerationAuthority = {
    world,
    timeline,
    seed,
    catalogId: catalog.lock,
    context,
    allowPartial: false,
    scope: { frame: parseDurableId("frame:one", ""), min: [0, 0, 0], max: [5, 5, 5] },
  };
  const request = await new GenerationGateway(catalog, authority).admitDraft({
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "cmd:access",
    world,
    timeline,
    catalog: catalog.lock,
    context,
    scope: { ...authority.scope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [{ id: role, type: ids.area, reuse: "new" }],
    constraints: [],
  });
  if (request.kind !== "Admitted") throw new Error("Expected generation IR");
  const { ir } = request;
  const { head, view } = new WorldJournal({
    world,
    timeline,
    seed,
    catalog: catalog.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  }).snapshot();

  /**
   * @param readings - Bounded set of prospective members; absent fields are unknown, not false.
   * @param complete - Test-controlled witness for membership closure, independent of member count.
   * @param projectionRole - Name the pinned program will seek in the captured role table.
   * @returns Result of a fresh bounded solve against the unmodified World snapshot.
   */
  function solve(
    readings: readonly PassageReading[],
    complete = true,
    projectionRole: LocalId = role,
  ) {
    const byId = new Map(readings.map((reading) => [reading.id, reading]));
    /** @param field - Independent observation column. @returns Read-only predicate adapter. */
    const measured =
      (field: "water" | "support" | "crossing"): OperationEvaluator =>
      ([operand]) => {
        const value =
          operand?.kind === "known" && typeof operand.value === "string"
            ? byId.get(operand.value)?.[field]
            : undefined;
        return value === undefined ? unknown("ReadingUnavailable") : known(value);
      };
    const port: LogicalReadPort = {
      operations: new Map([
        [ids.overWater, measured("water")],
        [ids.support, measured("support")],
        [ids.crossing, measured("crossing")],
      ]),
      catalogRules: {
        catalog: catalog.lock,
        complete: true,
        programs: accessPrograms(projectionRole),
      },
      environment: (roles) => ({
        roles,
        shapes: {},
        read: () => unknown("PropertyUnavailable"),
        members: (owner, via, type) =>
          owner === area && via === ids.member && type === ids.passage
            ? { members: [...byId.keys()], complete }
            : { members: [], complete: false },
      }),
    };
    return new LogicalSession(
      ir,
      head,
      view,
      catalog,
      [
        {
          role,
          existing: [],
          existingComplete: true,
          fresh: [{ id: area, types: [ids.area] }],
          freshComplete: true,
        },
      ],
      port,
    ).step(100);
  }
  return { catalog, context, solve };
}

describe("pack-authored access invariants", () => {
  it.each(["district", "passage"])(
    "applies independent observations to their own members under any area role (%s)",
    async (role) => {
      const { solve } = await fixture(role);
      const first = { id: "p:a", support: true, water: false };
      const second = { id: "p:b", support: true, water: true };
      // A crossing witness on an unrelated member cannot satisfy the requirement on p:b.
      // Conversely, a dry passage never needs a crossing witness; the guard made no such demand.
      expect(solve([first, { ...second, crossing: true }])).toMatchObject({ kind: "Witness" });
      expect(
        solve([
          { ...first, crossing: true },
          { ...second, crossing: false },
        ]),
      ).toMatchObject({
        kind: "Refuted",
        constraints: ["catalog/access:spanObservedWater/crossing"],
      });
      // Water-crossing capability alone does not discharge the independent support invariant.
      expect(solve([first, { ...second, crossing: true, support: false }])).toMatchObject({
        kind: "Refuted",
        constraints: ["catalog/access:supportEveryPassage/support"],
      });
    },
  );

  it("keeps open membership, an unbound owner, an unknown guard and an unproven effect unresolved", async () => {
    const { solve } = await fixture("district");
    expect(solve([])).toMatchObject({ kind: "Witness" }); // closed emptiness is genuinely vacuous
    expect(solve([], false)).toMatchObject({ kind: "Unresolved" });
    expect(solve([], true, parseLocalId("missingOwner", ""))).toMatchObject({ kind: "Unresolved" });
    expect(solve([{ id: "p:a", support: true }])).toMatchObject({ kind: "Unresolved" });
    expect(solve([{ id: "p:a", water: true, support: true }])).toMatchObject({
      kind: "Unresolved",
    });
  });

  it("registers discoverable invariant effects without activating them in unrelated settings", async () => {
    const { catalog, context } = await fixture("district");
    const rules = catalog.rulesForScope(context);
    expect(rules.map(({ id, effects }) => [id, effects])).toEqual([
      ["access:spanObservedWater", [{ id: "crossing", strength: "invariant", replaceable: false }]],
      [
        "access:supportEveryPassage",
        [{ id: "support", strength: "invariant", replaceable: false }],
      ],
    ]);
    expect(catalog.rulesForScope({ setting: "other:setting" })).toEqual([]);
    // A shape-based requirement is admissible vocabulary; it is not a traversable relation.
    expect(catalog.resolve(ids.within, "operation", context, "").signature).toEqual({
      args: [{ kind: "entity" }, { kind: "geometry" }],
      result: { kind: "boolean" },
    });
  });
});
