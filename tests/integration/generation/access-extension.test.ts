import {
  author,
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { GenerationDraft, PackPin } from "@scenurgy/contracts";
import type { GenerationDecision } from "@scenurgy/generation";
import {
  accessGoalIds,
  accessPolicyIds as p,
  materializeLevelPavement,
  verifyLevelPavement,
} from "@scenurgy/settlement-pack";
import { WorldJournal } from "@scenurgy/world";
import { describe, expect, it } from "vitest";
import {
  accessProviderArtifact,
  installAccessProviders,
  installedAccess,
  installedGoalAccess,
} from "@scenurgy/settlement-pack/specialists/access/catalog";
import type { AccessProviderLink } from "@scenurgy/settlement-pack/specialists/access/catalog";
import {
  accessDraft,
  accessLayoutCapability,
  restoreAccess,
} from "@scenurgy/settlement-pack/specialists/access/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  refuse,
  strip,
  admitMaterialBounds,
  inspectSite,
  levelBearing,
  spanClearance,
} from "@scenurgy/settlement-pack/specialists/access/geometry";

const signal = new AbortController().signal;
const type = "walkways:BeamPassage";
const beam: AccessProviderLink = {
  id: "walkways:beamProvider",
  design: "walkways:straightBeam",
  version: "walkways:supported-beam/v1",
  capabilities: [p.support, p.crossing],
  realize: (passage, survey, abort) => {
    // A plain 250 mm closed stone prism on dry end supports. Its variable run, material
    // and single-solid contact stream differ from the built-in 28 m timber-and-stone deck.
    const footprint = strip(passage, passage.minWidthMm);
    const site = inspectSite(passage, footprint, survey, abort);
    if (site.kind !== "Surveyed") return site;
    if (passage.endXmm - passage.startXmm < 2000) return refuse("Rejected", "ProviderDomain");
    const bearings = [
      strip(passage, passage.minWidthMm, passage.startXmm, passage.startXmm + 1000),
      strip(passage, passage.minWidthMm, passage.endXmm - 1000, passage.endXmm),
    ];
    const [first, second] = bearings.map((b) => levelBearing(site, b));
    if (typeof first !== "number" || first !== second) return refuse("Rejected", "LevelSupport");
    const at = { frame: passage.frame, footprint, groundMm: first, thicknessMm: 250 };
    const denied = spanClearance(site, footprint, first, first);
    if (denied) return denied;
    const mesh = materializeLevelPavement(at);
    if (!mesh || !verifyLevelPavement(at, mesh)) return refuse("Unknown", "MaterialOrContact");
    return admitMaterialBounds(mesh, passage, survey, {
      version: beam.version,
      footprint,
      bearings,
      waters: site.waters,
      groundMm: first,
      floorMm: first + at.thicknessMm,
      clearWidthMm: passage.minWidthMm,
    });
  },
};

/** @param dependency - Exact installed access vocabulary. @param link - Trusted physical implementation.
 * @returns Data-only catalog artifact, exact pin and separate executable link as an independent pack exports them. */
async function pack(dependency: PackPin, link = beam) {
  const manifest = {
    schemaVersion: 1,
    namespace: "walkways",
    version: "1.0.0",
    dependencies: [dependency],
    symbols: [
      { id: type, kind: "type", label: "Beam passage", parents: [p.passage] },
      { id: link.id, kind: "provider", label: "Straight beam provider", outputs: [type] },
      {
        id: link.design,
        kind: "design",
        label: "Straight stone beam",
        design: { type, edition: "v1", artifactDigest: await accessProviderArtifact(link) },
      },
    ],
  };
  return {
    pin: {
      namespace: manifest.namespace,
      version: manifest.version,
      digest: await canonicalHash(manifest),
    },
    bytes: new TextEncoder().encode(canonicalJson(manifest)),
    links: [link],
  };
}

