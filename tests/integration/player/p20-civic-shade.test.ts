import { assert, expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import {
  buildSiteGeometry,
  measureDryLanding,
  sitePathLiftM,
  sitePedestrian,
  siteRangeBehavior,
  verifyBuiltDryLanding,
  walkApproachPart,
  type Cell,
  type DryLandingResult,
  type SiteGeometry,
  type SitePlacement,
  type SitePlan,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  restoreSite,
  siteDraft,
  siteLayoutCapability,
  type WalkApproachReader,
} from "@scenurgy/settlement-pack/specialists";
import { walkedPublicSpace } from "@scenurgy/public-space-pack/site-stock";
import { WorldJournal } from "@scenurgy/world";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  bundledSite,
  installPinnedSiteProviders,
  siteForLock,
} from "../../../apps/client/composition/site-installation";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import {
  readSiteSurfaces,
  type SiteSurfaces,
} from "../../../apps/client/rendering/site/physical-surfaces";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { dirs, excursion, front, route } from "../settlement/site-footpath";
import { continueSaved } from "../spatial/signed-companion-continue";

const stop = new AbortController().signal;
const session = "0c738b31-3998-4d4f-bc9d-c7eaa54b4c54";
const trials = [
  { seed: 28413, pitch: 4.75, period: 0.22, rotate: false },
  { seed: 81057, pitch: 6.25, period: 0.78, rotate: true },
] as const;
type Trial = (typeof trials)[number];

/** A level-support public area, not a pin to one known object or entrance.
 * The held-out plan changes pitch, placement orientation, IDs and period. */
function courtyard({ pitch, period, rotate }: Trial, narrow = false) {
  const size = 20;
  const [home, shade, rest] = rotate ? ["offices", "arbor", "rest"] : ["row", "shade", "seat"];
  const at = ([x, z]: Cell): Cell => (rotate ? [size - 1 - z, x] : [x, z]);
  const region = rotate ? ([8, 12, 13, 16] as const) : ([12, 6, 16, 11] as const);
  const [x0, z0] = region;
  const sketch: SiteSketch = {
    size,
    cellSize: pitch,
    relief: 1.1,
    vegetation: 0.1,
    rivers: 0,
    lakes: 0,
    style: { period, richness: 0.64, hue: 68 + period * 135 },
    samples: [],
    items: [
      { id: home, form: rotate ? "built:Shop" : "built:Housing", pin: at([5, 8]), floors: 2 },
      {
        id: shade,
        form: "civic-fixtures:ShadeStructure",
        // At 4.75 m pitch one station cannot prove the 5 x 6 m native parcel.
        region: narrow ? [x0, z0, x0, z0] : region,
      },
      { id: rest, form: "street-fixtures:WaitingPlace", pin: at([11, 15]) },
    ],
    links: [
      { from: home, to: shade, kind: "connect", distance: 1 },
      { from: shade, to: rest, kind: "connect", distance: 1 },
    ],
  };
  return { sketch, home, shade, rest };
}

async function launch(trial: Trial, narrow = false) {
  const { sketch, ...ids } = courtyard(trial, narrow),
    kit = await bundledSite(),
    draft = allocatePlayerDraft(parseWorldSeed(trial.seed), session),
    { genesis, capability } = await resolvePlayerCatalog(kit.metadata.lock, draft),
    source = await capability.author(
      draft.seed,
      session,
      new Map([["sketch", canonicalJson(sketch)]]),
    ),
    command = await capability.review(draft, source.command),
    journal = new WorldJournal(genesis),
    initial = journal.snapshot(),
    result = await (await installedWorldGeneration()).handle(journal, command.command, stop);
  return { journal, initial, result, ...ids };
}

/** Decode actually referenced vertices of a native post or lath. Keeping face
 * attribution independent of the roof bounds catches vanished/relabelled parts. */
function piece(mesh: SiteGeometry, id: string, name: string) {
  const vertices: Vec3[] = [];
  let material = "";
  for (const b of mesh.batches) {
    for (const part of b.parts) {
      if (part.owner !== id || part.part !== name) continue;
      expect(siteRangeBehavior(b, part)).toEqual({ solid: true, opaque: true });
      expect(!material || material === b.material).toBe(true);
      material = b.material;
      for (let i = 3 * part.firstFace; i < 3 * (part.firstFace + part.faceCount); i++) {
        const v = Number(b.indices[i]) * 3,
          p: Vec3 = [
            Number(b.positions[v]),
            Number(b.positions[v + 1]),
            Number(b.positions[v + 2]),
          ];
        expect(p.every(Number.isFinite)).toBe(true);
        vertices.push(p);
      }
    }
  }
  expect(vertices.length).toBeGreaterThanOrEqual(3);
  return { vertices, material };
}

