import { expect, it } from "vitest";
import { Catalog } from "@scenurgy/contracts";
import type { CatalogPack } from "@scenurgy/contracts";
import {
  discoverProviderAlternatives,
  projectProviderAlternatives,
  searchProviderAlternatives,
} from "@scenurgy/solver";
import type { ProviderTrial } from "@scenurgy/solver";

const scope = { setting: "base:coast" };
const base: CatalogPack = {
  namespace: "base",
  version: "1.0.0",
  digest: "a".repeat(64),
  symbols: [
    { id: scope.setting, kind: "setting", label: "Coast" },
    { id: "base:space", kind: "setting", label: "Space" },
    { id: "base:Passage", kind: "type", label: "Passage" },
    { id: "base:Vehicle", kind: "type", label: "Vehicle" },
    { id: "base:Bridge", kind: "type", label: "Bridge", parents: ["base:Passage"] },
    { id: "base:Stair", kind: "type", label: "Stair", parents: ["base:Passage"] },
    { id: "base:bridge", kind: "provider", label: "Bridge builder", outputs: ["base:Bridge"] },
  ],
};
const extension: CatalogPack = {
  namespace: "extra",
  version: "2.0.0",
  digest: "b".repeat(64),
  symbols: [
    { id: "extra:Ramp", kind: "type", label: "Ramp", parents: ["base:Passage"] },
    {
      id: "extra:Lift",
      kind: "type",
      label: "Lift",
      settings: ["base:space"],
      parents: ["base:Passage"],
    },
    {
      id: "extra:factory",
      kind: "provider",
      label: "Alternative structures",
      outputs: ["extra:Ramp", "base:Bridge", "base:Vehicle", "extra:Lift"],
    },
    {
      id: "extra:spaceOnly",
      kind: "provider",
      label: "Orbital stairs",
      outputs: ["base:Stair"],
      settings: ["base:space"],
    },
  ],
};

/** @param role - Variable key. @param provider - Implementation in this synthetic finite model.
 * @returns One joint-search input. The catalog-specific checks above use real scoped manifests. */
const offer = (role: string, provider: string) => ({ role, provider, type: "base:Bridge" });
const domains = [
  [offer("b", "two"), offer("b", "one")],
  [offer("a", "two"), offer("a", "one")],
];
const signal = new AbortController().signal;
const rejected = { kind: "Unresolved", reason: "RejectedAssignment" } as const;

it("enumerates only eligible concrete outputs, preserves implementation pins and charges exact discovery bounds", async () => {
  const catalog = await Catalog.open([base, extension], [extension, base]);
  const bridge = { type: "base:Bridge", provider: "base:bridge", packageDigest: base.digest };
  const other = { type: "base:Bridge", provider: "extra:factory", packageDigest: extension.digest };
  const ramp = { ...other, type: "extra:Ramp" };
  expect(discoverProviderAlternatives(catalog, scope, "base:Passage", 3)).toEqual([
    bridge,
    other,
    ramp,
  ]);
  expect(catalog.providersForType("base:Passage", scope).map((row) => row.id)).toEqual([
    bridge.provider,
    other.provider,
  ]);
  expect(discoverProviderAlternatives(catalog, scope, "base:Passage", 2)).toBe("BudgetExceeded");
  expect(discoverProviderAlternatives(catalog, scope, "base:Bridge", 2)).toEqual([bridge, other]);
  expect(discoverProviderAlternatives(catalog, scope, "base:Bridge", 1, "extra:factory")).toEqual([
    other,
  ]);
  expect(discoverProviderAlternatives(catalog, scope, "base:Stair", 0)).toBe("Unsupported");
  expect(discoverProviderAlternatives(catalog, scope, "base:Passage", 0, "nonexistent:pin")).toBe(
    "Unsupported",
  );
});

