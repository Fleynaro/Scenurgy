import { describe, expect, it } from "vitest";
import { parseLocalId } from "@scenurgy/contracts";
import { applyPose } from "@scenurgy/asset-sdk";
import type { LocalPose } from "@scenurgy/asset-sdk";
import { FloorPlacement, verifyFloorLayout } from "@scenurgy/interior-pack";
import type { FloorLayout, FloorItem, FloorMeasurement } from "@scenurgy/interior-pack";

const key = (id: string) => parseLocalId(id, "");
const control = { signal: new AbortController().signal };
const planner = new FloorPlacement();

/** @param seed - Case enumeration across signed floors, asymmetric stock and mirrored assignments.
 * @returns Two unrelated uses sharing one set of search and measurement contracts. */
function domain(seed: number): FloorLayout {
  const dx = (seed % 11) - 5,
    dz = (seed % 13) - 6;
  const station = key("station"),
    width = 1.4 + 0.1 * (seed % 5);
  return {
    floor: { min: [dx - 3, dz - 3], max: [dx + 3, dz + 3] },
    height: (seed % 3) - 1,
    turn: seed % 4,
    protected: [],
    items: [
      { key: station, bounds: { min: [-width / 2, 0, -0.41], max: [width / 2, 0.78, 0.41] } },
      ...Array.from(
        { length: 4 },
        (_, i): FloorItem => ({
          key: key("member" + String(i)),
          bounds: { min: [-0.25, 0, -0.24 - (i + 1) * 0.028], max: [0.25, 0.98, 0.25] },
          use: {
            station,
            facing: i === 0 && seed % 2 === 0 ? "away" : "toward",
            gap: 0.055,
            approach: 0.55,
          },
        }),
      ),
    ],
  };
}

/** @param input - Axis-aligned stock in local space. @param pose - Rigid transform returned by the planner.
 * @returns Extrema of a synthetic rectangular solid with exactly the supplied dimensions. */
function observe(input: FloorItem, pose: LocalPose): FloorMeasurement {
  const { min, max } = input.bounds;
  const a = applyPose(min, pose),
    b = applyPose(max, pose);
  // For cardinal rotations the two opposite endpoints attain every component extremum.
  return {
    pose,
    measured: {
      min: [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2])],
      max: [Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])],
    },
  };
}

/** @param plan - Finite positive case. @returns Independent measurements for adversarial edits. */
function proposed(plan: FloorLayout) {
  const result = planner.propose(plan, control);
  if (result.kind !== "Proposed") throw Error(result.reason);
  return new Map(
    plan.items.map((item) => {
      const pose = result.poses.get(item.key);
      if (!pose) throw Error("A placed binding disappeared");
      return [item.key, observe(item, pose)] as const;
    }),
  );
}

describe("reversible floor placement", () => {
  it("preserves directed clearances under 120 translations, shape changes and quarter turns", () => {
    for (let i = 0; i < 120; i++) {
      const plan = domain(i),
        placed = proposed(plan);
      expect(verifyFloorLayout(plan, placed)).toBe(true);
      expect(proposed({ ...plan, items: [...plan.items].reverse() })).toEqual(placed);
      // Independently ensure that no two stock boxes share an interior in frame space.
      for (const [a, x] of placed)
        for (const [b, y] of placed)
          if (a < b) {
            expect(
              [0, 2].some(
                (axis) =>
                  (x.measured.max[axis] ?? Infinity) < (y.measured.min[axis] ?? -Infinity) ||
                  (y.measured.max[axis] ?? Infinity) < (x.measured.min[axis] ?? -Infinity),
              ),
            ).toBe(true);
          }
    }
  });
  it("preserves fixed owners in both directions of a service pair and rejects moved witnesses", () => {
    for (const seed of [0, 1, 2, 3]) {
      const full = domain(seed),
        plan = { ...full, items: full.items.slice(0, 2) };
      const first = proposed(plan);
      for (const fixed of plan.items) {
        const pose = first.get(fixed.key)?.pose;
        if (!pose) throw Error("Missing source pose");
        const joined = {
          ...plan,
          turn: (plan.turn + 2) % 4,
          items: plan.items.map((row) => (row.key === fixed.key ? { ...row, fixed: pose } : row)),
        };
        const measured = proposed(joined);
        expect(measured.get(fixed.key)?.pose).toEqual(pose);
        expect(verifyFloorLayout(joined, measured)).toBe(true);
        const moved = {
          ...pose,
          position: [pose.position[0] + 0.1, pose.position[1], pose.position[2]] as const,
        };
        measured.set(fixed.key, observe(fixed, moved));
        expect(verifyFloorLayout(joined, measured)).toBe(false);
      }
    }
  });
  it("moves the root when a protected area blocks a dependent, then rechecks every pose", () => {
    const plan = domain(0);
    // The two aisles miss the root at every yaw. Only the two short sides or
    // two single slots remain available until the root itself moves.
    const changed = {
      ...plan,
      floor: { min: [-11, -12], max: [1, 0] } as const,
      protected: [
        { min: [-11, -6.84], max: [1, -6.8] },
        { min: [-11, -5.2], max: [1, -5.16] },
      ],
    } as const;
    const initial = proposed(plan),
      valid = proposed(changed);
    expect(verifyFloorLayout(changed, initial)).toBe(false);
    expect(verifyFloorLayout(changed, valid)).toBe(true);
    expect(valid.get(key("station"))).not.toEqual(initial.get(key("station")));
    // A correct-looking transform with a different mesh or a misplaced floor is still a failure.
    const row = valid.get(key("member1"));
    if (!row) throw Error("Missing test member");
    valid.set(key("member1"), { ...row, measured: { ...row.measured, min: [-40, -40, -40] } });
    expect(verifyFloorLayout(changed, valid)).toBe(false);
  });
  it("distinguishes an open observation, a depleted budget, a full floor and unsupported cycles", () => {
    const plan = domain(4),
      { protected: _, ...incomplete } = plan;
    expect(_).toHaveLength(0);
    expect(planner.propose(incomplete, control)).toMatchObject({ reason: "IncompleteContext" });
    expect(planner.propose(plan, control, 1)).toMatchObject({ reason: "BudgetExceeded" });
    expect(planner.propose({ ...plan, protected: [plan.floor] }, control)).toMatchObject({
      reason: "SearchExhausted",
    });
    const items = plan.items.map((i) => ({
      ...i,
      use: { station: i.key, gap: 0.1, approach: 0.4, facing: "toward" as const },
    }));
    expect(planner.propose({ ...plan, items }, control)).toMatchObject({ reason: "Unsupported" });
    expect(() => planner.propose(plan, { signal: AbortSignal.abort() })).toThrow();
  });
});