/** Compare the same cross-section on a certified building landing and an
 * adjacent ground fixture. The small offsets are on opposite sides of the
 * emitted road/owner seam, not a bounding-box corner or a nominal overlay. */
async function checkSeams(
  plan: SitePlan,
  physical: SiteSurfaces,
  shelter: SitePlacement,
  building: SitePlacement,
) {
  const owner = (id: string | null) =>
    parseDurableId(id === null ? "survey:land" : "site:" + id, "");
  const extent = plan.size * plan.cellSize * 0.5;
  await withNativeContacts(
    {
      frame: parseDurableId("site:shade-gauge", ""),
      covered: { min: [-extent, -16, -extent], max: [extent, 40, extent] },
      bodies: physical.contacts.map((contact) => ({ owner: owner(contact.owner), contact })),
      profile: { radius: 0.28, height: 1.72, maxDistance: 4, endpointError: 1e-5 },
    },
    ({ ray }) => {
      for (const [p, hasLanding] of [
        [building, true],
        [shelter, false],
      ] as const) {
        const [dx, dz] = dirs[p.turn];
        const coordinate = (i: number) => (i + 0.5 - plan.size / 2) * plan.cellSize;
        const rimR = p.depth * plan.cellSize * 0.5;
        const halfWidth =
          sitePedestrian.radius + sitePedestrian.skinMetres + sitePedestrian.lateralMarginM;
        for (const lateral of [-halfWidth, 0, halfWidth]) {
          const at = (along: number) => {
            const x = coordinate(p.at[0]) + dx * (rimR + along) + dz * lateral;
            const z = coordinate(p.at[1]) + dz * (rimR + along) - dx * lateral;
            const found = ray([x, p.y + 0.1, z], [x, p.y - 0.1, z]);
            assert(found.kind === "Hit");
            return found;
          };
          const road = at(0.03),
            yard = at(-0.03);
          expect(road.owner).toBe(owner(null));
          expect(yard.owner).toBe(owner(hasLanding ? p.id : null));
          expect(road.position[1] - p.y).toBeCloseTo(sitePathLiftM, 3);
          expect(yard.position[1] - p.y).toBeCloseTo(hasLanding ? sitePathLiftM : 0, 3);
          expect(road.position[1] - yard.position[1]).toBeCloseTo(hasLanding ? 0 : 0.045, 3);
        }
      }
    },
  );
}

const profile = { widthM: 1.18, headroomM: 2.05, runM: 0.8 };

function rehearsalOwner(id: string | null) {
  return parseDurableId(id === null ? "survey:land" : "site:" + id, "");
}

/** Only the detached two-triangle plate is new. Keep the accepted contact
 * scene and the actual grounded controller, including boundary handoffs.
 * Three walks across the width leave room for the same physical capsule. */
