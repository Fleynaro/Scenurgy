import { expect, it } from "vitest";
import { defaultSiteStock, preservesSite, solveSite, verifySite } from "@scenurgy/settlement-pack";
import type { SiteItem, SiteRequest } from "@scenurgy/settlement-pack";

const style = { hue: 137, richness: 0.53, period: 0.65 };
function stock(id: string, form: string, x: number, z: number): SiteItem {
  return {
    id,
    form,
    pin: [x, z],
    width: 1,
    depth: 1,
    support: "land",
    entrance: false,
    style,
    floors: 1,
  };
}
it.each([3, 17, 71, 139])(
  "adds a different orientation on an observed field with fixed identities and foreign reservations, seed %i",
  (seed) => {
    const initial: SiteRequest = {
      size: 12,
      cellSize: 2,
      seed,
      style,
      relief: 0,
      vegetation: 0,
      rivers: 0,
      lakes: 0,
      samples: [{ at: [1, 1], layer: "rock", value: 0.9 }],
      links: [],
      items: [stock("marker", "lamp", 4, 6), stock("rocky", "rock", 8, 2)],
    };
    const first = solveSite(initial);
    if (first.kind !== "Witness") throw Error(first.detail);
    const frozen = structuredClone(first.plan);
    const added = stock("weather", "lamp", 7, 5);
    const joined = {
      ...initial,
      items: [...initial.items, added],
      links: [{ kind: "near" as const, from: "weather", to: "marker", distance: 4 }],
    };
    const free = { plan: first.plan, blocked: [0, 2, 16] };
    const result = solveSite(joined, { observation: free });
    if (result.kind !== "Witness") throw Error(result.detail);
    expect(first.plan).toEqual(frozen);
    expect(verifySite(joined, result.plan)).toBe(true);
    expect(preservesSite(joined, result.plan, free, defaultSiteStock)).toBe(true);
    expect(result.plan.tiles).toEqual(first.plan.tiles);
    expect(result.plan.placed.filter((p) => p.id !== added.id)).toEqual(first.plan.placed);
    const occupied = { ...free, blocked: [5 * 12 + 7] };
    expect(solveSite(joined, { observation: occupied }).kind).toBe("Unresolved");
    expect(preservesSite(joined, result.plan, occupied, defaultSiteStock)).toBe(false);
    const changed = {
      ...result.plan,
      placed: result.plan.placed.map((p) =>
        p.id === "marker" ? { ...p, turn: ((p.turn + 1) % 4) as typeof p.turn } : p,
      ),
    };
    expect(preservesSite(joined, changed, free, defaultSiteStock)).toBe(false);
  },
);
