import { crossPage } from "./excavation-seam";
import { fingerprint } from "./wet-rim";
import { openFrontierReader } from "../../../apps/client/compute/site";
import { assert, expect, it } from "vitest";
import {
  author,
  canonicalJson,
  GenerationGateway,
  parseWorldSeed,
  parseDurableId,
  type Vec3,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { type Cell, siteRoot } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierOrigin,
  frontierSide,
  planSiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import {
  regionalContinuationSitePack,
  regionalSitePack,
  siteOrientationPack,
  cavernSitePack,
  beddedSitePack,
  installSiteProviders,
  siteDraft,
  siteGeneration,
  siteAuthority,
  siteFrame,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import {
  reviewSignedDryPad,
  excavationReviewSitePack,
} from "../../../apps/client/composition/site/excavation-review";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import {
  readPlacedStockSurfaces,
  readSiteSurfaces,
} from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";
import { withNativeContacts } from "../physics/native-contact-chamber";

const packs = [
  beddedSitePack,
  regionalSitePack,
  cavernSitePack,
  siteOrientationPack,
  regionalContinuationSitePack,
  excavationReviewSitePack,
];
const id = (s: string) => parseDurableId("dry:" + s, "");
const signal = new AbortController().signal;
const side = 24;

async function terrain(seed: number, pitch: number, occupied = false) {
  const kit = await installSiteProviders(packs);
  const root = {
    world: id("outside"),
    timeline: id("first"),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
  };
  const world = new WorldJournal(root);
  const loop = await siteGeneration(world, undefined, { installation: kit });
  const accepted = await loop.handle(
    siteDraft(root, {
      size: side,
      cellSize: pitch,
      relief: 0,
      vegetation: 0,
      style: { period: 0.36, richness: 0.67, hue: 127 },
      rivers: 1,
      lakes: 0,
      samples: [],
      links: [],
      items: occupied ? [{ id: "prior", form: "hollow:Subterranean" }] : [],
      courses: [
        {
          id: "out",
          layer: "water",
          vertices: [
            [0, 12],
            [side - 1, 12],
          ],
        },
      ],
    }),
    signal,
  );
  assert(accepted.kind === "Committed", JSON.stringify(accepted));
  const saved = world.captureRootCheckpoint();
  const cold = () => WorldJournal.recover(root, structuredClone(saved));
  const [carrier] = world.read().byType(siteRoot, undefined, 2);
  const land = carrier && world.read().asset(carrier.id);
  assert(land);
  const authority = siteAuthority(world.head(), kit);
  const gateway = new GenerationGateway(kit.metadata, authority);
  const review = async (
    cell: Cell,
    role: string,
    facing?: string,
    type = "site:Explore",
    maxHeight = 8,
  ) => {
    // Independently derive the whole-cell envelope at a negative address.
    // It covers BOTH sides of all 8 quads even with a half-mm centre.
    const axis = (k: number, n: number) => (Number(cell[k]) * frontierSide - side / 2 + n) * pitch;
    const draft: GenerationDraft = {
      schemaVersion: 1,
      op: "World.Generate",
      commandId: id("measure"),
      world: root.world,
      timeline: root.timeline,
      expectedRevision: 1,
      catalog: root.catalog,
      seed: root.seed,
      context: authority.context,
      scope: {
        frame: siteFrame,
        unit: "m",
        min: [axis(0, 0), -8, axis(1, 0)],
        max: [axis(0, 9), maxHeight, axis(1, 9)],
      },
      commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
      entities: [
        { id: role, type, reuse: "new" },
        { id: "base", type: siteRoot, reuse: "existing-only", worldRef: land.owner },
      ],
      constraints: [
        ...(facing ? [author.require("face", "orientation:facing", author.ref(role), facing)] : []),
        author.require("carrier", "excavation:review", author.ref("base"), author.ref(role)),
      ],
    };
    const ticket = await gateway.admitDraft(draft);
    assert(ticket.kind === "Admitted");
    const approval = {
      carrier: land.owner,
      carrierRecipe: land.recipe.digest,
      intent: ticket.hash,
      cell,
      writerEpoch: root.writerEpoch,
    };
    return { approval, command: canonicalJson(draft) };
  };
  const telemetry = new Telemetry("test.excavation", false);
  const span = telemetry.start("ground");
  const worker = transport(telemetry, kit);
  const services = { pool: worker.pool, telemetry, trace: telemetry.inject(span) };
  return {
    kit,
    root,
    world,
    cold,
    saved,
    review,
    worker,
    services,
    dispose() {
      worker.pool.dispose();
      telemetry.finish(span, "ok");
    },
  };
}

type Projection = Extract<Awaited<ReturnType<typeof reviewSignedDryPad>>, { kind: "Measured" }>;

/** Use the new actual page-local buffers directly. No test-side removal,
 * extra transform, replacement controller or validation at the origin. */
async function traverse(result: Projection, tier: "near" | "far") {
  const { item } = result.record;
  const { exterior } = result.preview.near;
  const { body, cut } = result.preview[tier];
  const pitch = body.coverage.cellSize;
  const shell = await readPlacedStockSurfaces(body, item, signal, 1_500_000);
  const land = await readSiteSurfaces(exterior, { size: 8, cellSize: pitch, placed: [] }, signal);
  const gallery = shell?.contacts[0],
    ground = land?.contacts[0];
  assert(shell && land);
  assert(gallery && ground);
  const [x, y, z] = cut.origin,
    [dx, dz] = cut.outward;
  const at = (distance: number, h: number): Vec3 => [
    x + distance * pitch * dx,
    y + h,
    z + distance * pitch * dz,
  ];
  const eye = at(1, 1);
  expect(shell.inspect(eye, [0, -1, 0], 6)).toMatchObject({ owner: item.id, part: "approach" });
  expect(land.inspect(eye, [0, -1, 0], 6)).toBeNull();
  const owner = id("exhibit"),
    original = result.record.carrier;
  return withNativeContacts(
    {
      frame: siteFrame,
      covered: { min: [-3.5 * pitch, -8, -3.5 * pitch], max: [4.5 * pitch, 8, 4.5 * pitch] },
      profile: { ...siteWalker, maxDistance: 16 },
      bodies: [
        { owner, contact: gallery },
        { owner: original, contact: ground },
      ],
    },
    (queries, { scene, domain }) => {
      const hit = queries.ray(eye, at(1, -5));
      assert(hit.kind === "Hit");
      expect(hit.owner).toBe(owner);
      expect(hit.position[1]).toBeLessThan(-0.8);
      let tick = 0;
      const now = () => ({ ...domain, tick });
      const walk = createGroundedTraversal(scene, now, siteWalker);
      try {
        const start = at(3, 1.15);
        expect(walk.reset(now(), start).kind).toBe("Placed");
        expect(walk.snapshot()?.support).toBe(original);
        for (const sign of [-1, 1]) {
          for (let i = 0; i < Math.round((4.15 * pitch) / siteWalker.stepMetres); ++i) {
            ++tick;
            const step = walk.step(now(), [dx * sign, dz * sign]);
            if (step.kind !== "Moved") throw Error(JSON.stringify({ step, tick }));
          }
          const next = walk.snapshot();
          assert(next);
          expect(next.support).toBe(sign < 0 ? owner : original);
          if (sign < 0) {
            expect(next.centre[1]).toBeLessThan(-1.6);
            expect(queries.ray(next.centre, [next.centre[0], 5, next.centre[2]])).toMatchObject({
              kind: "Hit",
              owner,
            });
          } else {
            expect(next.centre[0]).toBeCloseTo(start[0], 4);
            expect(next.centre[2]).toBeCloseTo(start[2], 4);
          }
        }
        return tick;
      } finally {
        walk.dispose();
      }
    },
  );
}

it("binds a single authorised page, both complementary draws and actual collision to the recovered carrier", async () => {
  const f = await terrain(5471031, 4.375);
  const cell: Cell = [223579, -30467];
  const other = await installSiteProviders([...packs].reverse());
  const fresh = transport(f.services.telemetry, other);
  try {
    const { approval, command } = await f.review(cell, "adit", "west");
    const a = await reviewSignedDryPad(f.world, f.kit, approval, command, f.services, signal);
    assert(a.kind === "Measured", a.kind);
    const before = f.cold(),
      checkpoint = before.captureRootCheckpoint();
    const b = await reviewSignedDryPad(
      before,
      other,
      approval,
      command,
      { ...f.services, pool: fresh.pool },
      signal,
      a.archive,
    );
    assert(b.kind === "Measured", b.kind);
    expect(a.digest).toBe(b.digest);
    expect(f.worker.packets).toHaveLength(1);
    expect(fresh.packets).toEqual(f.worker.packets);
    expect(fresh.detached() && f.worker.detached()).toBe(true);
    expect(a.record.item.turn).toBe(3);
    expect(a.record.output).toBe("hollow:Cavern");
    const { plan, request } = await restoreSite(before, undefined, other);
    const field = planSiteFrontier(request, plan, other.stock, other);
    assert(field.kind === "Planned");
    let ticks = 0;
    for (const tier of ["near", "far"] as const) {
      const orig = buildFrontierBlock(field, cell, tier).geometry?.batches[0];
      const visible = b.preview[tier].exterior.batches[0];
      assert(orig && visible);
      const retired = new Set(b.record[tier].cut.retired);
      expect(retired.size).toBe(16);
      expect(visible.indices.length).toBe(112 * 3);
      expect(visible.indices).toEqual(
        orig.indices.filter((_, i) => !retired.has(Math.floor(i / 3))),
      );
      for (const stream of ["positions", "normals", "colors"] as const)
        expect(visible[stream]).toEqual(orig[stream]);
      ticks += await traverse(b, tier);
    }
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.info(
        "Detached excavation",
        ticks,
        a.digest,
        a.record.near.bytes,
        a.record.far.bytes,
        a.record.cell,
        f.worker.packets,
      );
    expect(ticks).toBeGreaterThan(600);
    expect(before.captureRootCheckpoint()).toEqual(checkpoint);
    expect(f.world.captureRootCheckpoint()).toEqual(f.saved);
  } finally {
    fresh.pool.dispose();
    f.dispose();
  }
}, 30000);
it("rejects foreign scope, a missing replacement contract and changed physical or optical evidence", async () => {
  const f = await terrain(845731, 3.5);
  let changed = false;
  const corrupted = transport(f.services.telemetry, f.kit, (raw) => {
    const received = raw as { value: { geometry: { batches: { colors: Float32Array }[] } } };
    const tint = received.value.geometry.batches[0]?.colors;
    assert(tint);
    tint[0] = Number(tint[0]) < 0.5 ? 1 : 0;
    changed = true;
  });
  try {
    const cell: Cell = [-781, 52074];
    const { approval, command } = await f.review(cell, "moraine", undefined, "hollow:Subterranean");
    const review = (a: typeof approval = approval, c = command, prior?: string) =>
      reviewSignedDryPad(f.world, f.kit, a, c, f.services, signal, prior);
    const denied = { kind: "Refused", reason: "Scope" };
    expect(await review({ ...approval, cell: [cell[0], cell[1] + 1] })).toEqual(denied);
    expect(await review({ ...approval, carrierRecipe: "d".repeat(64) })).toEqual(denied);
    expect(await review({ ...approval, carrier: id("foreign") })).toEqual(denied);
    expect(await review(approval, (await f.review(cell, "changed")).command)).toEqual(denied);
    expect(f.worker.packets).toEqual([]);
    const approved = await review();
    assert(approved.kind === "Measured");
    expect(approved.record.item.facing).toBeUndefined();
    expect(approved.record.item.width).toBe(3);
    expect(approved.record.item.depth).toBe(5);
    const { record: r } = approved;
    const mutated = {
      ...r.near.cut,
      retired: r.near.cut.retired.map((n, i) => (i === 0 ? n + 1 : n)),
    };
    const missing = { kind: "Unresolved", reason: "IncompleteContext" };
    for (const patch of [
      { near: { ...r.near, cut: mutated } },
      { far: { ...r.far, bodyContact: r.near.bodyContact } },
      { recipeSeed: r.recipeSeed + 1 },
    ])
      expect(await review(approval, command, canonicalJson({ ...r, ...patch }))).toEqual(missing);
    expect(
      await reviewSignedDryPad(
        f.world,
        f.kit,
        approval,
        command,
        { ...f.services, pool: corrupted.pool },
        signal,
      ),
    ).toEqual(missing);
    expect(changed).toBe(true);
    const other = await f.review(cell, "dwelling", "east", "site:House");
    expect(await review(other.approval, other.command)).toEqual({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    const short = await f.review(cell, "shallow", "east", "hollow:Cavern", 1);
    expect(await review(short.approval, short.command)).toEqual(denied);
    // A painted wet line is not necessarily the actual through-river.
    // Follow the immutable outlet envelope at a different signed depth.
    const { plan, request } = await restoreSite(f.world, undefined, f.kit);
    const field = planSiteFrontier(request, plan, f.kit.stock, f.kit);
    assert(field.kind === "Planned");
    const port = field.ports.find((p) => p.kind === "river");
    assert(port);
    const [dx, dz] = port.out;
    const wet = [-2, -1, 0, 1, 2]
      .map((v): Cell => [port.at[0] + dx * 16387 + dz * v, port.at[1] + dz * 16387 - dx * v])
      .find((at) => field.sample(...at).water);
    assert(wet);
    const corridor = await f.review(
      [Math.floor(wet[0] / frontierSide), Math.floor(wet[1] / frontierSide)],
      "outlet",
    );
    expect(await review(corridor.approval, corridor.command)).toEqual(missing);
    expect(f.world.captureRootCheckpoint()).toEqual(f.saved);
    // The worker has relinquished its buffers but the reader has not
    // inspected them yet. A writer fence does not need a new semantic event.
    const deliver = f.worker.holdNext();
    const waiting = review();
    const release = await deliver;
    f.world.acquireWriter();
    release();
    expect(await waiting).toEqual({ kind: "Unresolved", reason: "Stale" });
    expect(approved.current()).toBe(false);
    expect(f.world.head().revision).toBe(1);
    expect(await review()).toEqual(denied);
  } finally {
    corrupted.pool.dispose();
    f.dispose();
  }
}, 20000);

it("does not borrow a second occupant's own placement or accept a foreign catalog", async () => {
  const f = await terrain(4928011, 4.375, true);
  try {
    const { approval, command } = await f.review([-21947, -7], "outer");
    const previous = await installSiteProviders(
      packs.filter((row) => row !== excavationReviewSitePack),
    );
    expect(
      await reviewSignedDryPad(f.world, previous, approval, command, f.services, signal),
    ).toEqual({ kind: "Unresolved", reason: "Unsupported" });
    expect(f.world.read().occupancy(siteFrame, 3).assets.length).toBe(2);
    expect(await reviewSignedDryPad(f.world, f.kit, approval, command, f.services, signal)).toEqual(
      { kind: "Refused", reason: "Scope" },
    );
    expect(f.worker.packets).toEqual([]);
    expect(f.world.captureRootCheckpoint()).toEqual(f.saved);
  } finally {
    f.dispose();
  }
}, 20000);

it.each([
  [528931, 4.5, [-163841, 64073], "east", [1, 0]],
  [719783, 4.25, [220653, -58274], "north", [0, -1]],
] as const)(
  "crosses from an independently loaded neighbour into a detached reviewed gallery %i",
  async (seed, pitch, cell, facing, axis) => {
    const f = await terrain(seed, pitch);
    const kit = await installSiteProviders([...packs].reverse());
    const cold = f.cold(),
      worker = transport(f.services.telemetry, kit);
    const peer: Cell = [cell[0] + axis[0], cell[1] + axis[1]];
    const neighbouring = async (journal: WorldJournal, k: typeof kit, pool: typeof worker.pool) => {
      const { plan, request } = await restoreSite(journal, undefined, k);
      const field = planSiteFrontier(request, plan, k.stock, k);
      assert(field.kind === "Planned");
      const open = await openFrontierReader(
        pool,
        request,
        field,
        f.services.telemetry,
        f.services.trace,
        k.metadata.lock,
      );
      const mesh = (await open(peer, signal)).geometry,
        far = buildFrontierBlock(field, peer, "far").geometry;
      assert(mesh && far && !mesh.owners.length && !far.owners.length);
      expect(fingerprint(mesh)).toBe(fingerprint(far));
      const [x, z] = frontierOrigin(plan, cell),
        [a, b] = frontierOrigin(plan, peer);
      return { cell: peer, mesh, offset: [a - x, b - z] as Cell };
    };
    try {
      const { approval, command } = await f.review(cell, "adit", facing);
      const first = await neighbouring(f.world, f.kit, f.services.pool);
      const warm = await reviewSignedDryPad(f.world, f.kit, approval, command, f.services, signal);
      assert(warm.kind === "Measured", warm.kind);
      const reread = await reviewSignedDryPad(
        cold,
        kit,
        approval,
        command,
        { ...f.services, pool: worker.pool },
        signal,
        warm.archive,
      );
      assert(reread.kind === "Measured", reread.kind);
      const last = await neighbouring(cold, kit, worker.pool);
      expect(warm.digest).toBe(reread.digest);
      expect(fingerprint(first.mesh)).toBe(fingerprint(last.mesh));
      expect(first.offset).toEqual(last.offset);
      for (const t of [f.worker, worker]) {
        expect(t.packets.filter((n) => n > 0)).toHaveLength(2);
        expect(t.detached()).toBe(true);
      }
      const near = await crossPage(warm, "near", first),
        far = await crossPage(reread, "far", last);
      expect(near).toEqual(far);
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
        console.info(
          "Cross-page cut",
          seed,
          JSON.stringify({ cell, peer, near, far, packets: worker.packets }),
        );
      expect(cold.captureRootCheckpoint()).toEqual(f.saved);
      expect(f.world.captureRootCheckpoint()).toEqual(f.saved);
    } finally {
      worker.pool.dispose();
      f.dispose();
    }
  },
  30000,
);