async function rehearse(
  plan: SitePlan,
  physical: SiteSurfaces,
  p: SitePlacement,
  measured: Extract<DryLandingResult, { kind: "Measured" }>,
  alreadyBuilt = false,
) {
  const [dx, dz] = dirs[p.turn];
  const [sx, sz] = front(p);
  const m = (i: number) => (i + 0.5 - plan.size / 2) * plan.cellSize;
  const size = plan.size * plan.cellSize * 0.5;
  await withNativeContacts(
    {
      frame: parseDurableId("rehearsal:landing", ""),
      covered: { min: [-size, -16, -size], max: [size, 45, size] },
      bodies: [
        ...physical.contacts.map((c) => ({ owner: rehearsalOwner(c.owner), contact: c })),
        ...(!alreadyBuilt
          ? [{ owner: rehearsalOwner(measured.owner), contact: measured.plate }]
          : []),
      ],
      profile: { ...siteWalker, maxDistance: 4 },
    },
    ({ ray }, { scene, domain }) => {
      // At the middle of the sloped plate the real collision surface is well
      // above the underlying soil and attributed to the selected authority.
      const length = plan.cellSize * 0.5 + profile.runM * 0.5,
        mx = m(sx) - dx * length,
        mz = m(sz) - dz * length;
      for (const cross of [-0.54, 0, 0.54]) {
        const x = mx + dz * cross,
          z = mz - dx * cross;
        expect(ray([x, p.y + 0.1, z], [x, p.y - 0.1, z])).toMatchObject({
          kind: "Hit",
          owner: rehearsalOwner(p.id),
          position: [
            expect.closeTo(x, 3),
            expect.closeTo(p.y + sitePathLiftM / 2, 3),
            expect.closeTo(z, 3),
          ],
        });
      }
      const controller = createGroundedTraversal(scene, () => domain, siteWalker);
      try {
        const n = Math.ceil(((p.depth + 1) * plan.cellSize) / (2 * siteWalker.stepMetres)),
          span = ((p.depth + 1) * plan.cellSize) / (2 * n * siteWalker.stepMetres);
        for (const lateral of [-0.21, 0, 0.21]) {
          const start: Vec3 = [m(sx) + dz * lateral, p.y + 1.15, m(sz) - dx * lateral];
          expect(controller.reset(domain, start).kind).toBe("Placed");
          const supported = new Set<string>();
          for (const sign of [-1, 1])
            for (let i = 0; i < n; i++) {
              const step = controller.step(domain, [sign * dx * span, sign * dz * span]);
              assert(step.kind === "Moved", canonicalJson({ lateral, i, sign, step }));
              supported.add(step.pose.support);
            }
          expect(supported).toEqual(new Set(["survey:land", rehearsalOwner(p.id)]));
          const finish = controller.snapshot();
          expect(finish?.centre[0]).toBeCloseTo(start[0], 5);
          expect(finish?.centre[2]).toBeCloseTo(start[2], 5);
        }
      } finally {
        controller.dispose();
      }
    },
  );
}

/** Locate one actual soil triangle overlapping the interior proof window. The
 * perturbation keeps the other stream and all neighboring stock unchanged. */
function soilFace(
  part: Pick<SiteGeometry["batches"][number], "positions" | "indices">,
  origin: Vec3,
  from: number,
  to: number,
) {
  const { positions, indices } = part;
  for (let i = from; i < to; i += 3) {
    const points = [i, i + 1, i + 2].map((index) => {
      const k = Number(indices[index]) * 3;
      return [Number(positions[k]), Number(positions[k + 1]), Number(positions[k + 2])] as const;
    });
    if (
      points.every((v) => v[1] === Math.fround(origin[1])) &&
      ([0, 2] as const).every((axis) => {
        const values = points.map((p) => p[axis]);
        return origin[axis] >= Math.min(...values) && origin[axis] <= Math.max(...values);
      })
    )
      return i;
  }
  return undefined;
}

function dropFace(indices: Uint16Array | Uint32Array, at: number) {
  const next = indices.slice(0, indices.length - 3);
  next.set(indices.subarray(at + 3), at);
  return next;
}

function groundGap(cols: SiteSurfaces["contacts"], origin: Vec3) {
  let removed = false;
  const changed = cols.map((part) => {
    if (part.owner !== null) return part;
    const i = soilFace(part, origin, 0, part.indices.length);
    if (i === undefined) return part;
    removed = true;
    return { ...part, indices: dropFace(part.indices, i) };
  });
  expect(removed).toBe(true);
  return changed;
}

function opticalGap(mesh: SiteGeometry, origin: Vec3): SiteGeometry {
  let removed = false;
  return {
    ...mesh,
    batches: mesh.batches.map((batch) => {
      if (removed) return batch;
      for (const [row, part] of batch.parts.entries()) {
        if (part.owner !== null || part.part !== "ground" || part.faceCount < 2) continue;
        const i = soilFace(
          batch,
          origin,
          3 * part.firstFace,
          3 * (part.firstFace + part.faceCount),
        );
        if (i === undefined) continue;
        removed = true;
        const parts = batch.parts.map((p, index) =>
          index === row
            ? { ...p, faceCount: p.faceCount - 1 }
            : index > row
              ? { ...p, firstFace: p.firstFace - 1 }
              : p,
        );
        return { ...batch, parts, indices: dropFace(batch.indices, i) };
      }
      return batch;
    }),
  };
}

