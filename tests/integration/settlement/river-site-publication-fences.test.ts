import { canonicalJson, parseDurableId } from "@scenurgy/contracts";
import { describe, expect, it, vi } from "vitest";
import type { SiteMeasures } from "../../../apps/world-host/compatibility/river-site/river-site-generation";
import type { PlanarReservation, Proposal } from "@scenurgy/world";
import { installedRiverSite } from "../../../apps/world-host/compatibility/river-site/river-site-design";
import { riverSiteDraft, riverSiteGeneration } from "../../../apps/world-host/compatibility/river-site/river-site-generation";
import {
  mutateFirstProposal,
  openPublicationFixture,
  publishedPrefix,
  staticPublicationCases,
} from "../generation/publication-fence-fixture";
import type { StaticEditionFixture } from "../generation/publication-fence-fixture";
import {
  changeVerifierMesh,
  eraseParcelTriangle,
  severChannelDepth,
  sinkRoadShoulder,
} from "./river-site-proof-fixture";

const edition = {
  catalog: async () => (await installedRiverSite()).catalog,
  draft: riverSiteDraft,
  open: riverSiteGeneration,
  seed: 41017,
  roles: 4,
} satisfies StaticEditionFixture;

/** @param value - A real digest from the production proposal.
 * @returns Another SHA-256-shaped string, so syntax validation alone cannot catch substitution. */
function otherDigest(value: string): string {
  return (value[0] === "0" ? "1" : "0") + value.slice(1);
}

/** @param edit - Change evidence on the real reservation without minting a new owner or role.
 * @returns Fault injection before the genuine writer's decoder, projection and verifier. */
function editClaim(
  edit: (claim: PlanarReservation) => PlanarReservation,
): (p: Proposal) => Proposal {
  return (p) => {
    const claims = p.events.filter((e) => e.kind === "Reservation.Claim");
    expect(claims).toHaveLength(1);
    return {
      ...p,
      events: p.events.map((event) =>
        event.kind === "Reservation.Claim"
          ? { ...event, reservation: edit(event.reservation) }
          : event,
      ),
    };
  };
}

// These mutations deliberately distinguish the writer's existing generic authority rules from
// the joint specialist's obligations. Some tainted deltas are legal World data and must reach the
// independent verifier, not fail for an unrelated syntax error or fabricated unknown entity.
const corrupted: readonly {
  name: string;
  mutate: (p: Proposal) => Proposal;
  code: "InvalidProposal" | "Unauthorized";
  reachesVerifier: boolean;
}[] = [
  {
    name: "swaps two live roles",
    code: "InvalidProposal",
    reachesVerifier: true,
    mutate: (p) => {
      const { road, plot } = p.bindings;
      if (!road || !plot || road === plot)
        throw new Error("Expected distinct road and plot to swap");
      return { ...p, bindings: { ...p.bindings, road: plot, plot: road } };
    },
  },
  {
    name: "removes an actual required edge",
    code: "InvalidProposal",
    reachesVerifier: true,
    mutate: (p) => {
      const edge = p.events.find((e) => e.kind === "Relation.Add");
      if (!edge) throw new Error("Expected an actual joint geometry relation");
      return { ...p, events: p.events.filter((e) => e !== edge) };
    },
  },
  {
    name: "substitutes another well-shaped geometry witness",
    code: "InvalidProposal",
    reachesVerifier: true,
    mutate: editClaim((c) => ({ ...c, witness: otherDigest(c.witness) })),
  },
  {
    name: "shrinks the allowed footprint by one millimetre",
    code: "InvalidProposal",
    reachesVerifier: true,
    // This is a strictly contained claim, so passing the authority rectangle is not evidence that
    // the published footprint still matches the parcel whose support and setbacks were verified.
    mutate: editClaim((c) => ({
      ...c,
      bounds: {
        ...c.bounds,
        max: [(Math.round(c.bounds.max[0] * 1000) - 1) / 1000, c.bounds.max[1]],
      },
    })),
  },
  {
    name: "reuses a witness under the wrong catalog",
    code: "InvalidProposal",
    reachesVerifier: false,
    mutate: editClaim((c) => ({ ...c, catalog: otherDigest(c.catalog) })),
  },
  {
    name: "puts the checked footprint in a different frame",
    code: "Unauthorized",
    reachesVerifier: false,
    mutate: editClaim((c) => ({ ...c, frame: parseDurableId("review:other-frame", "") })),
  },
];

