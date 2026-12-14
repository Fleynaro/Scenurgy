import { expect, it, vi } from "vitest";
import { prepareCapabilityOffers } from "@scenurgy/generation";
import type { CapabilityOffer, CapabilityProvider, CapabilityReply } from "@scenurgy/generation";

// Here a scalar is an opaque measured value: collecting candidates must neither compare
// these measurements with a threshold nor promote a provider's estimate to a fact.
type Port = CapabilityProvider<{ readonly revision: number }, number>;
const capability = "base:Access";
const context = Object.freeze({ revision: 12 });

/** @param id - Provider provenance. @param prepare - Bounded enumeration. @param keys - Advertised operations. @returns Test port. */
function port(id: string, prepare: Port["prepare"], keys: readonly string[] = [capability]): Port {
  return { id, capabilities: keys, prepare };
}

/** @param ids - Ordered candidate keys, including duplicate IDs in deliberately faulty fixtures. @returns Finite enumerator. */
function batch(...ids: string[]): CapabilityReply<number> {
  return { kind: "Offers", offers: ids.map((id) => ({ id, value: id.length })) };
}

it("joins overlapping capabilities without depending on provider, offer order or unrelated registrations", () => {
  const visited: string[] = [];
  const unrelated = vi.fn(() => batch("never"));
  const source = Object.freeze([
    { id: "z1", value: 0 },
    { id: "A1", value: 17 },
  ]);
  const first = port("b", (snapshot, key, signal, remaining) => {
    // Both providers must see the same immutable scope, not a previous provider's result.
    expect(snapshot).toBe(context);
    expect(key).toBe(capability);
    expect(signal).toBeUndefined();
    expect(remaining).toBe(2);
    visited.push("b");
    return { kind: "Offers", offers: source };
  });
  const second = port(
    "a",
    () => {
      visited.push("a");
      return batch("Z0");
    },
    ["base:Other", capability],
  );
  const third = port("x", unrelated, ["base:Other"]);
  const budget = { maxProviders: 3, maxOffers: 3 };
  const result = prepareCapabilityOffers({
    capability,
    context,
    providers: [first, third, second],
    budget,
  });
  // Sort opaque IDs by UTF-16 order, not by locale, numeric value, or implementation priority.
  expect(visited).toEqual(["a", "b"]);
  expect(result).toEqual({
    complete: true,
    issues: [],
    offers: [
      { id: "A1", providerId: "b", value: 17 },
      { id: "Z0", providerId: "a", value: 2 },
      { id: "z1", providerId: "b", value: 0 },
    ],
  });
  const reversed = port("b", () => ({ kind: "Offers", offers: [...source].reverse() }));
  expect(
    prepareCapabilityOffers({ capability, context, providers: [second, reversed, third], budget }),
  ).toEqual(result);
  expect(unrelated).not.toHaveBeenCalled();
  expect(source.map((offer) => offer.id)).toEqual(["z1", "A1"]); // Do not sort provider buffers in place.
});

it("distinguishes a closed empty provider projection from an uninstalled capability", () => {
  const wrong = port("n", () => batch("n1"), ["other:Capability"]);
  for (const providers of [[], [wrong]]) {
    expect(prepareCapabilityOffers({ capability, context, providers })).toEqual({
      complete: false,
      offers: [],
      issues: [{ kind: "Unsupported" }],
    });
  }
  // An empty exhaustive batch is meaningful solely for the admitted operation at this projection.
  const empty = port("e", () => batch());
  expect(
    prepareCapabilityOffers({
      capability,
      context,
      providers: [wrong, empty],
      budget: { maxOffers: 0, maxProviders: 2 },
    }),
  ).toEqual({ complete: true, offers: [], issues: [] });
});