/** @param catalog - Pinned metadata lock. @returns Independent, fresh World for each delivery. */
function genesis(catalog: string) {
  return {
    catalog,
    world: parseDurableId("test:extension", ""),
    timeline: parseDurableId("test:main", ""),
    seed: parseWorldSeed(41017),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
}

/** @param draft - Public access request. @param requirements - Optional concrete pin or type restriction.
 * @returns An ordinary director message, without selecting a worker or changing the terrain evidence. */
function narrow(draft: GenerationDraft, requirements: { design?: string; type?: string }) {
  return {
    ...draft,
    entities: draft.entities.map((e) => (e.type === p.passage ? { ...e, ...requirements } : e)),
  };
}

describe("independent registered passage capability", () => {
  it("discovers the independent 32 m beam from a role-free connection goal", async () => {
    const dependency = (await installedGoalAccess()).metadata.packPin("access");
    if (!dependency) throw Error("Missing access vocabulary");
    const edition = await installAccessProviders([await pack(dependency)], true);
    const entry = await installedWorldGeneration({}, [accessLayoutCapability(edition)]);
    const initial = genesis(edition.catalog);
    const journal = new WorldJournal(initial);
    const draft: GenerationDraft = {
      ...accessDraft(journal.head(), [2, -8, 30], [34, 16, 34]),
      entities: [],
      constraints: [author.require("request", accessGoalIds.connect)],
    };
    const result = await entry.handle(journal, draft, signal);
    expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
    const cold = WorldJournal.recover(initial, {
      head: journal.head(),
      batches: journal.batches(undefined, 4),
      receipts: journal.commandReceipts(undefined, 4),
    });
    const passage = await restoreAccess(cold, signal, edition);
    expect(passage).toMatchObject({
      design: beam.design,
      proof: { lengthMm: 32000, providerVersion: beam.version },
    });
    expect(passage?.mesh.collision.indices.length).toBeGreaterThan(0);
  });

  it("discovers a different realization for a 32 m water crossing and preserves narrower pins", async () => {
    const base = await installedAccess(),
      dependency = base.metadata.packPin("access");
    if (!dependency) throw Error("Missing base access vocabulary");
    const install = await installAccessProviders([await pack(dependency)]);
    const entry = await installedWorldGeneration({}, [accessLayoutCapability(install)]);
    expect(install.catalog).not.toBe(base.catalog);
    for (const restriction of [{}, { design: beam.design }, { type }]) {
      const initial = genesis(install.catalog),
        journal = new WorldJournal(initial);
      const draft = accessDraft(journal.head(), [2, -8, 30], [34, 16, 34]);
      expect(await entry.handle(journal, narrow(draft, restriction), signal)).toMatchObject({
        kind: "Committed",
        outcome: { bindings: { passage: beam.id } },
      });
      const cold = WorldJournal.recover(initial, {
        head: journal.head(),
        batches: journal.batches(undefined, 16),
        receipts: journal.commandReceipts(undefined, 16),
      });
      const checked = await restoreAccess(cold, signal, install);
      expect(checked).toMatchObject({
        design: beam.design,
        obligations: [p.crossing, p.support].sort(),
        proof: { providerVersion: beam.version, lengthMm: 32000, clearWidthMm: 3000 },
      });
      expect(
        checked &&
          verifyLevelPavement(
            {
              frame: checked.proof.frame,
              footprint: checked.proof.footprint,
              groundMm: checked.proof.groundMm,
              thicknessMm: 250,
            },
            checked.mesh,
          ),
      ).toBe(true);
      expect(await restoreAccess(cold, signal)).toBeUndefined();
    }
    const journal = new WorldJournal(genesis(install.catalog));
    const draft = accessDraft(journal.head(), [2, -8, 30], [34, 16, 34]);
    expect(
      await entry.handle(journal, narrow(draft, { design: "access:spanning-surface" }), signal),
    ).toEqual({
      kind: "Unresolved",
      reason: "RejectedAssignment",
    });
    expect(
      await entry.handle(
        journal,
        { ...narrow(draft, { design: "access:level-surface" }), commandId: "test:different-pin" },
        signal,
      ),
    ).toEqual({ kind: "Unresolved", reason: "Unsupported" });
    expect(journal.head().revision).toBe(0);
    expect(journal.batches(undefined, 16)).toEqual([]);
  });

  it("rejects a damaged contact stream independently of the claimed proof and manifest", async () => {
    const dependency = (await installedAccess()).metadata.packPin("access");
    if (!dependency) throw Error("Missing base access vocabulary");
    const faulty = {
      ...beam,
      realize: (...args: Parameters<typeof beam.realize>) => {
        const v = beam.realize(...args);
        // Keep every vertex, triangle, bounding box and authored claim. Reversed winding
        // removes upward contact from the walking floor while leaving the rendered prism intact.
        if (v.kind === "Verified") v.mesh.collision.indices.reverse();
        return v;
      },
    };
    const packed = await pack(dependency, faulty);
    const install = await installAccessProviders([packed]);
    const entry = await installedWorldGeneration({}, [accessLayoutCapability(install)]);
    const journal = new WorldJournal(genesis(install.catalog));
    expect(
      await entry.handle(
        journal,
        narrow(accessDraft(journal.head(), [2, -8, 30], [34, 16, 34]), { design: beam.design }),
        signal,
      ),
    ).toEqual({ kind: "Unresolved", reason: "IncompleteContext" });
    expect(journal.commandReceipts(undefined, 16)).toEqual([]);
    expect(journal.head().revision).toBe(0);
    // Link metadata, the content digest, namespace and edition participate in installation separately.
    await expect(
      installAccessProviders([{ ...packed, links: [{ ...faulty, version: "walkways:wrong/v2" }] }]),
    ).rejects.toMatchObject({ code: "InvalidAsset" });
  });

  it.each([
    ["Unknown", "IncompleteContext"],
    ["Rejected", "RejectedAssignment"],
    ["BudgetExceeded", "BudgetExceeded"],
  ] as const)(
    "keeps old reservations when a new exact supplier returns %s only at F11",
    async (physical, reason) => {
      const dependency = (await installedGoalAccess()).metadata.packPin("access");
      if (!dependency) throw Error("Missing base access vocabulary");
      let blockRecheck = false,
        inject = false,
        refused = 0;
      const independent: AccessProviderLink = {
        ...beam,
        realize: (passage, ...args) => {
          // The retained wet passage and its readback stay available. Only the
          // new disjoint reach loses the independently read service at F11.
          if (blockRecheck && passage.startXmm === 30000) {
            refused++;
            return refuse(physical, "ProviderDomain");
          }
          return beam.realize(passage, ...args);
        },
      };
      const bytes = await pack(dependency, independent);
      const edition = await installAccessProviders([bytes], true);
      const history: GenerationDecision[] = [];
      const entry = await installedWorldGeneration(
        {
          trace(event) {
            history.push(event);
            if (
              inject &&
              event.specialist === "settlement:access" &&
              event.phase === "specialist" &&
              event.outcome === "accepted"
            ) {
              blockRecheck = true;
            }
          },
        },
        [accessLayoutCapability(edition)],
      );
      const root = genesis(edition.catalog),
        journal = new WorldJournal(root);
      const first = await entry.handle(
        journal,
        narrow(accessDraft(journal.head(), [2, -8, 30], [30, 16, 34]), {
          design: "access:spanning-surface",
        }),
        signal,
      );
      if (
        first.kind !== "Committed" ||
        !first.outcome.bindings.area ||
        !first.outcome.bindings.passage
      )
        throw Error("Expected an independently verified retained bridge");
      const area = first.outcome.bindings.area,
        old = first.outcome.bindings.passage,
        before = journal.snapshot(),
        checkpoint = journal.captureRootCheckpoint();
      const reservation = checkpoint.batches[0]?.events.find((e) => e.kind === "Reservation.Claim");
      if (!reservation) throw Error("Missing retained occupancy");
      const extension = {
        ...accessDraft(journal.head(), [30, -8, 30], [56, 16, 34]),
        commandId: "test:broaden-survey",
        expectedRevision: 1,
        entities: [
          { id: "yard", type: p.area, reuse: "existing-only", worldRef: area },
          { id: "walk", type, reuse: "new", design: beam.design },
        ],
      };
      history.length = 0;
      inject = true;
      expect(await entry.handle(journal, extension, signal)).toEqual({
        kind: "Unresolved",
        reason,
      });
      expect(refused).toBe(1);
      expect(history).toContainEqual(
        expect.objectContaining({
          phase: "verification",
          outcome: reason === "RejectedAssignment" ? "rejected" : "unresolved",
          reason,
        }),
      );
      expect(journal.head()).toBe(before.head);
      expect(journal.read()).toBe(before.view);
      expect(journal.read().reservation(reservation.reservation.id)).toBe(
        before.view.reservation(reservation.reservation.id),
      );
      expect(journal.batches(undefined, 8)).toHaveLength(1);
      expect(journal.receipt(parseDurableId("test:broaden-survey", ""))).toBeUndefined();
      const original = WorldJournal.recover(root, structuredClone(checkpoint));
      expect(await restoreAccess(original, signal, edition, old)).toMatchObject({
        owner: old,
        revision: 1,
      });

      // The same command hash and pins remain eligible when evidence returns.
      inject = false;
      blockRecheck = false;
      const second = await entry.handle(journal, extension, signal);
      if (second.kind !== "Committed" || !second.outcome.bindings.walk)
        throw Error("Expected the exact fit after readback recovery");
      expect(second.outcome.revision).toBe(2);
      expect(second.outcome.bindings.yard).toBe(area);
      expect(journal.read().entity(area)).toBe(before.view.entity(area));
      expect(journal.read().reservation(reservation.reservation.id)).toBe(
        before.view.reservation(reservation.reservation.id),
      );

      const saved = journal.captureRootCheckpoint();
      const replayed = WorldJournal.recover(root, structuredClone(saved));
      const reader = await installAccessProviders([await pack(dependency)], true);
      // The executable test link differs only by removing the deliberate
      // read outage. The dependency and independently pinned recipe agree.
      expect(reader.catalog).toEqual(edition.catalog);
      expect(await restoreAccess(replayed, signal, reader, old)).toMatchObject({
        owner: old,
        revision: 1,
      });
      const actual = await restoreAccess(replayed, signal, reader, second.outcome.bindings.walk);
      expect(actual).toMatchObject({
        design: beam.design,
        revision: 2,
        proof: { lengthMm: 26000, providerVersion: beam.version },
      });
      expect(actual?.mesh.collision.indices.length).toBeGreaterThan(0);
      expect(await entry.handle(replayed, extension, signal)).toMatchObject({
        kind: "GenerationFinalized",
      });
    },
    30000,
  );
});
