import { expect, it, vi } from "vitest";
import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import * as site from "@scenurgy/settlement-pack";
import * as frontier from "@scenurgy/settlement-pack/frontier";
import {
  siteContext,
  installSiteProviders,
  habitatSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { proposeGroundedDistrictRoads } from "@scenurgy/settlement-pack/transport/grounded-district";
import type { WorldEvent, WorldJournal } from "@scenurgy/world";
import {
  inheritedRoadOrigin,
  openRoadSource,
  restoreRoadGroup,
  roadGroupCurrent,
  roadSourceCurrent,
  type RoadRecoveryPorts,
} from "../../../apps/client/rendering/site/transport/source";
import { roadChoiceAppendix } from "../../../apps/client/rendering/site/transport/publication";
import { placeForeignBody, placeRemoteClaims } from "../generation/occupied-fixture";
import { id, samples } from "./frontier-road-source";
import { installedRoad } from "./layered-road-install";

const signal = new AbortController().signal;
const invalid = { kind: "Rejected", reason: "InvalidGroup" };
const occupied = { kind: "Rejected", reason: "Occupied" };
const physical = { kind: "Rejected", reason: "Physical" };
type Fixture = Awaited<ReturnType<typeof installedRoad>>;

it.each(samples)(
  "restocks the exact five owners, not a new legal choice at $seed",
  async (profile) => {
    const reverse = profile.yaw === 2;
    const { cold, ports, scope, source, survey, shape, saved } = await installedRoad(
      profile,
      reverse,
    );
    const world = cold();
    expect(scope).toMatchObject({ revision: 2, commandCursor: 3 });
    const old = world.read().lastConstraint(scope.owner, roadChoiceAppendix);
    await expect(openRoadSource(world, ports.site, source, signal)).resolves.toEqual(occupied);
    const found = await restoreRoadGroup(world, ports, scope, signal);
    if (found.kind !== "Ready") throw Error(found.reason);
    expect(found.choice).toBe(old?.data.choice);
    expect(found.source.survey).toBe(survey);
    expect(found.stock).toHaveLength(5);
    const members = found.stock.map((m) => m.owner);
    const chosen = (reverse ? shape.extra : shape.west).request.id,
      cheaper = (reverse ? shape.west : shape.extra).request.id;
    expect(members).toContain(chosen);
    expect(members).not.toContain(cheaper);
    // Positive control: free search under the current compatible supplier
    // actually chooses the alternative, not merely a reordered input list.
    const current = ports.survey(found.source, shape.demand, signal);
    if (!current) throw Error("Lost physical survey");
    const different = proposeGroundedDistrictRoads(shape.demand, current, signal);
    if (different.kind !== "Proposed") throw Error("No legal alternative footing");
    const feet = different.supports.flatMap((r) => r.proof.bearings.map((b) => b.request.id));
    expect(feet).toContain(cheaper);
    expect(feet).not.toContain(chosen);
    for (const part of found.stock) {
      const binding = world.read().asset(part.owner);
      expect(binding).toMatchObject({
        frame: part.frame,
        pose: part.pose,
        recipe: { provider: part.provider },
      });
      // World descriptors use canonical JSON (-0 and 0 are one value).
      // Compare the actual draw/contact arrays independently below.
      expect(canonicalJson(binding?.recipe.construction)).toBe(canonicalJson(part.construction));
      expect(part.geometry.indices.length).toBeGreaterThan(0);
      expect(part.collision.indices.length).toBeGreaterThan(0);
    }
    expect(Object.isFrozen(found)).toBe(true);
    expect(Object.isFrozen(found.stock)).toBe(true);
    expect(roadGroupCurrent(found, world, ports.site)).toBe(true);
    expect(roadGroupCurrent({ ...found }, world, ports.site)).toBe(false);
    expect(world.captureRootCheckpoint()).toEqual(saved);

    // A real descendant of the saved world may also have unrelated actions.
    // Reopen under the actual child, not a copy of the old current selector.
    const child = world.fork(id("next-day"));
    await placeForeignBody(
      child,
      siteContext.continuity,
      id("remote"),
      id("elsewhere"),
      [250, 0, 250],
      [2, 2, 2],
    );
    const descendant = child.fork(id("the-day-after"));
    const other = { ...scope, timeline: descendant.head().timeline };
    const here = { ...source, timeline: other.timeline };
    const pin = inheritedRoadOrigin(descendant, ports.site, here);
    await expect(openRoadSource(descendant, ports.site, here, signal, {}, pin)).resolves.toEqual(
      occupied,
    );
    await expect(restoreRoadGroup(descendant, ports, scope, signal)).resolves.toEqual(invalid);
    const restored = await restoreRoadGroup(descendant, ports, other, signal);
    if (restored.kind !== "Ready") throw Error(restored.reason);
    expect(restored).toMatchObject({
      choice: found.choice,
      revision: 2,
      commandCursor: 3,
      source: { timeline: other.timeline, sourceTimeline: scope.timeline, survey },
    });
    expect(restored.stock).toEqual(found.stock);
    expect(restored.stock[0]?.collision.indices.buffer).not.toBe(
      found.stock[0]?.collision.indices.buffer,
    );
    expect(roadGroupCurrent(found, descendant, ports.site)).toBe(false);
    expect(roadGroupCurrent(restored, descendant, ports.site)).toBe(true);
    descendant.acquireWriter();
    expect(roadGroupCurrent(restored, descendant, ports.site)).toBe(false);
  },
);

it.each(samples)(
  "does not exchange an exact cold choice for identical stock under another traffic policy at $seed",
  async (profile) => {
    const { cold, ports, scope, shape, saved } = await installedRoad(profile, false, false, true);
    const world = cold();
    const exact = await restoreRoadGroup(world, ports, scope, signal);
    if (exact.kind !== "Ready") throw Error(exact.reason);
    const [ascent] = shape.demand.required;
    if (!ascent) throw Error("Missing ascent");
    const directSurvey = ports.survey(exact.source, shape.demand, signal);
    if (!directSurvey) throw Error("Missing road survey");
    // These policies are individually feasible with the exact same geometry.
    // The receipt nonetheless binds the originally checked directed isolation.
    const policies = [[], [{ from: id("crest"), to: ascent.from }]];
    for (const forbidden of policies) {
      const projected: RoadRecoveryPorts = {
        ...ports,
        project(...args) {
          const original = ports.project(...args);
          if (!original) return;
          return { ...original, demand: { ...original.demand, forbidden } };
        },
      };
      expect(
        proposeGroundedDistrictRoads({ ...shape.demand, forbidden }, directSurvey, signal).kind,
      ).toBe("Proposed");
      await expect(restoreRoadGroup(world, projected, scope, signal)).resolves.toEqual(physical);
    }
    expect(world.captureRootCheckpoint()).toEqual(saved);
  },
);

async function retire(world: WorldJournal, owner: Fixture["scope"]["owner"]) {
  const { world: root, timeline, catalog } = world.head();
  const action = world.begin(
    {
      world: root,
      timeline,
      catalog,
      commandId: id("remove"),
      hash: await canonicalHash({ owner }),
    },
    {
      world: root,
      timeline,
      continuity: siteContext.continuity,
      roles: [],
      destroyIds: [owner],
      genesisTypes: [],
      subjectGenesis: [],
    },
  );
  if (action.kind !== "Attempt") throw Error("Missing demolition grant");
  world.commit(
    await world.prepare(
      action.attempt,
      { events: [{ kind: "Entity.Destroy", entity: owner }], bindings: {} },
      ({ after }) => after.entity(owner)?.status === "destroyed",
    ),
  );
}

it("checks the whole live group, reservations, actual cursor and authorized assignment before any mesh", async () => {
  const { cold, scope, ports, shape, fence } = await installedRoad(samples[0]);
  const world = cold(),
    extra = cold(),
    claimed = cold(),
    deleted = cold(),
    over = cold();
  await placeForeignBody(
    extra,
    siteContext.continuity,
    id("stray"),
    fence.frame,
    [600, 0, 100],
    [2, 2, 2],
  );
  await placeRemoteClaims(claimed, siteContext.continuity, fence.frame, 1);
  await placeRemoteClaims(over, siteContext.continuity, fence.frame, 95);
  // Five existing lanes/supports and 95 independent claims fit exactly.
  await placeForeignBody(
    over,
    siteContext.continuity,
    id("one-too-many"),
    fence.frame,
    [105, -12, 90],
    [1, 2, 1],
  );
  await retire(deleted, shape.east.request.id);
  expect(deleted.read().asset(shape.east.request.id)).toBeDefined();
  const draw = vi.spyOn(site, "buildSiteGeometry"),
    signed = vi.spyOn(frontier, "buildFrontierBlock");
  try {
    for (const edit of [
      { owner: id("wrong") },
      { revision: 1 },
      { revision: 3 },
      { commandCursor: 2 },
      { commandCursor: 4 },
      { catalog: "0".repeat(64) },
      { world: id("outside") },
    ])
      await expect(restoreRoadGroup(world, ports, { ...scope, ...edit }, signal)).resolves.toEqual(
        invalid,
      );
    const old = await installSiteProviders([habitatSitePack]);
    await expect(restoreRoadGroup(world, { ...ports, site: old }, scope, signal)).resolves.toEqual(
      invalid,
    );
    for (const change of [
      { frame: id("other") },
      { sourceOwner: id("wrong") },
      { assignments: fence.assignments.slice(1) },
      { packageDigest: "1".repeat(64) },
    ]) {
      const narrowed: RoadRecoveryPorts = {
        ...ports,
        project: (origin, current) => {
          const plan = ports.project(origin, current);
          return plan && { ...plan, fence: { ...plan.fence, ...change } };
        },
      };
      await expect(restoreRoadGroup(world, narrowed, scope, signal)).resolves.toEqual(invalid);
    }
    for (const [host, reason] of [
      [deleted, "InvalidGroup"],
      [extra, "Occupied"],
      [claimed, "Occupied"],
      [over, "BudgetExceeded"],
    ] as const) {
      const saved = host.captureRootCheckpoint();
      await expect(restoreRoadGroup(host, ports, scope, signal)).resolves.toEqual({
        kind: "Rejected",
        reason,
      });
      expect(host.captureRootCheckpoint()).toEqual(saved);
    }
    expect(draw).not.toHaveBeenCalled();
    expect(signed).not.toHaveBeenCalled();
  } finally {
    draw.mockRestore();
    signed.mockRestore();
  }
});

/** Change a *decoded* valid journal before replay. The common reader checks
 * history structure; the road host must check its own stronger interpretation. */
async function edited(f: Fixture, mutate: (e: WorldEvent) => Promise<WorldEvent> | WorldEvent) {
  const batches = await Promise.all(
    f.saved.batches.map(async (b) =>
      b.revision !== f.scope.revision
        ? b
        : { ...b, events: await Promise.all(b.events.map(mutate)) },
    ),
  );
  return f.cold({ ...f.saved, batches });
}

it("refuses rehashed appendix aliases, stale per-member recipes and shifted frame metadata before any build", async () => {
  const f = await installedRoad(samples[1]);
  const { ports, scope } = f;
  const draw = vi.spyOn(site, "buildSiteGeometry"),
    signed = vi.spyOn(frontier, "buildFrontierBlock");
  try {
    for (const edit of ["intent", "members", "origin", "layout"]) {
      const changed = await edited(f, async (event) => {
        if (event.kind !== "Constraint.Append") return event;
        const { data } = event.constraint;
        const replacement = { ...data };
        if (edit === "intent")
          replacement.command = Object.assign({}, data.command, { extra: "unadmitted" });
        if (edit === "origin")
          replacement.source = Object.assign({}, data.source, { timeline: id("other") });
        if (edit === "layout")
          replacement.layout = Object.assign({}, data.layout, { witness: "0".repeat(64) });
        if (edit === "members" && Array.isArray(data.members)) {
          const rows: readonly unknown[] = data.members;
          replacement.members = [rows[1], ...rows.slice(1)];
        }
        return {
          ...event,
          constraint: {
            ...event.constraint,
            data: replacement,
            digest: await canonicalHash(replacement),
          },
        };
      });
      await expect(restoreRoadGroup(changed, ports, scope, signal)).resolves.toEqual(invalid);
    }
    for (const edit of ["recipe", "rotation", "frame"]) {
      const changed = await edited(f, (event) => {
        if (event.kind !== "Asset.Bind" || event.binding.owner !== f.shape.east.request.id)
          return event;
        const { binding } = event;
        if (edit === "recipe")
          return {
            ...event,
            binding: {
              ...binding,
              recipe: {
                ...binding.recipe,
                construction: { ...binding.recipe.construction, extra: "not sealed" },
              },
            },
          };
        if (edit === "rotation")
          return {
            ...event,
            binding: { ...binding, pose: { ...binding.pose, rotation: [0, 1, 0, 0] } },
          };
        return { ...event, binding: { ...binding, frame: id("other-page") } };
      });
      await expect(restoreRoadGroup(changed, ports, scope, signal)).resolves.toEqual(invalid);
    }
    expect(draw).not.toHaveBeenCalled();
    expect(signed).not.toHaveBeenCalled();
  } finally {
    draw.mockRestore();
    signed.mockRestore();
  }
});

it("checks pose outside the recipe digest, retires failed provisional leases and never substitutes a missing foot", async () => {
  const f = await installedRoad(samples[0]);
  const { ports, scope, shape } = f;
  const changed = await edited(f, (event) => {
    if (event.kind !== "Asset.Bind" || event.binding.owner !== shape.upper.request.id) return event;
    const { binding } = event,
      { pose } = binding,
      [x, y, z] = pose.position;
    return { ...event, binding: { ...binding, pose: { ...pose, position: [x + 0.125, y, z] } } };
  });
  const survey = vi.fn(ports.survey);
  const before = changed.captureRootCheckpoint();
  await expect(restoreRoadGroup(changed, { ...ports, survey }, scope, signal)).resolves.toEqual(
    physical,
  );
  expect(changed.captureRootCheckpoint()).toEqual(before);
  expect(survey).toHaveBeenCalledTimes(1);
  const provisional = survey.mock.calls[0]?.[0];
  if (!provisional) throw Error("Expected the renewed terrain");
  expect(roadSourceCurrent(provisional, changed, ports.site)).toBe(false);
  const missing: RoadRecoveryPorts = {
    ...ports,
    survey: (...args) => {
      const field = ports.survey(...args);
      return (
        field && {
          ...field,
          candidates: (...query) =>
            field.candidates(...query).filter((c) => c.request.id !== shape.west.request.id),
        }
      );
    },
  };
  const live = f.cold();
  await expect(restoreRoadGroup(live, missing, scope, signal)).resolves.toEqual(physical);
  await expect(
    restoreRoadGroup(live, ports, scope, signal, { maxBytes: 4096 }),
  ).resolves.toMatchObject({ kind: "Rejected", reason: "BudgetExceeded" });
  const controller = new AbortController();
  await expect(
    restoreRoadGroup(live, ports, scope, controller.signal, {
      pause: () => {
        controller.abort();
        return Promise.resolve();
      },
    }),
  ).rejects.toMatchObject({ name: "AbortError" });
  const pending = restoreRoadGroup(live, ports, scope, signal);
  live.acquireWriter();
  await expect(pending).resolves.toEqual({ kind: "Rejected", reason: "Stale" });
  expect(canonicalJson(live.read().lastConstraint(scope.owner, roadChoiceAppendix))).toBe(
    canonicalJson(changed.read().lastConstraint(scope.owner, roadChoiceAppendix)),
  );
});