it("preserves independent and partially-known positives without closing a refused scope", () => {
  const blocked = port("a", () => ({
    kind: "Unknown",
    reason: "MissingBorderSample",
    offers: [{ id: "e0", value: 8 }],
  }));
  const crashed = port("b", () => {
    throw new Error("raw transport detail");
  });
  const known = port("c", () => batch("e1"));
  const providers = [known, crashed, blocked];
  expect(prepareCapabilityOffers({ capability, context, providers })).toEqual({
    complete: false,
    issues: [
      { kind: "ProviderUnknown", providerId: "a", reason: "MissingBorderSample" },
      { kind: "ProviderError", providerId: "b" },
    ],
    offers: [
      { id: "e0", providerId: "a", value: 8 },
      { id: "e1", providerId: "c", value: 2 },
    ],
  });
  const refusal = port("r", () => ({ kind: "Unknown", reason: "x".repeat(257) }));
  expect(prepareCapabilityOffers({ capability, context, providers: [refusal] })).toEqual({
    complete: false,
    offers: [],
    issues: [{ kind: "ProviderUnknown", providerId: "r", reason: "Unspecified" }],
  });
});

it("discards the entire ambiguous prefix on overlapping IDs instead of first/last-writer-wins", () => {
  const a = port("a", () => batch("unique", "shared"));
  const b = port("b", () => batch("shared"));
  const expected = { complete: false, offers: [], issues: [{ kind: "DuplicateOffer" }] };
  for (const providers of [
    [a, b],
    [b, a],
    [port("same", () => batch("unique", "shared", "shared"))],
  ]) {
    expect(prepareCapabilityOffers({ capability, context, providers })).toEqual(expected);
  }
  // Registry identity must be checked before execution, including if the duplicate declared a different key.
  const spy = vi.fn(() => batch());
  expect(
    prepareCapabilityOffers({
      capability,
      context,
      providers: [port("x", spy), port("x", spy, ["other"])],
    }),
  ).toEqual({ complete: false, offers: [], issues: [{ kind: "DuplicateProvider" }] });
  expect(spy).not.toHaveBeenCalled();
});

it("charges all provider declarations and each batch before reading its rows", () => {
  const spy = vi.fn(() => batch("a"));
  const providers = [port("p", spy), port("q", spy, ["other"])];
  expect(
    prepareCapabilityOffers({
      capability,
      context,
      providers,
      budget: { maxProviders: 1, maxOffers: 5 },
    }),
  ).toEqual({
    complete: false,
    offers: [],
    issues: [{ kind: "BudgetExceeded", limit: "Providers" }],
  });
  expect(
    prepareCapabilityOffers({
      capability,
      context,
      providers: [
        port(
          "p",
          spy,
          Array.from({ length: 129 }, () => capability),
        ),
      ],
    }),
  ).toEqual({
    complete: false,
    offers: [],
    issues: [{ kind: "BudgetExceeded", limit: "Capabilities" }],
  });
  expect(spy).not.toHaveBeenCalled();
  // With exactly one slot already occupied, the next batch cannot fit. Inspecting its first row
  // would cause this getter to throw, so the test detects both partial acceptance and unbounded iteration.
  const unread: CapabilityOffer<number>[] = [{ id: "should-not-be-read", value: 0 }];
  Object.defineProperty(unread, 0, {
    get() {
      throw new Error("Must reject the whole batch from length");
    },
  });
  expect(
    prepareCapabilityOffers({
      capability,
      context,
      providers: [port("a", spy), port("b", () => ({ kind: "Offers", offers: unread }))],
      budget: { maxProviders: 2, maxOffers: 1 },
    }),
  ).toEqual({ complete: false, offers: [], issues: [{ kind: "BudgetExceeded", limit: "Offers" }] });
  for (const limit of [-1, 0.5, Infinity, NaN]) {
    expect(() =>
      prepareCapabilityOffers({
        capability,
        context,
        providers,
        budget: { maxProviders: limit, maxOffers: 1 },
      }),
    ).toThrow(RangeError);
  }
});

