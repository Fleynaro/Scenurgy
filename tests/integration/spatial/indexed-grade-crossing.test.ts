import { canonicalHash, canonicalJson, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import {
  isClosedIndexedShell,
  readFaces,
  shellAboveOccupiedPatch,
} from "@scenurgy/generation/routes/mesh";
import { siteRoot, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import {
  literalElevationCapability,
  literalLiftDraft,
  restoreRecordedLiteralElevation,
  type LiteralGradeRequirement,
  type FixedGradePlan,
} from "@scenurgy/settlement-pack/transport/literal-elevation";
import { literalRoadMembers } from "@scenurgy/settlement-pack/transport/literal-world";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { gradeReplayCatalog } from "../../../apps/client/composition/site/grade-replay.edition";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import {
  applyReviewedIndexedLiteralGrade,
  reviewIndexedLiteralGrade,
  type IndexedGradeReviewBudget,
} from "../../../apps/client/composition/transport/grade-author";
import { readIndexedRoadSite } from "../../../apps/client/composition/transport/grade-replay";
import {
  applyReviewedIndexedLiteralTerminal,
  reviewIndexedLiteralTerminal,
} from "../../../apps/client/composition/transport/literal-site";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import {
  deckEnvelope,
  measureRoadClearance,
} from "../../../apps/client/rendering/site/transport/clearance";
import {
  activateLiteralGradeContacts,
  readRecordedGradeContacts,
} from "../../../apps/client/rendering/site/transport/literal-contacts";
import { sheetHashes } from "../../../apps/client/rendering/site/transport/streams";
import { native } from "../physics/static-contact-scene";
import { mounted } from "./literal-approach-fixture";
import { id, profiles, signal } from "./literal-world-fixture";

const cases = [
  {
    ...profiles[0],
    end: [8, 5],
    rim: [8, 0],
    lowerLine: 11,
    goal: { riseMm: 3250, gradePermille: 140, upperRunMm: 11500 },
  },
  {
    ...profiles[1],
    end: [13, 8],
    rim: [18, 8],
    lowerLine: 8,
    goal: { riseMm: 4500, gradePermille: 200, rampRunMm: 25500, upperRunMm: 12000 },
  },
] as const;
type Sample = (typeof cases)[number];
type Kit = Awaited<ReturnType<typeof siteForLock>>;
type Group = NonNullable<Awaited<ReturnType<typeof restoreRecordedLiteralElevation>>>;

async function build(kit: Kit, profile: Sample, line?: number) {
  const g = {
    world: id("graded-site-" + String(profile.seed) + "-" + String(line)),
    timeline: id("first"),
    seed: parseWorldSeed(profile.seed),
    catalog: kit.metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal = new WorldJournal(g);
  const across = (n: number, row: number): Cell => (profile.axis === 2 ? [n, row] : [row, n]);
  const lower = (row: number): NonNullable<SiteSketch["courses"]>[number] => ({
    id: "lower-road",
    layer: "road",
    vertices: [across(4, row), across(13, row)],
  });
  const sketch: SiteSketch = {
    size: 19,
    cellSize: profile.pitch,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.4, richness: 0.5, hue: 128 },
    samples: [],
    items: [],
    links: [],
    courses: [
      { id: "approach", layer: "road", vertices: [profile.rim, profile.end] },
      ...(line !== undefined ? [lower(line)] : []),
    ],
  };
  const writer = await siteGeneration(journal, undefined, { installation: kit });
  expect(await writer.handle(canonicalJson(siteDraft(g, sketch)), signal)).toMatchObject({
    kind: "Committed",
  });
  const prefix = await reviewIndexedLiteralTerminal(
    journal,
    id("terminus"),
    {
      gradePermille: profile.goal.gradePermille,
      station: profile.end,
    },
    signal,
  );
  if (!prefix) throw Error("The original free interior terminal did not verify");
  const result = await applyReviewedIndexedLiteralTerminal(journal, prefix, signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  return { g, journal, ...literalRoadMembers(result.outcome.hash) };
}

/** Independently query the original full signed Site and a tight window about
 * the actual projected cross. No worker output or stored prism is trusted. */
async function pavementAt(
  kit: Kit,
  host: Awaited<ReturnType<typeof build>>,
  profile: Sample,
  line: number,
) {
  const { journal } = host;
  const snapshot = journal.snapshot();
  const [root, other] = snapshot.view.byType(siteRoot, undefined, 2);
  const source = root && snapshot.view.asset(root.id);
  if (other || !source) throw Error("No published original frame");
  const observed = await readIndexedRoadSite(
    journal,
    kit,
    () => journal.head() === snapshot.head && journal.read() === snapshot.view,
    signal,
  );
  if (!observed) throw Error("No independently rebuilt lower geometry");
  const axisMm = (line - 9) * profile.pitch * 1000;
  const acrossMm = -profile.pitch * 1000;
  const [x, z] = profile.axis === 2 ? [acrossMm, axisMm] : [axisMm, acrossMm];
  const clearance = measureRoadClearance(
    {
      frame: source.frame,
      survey: "independent-indexed-lower",
      pitch: observed.plan.cellSize,
      sideCells: observed.plan.size,
      pages: [
        {
          owner: source.owner,
          delta: [0, 0],
          ...observed.sheets,
          obstructions: observed.obstructions,
        },
      ],
    },
    {
      minMm: [x - 2200, z - 2200],
      maxMm: [x + 2200, z + 2200],
      headroomMm: 3000,
    },
  );
  if (clearance.kind !== "Measured") throw Error(canonicalJson(clearance));
  const boxes = clearance.regions.filter(({ kind }) => kind === "Pavement");
  expect(boxes).toHaveLength(1);
  return {
    boxes,
    crossing: [x / 1000, z / 1000] as const,
    hashes: await sheetHashes(observed.sheets.path),
  };
}

const stockShape = (piece: Group["stock"][number]) =>
  [piece.geometry, piece.collision].map((mesh) => ({
    ...mesh,
    positions: mesh.positions.map((v, i) => v + Number(piece.pose.position[i % 3])),
  }));
type Box = NonNullable<ReturnType<typeof deckEnvelope>>;
const sharesXZ = (a: Box, b: Box) =>
  ([0, 2] as const).every((axis) => a.minMm[axis] < b.maxMm[axis] && a.maxMm[axis] > b.minMm[axis]);

async function commitGrade(
  kit: Kit,
  host: Awaited<ReturnType<typeof build>>,
  goal: LiteralGradeRequirement,
  budget?: IndexedGradeReviewBudget,
) {
  const { g, journal, wedge } = host;
  const confirmed = await reviewIndexedLiteralGrade(
    journal,
    id("combined-grade"),
    wedge,
    goal,
    signal,
    budget,
  );
  if (!confirmed) throw Error("No real independently surveyed grade review");
  const before = journal.captureRootCheckpoint();
  const approval = await applyReviewedIndexedLiteralGrade(journal, confirmed, signal);
  if (approval.kind !== "Committed") throw Error(canonicalJson(approval));
  const checkpoint = journal.captureRootCheckpoint();
  expect(checkpoint.batches.slice(0, -1)).toEqual(before.batches);
  const root = WorldJournal.recover(g, structuredClone(checkpoint));
  const cold = root.fork(id("cold-grade"));
  const group = await restoreRecordedLiteralElevation(cold, kit, wedge, signal);
  if (!group) throw Error("The same installed physical proof did not reopen");
  expect(root.captureRootCheckpoint()).toEqual(checkpoint);
  return { cold, group, approval, checkpoint, confirmed };
}

it.each(cases)(
  "commits a real crossing on both separated heights at $pitch m pitch",
  async (profile) => {
    const kit = await siteForLock(gradeReplayCatalog);
    const host = await build(kit, profile, profile.lowerLine);
    const { boxes, crossing, hashes } = await pavementAt(kit, host, profile, profile.lowerLine);
    const prefix = host.journal.captureRootCheckpoint();
    // Old exact requests still use the independently separated half-space.
    expect(
      await reviewIndexedLiteralGrade(
        host.journal,
        id("old-policy"),
        host.wedge,
        profile.goal,
        signal,
      ),
    ).toBeUndefined();
    expect(host.journal.captureRootCheckpoint()).toEqual(prefix);
    const { cold, group, approval, checkpoint, confirmed } = await commitGrade(kit, host, {
      ...profile.goal,
      protectRetainedCrossing: true,
    });
    expect(confirmed.command).toContain("site-grade-crossing/1:");
    const upper = approval.outcome.bindings.upper;
    const ramp = approval.outcome.bindings.incline;
    expect(group.path).toEqual([host.landing, ramp, upper]);
    expect(group.stock).toHaveLength(6);
    expect(await sheetHashes(group.observation.pavement)).toEqual(hashes);
    expect(cold.read().lastConstraint(host.wedge, "gradejoin:Approach.v2")?.data).toMatchObject({
      version: 2,
      replay: { clearance: "retained-pavement/v1" },
    });
    // Directly compare BOTH actual installed lane/foot meshes with the
    // independent conservative lower box. Never trust role labels as geometry.
    for (const piece of group.stock)
      for (const mesh of stockShape(piece)) {
        const box = deckEnvelope(mesh);
        if (!box) throw Error("Missing actual projected stock");
        const crosses = boxes.filter((p) => sharesXZ(box, p));
        if (piece.owner === upper) {
          expect(crosses).toHaveLength(1);
          expect(crosses.every((p) => box.minMm[1] > p.maxMm[1])).toBe(true);
        } else expect(crosses).toHaveLength(0);
      }
    const access = await readRecordedGradeContacts(cold, host.wedge, signal);
    if (!access) throw Error("No actual retained native handoff");
    await native(async (scene, engine) => {
      const lease = await activateLiteralGradeContacts(scene, access, signal);
      if (!lease) throw Error("No real Havok attachment");
      try {
        expect(engine.getBodies()).toHaveLength(9);
        const ray = createSolidRayQuery(scene, lease.current, 8, 1e-5);
        const point = (y: number): Vec3 => [crossing[0], y, crossing[1]];
        const above = profile.goal.riseMm / 1000;
        const high = ray({ ...lease.current(), from: point(above + 0.4), to: point(above - 0.1) });
        const low = ray({ ...lease.current(), from: point(above - 0.05), to: point(0.02) });
        expect(high).toMatchObject({ kind: "Hit", owner: upper });
        expect(low).toMatchObject({ kind: "Hit", owner: access.source });
        if (low.kind !== "Hit") throw Error("Missing original lower pavement at the same XZ");
        // Havok's reported hit point is quantized on the cooked mesh. This
        // sub-mm observation is still far from the separate zero-height soil;
        // the retained optical/native source buffers above are compared exactly.
        expect(Math.abs(low.position[1] - 0.045)).toBeLessThan(0.00025);
      } finally {
        lease.dispose();
      }
      expect(engine.getBodies()).toHaveLength(0);
    });

    // Removing the explicit proof selector, even with the edited envelope
    // hashed again, cannot reopen the saved layered World as a simple grade.
    const edited = structuredClone(checkpoint);
    const event = edited.batches.at(-1)?.events.find(({ kind }) => kind === "Constraint.Append");
    if (event?.kind !== "Constraint.Append") throw Error("No pinned grade request");
    const entry = event.constraint as unknown as {
      data: { replay: { clearance?: string } };
      digest: string;
    };
    delete entry.data.replay.clearance;
    entry.digest = await canonicalHash(entry.data);
    const changed = WorldJournal.recover(host.g, edited).fork(id("missing-crossing-proof"));
    expect(await restoreRecordedLiteralElevation(changed, kit, host.wedge, signal)).toBeUndefined();
  },
);

it.each(["headroom", "bearing"] as const)(
  "refuses materially blocked %s independently of loose AABBs or route topology",
  async (failure) => {
    const kit = await siteForLock(gradeReplayCatalog);
    const p = cases[0];
    // Independently installed stock on the same apron without the lower road
    // witnesses exactly what would have been built under these parameters.
    const goal = { ...p.goal, ...(failure === "bearing" && { upperRunMm: 8000 }) };
    const control = await build(kit, p);
    const built = await commitGrade(kit, control, goal);
    const line = failure === "headroom" ? 10 : 11;
    const host = await build(kit, p, line);
    const { boxes } = await pavementAt(kit, host, p, line);
    const prism = boxes[0];
    if (!prism) throw Error("Missing independently verified lower roadway");
    const deck = built.group.stock.find(
      ({ owner }) => owner === built.approval.outcome.bindings.upper,
    );
    const incline = built.group.stock.find(
      ({ owner }) => owner === built.approval.outcome.bindings.incline,
    );
    if (!deck || !incline) throw Error("Missing independently verified control lanes");
    if (failure === "headroom") {
      for (const foot of built.group.stock.filter(({ kind }) => kind === "bearing"))
        for (const mesh of stockShape(foot)) {
          const bound = deckEnvelope(mesh);
          if (!bound) throw Error("Missing real independent footing");
          expect(sharesXZ(bound, prism)).toBe(false);
        }
      for (const mesh of stockShape(incline)) {
        const bound = deckEnvelope(mesh);
        const faces = readFaces(mesh, [0, 0, 0]);
        if (!bound || typeof faces === "string") throw Error("Missing full real grade geometry");
        expect(sharesXZ(bound, prism)).toBe(true);
        expect(isClosedIndexedShell(faces)).toBe(true);
        expect(
          shellAboveOccupiedPatch(
            faces,
            {
              x0: 2 * prism.minMm[0],
              x1: 2 * prism.maxMm[0],
              z0: 2 * prism.minMm[2],
              z1: 2 * prism.maxMm[2],
            },
            2 * prism.maxMm[1],
          ),
        ).toBe(false);
      }
    } else {
      for (const mesh of stockShape(deck)) {
        const bound = deckEnvelope(mesh);
        if (!bound) throw Error("Missing real independently measured high deck");
        expect(sharesXZ(bound, prism)).toBe(true);
        expect(bound.minMm[1]).toBeGreaterThan(prism.maxMm[1]);
      }
      const pier = built.group.stock.find(
        ({ owner }) => owner === built.approval.outcome.bindings["upper-b"],
      );
      if (!pier) throw Error("Missing physically intersecting second upper bearing");
      for (const mesh of stockShape(pier)) {
        const bound = deckEnvelope(mesh);
        if (!bound) throw Error("Missing real bearing");
        expect(sharesXZ(bound, prism)).toBe(true);
        expect(bound.minMm[1]).toBeLessThan(prism.minMm[1]);
        expect(bound.maxMm[1]).toBeGreaterThan(prism.maxMm[1]);
      }
    }
    const original = host.journal.captureRootCheckpoint();
    expect(
      await reviewIndexedLiteralGrade(
        host.journal,
        id("blocked"),
        host.wedge,
        {
          ...goal,
          protectRetainedCrossing: true,
        },
        signal,
      ),
    ).toBeUndefined();
    if (failure === "headroom")
      expect(
        await reviewIndexedLiteralGrade(
          host.journal,
          id("fixed-rise-fills-too-little"),
          host.wedge,
          { riseMm: goal.riseMm, gradePermille: goal.gradePermille, protectRetainedCrossing: true },
          signal,
        ),
      ).toBeUndefined();
    expect(host.journal.captureRootCheckpoint()).toEqual(original);
  },
);

it("does not reinterpret a historical opaque label that spells the new token", async () => {
  const kit = await siteForLock(gradeReplayCatalog);
  const { a, use, selection } = await mounted(profiles[0], kit);
  const world = a.cold;
  const before = WorldJournal.recover(a.old.genesis, world.captureRootCheckpoint());
  const existing = use(world).ports;
  const chosen = { ...selection, review: "site-grade-crossing/1:3000:24000:8500" };
  const read = new InstalledLayoutRegistry([
    literalElevationCapability(kit, {
      ...existing,
      permit(asked, snapshot, prior) {
        if (asked.review === chosen.review) return existing.permit(selection, snapshot, prior);
        return;
      },
      async observe(asked, prior, slots, stopped) {
        if (asked.review === chosen.review)
          return existing.observe(selection, prior, slots, stopped);
        return;
      },
    }),
  ]);
  const exact = await read.handle(
    world,
    literalLiftDraft(world.head(), id("preceding-opaque"), chosen),
    signal,
  );
  expect(exact.kind).toBe("Committed");
  const receipt = world.read().lastConstraint(chosen.wedge, "gradejoin:Approach.v2");
  expect(
    (receipt?.data.replay as Record<string, unknown> | undefined)?.["clearance"],
  ).toBeUndefined();
  const checkpoint = world.captureRootCheckpoint();
  expect(checkpoint.batches.slice(0, -1)).toEqual(before.captureRootCheckpoint().batches);
  const archived = WorldJournal.recover(a.old.genesis, checkpoint).fork(
    id("opaque-same-new-label"),
  );
  expect(await restoreRecordedLiteralElevation(archived, kit, chosen.wedge, signal)).toBeDefined();
});

it.each(cases)(
  "chooses supported actual stock when the upper length is omitted at $pitch m pitch",
  async (p) => {
    const kit = await siteForLock(gradeReplayCatalog);
    const host = await build(kit, p, p.lowerLine);
    const { upperRunMm: pinnedRun, ...relative } = p.goal;
    const goal = { ...relative, protectRetainedCrossing: true } as const;
    const before = host.journal.captureRootCheckpoint();
    const lower = await pavementAt(kit, host, p, p.lowerLine);

    // A real existing pier occupies the protected lower traffic envelope
    // under the default 8 m deck. Neither an explicit pin nor a one-try
    // budget may quietly pick the known feasible longer alternative.
    expect(
      await reviewIndexedLiteralGrade(
        host.journal,
        id("blocked-8m"),
        host.wedge,
        {
          ...goal,
          upperRunMm: 8000,
        },
        signal,
      ),
    ).toBeUndefined();
    expect(
      await reviewIndexedLiteralGrade(host.journal, id("one-try"), host.wedge, goal, signal, {
        maxTrials: 1,
      }),
    ).toBeUndefined();
    expect(
      await reviewIndexedLiteralGrade(host.journal, id("no-budget"), host.wedge, goal, signal, {
        maxTrials: 5,
      }),
    ).toBeUndefined();
    expect(
      await reviewIndexedLiteralGrade(
        host.journal,
        id("checked-pinned"),
        host.wedge,
        {
          ...goal,
          upperRunMm: pinnedRun,
        },
        signal,
      ),
    ).toMatchObject({ upperRunMm: pinnedRun });
    expect(host.journal.captureRootCheckpoint()).toEqual(before);

    const { cold, group, confirmed, approval, checkpoint } = await commitGrade(kit, host, goal, {
      maxTrials: 2,
    });
    // Ranking sees two different measured lower intervals and the lawful
    // ranges do not share a hard-coded repair length.
    const upperRunMm = p.axis === 2 ? 10750 : 11375;
    const rampRunMm = p.axis === 2 ? 26000 : 25500;
    expect(confirmed.upperRunMm).toBe(upperRunMm);
    expect(confirmed.command).toContain(
      '"site-grade-crossing/1:' +
        String(p.goal.riseMm) +
        ":" +
        String(rampRunMm) +
        ":" +
        String(upperRunMm) +
        '"',
    );
    expect(checkpoint.batches.slice(0, -1)).toEqual(before.batches);
    expect(await sheetHashes(group.observation.pavement)).toEqual(lower.hashes);
    expect(group.path).toEqual([
      host.landing,
      approval.outcome.bindings.incline,
      approval.outcome.bindings.upper,
    ]);

    const append = cold.read().lastConstraint(host.wedge, "gradejoin:Approach.v2");
    const plan = append?.data.replay as FixedGradePlan | undefined;
    const [departure, crest, finish] = plan?.stations ?? [];
    if (!plan || !departure || !crest || !finish) throw Error("No exact recorded winner");
    expect(plan.clearance).toBe("retained-pavement/v1");
    expect(crest.atMm[p.axis] - departure.atMm[p.axis]).toBe(p.sign * rampRunMm);
    expect(finish.atMm[p.axis] - crest.atMm[p.axis]).toBe(p.sign * upperRunMm);
    for (const stock of group.stock.filter(({ kind }) => kind === "bearing"))
      for (const mesh of stockShape(stock)) {
        const hull = deckEnvelope(mesh);
        if (!hull) throw Error("Missing actual selected support");
        expect(lower.boxes.every((box) => !sharesXZ(hull, box))).toBe(true);
      }
  },
);

it("keeps an omitted protected crossing unresolved without an independently retained lower band", async () => {
  const kit = await siteForLock(gradeReplayCatalog);
  const host = await build(kit, cases[0]);
  const before = host.journal.captureRootCheckpoint();
  expect(
    await reviewIndexedLiteralGrade(
      host.journal,
      id("no-observed-crossing"),
      host.wedge,
      {
        riseMm: 3250,
        gradePermille: 140,
        protectRetainedCrossing: true,
      },
      signal,
    ),
  ).toBeUndefined();
  expect(host.journal.captureRootCheckpoint()).toEqual(before);
});
