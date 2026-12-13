import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Ray } from "@babylonjs/core/Culling/ray";
import { assert, expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import {
  materializeSiteCavern,
  sitePartAtFace,
  siteRangeBehavior,
  type SitePlacement,
  type Cell,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  planSiteFrontier,
  measureDryPadCut,
  frontierSide,
  frontierPacketBytes,
} from "@scenurgy/settlement-pack/frontier";
import {
  beddedSitePack,
  regionalSitePack,
  cavernSitePack,
  siteFrame,
} from "@scenurgy/settlement-pack/specialists";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { survey } from "./forest-work";
import { fingerprint } from "./wet-rim";

type Cut = NonNullable<ReturnType<typeof measureDryPadCut>>;
const pageOwner = parseDurableId("candidate:ground", ""),
  underground = parseDurableId("candidate:stone", "");

/** @param base - Original indexed dry page.
 * @param local - Installed single-entrance stock with unmodified triangle positions.
 * @param cut - Observed face references. They cannot change either source packet.
 * @param open - In the control the ground lid remains, even though the gallery alone verifies.
 * @returns Number of actual motion ticks. This is an isolated physical
 * rehearsal, not an authorised exterior evacuation or a second World owner. */
async function exercise(base: SiteGeometry, local: SiteGeometry, cut: Cut, open: boolean) {
  const b = base.batches[0];
  assert(b);
  const remove = new Set(open ? cut.retired : []);
  // Pick the unmodified visual buffers independently. Map the *ray*
  // into page coordinates, unlike the native contact path below.
  const probe = base.coverage.cellSize;
  let best = Infinity,
    name: string | undefined;
  for (const g of [base, local]) {
    const origin =
      g === base
        ? new Vector3(
            cut.origin[0] + probe * cut.outward[0],
            cut.origin[1] + 1,
            cut.origin[2] + probe * cut.outward[1],
          )
        : new Vector3(0, 1, probe);
    const ray = new Ray(origin, new Vector3(0, -1, 0), 6, 1e-9);
    for (const batch of g.batches) {
      const vertex = (i: number) =>
        Vector3.FromArray(batch.positions, 3 * Number(batch.indices[i]));
      for (let i = 0; i < batch.indices.length; i += 3) {
        if (g === base && remove.has(i / 3)) continue;
        const hit = ray.intersectsTriangle(vertex(i), vertex(i + 1), vertex(i + 2));
        if (!hit || hit.distance < 0 || hit.distance >= best) continue;
        const slot = sitePartAtFace(batch, i / 3);
        assert(slot);
        if (siteRangeBehavior(batch, slot).opaque) {
          best = hit.distance;
          name = slot.part;
        }
      }
    }
  }
  expect(name).toBe(open ? "approach" : "ground");
  const positions = b.positions.slice();
  const [dx, dz] = cut.outward;
  // Rebase only the page to the chamber's frame. Its block was chosen
  // in signed stations, so no distant coordinate reaches a Float32.
  for (let i = 0; i < positions.length; i += 3) {
    const x = Number(positions[i]) - cut.origin[0],
      z = Number(positions[i + 2]) - cut.origin[2];
    positions[i] = x * dz - z * dx;
    positions[i + 1] = Number(positions[i + 1]) - cut.origin[1];
    positions[i + 2] = x * dx + z * dz;
  }
  const indices = b.indices.filter((_, i) => !remove.has(Math.floor(i / 3)));
  const pitch = base.coverage.cellSize;
  const bodies = [
    { owner: pageOwner, contact: { positions, indices } },
    ...local.batches.map(({ positions, indices }) => ({
      owner: underground,
      contact: { positions, indices },
    })),
  ];
  // Include the exact reference streams and native soups in this envelope,
  // even though both local arrays are shared with the test draw.
  const bytes =
    frontierPacketBytes(base) +
    frontierPacketBytes(local) +
    bodies.reduce((n, { contact: c }) => n + c.positions.byteLength + c.indices.byteLength, 0);
  expect(bytes).toBeLessThan(1536 * 1024);
  // The walking area must be inside the measured page in the rebased frame.
  const east: number[] = [],
    north: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    east.push(Number(positions[i]));
    north.push(Number(positions[i + 2]));
  }
  return withNativeContacts(
    {
      frame: siteFrame,
      covered: {
        min: [Math.min(...east), -8, Math.min(...north)],
        max: [Math.max(...east), 8, Math.max(...north)],
      },
      profile: { ...siteWalker, maxDistance: 16 },
      bodies,
    },
    (queries, { scene, domain }) => {
      // Unretired geometry at grade would support a person *over* the downward ramp.
      const hit = queries.ray([0, 1, pitch], [0, -5, pitch]);
      assert(hit.kind === "Hit");
      expect(hit.owner).toBe(open ? underground : pageOwner);
      expect(hit.distance).toBeCloseTo(best, 5);
      if (!open) {
        expect(hit.position[1]).toBeCloseTo(0, 5);
        return 0;
      }
      expect(hit.position[1]).toBeLessThan(-0.8);
      for (const [x, z] of [
        [-1.5, 0],
        [1.5, 0],
        [0, -2.5],
        [0, 2.5],
      ] as const) {
        const ring = queries.ray([x * pitch, 1, z * pitch], [x * pitch, -1, z * pitch]);
        assert(ring.kind === "Hit");
        expect(ring.owner).toBe(pageOwner);
        expect(ring.position[1]).toBeCloseTo(0, 5);
      }
      let tick = 0;
      const current = () => ({ ...domain, tick });
      const walk = createGroundedTraversal(scene, current, siteWalker);
      try {
        const start = pitch * 3;
        assert(walk.reset(current(), [0, 1.15, start]).kind === "Placed");
        expect(walk.snapshot()?.support).toBe(pageOwner);
        const steps = Math.round((4.15 * pitch) / siteWalker.stepMetres);
        for (const sign of [-1, 1]) {
          for (let j = 0; j < steps; j++) {
            ++tick;
            const step = walk.step(current(), [0, sign]);
            if (step.kind !== "Moved") throw Error("Blocked cut " + JSON.stringify({ step, tick }));
          }
          const next = walk.snapshot();
          assert(next);
          if (sign < 0) {
            expect(next.support).toBe(underground);
            expect(next.centre[1]).toBeLessThan(-1.6);
            expect(queries.ray(next.centre, [0, 5, next.centre[2]])).toMatchObject({
              kind: "Hit",
              owner: underground,
            });
          } else {
            expect(next.support).toBe(pageOwner);
            expect(next.centre[2]).toBeCloseTo(start, 4);
          }
        }
        return tick;
      } finally {
        walk.dispose();
      }
    },
  );
}