describe("four-role World.Generate: independent publication fault schedules", () => {
  staticPublicationCases(edition);

  it.each(corrupted)(
    "$name: leaves every role and both journal prefixes untouched",
    async ({ mutate, reachesVerifier, code }) => {
      const { journal, run, draft } = await openPublicationFixture(edition);
      const before = publishedPrefix(journal),
        signal = new AbortController().signal;
      const hook = mutateFirstProposal(journal, mutate);
      try {
        await expect(run.handle(draft, signal)).rejects.toMatchObject({ code });
        expect(hook.checked()).toBe(Number(reachesVerifier));
        expect(publishedPrefix(journal)).toEqual(before);
        // Check the live projection as well as receipts: a buggy non-atomic implementation could
        // have written entities to an index before failing to append the event batch.
        for (const role of draft.entities)
          expect(journal.read().byType(role.type, undefined, 1)).toEqual([]);
      } finally {
        hook.restore();
      }
    },
  );

  it.each([
    { name: "missing support under the accepted parcel", corrupt: eraseParcelTriangle },
    { name: "a hollow shoulder with unchanged centreline and parcel", corrupt: sinkRoadShoulder },
    { name: "a dry sill inside the proposed continuously wet channel", corrupt: severChannelDepth },
  ])("does not publish $name even under the authentic sampler pin", async ({ corrupt }) => {
    const { journal, run, draft } = await openPublicationFixture(edition);
    const before = publishedPrefix(journal),
      hook = changeVerifierMesh(journal, corrupt);
    try {
      await expect(run.handle(draft, new AbortController().signal)).rejects.toMatchObject({
        code: "InvalidProposal",
      });
      // This must fail after an honest plan due to readback of real geometry, not because our
      // draft, pin or writer grant was invalid. Unaffected indexed nodes are not a support proof.
      expect(hook.count()).toBeGreaterThan(0);
      expect(publishedPrefix(journal)).toEqual(before);
    } finally {
      hook.restore();
    }
  });

  it("does not mistake holes in a structured-cloned specialist batch for complete evidence", async () => {
    const { journal, draft } = await openPublicationFixture(edition);
    const before = publishedPrefix(journal),
      signal = new AbortController().signal;
    // A correctly typed JS array can still have uninitialized slots. structuredClone preserves the
    // missing entries across workers; `Array.find(p => p.key)` would throw instead of classifying them.
    const missing = Array<SiteMeasures["placements"][number]>(2);
    const run = await riverSiteGeneration(journal, {
      survey: () =>
        Promise.resolve(
          structuredClone({ groundPin: "0".repeat(64), reliefM: 10, placements: missing }),
        ),
    });
    expect(await run.handle(draft, signal)).toEqual({
      kind: "Unresolved",
      reason: "IncompleteContext",
    });
    expect(publishedPrefix(journal)).toEqual(before);
  });

  it("refuses foreign frame, dimensional units and stale catalog at the common gateway", async () => {
    const { journal, run, draft } = await openPublicationFixture(edition);
    const before = publishedPrefix(journal),
      begin = vi.spyOn(journal, "begin");
    try {
      // These bad inputs have *valid syntax*. A missing error pointer or a call into planning
      // would indicate a capability/coordinate mistake had crossed public admission.
      for (const [input, path] of [
        [{ ...draft, scope: { ...draft.scope, frame: "review:other-frame" } }, "/scope/frame"],
        [{ ...draft, scope: { ...draft.scope, unit: "s" } }, "/scope/unit"],
        [{ ...draft, catalog: otherDigest(draft.catalog) }, "/catalog"],
      ] as const) {
        await expect(
          run.handle(canonicalJson(input), new AbortController().signal),
        ).rejects.toMatchObject({ code: "InvalidRequirement", path });
      }
      expect(begin).not.toHaveBeenCalled();
      expect(publishedPrefix(journal)).toEqual(before);
    } finally {
      begin.mockRestore();
    }
  });
});