it("rejects malformed installation or offer IDs and never leaks an already collected alternative", () => {
  const spy = vi.fn(() => batch("ok"));
  for (const providers of [
    [port("", spy)],
    [port("p", spy, [" "])],
    [port("q", () => batch("ok", "x".repeat(257)))],
  ]) {
    expect(prepareCapabilityOffers({ capability, context, providers })).toEqual({
      complete: false,
      offers: [],
      issues: [{ kind: "InvalidIdentity" }],
    });
  }
  expect(prepareCapabilityOffers({ capability: "", context, providers: [port("p", spy)] })).toEqual(
    {
      complete: false,
      offers: [],
      issues: [{ kind: "InvalidIdentity" }],
    },
  );
  expect(spy).not.toHaveBeenCalled();
  // A buggy JS/native port might return an invalid tag despite its TypeScript declaration.
  const reply = { kind: "Offers" as const, offers: [] };
  Object.defineProperty(reply, "kind", { value: "Invalid" });
  expect(
    prepareCapabilityOffers({ capability, context, providers: [port("p", () => reply)] }),
  ).toEqual({
    complete: false,
    offers: [],
    issues: [{ kind: "ProviderError", providerId: "p" }],
  });
});

it("drops stale witnesses and never calls a later provider when aborted before or during preparation", () => {
  const late = vi.fn(() => batch("late"));
  const finished = vi.fn();
  const invalidated = new AbortController();
  invalidated.abort();
  const cancelled = { complete: false, offers: [], issues: [{ kind: "Cancelled" }] };
  expect(
    prepareCapabilityOffers({
      capability,
      context,
      providers: [port("late", late)],
      signal: invalidated.signal,
    }),
  ).toEqual(cancelled);
  for (const throws of [false, true]) {
    const active = new AbortController();
    const stop = port("a", (_context, _capability, signal) => {
      expect(signal).toBe(active.signal);
      active.abort();
      if (throws) throw new Error("Stopped while preparing");
      return batch("already-stale");
    });
    expect(
      prepareCapabilityOffers({
        capability,
        context,
        providers: [port("z", late), stop],
        signal: active.signal,
        observe: () => ({ finish: finished }),
      }),
    ).toEqual(cancelled);
  }
  expect(late).not.toHaveBeenCalled();
  expect(finished).toHaveBeenCalledTimes(2);
  expect(finished).toHaveBeenCalledWith(
    "cancelled",
    "Cancelled",
    expect.objectContaining({ "scenurgy.specialists.offers": 0 }),
  );
});

it("ends one aggregate observation and isolates exporter failures from measured evidence", () => {
  const complete = { capability, context, providers: [port("p", () => batch("v"))] };
  const result = prepareCapabilityOffers(complete);
  const finish = vi.fn(() => {
    throw new Error("export failed");
  });
  expect(prepareCapabilityOffers({ ...complete, observe: () => ({ finish }) })).toEqual(result);
  expect(finish).toHaveBeenCalledExactlyOnceWith("ok", "Complete", {
    "scenurgy.specialists.providers": 1,
    "scenurgy.specialists.offers": 1,
    "scenurgy.specialists.issues": 0,
  });
  // Opening the observation is no more authoritative than closing it.
  expect(
    prepareCapabilityOffers({
      ...complete,
      observe: () => {
        throw new Error("No sink");
      },
    }),
  ).toEqual(result);
});

it("reprepares evidence for every attempt, even when a scoped projection has the same identity", () => {
  // Neither a capability name nor JS object identity is a dependency fingerprint. A new
  // attempt always executes its read, and a newer revision does not inherit an older witness.
  const measured = vi.fn(
    (scope: { readonly revision: number }): CapabilityReply<number> => ({
      kind: "Offers",
      offers: [{ id: "stable-alternative", value: scope.revision }],
    }),
  );
  const providers = [port("measure", measured)];
  const projection = { capability, context, providers };
  for (const attempt of [projection, projection, { ...projection, context: { revision: 13 } }]) {
    const domain = prepareCapabilityOffers(attempt);
    expect(domain.offers.map((offer) => offer.value)).toEqual([attempt.context.revision]);
  }
  expect(measured).toHaveBeenCalledTimes(3);
});