it.each(trials)(
  "keeps a native public pergola on cold Standard but detects its unwalkable road rim ($seed)",
  async (trial) => {
    const { journal, result, home, shade, rest } = await launch(trial);
    assert(result.kind === "Committed", canonicalJson(result));
    const saved = journal.captureRootCheckpoint();
    expect(saved.batches).toHaveLength(1);
    const { journal: cold } = await continueSaved(saved);
    expect(cold.head().parent?.revision).toBe(1);
    const lock = cold.head().catalog,
      kit = await siteForLock(lock);
    expect(lock).toBe(saved.head.catalog);
    const distinct = new Set<string>();
    for (const id of [home, shade, rest]) {
      const owner = result.outcome.bindings[id];
      assert(owner);
      distinct.add(owner);
      expect(cold.read().entity(owner)?.status).toBe("live");
    }
    expect(distinct.size).toBe(3);
    const before = cold.snapshot();
    let far: SiteGeometry | undefined;
    let lastHeight: number | undefined;
    for (const tier of ["far", "near"] as const) {
      const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
        detail: tier,
        maxBytes: 8 * 1024 * 1024,
        signal: stop,
      });
      const one = (id: string) => {
        const found = plan.placed.find((p) => p.id === id);
        assert(found);
        return found;
      };
      const canopy = one(shade);
      expect(canopy).toMatchObject({ form: "civic-fixtures:Pergola", support: "land" });
      expect(canopy.pin).toBeUndefined();
      expect(one(rest).form).toBe("street-fixtures:WaitingSeats");
      expect(one(home).form).toMatch(/^built:/u);
      const enrolled = kit.stock.form(canopy.form);
      const shadeOwner = result.outcome.bindings[shade];
      assert(shadeOwner && enrolled);
      expect(cold.read().asset(shadeOwner)?.recipe).toMatchObject({
        outputType: canopy.form,
        provider: enrolled.provider,
      });
      expect(request.links).toContainEqual({ from: home, to: shade, kind: "connect", distance: 1 });
      const mesh = buildSiteGeometry(plan, tier, 0, plan.size, undefined, kit.stock);
      const proof = readback?.open(request, plan, lock, tier, stop);
      assert(proof);
      proof.accept(0, mesh);
      expect(proof.finish(mesh)).toBeGreaterThan(0);
      // Structural post stock actually changes in the held-out older/newer
      // cases; the same verified shade request is used in both, never an era enum.
      const post = piece(mesh, shade, "pier1.0.post");
      expect(post.material).toBe(trial.period < 0.45 ? "wood" : "metal");
      expect(Math.min(...post.vertices.map((p) => p[1]))).toBeCloseTo(canopy.y, 5);
      const lath = piece(mesh, shade, "shade.lath.0");
      const top = Math.max(...lath.vertices.map((p) => p[1]));
      expect(top - canopy.y).toBeGreaterThan(2.6);
      if (lastHeight !== undefined) expect(top).toBeCloseTo(lastHeight, 5);
      lastHeight = top;
      if (tier === "far") {
        far = mesh;
        continue;
      }

      const physical = await readSiteSurfaces(mesh, plan, stop);
      assert(physical);
      expect(physical.contacts.some(({ owner }) => owner === shade)).toBe(true);
      const midpoint = (axis: 0 | 2) =>
        (Math.max(...lath.vertices.map((p) => p[axis])) +
          Math.min(...lath.vertices.map((p) => p[axis]))) /
        2;
      expect(physical.inspect([midpoint(0), top + 0.5, midpoint(2)], [0, -1, 0], 1)).toMatchObject({
        owner: shade,
        part: "shade.lath.0",
      });

      const start = front(one(home)),
        arrival = front(canopy),
        outbound = route(plan, start, arrival),
        back = route(plan, arrival, start);
      expect(outbound.length).toBeGreaterThan(3);
      await checkSeams(plan, physical, canopy, one(home));

      const [dx, dz] = dirs[canopy.turn];
      const steps = await excursion(
        plan,
        physical,
        stop,
        start,
        0,
        ({ move, point, pose, tick }) => {
          for (const p of outbound) move(point(p));
          // The planner's connected terminal really is reachable. Its last
          // yard-side edge is not: the full 45 mm drop exceeds a legal half
          // stride even though both triangles have the same terrain owner.
          const [x, z] = point(canopy.at);
          const edge = canopy.depth * plan.cellSize * 0.5;
          const cap = Math.ceil(plan.cellSize / sitePedestrian.stepMetres);
          let reachedLip = false;
          for (let k = 0; k < cap; k++) {
            const before = pose(),
              result = tick([-dx, -dz]);
            if (result.kind === "Moved") continue;
            expect(result).toMatchObject({
              kind: "Blocked",
              reason: "transition",
              owner: "survey:land",
            });
            expect(pose()).toEqual(before);
            const span = dx * (before.centre[0] - x) + dz * (before.centre[2] - z);
            expect(span).toBeGreaterThanOrEqual(edge - 0.001);
            expect(span).toBeLessThan(edge + sitePedestrian.stepMetres + 0.001);
            reachedLip = true;
            break;
          }
          expect(reachedLip).toBe(true);
          move(point(arrival));
          for (const p of back) move(point(p));
        },
      );
      expect(steps).toBeGreaterThan(100);

      assert(far);
      const measured = measureDryLanding(
        plan,
        { near: mesh, far, contacts: physical.contacts },
        shade,
        profile,
      );
      assert(measured.kind === "Measured", JSON.stringify(measured));
      expect(measured.widthM).toBeGreaterThanOrEqual(profile.widthM);
      expect(measured.roadM - measured.floorM).toBeCloseTo(sitePathLiftM, 6);
      // The real separately retained bench has no clear inner route even
      // though its stock role could equally reserve a nearby road station.
      const seated = measureDryLanding(
        plan,
        { near: mesh, far, contacts: physical.contacts },
        rest,
        profile,
      );
      expect(seated).toMatchObject({ kind: "Refused", reason: "Obstruction" });
      const centre = (i: number) => (i + 0.5 - plan.size / 2) * plan.cellSize;
      const brokenAt: Vec3 = [
        centre(canopy.at[0]) + dx * 0.18,
        canopy.y,
        centre(canopy.at[1]) + dz * 0.18,
      ];
      const gap = groundGap(physical.contacts, brokenAt);
      const unsupported = measureDryLanding(
        plan,
        { near: mesh, far, contacts: gap },
        shade,
        profile,
      );
      expect(unsupported).toEqual({ kind: "Refused", reason: "Coverage", stream: "contact" });
      expect(
        measureDryLanding(
          plan,
          { near: mesh, far: opticalGap(far, brokenAt), contacts: physical.contacts },
          shade,
          profile,
        ),
      ).toEqual({ kind: "Refused", reason: "Coverage", stream: "far" });
      await rehearse(plan, physical, canopy, measured);

      // Separate probe intentionally starts in the yard: roof and posts
      // are actual geometry, but they do not block the open interior.
      await excursion(plan, physical, stop, canopy.at, 0, ({ move, point, pose }) => {
        const [x, z] = point(canopy.at);
        for (const d of [1, -1, 0]) {
          move([x + d * dx, z + d * dz]);
          expect(pose().support).toBe("survey:land");
        }
      });
    }
    expect(cold.snapshot()).toEqual(before);
  },
  45000,
);

