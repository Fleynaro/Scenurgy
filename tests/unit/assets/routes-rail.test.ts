import { describe, expect, it } from "vitest";
import { checkJoin, routeFrame } from "@scenurgy/routes-pack/core";
import type { RoutePort } from "@scenurgy/routes-pack/core";
import {
  planRail,
  railFields,
  railPorts,
  railPresets,
  railSection,
} from "@scenurgy/routes-pack/rail";

/** @param ports - Actual plan outputs. @param id - Required unique address.
 * @returns The exact end, not a fallback to a nearby junction. */
function at(ports: readonly RoutePort[], id: string) {
  const matches = ports.filter((p) => p.id === id);
  if (matches.length !== 1 || !matches[0]) throw new Error("Missing unique socket: " + id);
  return matches[0];
}
describe("Rail section and shared route planes", () => {
  it("admits every complete editable preset, without consulting its name", () => {
    for (const preset of railPresets) {
      expect(Object.keys(preset.values)).toHaveLength(railFields.length);
      const plan = planRail(preset.values);
      const n = plan.p.layout === "turnout" ? 3 : plan.p.layout === "line" ? 2 : 4;
      expect(plan.ports.filter((x) => x.surface === "rail")).toHaveLength(n);
      expect(plan.ports.filter((x) => x.surface === "deck")).toHaveLength(n);
    }
  });
  it.each([-1, 1])("lands both arcs in a reflected and rotated crossover (%s)", (sign) => {
    const plan = planRail(
      { layout: "crossover", gauge: 0.97, length: 27.1, spacing: sign * 6.71 },
      { origin: [-41, 1.3, 16], heading: 39.2 },
    );
    const chain = plan.runs.map(
      (run) => [routeFrame(run.path, 0), routeFrame(run.path, 1)] as const,
    );
    expect(chain[2]?.[0]).toEqual(chain[0]?.[0]);
    expect(chain[2]?.[1]).toEqual(chain[3]?.[0]);
    for (const j of [0, 1, 2]) {
      expect(chain[3]?.[1].center[j]).toBeCloseTo(chain[1]?.[1].center[j] ?? NaN, 8);
      expect(chain[3]?.[1].forward[j]).toBeCloseTo(chain[1]?.[1].forward[j] ?? NaN, 8);
    }
  });
  it("accepts non-stock gauge and paint changes but rejects a different inner gap at equal width", () => {
    const source = {
      length: 13.4,
      gauge: 0.97,
      bank: 2.3,
      bend: -24,
      rise: 0.67,
      sleeper: "steel",
    } as const;
    const a = railPorts(source),
      end = at(a, "main.end");
    const land = { origin: end.center, heading: -24 };
    const next = { ...source, bend: 7, bodyColor: 0x446688 };
    const b = railPorts(next, land);
    expect(checkJoin(end, at(b, "main.start")).ok).toBe(true);
    expect(checkJoin(at(a, "main.end.deck"), at(b, "main.start.deck")).ok).toBe(true);
    const wrong = { ...next, gauge: 1.07, overhang: 0.37 };
    expect(railSection(wrong).width).toBeCloseTo(end.width, 9);
    expect(checkJoin(end, at(railPorts(wrong, land), "main.start")).ok).toBe(false);
    expect(checkJoin(end, at(railPorts({ ...next, bank: 2.4 }, land), "main.start")).ok).toBe(
      false,
    );
  });
  it("rejects ambiguous, folding and incompatible requests rather than falling back to examples", () => {
    expect(() => planRail({ gauge: 1.23456 })).toThrow();
    expect(() => planRail({ layout: "turnout", angle: 0 })).toThrow();
    expect(() => planRail({ layout: "turnout", bend: 12 })).toThrow();
    expect(() => planRail({ layout: "crossover", spacing: 1 })).toThrow();
    expect(() => planRail({ layout: "diamond", angle: 6 })).toThrow();
    expect(() => planRail({ length: 4, bend: 150 })).toThrow();
    expect(() => planRail({ sleeperWidth: 0.55, pitch: 0.33 })).toThrow();
    expect(() => planRail({ infill: 4, rise: 1 })).toThrow();
    expect(() => planRail({ rise: 8, length: 5 })).toThrow();
  });
});