it("charges rejected rows without spending candidate slots and preserves an unsupported alternative", async () => {
  const catalog = await Catalog.open([base, extension], [base, extension]);
  let inspections = 0;
  const budget = { maxOffers: 1, maxInspected: 3, debit: () => inspections++ };
  const projected = projectProviderAlternatives(catalog, scope, "base:Passage", budget, (offer) =>
    offer.type === "extra:Ramp"
      ? { cost: 1, type: "base:Vehicle", packageDigest: "0".repeat(64) }
      : offer.provider === "base:bridge"
        ? "RejectedAssignment"
        : "Unsupported",
  );
  expect(projected).toEqual({
    kind: "Ready",
    gap: "Unsupported",
    offers: [
      { type: "extra:Ramp", provider: "extra:factory", packageDigest: extension.digest, cost: 1 },
    ],
  });
  expect(inspections).toBe(3);
  inspections = 0;
  expect(
    projectProviderAlternatives(
      catalog,
      scope,
      "base:Passage",
      { ...budget, maxInspected: 2 },
      () => "RejectedAssignment",
    ),
  ).toEqual({ kind: "Unresolved", reason: "BudgetExceeded" });
  expect(inspections).toBe(2);
  // The exact output, its use and both pins remain intersected. Inactive rows stay hidden
  // even when a caller can address that output by a canonical key.
  expect(
    projectProviderAlternatives(
      catalog,
      scope,
      "base:Passage",
      { ...budget, output: "extra:Ramp", maxInspected: 1 },
      () => ({}),
    ),
  ).toEqual({
    kind: "Ready",
    offers: [{ type: "extra:Ramp", provider: "extra:factory", packageDigest: extension.digest }],
  });
  for (const output of ["extra:Lift", "base:Vehicle", "extra:unregistered"])
    expect(
      projectProviderAlternatives(
        catalog,
        scope,
        "base:Passage",
        { ...budget, output },
        () => ({}),
      ),
    ).toEqual({ kind: "Unresolved", reason: "Unsupported" });
  expect(
    projectProviderAlternatives(
      catalog,
      scope,
      "base:Passage",
      { ...budget, maxInspected: 3 },
      () => "RejectedAssignment",
    ),
  ).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(
    projectProviderAlternatives(catalog, scope, "base:Passage", budget, () => "IncompleteContext"),
  ).toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
});

it("compares all 16 feasible subsets of a two-role product with a closed oracle after reversing role and offer order", async () => {
  const oracle = ["one/one", "one/two", "two/one", "two/two"];
  for (let mask = 0; mask < 16; mask++) {
    const valid = oracle.filter((_, i) => (mask & (1 << i)) !== 0);
    const expected = valid[0];
    for (const choices of [domains, [...domains].reverse().map((rows) => [...rows].reverse())]) {
      const visited: string[] = [];
      const actual = await searchProviderAlternatives(choices, 4, signal, (rows) => {
        const key = rows.map((row) => row.provider).join("/");
        visited.push(key);
        return Promise.resolve(valid.includes(key) ? { kind: "Witness", value: key } : rejected);
      });
      expect(visited).toEqual(
        expected === undefined ? oracle : oracle.slice(0, oracle.indexOf(expected) + 1),
      );
      expect(actual).toEqual(
        expected === undefined ? rejected : { kind: "Witness", value: expected },
      );
    }
  }
});