it("refuses a public shade region narrower than its native parcel without publishing the easy owners", async () => {
  const { journal, initial, result } = await launch(trials[0], true);
  expect(result).toMatchObject({ kind: "Unresolved" });
  // An unresolved command claim is process-local, not a durable publication.
  expect(journal.snapshot().head).toBe(initial.head);
  expect(journal.snapshot().view).toBe(initial.view);
  expect(journal.batches(undefined, 1)).toEqual([]);
}, 30000);

/** The opted-in pack contributes normal selected stock and a trusted *read*
 * to the existing F11 phase. No new operation, owner grant or World writer. */
it.each(trials)(
  "publishes a fresh opt-in landing only after ordinary F11 measures the emitted plate ($seed)",
  async (trial) => {
    const standard = await bundledSite();
    const kit = await installPinnedSiteProviders(
      [
        ["built", "1.0.0"],
        ["street-fixtures", "1.1.0"],
      ],
      [walkedPublicSpace],
    );
    expect(kit.metadata.lock).not.toBe(standard.metadata.lock);
    expect(standard.stock.form("civic-fixtures:Pergola")?.walkApproach).toBeUndefined();
    const { sketch, shade } = courtyard(trial);
    const genesis = {
      world: parseDurableId("drylanding:test", ""),
      timeline: parseDurableId("drylanding:initial", ""),
      seed: parseWorldSeed(trial.seed),
      revision: 0,
      writerEpoch: 1,
      nextSequence: 1,
      catalog: kit.metadata.lock,
    };
    const command = canonicalJson({ ...siteDraft(genesis, sketch), expectedRevision: 0 });
    let reads = 0;
    const walkApproach: WalkApproachReader = async (job, signal) => {
      reads++;
      const { plan } = job;
      expect(job.catalog).toBe(kit.metadata.lock);
      expect(job.profile).toEqual(profile);
      expect(job.subject.owner).toBe("site:" + shade);
      expect(job.ground.recipe.dependencyFingerprint).toBe(
        job.subject.recipe.dependencyFingerprint,
      );
      const near = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
      const far = buildSiteGeometry(plan, "far", 0, plan.size, undefined, kit.stock);
      const native = await readSiteSurfaces(near, plan, signal);
      assert(native);
      const source = { near, far, contacts: native.contacts };
      const actual = verifyBuiltDryLanding(plan, source, job.local, job.profile);
      expect(actual.kind, JSON.stringify(actual)).toBe("Measured");
      return { job, source };
    };
    const host = (read?: WalkApproachReader) =>
      installedWorldGeneration({}, [
        siteLayoutCapability(kit, undefined, read ? { walkApproach: read } : {}),
      ]);
    if (!trial.rotate) {
      const absent = new WorldJournal(genesis);
      expect(await (await host()).handle(absent, command, stop)).toMatchObject({
        kind: "Unresolved",
        reason: "Unsupported",
      });
      expect(absent.head().revision).toBe(0);
      expect(absent.batches(undefined, 1)).toEqual([]);
      const wrong = new WorldJournal(genesis);
      const stale: WalkApproachReader = async (job, signal) => {
        const issued = await walkApproach(job, signal);
        assert(issued);
        return { ...issued, job: { ...job } };
      };
      expect(await (await host(stale)).handle(wrong, command, stop)).toMatchObject({
        kind: "Unresolved",
        reason: "Unsupported",
      });
      expect(wrong.batches(undefined, 1)).toEqual([]);

      const displaced = new WorldJournal(genesis);
      const counterfeit: WalkApproachReader = async (job, signal) => {
        const issued = await walkApproach(job, signal);
        assert(issued);
        const near = issued.source.near;
        let edited = false;
        const altered = near.batches.map((batch) => {
          const landing = batch.parts.find(
            ({ owner, part }) => owner === shade && part === walkApproachPart,
          );
          if (!landing) return batch;
          const positions = batch.positions.slice();
          const vertex = Number(batch.indices[landing.firstFace * 3]);
          positions[vertex * 3 + 1] = Number(positions[vertex * 3 + 1]) + 0.01;
          edited = true;
          return { ...batch, positions };
        });
        expect(edited).toBe(true);
        return { job, source: { ...issued.source, near: { ...near, batches: altered } } };
      };
      expect(await (await host(counterfeit)).handle(displaced, command, stop)).toMatchObject({
        kind: "Unresolved",
        reason: "Unsupported",
      });
      expect(displaced.batches(undefined, 1)).toEqual([]);
    }
    const readsBefore = reads;
    const journal = new WorldJournal(genesis);
    const result = await (await host(walkApproach)).handle(journal, command, stop);
    assert(result.kind === "Committed", canonicalJson(result));
    expect(reads - readsBefore).toBe(1);
    const saved = journal.captureRootCheckpoint();
    expect(saved.batches).toHaveLength(1);
    const cold = WorldJournal.recover(genesis, structuredClone(saved));
    const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
      detail: "near",
      maxBytes: 8 * 1024 * 1024,
      signal: stop,
    });
    const near = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock),
      far = buildSiteGeometry(plan, "far", 0, plan.size, undefined, kit.stock);
    const lease = readback?.open(request, plan, kit.metadata.lock, "near", stop);
    assert(lease);
    lease.accept(0, near);
    expect(lease.finish(near)).toBeGreaterThan(0);
    expect(piece(near, shade, walkApproachPart).vertices).toEqual(
      piece(far, shade, walkApproachPart).vertices,
    );
    const physical = await readSiteSurfaces(near, plan, stop);
    assert(physical);
    const source = { near, far, contacts: physical.contacts };
    const measured = verifyBuiltDryLanding(plan, source, shade, profile);
    assert(measured.kind === "Measured", JSON.stringify(measured));
    const canopy = plan.placed.find((row) => row.id === shade);
    assert(canopy);
    await rehearse(plan, physical, canopy, measured, true);
    expect(cold.captureRootCheckpoint()).toEqual(saved);
  },
  60_000,
);