it("measures a removable, fully collared dry pad without authorising a signed terrain edit", async () => {
  const { plan, kit, request, cold } = await survey(
    4928011,
    {
      size: 24,
      cellSize: 4.375,
      relief: 0,
      vegetation: 0,
      style: { hue: 52, period: 0.34, richness: 0.46 },
      rivers: 1,
      lakes: 0,
      items: [{ id: "arch", form: "hollow:Subterranean" }],
      links: [],
      samples: [],
      courses: [
        {
          id: "access",
          layer: "road",
          vertices: [
            [0, 9],
            [3, 9],
          ],
        },
        {
          id: "pond",
          layer: "water",
          vertices: [
            [0, 19],
            [23, 19],
          ],
        },
      ],
    },
    beddedSitePack,
    [regionalSitePack, cavernSitePack],
  );
  const checkpoint = cold.captureRootCheckpoint();
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  const source = request.items[0];
  assert(field.kind === "Planned" && source?.form === "hollow:Cavern");
  const cell: Cell = [-21947, -7];
  const at = (page: Cell, x: number, z: number): Cell => [
    page[0] * frontierSide + x,
    page[1] * frontierSide + z,
  ];
  const corridor: Cell = [cell[0], 1];
  const road = field.sample(...at(corridor, 3, 1)),
    water = field.sample(...at(corridor, 3, 4));
  assert(road.road && water.water);
  let ticks = 0;
  for (const tier of ["near", "far"] as const) {
    const base = buildFrontierBlock(field, cell, tier);
    const ground = base.geometry;
    assert(ground);
    const prior = fingerprint(ground);
    // A separate sizing probe, not the retained role and not a new World fact.
    const item: SitePlacement = { ...source, id: "candidate", turn: 0, at: at(cell, 4, 4), y: 0 };
    const local = materializeSiteCavern(item, plan.cellSize, plan.seed, tier === "near" ? 16 : 8);
    const before = fingerprint(local);
    const check = (p: SitePlacement, mesh = ground, body = local) =>
      measureDryPadCut(field, { cell, geometry: mesh }, kit.stock, p, body);
    for (const turn of [0, 1, 2, 3] as const) {
      const cut = check({ ...item, turn });
      assert(cut, "Missing dry pad witness");
      expect(cut.retired).toHaveLength(16);
      expect(new Set(cut.retired).size).toBe(16);
      if (turn === 0) expect(await exercise(ground, local, cut, false)).toBe(0);
      ticks += await exercise(ground, local, cut, true);
    }
    expect(check({ ...item, at: at(cell, 3, 5) })).toBeUndefined();
    expect(check({ ...item, at: at(cell, 0, 3) })).toBeUndefined();
    expect(check({ ...item, y: 0.001 })).toBeUndefined();
    expect(check({ ...item, pin: [3, 3] })).toBeUndefined();
    // No rebinding of an existing World role, even with its own valid shell.
    const previous = materializeSiteCavern(
      source,
      plan.cellSize,
      plan.seed,
      tier === "near" ? 16 : 8,
    );
    expect(check({ ...item, id: source.id }, ground, previous)).toBeUndefined();
    // An authentic neighbouring road and river may not be replaced. Nor
    // may a sender pair an empty but unrelated mesh with their station keys.
    const wet = buildFrontierBlock(field, corridor, tier);
    const other = { ...item, at: at(corridor, 3, 3) };
    for (const block of [wet, { cell: corridor, geometry: ground }])
      expect(measureDryPadCut(field, block, kit.stock, other, local)).toBeUndefined();
    const altered = structuredClone(ground),
      b = altered.batches[0];
    assert(b);
    // Preserve triangle count and total area; erase one side by doubling the other.
    b.indices.copyWithin(3, 0, 3);
    expect(check(item, altered)).toBeUndefined();
    const changed = structuredClone(local),
      batch = changed.batches[0];
    assert(batch);
    batch.positions[1] = 13;
    expect(check(item, ground, changed)).toBeUndefined();
    // A micrometre is inside the local envelope reader's tolerance.
    // A complete translated boundary shifted by that amount is *not*
    // an exact common boundary with an immutable adjoining dry panel.
    const shaved = structuredClone(local);
    for (const draw of shaved.batches)
      for (let i = 0; i < draw.positions.length; i += 3)
        if (draw.positions[i] === plan.cellSize) draw.positions[i] = plan.cellSize - 2 ** -20;
    expect(kit.stock.form(item.form)?.verify?.(item, shaved)).toBe(true);
    expect(check(item, ground, shaved)).toBeUndefined();
    expect(fingerprint(ground)).toBe(prior);
    expect(fingerprint(local)).toBe(before);
  }
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1") console.info("Detached cut ticks", ticks);
  expect(ticks).toBeGreaterThan(2400);
  expect(cold.captureRootCheckpoint()).toEqual(checkpoint);
}, 30000);