it("preserves evidence gaps and distinguishes exact branch rejection, budget exhaustion, staleness and missing offers", async () => {
  const inputs = domains.slice(0, 1);
  const feedback = (reason: Extract<ProviderTrial<never>, { kind: "Unresolved" }>["reason"]) =>
    searchProviderAlternatives(inputs, 2, signal, (rows) =>
      Promise.resolve(rows[0]?.provider === "one" ? { kind: "Unresolved", reason } : rejected),
    );
  expect(await feedback("IncompleteContext")).toEqual({
    kind: "Unresolved",
    reason: "IncompleteContext",
  });
  expect(await feedback("SearchExhausted")).toEqual({
    kind: "Unresolved",
    reason: "SearchExhausted",
  });
  expect(await feedback("RejectedAssignment")).toEqual(rejected);
  let calls = 0;
  const refuse = () => {
    calls++;
    return Promise.resolve(rejected);
  };
  expect(await searchProviderAlternatives(inputs, 0, signal, refuse)).toEqual({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  expect(await searchProviderAlternatives([[]], 1, signal, refuse)).toEqual({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  expect(calls).toBe(0);
  expect(await searchProviderAlternatives(inputs, 1, signal, refuse)).toEqual({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  expect(calls).toBe(1);
  expect(
    await searchProviderAlternatives(inputs, 2, signal, () => {
      calls++;
      return Promise.resolve({ kind: "Unresolved", reason: "Stale" });
    }),
  ).toEqual({ kind: "Unresolved", reason: "Stale" });
  expect(calls).toBe(2);
  expect(
    await searchProviderAlternatives(inputs, 2, signal, (rows) =>
      Promise.resolve(
        rows[0]?.provider === "one"
          ? { kind: "Unresolved", reason: "IncompleteContext" }
          : { kind: "Witness", value: 17 },
      ),
    ),
  ).toEqual({ kind: "Witness", value: 17 });
});

it("discards a late witness when cancelled and refuses ambiguous alternative identities", async () => {
  const control = new AbortController();
  await expect(
    searchProviderAlternatives(domains, 4, control.signal, () => {
      control.abort();
      return Promise.resolve({ kind: "Witness", value: true });
    }),
  ).rejects.toMatchObject({ name: "AbortError" });
  await expect(
    searchProviderAlternatives([[offer("row", "a"), offer("row", "a")]], 2, signal, () =>
      Promise.resolve(rejected),
    ),
  ).rejects.toThrow("Ambiguous provider alternative");
});

it("spreads ranked alternatives across early roles without repeats, holes or changing stable ties", async () => {
  const choices = [2, 3, 5, 1, 2].map((n, i) =>
    Array.from({ length: n }, (_, k) => ({ ...offer("role" + String(i), String(k)), cost: n - k })),
  );
  const seen: string[] = [];
  const result = await searchProviderAlternatives(
    choices,
    60,
    signal,
    (rows) => {
      seen.push(rows.map((r) => r.provider).join(""));
      return Promise.resolve(rejected);
    },
    "spread",
  );
  expect(result).toEqual(rejected);
  expect(seen[0]).toBe("12401");
  expect(seen[1]?.[0]).toBe("0");
  expect(new Set(seen).size).toBe(60);
  const huge = Array.from({ length: 100 }, (_, i) =>
    ["a", "b"].map((p) => offer("role" + String(i), p)),
  );
  const visits: string[] = [];
  expect(
    await searchProviderAlternatives(
      huge,
      2,
      signal,
      (rows) => {
        visits.push(rows.map((r) => r.provider).join(""));
        return Promise.resolve(rejected);
      },
      "spread",
    ),
  ).toEqual({ kind: "Unresolved", reason: "BudgetExceeded" });
  expect(visits).toEqual(["a".repeat(100), "b".repeat(100)]);
});
it("rejects duplicated output keys even when a cheaper competitor sorts between them", async () => {
  const rows = [
    { ...offer("r", "a"), cost: 0 },
    { ...offer("r", "b"), cost: 1 },
    { ...offer("r", "a"), cost: 2 },
  ];
  await expect(
    searchProviderAlternatives([rows], 3, signal, () => Promise.resolve(rejected)),
  ).rejects.toThrow("Ambiguous");
  await expect(
    searchProviderAlternatives([[{ ...offer("r", "a"), cost: NaN }]], 1, signal, () =>
      Promise.resolve(rejected),
    ),
  ).rejects.toThrow("Ambiguous");
});

it("shares one provider identity across distinct projected domains but still refuses an exact duplicate", async () => {
  const role = offer("plot", "stock"),
    narrow = { ...role, variant: "centre.a" },
    broad = { ...role, variant: "centre.b" },
    visited: string[] = [];
  const found = await searchProviderAlternatives([[broad, narrow]], 2, signal, ([row]) => {
    if (!row) throw Error("Missing projected offer");
    visited.push(row.variant);
    return Promise.resolve(
      row.variant === broad.variant ? { kind: "Witness", value: row.provider } : rejected,
    );
  });
  expect(found).toEqual({ kind: "Witness", value: role.provider });
  expect(visited).toEqual([narrow.variant, broad.variant]);
  await expect(
    searchProviderAlternatives([[narrow, { ...narrow }]], 2, signal, () =>
      Promise.resolve(rejected),
    ),
  ).rejects.toThrow(/Ambiguous provider alternative/u);
});
