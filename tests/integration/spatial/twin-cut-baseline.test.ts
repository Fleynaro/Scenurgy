import { expect, it } from "vitest";
import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { installedConnector } from "@scenurgy/settlement-pack/frontier";
import {
  avenueSitePack,
  connectorSitePack,
  districtSitePack,
  feederSitePack,
  installSiteProviders,
  reachSitePack,
  regionalSitePack,
  siteGeneration,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { planSite } from "../../../apps/client/compute/site";
import { transport } from "../assets/site-transport";
import { twinCut, type TwinTrial } from "./twin-cut";
import { oldPages } from "./twin-cut-bounds";

// Compare the actual original authoring bytes, not the printed TypeScript
// file. A future catalog may add a predicate; these older ones cannot.
const standard = "5d986077686b698d6b689fa88a88e722c8b7d450a87945551e435c309b1f6262";
const legacy = "b14be9b6110cd433040f144584d45a2ac77ca269db74631123c1f2c3aabbb314";
const standardInput = {
  A: "17c18d94bf4d5a42aba0985e773407ac166d9a21ae50e41920dda1457147fdf7",
  B: "49123274cef884fe94fb9962c40bf166a73ffb5a6d51c70ad11ad946a8b194d4",
};
const legacyInput = {
  A: "f8e2129364824a563aa15e91bd22b9057e2780ce674ba930f8189cf21cbead63",
  B: "2ec4df22f52b27e4130c3ad4a08278939cab1545f096efa60d6c178d8a5883eb",
  A0: "500e4cc5482b86d4a6a136763acafb67c896ce5d19027636cc2e8fe4f959cc70",
  B0: "dff049614d3be4fc2f00dd47123785bc0fad548f1c8948dcb25c0a107d05ae33",
};
const previous = [
  districtSitePack,
  reachSitePack,
  regionalSitePack,
  feederSitePack,
  avenueSitePack,
  connectorSitePack,
  siteBuildings,
];
const bytes = (data: unknown) => new TextEncoder().encode(canonicalJson(data)).byteLength;

/** Every trial gets one independent journal, and always both zones. Compare
 * the exact durable view, not a checkpoint that erases a live retry fence. */
function issue(kit: SiteInstallation, trial: TwinTrial) {
  const { head, sketch, draft } = twinCut(kit.metadata.lock, trial);
  const journal = new WorldJournal(head);
  const view = journal.read();
  const before = journal.captureRootCheckpoint();
  const unchanged = () => {
    expect(journal.read()).toBe(view);
    expect(journal.head()).toEqual(before.head);
    expect(journal.batches(undefined, 1)).toEqual(before.batches);
    expect(journal.batchAtRevision(1)).toBeUndefined();
    expect(journal.commandReceipts(0, 1)).toEqual(before.receipts);
  };
  return { journal, head, sketch, draft, unchanged, before };
}

it.each(["A", "B"] as const)(
  "does not silently weaken a hard all-premises trip on the pre-service editions (%s)",
  async (trial) => {
    for (const [kit, lock, op, digest] of [
      [await siteForLock(standard), standard, "reach:cross", standardInput[trial]],
      [await installSiteProviders(previous), legacy, "precinct:serveAll", legacyInput[trial]],
    ] as const) {
      const { head, draft, journal, unchanged, before } = issue(kit, trial);
      let calls = 0;
      const host = await siteGeneration(
        journal,
        () => {
          calls++;
          throw Error("Unknown service cannot reach the solver");
        },
        { installation: kit },
      );
      expect(head.catalog).toBe(lock);
      expect(await canonicalHash(draft)).toBe(digest);
      const missing = draft.constraints.findIndex((c) => c.op === op);
      expect(missing).toBeGreaterThanOrEqual(0);
      await expect(
        host.handle(canonicalJson(draft), new AbortController().signal),
      ).rejects.toMatchObject({
        code: "UnknownVocabulary",
        path: "/constraints/" + String(missing) + "/op",
      });
      unchanged();
      expect(calls).toBe(0);
      expect(journal.captureRootCheckpoint()).toEqual(before);
    }
  },
);

it.each(["A0", "B0"] as const)(
  "separates old admission from actual two-precinct planning pressure (%s)",
  async (trial) => {
    const kit = await installSiteProviders(previous);
    const other = await installSiteProviders([...previous].reverse());
    const { head, draft, sketch, journal, unchanged } = issue(kit, trial);
    expect(other).not.toBe(kit);
    expect(head.catalog).toBe(legacy);
    expect(await canonicalHash(draft)).toBe(legacyInput[trial]);
    expect(installedConnector(kit, head.catalog)).toBe(true);
    expect(installedConnector(other, head.catalog)).toBe(true);
    const twin = twinCut(head.catalog, trial === "A0" ? "A" : "B");
    expect(twin.sketch).toEqual(sketch);
    expect({
      ...twin.draft,
      constraints: twin.draft.constraints.filter((c) => c.op !== "precinct:serveAll"),
    }).toEqual(draft);
    expect(twin.draft.constraints).toHaveLength(draft.constraints.length + 2);
    expect(oldPages(trial).map((d) => d.pages.size)).toEqual([6, 6]);
    const telemetry = new Telemetry("test.twin.legacy", false);
    const span = telemetry.start("test.twin.pressure");
    const trace = telemetry.inject(span);
    const io = transport(telemetry, other);
    const outcomes: string[] = [];
    const observed: number[] = [];

    let ok = false;
    try {
      const host = await siteGeneration(
        journal,
        async (request, stop, seen) => {
          expect(seen).toBeUndefined();
          expect(request.frontages).toEqual(sketch.frontages);
          expect(request.crossings).toMatchObject([{ id: "quay", river: "meridian" }]);
          observed.push(bytes({ op: "plan", request, catalog: head.catalog }));
          const answer = await planSite(
            io.pool,
            request,
            telemetry,
            trace,
            stop,
            seen,
            head.catalog,
            kit,
          );
          outcomes.push(
            answer.kind === "Unresolved" ? answer.reason + ": " + answer.detail : answer.kind,
          );
          return answer;
        },
        { installation: kit },
      );
      const result = await host.handle(canonicalJson(draft), new AbortController().signal);
      unchanged();
      // Only the signed stage emits these details. A failure before local
      // closure, e.g. an unlinked package or broken crossing, is not credit.
      const reason = trial === "A0" ? "RejectedAssignment" : "BudgetExceeded";
      const detail =
        trial === "A0" ? "Signed district: NoFrontage" : "Dry approach search exhausted";
      expect(result).toMatchObject({ kind: "Unresolved", reason });
      expect(outcomes).toEqual([reason + ": " + detail]);
      expect(io.sent).toEqual(observed);
      expect(io.sent).toHaveLength(1);
      expect(io.detached()).toBe(true);
      expect(io.packets).toEqual([0]);
      // A dispatched unresolved attempt retains the same-command hash
      // fence. Unlike a vocabulary refusal, it is not yet checkpointable.
      expect(() => journal.captureRootCheckpoint()).toThrow("unresolved command claims");
      ok = true;
    } finally {
      io.pool.dispose();
      telemetry.finish(span, ok ? "ok" : "error");
    }
  },
  12_000,
);
